// Refresh only docs/data/markets.json. Quick enough to run in the workflow slots that skip a full refresh.
import path from 'node:path';
import { fetchText } from './lib/fetch.mjs';
import { loadMarkets } from './lib/markets.mjs';

await loadMarkets({ fetchText, outPath: path.resolve(import.meta.dirname, '..', 'docs', 'data', 'markets.json') });
