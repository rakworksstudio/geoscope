#!/usr/bin/env python3
"""GenRank.com API v2 -> static JSON snapshot builder for GeoScope.

Reads the API key ONLY from the environment variable GENRANK_API_KEY
(never hard-code or print it). Writes the API responses, verbatim, into
public/data/ so the static site (GitHub Pages) needs no server and no key.

Usage:
  GENRANK_API_KEY=grk_... python3 scripts/sync_genrank.py            # sync everything (resumable)
  GENRANK_API_KEY=grk_... python3 scripts/sync_genrank.py --force    # ignore existing snapshots
  GENRANK_API_KEY=grk_... python3 scripts/sync_genrank.py --only services-financial-creditcards
  python3 scripts/sync_genrank.py --rebuild-brands                   # no API calls: rebuild brands.json

API limits (documented in https://www.genrank.com/api/v2/docs.md): the key
this project uses allows 30 requests/minute, 1,000/day, 10,000/month. The
script reads X-RateLimit-* / X-Quota-* response headers and waits for the
minute window to roll over instead of hammering into 429s.
"""
from __future__ import annotations

import argparse
import json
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
CAT_DIR = DATA_DIR / "categories"
RAW_AUDIT_DIR = ROOT / "raw" / "audit"

API_BASE = "https://www.genrank.com/api/v2"
LANGUAGE = "ko"
SOURCE = {
    "name": "GenRank.com",
    "api": "https://www.genrank.com/api/v2/docs.md",
    "site": "https://www.genrank.com/ko-kr",
    "category_url": "https://www.genrank.com/ko-kr/c/{key}",
}

# 42 categories curated for the weekly snapshot. Each entry: (group, key).
# Keys are validated against /categories at runtime (must exist with brands > 0).
CURATED: list[tuple[str, str]] = [
    ("외식·식음", "services-restaurant-brands"),
    ("외식·식음", "places-cafes"),
    ("외식·식음", "services-food"),
    ("외식·식음", "products-food-coffee"),
    ("외식·식음", "products-food-beer"),
    ("외식·식음", "products-food-wine"),
    ("금융", "services-financial-creditcards"),
    ("금융", "services-financial-banks"),
    ("금융", "services-financial-insurance"),
    ("금융", "services-financial-investing"),
    ("금융", "services-financial-loans"),
    ("이커머스", "software-ecommerce-shopping"),
    ("이커머스", "software-ecommerce-platforms"),
    ("이커머스", "software-ecommerce-secondhand"),
    ("뷰티·건강", "products-beauty"),
    ("뷰티·건강", "services-beauty"),
    ("뷰티·건강", "products-beauty-mens"),
    ("뷰티·건강", "products-health-vitamins"),
    ("가전·전자", "products-home-appliances-major"),
    ("가전·전자", "products-home-appliances-small"),
    ("가전·전자", "products-home-vacuums"),
    ("가전·전자", "products-home-water-purifiers"),
    ("가전·전자", "products-electronics-phones"),
    ("가전·전자", "products-electronics-computers"),
    ("AI·SW", "software-ai"),
    ("AI·SW", "software-ai-assistants"),
    ("AI·SW", "software-development"),
    ("자동차", "products-vehicles"),
    ("자동차", "services-auto"),
    ("자동차", "services-auto-dealers"),
    ("자동차", "services-auto-repair"),
    ("콘텐츠·게임", "content-gaming"),
    ("콘텐츠·게임", "content-gaming-mobile"),
    ("콘텐츠·게임", "content-tv"),
    ("콘텐츠·게임", "software-entertainment-videostreaming"),
    ("생활·서비스", "services-telecom-mobile"),
    ("생활·서비스", "products-pets"),
    ("생활·서비스", "services-fitness-gyms"),
    ("생활·서비스", "places-accommodations"),
    ("생활·서비스", "services-travel-airlines"),
    ("생활·서비스", "services-travel-booking"),
    ("생활·서비스", "products-fashion-shoes"),
]

# Per-endpoint query parameters (kept modest so the static snapshot stays light).
ENDPOINTS: list[tuple[str, str, dict[str, str]]] = [
    ("rankings", "/categories/{key}/rankings", {"language": LANGUAGE, "limit": "20"}),
    ("matrix", "/categories/{key}/matrix", {"language": LANGUAGE, "limit": "20"}),
    ("citations", "/categories/{key}/citations", {"language": LANGUAGE, "limit": "20", "urls": "5"}),
    ("history", "/categories/{key}/history", {"language": LANGUAGE, "weeks": "12", "top": "10"}),
    ("graph", "/categories/{key}/graph", {"language": LANGUAGE, "nodes": "20", "domains": "10"}),
]


