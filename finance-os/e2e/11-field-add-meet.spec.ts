import { expect, test } from "@playwright/test";
import { OWNER_STATE, skipLoader } from "./helpers";

test.use({ storageState: OWNER_STATE, viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true,
  geolocation: { latitude: 12.9352, longitude: 77.6245, accuracy: 10 }, permissions: ["geolocation"] });
test.beforeEach(async ({ page }) => skipLoader(page));
const run = Date.now() % 100000;

test("full lead form: a Google Maps link fills the name and the pin", async ({ page }) => {
  await page.goto("/c/demo-gbs/field/leads/new");
  await page.fill("input[aria-label='Google Maps link']", `https://www.google.com/maps/place/Linked+Detailing+${run}/@12.95,77.6,15z/data=!3d12.9401!4d77.6102`);
  await page.getByRole("button", { name: "Fill" }).click();
  await expect(page.getByText("Pin set: 12.94010, 77.61020")).toBeVisible();
  await expect(page.locator("input[name=company_name]")).toHaveValue(`Linked Detailing ${run}`);
  await page.fill("input[aria-label='Google Maps link']", "https://example.com/not-maps");
  await page.getByRole("button", { name: "Fill" }).click();
  await expect(page.getByText("Paste a Google Maps link")).toBeVisible();
});

test("meetings: booked in the OS, with Add to Google Calendar when Google is not connected", async ({ page }) => {
  await page.goto("/c/demo-gbs/field/leads/new");
  await page.fill("input[name=company_name]", `Meet Detailing ${run}`);
  await page.fill("input[name=phone]", `95${String(run).padStart(5, "0")}654`);
  await page.getByRole("button", { name: "Add lead" }).click();
  await expect(page.getByRole("status").first()).toHaveText("Lead added.");
  const tomorrow = new Date(Date.now() + 5.5 * 3600_000 + 86400_000).toISOString().slice(0, 10);
  await page.fill("input[name=date]", tomorrow);
  await page.fill("input[name=time]", "15:30");
  await page.fill("input[name=email]", "owner@meet-detailing.in");
  await page.getByRole("button", { name: "Book meeting" }).click();
  await expect(page.getByRole("status").first()).toContainText("Meeting saved in the OS");
  await expect(page.getByText(`Demo: Meet Detailing ${run}`)).toBeVisible();
  const add = page.getByRole("link", { name: "Add to Google Calendar" });
  await expect(add).toHaveAttribute("href", /calendar\.google\.com\/calendar\/render\?action=TEMPLATE/);
  await expect(add).toHaveAttribute("href", /add=owner%40meet-detailing\.in/);
  await expect(add).toHaveAttribute("href", new RegExp(`dates=${tomorrow.replace(/-/g, "")}T100000Z`));
  await expect(page.locator("input[name=next_follow_up_on]")).toHaveValue(tomorrow);
});
