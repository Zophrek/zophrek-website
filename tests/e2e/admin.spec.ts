import { test, expect } from "@playwright/test";
import { login, PASSWORD } from "./helpers";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@zophrek.com";

test.describe("admin: queue, flags, suspend/reinstate", () => {
  test("admin sees the seeded fraud queue with flagged multi-account cases", async ({ page }) => {
    await login(page, ADMIN_EMAIL, PASSWORD);
    await page.goto("/admin");
    await expect(page.getByRole("heading", { name: "Review queue" })).toBeVisible();
    // Seed creates one face-dedup pair + one shared-device pair (both open)
    await expect(page.getByText("Same face, multiple accounts").first()).toBeVisible();
    await expect(page.getByText("Shared device/IP").first()).toBeVisible();
  });

  test("admin can suspend a flagged worker and reinstate them", async ({ page }) => {
    await login(page, ADMIN_EMAIL, PASSWORD);
    page.on("dialog", (d) => d.accept()); // confirm() dialogs

    await page.goto("/admin/workers");
    await expect(page.getByRole("heading", { name: "Users — workers" })).toBeVisible();

    // Suspend the first non-suspended worker
    const suspendBtn = page.getByRole("button", { name: "Suspend", exact: true }).first();
    await suspendBtn.click();
    await expect(page.getByText("Suspended").first()).toBeVisible({ timeout: 10000 });

    // Reinstate
    await page.getByRole("button", { name: "Reinstate" }).first().click();
    await expect(page.getByRole("button", { name: "Reinstate" })).toHaveCount(0, {
      timeout: 10000,
    });
  });

  test("admin actions land in the audit log", async ({ page }) => {
    await login(page, ADMIN_EMAIL, PASSWORD);
    await page.goto("/admin/audit");
    await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
    await expect(page.locator("code").first()).toBeVisible(); // at least one action recorded
  });

  test("admin sees subscriptions and email log", async ({ page }) => {
    await login(page, ADMIN_EMAIL, PASSWORD);
    await page.goto("/admin/subscriptions");
    await expect(page.getByText("Brightline Commerce")).toBeVisible();
    await page.goto("/admin/emails");
    await expect(page.getByText(/worker_welcome|employer_welcome/).first()).toBeVisible();
  });
});