class ApiError(RuntimeError):
    def __init__(self, status: int, body: str):
        super().__init__(f"HTTP {status}: {body[:300]}")
        self.status = status
        self.body = body


class GenRankClient:
    def __init__(self, api_key: str):
        self.api_key = api_key  # only kept in memory for the Authorization header
        self._reset_at = 0.0
        self._last_call = 0.0
        self.calls = 0
        self.day_remaining = None
        self.month_remaining = None

    def get(self, path: str, params: dict[str, str] | None = None) -> dict:
        qs = f"?{urllib.parse.urlencode(params)}" if params else ""
        url = f"{API_BASE}{path}{qs}"
        for attempt in range(6):
            self._throttle()
            req = urllib.request.Request(
                url,
                headers={
                    "Authorization": f"Bearer {self.api_key}",
                    "Accept": "application/json",
                    "User-Agent": "geoscope-sync/1.0 (+https://www.genrank.com/ko-kr/contest)",
                },
            )
            try:
                with urllib.request.urlopen(req, timeout=45) as resp:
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
            # Wait until the minute window rolls over before the next call.
            wait = max(0.0, float(reset) - time.time()) + 0.6
            if wait > 0:
                print(f"  [rate] minute window used up, sleeping {wait:.1f}s", file=sys.stderr)
                time.sleep(wait)
        self.day_remaining = _int_header(headers, "X-Quota-Remaining", self.day_remaining)
        self.month_remaining = _int_header(headers, "X-Quota-Month-Remaining", self.month_remaining)

    def _throttle(self) -> None:
        now = time.time()
        # Gentle spacing keeps us far below 30 requests/minute (~24/min).
        gap = 2.0 - (now - self._last_call)
        if gap > 0:
            time.sleep(gap)
        if self._reset_at and now < self._reset_at and self._last_call >= self._reset_at - 60:
            pass


def _int_header(headers, name: str, default):
    try:
        raw = headers.get(name)
        return int(raw) if raw is not None else default
    except (TypeError, ValueError):
        return default


def write_json(path: Path, obj, compact: bool = True) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as fh:
        if compact:
            json.dump(obj, fh, ensure_ascii=False, separators=(",", ":"))
        else:
            json.dump(obj, fh, ensure_ascii=False, indent=2)
    tmp.replace(path)


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def snapshot_url(key: str, endpoint: str) -> str:
    for name, path, params in ENDPOINTS:
        if name == endpoint:
            q = dict(params)
            return f"{API_BASE}{path.format(key=key)}?{urllib.parse.urlencode(q)}"
    raise KeyError(endpoint)


def load_existing_category(key: str) -> dict | None:
    p = CAT_DIR / f"{key}.json"
    if p.exists():
        try:
            return json.loads(p.read_text(encoding="utf-8"))
        except json.JSONDecodeError:
            return None
    return None


def is_complete(snap: dict | None) -> bool:
    if not snap:
        return False
    docs = snap.get("documents", {})
    return all(name in docs and isinstance(docs[name], dict) for name, _, _ in ENDPOINTS)


def sync_category(client: GenRankClient, key: str, group: str, force: bool) -> dict:
    existing = None if force else load_existing_category(key)
    if is_complete(existing) and not force:
        print(f"  = {key}: snapshot up to date (skip)")
        return existing

    documents: dict[str, dict] = {}
    if existing and is_complete(existing):
        documents = existing["documents"]

    # 1) rankings first: it tells us the week before we spend calls on the other 4.
    week_probe = client.get("/categories/{key}/rankings".format(key=key), ENDPOINTS[0][2])
    week_start = week_probe.get("week_start")
    previous_week = week_probe.get("previous_week")
    methodology_version = week_probe.get("methodology_version")

    if (
        existing
        and is_complete(existing)
        and existing.get("week_start") == week_start
        and existing.get("methodology_version") == methodology_version
    ):
        return existing

    documents = {}
    for name, path, params in ENDPOINTS:
        if name == "rankings":
            doc = week_probe
        else:
            doc = client.get(path.format(key=key), params)
        documents[name] = doc
        if name == "citations" and doc.get("week_start"):
            # Rankings week and citations week can differ when citations lag a week.
            pass

    citations_week = documents["citations"].get("week_start")
    graph_window = documents["graph"].get("window", {})
    matrix_window = documents["matrix"].get("window", {})
    cat = documents["rankings"].get("category", {})

    snap = {
        "key": key,
        "group": group,
        "name_ko": cat.get("name_ko"),
        "name_en": cat.get("name_en"),
        "level": cat.get("level"),
        "geo_mode": cat.get("geo_mode"),
        "week_start": week_start,
        "previous_week": previous_week,
        "methodology_version": methodology_version,
        "citations_week_start": citations_week,
        "matrix_window": matrix_window,
        "graph_window": graph_window,
        "fetched_at": _now_iso(),
        "source": {
            "name": "GenRank.com",
            "category_url": SOURCE["category_url"].format(key=key),
            "endpoints": {name: snapshot_url(key, name) for name, _, _ in ENDPOINTS},
        },
        "documents": documents,
    }
    write_json(CAT_DIR / f"{key}.json", snap, compact=True)
    print(
        f"  + {key}: week={week_start} mv={methodology_version} "
        f"rankings={len(documents['rankings'].get('rankings', []))} "
        f"matrix_rows={len(documents['matrix'].get('rows', []))} "
        f"citations_domains={len(documents['citations'].get('domains', []))} "
        f"history_weeks={len(documents['history'].get('weeks', []))} "
        f"graph_nodes={len(documents['graph'].get('nodes', []))}"
    )
    return snap


