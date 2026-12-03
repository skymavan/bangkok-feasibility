# Plot Feasibility — Bangkok

**Live:** https://bangkok-feasibility-web-232401800129.asia-south1.run.app  ·  **API:** https://bangkok-feasibility-api-232401800129.asia-south1.run.app/api/health

The services scale to zero, so the first visit after an idle spell takes a few seconds to wake them.

Draw a plot on the map, say which road it faces and how wide that road is, pick a building type, and see what the rules allow: floor area, open space, setbacks, height, the 3D space a building may fill, and concept designs that fit, each with a pass/fail checklist. The plot sits among the real surrounding buildings and roads.

Scope: one zone done properly. The tool is built and verified for zone **ย.4** (low-density residential served by mass transit) of the Bangkok Comprehensive Plan B.E. 2556 (2013), which is the plan in force as of December 2026. Other residential and commercial zones run through the same engine with numbers from the same regulation text, and are labelled *provisional*.

It is an indicative study tool, not a permit decision.

## How it works

```
apps/web  (Next.js, MapLibre, Terra Draw, React Three Fiber)
   │  draws the plot, marks road edges, shows results; computes no regulation
   ▼
services/api  (FastAPI, Shapely/GEOS, PyProj)
   ├─ ingestion/    BMA datasets: cached GeoJSON for the demo area, live queries elsewhere
   ├─ geometry/     site model, setbacks, 2:1 height surface, floor plates, meshes
   ├─ regulations/  plan table (zones, FAR, OSR, use tiers), building-control rules, engine
   ├─ concepts/     concept generator and an independent compliance validator
   └─ api/          HTTP layer; Pydantic models in core/schemas.py are the contract
data/               cached BMA datasets (zoning, stations, roads, buildings)
docs/               research reports, OpenAPI contract, sample plots
```

The backend owns every number. The frontend sends the plot and renders what comes back; its TypeScript types are generated from the backend's OpenAPI document.

The inputs of a study (plot outline, marked roads and widths, building type, assumptions) are kept in the URL hash, so a reload keeps the study and "Copy link" shares it. Only inputs travel in the link; every figure is recomputed when it is opened, and a road width from a link is shown as unconfirmed until the BMA register lists the same figure.

### What the engine computes

