// Cloudflare Pages Function — /data/* guard for retired v6–v11 data files (v12).
//
// The old snapshots (brands.json, index.json, questions_index.json, categories/, global/, …)
// were deleted from public/data in v12. Cloudflare Pages can keep serving a *retained copy*
// of a removed static asset for up to seven days ("asset retention"), so a plain removal
// would still answer 200 from the edge for a while. Pages Functions run before the retained
// copy is checked, so this function returns HTTP 404 for the retired paths and lets every
// current data file (/data/meta.json, /data/audit/*, /data/questions/*) through via next().

const RETIRED_PREFIXES = ['categories/', 'global/'];
const RETIRED_FILES = new Set([
  'brands.json',
  'briefing.json',
  'global_index.json',
  'index.json',
  'models.json',
  'questions_index.json',
  'questions_manifest.json',
  'sources.json',
]);

function isRetired(relPath) {
  if (RETIRED_FILES.has(relPath)) return true;
  return RETIRED_PREFIXES.some((prefix) => relPath.startsWith(prefix));
}

export async function onRequest(context) {
  const { pathname } = new URL(context.request.url);
  let rel = pathname.replace(/^\/data\//, '');
  try {
    rel = decodeURIComponent(rel);
  } catch {
    // keep raw
  }
  if (isRetired(rel)) {
    const body =
      '<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>404 · 삭제된 데이터 주소</title></head><body><h1>404</h1><p>이 데이터 주소는 v12에서 삭제되었습니다. 현재 데이터는 /data/audit/ 와 /data/questions/ 에만 있습니다.</p></body></html>';
    return new Response(body, {
      status: 404,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex',
      },
    });
  }
  return context.next();
}
