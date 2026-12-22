const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36'; // keep current: ESPN's bot filter returns an empty 202 to stale Chrome versions
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const fetchErrors = new Map(); // url → why its last fetch failed
export async function fetchText(url, tries = 3) {
  let why = '';
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA, accept: 'application/rss+xml,application/xml,text/xml,*/*' }, signal: AbortSignal.timeout(20000) });
      if (r.ok) {
        const text = await r.text();
        if (text.trim()) return text;
        why = `empty response, HTTP ${r.status}`;
        break;
      }
      why = `HTTP ${r.status}`;
      if (r.status === 429 || r.status >= 500) { await sleep(2000 * (i + 1)); continue; }
      break;
    } catch (e) { why = e.name === 'TimeoutError' ? 'timeout' : e.cause?.code || e.message; await sleep(1000 * (i + 1)); }
  }
  fetchErrors.set(url, why);
  return null;
}