1. **Site.** The plot is projected to UTM 47N (EPSG:32647) so every distance is in metres. The edges you mark as facing the road are taken as the road boundary; the road's centreline and far side are those edges offset outwards by W/2 and W.
2. **Zone.** Point-in-polygon against the 607 official zone polygons, done locally (the city server's own exact-point query returned nothing for valid locations).
3. **Limits.** FAR × plot area; the size cap for the use in that zone, which depends on road width (with the plan's frontage test) or being within 500 m of a station; open space = max(30% of the plot, OSR × floor area).
4. **Envelope per height class.** Three classes, because the setbacks depend on how tall the building is:
   - *low-rise* (up to 9 m): 2 m from side and rear boundaries;
   - *mid-rise* (under 23 m): 3 m;
   - *high-rise* (23 m or more): 6 m from everything, and only with 12 m of frontage on a road at least 10 m wide.
   
   Each has its own road setback (from the road centreline or boundary, depending on road width) and all sit under the road height limit: at any point, height ≤ 2 × distance to the far side of the road. The envelope is the plot minus the setback strips, capped by that sloped surface.
5. **Concepts.** Floor plates are cut from the envelope storey by storey, stacked until a floor-area limit or the envelope stops them, and the footprint is shrunk until the open-space rule is met. Strategies: maximum-yield mid-rise, tower, slim bar, low-rise walk-up.
6. **Validation.** A separate module re-measures each finished concept (distances, areas, heights) and derives each requirement from what the concept actually is, not from what the generator aimed for.

Every rule in the response carries its source (instrument and clause), its conditions, the arithmetic, the result, and a verification status:

| Status | Meaning |
|---|---|
| verified | Read in the legal text, or measured from official data |
| provisional | An assumption or interpretation that needs confirming |
| missing | Not available to the tool; the check is not performed |

No language model takes part in any calculation.

## Running it

Requirements: Python 3.12+, [uv](https://docs.astral.sh/uv/), Node 20+, pnpm.

```bash
# API on http://127.0.0.1:8000
cd services/api
uv sync
uv run uvicorn api.main:app --port 8000 --reload
```

```bash
# Web app on http://localhost:3000
cd apps/web
pnpm install
pnpm dev
```

Tests:

```bash
cd services/api && uv run pytest          # rules, geometry, engine, API, 120 random plots
cd apps/web && pnpm test                  # frontend utilities (Vitest)
cd apps/web && pnpm exec playwright test  # end-to-end (needs the API running)
```

Refresh the cached datasets from the city server:

```bash
cd services/api && uv run --group data python -m ingestion.fetch
```

## Data

All geographic data comes from the Bangkok Metropolitan Administration's City Planning and Urban Development Department GIS server.

| Layer | Use | Cached |
|---|---|---|
| Comprehensive Plan 2556 land-use zones (607 polygons) | Zone, FAR, OSR | Whole city |
| Mass-transit stations (211 points) | 500 m station test | Whole city |
| Public road register (right-of-way width) | Pre-fills the road width | Demo area; live elsewhere |
| Building footprints with surveyed height | 3D surroundings | Demo area (36,519 footprints); live elsewhere |

The demo area is about 3.5 × 3.3 km in Lat Phrao district around MRT Yellow Line stations Chok Chai 4 and Lat Phrao 71. Outside it the API queries the city server live and says so; if that fails, it returns an empty layer and a note, never placeholder data.

Limits worth knowing: the server publishes no licence for these layers (a real deployment should request the data formally); building heights are from a 2021 survey; the road register covers registered public roads only, so the user confirms the width.

## Rules implemented

Sources and clause numbers are in `docs/research/` and in each rule the API returns.

- **Bangkok Comprehensive Plan B.E. 2556**: FAR and OSR per zone; multi-unit residential size tiers (ย.4: up to 2,000 m² anywhere; up to 10,000 m² on a road of at least 10 m or within 500 m of a station); clause 36 frontage test; clause 37 station distance; 50% of open space permeable and planted.
- **Ministerial Regulation No. 55**: road setback by road width (clause 41); height ≤ 2 × distance to the far side of the road (clause 44); on two roads, the wider one governs only within the 60 m conditions (clauses 45–46); boundary setbacks for walls with openings (clause 50).
- **Ministerial Regulation No. 33**: high-rise and extra-large thresholds; 12 m frontage on a 10 m road; 6 m setbacks; FAR ≤ 10; 30% open space.
- **BMA Ordinance on Building Control B.E. 2544**: 30% of the plot open for residential (clause 52); clear space around the building (clause 55); parking (clauses 83–85); a 6 m access road for 15 or more parking spaces (clause 90); 3 m of open space beside a parking floor (clauses 95–96).
- **EIA notification B.E. 2566**: 80 units or 4,000 m² flagged.

### Calls made where the texts are unclear

- Where Regulation 55 and the BMA Ordinance differ, the stricter applies by default (switchable). The Act makes the ordinance a supplement, but one practitioner source says Bangkok follows the ordinance.
- Parking floors count toward FAR, as the texts read (switchable).
- With two roads, the wider one sets the height limit only when the 60 m conditions hold (corner plot: 60 m along the narrower road; through plot: roads within 60 m and 60 m along the wider road). Otherwise both roads' limits are applied, which is never looser than the "nearest road" wording of clause 44. A building kept within 60 m on a longer plot could use the wider road alone; that is not modelled.
- Height is measured to the top slab. Parapets and rooftop rooms, which the 2:1 rule counts, are not modelled.
- The station test measures to the station's map point; the plan measures from the platform edge, which the data lacks. Results near 500 m are flagged.
- Every façade is assumed to have openings.

### Not evaluated

Each of these appears in the output's rule list as *not evaluated* (or as a provisional assumption) rather than silently passing:

- area-specific ordinances (riverside, conservation areas, 15 m strips along 37 main roads): the plot is tested against the map and flagged, but the restriction is not applied to the envelope;
- airport height surfaces, waterway setbacks, planned road-widening lines, FAR bonuses;
- the 4 m chamfer at a corner of two public roads;
- the 12 m clear strip from the road to a high-rise, and the "on a public way" façade test with the front open space it triggers;
- height measured from a road of 80 m or more nearby (a relaxation);
- the EIA trigger for a high-rise beside a listed river;
- the continuity of the road's width to a connecting road (assumed; the user can confirm it).

The web app treats every marked road as public; the API accepts a private road.

## Deployment

Both halves run on Google Cloud Run (region `asia-south1`) as separate services that scale to zero (min 0, max 2 instances each):

| Service | Image | Notes |
|---|---|---|
| `bangkok-feasibility-api` | root `Dockerfile` (API plus the cached data) | 1 vCPU, 1 GiB |
| `bangkok-feasibility-web` | `apps/web/Dockerfile` (Next.js standalone server) | 1 vCPU, 512 MiB; the API address is a build argument |

`.github/workflows/deploy.yml` does it on every push to `main`: it runs the CI workflow, builds and deploys the API, builds the web image against the API's address, deploys it, and sets `ALLOWED_ORIGINS` on the API to the web app's addresses. GitHub signs in to Google with Workload Identity Federation, so the repository holds no key. The services are made public with Cloud Run's `--no-invoker-iam-check`, because the Google Cloud organisation does not allow `allUsers` grants. The workflow reads five repository variables: `GCP_PROJECT_ID`, `GCP_REGION`, `GCP_WIF_PROVIDER`, `GCP_DEPLOY_SA`, `GCP_RUNTIME_SA`.

With min instances at zero, the first request after an idle period waits a few seconds for each service to start.
