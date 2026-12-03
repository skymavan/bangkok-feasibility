# 03 — Data sources for the Bangkok buildable-volume tool

Research date: 2 December 2026. All "verified" statements below were checked that day by fetching the endpoint from a shell (`curl`) or, for one Google page, by viewing it in a browser. Scratch samples are in `research/samples/`.

Thai Buddhist-era years used in the data: 2556 = 2013, 2564 = 2021, 2567 = 2024, 2568 = 2025, 2569 = 2026.

## Headline finding

The Bangkok Metropolitan Administration's City Planning and Urban Development Department (CPUD, สำนักการวางผังและพัฒนาเมือง) runs an ArcGIS Server 11.5 that answers anonymous queries with browser-usable CORS headers:

`https://cpudgiapp.bangkok.go.th/arcgis/rest/services`

It serves, as queryable GeoJSON, four of the six things this tool needs:

| Need | Service / layer | Features |
|---|---|---|
| Zoning, plan in force (2013) | `GI_Platform/BMAGI_Planing/MapServer/1` | 607 polygons, FAR and OSR per polygon |
| Zoning, draft 4th revision | `Plan4BKK/ร่างผังเมืองรวมกรุงเทพมหานคร_ปิดประกาศ90วัน_20260818/MapServer/7` | 4,653 polygons |
| Building footprints with height | `EXTERNAL/BKK_Building/MapServer/0` | 2,563,468 polygons, every one with `BL_HEIGHT > 0` |
| Public roads with right-of-way width | `ROAD/ROAD_BMA/MapServer/0,1,2` | 834 + 10,195 + 71 lines |
| Mass-transit stations | `EXTERNAL/Basemap_2564_Public/MapServer/1` | 211 points |

No other source comes close on building-height coverage in Bangkok (see section 1). The catch is legal, not technical: **no licence or terms of use are published for these endpoints**, and the department's own portal says digital GIS files are obtained by sending a formal letter. That is the main risk of the recommended stack (see the last section).

How the server behaves (verified):

- Anonymous `GET` returns HTTP 200 in about 0.4–1.2 s. `f=geojson`, `f=json` and `f=pbf` all work; responses are gzip-compressed on request.
- CORS: the server reflects whatever `Origin` is sent (`Access-Control-Allow-Origin: <origin>`, `Access-Control-Allow-Credentials: true`). Tested with `https://example.com` and `http://localhost:5173`. Simple `GET` requests therefore work straight from a browser. An `OPTIONS` preflight returns 403, so do not add custom request headers.
- Native projection is UTM 47N (EPSG:32647). Pass `inSR=4326&outSR=4326` to work in lon/lat.
- `maxRecordCount` is 1,000 or 2,000 per layer. Most layers paginate with `resultOffset`; the 90-day draft layers do not ("Pagination is not supported"), so page them with `where=FID>=0 AND FID<2000`.
- `maxAllowableOffset` is in output units: with `outSR=4326` use `0.00001` (about 1 m), not `1`.
- `/arcgis/rest/info` reports token-based security is available, so the owner could lock any service at any time.

---

## 1. Surrounding 3D buildings with heights

### Measured coverage

Three sample boxes, each about 1.1 km × 1.2 km:

- **Asok / Sukhumvit**: lat 13.732–13.742, lon 100.555–100.566
- **Ari**: lat 13.775–13.785, lon 100.539–100.550
- **Bueng Kum (Nawamin), low-density housing estates**: lat 13.795–13.805, lon 100.650–100.661

| Area | Source | Buildings | With `height` | With floor count | With either |
|---|---|---|---|---|---|
| Asok | OpenStreetMap | 966 | 57 (6%) | 396 (41%) | 398 (41%) |
| Asok | Overture 2026-11-18.0 | 1,508 | 47 (3%) | 375 (25%) | 376 (25%) |
| Asok | BMA `BKK_Building` | 2,380 | 2,380 (100%) | 1,402 (59%) | 2,380 (100%) |
| Ari | OpenStreetMap | 1,335 | 2 (0.1%) | 318 (24%) | 318 (24%) |
| Ari | Overture | 1,874 | 2 (0.1%) | 302 (16%) | 302 (16%) |
| Ari | BMA `BKK_Building` | 2,882 | 2,882 (100%) | 1,387 (48%) | 2,882 (100%) |
| Bueng Kum | OpenStreetMap | 162 | 0 | 3 (2%) | 3 (2%) |
| Bueng Kum | Overture | 2,668 | 0 | 3 (0.1%) | 3 (0.1%) |
| Bueng Kum | BMA `BKK_Building` | 4,171 | 4,171 (100%) | 2,118 (51%) | 4,171 (100%) |

