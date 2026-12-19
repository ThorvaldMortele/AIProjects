# Flightdle (games/closer): assets and licenses

| Asset | Source | License |
| --- | --- | --- |
| Land outline (`land-110m.json`) | [world-atlas](https://github.com/topojson/world-atlas) 2.0.2 by Mike Bostock, built from [Natural Earth](https://www.naturalearthdata.com/) 1:110m land | Package: ISC. Natural Earth data: public domain. |
| Lakes (`src/data/lakes.json`) | The 44 lakes of 3,000 km² or more from [Natural Earth](https://www.naturalearthdata.com/) 1:50m lakes, taken from [sane-topojson](https://github.com/etpinard/sane-topojson) 4.0.0 by `scripts/map-data.mjs` | Package: MIT. Natural Earth data: public domain. |
| Country borders (`src/data/borders.json`) | Natural Earth 1:110m countries from world-atlas 2.0.2, borders only, by `scripts/map-data.mjs` | Package: ISC. Natural Earth data: public domain. |
| City list (`src/cities.ts`) | Compiled by hand for this release: names, countries and city-centre coordinates to two decimals | Facts; dedicated to the public domain (CC0) |
| Landmark list (`src/landmarks.ts`) | Compiled by hand for this release: names, places and coordinates | Facts; dedicated to the public domain (CC0) |
| Globe code | [d3-geo](https://github.com/d3/d3-geo) and [topojson-client](https://github.com/topojson/topojson-client) | ISC |
| Contour background (`src/contours.svg`) | Made for this release by `scripts/contours.mjs` from a sum of sine waves (no map data), traced with [d3-contour](https://github.com/d3/d3-contour) 4 at build time only | Own work, CC0. d3-contour: ISC. |
| Logo and favicon (`public/favicon.svg`, `LOGO` in `src/main.ts`) | Drawn by hand for this release | Own work, CC0 |
| Share preview image (`public/og.png`) | Made for this release by `scripts/og-image.mjs` from the land, lakes and borders above, drawn with d3-geo and turned into a PNG with [resvg-js](https://github.com/yisibl/resvg-js) 2.6 at build time only | Own work, CC0. Map data as above. resvg-js: MPL-2.0. |
