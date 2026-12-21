import { createClient } from "@supabase/supabase-js";
import { expect, test, type Page } from "@playwright/test";
import { OWNER_STATE, skipLoader } from "./helpers";

test.use({ storageState: OWNER_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
test.beforeEach(async ({ page }) => skipLoader(page));
const admin = () => createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });

/** Adds a field lead due today straight in the database, as if a teammate added it on another phone. */
async function addDueLead(name: string) {
  const db = admin();
  const { data: org } = await db.from("organizations").select("id").eq("slug", "demo-gbs").single();
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  await db.from("contacts").insert({ organization_id: org!.id, full_name: name, company_name: name, field_status: "to_visit", next_follow_up_on: today });
}
/** A downward swipe at the top of the page, as a finger would do it. */
async function pullDown(page: Page) {
  await page.evaluate(async () => {
    const el = document.querySelector(".dp-main")!;
    const touch = (y: number) => new Touch({ identifier: 1, target: el, clientX: 200, clientY: y });
    el.dispatchEvent(new TouchEvent("touchstart", { touches: [touch(120)], bubbles: true }));
    for (const y of [160, 220, 280, 320]) { el.dispatchEvent(new TouchEvent("touchmove", { touches: [touch(y)], bubbles: true })); await new Promise((r) => setTimeout(r, 30)); }
    el.dispatchEvent(new TouchEvent("touchend", { touches: [], bubbles: true }));
  });
}

test("refresh button and pull-to-refresh bring in new data without leaving the page", async ({ page }) => {
  const run = Date.now() % 100000;
  await page.goto("/c/demo-gbs/field");
  await page.waitForLoadState("networkidle");
  const url = page.url();

  await addDueLead(`Fresh Lead A ${run}`);
  await expect(page.getByText(`Fresh Lead A ${run}`)).toHaveCount(0);
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(page.getByText(`Fresh Lead A ${run}`)).toBeVisible();
  expect(page.url()).toBe(url);

  await addDueLead(`Fresh Lead B ${run}`);
  await pullDown(page);
  await expect(page.getByText(`Fresh Lead B ${run}`)).toBeVisible();
  expect(page.url()).toBe(url);
});

test("when a newer version is deployed, the open app offers to update", async ({ page }) => {
  let version = "build-1";
  await page.route("**/api/version", (r) => r.fulfill({ contentType: "application/json", body: JSON.stringify({ version }) }));
  await page.goto("/c/demo-gbs/field");
  await page.waitForLoadState("networkidle");
  await expect(page.getByText("A new version of the app is ready")).toHaveCount(0);
  version = "build-2"; // a deploy happens while the app is open
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByText("A new version of the app is ready")).toBeVisible();
  const reloaded = page.waitForEvent("load");
  await page.getByRole("button", { name: "Update" }).click();
  await reloaded;
});
