import { expect, test, type Page } from "@playwright/test";

const problems: string[] = [];

async function openApp(page: Page, hash = "") {
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  await page.goto(`/${hash}`);
  await page.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 45_000 });
}

test.beforeEach(() => {
  problems.length = 0;
});

test.afterEach(() => {
  // Tile and font requests can fail offline; they are not application errors.
  expect(
    problems.filter((p) => !/Failed to load resource|net::ERR|tiles|glyphs|sprite/i.test(p)),
  ).toEqual([]);
});

test("an unmarked road reads as unfinished, said once", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await expect(page.getByTestId("no-road-callout")).toHaveCount(0);
  await expect(page.getByTestId("map-hint")).toContainText("Drag a corner");

  // unmark the side the sample came with
  await page.getByTestId("edge-chip-0-0").click();

  await expect(page.getByTestId("no-road-callout")).toHaveCount(1);
  await expect(page.getByTestId("map-hint")).toHaveText(
    "Click a side of the plot to mark it as facing the road",
  );
  // every concept names the check that fails it
  const failures = page.getByTestId("concept-failure");
  await expect(failures.first()).toHaveText("Plot faces a public road: no side marked");
  expect(await failures.count()).toBe(await page.getByTestId("concept-card").count());
  // the failing check leads the checklist and is counted
  await expect(page.getByTestId("checklist").locator("li").first()).toContainText(
    "Plot faces a public road",
  );
  await expect(page.getByTestId("checklist-count")).toContainText("1 fail");
  // said once: the engine no longer repeats it as a warning
  await expect(page.getByText(/road height limit are not applied/)).toHaveCount(0);
});

test("a side that does not run along the chosen road is questioned", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await expect(page.getByTestId("off-road-note-0")).toHaveCount(0);

  // side 3 is the back of the plot, away from the soi
  await page.getByTestId("edge-chip-0-2").click();

  await expect(page.getByTestId("off-road-note-0")).toContainText(
    "Side 3 does not run along this road in the register",
  );
  // the road picker shows the name only, so an edited width cannot contradict it
  await expect(page.getByLabel("Road 1", { exact: true })).not.toContainText(" m");
});

test("the answer sits at the top of the panel, with the detail folded away", async ({ page }) => {
  await openApp(page);
  await expect(page.getByTestId("panel-subtitle")).toBeVisible();
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");

  const bar = page.getByTestId("summary-bar");
  await expect(bar).toContainText("ย.4");
  await expect(bar).toContainText("2,000 m²");
  await expect(bar).toContainText("3 concepts pass checks");
  await expect(page.getByTestId("panel-subtitle")).toHaveCount(0);

  // the long reference sections start closed, and say what is inside
  const rules = page.getByTestId("rules");
  await expect(rules.locator("summary")).toContainText(/\d+ applied · \d+ not applicable/);
  await expect(rules.locator("details")).toHaveJSProperty("open", false);
  await expect(page.getByTestId("assumptions").locator("details")).toHaveJSProperty("open", false);

  // the bar jumps to a section, opening it if it was closed
  await bar.getByRole("button", { name: "Rules" }).click();
  await expect(rules.locator("details")).toHaveJSProperty("open", true);
  await expect(rules.locator("summary")).toBeInViewport();
  await bar.getByRole("button", { name: "Limits" }).click();
  await expect(page.getByTestId("max-gfa")).toBeInViewport();

  // the bar stays in view, and turns into the way back when the road is missing
  await expect(bar).toBeInViewport();
  await page.getByTestId("panel-scroll").evaluate((el) => el.scrollTo(0, 0));
  await page.getByTestId("edge-chip-0-0").click();
  const noRoad = bar.getByRole("button", { name: "No road marked" });
  await expect(noRoad).toBeVisible();
  await page.getByTestId("panel-scroll").evaluate((el) => el.scrollTo(0, el.scrollHeight));
  await noRoad.click();
  await expect(page.getByTestId("no-road-callout")).toBeInViewport();
  // the page itself still never scrolls
  expect(
    await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight),
  ).toBeLessThanOrEqual(1);
});

test("Redraw and Clear can both be undone", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");

  await page.getByTestId("draw-plot").click(); // Redraw
  await expect(page.getByTestId("results")).toHaveCount(0);
  await page.getByRole("button", { name: "Cancel drawing" }).click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await expect(page.getByTestId("edge-chip-0-0")).toHaveAttribute("aria-pressed", "true");

  await page.getByTestId("clear-plot").click();
  await expect(page.getByTestId("empty-state")).toBeVisible();
  await page.getByTestId("restore-plot").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await expect(page.getByTestId("edge-chip-0-0")).toHaveAttribute("aria-pressed", "true");
});

test("a study survives a reload and travels as a link", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  const width = page.getByLabel("Right-of-way width");
  await width.fill("10");
  await width.press("Tab");
  await expect(page.getByTestId("max-gfa")).toContainText("3,497");
  await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#s=[\w-]+$/);

  await page.reload();
  await page.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 45_000 });
  await expect(page.getByTestId("max-gfa")).toContainText("3,497");
  await expect(page.getByTestId("edge-chip-0-0")).toHaveAttribute("aria-pressed", "true");
  // 10 m is not the register's figure for this soi, so it is not presented as such
  await expect(page.getByTestId("width-source-0")).toContainText(/not in register/i);

  await page.getByTestId("copy-link").click();
  await expect(page.getByTestId("copy-link")).toContainText("Copied");
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const other = await context.newPage();
  await other.goto(link);
  await other.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 45_000 });
  await expect(other.getByTestId("max-gfa")).toContainText("3,497");
  await other.close();

  // clearing the plot clears the link
  await page.getByTestId("clear-plot").click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe("");
});

