// CNBC's quote endpoint: many symbols per request, no key. It refuses requests from real browsers on
// other sites, so prices are fetched here at refresh time and never by the page.
const BASE = 'https://quote.cnbc.com/quote-html-webservice/restQuote/symbolType/symbol?requestMethod=itv&noform=1&partnerId=2&fund=1&exthrs=1&output=json&symbols=';
export const quoteUrls = (symbols) => {
  const out = [];
  for (let i = 0; i < symbols.length; i += 50) out.push(BASE + symbols.slice(i, i + 50).map(encodeURIComponent).join('%7C'));
  return out;
};
export const quoteList = (json) => [json?.FormattedQuoteResult?.FormattedQuote || []].flat().filter((x) => x.code === 0 || x.code === '0');

const num = (s) => { const n = parseFloat(String(s ?? '').replace(/[,%+]/g, '')); return Number.isFinite(n) ? n : null; };
const UNITS = { T: 1e12, B: 1e9, M: 1e6 };

// x: one CNBC quote; closes: the symbol's recent daily closes, oldest first. → { p, c, pc, ts, cap }
export function parseQuote(x, closes = []) {
  const p = num(x.last);
  if (!p) return null;
  const time = String(x.last_time || '');
  const timed = time.includes('T');
  let c = x.change === 'UNCH' ? 0 : num(x.change);
  // Before a market opens, its quote is yesterday's close marked "unchanged" with a bare date. Show
  // that session's real move instead, from the close before it.
  if (!timed && !c && closes.length > 1) {
    const last = closes.at(-1);
    c = p - (Math.abs(last - p) / p < 1e-4 ? closes.at(-2) : last);
  }
  if (c == null) return null;
  // "-0500" → "-05:00": some browsers can't parse the offset without its colon.
  const ts = timed ? Date.parse(time.replace(/([+-]\d\d)(\d\d)$/, '$1:$2')) : Date.parse(`${time}T12:00:00Z`);
  const cap = num(x.mktcapView) * (UNITS[String(x.mktcapView || '').at(-1)] || 1);
  const r = (n, d) => +n.toFixed(d);
  return { p: r(p, 4), c: r(c, 4), pc: r((c / (p - c)) * 100, 2), ts: ts || null, ...(cap && { cap }) };
}
