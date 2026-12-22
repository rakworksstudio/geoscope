#!/usr/bin/env python3
"""GenRank.com API v2 -> question-level raw responses snapshot (GeoScope v3 backdata).

Collects, for every curated weekly category (meta.json curated: 42 categories), the top 4
active questions from `/categories/{key}/questions` and the six AI surfaces' verbatim answers,
mentioned entities and cited URLs from `/questions/{slug}/results`.

Reads the API key ONLY from the environment variable GENRANK_API_KEY (never
hard-codes, prints or writes it). The public snapshot drops the bulky
`cells_4w` matrix and keeps the response texts, entities and citations
verbatim; the untouched API responses are kept under raw/questions/ (gitignored).

Usage:
  GENRANK_API_KEY=grk_... python3 scripts/sync_questions.py
  GENRANK_API_KEY=grk_... python3 scripts/sync_questions.py --force
  GENRANK_API_KEY=grk_... python3 scripts/sync_questions.py --only services-financial-creditcards
  python3 scripts/sync_questions.py --rebuild-index        # no API calls: re-derive questions_index.json
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
Q_DIR = DATA_DIR / "questions"
RAW_DIR = ROOT / "raw" / "questions"
API_BASE = "https://www.genrank.com/api/v2"
LANGUAGE = "ko"
PER_CATEGORY = 4
BULK_CHUNK = 20  # /questions/results accepts up to 50 slugs; 20 keeps the URL compact.

SOURCE = {
    "name": "GenRank.com",
    "api": "https://www.genrank.com/api/v2/docs.md",
    "site": "https://www.genrank.com/ko-kr",
    "question_url": "https://www.genrank.com/ko-kr/q/{slug}",
    "category_url": "https://www.genrank.com/ko-kr/c/{key}",
}

# Fallback list used only when meta.json is unavailable. The live list comes from meta.json's
# curated categories (42), so the static raw-answer snapshot covers every weekly category.
CATEGORIES: list[tuple[str, str]] = [
    ("외식·식음", "services-restaurant-brands"),
    ("외식·식음", "places-cafes"),
    ("금융", "services-financial-creditcards"),
    ("금융", "services-financial-banks"),
    ("뷰티·건강", "products-health-vitamins"),
    ("가전·전자", "products-home-vacuums"),
    ("가전·전자", "products-electronics-phones"),
    ("AI·SW", "software-ai-assistants"),
    ("이커머스", "software-ecommerce-shopping"),
    ("생활·서비스", "services-travel-airlines"),
    ("생활·서비스", "places-accommodations"),
    ("자동차", "products-vehicles"),
    ("콘텐츠·게임", "software-entertainment-videostreaming"),
    ("콘텐츠·게임", "content-gaming-mobile"),
    ("외식·식음", "services-food"),
]


def curated_categories() -> list[tuple[str, str]]:
    """(group, key) for every curated weekly category, in meta.json order (42)."""
    meta = load_category_meta()
    out = [(c.get("group") or "전체", c.get("key")) for c in (meta.get("curated") or []) if c.get("key")]
    return out or CATEGORIES

# Canonical order of the six AI surfaces (matches meta.json / matrix surfaces).
MODEL_ORDER = [
    "openai/gpt-6-luna",
    "serpapi/naver-ai-overview",
    "anthropic/claude-haiku-5.5",
    "google/gemini-3.5-flash-lite",
    "serpapi/google-ai-overview",
    "serpapi/naver-ai-mode",
]


class ApiError(RuntimeError):
    def __init__(self, status: int, body: str):
        super().__init__(f"HTTP {status}: {body[:300]}")
        self.status = status
        self.body = body


class GenRankClient:
    def __init__(self, api_key: str):
        self.api_key = api_key
        self._reset_at = 0.0
        self._last_call = 0.0
        self.calls = 0
        self.day_remaining = None
        self.month_remaining = None

    def get(self, path: str, params: dict[str, str] | None = None) -> dict:
        qs = f"?{urllib.parse.urlencode(params)}" if params else ""
        url = f"{API_BASE}{path}{qs}"
        for _ in range(6):
            self._throttle()
            req = urllib.request.Request(
                url,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Accept": "application/json",
                    "User-Agent": "geoscope-sync/1.1 (+https://www.genrank.com/ko-kr/contest)",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=60) as resp:
                    body = resp.read().decode("utf-8")
                    self.calls += 1
                    self._last_call = time.time()
                    self._read_limits(resp.headers)
                    return json.loads(body)
            except urllib.error.HTTPError as exc:
                body = exc.read().decode("utf-8", "replace")
                self.calls += 1
                self._last_call = time.time()
                if exc.code == 429:
                    retry_after = _int_header(exc.headers, "Retry-After", 10)
                    code = ""
                    try:
                        code = json.loads(body).get("code", "")
                    except Exception:
                        pass
                    if code == "QUOTA_EXCEEDED":
                        raise ApiError(exc.code, body) from exc
                    wait = min(retry_after + 1, 75)
                    print(f"  [429 RATE_LIMITED] waiting {wait}s", file=sys.stderr)
                    time.sleep(wait)
                    continue
                if exc.code in (500, 502, 503, 504):
                    wait = min(_int_header(exc.headers, "Retry-After", 3) + 1, 30)
                    print(f"  [HTTP {exc.code}] retry in {wait}s", file=sys.stderr)
                    time.sleep(wait)
                    continue
                raise ApiError(exc.code, body) from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                print(f"  [network] {exc}; retry", file=sys.stderr)
                time.sleep(3)
        raise RuntimeError(f"giving up on {path}")

    def _read_limits(self, headers) -> None:
        remaining = _int_header(headers, "X-RateLimit-Remaining", None)
        reset = _int_header(headers, "X-RateLimit-Reset", None)
        if reset:
            self._reset_at = float(reset)
        if remaining is not None and remaining <= 1 and reset:
            wait = max(0.0, float(reset) - time.time()) + 0.6
            if wait > 0:
                print(f"  [rate] minute window used up, sleeping {wait:.1f}s", file=sys.stderr)
                time.sleep(wait)
        self.day_remaining = _int_header(headers, "X-Quota-Remaining", self.day_remaining)
        self.month_remaining = _int_header(headers, "X-Quota-Month-Remaining", self.month_remaining)

    def _throttle(self) -> None:
        gap = 2.0 - (time.time() - self._last_call)
        if gap > 0:
            time.sleep(gap)


def _int_header(headers, name: str, default):
    try:
        raw = headers.get(name)
        return int(raw) if raw is not None else default
    except (TypeError, ValueError):
        return default


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def write_json(path: Path, obj, compact: bool = True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as fh:
        if compact:
            json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(obj, fh, ensure_ascii=False, indent=2)
    tmp.replace(path)


def read_json(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


# ---------------------------------------------------------------------------
# Selection and trimming
# ---------------------------------------------------------------------------

def question_sort_key(q: dict):
    rank = q.get("rank") or {}
    return (
        -(rank.get("score") or 0),
        -(q.get("weeks_measured") or 0),
        q.get("first_measured_week") or "9999-99-99",
        q.get("slug") or "",
    )


def pick_questions(qdoc: dict, limit: int = PER_CATEGORY) -> list[dict]:
    items = [q for q in (qdoc.get("questions") or []) if q.get("status") == "active" and q.get("text")]
    items.sort(key=question_sort_key)
    picked = []
    for q in items[:limit]:
        picked.append({
            "id": q.get("id"),
            "slug": q.get("slug"),
            "text": q.get("text"),
            "intent": q.get("intent"),
            "topic": q.get("topic"),
            "status": q.get("status"),
            "first_measured_week": q.get("first_measured_week"),
            "weeks_measured": q.get("weeks_measured"),
            "score": (q.get("rank") or {}).get("score"),
        })
    return picked


def trim_response(r: dict) -> dict:
    return {
        "model_id": r.get("model_id"),
        "measured_at": r.get("measured_at"),
        "week_start": r.get("week_start"),
        "route": r.get("route"),
        "status": r.get("status"),
        "response_text": r.get("response_text") or "",
        "entities": [
            {"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name"), "rank": e.get("rank"), "role": e.get("role")}
            for e in (r.get("entities") or [])
        ],
        "citations": [
            {"url": c.get("url"), "domain": c.get("domain"), "title": c.get("title") or "", "type": c.get("type")}
            for c in (r.get("citations") or [])
        ],
    }


def trim_result(res: dict) -> dict:
    models = [
        {
            "model_id": m.get("model_id"),
            "name": m.get("name"),
            "provider": m.get("provider"),
            "weight": m.get("weight"),
            "web_search": m.get("web_search"),
            "collection": m.get("collection"),
        }
        for m in (res.get("models") or [])
    ]
    responses = [trim_response(r) for r in (res.get("responses") or [])]
    # Keep responses in canonical surface order so the UI reads the same way everywhere.
    order = {mid: i for i, mid in enumerate(MODEL_ORDER)}
    responses.sort(key=lambda r: order.get(r.get("model_id"), 99))
    wanted_ids = {e.get("id") for r in responses for e in r["entities"] if e.get("id")}
    entities = [
        {"id": e.get("id"), "slug": e.get("slug"), "name": e.get("name")}
        for e in (res.get("entities") or [])
        if e.get("id") in wanted_ids or e.get("name")
    ]
    # Dedupe entities by name (the API list is unique per id, but guard anyway).
    seen = set()
    uniq_entities = []
    for e in entities:
        if e["name"] in seen:
            continue
        seen.add(e["name"])
        uniq_entities.append(e)
    return {
        "slug": (res.get("question") or {}).get("slug"),
        "id": (res.get("question") or {}).get("id"),
        "text": (res.get("question") or {}).get("text"),
        "intent": (res.get("question") or {}).get("intent"),
        "topic": (res.get("question") or {}).get("topic"),
        "week_start": res.get("week_start"),
        "methodology_version": res.get("methodology_version"),
        "models": models,
        "responses": responses,
        "entities": uniq_entities,
    }


# ---------------------------------------------------------------------------
# Derived statistics (GeoScope calculations over the verbatim responses)
# ---------------------------------------------------------------------------

def top_entities(resp: dict) -> tuple[list[str], int | None]:
    """All brands tied at the best (lowest) rank in one AI answer.

    GenRank.com answers often name two or more brands at the same rank (e.g. rank 1),
    so '1순위' is the set of brands at the minimum rank, not an arbitrary single pick.
    """
    ents = [e for e in (resp.get("entities") or []) if e.get("name")]
    if not ents:
        return [], None
    best = min((e.get("rank") if e.get("rank") is not None else 999) for e in ents)
    names = sorted({e["name"] for e in ents if (e.get("rank") if e.get("rank") is not None else 999) == best})
    return names, best


def question_stats(q: dict) -> dict:
    responses = q.get("responses") or []
    responses = [r for r in responses if r.get("model_id")]
    models_answered = [r for r in responses if (r.get("response_text") or "").strip()]
    top1 = []
    per_model = []
    mention_models: dict[str, set] = {}
    mention_best_rank: dict[str, int] = {}
    total_citations = 0
    domains: dict[str, dict] = {}
    counts: dict[str, int] = {}

    for r in responses:
        mid = r.get("model_id")
        top_names, best_rank = top_entities(r)
        top1.append({"model_id": mid, "names": top_names, "best_rank": best_rank})
        for nm in top_names:
            counts[nm] = counts.get(nm, 0) + 1
        names = []
        for e in r.get("entities") or []:
            nm = e.get("name")
            if not nm:
                continue
            names.append(nm)
            mention_models.setdefault(nm, set()).add(mid)
            rk = e.get("rank") if e.get("rank") is not None else 999
            mention_best_rank[nm] = min(mention_best_rank.get(nm, 999), rk)
        for c in r.get("citations") or []:
            dom = c.get("domain")
            if not dom:
                continue
            total_citations += 1
            d = domains.setdefault(dom, {"domain": dom, "citations": 0, "models": set(), "urls": []})
            d["citations"] += 1
            d["models"].add(mid)
            url = c.get("url")
            title = c.get("title") or ""
            if url and all(u["url"] != url for u in d["urls"]):
                d["urls"].append({"url": url, "title": title})
        per_model.append({
            "model_id": mid,
            "status": r.get("status"),
            "top_brands": top_names,
            "entity_count": len([n for n in names if n]),
            "citation_count": len(r.get("citations") or []),
            "text_chars": len(r.get("response_text") or ""),
        })

    n_models = len(responses)
    distinct_top = len(counts)
    if counts:
        plurality_name = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[0][0]
        agreement = counts[plurality_name]
    else:
        plurality_name = None
        agreement = 0

    domain_list = []
    for d in domains.values():
        domain_list.append({
            "domain": d["domain"],
            "citations": d["citations"],
            "models": len(d["models"]),
            "urls": d["urls"][:2],
        })
    domain_list.sort(key=lambda x: (-x["models"], -x["citations"], x["domain"]))
    for d in domain_list:
        d["share"] = round(d["citations"] / total_citations, 4) if total_citations else 0.0
    top_domain = domain_list[0] if domain_list else None
    cite_hhi = round(sum((d["citations"] / total_citations) ** 2 for d in domain_list) * 10000) if total_citations else 0

    mentions = [
        {"name": nm, "models": len(ms), "best_rank": mention_best_rank.get(nm, 999)}
        for nm, ms in mention_models.items()
    ]
    mentions.sort(key=lambda m: (-m["models"], m["best_rank"], m["name"]))

    return {
        "models_answered": len(models_answered),
        "models_total": n_models,
        "top1": top1,
        "top1_counts": counts,
        "distinct_top_brands": distinct_top,
        "plurality_brand": plurality_name,
        "agreement_models": agreement,
        "agreement_rate": round(agreement / n_models, 3) if n_models else 0.0,
        "total_citations": total_citations,
        "unique_domains": len(domain_list),
        "top_domain": top_domain,
        "domains": domain_list[:8],
        "cite_hhi": cite_hhi,
        "mentions": mentions[:12],
        "per_model": per_model,
    }


def verdict_for(stats: dict) -> dict:
    """Rule-based reading of one question's six answers (GeoScope's own judgement)."""
    n = stats["models_total"] or 6
    td = stats["top_domain"]
    if td and (td["models"] >= max(4, math.ceil(n * 2 / 3)) or (td["share"] >= 0.4 and td["models"] >= 3)):
        return {
            "code": "concentrated",
            "label": "핵심 출처 집중",
            "tone": "bad",
            "line1": f"AI {n}곳 중 {td['models']}곳이 같은 출처를 인용했습니다 — {td['domain']}.",
            "line2": f"이 질문의 인용 {stats['total_citations']}건 중 {td['citations']}건({round(td['share'] * 100)}%)이 {td['domain']}에서 나왔습니다.",
        }
    if stats["agreement_models"] >= max(4, math.ceil(n * 2 / 3)) and stats["distinct_top_brands"] <= 2:
        return {
            "code": "agreed",
            "label": "합의됨",
            "tone": "good",
            "line1": f"AI {n}곳 중 {stats['agreement_models']}곳이 같은 브랜드를 1순위로 꼽았습니다.",
            "line2": f"1순위 브랜드: {stats['plurality_brand']} (AI {stats['agreement_models']}곳). 1순위로 지목된 브랜드는 모두 {stats['distinct_top_brands']}종입니다.",
        }
    return {
        "code": "split",
        "label": "모델별 분열",
        "tone": "warn",
        "line1": f"AI {n}곳이 1순위로 꼽은 브랜드는 모두 {stats['distinct_top_brands']}종입니다.",
        "line2": f"가장 많이 1순위로 지목된 브랜드는 {stats['plurality_brand']} — {stats['agreement_models']}곳에 그쳤습니다.",
    }


def load_category_meta() -> dict:
    p = DATA_DIR / "meta.json"
    if not p.exists():
        return {}
    return read_json(p)


def load_rankings_leaders() -> dict:
    """key -> {rank1: name, ...} from the existing 42 weekly snapshots (no API calls)."""
    leaders = {}
    cat_dir = DATA_DIR / "categories"
    if not cat_dir.exists():
        return leaders
    for p in cat_dir.glob("*.json"):
        try:
            snap = read_json(p)
            rows = (snap.get("documents", {}).get("rankings", {}) or {}).get("rankings", [])
            rows = sorted(rows, key=lambda r: r.get("rank") or 9999)
            if rows:
                leaders[snap.get("key") or p.stem] = {
                    "rank1": rows[0].get("name"),
                    "top10": [r.get("name") for r in rows[:10]],
                }
        except Exception:
            continue
    return leaders


def build_highlights(categories: list[dict], leaders: dict) -> list[dict]:
    """Pick the week's 3 most telling raw-answer cases: split, concentration, upset."""
    all_q = []
    for c in categories:
        for q in c["questions"]:
            all_q.append({"cat": c, "q": q, "s": q["stats"], "v": q["verdict"]})

    highlights = []

    used_slugs: set[str] = set()

    # 1) 가장 갈린 질문 — lowest agreement (fewest AI sharing a #1 pick), then most distinct #1 brands
    split_pool = sorted(
        all_q,
        key=lambda x: (x["s"]["agreement_rate"], -x["s"]["distinct_top_brands"], -x["s"]["total_citations"], x["q"]["slug"]),
    )
    if split_pool:
        x = split_pool[0]
        used_slugs.add(x["q"]["slug"])
        s = x["s"]
        top_counts = sorted(s["top1_counts"].items(), key=lambda kv: (-kv[1], kv[0]))
        top_line = " / ".join(f"{n} {c}곳" for n, c in top_counts[:3]) or "1순위 브랜드 없음"
        highlights.append({
            "type": "split",
            "type_label": "의견 갈림 (기회)",
            "kicker": "아직 누구도 굳히지 못한 질문",
            "key": x["cat"]["key"],
            "category_name": x["cat"]["name_ko"],
            "group": x["cat"]["group"],
            "question_slug": x["q"]["slug"],
            "question_text": x["q"]["text"],
            "headline": f"같은 질문에 1순위 브랜드가 {s['distinct_top_brands']}종으로 갈렸습니다",
            "metric": str(s["distinct_top_brands"]),
            "metric_unit": "종",
            "metric_label": "AI 6곳이 1순위로 꼽은 브랜드 수",
            "detail": f"1순위 지목: {top_line}. AI 6곳 중 한 브랜드에 동의한 곳은 최대 {s['agreement_models']}곳입니다.",
        })

    # 2) 출처가 가장 쏠린 질문 — distinct models citing the top domain, then share
    conc_pool = sorted(
        all_q,
        key=lambda x: (
            x["q"]["slug"] in used_slugs,
            -(x["s"]["top_domain"]["models"] if x["s"]["top_domain"] else 0),
            -(x["s"]["top_domain"]["share"] if x["s"]["top_domain"] else 0),
            -x["s"]["cite_hhi"],
            x["q"]["slug"],
        ),
    )
    if conc_pool:
        x = conc_pool[0]
        used_slugs.add(x["q"]["slug"])
        s = x["s"]
        td = s["top_domain"]
        if td:
            highlights.append({
                "type": "concentration",
                "type_label": "핵심 출처",
                "kicker": "AI 6곳이 가장 많이 의지한 출처가 있는 질문",
                "key": x["cat"]["key"],
                "category_name": x["cat"]["name_ko"],
                "group": x["cat"]["group"],
                "question_slug": x["q"]["slug"],
                "question_text": x["q"]["text"],
                "headline": f"{td['domain']}, AI {s['models_total']}곳 중 {td['models']}곳이 인용하는 핵심 출처",
                "metric": str(td["models"]),
                "metric_unit": f"/{s['models_total']}곳",
                "metric_label": f"{td['domain']}을 인용한 AI 수",
                "detail": f"이 질문의 인용 {s['total_citations']}건 중 {td['citations']}건({round(td['share'] * 100)}%)이 {td['domain']}에서 나왔습니다.",
            })

    # 3) 이변 — the category's weekly #1 is not what the answers crown (or is named by very few AI)
    upset_pool = []
    for x in all_q:
        lead = (leaders.get(x["cat"]["key"]) or {}).get("rank1")
        if not lead:
            continue
        mention = next((m for m in x["s"]["mentions"] if m["name"] == lead), None)
        mention_models = mention["models"] if mention else 0
        mention_rank = mention["best_rank"] if mention else None
        plurality = x["s"]["plurality_brand"]
        if plurality and plurality != lead:
            score = (
                x["q"]["slug"] in used_slugs,
                0 if mention_models == 0 else 1,
                mention_models,
                -(x["s"]["agreement_models"]),
            )
            upset_pool.append((score, x, lead, mention_models, mention_rank, plurality))
    if upset_pool:
        upset_pool.sort(key=lambda t: (t[0], t[1]["q"]["slug"]))
        _, x, lead, mention_models, mention_rank, plurality = upset_pool[0]
        used_slugs.add(x["q"]["slug"])
        s = x["s"]
        n_total = s["models_total"]
        if mention_models == 0:
            detail = f"이 질문 원문 답변 {n_total}곳 중 '{lead}'를 언급한 AI는 없습니다. AI {n_total}곳 중 {s['agreement_models']}곳이 같은 브랜드를 1순위로 꼽았습니다. 1순위 브랜드: '{plurality}'."
            headline = f"주간 1위 {lead}, 이 질문 답변에서는 {n_total}곳 중 0곳이 언급"
        else:
            detail = f"이 질문 답변에서 '{lead}'를 언급한 AI는 {mention_models}곳(최고 {mention_rank}순위)에 그쳤습니다. AI {n_total}곳 중 {s['agreement_models']}곳이 같은 브랜드를 1순위로 꼽았습니다. 1순위 브랜드: '{plurality}'."
            headline = f"주간 1위 {lead}, 이 질문에서는 {mention_models}곳만 언급"
        highlights.append({
            "type": "upset",
            "type_label": "답변 이변",
            "kicker": "주간 1위와 원문 답변이 어긋난 질문",
            "key": x["cat"]["key"],
            "category_name": x["cat"]["name_ko"],
            "group": x["cat"]["group"],
            "question_slug": x["q"]["slug"],
            "question_text": x["q"]["text"],
            "headline": headline,
            "metric": str(mention_models),
            "metric_unit": f"/{s['models_total']}곳",
            "metric_label": f"주간 1위 {lead} 언급 AI 수",
            "detail": detail,
        })
    return highlights