BMA height distribution (metres): Asok median 11.9, 95th percentile 36.8, max 191.0; Ari median 7.1, p95 18.0, max 149.1; Bueng Kum median 6.6, p95 12.9, max 32.0. These are believable for the three neighbourhoods.

How the numbers were obtained: OSM from the OSM API `map` call per box (an Overpass run on Asok and Ari gave 967 and 1,335 buildings, matching). Overture by reading the zoom-14 tiles of the official `buildings.pmtiles` with HTTP range requests and keeping features whose first vertex is inside the box. BMA by `query` with an envelope and `returnGeometry=false`, paginated.

### Option A — BMA building footprints (recommended)

- **URL**: `https://cpudgiapp.bangkok.go.th/arcgis/rest/services/EXTERNAL/BKK_Building/MapServer/0/query`
- **Format / loading**: GeoJSON or PBF by bounding box, direct browser `fetch`, no key, no proxy. A 600 m box around Asok returned 826 polygons in 0.56 s, 53 KB gzipped (329 KB raw) — sample `bma_buildings_asok_600m.geojson`.
- **Fields**: `BL_HEIGHT` (m), `BL_NSTOREY` (text), `BL_TYPE`, `BL_AREA`, `BL_NAME_T`, `BL_NAME_E`, address fields, `BL_DATE`, `UPDATE_DATA` (survey year).
- **Coverage**: 2,563,468 footprints citywide; a count with `BL_HEIGHT>0` returns the same number. Layer description says footprints were digitised from high-resolution aerial imagery covering all of Bangkok.
- **Vintage**: 2,563,221 of the features carry `UPDATE_DATA = 2564` (2021).
- **Quality notes**:
  - Towers are split into several polygons with their own heights (podium and tower), which gives a better skyline than one box per building.
  - `BL_NSTOREY` is unreliable for tall buildings (a 134.5 m polygon carries "2"). Use `BL_HEIGHT` only.
  - **Buildings finished after 2021 have no height.** Test site One Bangkok (lat 13.7255–13.7290, lon 100.5445–100.5490): max `BL_HEIGHT` in every BMA layer is 42.7 m, although high-rise towers completed in 2024 now stand there. The newer layer `Basemap_Service/CPUD_Basemap_2568/MapServer/5` has 13 footprints added in 2024–2025 at that site, all with `BL_HEIGHT = null`.
- **Sibling layers** (same schema family, verified): `HID/BUILDING_2569/MapServer/0` (2,559,057 features, labelled 2026, heights still from 2021), `Basemap_Service/CPUD_Basemap_2568/MapServer/5` (2,561,477), `EXTERNAL/Basemap_2564_Public/MapServer/16` (2,091,360, only visible below 1:10,000).
- **Licence / cost**: free to call; copyright text "สำนักการวางผังและพัฒนาเมือง กรุงเทพมหานคร (Department of City Planning and Urban Development, BMA)"; no licence stated.

### Option B — OpenStreetMap buildings (fallback and gap-filler)

- **URL**: Overpass API `https://overpass-api.de/api/interpreter` (CORS `*`, no key), or any OSM-derived vector tiles.
- **Licence**: ODbL 1.0, attribution "© OpenStreetMap contributors"; free.
- **Fields**: `height`, `building:levels`, `building`, `name`.
- **Coverage**: see table — 41% with a height or level tag at Asok, 24% at Ari, 2% in Bueng Kum, where OSM has only 162 of roughly 4,000 buildings.
- **Reliability**: the main Overpass server took 42–52 s per query and then returned "502 — server at capacity" for most of the session; two mirrors timed out. Do not call public Overpass at runtime in a client demo. (Note: `overpass.osm.ch` only holds Switzerland and silently returns zero features for Bangkok.)
- **Use**: OSM has footprints for recent towers that BMA lacks heights for (One Bangkok "Tower 3", "Tower 4" exist, but with no height or level tags), so it helps with footprints, not heights.

