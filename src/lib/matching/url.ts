const TRACKING_PARAM =
  /^(utm_.*|s|searchid|sug|ref|refid|ref_id|trk|trackingid|tracking_id|fbclid|gclid|msclkid|mc_cid|mc_eid|_ga|_gl|source|src|campaign|mkt_tok)$/i;

export function cleanUrl(raw: string, base?: string): string | null {
  let url: URL;
  try {
    url = new URL(raw, base);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
  if (!/^#!?\//.test(url.hash)) url.hash = '';
  for (const key of [...url.searchParams.keys()]) {
    if (TRACKING_PARAM.test(key)) url.searchParams.delete(key);
  }
  url.searchParams.sort();
  return url.toString();
}

export function urlKey(raw: string, base?: string): string | null {
  const cleaned = cleanUrl(raw, base);
  if (!cleaned) return null;
  const url = new URL(cleaned);
  const host = url.host.replace(/^www\./, '');
  const path = url.pathname.replace(/\/+$/, '');
  return `${host}${path}${url.search}${url.hash}`.toLowerCase();
}