def build_index(categories_payload: list[dict], meta: dict) -> dict:
    leaders = load_rankings_leaders()
    cats = []
    total_responses = 0
    total_citations = 0
    for c in categories_payload:
        qs = []
        for q in c["questions"]:
            s = q["stats"]
            total_responses += s["models_answered"]
            total_citations += s["total_citations"]
            qs.append({
                "slug": q["slug"],
                "text": q["text"],
                "intent": q.get("intent"),
                "week_start": q["week_start"],
                "verdict": q["verdict"],
                "stats": s,
            })
        cats.append({
            "key": c["key"],
            "group": c["group"],
            "name_ko": c["name_ko"],
            "name_en": c.get("name_en"),
            "week_start": c["week_start"],
            "question_count": len(qs),
            "questions": qs,
            "leader": (leaders.get(c["key"]) or {}).get("rank1"),
        })
    highlights = build_highlights(categories_payload, leaders)
    week = meta.get("latest_week_start") or max((c["week_start"] for c in cats), default=None)
    return {
        "generated_at": _now_iso(),
        "week_start": week,
        "methodology_version": meta.get("methodology_version"),
        "source": SOURCE,
        "note": "response_text·entities·citations 필드는 GenRank.com API v2 응답 원문이며, verdict·stats·highlights는 GeoScope가 원문 응답으로 계산한 값입니다.",
        "totals": {
            "categories": len(cats),
            "questions": sum(c["question_count"] for c in cats),
            "responses": total_responses,
            "citations": total_citations,
        },
        "highlights": highlights,
        "categories": cats,
    }