### Option C — Overture Maps buildings

- **URL**: `https://overturemaps-extras-us-west-2.s3.us-west-2.amazonaws.com/tiles/2026-11-18.0/buildings.pmtiles` (CORS `*`, range requests work; max zoom 14). GeoParquet at `s3://overturemaps-us-west-2/release/2026-11-18.0/theme=buildings/type=building/`.
- **How to pull an extract**: `overturemaps download --bbox=100.32,13.49,100.95,13.96 -f geojson --type=building` (official CLI; read about, not run — it is not installed here), or DuckDB over the Parquet.
- **Licence**: ODbL for the buildings theme; free.
- **Fields**: `height`, `num_floors`, `class`, `subtype`, `names`, `sources`, roof attributes.
- **Coverage**: more footprints than OSM because Google Open Buildings and Microsoft ML footprints are merged in (Bueng Kum: 1,843 Google + 666 Microsoft + 159 OSM), but those ML footprints carry no height. Height coverage is therefore lower than OSM in percentage terms: 25% / 16% / 0.1%.
- **Integration notes**: the response header shows a 60-day retention rule on release files (this one expires 18 January 2027), so a hard-coded tile URL will break; zoom-14 tiles are 2–7 MB uncompressed each. Extract once and self-host if used.

### Option D — Google Photorealistic 3D Tiles: not available for Bangkok

- **Coverage (verified in browser)**: Google's official coverage map (`developers.google.com/maps/documentation/javascript/3d/coverage`, page dated 24 November 2026) shows no 3D-surface highlight anywhere in the Bangkok region. The same map at the same zoom shows Singapore highlighted, so the overlay was rendering. Terrain-only data is worldwide, which is no use here.
- **Pricing (read, not tested — needs a key)**: Enterprise SKU, 1,000 free billable events per month, then USD 6.00 per 1,000 up to 100,000.
- **Terms (read)**: you may add your own 3D objects provided they are not extracted, traced or derived from the tiles, and the scene must make clear which part is Google's; no pre-fetching or caching beyond HTTP cache headers; Google logo and per-tile attributions must be shown.

### Option E — Other sources considered

- **Google Open Buildings 2.5D Temporal** (read only): raster of building presence and height, annual 2016–2023, about 4 m effective resolution, CC BY 4.0 / ODbL, distributed through Earth Engine and Cloud Storage. Covers South-East Asia. It is a raster, so it needs offline processing to attach heights to footprints — not a two-day job, and it ends in 2023.
- **GlobalBuildingAtlas** (TUM, read only): global LoD1 models from 2019 imagery, reported height RMSE 1.5–8.9 m. Older and coarser than the BMA data.
- **Mapbox 3D buildings** (read only; needs an access token): Mapbox Streets building layer is OSM-derived, so expect the OSM coverage measured above. Mapbox GL JS gives 50,000 free map loads a month, then USD 5 per 1,000.
- **Cesium OSM Buildings** (read only; needs a Cesium ion token): OSM-derived, same coverage limits. Cesium ion's free Community plan is for personal and non-commercial use; Commercial starts at USD 149 a month.

### Verdict

BMA `BKK_Building` gives the most believable Bangkok skyline for the least integration work: one bbox query, direct from the browser, real measured heights on every 2021 building, extruded with any WebGL library. Fill the post-2021 gap with a default height for null values plus a manual override, and say so in the UI.

---

## 2. Roads and road width

### Measured

| Area | OSM drivable ways | OSM with `width` | OSM with `lanes` | BMA `ROAD_BMA` roads | BMA with right-of-way width |
|---|---|---|---|---|---|
| Asok | 502 | 0 | 69 (14%) | 30 | 25 |
| Ari | 559 | 0 | 20 (4%) | 25 | 14 |
| Bueng Kum | 260 | 0 | 5 (2%) | 14 | 13 |

