import { type Page, expect } from "@playwright/test";

export const PASSWORD = "Password123!";

/** Unique-per-run email so e2e re-runs don't collide with seeded/previous users. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}.${Date.now()}.${Math.floor(Math.random() * 1e4)}@e2e.example.com`;
}

export async function signupWorker(page: Page, email: string, name = "E2E Worker") {
  await page.goto("/signup?role=worker");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/dashboard\/worker/, { timeout: 15000 });
}

export async function signupEmployer(page: Page, email: string, company = "E2E Co") {
  await page.goto("/signup?role=employer");
  await page.getByRole("button", { name: "I'm hiring" }).click();
  await page.getByLabel("Company name").fill(company);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/dashboard\/employer/, { timeout: 15000 });
}

export async function login(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/dashboard|admin/, { timeout: 15000 });
}

/** Subscribe the logged-in employer to a plan through the mock checkout. */
export async function subscribeMock(page: Page, plan: "starter" | "pro" | "premium" = "starter") {
  await page.goto("/dashboard/employer/billing");
  await page
    .locator(`form:has(input[name="plan"][value="${plan}"]) button[type="submit"]`)
    .first()
    .click();
  await expect(page).toHaveURL(/billing\/mock-checkout/, { timeout: 15000 });
  await page.getByRole("button", { name: /Pay \$\d+ \(simulated\)/ }).click();
  await expect(page).toHaveURL(/billing\?checkout=success/, { timeout: 15000 });
}