# ---------------------------------------------------------------------------
# Main sync
# ---------------------------------------------------------------------------

def sync(args) -> None:
    api_key = os.environ.get("GENRANK_API_KEY")
    if not api_key:
        print("GENRANK_API_KEY environment variable is required (never hard-code it).", file=sys.stderr)
        sys.exit(2)
    meta = load_category_meta()
    latest_week = meta.get("latest_week_start")
    wanted = curated_categories()
    if args.only:
        wanted = [(g, k) for g, k in wanted if k == args.only]
        if not wanted:
            print(f"unknown curated question key: {args.only}", file=sys.stderr)
            sys.exit(2)

    client = GenRankClient(api_key)
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    Q_DIR.mkdir(parents=True, exist_ok=True)

    # Step 1: question lists per category.
    category_questions: dict[str, dict] = {}
    picked: dict[str, list[dict]] = {}
    for group, key in wanted:
        existing_path = Q_DIR / f"{key}.json"
        if existing_path.exists() and not args.force:
            try:
                existing = read_json(existing_path)
                if latest_week and existing.get("week_start") == latest_week:
                    print(f"  = {key}: questions snapshot up to date (week {latest_week}, skip)")
                    continue
            except Exception:
                pass
        qdoc = client.get(f"/categories/{key}/questions", {"language": LANGUAGE, "limit": "50"})
        write_json(RAW_DIR / f"{key}.questions.json", qdoc)
        picks = pick_questions(qdoc)
        if not picks:
            print(f"  ! {key}: no active questions returned", file=sys.stderr)
            continue
        category_questions[key] = qdoc
        picked[key] = picks
        print(f"  + {key}: {len(qdoc.get('questions') or [])} questions listed → picked {len(picks)}")
        for p in picks:
            print(f"      · {p['slug']}  |  {p['text']}  (score {p['score']})")

    # Step 2: bulk results for all picked slugs.
    all_slugs = [p["slug"] for picks in picked.values() for p in picks]
    results_by_slug: dict[str, dict] = {}
    for i in range(0, len(all_slugs), BULK_CHUNK):
        chunk = all_slugs[i : i + BULK_CHUNK]
        bulk = client.get("/questions/results", {"slugs": ",".join(chunk), "language": LANGUAGE})
        write_json(RAW_DIR / f"bulk_{i // BULK_CHUNK + 1}.json", bulk)
        for res in bulk.get("results") or []:
            slug = (res.get("question") or {}).get("slug")
            if slug:
                results_by_slug[slug] = res
        missing = bulk.get("missing") or []
        if missing:
            print(f"  ! bulk missing: {missing}", file=sys.stderr)
        print(f"  + bulk results {i // BULK_CHUNK + 1}: {len(bulk.get('results') or [])} returned, quota day={client.day_remaining} month={client.month_remaining}")
    # Fallback: fetch individually anything the bulk call missed.
    for slug in all_slugs:
        if slug not in results_by_slug:
            res = client.get(f"/questions/{slug}/results", {"language": LANGUAGE})
            results_by_slug[slug] = res
            print(f"  + fallback single result: {slug}")

    # Step 3: write trimmed category snapshots.
    fetched_at = _now_iso()
    for group, key in wanted:
        if key not in picked:
            continue
        qdoc = category_questions.get(key)
        if qdoc is None:
            raw_q = RAW_DIR / f"{key}.questions.json"
            qdoc = read_json(raw_q) if raw_q.exists() else {}
        qmeta = {q["slug"]: q for q in pick_questions(qdoc)}
        cat_info = (qdoc.get("category") or {}) if qdoc else {}
        trimmed_qs = []
        for p in picked[key]:
            res = results_by_slug.get(p["slug"])
            if not res:
                continue
            tq = trim_result(res)
            merge = qmeta.get(p["slug"], {})
            tq["intent"] = tq.get("intent") or merge.get("intent")
            tq["first_measured_week"] = merge.get("first_measured_week")
            tq["weeks_measured"] = merge.get("weeks_measured")
            tq["question_score"] = merge.get("score")
            stats = question_stats(tq)
            tq["stats"] = stats
            tq["verdict"] = verdict_for(stats)
            trimmed_qs.append(tq)
        if not trimmed_qs:
            continue
        week = trimmed_qs[0].get("week_start")
        payload = {
            "key": key,
            "group": group,
            "name_ko": cat_info.get("name_ko") or meta_name(meta, key),
            "name_en": cat_info.get("name_en") or meta_name_en(meta, key),
            "week_start": week,
            "methodology_version": trimmed_qs[0].get("methodology_version"),
            "fetched_at": fetched_at,
            "source": {
                "name": "GenRank.com",
                "category_url": SOURCE["category_url"].format(key=key),
                "question_url": SOURCE["question_url"],
                "endpoints": {
                    "questions": f"{API_BASE}/categories/{key}/questions?language={LANGUAGE}&limit=50",
                    "results": f"{API_BASE}/questions/{{slug}}/results?language={LANGUAGE}",
                },
            },
            "questions": trimmed_qs,
        }
        write_json(Q_DIR / f"{key}.json", payload)
        print(f"  = wrote public/data/questions/{key}.json ({len(trimmed_qs)} questions, week {week})")

    rebuild_index()


