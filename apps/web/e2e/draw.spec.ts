import { expect, test } from "@playwright/test";

test("drawing a plot by hand analyses it, and dragging a corner updates it live", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.waitForSelector('[data-testid="map-canvas"][data-ready="true"]', { timeout: 45_000 });
  await page.waitForTimeout(1500);

  await page.getByTestId("draw-plot").click();
  const box = await page.getByTestId("map-canvas").boundingBox();
  if (!box) throw new Error("map not laid out");
  const at = (fx: number, fy: number) => ({ x: box.x + box.width * fx, y: box.y + box.height * fy });
  const corners = [at(0.38, 0.4), at(0.62, 0.42), at(0.6, 0.62), at(0.4, 0.6)];
  for (const c of corners) {
    await page.mouse.move(c.x, c.y, { steps: 4 });
    await page.mouse.click(c.x, c.y);
    await page.waitForTimeout(200);
  }
  // click the first corner again to close the outline
  await page.mouse.move(corners[0].x, corners[0].y, { steps: 4 });
  await page.mouse.click(corners[0].x, corners[0].y);

  await expect(page.getByTestId("site-card")).toBeVisible();
  await expect(page.getByTestId("zone-code")).toHaveText("ย.4");
  await expect(page.getByTestId("max-gfa")).toBeVisible();
  const before = await page.getByTestId("site-card").innerText();

  // drag the second corner outwards: the plot grows and the figures follow
  const from = corners[1];
  await page.mouse.move(from.x, from.y, { steps: 3 });
  await page.mouse.down();
  await page.mouse.move(from.x + 40, from.y - 35, { steps: 12 });
  await page.mouse.up();
  await expect
    .poll(async () => page.getByTestId("site-card").innerText(), { timeout: 15_000 })
    .not.toBe(before);
  await expect(page.getByTestId("results")).toBeVisible();
  expect(errors).toEqual([]);
});
