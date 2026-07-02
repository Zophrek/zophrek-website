import { describe, it, expect } from "vitest";
import { renderEmail, EMAIL_SUBJECTS } from "@/emails";
import type { EmailTemplate } from "@/lib/adapters/types";

const SAMPLE_VARS: Record<EmailTemplate, Record<string, unknown>> = {
  worker_welcome: { name: "Ayesha" },
  kyc_result: { name: "Ayesha", status: "approved" },
  employer_welcome: { companyName: "Acme Co" },
  subscription_receipt: { companyName: "Acme Co", plan: "Pro", amount: 79, periodEnd: "2026-08-01" },
  subscription_dunning: { companyName: "Acme Co", plan: "Pro" },
  new_message: {
    toName: "Ayesha",
    fromName: "Acme Co",
    snippet: "Hi, are you available?",
    threadUrl: "http://localhost:3000/dashboard/messages/1",
  },
  review_request: {
    employerName: "Acme Co",
    workerName: "Ayesha",
    reviewUrl: "http://localhost:3000/review/1",
  },
};

describe("email templates render", () => {
  const templates = Object.keys(SAMPLE_VARS) as EmailTemplate[];

  it.each(templates)("%s renders to non-empty HTML with a subject", async (template) => {
    const { subject, html } = await renderEmail(template, SAMPLE_VARS[template]);
    expect(subject.length).toBeGreaterThan(0);
    expect(html).toContain("Zophrek");
    expect(html.length).toBeGreaterThan(100);
  });

  it("kyc_result subject differs for approved vs declined", () => {
    const approved = EMAIL_SUBJECTS.kyc_result({ status: "approved" });
    const declined = EMAIL_SUBJECTS.kyc_result({ status: "declined" });
    expect(approved).not.toBe(declined);
  });
});
