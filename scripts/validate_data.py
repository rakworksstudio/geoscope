#!/usr/bin/env python3
"""Validate the GenRank.com snapshot in public/data/ (structure + internal consistency,
and optionally a live spot-check against the API using GENRANK_API_KEY from the env).

Usage:
  python3 scripts/validate_data.py                 # offline checks (no API calls)
  GENRANK_API_KEY=... python3 scripts/validate_data.py --live-sample 2
"""
from __future__ import annotations

import argparse
import json
import math
import os
import sys
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "public" / "data"
API = "https://www.genrank.com/api/v2"
TYPE_SET = {"portal", "social", "community", "directory", "shopping", "media", "reference", "public", "other"}
ENDPOINTS = {"rankings", "matrix", "citations", "history", "graph"}


class Checker:
    def __init__(self):
        self.errors: list[str] = []
        self.warnings: list[str] = []
        self.counts: dict[str, int] = {}

    def err(self, msg: str) -> None:
        self.errors.append(msg)

    def warn(self, msg: str) -> None:
        self.warnings.append(msg)

    def inc(self, key: str, n: int = 1) -> None:
        self.counts[key] = self.counts.get(key, 0) + n


def load(path: Path):
    return json.loads(path.read_text(encoding="utf-8"))


def check_snapshot(c: Checker, key: str, snap: dict, latest_week: str):
    docs = snap.get("documents") or {}
    if set(docs.keys()) != ENDPOINTS:
        c.err(f"{key}: documents keys {sorted(docs.keys())} != {sorted(ENDPOINTS)}")
        return
    rk, mx, ci, hi, gr = docs["rankings"], docs["matrix"], docs["citations"], docs["history"], docs["graph"]

    # Top-level provenance / attribution fields
    for field in ("week_start", "previous_week", "methodology_version", "fetched_at"):
        if not snap.get(field):
            c.err(f"{key}: missing top-level {field}")
    if snap.get("week_start") != latest_week:
        c.warn(f"{key}: week_start {snap.get('week_start')} != latest {latest_week}")
    src = snap.get("source") or {}
    if src.get("name") != "GenRank.com":
        c.err(f"{key}: source.name != GenRank.com")
    if not (src.get("category_url") or "").startswith("https://www.genrank.com/"):
        c.err(f"{key}: source.category_url invalid")
    if set((src.get("endpoints") or {}).keys()) != ENDPOINTS:
        c.err(f"{key}: source.endpoints mismatch")

    # Every document carries meta.generated_at & methodology_version
    for name, doc in docs.items():
        meta = doc.get("meta") or {}
        if meta.get("api_version") != "v2":
            c.err(f"{key}/{name}: meta.api_version != v2")
        if not meta.get("generated_at"):
            c.err(f"{key}/{name}: meta.generated_at missing")
        if not meta.get("methodology_version"):
            c.err(f"{key}/{name}: meta.methodology_version missing")

    # --- rankings ---
    rows = rk.get("rankings") or []
    if not rows:
        c.err(f"{key}: rankings empty")
        return
    if [r["rank"] for r in rows] != list(range(1, len(rows) + 1)):
        c.err(f"{key}: ranking ranks not sequential 1..{len(rows)}")
    for r in rows:
        for f in ("id", "slug", "name", "rank", "score"):
            if r.get(f) in (None, ""):
                c.err(f"{key}: ranking row missing {f}: {r}")
        if r.get("previous_rank") is not None and not isinstance(r["previous_rank"], int):
            c.err(f"{key}: previous_rank not int: {r}")
    if rk.get("week_start") != snap.get("week_start"):
        c.err(f"{key}: rankings.week_start mismatch")
    if rk.get("methodology_version") != snap.get("methodology_version"):
        c.err(f"{key}: rankings.methodology_version mismatch")
    if rk.get("total", 0) < len(rows):
        c.err(f"{key}: rankings.total < rows")
    c.inc("rankings_rows", len(rows))

    # --- matrix ---
    surfaces = mx.get("surfaces") or []
    if len(surfaces) != 6:
        c.err(f"{key}: matrix surfaces {len(surfaces)} != 6")
    mrows = mx.get("rows") or []
    if len(mrows) != len(rows):
        c.warn(f"{key}: matrix rows {len(mrows)} != rankings rows {len(rows)}")
    rk_by_id = {r["id"]: r for r in rows}
    for i, mr in enumerate(mrows):
        if mr.get("cells") and len(mr["cells"]) != len(surfaces):
            c.err(f"{key}: matrix row {mr.get('name')} cells != surfaces")
        cells = mr.get("cells") or []
        if cells:
            tot_mentions = sum(x["mentions"] for x in cells)
            tot_trials = sum(x["trials"] for x in cells)
            total = mr.get("total") or {}
            if total.get("mentions") != tot_mentions or total.get("trials") != tot_trials:
                c.err(f"{key}: matrix total mismatch for {mr.get('name')}")
            if any(x["mentions"] > x["trials"] for x in cells):
                c.err(f"{key}: mentions > trials for {mr.get('name')}")
            if len({x["trials"] for x in cells}) != 1:
                c.warn(f"{key}: trials differ across surfaces for {mr.get('name')}")
        rr = rk_by_id.get(mr.get("id"))
        if rr is None:
            c.err(f"{key}: matrix row {mr.get('name')} not found in rankings by id")
        elif mr.get("rank") != rr["rank"]:
            # Observed API quirk: /matrix row.rank can differ from the same week's /rankings by
            # a place or two (ties). The app displays the weekly /rankings rank for rows.
            c.warn(f"{key}: /matrix rank {mr.get('rank')} != /rankings rank {rr['rank']} for {mr.get('name')} (weekly rank shown in app)")
        if [c_["model_id"] for c_ in cells] != [s["model_id"] for s in surfaces]:
            c.err(f"{key}: matrix cell model order mismatch for {mr.get('name')}")
    c.inc("matrix_rows", len(mrows))

    # --- citations ---
    domains = ci.get("domains") or []
    if not domains:
        c.warn(f"{key}: citations domains empty")
    resp = [d.get("responses", 0) for d in domains]
    if resp != sorted(resp, reverse=True):
        c.err(f"{key}: citations domains not sorted by responses desc")
    for d in domains:
        if d.get("type") not in TYPE_SET:
            c.err(f"{key}: citations domain {d.get('domain')} has unknown type {d.get('type')}")
        if not isinstance(d.get("models"), int):
            c.err(f"{key}: citations domain {d.get('domain')} models not int")
        if len(d.get("by_model") or []) != len(surfaces):
            c.err(f"{key}: citations domain {d.get('domain')} by_model != surfaces")
        for u in d.get("urls") or []:
            if not str(u.get("url", "")).startswith("http"):
                c.err(f"{key}: invalid URL in citations: {u}")
        if d.get("models") != sum(1 for b in d.get("by_model", []) if b.get("responses", 0) > 0):
            c.warn(f"{key}: domain {d.get('domain')} models field != count(by_model.responses>0)")
    types = ci.get("types") or []
    if {t.get("type") for t in types} != TYPE_SET:
        c.err(f"{key}: citations types missing entries: {sorted(t.get('type') for t in types)}")
    if len(ci.get("answers") or []) != len(surfaces):
        c.err(f"{key}: citations answers != surfaces")
    if ci.get("week_start") and ci["week_start"] not in (ci.get("weeks") or []):
        c.warn(f"{key}: citations.week_start not in weeks list")
    c.inc("citations_domains", len(domains))

    # --- history ---
    weeks = hi.get("weeks") or []
    ws = [w.get("week_start") for w in weeks]
    if ws != sorted(ws):
        c.err(f"{key}: history weeks not ascending")
    ent_ids = {e["id"] for e in hi.get("entities") or []}
    if not (hi.get("points") or []):
        c.err(f"{key}: history points empty")
    for p in hi.get("points") or []:
        if p.get("entity_id") not in ent_ids:
            c.err(f"{key}: history point for unknown entity {p.get('entity_id')}")
        if p.get("week_start") not in ws:
            c.err(f"{key}: history point week {p.get('week_start')} not in weeks")
        if not isinstance(p.get("rank"), int) or p["rank"] < 1:
            c.err(f"{key}: history rank invalid {p}")
    c.inc("history_weeks", len(weeks))

    # --- graph ---
    nodes = gr.get("nodes") or []
    node_ids = {n["id"] for n in nodes}
    if not nodes:
        c.err(f"{key}: graph nodes empty")
    for e in gr.get("edges") or []:
        if e["a"] not in node_ids or e["b"] not in node_ids:
            c.err(f"{key}: graph edge references missing node")
        if e["a"] == e["b"]:
            c.err(f"{key}: self edge in graph")
    srcs = gr.get("sources") or {}
    for l in srcs.get("links") or []:
        if l.get("entity_id") not in node_ids:
            c.err(f"{key}: graph source link references unknown entity")
    c.inc("graph_edges", len(gr.get("edges") or []))


