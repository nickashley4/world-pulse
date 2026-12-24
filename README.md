# World Pulse

A 3D interactive globe of the past week's important and interesting events — world news, conflicts, disasters, science & space, sports, and culture — from trusted sources. Click a country for its stories; the U.S. has a national view plus every state.

**Live:** https://nickashley4.github.io/world-pulse/

## Sources
- **Curated feeds:** BBC, NPR, PBS, The Guardian, Al Jazeera, DW, France 24, UN News, CBC, ESPN, NASA, Space.com, plus NYT, WSJ, CBS News, ABC News, ProPublica, Sky News, The Independent, Euronews, Le Monde, RFI, RTÉ, Kyiv Independent, South China Morning Post, The Hindu, Dawn, CNA, The Straits Times, The Japan Times, ABC Australia, Africanews, Daily Maverick, MercoPress, Mexico News Daily, Global News and Phys.org
- **Discovery:** Google News search per country/state, filtered to an allowlist of trusted outlets (AP, Reuters, NYT, WSJ, Bloomberg, major networks, vetted state newspapers & public radio)
- **Live layers:** USGS earthquakes (M4.5+), NASA EONET wildfires/storms/volcanoes
- **Space mode:** NASA APOD (RSS) & NeoWs (asteroid flybys), NOAA SWPC (solar flares, Kp, aurora forecast), The Space Devs Launch Library (launches, people in space), NASA Exoplanet Archive (newly confirmed planets), live ISS orbit propagated from its TLE, plus space news from NASA, ESA, SpaceNews, NASASpaceflight, Spaceflight Now, Space.com, Universe Today. A **Discoveries** pop-up (`D`) profiles each new planet and sorts the week's black hole, stellar, comet and galaxy news. Set `NASA_API_KEY` to avoid DEMO_KEY rate limits.
- **Coming up (next 30 days):** national elections and marquee sports events from Wikipedia's yearly electoral and sports calendars, solar and lunar eclipses from Wikipedia's eclipse lists (NASA/Espenak predictions), and the major annual meteor showers. Shown as flags on the globe, a list on the overview and each place's panel, and sky events in Space mode.
- **Upcoming games (U.S. National and state panels):** the next 7 days of NFL, MLB, NBA and NHL games, plus college football and men's basketball games involving an AP Top 25 team, from ESPN's scoreboards. Preseason games are left out. A state lists games its teams play, home or away, and games played there. Click the open league to collapse the list.
- **Markets** (`M`): U.S. indexes, commodities, the main index of 27 other countries, and 46 big companies with month charts and this week's headlines from newsrooms such as Reuters, Bloomberg and WSJ. The globe tints each country by its index's move, and country panels show their own index. Prices come from CNBC's public quote endpoint (undocumented, no key) and are saved by the workflow several times each weekday, so they aren't live. Star a company to keep it at the top. The company list is in `scripts/lib/markets.mjs`.
- **College sports:** only AP Top 25 football and men's basketball teams (ESPN rankings, refreshed each run)

Stories are geolocated from headlines, clustered across outlets (with a second tf-idf merge pass for the same story told differently), ranked by how many trusted sources cover them, and softly capped per place per day (3 per country/state, 6 national, 8 space) — heavily covered stories can exceed the cap. Search (`/`) covers the whole week and filters the globe to matching places.

Sports get a tighter cap of their own (1 per country/state per day, 2 national), and templated game previews and box scores are scored down, so a busy game day doesn't bury the news. Stories published since your last visit are marked **New** (tracked in your browser only). Pin countries or states (☆ Pin on a place, or `P`) to keep them at the top of the overview with their story counts, new-story counts and top headline. **Catch me up** (`B`) steps through up to 7 of the biggest stories since your last visit, turning the globe to each; it only moves when you press Next. Every story has a 🔗 button that copies a link to it; the link names the story's day and place, so it keeps working after the day rolls over.

Google News results are resolved to the publisher's own URL (cached in `data/gnews.json`). Google rate-limits that lookup per IP, so each refresh resolves what it can, headline links first; the rest keep the Google redirect until a later run gets them.

Place names that double as people's names or other places (Montgomery, Austin, Birmingham…) only count with corroboration, and "X County" never places a story in the state whose city shares the name.

The first screen loads only `index.json` and `top.json` (each day's top stories); the full day files load when you open a place or search.

## The globe
`docs/earth.js` draws the planet: sunlit surface with mountain relief and ocean glint, atmosphere, clouds, stars, country fills and borders, and place names. Clouds are decoration, not live weather. globe.gl still handles the camera, arcs, rings and Space mode's layers. Phones get smaller textures and no clouds or arcs, to stay within mobile Safari's memory limit. `docs/img/clouds-2k.jpg` is a smaller copy of the cloud map in three-globe's examples (MIT).

## Refresh data
```sh
npm install
npm run publish-data   # runs the Refresh data workflow on GitHub (needs the gh CLI)
```
Or run the **Refresh data** workflow from the GitHub Actions tab.

The raw headline store (`data/items.json`, about 12 MB) is kept out of git. The workflow carries it between runs in the Actions cache, since committing it twice a day bloated the history. A local `npm run refresh` builds its own untracked store, so local data starts thinner than the live site's until it has run for a few days.

## Local
```sh
npm run refresh && npm run dev   # http://localhost:8080
npm run markets                  # prices and company headlines only
```

## Link-preview image
`docs/og.jpg` is the image shown when the site is shared. To re-render it from the live globe (needs Chrome and `npm run dev` running):
```sh
npm run og
```
The refresh workflow also re-renders it about once a day.

## Visitor counts
Off by default. Create a free account at [goatcounter.com](https://www.goatcounter.com) (cookie-free, no banner needed), then put your site code in the `goatcounter` meta tag in `docs/index.html`.