Soi-class OSM ways only (residential, service, living_street, unclassified): `lanes` tagged on 19 of 447 (Asok), 16 of 533 (Ari), 3 of 257 (Bueng Kum). **`width` is tagged on none of the 1,321 drivable ways sampled.** OSM cannot supply road width in Bangkok.

### Option A — BMA public road register `ROAD/ROAD_BMA` (recommended for lookup)

- **URL**: `.../ROAD/ROAD_BMA/MapServer/{0|1|2}/query` — layer 0 Public Works Department roads (834), layer 1 district-office roads and sois (10,195), layer 2 other agencies (71). Polylines.
- **Fields**: `ROAD_NAME`, `ROAD_START`, `ROAD_END`, `DISTRICT_NAME`, `ROAD_WIDTH` (ความกว้างเขตถนน, road reserve width in m), `SURFACE_WIDTH` (carriageway), `ROAD_LANE`, `PAVEMENT_LEFT`, `PAVEMENT_RIGHT`, `ROAD_LENGTH`, `ROAD_TYPE_1`.
- **Sample values (verified)**: Sukhumvit Road 31 m reserve / 22.1 m carriageway / 6 lanes; Ratchadaphisek 40 m; Sukhumvit Soi 22 11 m; Sukhumvit Soi 18 12 m; Soi Samahan 4 m; Phahonyothin 32 m; Nawamin Road 30 m; Soi Nawamin 40 8 m; Soi Nawamin 81 6 m.
- **Gaps**: only registered public roads. `ROAD_WIDTH` is empty for 5 of 30 records at Asok and 11 of 25 at Ari (several Ari sois have no carriageway width either). Private sois and estate roads are absent.
- **Loading**: direct browser fetch by bbox; tiny payloads.

### Option B — BMA road-surface polygons (geometric fallback)

- **URL**: `.../Basemap_Service/CPUD_Basemap_2568/MapServer/9/query` (พื้นที่ถนน, 114,891 polygons, mostly 2021). A 600 m box at Asok returned 63 polygons, 147 KB.
- **Use**: measure the paved width across the polygon in front of the plot when the register has no value. This is surface width, not the legal reserve.
- The matching centreline layer (`.../MapServer/7`, 243,580 segments) has width fields `RC_RWIDTH`, `RC_SWIDTH`, `RC_TWIDTH`, but they were **empty in all 1,047 segments sampled**. Names are present on 53% (555 of 1,047).

### Option C — Planned road widths in the comprehensive plan

- Plan in force: `.../GI_Platform/BMAGI_Planing/MapServer/4` (lines) and `/5` (polygons), field `TPL_WIDTH` / `TPP_WIDTH` (planned reserve in m; sample values 16, 20, 30).
- Draft 4th revision: `.../Plan4BKK/…ปิดประกาศ90วัน_20260818/MapServer/24`, 96 road polygons classed by reserve width (`RideofWay`).
- These are planned widenings and new roads, relevant where a plot fronts one.

### Recommendation

Use OSM or the BMA centreline only for geometry and names. Pre-fill width from `ROAD_BMA.ROAD_WIDTH` for the nearest named road, fall back to a measured surface width, and always let the user confirm or type the width, since it drives the legal envelope.

---

## 3. Zoning polygons — Bangkok Comprehensive Plan

### Plan status (read from news, 10 November 2026)

The plan in force is the 2013 plan (3rd revision, B.E. 2556). The 4th revision finished its 90-day public posting (10 August – 9 November 2026) with about 5,000 petitions, is at step 11 of 18, and is expected to take effect towards the end of 2027.

### Option A — Plan in force, official (recommended)

