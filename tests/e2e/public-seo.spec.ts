import { test, expect } from "@playwright/test";

test.describe("public pages + SEO", () => {
  test("home renders with WebSite JSON-LD", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Hire verified Pakistani");
    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    expect(ld).toBeTruthy();
    expect(JSON.parse(ld!)["@type"]).toBe("WebSite");
  });

  test("a seeded public worker profile carries ProfilePage + Person JSON-LD", async ({ page }) => {
    await page.goto("/talent");
    await page.locator('a[href^="/workers/"]').first().click();
    await expect(page).toHaveURL(/workers\//);

    const scripts = page.locator('script[type="application/ld+json"]');
    const count = await scripts.count();
    let found = false;
    for (let i = 0; i < count; i++) {
      const data = JSON.parse((await scripts.nth(i).textContent()) ?? "{}");
      if (data["@type"] === "ProfilePage") {
        found = true;
        expect(data.mainEntity["@type"]).toBe("Person");
        expect(data.mainEntity["@id"]).toMatch(/\/workers\/.+#person$/);
        expect(data.mainEntity.name).toBeTruthy();
        expect(Array.isArray(data.mainEntity.knowsAbout)).toBe(true);
      }
    }
    expect(found).toBe(true);
  });

  test("category page carries ItemList JSON-LD and unique per-page data", async ({ page }) => {
    await page.goto("/category/virtual-assistant");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Virtual Assistants");
    await expect(page.getByText(/\d+ verified profiles/)).toBeVisible();

    const ld = await page.locator('script[type="application/ld+json"]').first().textContent();
    const data = JSON.parse(ld!);
    expect(data["@type"]).toBe("CollectionPage");
    expect(data.mainEntity["@type"]).toBe("ItemList");
    expect(data.mainEntity.numberOfItems).toBeGreaterThanOrEqual(5);
  });

  test("category page with enough workers is indexable (no noindex)", async ({ page }) => {
    await page.goto("/category/virtual-assistant"); // seeded with 9 workers ≥ threshold 5
    const robots = page.locator('meta[name="robots"]');
    if ((await robots.count()) > 0) {
      const content = (await robots.first().getAttribute("content")) ?? "";
      expect(content).not.toContain("noindex");
    }
  });

  test("sitemap and robots resolve", async ({ request }) => {
    const robots = await request.get("/robots.txt");
    expect(robots.ok()).toBe(true);
    expect(await robots.text()).toContain("sitemap.xml");

    const sitemap = await request.get("/sitemap.xml");
    expect(sitemap.ok()).toBe(true);
    const xml = await sitemap.text();
    expect(xml).toContain("/talent");
    expect(xml).toContain("/category/");
  });

  test("paywall on public profile for anonymous visitors", async ({ page }) => {
    await page.goto("/talent");
    await page.locator('a[href^="/workers/"]').first().click();
    await expect(page.getByText("Messaging requires an employer subscription")).toBeVisible();
    // Contact PII must never render for anon visitors
    await expect(page.getByText("Direct contact")).toHaveCount(0);
  });
});