def check_global(c: Checker):
    meta = load(DATA / "meta.json")
    index = load(DATA / "index.json")
    models = load(DATA / "models.json")
    sources = load(DATA / "sources.json")
    brands = load(DATA / "brands.json")

    if index.get("total") != 622 or len(index.get("categories") or []) != 622:
        c.err(f"index: expected 622 categories, got total={index.get('total')} len={len(index.get('categories') or [])}")
    keys = {x["key"] for x in index.get("categories") or []}
    if len(keys) != len(index.get("categories") or []):
        c.err("index: duplicate category keys")

    if len(models.get("models") or []) != 6:
        c.err(f"models: expected 6 surfaces, got {len(models.get('models') or [])}")
    if sources.get("week_start") != meta.get("latest_week_start"):
        c.warn(f"sources: week_start {sources.get('week_start')} != latest {meta.get('latest_week_start')}")
    if sources.get("scope") != "national":
        c.warn(f"sources: scope {sources.get('scope')} (expected national baseline)")

    curated = meta.get("curated") or []
    if len(curated) != meta.get("synced_category_count"):
        c.err("meta: curated length != synced_category_count")
    missing = [x["key"] for x in curated if not (DATA / "categories" / f"{x['key']}.json").exists()]
    if missing:
        c.err(f"missing snapshot files: {missing}")
    extra_files = {p.stem for p in (DATA / "categories").glob("*.json")} - {x["key"] for x in curated}
    if extra_files:
        c.warn(f"snapshot files not listed in meta.curated: {sorted(extra_files)}")
    for x in curated:
        if x["key"] not in keys:
            c.err(f"curated key {x['key']} not in /categories index")
        if not (x.get("category_url") or "").startswith("https://www.genrank.com/"):
            c.err(f"curated {x['key']}: category_url invalid")

    if brands.get("count") != len(brands.get("brands") or []):
        c.err("brands: count mismatch")
    for b in (brands.get("brands") or [])[:50]:
        if not b.get("primary") or b["primary"]["key"] not in keys:
            c.err(f"brands: bad primary for {b.get('name')}")

    c.counts["index_categories"] = len(index.get("categories") or [])
    c.counts["curated_categories"] = len(curated)
    c.counts["brands"] = brands.get("count", 0)
    return meta