- **URL**: `https://cpudgiapp.bangkok.go.th/arcgis/rest/services/GI_Platform/BMAGI_Planing/MapServer/1/query`
- **Version**: layer description reads "land-use plan as classified, annexed to the Ministerial Regulation enforcing the Bangkok Comprehensive Plan B.E. 2556". Copyright: สำนักผังเมืองกรุงเทพมหานคร.
- **Fields**: `LUP_ZONE` (e.g. พ.๕), `LUP_SUBZON` (e.g. พ.๕-๓), `LUP_FAR`, `LUP_OSR`, `LUP_DEST` (category), `LUP_COLOUR`, `LUP_F_SETB`, `LUP_S_SETB`, `LUP_R_SETB`, `LUP_MIN_LO`, `LUP_MAX_HE`, `LAW_URL`, `TABLE_URL` (Google Drive links to the regulation and use table).
- **Sample feature (point query at Asok, 100.5605, 13.7373)**: `LUP_SUBZON = พ.๕-๓`, `LUP_FAR = 10`, `LUP_OSR = 3`, `LUP_DEST = ที่ดินประเภทพาณิชยกรรม`, colour red, polygon of 185 vertices. Ari returns ย.๑๐-๒ (FAR 8, OSR 4); Bueng Kum returns ย.๓-๓๔ (FAR 2.5, OSR 12.5).
- **Zone codes present**: ย.๑–ย.๑๐, พ.๑–พ.๕, อ.๑–อ.๓, ก.๑–ก.๕, ศ.๑–ศ.๒, ส., plus "ขาว" and "ทหาร". Codes use Thai numerals. Setback, minimum-lot and max-height fields were 0 in the samples, so take those rules from the regulation, not the layer.
- **Size**: all 607 polygons at about 1 m tolerance = 52,435 vertices, 1.39 MB GeoJSON, **342 KB gzipped**, one request, 1.1 s (sample `bma_zoning_2556_full.geojson`). Small enough to bundle as a static file.
- **Loading**: direct browser fetch (point-in-polygon query per plot) or bundled static file.
- `GI_Platform/BMAGI_Planing_2024/MapServer/1` holds the same 607 records but returned `geometry: null` on GeoJSON queries — use the service above.

### Option B — Draft 4th revision, official

- **URL**: `.../Plan4BKK/ร่างผังเมืองรวมกรุงเทพมหานคร_ปิดประกาศ90วัน_20260818/MapServer/7/query` (the version posted for 90 days, dated 18 August 2026; native Web Mercator).
- **Fields**: `GROUP_BLOC` (e.g. พ.8), `BLOCK_CODE` (e.g. พ.8-8), `LP_DESCRIP`, `FAR`, `OSR`, `DISTRICT_N`, `Rai`, `SQ_KM`, `ข้อกำหนด` (link).
- **Sample at Asok**: `BLOCK_CODE = พ.8-8`, FAR 10, OSR 3.5, พาณิชยกรรม, district วัฒนา. Bueng Kum: ย.6-13, FAR 3.5, OSR 10 (up from FAR 2.5 today).
- **Codes**: ย.1–ย.15, พ.1–พ.8 (not all numbers present), อ.1–อ.3, ก.1, ส., ทห., ขก., plus non-zone polygons for roads, railways and water. 4,653 polygons. The Ari sample point returned a "ถนน" (road) polygon, so a plot query must ignore road polygons and take the adjacent zone.
- **Other drafts on the server**: `Plan4BKK/Comprehensiveplan4_15day/MapServer/1` (9,635 polygons, earlier 15-day hearing version) and `Plan4BKK/ร่างฉบับความเห็นกรมโยธาฯ/MapServer/1` (3,743 polygons, folder name "LUP_Mar2026", attributes buried in an HTML popup field).
- **Use**: an optional "future plan" toggle, clearly labelled as a draft that is not law.

### Option C — Related official layers

- `GI_Platform/BMAGI_Planing/MapServer/2`: BMA building-control ordinances (ข้อบัญญัติ) as polygons with ordinance name, area number and Royal Gazette link. A point at Asok intersects several. Payloads are large (1.1 MB for that one point with geometry) — query with `returnGeometry=false`.
- Open-space plan, transport plan, utilities layers in the same service.

### Other channels

- **data.go.th** lists the ordinance layer as dataset `BDCTL_POLYGON`, pointing at the same server, licence "not specified" (read via search result; the portal returned 403 to my requests).
- **data.bangkok.go.th**, **DPT (dpt.go.th, plludds.dpt.go.th)**: connections timed out from my network, so nothing verified there.
- No trustworthy third-party copy was found; none is needed given the official service.

---

## 4. Land parcels

