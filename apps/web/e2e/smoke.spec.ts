import { expect, test, type Page } from "@playwright/test";

const problems: string[] = [];

async function openApp(page: Page) {
  problems.length = 0;
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  await page.goto("/");
  await page.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 45_000 });
}

function appErrors() {
  // Tile and font requests can fail offline; they are not application errors.
  return problems.filter((p) => !/Failed to load resource|net::ERR|tiles|glyphs|sprite/i.test(p));
}

test("a sample plot on a narrow soi shows the zone, the cap and two concepts", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();

  await expect(page.getByTestId("zone-code")).toHaveText("ย.4");
  await expect(page.getByTestId("zone-subzone")).toContainText("ย.4-28");
  // 5 m soi, more than 500 m from a station: a condominium is capped at 2,000 m²
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  expect(await page.getByTestId("concept-card").count()).toBeGreaterThanOrEqual(2);
  await expect(page.getByTestId("envelope-high")).toContainText(/not available/i);
  await expect(page.getByTestId("checklist")).toBeVisible();

  // both views are live
  await expect(page.locator('[data-testid="scene"] canvas')).toBeVisible();
  await expect(page.getByTestId("map-canvas")).toBeVisible();

  // the page itself never scrolls; only the panel does
  const overflow = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(overflow).toBeLessThanOrEqual(1);
  expect(appErrors()).toEqual([]);
});

test("widening the road updates everything without a reload", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await page.evaluate(() => {
    (window as unknown as { __marker: number }).__marker = 1;
  });

  const width = page.getByLabel("Right-of-way width");
  await width.fill("10");
  await width.press("Tab");

  // 10 m road: cap lifts to FAR 3 x 1,165.7 m² = 3,497 m², and a high-rise becomes possible
  await expect(page.getByTestId("max-gfa")).toContainText("3,497");
  await expect(page.getByTestId("width-source-0")).toContainText(/not in register/i);
  await expect(page.getByTestId("envelope-high")).not.toContainText(/not available/i);
  expect(await page.evaluate(() => (window as unknown as { __marker?: number }).__marker)).toBe(1);
  expect(appErrors()).toEqual([]);
});

test("building type and view switches keep the app working", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-wide-road").click();
  await expect(page.getByTestId("zone-code")).toHaveText("ย.4");
  // 19 m road, 3,917 m² plot: FAR would allow 11,750 m², the use cap holds it at 10,000
  await expect(page.getByTestId("max-gfa")).toContainText("10,000");

  await page.getByTestId("type-detached_house").click();
  await expect(page.getByTestId("envelope-mid")).toContainText(/not available/i);
  expect(await page.getByTestId("concept-card").count()).toBeGreaterThanOrEqual(2);

  for (const view of ["3d", "map", "split"]) {
    await page.getByTestId(`view-${view}`).click();
    await expect(page.getByTestId("results")).toBeVisible();
  }
  await page.getByTestId("clear-plot").click();
  await expect(page.getByTestId("draw-plot")).toBeVisible();
  expect(appErrors()).toEqual([]);
});