def live_sample(c: Checker, meta: dict, sample: int):
    key = os.environ.get("GENRANK_API_KEY")
    if not key:
        c.err("--live-sample requires GENRANK_API_KEY in the environment")
        return
    curated = meta.get("curated") or []
    picks = [curated[0]["key"], curated[len(curated) // 2]["key"]][:sample]
    for k in picks:
        snap = load(DATA / "categories" / f"{k}.json")
        for name, path, params in [
            ("rankings", f"/categories/{k}/rankings", {"language": "ko", "limit": "20"}),
            ("matrix", f"/categories/{k}/matrix", {"language": "ko", "limit": "20"}),
        ]:
            url = f"{API}{path}?{urllib.parse.urlencode(params)}"
            req = urllib.request.Request(url, headers={"Authorization": f"Bearer {key}", "Accept": "application/json"})
            with urllib.request.urlopen(req, timeout=45) as r:
                live = json.loads(r.read().decode("utf-8"))
            stored = snap["documents"][name]
            if name == "rankings":
                same = live.get("rankings") == stored.get("rankings") and live.get("week_start") == stored.get("week_start") and live.get("methodology_version") == stored.get("methodology_version")
            else:
                same = live.get("rows") == stored.get("rows") and live.get("surfaces") == stored.get("surfaces")
            if same:
                c.inc("live_spot_checks_passed")
                print(f"  live check OK: {k} /{name} (rows identical, week {stored.get('week_start')})")
            else:
                c.err(f"live mismatch: {k} /{name}")


def check_questions(c: Checker, meta: dict):
    """Validate the v3 raw-answer backdata snapshot (questions_index.json + questions/*.json)."""
    latest = meta.get("latest_week_start")
    qi_path = DATA / "questions_index.json"
    if not qi_path.exists():
        c.err("questions_index.json missing")
        return
    qi = load(qi_path)
    VERDICTS = {"agreed", "split", "concentrated"}
    cats = qi.get("categories") or []
    curated = [c.get("key") for c in (meta.get("curated") or []) if c.get("key")]
    missing = [k for k in curated if k not in {c.get("key") for c in cats}]
    if missing:
        c.warn(f"questions_index: {len(missing)} curated categories without raw answers ({', '.join(missing[:6])})")
    if qi.get("week_start") != latest:
        c.warn(f"questions_index: week {qi.get('week_start')} != latest {latest}")
    slugs_by_key: dict[str, set] = {}
    total_q = 0
    total_resp = 0
    total_cites = 0
    for cat in cats:
        key = cat.get("key")
        p = DATA / "questions" / f"{key}.json"
        if not p.exists():
            c.err(f"questions/{key}.json missing")
            continue
        doc = load(p)
        qs = doc.get("questions") or []
        if not (1 <= len(qs) <= 4):
            c.err(f"questions/{key}: expected 1~4 questions, got {len(qs)}")
        if doc.get("week_start") != latest:
            c.warn(f"questions/{key}: week {doc.get('week_start')} != latest {latest}")
        slugs_by_key[key] = set()
        top_domains: dict[str, int] = {}
        top_brands: dict[str, int] = {}
        for q in qs:
            slug = q.get("slug")
            slugs_by_key[key].add(slug)
            total_q += 1
            if not slug or not q.get("text"):
                c.err(f"questions/{key}: question missing slug/text")
                continue
            responses = q.get("responses") or []
            if len(responses) != 6 or len({r.get("model_id") for r in responses}) != 6:
                c.err(f"questions/{key}/{slug}: expected 6 distinct AI responses, got {len(responses)}")
            verdict = (q.get("verdict") or {}).get("code")
            if verdict not in VERDICTS:
                c.err(f"questions/{key}/{slug}: invalid verdict {verdict}")
            stats = q.get("stats") or {}
            # Recompute the headline count from raw responses and compare with stored stats.
            top1 = []
            dom_models: dict[str, set] = {}
            cites = 0
            for r in responses:
                if (r.get("response_text") or "").strip():
                    total_resp += 1
                ents = [e for e in (r.get("entities") or []) if e.get("name")]
                if ents:
                    best = min((e.get("rank") if e.get("rank") is not None else 999) for e in ents)
                    for e in ents:
                        if (e.get("rank") if e.get("rank") is not None else 999) == best:
                            top1.append(e["name"])
                for e in ents:
                    if e.get("rank") == 1:
                        top_brands[e["name"]] = top_brands.get(e["name"], 0) + 1
                for cit in r.get("citations") or []:
                    cites += 1
                    total_cites += 1
                    if not str(cit.get("url") or "").startswith(("http://", "https://")):
                        c.err(f"questions/{key}/{slug}: invalid citation url")
                    dom_models.setdefault(cit.get("domain"), set()).add(r.get("model_id"))
                    top_domains[cit.get("domain")] = top_domains.get(cit.get("domain"), 0) + 1
            named = [t for t in top1 if t]
            distinct = len(set(named))
            if stats.get("distinct_top_brands") != distinct:
                c.err(f"questions/{key}/{slug}: stats.distinct_top_brands {stats.get('distinct_top_brands')} != {distinct}")
            if stats.get("total_citations") != cites:
                c.err(f"questions/{key}/{slug}: stats.total_citations {stats.get('total_citations')} != {cites}")
            if cites == 0:
                c.err(f"questions/{key}/{slug}: no citations")
            td = stats.get("top_domain") or {}
            if td:
                if dom_models.get(td.get("domain"), set()) and len(dom_models[td["domain"]]) != td.get("models"):
                    c.err(f"questions/{key}/{slug}: top_domain models mismatch")
            c.inc("questions_checked")
        if total_q and cat.get("questions"):
            pass
    hl = qi.get("highlights") or []
    if len(hl) != 3:
        c.err(f"questions_index: expected 3 highlights, got {len(hl)}")
    for h in hl:
        for f in ("type", "type_label", "key", "category_name", "question_slug", "question_text", "headline", "metric", "detail"):
            if not h.get(f):
                c.err(f"highlight({h.get('type')}): missing {f}")
        if h.get("question_slug") not in slugs_by_key.get(h.get("key"), set()):
            c.err(f"highlight({h.get('type')}): question not found in questions/{h.get('key')}.json")
    if (qi.get("totals") or {}).get("questions") != total_q:
        c.err(f"questions_index: totals.questions {qi.get('totals', {}).get('questions')} != {total_q}")
    c.counts["question_categories"] = len(cats)
    c.counts["question_responses"] = total_resp
    c.counts["question_citations"] = total_cites


def check_global_index(c: Checker):
    """Validate the v5 global (language=en) comparison snapshot."""
    gi_path = DATA / "global_index.json"
    if not gi_path.exists():
        c.err("global_index.json missing")
        return
    gi = load(gi_path)
    cats = gi.get("categories") or []
    if gi.get("language") != "en":
        c.err("global_index: language != en")
    if not (10 <= len(cats) <= 15):
        c.warn(f"global_index: {len(cats)} categories (expected 10~15)")
    if gi.get("count") != len(cats):
        c.err("global_index: count mismatch")
    for cat in cats:
        key = cat.get("key")
        p = DATA / "global" / f"{key}.json"
        if not p.exists():
            c.err(f"global/{key}.json missing")
            continue
        doc = load(p)
        if doc.get("language") != "en":
            c.err(f"global/{key}: language != en")
        docs = doc.get("documents") or {}
        if set(docs.keys()) != {"rankings", "matrix"}:
            c.err(f"global/{key}: documents keys {sorted(docs.keys())} != ['matrix','rankings']")
            continue
        rk, mx = docs["rankings"], docs["matrix"]
        if (rk.get("meta") or {}).get("language") != "en":
            c.err(f"global/{key}: rankings.meta.language != en")
        rows = rk.get("rankings") or []
        if len(rows) != 20:
            c.err(f"global/{key}: expected 20 rankings, got {len(rows)}")
        if [r.get("rank") for r in rows] != list(range(1, len(rows) + 1)):
            c.err(f"global/{key}: rankings not sequential")
        if rk.get("week_start") != doc.get("week_start") or rk.get("methodology_version") != doc.get("methodology_version"):
            c.err(f"global/{key}: week/methodology mismatch")
        surfaces = mx.get("surfaces") or []
        if len(surfaces) != 6:
            c.err(f"global/{key}: matrix surfaces {len(surfaces)} != 6")
        mrows = mx.get("rows") or []
        if len(mrows) != len(rows):
            c.warn(f"global/{key}: matrix rows {len(mrows)} != rankings {len(rows)}")
        rk_ids = {r.get("id") for r in rows}
        for mr in mrows:
            if mr.get("id") not in rk_ids:
                c.err(f"global/{key}: matrix row {mr.get('name')} not in rankings")
            cells = mr.get("cells") or []
            if len(cells) != len(surfaces):
                c.err(f"global/{key}: matrix row {mr.get('name')} cells != surfaces")
            if any(x.get("mentions", 0) > x.get("trials", 0) for x in cells):
                c.err(f"global/{key}: mentions > trials for {mr.get('name')}")
        exp_top5 = [
            {"rank": r.get("rank"), "name": r.get("name"), "slug": r.get("slug"), "score": r.get("score")}
            for r in rows[:5]
        ]
        if (cat.get("top5") or [])[:5] != exp_top5:
            c.err(f"global_index/{key}: top5 summary mismatch with global/{key}.json")
        src = doc.get("source") or {}
        if src.get("name") != "GenRank.com" or src.get("language") != "en":
            c.err(f"global/{key}: source attribution invalid")
        c.inc("global_categories")
    files = {p.stem for p in (DATA / "global").glob("*.json")}
    extra = files - {x.get("key") for x in cats}
    if extra:
        c.warn(f"global files not listed in global_index: {sorted(extra)}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--live-sample", type=int, default=0, help="compare N categories' rankings/matrix against the live API")
    args = ap.parse_args()
    c = Checker()
    meta = check_global(c)
    latest = meta.get("latest_week_start")
    curated = meta.get("curated") or []
    for item in curated:
        snap = load(DATA / "categories" / f"{item['key']}.json")
        check_snapshot(c, item["key"], snap, latest)
        c.inc("snapshots_checked")
    check_questions(c, meta)
    check_global_index(c)
    if args.live_sample:
        live_sample(c, meta, args.live_sample)

    print("=== GeoScope data validation ===")
    for k, v in c.counts.items():
        print(f"  {k}: {v}")
    if c.warnings:
        print(f"warnings ({len(c.warnings)}):")
        for w in c.warnings[:20]:
            print("  WARN", w)
    if c.errors:
        print(f"ERRORS ({len(c.errors)}):")
        for e in c.errors[:40]:
            print("  ERR", e)
        return 1
    print("OK: all checks passed")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