- **Department of Lands LandsMaps** (`landsmaps.dol.go.th`): TCP connections timed out from my network, so no endpoint was tested. Read-only findings: there is no documented public API; since 1 June 2023 title-deed and parcel numbers are shown only after ThaiD login. Treat programmatic use as not permitted without an agreement with the department.
- **DOL on data.go.th**: only public-land (น.ส.ล.) parcels are published as WMS under CC BY — not private parcels.
- **BMA server**: folders `BMA_Parcel`, `DOL` and `Taxmap` exist but list no public services (secured). `BMA_Property/BMA_Property2566` exposes only land owned or used by the BMA itself.
- **Conclusion**: no usable parcel dataset. Hand-drawn plots over satellite imagery is the right design; LandsMaps stays a manual reference for the user.

---

## 5. Mass-transit stations

### Option A — BMA station points

- **URL**: `.../EXTERNAL/Basemap_2564_Public/MapServer/1/query?where=1=1&outFields=*&outSR=4326&f=geojson`
- **Verified**: 211 points, 115 KB, one request (sample `bma_stations_2564.geojson`). Fields `NAME`, `COLOR_T`, `COLOR_E`, `ROUTE`, `STATUS`, `OWNER`.
- **Lines present**: BTS Sukhumvit and Silom (Green / Dark Green), MRT Blue, Purple, Yellow, Pink including the two Muang Thong Thani spur stations, Gold, Airport Rail Link, SRT Red, and 17 Orange Line stations marked "กำลังก่อสร้าง" (under construction). Despite the "2564" name the layer has been updated since 2021.
- **Not present**: Purple Line southern extension stations.
- **Limit**: the layer only draws below 1:10,000 on the map, but `query` works at any extent. One point per station; no platform or exit geometry.

### Option B — OpenStreetMap stations

- **Query**: Overpass `node[railway=station]` + `node[railway=halt]` in bbox 13.49,100.32,13.96,100.95.
- **Verified**: 239 nodes (sample `osm_stations_bkk.json`), including about 50 State Railway stations that must be filtered out by `network` / `operator`. ODbL.
- **Use**: cross-check and catch stations opened after the BMA layer was last edited. Pull once at build time, not at runtime.

### Recommendation

Bundle a static GeoJSON built from the BMA layer, cross-checked against OSM, with an `opened` / `under construction` flag, and have someone who knows the network review it once. Whether distance is measured from the station centre, platform end or exit is a legal question for the planning-law researchers; this data only supports centre points.

---

## 6. Basemap and terrain

### Imagery

- **Esri World Imagery** — `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}`. Verified: HTTP 200, CORS `*`, no key needed to fetch. The service's own metadata at Asok reports Vantor "Vivid Advanced", 0.5 m resolution, captured **5 March 2026**. Real imagery at zoom 19 (14 KB tile); zoom 20 returns a 2.5 KB placeholder, so cap at 19. Terms (read, not verified): production use in a non-Esri app is meant to go through an ArcGIS Location Platform account and key with Esri attribution.
- **Google 2D satellite tiles** (read only, key required): 100,000 free tile requests a month, then USD 0.60 per 1,000.
- **Mapbox Satellite** (read only, token required): covered by the 50,000 free map loads a month.

### Vector basemap

- **OpenFreeMap** — `https://tiles.openfreemap.org/styles/liberty`. Verified: style and TileJSON return 200 with CORS `*`; no key, no account, free, OSM data (ODbL attribution). Works with MapLibre GL JS.
- **CARTO basemaps** — verified style JSON and raster tile with CORS `*`; free tier is for non-commercial use, commercial needs a licence (read).
- **BMA's own basemap** (`Basemap_Service/CPUD_Basemap1000_TILE`) is tiled in UTM 47N, so it does not drop into a Web Mercator map.

### Terrain

Elevation data is unnecessary and would make the view worse:

- BMA surveyed spot heights (`Basemap_Service/CPUD_Basemap_2568/MapServer/1`, 3,753 points citywide): mean 1.46 m, standard deviation 0.86 m, range −0.41 to 9.40 m.
- SRTM 30 m at five Bangkok points returned 3–16 m and ASTER 9–22 m. Those values are roofs and noise, not ground, and would put fake bumps under the buildings.
- Use a flat ground plane at z = 0. (Terrarium tiles on AWS and Mapterhorn respond with CORS `*` if anyone insists.)