def meta_name(meta: dict, key: str):
    for c in meta.get("curated") or []:
        if c.get("key") == key:
            return c.get("name_ko")
    return key


def meta_name_en(meta: dict, key: str):
    for c in meta.get("curated") or []:
        if c.get("key") == key:
            return c.get("name_en")
    return None


def rebuild_index() -> None:
    """Re-derive questions_index.json from public/data/questions/*.json (no API calls)."""
    meta = load_category_meta()
    order = [k for _, k in curated_categories()]
    files = {p.stem: p for p in Q_DIR.glob("*.json")} if Q_DIR.exists() else {}
    seen_order = set(order)
    payloads = []
    for key in order + sorted(k for k in files if k not in seen_order):
        if key not in files:
            continue
        doc = read_json(files[key])
        changed = False
        for q in doc.get("questions") or []:
            stats = question_stats(q)
            verdict = verdict_for(stats)
            if q.get("stats") != stats or q.get("verdict") != verdict:
                q["stats"] = stats
                q["verdict"] = verdict
                changed = True
        if changed:
            write_json(files[key], doc, compact=True)
        payloads.append(doc)
    if not payloads:
        print("no question snapshots to index", file=sys.stderr)
        return
    index = build_index(payloads, meta)
    write_json(DATA_DIR / "questions_index.json", index)
    print(
        f"  = wrote public/data/questions_index.json: {index['totals']['categories']} categories, "
        f"{index['totals']['questions']} questions, {len(index['highlights'])} highlights"
    )
    for h in index["highlights"]:
        print(f"      ★ [{h['type_label']}] {h['category_name']} · {h['question_text']} → {h['headline']}")


def main() -> None:
    ap = argparse.ArgumentParser(description="Sync GenRank question-level raw responses for GeoScope.")
    ap.add_argument("--force", action="store_true", help="ignore existing snapshots and refetch")
    ap.add_argument("--only", help="one curated category key")
    ap.add_argument("--rebuild-index", action="store_true", help="no API calls: rebuild questions_index.json")
    args = ap.parse_args()
    if args.rebuild_index:
        rebuild_index()
        return
    sync(args)


if __name__ == "__main__":
    main()
