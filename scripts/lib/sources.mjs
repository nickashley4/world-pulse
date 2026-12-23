// Trusted sources. Curated feeds are read directly; Google News search is used only as a
// discovery index and every result is filtered against the domain allowlist below.

export const FEEDS = [
  { id: 'bbc-world', url: 'https://feeds.bbci.co.uk/news/world/rss.xml', name: 'BBC News', domain: 'bbc.com' },
  ...['africa', 'asia', 'europe', 'latin_america', 'middle_east', 'us_and_canada'].map((r) => ({
    id: `bbc-${r}`, url: `https://feeds.bbci.co.uk/news/world/${r}/rss.xml`, name: 'BBC News', domain: 'bbc.com',
  })),
  { id: 'bbc-science', url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', name: 'BBC News', domain: 'bbc.com', hint: 'science' },
  { id: 'bbc-sport', url: 'https://feeds.bbci.co.uk/sport/rss.xml', name: 'BBC Sport', domain: 'bbc.com', hint: 'sports' },
  { id: 'npr-world', url: 'https://feeds.npr.org/1004/rss.xml', name: 'NPR', domain: 'npr.org' },
  { id: 'npr-national', url: 'https://feeds.npr.org/1003/rss.xml', name: 'NPR', domain: 'npr.org', us: true },
  { id: 'npr-politics', url: 'https://feeds.npr.org/1014/rss.xml', name: 'NPR', domain: 'npr.org', us: true },
  { id: 'npr-science', url: 'https://feeds.npr.org/1007/rss.xml', name: 'NPR', domain: 'npr.org', hint: 'science' },
  { id: 'aljazeera', url: 'https://www.aljazeera.com/xml/rss/all.xml', name: 'Al Jazeera', domain: 'aljazeera.com' },
  { id: 'guardian-world', url: 'https://www.theguardian.com/world/rss', name: 'The Guardian', domain: 'theguardian.com' },
  { id: 'dw', url: 'https://rss.dw.com/rdf/rss-en-world', name: 'DW', domain: 'dw.com' },
  { id: 'france24', url: 'https://www.france24.com/en/rss', name: 'France 24', domain: 'france24.com' },
  { id: 'un-news', url: 'https://news.un.org/feed/subscribe/en/news/all/rss.xml', name: 'UN News', domain: 'news.un.org' },
  { id: 'pbs', url: 'https://www.pbs.org/newshour/feeds/rss/headlines', name: 'PBS News', domain: 'pbs.org', us: true },
  { id: 'cbc-world', url: 'https://www.cbc.ca/webfeed/rss/rss-world', name: 'CBC News', domain: 'cbc.ca' },
  // Outlets around the world that Google News only partly covers.
  { id: 'nyt-world', url: 'https://rss.nytimes.com/services/xml/rss/nyt/World.xml', name: 'The New York Times', domain: 'nytimes.com' },
  { id: 'wsj-world', url: 'https://feeds.content.dowjones.io/public/rss/RSSWorldNews', name: 'The Wall Street Journal', domain: 'wsj.com' },
  { id: 'cbs-world', url: 'https://www.cbsnews.com/latest/rss/world', name: 'CBS News', domain: 'cbsnews.com' },
  { id: 'abc-intl', url: 'https://abcnews.go.com/abcnews/internationalheadlines', name: 'ABC News', domain: 'abcnews.go.com' },
  { id: 'propublica', url: 'https://www.propublica.org/feeds/propublica/main', name: 'ProPublica', domain: 'propublica.org', us: true },
  { id: 'sky-world', url: 'https://feeds.skynews.com/feeds/rss/world.xml', name: 'Sky News', domain: 'news.sky.com' },
  { id: 'independent-world', url: 'https://www.independent.co.uk/news/world/rss', name: 'The Independent', domain: 'independent.co.uk' },
  { id: 'euronews', url: 'https://www.euronews.com/rss?level=theme&name=news', name: 'Euronews', domain: 'euronews.com' },
  { id: 'lemonde', url: 'https://www.lemonde.fr/en/rss/une.xml', name: 'Le Monde', domain: 'lemonde.fr' },
  { id: 'rfi', url: 'https://www.rfi.fr/en/rss', name: 'RFI', domain: 'rfi.fr' },
  { id: 'rte', url: 'https://www.rte.ie/feeds/rss/?index=/news/', name: 'RTÉ', domain: 'rte.ie' },
  { id: 'kyiv-independent', url: 'https://kyivindependent.com/news-archive/rss/', name: 'The Kyiv Independent', domain: 'kyivindependent.com' },
  { id: 'scmp', url: 'https://www.scmp.com/rss/91/feed', name: 'South China Morning Post', domain: 'scmp.com' },
  { id: 'thehindu', url: 'https://www.thehindu.com/news/international/feeder/default.rss', name: 'The Hindu', domain: 'thehindu.com' },
  { id: 'dawn', url: 'https://www.dawn.com/feeds/home', name: 'Dawn', domain: 'dawn.com' },
  { id: 'cna', url: 'https://www.channelnewsasia.com/api/v1/rss-outbound-feed?_format=xml&category=6311', name: 'CNA', domain: 'channelnewsasia.com' },
  { id: 'straitstimes', url: 'https://www.straitstimes.com/news/world/rss.xml', name: 'The Straits Times', domain: 'straitstimes.com' },
  { id: 'japantimes', url: 'https://www.japantimes.co.jp/feed/', name: 'The Japan Times', domain: 'japantimes.co.jp' },
  { id: 'abc-au', url: 'https://www.abc.net.au/news/feed/51120/rss.xml', name: 'ABC News (Australia)', domain: 'abc.net.au' },
  { id: 'africanews', url: 'https://www.africanews.com/feed/rss', name: 'Africanews', domain: 'africanews.com' },
  { id: 'dailymaverick', url: 'https://www.dailymaverick.co.za/dmrss/', name: 'Daily Maverick', domain: 'dailymaverick.co.za' },
  { id: 'mercopress', url: 'https://en.mercopress.com/rss/', name: 'MercoPress', domain: 'mercopress.com' },
  { id: 'mexiconewsdaily', url: 'https://mexiconewsdaily.com/feed/', name: 'Mexico News Daily', domain: 'mexiconewsdaily.com' },
  { id: 'globalnews-world', url: 'https://globalnews.ca/world/feed/', name: 'Global News', domain: 'globalnews.ca' },
  { id: 'phys', url: 'https://phys.org/rss-feed/', name: 'Phys.org', domain: 'phys.org', hint: 'science' },
  // ESPN's RSS feeds answer data-center IPs with an empty 202, so `api` feeds read its JSON news instead.
  { id: 'espn', url: 'https://now.core.api.espn.com/v1/sports/news?limit=50', api: true, name: 'ESPN', domain: 'espn.com', hint: 'sports' },
  { id: 'nasa', url: 'https://www.nasa.gov/news-release/feed/', name: 'NASA', domain: 'nasa.gov', hint: 'space' },
  { id: 'space', url: 'https://www.space.com/feeds/all', name: 'Space.com', domain: 'space.com', hint: 'space' },
  { id: 'spacenews', url: 'https://spacenews.com/feed/', name: 'SpaceNews', domain: 'spacenews.com', hint: 'space' },
  { id: 'nsf', url: 'https://www.nasaspaceflight.com/feed/', name: 'NASASpaceflight', domain: 'nasaspaceflight.com', hint: 'space' },
  { id: 'sfn', url: 'https://spaceflightnow.com/feed/', name: 'Spaceflight Now', domain: 'spaceflightnow.com', hint: 'space' },
  { id: 'esa', url: 'https://www.esa.int/rssfeed/Our_Activities/Space_Science', name: 'ESA', domain: 'esa.int', hint: 'space' },
  { id: 'universetoday', url: 'https://www.universetoday.com/rss.xml', name: 'Universe Today', domain: 'universetoday.com', hint: 'space' },
];

// Topic searches that surface "big" or "cool" stories anywhere in the world.
export const TOPIC_QUERIES = [
  '"White House"', 'Congress', '"Supreme Court"', '"United States"', 'ceasefire', 'protests', 'election results',
  'earthquake', 'hurricane OR typhoon OR cyclone', 'wildfire', 'volcano', 'flooding',
  '"scientists" discover', '"rocket launch"', 'NASA', 'archaeologists', 'festival', 'UNESCO', 'museum',
  '"World Cup"', 'Olympics', '"Grand Prix"', 'championship', '"Premier League"',
  // Space: agencies, private companies (launch + Earth/space observation), and discoveries.
  'SpaceX', '"Blue Origin"', '"Rocket Lab"', 'Starship', 'Artemis NASA', '"James Webb" telescope', 'Hubble', '"Vera Rubin Observatory"',
  'exoplanet', 'astronomers', '"space station"', 'ISRO', 'JAXA', '"Planet Labs"', '"Firefly Aerospace"', '"Intuitive Machines"',
  '"solar flare" OR aurora', '"Mars rover"', 'asteroid', 'ESA spacecraft', '"black hole"',
];

const T1 = ['apnews.com', 'reuters.com', 'bbc.com', 'bbc.co.uk', 'npr.org', 'pbs.org', 'nytimes.com', 'washingtonpost.com', 'wsj.com', 'bloomberg.com', 'ft.com', 'economist.com', 'theguardian.com', 'aljazeera.com', 'dw.com', 'france24.com', 'news.un.org', 'afp.com', 'nasa.gov'];
const T2 = ['cnn.com', 'abcnews.go.com', 'abcnews.com', 'cbsnews.com', 'nbcnews.com', 'foxnews.com', 'usatoday.com', 'axios.com', 'politico.com', 'politico.eu', 'thehill.com', 'latimes.com', 'time.com', 'theatlantic.com', 'cnbc.com', 'propublica.org', 'semafor.com', 'marketwatch.com',
  'espn.com', 'cbssports.com', 'nbcsports.com', 'foxsports.com', 'si.com', 'skysports.com', 'nfl.com', 'nba.com', 'mlb.com', 'nhl.com', 'olympics.com', 'fifa.com', 'uefa.com', 'formula1.com',
  'cbc.ca', 'abc.net.au', 'scmp.com', 'japantimes.co.jp', 'thehindu.com', 'indianexpress.com', 'hindustantimes.com', 'timesofindia.indiatimes.com', 'dawn.com', 'straitstimes.com', 'channelnewsasia.com', 'koreaherald.com', 'koreatimes.co.kr', 'yna.co.kr', 'asia.nikkei.com',
  'kyivindependent.com', 'timesofisrael.com', 'haaretz.com', 'euronews.com', 'rferl.org', 'voanews.com', 'rfi.fr', 'lemonde.fr', 'spiegel.de', 'independent.co.uk', 'telegraph.co.uk', 'thetimes.com', 'news.sky.com', 'irishtimes.com', 'rte.ie',
  'africanews.com', 'theeastafrican.co.ke', 'nation.africa', 'premiumtimesng.com', 'news24.com', 'dailymaverick.co.za', 'mercopress.com', 'batimes.com.ar', 'mexiconewsdaily.com', 'smh.com.au', 'nzherald.co.nz', 'rnz.co.nz', 'globalnews.ca', 'ctvnews.ca', 'theglobeandmail.com',
  'space.com', 'spacenews.com', 'nasaspaceflight.com', 'spaceflightnow.com', 'universetoday.com', 'esa.int', 'eso.org', 'noirlab.edu', 'stsci.edu', 'planetary.org', 'skyandtelescope.org', 'earthsky.org', 'spacepolicyonline.com', 'phys.org', 'spacex.com', 'blueorigin.com', 'rocketlabcorp.com', 'rocketlabusa.com', 'isro.gov.in', 'jaxa.jp', 'planet.com', 'science.org', 'nature.com', 'scientificamerican.com', 'newscientist.com', 'nationalgeographic.com', 'smithsonianmag.com', 'livescience.com', 'arstechnica.com', 'theverge.com',
  'variety.com', 'hollywoodreporter.com', 'billboard.com', 'rollingstone.com', 'weather.com', 'foxweather.com'];

const BLOCK = new Set(['wnd.com', 'wsws.org']);
const LOCAL_TV = /^(?:[kw][a-z]{2,3}(?:tv)?\d{0,2}|(?:abc|nbc|cbs|fox)\d{1,2}[a-z]*|\d{1,2}(?:abc|nbc|cbs|news)[a-z]*|[a-z]{4,12}\d{1,2})\.(?:com|org|tv)$/;

const tier = new Map([...T1.map((d) => [d, 3]), ...T2.map((d) => [d, 2])]);

export function host(u) {
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

export function trustOf(dom, q, outletStates) {
  if (!dom || BLOCK.has(dom) || /wire\.usatoday\.com$/.test(dom)) return null;
  const parts = dom.split('.');
  for (let i = 0; i < parts.length - 1; i++) {
    const cand = parts.slice(i).join('.');
    if (tier.has(cand)) return { w: tier.get(cand) };
    if (outletStates.has(cand)) return { w: 1.5, st: outletStates.get(cand) };
  }
  if (q?.startsWith('s:') && LOCAL_TV.test(dom)) return { w: 1, local: true };
  return null;
}

// Headlines that are filler, not news.
const BLOCKED = [
  /^(live|watch|video|photos?|in pictures|opinion|quiz|podcast|listen|newsletter|sponsored)\b/i,
  /\b(horoscope|crossword|wordle|connections hints|coupon|promo code|recipes?|obituar\w*|lottery|powerball|mega millions)\b/i,
  /\b(how to watch|where to watch|live stream|livestream|what time|tv channel|injury report|best bets|expert picks|picks against the spread|odds and|odds,|predictions? and|mock draft|power rankings|fantasy football|fantasy baseball|player props)\b/i,
  /\b(deals? of the|best .{0,30} to buy|things to do|week in review|letters to the editor|stock price|shares (rise|fall|jump|slide)|traffic alert|weather forecast)\b/i,
  /\b(ranked|ranking every|top \d+ )\b/i,
  /\b(news, rumors|rumors, updates|preview and prediction|prediction and preview|how to bet|betting:|week \d+ picks|cfb picks|picks for week|game thread|depth chart)\b/i,
  /\bpreview - \d{2}\/\d{2}\/\d{4}\b/i,
  // Space-site filler: entertainment, shopping, history, and the APOD post (shown separately).
  /\b(sci-fi|movies?|tv shows?|trailer|star wars|star trek|video games?|lego|binoculars|telescope deals|best telescopes?|gift guide|on this day in space|APOD|night sky this week|what's up|hair tips|season \d+|episode \d+)\b/i,
];
export const isBlockedTitle = (t) => t.length < 18 || BLOCKED.some((r) => r.test(t));