def build_brands(categories_doc: dict, snapshots: list[dict]) -> dict:
    """Searchable brand index: leaders of all 622 categories + top-20 of synced categories."""
    brands: dict[str, dict] = {}
    synced_keys = {s["key"] for s in snapshots}

    def add(id_, slug, name, cat_key, cat_name, rank, synced):
        if not id_ or not name:
            return
        entry = brands.setdefault(
            id_, {"id": id_, "slug": slug, "name": name, "cats": []}
        )
        existing = next((c for c in entry["cats"] if c["key"] == cat_key), None)
        if existing:
            if rank is not None and (existing.get("rank") is None or rank < existing["rank"]):
                existing["rank"] = rank
            return
        entry["cats"].append(
            {"key": cat_key, "name": cat_name, "rank": rank, "synced": synced}
        )

    for c in categories_doc.get("categories", []):
        for i, leader in enumerate(c.get("leaders") or []):
            add(leader.get("id"), leader.get("slug"), leader.get("name"), c["key"], c["name_ko"],
                i + 1 if synced_rank_known(c["key"], synced_keys) else None, c["key"] in synced_keys)

    for snap in snapshots:
        docs = snap.get("documents", {})
        for row in docs.get("rankings", {}).get("rankings", []):
            add(row.get("id"), row.get("slug"), row.get("name"), snap["key"], snap.get("name_ko"),
                row.get("rank"), True)

    out = []
    for entry in brands.values():
        # Prefer a synced category with a rank for direct navigation.
        entry["cats"].sort(key=lambda c: (0 if c["synced"] else 1, c["rank"] or 999))
        primary = entry["cats"][0]
        top_synced = next((c for c in entry["cats"] if c["synced"] and c["rank"]), None)
        if top_synced:
            entry["primary"] = {"key": top_synced["key"], "rank": top_synced["rank"]}
            entry["rank"] = top_synced["rank"]
        elif primary["synced"]:
            entry["primary"] = {"key": primary["key"], "rank": primary["rank"] or 1}
            entry["rank"] = primary["rank"] or 1
        else:
            entry["primary"] = {"key": primary["key"], "rank": None}
            entry["rank"] = None
        out.append(entry)

    out.sort(key=lambda b: (0 if b["rank"] else 1, b["rank"] or 0, b["name"]))
    return {
        "generated_at": _now_iso(),
        "count": len(out),
        "brands": out,
    }


def synced_rank_known(cat_key: str, synced_keys: set[str]) -> bool:
    return cat_key in synced_keys


