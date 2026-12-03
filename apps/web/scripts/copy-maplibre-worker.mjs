// MapLibre GL JS v6 loads its worker from a URL next to its own module, which
// does not exist once a bundler has repackaged it. This copies the worker that
// matches the installed version into public/, where map/map-view.tsx points
// maplibre at it with setWorkerUrl(). Runs before `dev` and `build`.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = dirname(require.resolve("maplibre-gl/dist/maplibre-gl.css"));
const target = join(root, "public", "maplibre");

mkdirSync(target, { recursive: true });
copyFileSync(join(dist, "maplibre-gl-worker.mjs"), join(target, "maplibre-gl-worker.mjs"));
console.log("maplibre worker copied to public/maplibre/");
