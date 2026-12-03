// Visual check: drives the running app and saves screenshots to ./screenshots.
// Usage: node scripts/shots.mjs [baseUrl]
import { chromium } from "@playwright/test";

const base = process.argv[2] ?? "http://localhost:3000";
const out = new URL("../screenshots/", import.meta.url).pathname;

const browser = await chromium.launch({
  args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const problems = [];
page.on("console", (m) => {
  if (m.type() === "error" || m.type() === "warning") problems.push(`[${m.type()}] ${m.text()}`);
});
page.on("pageerror", (e) => problems.push(`[pageerror] ${e.message}`));

const settle = (ms = 1500) => page.waitForTimeout(ms);

await page.goto(base, { waitUntil: "domcontentloaded" });
await page.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 30000 });
await settle(5000);
await page.screenshot({ path: `${out}01-empty.png` });

await page.click('[data-testid="sample-soi-quad"]');
await page.waitForSelector('[data-testid="concept-card"]', { timeout: 20000 });
await settle(5000);
await page.screenshot({ path: `${out}02-sample-split.png` });

await page.click('[data-testid="view-3d"]');
await settle(2500);
await page.screenshot({ path: `${out}03-sample-3d.png` });

await page.click('[data-testid="view-map"]');
await settle(3500);
await page.screenshot({ path: `${out}04-sample-map.png` });

await page.click('[data-testid="view-split"]');
await page.click('[data-testid="sample-wide-road"]');
await settle(6000);
await page.screenshot({ path: `${out}05-large-split.png` });

const panel = page.locator('[data-testid="panel-scroll"]');
for (const [i, id] of ["limits-card", "envelopes", "concepts", "rules"].entries()) {
  await page.locator(`[data-testid="${id}"]`).scrollIntoViewIfNeeded();
  await panel.evaluate((el, testId) => {
    const target = el.querySelector(`[data-testid="${testId}"]`);
    if (target) el.scrollTop = target.offsetTop - 8;
  }, id);
  await settle(400);
  await page.screenshot({ path: `${out}06-panel-${i + 1}-${id}.png` });
}

console.log(problems.length ? problems.join("\n") : "no console errors or warnings");
await browser.close();