---

## Recommended data stack

| Layer | Source | How it loads |
|---|---|---|
| 3D context buildings | BMA `EXTERNAL/BKK_Building/MapServer/0`, extruded by `BL_HEIGHT` | Live bbox query (about 500 m around the plot) from the browser; default height where null |
| Zoning (law in force) | BMA `GI_Platform/BMAGI_Planing/MapServer/1` | Bundled static GeoJSON (342 KB gzipped), refreshed from the service |
| Zoning (draft, optional) | BMA `Plan4BKK/…90วัน_20260818/MapServer/7` | Live point query, labelled "draft" |
| Road width | BMA `ROAD/ROAD_BMA` → surface polygons → user input | Live bbox query; user confirms the number |
| Road geometry and names | OSM via the vector basemap | Basemap tiles |
| Stations | Static GeoJSON from BMA station layer, cross-checked with OSM | Bundled |
| Basemap | MapLibre GL JS + OpenFreeMap vector tiles; Esri World Imagery for drawing the plot | Direct, no key |
| Terrain | None (flat plane) | — |
| Parcels | None (user draws the plot) | — |

Rendering 800–4,000 extruded polygons with MapLibre fill-extrusion or deck.gl is light work for a normal laptop.

### Main risk

**The stack leans on one unlicensed government server.** The BMA endpoints are open and CORS-enabled today, but nothing published grants reuse, and the department's portal (`cpudgiapp.bangkok.go.th/bma-gi/gis-service`) states that organisations wanting digital GIS files should send a formal request letter to CPUD and follow BMA regulations. Service names contain dates and Thai text and can be renamed or secured without notice.

Mitigations:

- Put all BMA calls behind one small data module so a URL change is a one-line fix.
- Cache a snapshot of the small layers (zoning, stations) in the app. Do not bulk-copy the 2.5 million buildings without permission.
- Keep OSM/Overture buildings as a degraded fallback.
- Have the client send the request letter now; a real-estate developer asking the planning department for planning data is routine, and it converts the risk into a paperwork item.

Secondary risks:

- **Stale buildings**: heights are from 2021; towers completed since then render flat or at a default height unless overridden.
- **Road width is incomplete**: private sois and many district sois have no registered width; the user's own figure must be the final input.
- **Plan change**: the 4th revision changes zone codes, FAR and OSR (Bueng Kum sample: FAR 2.5 → 3.5) and is expected in late 2027.
- **Thai numerals**: the 2013 layer writes zone codes as พ.๕ while the draft writes พ.8; normalise before matching to rule tables.

---

## What I could not verify

- **Licence or terms for any BMA layer** — none found on the server; the data.go.th listing says "not specified".
- **Meaning of `BL_HEIGHT`** (roof height above ground is assumed from the values; no metadata says so) and its accuracy against real buildings.
- **Whether `ROAD_WIDTH` equals the legal เขตทาง** used in building-control rules; it is labelled "road reserve width" but was not checked against any gazetted figure.
- **LandsMaps, data.bangkok.go.th, dpt.go.th, plludds.dpt.go.th** — all timed out from my network (possibly restricted to Thai IP addresses); data.go.th returned 403. Nothing on those sites was tested. I also did not test whether the BMA server is reachable from other countries' cloud hosts, which matters only if a server-side proxy is added.
- **Google Photorealistic 3D Tiles** — no tile was fetched (needs a key). Non-coverage of Bangkok rests on Google's coverage map.
- **Mapbox and Cesium OSM Buildings content in Bangkok** — need tokens; coverage is inferred from their OSM origin.
- **Google Open Buildings 2.5D and GlobalBuildingAtlas** — not sampled; Thailand coverage and accuracy are from documentation only.
- **Overture CLI extract** — command taken from documentation, not run. Overture numbers come from zoom-14 tiles, which could in principle drop a few features.
- **Esri imagery licensing for keyless use**, and CARTO commercial terms — read, not confirmed against current terms pages.
- **Station completeness** — the 211 BMA points were not checked station by station against operator lists; the opening status of the Orange Line is as recorded in the layer.
- **Server load limits** — no rate limit was hit with roughly 100 small requests, but none is documented.
