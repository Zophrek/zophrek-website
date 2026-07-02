import { test, expect } from "@playwright/test";
import { uniqueEmail, signupEmployer, subscribeMock, login, PASSWORD } from "./helpers";

test.describe("employer journey: subscribe → search → contact → message", () => {
  test("mock checkout activates the plan and quota appears", async ({ page }) => {
    const email = uniqueEmail("employer");
    await signupEmployer(page, email, "Playwright Hiring Co");
    await subscribeMock(page, "starter");

    await page.goto("/dashboard/employer");
    await expect(page.getByText("0 / 30")).toBeVisible({ timeout: 10000 });
    await expect(page.getByText("Active")).toBeVisible();
  });

  test("subscribed employer can open a contact and send a message", async ({ page }) => {
    const email = uniqueEmail("employer");
    await signupEmployer(page, email, "Contacting Co");
    await subscribeMock(page, "starter");

    // Find a seeded worker via search and open their profile
    await page.goto("/talent");
    await page.locator('a[href^="/workers/"]').first().click();
    await expect(page).toHaveURL(/workers\//);

    // Spend a contact → thread opens
    await page.getByRole("button", { name: "Message this worker" }).click();
    await expect(page).toHaveURL(/dashboard\/messages\//, { timeout: 15000 });

    // Send a message
    await page.getByPlaceholder("Write a message…").fill("Hello from Playwright! Are you available?");
    await page.getByRole("button", { name: "Send" }).click();
    await expect(page.getByText("Hello from Playwright! Are you available?")).toBeVisible({
      timeout: 10000,
    });

    // Quota decremented on the overview
    await page.goto("/dashboard/employer");
    await expect(page.getByText("1 / 30")).toBeVisible({ timeout: 10000 });
  });

  test("free employer is blocked by the paywall with an upsell", async ({ page }) => {
    // Seeded free-tier employer (no subscription)
    await login(page, "employer.free@example.com", PASSWORD);
    await page.goto("/talent");
    await page.locator('a[href^="/workers/"]').first().click();
    await page.getByRole("button", { name: "Message this worker" }).click();
    await expect(page.getByText("Subscribe to a plan to message workers.")).toBeVisible({
      timeout: 10000,
    });
    await expect(page.getByRole("link", { name: "Manage subscription →" })).toBeVisible();
  });

  test("over-quota employer is blocked", async ({ page }) => {
    // Seeded: quota of 1, already fully spent on ONE worker. Contacting any OTHER worker must be
    // refused. Re-contacting the same worker is idempotent (opens the existing thread), so if we
    // happen to hit that one worker, move on to the next result.
    await login(page, "employer.overquota@example.com", PASSWORD);

    let blocked = false;
    for (let i = 0; i < 3 && !blocked; i++) {
      await page.goto("/talent?page=2");
      await page.locator('a[href^="/workers/"]').nth(i).click();
      await expect(page).toHaveURL(/workers\//);
      await page.getByRole("button", { name: "Message this worker" }).click();
      try {
        await expect(
          page.getByText("You've used all your contacts this period."),
        ).toBeVisible({ timeout: 8000 });
        blocked = true;
      } catch {
        // idempotent same-worker case → landed in the thread; try the next worker
        await expect(page).toHaveURL(/dashboard\/messages\//);
      }
    }
    expect(blocked).toBe(true);
    await expect(page.getByRole("link", { name: "Manage subscription →" })).toBeVisible();
  });

  test("past_due employer is blocked (inactive subscription)", async ({ page }) => {
    await login(page, "employer.pastdue@example.com", PASSWORD);
    await page.goto("/talent");
    await page.locator('a[href^="/workers/"]').first().click();
    await page.getByRole("button", { name: "Message this worker" }).click();
    await expect(
      page.getByText(/Subscribe to a plan|inactive|lapsed/i).first(),
    ).toBeVisible({ timeout: 10000 });
  });
});
