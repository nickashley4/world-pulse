// Markets: stock indexes, commodities and ~50 widely followed companies, each with the headlines that
// explain it. Prices and daily closes come from CNBC, headlines from trusted outlets via Google News
// and the business feeds below. Anything that fails to load keeps its value from the previous run.
import fs from 'node:fs/promises';
import { parseFeed } from './rss.mjs';
import { trustOf, host } from './sources.mjs';
import { quoteUrls, quoteList, parseQuote } from './quotes.mjs';

const US = [['.SPX', 'S&P 500'], ['.IXIC', 'Nasdaq'], ['.DJI', 'Dow Jones'], ['.RUT', 'Russell 2000']];
const ASSETS = [['US10Y', '10-yr Treasury', 'yield'], ['@LCO.1', 'Brent crude', '$'], ['@GC.1', 'Gold', '$'], ['BTC.CM=', 'Bitcoin', '$'], ['EUR=', 'Euro in dollars', '$'], ['.VIX', 'VIX (volatility)', '']];
// The headline index of each country's market, keyed by the globe's place key.
const WORLD = [
  ['.N225', 'Nikkei 225', 'JPN'], ['.SSEC', 'Shanghai Composite', 'CHN'], ['.NSEI', 'Nifty 50', 'IND'], ['.KS11', 'KOSPI', 'KOR'],
  ['.TWII', 'TAIEX', 'TWN'], ['.AXJO', 'ASX 200', 'AUS'], ['.STI', 'Straits Times', 'SGP'], ['.KLSE', 'KLCI', 'MYS'],
  ['.SETI', 'SET', 'THA'], ['.PSI', 'PSEi', 'PHL'], ['.VNI', 'VN-Index', 'VNM'], ['.NZ50', 'NZX 50', 'NZL'], ['.HSI', 'Hang Seng', 'HKG'],
  ['.FTSE', 'FTSE 100', 'GBR'], ['.GDAXI', 'DAX', 'DEU'], ['.FCHI', 'CAC 40', 'FRA'], ['.FTMIB', 'FTSE MIB', 'ITA'],
  ['.IBEX', 'IBEX 35', 'ESP'], ['.AEX', 'AEX', 'NLD'], ['.SSMI', 'SMI', 'CHE'], ['.OMXS30', 'OMX Stockholm 30', 'SWE'],
  ['.XU100', 'BIST 100', 'TUR'], ['.TA125', 'TA-125', 'ISR'], ['.EGX30', 'EGX 30', 'EGY'],
  ['.GSPTSE', 'S&P/TSX', 'CAN'], ['.MXX', 'S&P/BMV IPC', 'MEX'], ['.BVSP', 'Bovespa', 'BRA'],
];
// [symbol, name, pattern a headline must match, search terms]. The last two default to the name.
const STOCKS = [
  ['NVDA', 'Nvidia'], ['AAPL', 'Apple'], ['MSFT', 'Microsoft'], ['GOOGL', 'Alphabet', /\b(Alphabet|Google)\b/, 'Alphabet OR Google'],
  ['AMZN', 'Amazon'], ['META', 'Meta', /\bMeta\b/, '"Meta Platforms" OR "Meta stock"'], ['SPCX', 'SpaceX'], ['ANT', 'Anthropic'], ['TSM', 'TSMC', /\b(TSMC|Taiwan Semiconductor)\b/],
  ['AVGO', 'Broadcom'], ['TSLA', 'Tesla'], ['BRK.B', 'Berkshire Hathaway', /\b(Berkshire|Buffett)\b/], ['LLY', 'Eli Lilly', /\bLilly\b/],
  ['WMT', 'Walmart'], ['MU', 'Micron'], ['JPM', 'JPMorgan', /\bJP ?Morgan\b/], ['V', 'Visa', /\bVisa\b(?! (rules?|fees?|holders?|applica\w*|program|ban|waiver|restrictions?|polic\w*|bond))/, '"Visa Inc" OR "Visa stock" OR "Visa Mastercard"'],
  ['AMD', 'AMD', /\b(AMD|Advanced Micro Devices)\b/], ['XOM', 'Exxon Mobil', /\bExxon/, 'Exxon'], ['JNJ', 'Johnson & Johnson', /\b(Johnson & Johnson|J&J)/], ['MA', 'Mastercard'],
  ['PLTR', 'Palantir'], ['COST', 'Costco'], ['CVX', 'Chevron'], ['KO', 'Coca-Cola', /\b(Coca-Cola|Coke)\b/], ['ORCL', 'Oracle'],
  ['HD', 'Home Depot'], ['BAC', 'Bank of America', /\b(Bank of America|BofA)\b(?! (says|sees|upgrades|downgrades|names))/], ['UNH', 'UnitedHealth'], ['INTC', 'Intel', /\bIntel\b/, '"Intel stock" OR "Intel chip"'],
  ['RTX', 'RTX', /\b(RTX|Raytheon)\b/, 'Raytheon OR "RTX Corp"'], ['CAT', 'Caterpillar'], ['NFLX', 'Netflix'], ['GS', 'Goldman Sachs', /\bGoldman\b(?!.* (says|sees|stock picks))/],
  ['DIS', 'Disney'], ['MCD', "McDonald's", /\bMcDonald[’']s\b/], ['PFE', 'Pfizer'], ['LMT', 'Lockheed Martin', /\bLockheed\b/],
  ['BA', 'Boeing'], ['UBER', 'Uber'], ['SBUX', 'Starbucks'], ['GM', 'General Motors', /\b(General Motors|GM)\b/], ['TGT', 'Target', /\bTarget(?:[’']s)?\b(?! price)/, '"Target Corp" OR "Target stock" OR "Target stores"'],
  ['DAL', 'Delta Air Lines', /\bDelta\b/, '"Delta Air Lines"'], ['F', 'Ford', /\bFord\b/, '"Ford Motor" OR "Ford stock"'], ['NKE', 'Nike'],
];
const FEEDS = [
  ['The Wall Street Journal', 'https://feeds.content.dowjones.io/public/rss/RSSMarketsMain'],
  ['CNBC', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10000664'],
  ['CNBC', 'https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258'],
  ['MarketWatch', 'https://feeds.content.dowjones.io/public/rss/mw_topstories'],
];
const HISTORY = 21; // trading days in the month chart
const DAY = 864e5;
const NEWS_DAYS = 7;
// Company searches ask these newsrooms only. An open search is mostly syndicated stock tips, which
// also reach otherwise trusted sites (Yahoo Finance, The Globe and Mail's market pages).
const NEWSROOMS = ['reuters.com', 'bloomberg.com', 'wsj.com', 'cnbc.com', 'apnews.com', 'ft.com', 'nytimes.com', 'marketwatch.com', 'barrons.com', 'axios.com', 'bbc.com', 'cnn.com', 'npr.org', 'cbsnews.com', 'nbcnews.com', 'washingtonpost.com', 'theguardian.com', 'theverge.com', 'politico.com', 'fortune.com'];
const SITES = NEWSROOMS.map((d) => `site:${d}`).join(' OR ');
// Stock-tip bait, robo-written filings notes and advice columns: about a stock, but not news.
const BAIT = /\b(should you|should i|am i|my (brother|sister|parents?|wife|husband|friend|son|daughter)|(a|the) (better )?(buy|sell)\b|buy (now|the dip|before)|buying|predict\w*|here[’']s (why|how|what|where)|where will|invested|motley|millionaire|(best|top|favorite|stock) (\w+ )?(stocks?|picks?)|\d+ (\w+ )?(stocks?|reasons|things|etfs?)|price target|(up|down)grades?|analyst calls|options (activity|traders)|trading (up|down)|shares (sold|bought|acquired)|trust|llc|jim cramer|stock (quotes?|price|chart)|(out|under)performs? (competitors|monday|tuesday|wednesday|thursday|friday)|(still|but) (out|under)performs|compared to competitors|financials|sec filings|analyst estimates|forecasts|webcast|final trades|trade tracker|stocks that explain|newsletter|(jp ?morgan|goldman|bofa)([’']s \w+)? (says|sees|bets)|according to \w+|etf price|transcript|market talk|dollar index|sommelier|gift\w*|cramer|deals? to shop|coupon|review|how to|watch live|live updates)\b|\?$|^\S+ \| /i;
const MOVES = /\b(stocks?|shares?|earnings|revenue|profits?|sales|forecast|guidance|deal|merger|acqui\w*|buy|lawsuit|sues?|probe|investigat\w*|layoffs?|cuts?|recall|tariffs?|antitrust|CEO|record|plung\w*|soar\w*|slid\w*|surg\w*|falls?|rises?|drops?|jumps?|sinks?|tumbl\w*)\b/i;
const MARKET = /\b(stocks?|wall street|markets?|nasdaq|dow|s&p|fed|federal reserve|rate (hike|cut)s?|interest rates?|inflation|bonds?|yields?|treasur\w*|oil|crude|gold|bitcoin|crypto\w*|tariffs?|earnings|dollar|yen|euro|econom\w*|jobs|recession|central banks?|banks?|ipo|merger|billion|trillion|exports?|consumer spending)\b/i;

const words = (t) => new Set(t.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 3));
function distinct(list, n, perOutlet = 2) {
  const out = [];
  for (const x of list) {
    const w = words(x.t);
    if (out.filter((y) => y.n === x.n).length >= perOutlet) continue;
    if (out.some((y) => { const o = words(y.t); return [...w].filter((k) => o.has(k)).length >= 0.5 * Math.min(w.size, o.size); })) continue;
    out.push(x);
    if (out.length === n) break;
  }
  return out;
}

export async function loadMarkets({ fetchText, outPath, log = console.log }) {
  const now = Date.now();
  let prev = {};
  try { prev = JSON.parse(await fs.readFile(outPath, 'utf8')); } catch {}
  const json = async (u) => { const t = await fetchText(u, 2); try { return t ? JSON.parse(t) : null; } catch { return null; } };
  const each = async (list, n, fn) => { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]); })); };

  // Daily closes. U.S. symbols share one list of trading dates; other markets only need their last two closes.
  const bars = {};
  const charted = [...US, ...STOCKS, ...WORLD, ...ASSETS].map(([s]) => s);
  const loadBars = async (s) => {
    const j = await json(`https://ts-api.cnbc.com/harmony/app/charts/1M.json?symbol=${encodeURIComponent(s)}`);
    const b = j?.barData?.priceBars?.map((x) => [`${x.tradeTime.slice(0, 4)}-${x.tradeTime.slice(4, 6)}-${x.tradeTime.slice(6, 8)}`, +x.close]).filter(([, c]) => c > 0);
    if (b?.length) bars[s] = b;
  };
  await each(charted, 5, loadBars);
  await each(charted.filter((s) => !bars[s]), 2, loadBars); // CNBC sometimes answers a burst with an empty chart
  const dates = bars['.SPX']?.slice(-HISTORY).map(([d]) => d) || prev.dates || [];
  const h = {};
  const monthly = new Set([...US, ...STOCKS].map(([s]) => s));
  for (const s of charted) {
    if (!bars[s]) { if (prev.h?.[s] && String(prev.dates) === String(dates)) h[s] = prev.h[s]; continue; }
    if (!monthly.has(s)) { h[s] = bars[s].slice(-2).map(([, c]) => c); continue; }
    const by = new Map(bars[s]);
    h[s] = dates.map((d) => by.get(d) ?? null);
  }

  const q = {};
  for (const u of quoteUrls(charted)) {
    for (const x of quoteList(await json(u))) {
      const v = parseQuote(x, (h[x.symbol] || []).filter(Boolean));
      if (v) q[x.symbol] = v;
    }
  }
  const stale = charted.filter((s) => !q[s]);
  for (const s of stale) if (prev.q?.[s]) q[s] = prev.q[s];

  const news = {};
  await each(STOCKS, 4, async ([s, name, rx, query]) => {
    const match = rx || new RegExp(`\\b${name}\\b`);
    const u = `https://news.google.com/rss/search?q=${encodeURIComponent(`${query ? `(${query})` : `"${name}"`} (${SITES}) when:${NEWS_DAYS}d`)}&hl=en-US&gl=US&ceid=US:en`;
    const xml = await fetchText(u);
    const list = !xml ? null : parseFeed(xml).map((r) => {
      const d = host(r.srcUrl || '');
      const n = r.srcName || d;
      const t = (r.title.endsWith(` - ${n}`) ? r.title.slice(0, -n.length - 3) : r.title).replace(/^(exclusive( \||:)|watch) /i, '').replace(/ - The Athletic$/, '');
      const w = NEWSROOMS.some((x) => d === x || d.endsWith(`.${x}`)) && (trustOf(d, null, new Map())?.w || 2);
      const ts = Date.parse(r.date);
      if (!w || !ts || ts < now - NEWS_DAYS * DAY || t.length < 20 || !match.test(t) || BAIT.test(t)) return null;
      return { t, u: r.link, n, ts, r: w + (MOVES.test(t) ? 2 : 0) - (now - ts) / DAY / 1.5 };
    }).filter(Boolean).sort((a, b) => b.r - a.r);
    const keep = (list || prev.news?.[s] || []).filter((x) => x.ts > now - NEWS_DAYS * DAY);
    const top = distinct(keep, 4).map(({ t, u: link, n, ts }) => ({ t, u: link, n, ts }));
    if (top.length) news[s] = top;
  });

  const heads = [];
  await each(FEEDS, 4, async ([n, u]) => {
    const xml = await fetchText(u);
    for (const r of xml ? parseFeed(xml) : []) {
      const ts = Date.parse(r.date);
      if (ts > now - 2 * DAY && ts < now + 3600e3 && r.link && MARKET.test(r.title) && !BAIT.test(r.title)) heads.push({ t: r.title, u: r.link, n, ts });
    }
  });
  const head = distinct(heads.sort((a, b) => b.ts - a.ts), 8, 3);

  const row = ([s, n]) => ({ s, n });
  const has = (x) => q[x.s];
  const data = {
    at: new Date(now).toISOString(), dates,
    us: US.map(row).filter(has),
    assets: ASSETS.map(([s, n, f]) => ({ s, n, f })).filter(has),
    world: WORLD.map(([s, n, k]) => ({ s, n, k: `c:${k}` })).filter(has),
    stocks: STOCKS.map(row).filter(has).sort((a, b) => (q[b.s].cap || 0) - (q[a.s].cap || 0)),
    q, h, news, head: head.length ? head : prev.head || [],
  };
  if (!data.us.length) { log('Markets: no quotes, kept the previous file'); return prev.q ? prev : null; }
  await fs.writeFile(outPath, JSON.stringify(data));
  log(`Markets: ${Object.keys(q).length} quotes${stale.length ? ` (${stale.join(', ')} failed)` : ''}, headlines for ${Object.keys(news).length} of ${STOCKS.length} companies, ${head.length} market stories`);
  return data;
}
