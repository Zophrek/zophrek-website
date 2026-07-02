import { test, expect } from "@playwright/test";
import { uniqueEmail, signupWorker } from "./helpers";

test.describe("worker journey: signup → profile → mock KYC → trust visible", () => {
  test("full onboarding flow", async ({ page }) => {
    const email = uniqueEmail("worker");
    await signupWorker(page, email, "Zara Testworth");

    // Fill the profile
    await page.getByLabel("Headline").fill("E2E test virtual assistant for founders");
    await page.getByLabel("City").selectOption("Karachi");
    await page.getByLabel("English level").selectOption("fluent");
    await page.getByLabel("Rate (USD)").fill("9");
    await page
      .getByLabel("About you")
      .fill(
        "I am an end-to-end test profile. I handle inboxes, calendars, travel and research for busy founders across US time zones with fast, documented communication.",
      );
    // pick three skills
    await page.getByRole("button", { name: "Inbox Management" }).click();
    await page.getByRole("button", { name: "Calendar & Scheduling" }).click();
    await page.getByRole("button", { name: "Web Research" }).click();
    await page.getByRole("button", { name: "Save profile" }).click();
    await expect(page.getByText("Profile saved.")).toBeVisible({ timeout: 10000 });

    // Start mock KYC → hosted simulate page → approve
    await page.goto("/dashboard/worker/kyc");
    await page.getByRole("button", { name: "Start verification" }).click();
    await expect(page).toHaveURL(/kyc\/simulate/, { timeout: 15000 });
    await page.getByRole("button", { name: "Complete verification (approve)" }).click();

    // Back on the KYC page: verified badge + trust breakdown visible
    await expect(page).toHaveURL(/dashboard\/worker\/kyc/, { timeout: 15000 });
    await expect(page.getByText("Verified", { exact: false }).first()).toBeVisible();
    await expect(page.getByText("KYC verified")).toBeVisible(); // breakdown component row
    await expect(page.getByText(/\d+\/35/)).toBeVisible(); // kyc weight earned/max
  });
});