test("a damaged link opens the empty app", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await openApp(page, "#s=bm90LWEtc3R1ZHk");
  await expect(page.getByTestId("empty-state")).toBeVisible();
  expect(errors).toEqual([]);
});

test("labels agree with the numbers beside them", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-wide-road").click();
  await expect(page.getByTestId("max-gfa")).toContainText("10,000");

  // 22.99 m is not "23.0 m": that is where the high-rise rules start
  await expect(page.getByTestId("envelope-mid")).toContainText("under 23.0 m");
  await page.getByTestId("envelope-mid").click();
  await expect(page.getByTestId("envelope-detail")).toContainText("under 23.0 m");
  await expect(page.getByTestId("envelope-detail")).not.toContainText("22.99");

  // a concept passes the checks that were run; it is not certified to comply
  const first = page.getByTestId("concept-card").first();
  await expect(first).toContainText("Passes checks");
  await expect(first).not.toContainText("Complies");
  await expect(first).toContainText(/\d+ not checked/);
  await expect(page.getByTestId("concepts")).not.toContainText("Maximum-yield");

  // with parking left out of FAR, the percentage says what it leaves out
  await expect(page.getByTestId("concepts")).not.toContainText("parking floors not counted");
  await page.getByTestId("assumptions-toggle").click();
  await page.getByLabel("Parking counts toward FAR").click();
  await expect(page.getByTestId("concepts")).toContainText("parking floors not counted");
});

test("text is legible, focus is visible and narrow screens are told so", async ({ page }) => {
  await openApp(page);
  // step 2 is announced before there is a plot to mark a road on
  await expect(page.getByTestId("road-placeholder")).toContainText("Road");
  await page.getByTestId("sample-wide-road").click();
  await expect(page.getByTestId("max-gfa")).toContainText("10,000");
  await expect(page.getByTestId("road-placeholder")).toHaveCount(0);

  // nothing is set smaller than 11 px
  const small = await page.evaluate(() => {
    const found: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("body *")) {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!own || !el.getClientRects().length) continue;
      const size = parseFloat(getComputedStyle(el).fontSize);
      if (size < 11) found.push(`${size}px "${el.textContent?.trim().slice(0, 30)}"`);
    }
    return found;
  });
  expect(small).toEqual([]);

  // keyboard focus shows a 2 px ring on plain buttons: a side chip, a 3D layer pill
  for (const target of [
    page.getByTestId("edge-chip-0-1"),
    page.getByRole("button", { name: "Setbacks" }),
  ]) {
    await target.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(target).toBeFocused();
    const outline = await target.evaluate((el) => {
      const style = getComputedStyle(el);
      return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
    });
    expect(outline.style).toBe("solid");
    expect(outline.width).toBeGreaterThanOrEqual(2);
  }

  // the 3D legend lists only what is switched on, and can be folded away
  const legend = page.getByTestId("scene-legend");
  await expect(legend).toContainText("Road setback");
  await page.getByRole("button", { name: "Setbacks" }).click();
  await expect(legend).not.toContainText("Road setback");
  await expect(legend).toContainText("Buildable envelope");
  await legend.locator("summary").click();
  await expect(legend.getByText("Buildable envelope")).toBeHidden();

  // below 900 px the layout would clip, so the app says what it needs instead
  await page.setViewportSize({ width: 800, height: 700 });
  await expect(page.getByText("This tool needs a screen at least 900 px wide")).toBeVisible();
  await expect(page.getByTestId("panel-scroll")).toBeHidden();
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.getByTestId("panel-scroll")).toBeVisible();
  await expect(page.getByTestId("max-gfa")).toContainText("10,000");
});

test("a link pasted into an open tab replaces the study on screen", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#s=/);
  const soi = await page.evaluate(() => window.location.hash);

  await page.getByTestId("sample-wide-road").click();
  await expect(page.getByTestId("max-gfa")).toContainText("10,000");
  await expect.poll(() => page.evaluate(() => window.location.hash)).not.toBe(soi);

  // same-document navigation, as when a link is pasted into the address bar
  await page.evaluate((hash) => {
    window.location.hash = hash;
  }, soi);
  await expect(page.getByTestId("max-gfa")).toContainText("2,000");
  expect(await page.evaluate(() => window.location.hash)).toBe(soi);
});

test("the summary says so when its figures could not be updated", async ({ page }) => {
  await openApp(page);
  await page.getByTestId("sample-soi-quad").click();
  const bar = page.getByTestId("summary-bar");
  await expect(bar).toContainText("3 concepts pass checks");

  await page.route("**/api/analyze", (route) => route.abort());
  await page.getByTestId("type-detached_house").click();

  await expect(bar).toContainText("Not updated");
  await expect(bar).not.toContainText("concepts pass checks");
});
