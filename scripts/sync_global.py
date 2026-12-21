#!/usr/bin/env python3
"""GenRank.com API v2 (language=en) -> GeoScope global comparison snapshot builder.

GeoScope's main snapshot is the Korean index (language=ko). GenRank.com API v2 exposes
the same category keys on the English (global / North America) index with `language=en`.
This script collects, for a small set of core categories that exist on both indexes,
the two documents needed for a like-for-like "한국 vs 글로벌 AI 갭" comparison:

  - /categories/{key}/rankings?language=en&limit=20
  - /categories/{key}/matrix?language=en&limit=20

Output:
  public/data/global/{key}.json   one file per category (rankings + matrix, verbatim)
  public/data/global_index.json   manifest: which categories have global data + top 5

Budget: 2 API calls per category (14 categories = 28 calls, within the 20-30 call
target the brief allows). The key is read ONLY from the GENRANK_API_KEY environment
variable and is never written to disk or printed.

Usage:
  GENRANK_API_KEY=grk_... python3 scripts/sync_global.py
  GENRANK_API_KEY=grk_... python3 scripts/sync_global.py --only software-ai-assistants,products-food-coffee
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from sync_genrank import API_BASE, GenRankClient, write_json  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "public" / "data"
GLOBAL_DIR = DATA_DIR / "global"
RAW_AUDIT_DIR = ROOT / "raw" / "audit"

LANGUAGE = "en"

# Core categories that exist on BOTH the Korean and the English index (same key).
# Chosen so the comparison covers AI tools, electronics, appliances, food & drink,
# streaming, travel, fitness, telecom, vehicles and finance.
GLOBAL_CURATED: list[str] = [
    "software-ai-assistants",
    "software-ai",
    "products-electronics-phones",
    "products-electronics-computers",
    "products-home-appliances-major",
    "products-food-coffee",
    "products-food-beer",
    "software-entertainment-videostreaming",
    "services-travel-airlines",
    "services-travel-booking",
    "services-fitness-gyms",
    "services-telecom-mobile",
    "products-vehicles",
    "services-financial-creditcards",
]

ENDPOINTS: list[tuple[str, str, dict[str, str]]] = [
    ("rankings", "/categories/{key}/rankings", {"language": LANGUAGE, "limit": "20"}),
    ("matrix", "/categories/{key}/matrix", {"language": LANGUAGE, "limit": "20"}),
]


def _now_iso() -> str:
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def endpoint_url(key: str, path: str, params: dict[str, str]) -> str:
    q = "&".join(f"{k}={v}" for k, v in params.items())
    return f"{API_BASE}{path.format(key=key)}?{q}"


def fetch_global_category(client: GenRankClient, key: str) -> dict:
    docs: dict[str, dict] = {}
    for name, path, params in ENDPOINTS:
        docs[name] = client.get(path.format(key=key), params)

    rankings = docs["rankings"]
    matrix = docs["matrix"]
    meta_lang = (rankings.get("meta") or {}).get("language")
    if meta_lang != LANGUAGE:
        raise RuntimeError(f"{key}: rankings meta.language={meta_lang!r} (expected {LANGUAGE!r})")
    if not rankings.get("rankings"):
        raise RuntimeError(f"{key}: english rankings empty")
    if len(matrix.get("surfaces") or []) != 6 or not matrix.get("rows"):
        raise RuntimeError(f"{key}: english matrix missing 6 surfaces or rows")

    cat = rankings.get("category") or {}
    ko_cat = cat
    name_ko = ko_cat.get("name_ko") or key
    name_en = ko_cat.get("name_en") or cat.get("name") or key

    snap = {
        "key": key,
        "language": LANGUAGE,
        "name_ko": name_ko,
        "name_en": name_en,
        "level": cat.get("level"),
        "geo_mode": cat.get("geo_mode"),
        "week_start": rankings.get("week_start"),
        "previous_week": rankings.get("previous_week"),
        "methodology_version": rankings.get("methodology_version"),
        "matrix_window": matrix.get("window") or {},
        "fetched_at": _now_iso(),
        "source": {
            "name": "GenRank.com",
            "language": LANGUAGE,
            "category_url": f"https://www.genrank.com/en-us/c/{key}",
            "endpoints": {
                name: endpoint_url(key, path, params) for name, path, params in ENDPOINTS
            },
        },
        "documents": docs,
    }
    write_json(GLOBAL_DIR / f"{key}.json", snap, compact=True)
    return snap


def build_index(snaps: list[dict]) -> dict:
    categories = []
    for snap in snaps:
        rows = (snap.get("documents", {}).get("rankings", {}) or {}).get("rankings", [])[:5]
        surfaces = (snap.get("documents", {}).get("matrix", {}) or {}).get("surfaces", [])
        categories.append(
            {
                "key": snap["key"],
                "name_ko": snap.get("name_ko"),
                "name_en": snap.get("name_en"),
                "week_start": snap.get("week_start"),
                "methodology_version": snap.get("methodology_version"),
                "brands_ranked": len((snap.get("documents", {}).get("rankings", {}) or {}).get("rankings", [])),
                "models": [s.get("model_id") for s in surfaces],
                "top5": [
                    {"rank": r.get("rank"), "name": r.get("name"), "slug": r.get("slug"), "score": r.get("score")}
                    for r in rows
                ],
                "fetched_at": snap.get("fetched_at"),
                "file": f"global/{snap['key']}.json",
            }
        )
    weeks = sorted({c["week_start"] for c in categories if c.get("week_start")})
    mvs = sorted({c["methodology_version"] for c in categories if c.get("methodology_version")})
    return {
        "generated_at": _now_iso(),
        "language": LANGUAGE,
        "api_base": API_BASE,
        "site": "https://www.genrank.com",
        "latest_week_start": max(weeks) if weeks else None,
        "weeks": weeks,
        "methodology_version": mvs[-1] if mvs else None,
        "count": len(categories),
        "categories": categories,
        "note": "각 파일의 documents.* 는 GenRank.com API v2 language=en 응답을 변형 없이 저장한 값입니다. "
        "한국어 스냅샷과 측정 주·방법론 버전이 다를 수 있습니다.",
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="", help="comma separated category keys")
    args = ap.parse_args()

    api_key = os.environ.get("GENRANK_API_KEY", "")
    if not api_key:
        print("GENRANK_API_KEY is not set (export it in the environment; never store it in files).", file=sys.stderr)
        return 2

    only = {k.strip() for k in args.only.split(",") if k.strip()}
    keys = [k for k in GLOBAL_CURATED if not only or k in only]
    missing = sorted(set(only) - set(GLOBAL_CURATED))
    if missing:
        print(f"warning: --only keys not in GLOBAL_CURATED: {missing}", file=sys.stderr)

    GLOBAL_DIR.mkdir(parents=True, exist_ok=True)
    RAW_AUDIT_DIR.mkdir(parents=True, exist_ok=True)

    client = GenRankClient(api_key)
    snaps: list[dict] = []
    for key in GLOBAL_CURATED:
        p = GLOBAL_DIR / f"{key}.json"
        if key not in keys:
            if p.exists():
                snaps.append(json.loads(p.read_text(encoding="utf-8")))
            continue
        print(f"Syncing global {key} (language=en) ...")
        snap = fetch_global_category(client, key)
        snaps.append(snap)
        print(
            f"  + {key}: week={snap['week_start']} mv={snap['methodology_version']} "
            f"rankings={len(snap['documents']['rankings'].get('rankings', []))} "
            f"matrix_rows={len(snap['documents']['matrix'].get('rows', []))} "
            f"day_left={client.day_remaining}"
        )

    index_doc = build_index(snaps)
    write_json(DATA_DIR / "global_index.json", index_doc, compact=False)

    audit = {
        "run_at": _now_iso(),
        "api_calls_this_run": client.calls,
        "day_quota_remaining": client.day_remaining,
        "month_quota_remaining": client.month_remaining,
        "global_category_count": index_doc["count"],
        "latest_week_start": index_doc["latest_week_start"],
        "methodology_version": index_doc["methodology_version"],
    }
    write_json(RAW_AUDIT_DIR / f"global-sync-{datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')}.json", audit, compact=False)

    print(
        f"Done. global categories={index_doc['count']} latest_week={index_doc['latest_week_start']} "
        f"mv={index_doc['methodology_version']} api_calls={client.calls} day_left={client.day_remaining}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