def rebuild_brands() -> None:
    idx_path = DATA_DIR / "index.json"
    if not idx_path.exists():
        raise SystemExit("index.json missing; run the sync first")
    categories_doc = json.loads(idx_path.read_text(encoding="utf-8"))
    snaps = []
    for group, key in CURATED:
        snap = load_existing_category(key)
        if is_complete(snap):
            snaps.append(snap)
    brands_doc = build_brands(categories_doc, snaps)
    write_json(DATA_DIR / "brands.json", brands_doc, compact=True)
    print(f"brands.json rebuilt: {brands_doc['count']} brands from {len(snaps)} synced categories")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="refetch even when snapshot is current")
    ap.add_argument("--only", default="", help="comma separated category keys")
    ap.add_argument("--rebuild-brands", action="store_true", help="no API calls; rebuild brands.json only")
    args = ap.parse_args()

    if args.rebuild_brands:
        rebuild_brands()
        return 0

    api_key = os.environ.get("GENRANK_API_KEY", "")
    if not api_key:
        print("GENRANK_API_KEY is not set (export it in the environment; never store it in files).", file=sys.stderr)
        return 2

    only = {k.strip() for k in args.only.split(",") if k.strip()}
    client = GenRankClient(api_key)
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    CAT_DIR.mkdir(parents=True, exist_ok=True)
    RAW_AUDIT_DIR.mkdir(parents=True, exist_ok=True)

    print("Fetching /categories (622 Korean categories) ...")
    categories_doc = client.get("/categories", {"language": LANGUAGE, "limit": "1000"})
    known = {c["key"]: c for c in categories_doc.get("categories", [])}
    if len(known) < 500:
        print(f"  warning: only {len(known)} categories returned", file=sys.stderr)

    missing = [k for _, k in CURATED if k not in known]
    if missing:
        raise SystemExit(f"curated keys missing from /categories: {missing}")
    empty = [k for _, k in CURATED if known[k].get("brands", 0) == 0]
    if empty:
        raise SystemExit(f"curated keys with zero brands: {empty}")

    print("Fetching /models ...")
    models_doc = client.get("/models", {"language": LANGUAGE, "scope": "national"})
    print("Fetching /sources (index-wide) ...")
    sources_doc = client.get("/sources", {"language": LANGUAGE, "scope": "national", "limit": "30"})

    write_json(DATA_DIR / "index.json", categories_doc, compact=True)
    write_json(DATA_DIR / "models.json", models_doc, compact=True)
    write_json(DATA_DIR / "sources.json", sources_doc, compact=True)

    snapshots: list[dict] = []
    for group, key in CURATED:
        if only and key not in only:
            snap = load_existing_category(key)
            if is_complete(snap):
                snapshots.append(snap)
            continue
        print(f"Syncing {key} ({known[key]['name_ko']}) ...")
        snap = sync_category(client, key, group, args.force)
        snapshots.append(snap)

    brands_doc = build_brands(categories_doc, [s for s in snapshots if is_complete(s)])
    write_json(DATA_DIR / "brands.json", brands_doc, compact=True)

    weeks = sorted({s.get("week_start") for s in snapshots if s.get("week_start")})
    meta = {
        "generated_at": _now_iso(),
        "source": SOURCE,
        "api_version": categories_doc.get("meta", {}).get("api_version", "v2"),
        "methodology_version": models_doc.get("meta", {}).get("methodology_version"),
        "latest_week_start": max(weeks) if weeks else None,
        "weeks": weeks,
        "curated": [
            {
                "key": key,
                "group": group,
                "name_ko": known[key]["name_ko"],
                "name_en": known[key].get("name_en"),
                "level": known[key].get("level"),
                "brands": known[key].get("brands"),
                "questions": known[key].get("questions"),
                "week_start": next((s.get("week_start") for s in snapshots if s["key"] == key), None),
                "methodology_version": next((s.get("methodology_version") for s in snapshots if s["key"] == key), None),
                "category_url": SOURCE["category_url"].format(key=key),
            }
            for group, key in CURATED
        ],
        "category_count": len(categories_doc.get("categories", [])),
        "synced_category_count": len([s for s in snapshots if is_complete(s)]),
        "brand_count": brands_doc["count"],
        "models": [
            {
                "model_id": m.get("model_id"),
                "name": m.get("name"),
                "provider": m.get("provider"),
                "weight": m.get("weight"),
                "web_search": m.get("web_search"),
                "collection": m.get("collection"),
            }
            for m in models_doc.get("models", [])
        ],
        "note": "All documents under documents.* are verbatim GenRank.com API v2 responses. "
                "Derived indices shown in the app are computed in the browser from these counts.",
    }
    write_json(DATA_DIR / "meta.json", meta, compact=False)

    # Small audit record (no secrets) so a human can see how much quota the sync used.
    audit = {
        "run_at": _now_iso(),
        "api_calls_this_run": client.calls,
        "day_quota_remaining": client.day_remaining,
        "month_quota_remaining": client.month_remaining,
        "synced_category_count": meta["synced_category_count"],
        "latest_week_start": meta["latest_week_start"],
    }
    write_json(RAW_AUDIT_DIR / f"sync-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}.json", audit, compact=False)

    print(
        f"Done. categories={meta['category_count']} synced={meta['synced_category_count']} "
        f"brands={meta['brand_count']} latest_week={meta['latest_week_start']} "
        f"api_calls={client.calls} day_left={client.day_remaining}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
