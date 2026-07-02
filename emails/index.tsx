/**
 * React Email templates for every transactional event, plus subject lines and a renderEmail() that
 * produces {subject, html}. The Resend adapter renders these; the mock adapter only logs vars.
 * A unit test renders every template with sample vars to guarantee none throw.
 */
import * as React from "react";
import {
  Body,
  Button,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import { render } from "@react-email/render";
import { env } from "@/lib/config/env";
import type { EmailTemplate } from "@/lib/adapters/types";

const BRAND = "Zophrek";
const main = { backgroundColor: "#f6f7f9", fontFamily: "Arial, sans-serif" };
const container = {
  backgroundColor: "#ffffff",
  margin: "0 auto",
  padding: "24px",
  maxWidth: "560px",
  borderRadius: "8px",
};
const btn = {
  backgroundColor: "#111827",
  color: "#ffffff",
  padding: "10px 18px",
  borderRadius: "6px",
  textDecoration: "none",
  display: "inline-block",
};

function Layout({ preview, children }: { preview: string; children: React.ReactNode }) {
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={main}>
        <Container style={container}>
          <Heading as="h2" style={{ margin: "0 0 8px" }}>
            {BRAND}
          </Heading>
          {children}
          <Hr style={{ borderColor: "#e5e7eb", margin: "20px 0" }} />
          <Text style={{ color: "#6b7280", fontSize: "12px" }}>
            {BRAND} — connecting Pakistani remote talent with global employers.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

type Vars = Record<string, unknown>;
const s = (v: unknown, d = "") => (typeof v === "string" ? v : d);

export const EMAIL_SUBJECTS: Record<EmailTemplate, (v: Vars) => string> = {
  worker_welcome: () => `Welcome to ${BRAND} — let's get you hired`,
  kyc_result: (v) =>
    v.status === "approved"
      ? `You're verified on ${BRAND} ✓`
      : `Your ${BRAND} verification update`,
  employer_welcome: () => `Welcome to ${BRAND} — start hiring`,
  subscription_receipt: (v) => `Your ${BRAND} ${s(v.plan)} receipt`,
  subscription_dunning: () => `Action needed: your ${BRAND} payment failed`,
  new_message: (v) => `New message from ${s(v.fromName, "a member")} on ${BRAND}`,
  review_request: (v) => `How was working with ${s(v.workerName)}?`,
};

function element(template: EmailTemplate, v: Vars): React.ReactElement {
  switch (template) {
    case "worker_welcome":
      return (
        <Layout preview="Welcome — complete your profile and get verified.">
          <Text>Hi {s(v.name, "there")},</Text>
          <Text>
            Welcome to {BRAND}. Complete your profile and finish identity verification to start
            appearing in employer searches and build your trust score.
          </Text>
          <Section>
            <Button style={btn} href={`${env.siteUrl}/dashboard/worker`}>
              Complete your profile
            </Button>
          </Section>
        </Layout>
      );
    case "kyc_result":
      return (
        <Layout preview="Your identity verification result.">
          <Text>Hi {s(v.name, "there")},</Text>
          {v.status === "approved" ? (
            <Text>
              Great news — your identity verification passed. Your profile now shows a Verified badge
              and your trust score has been updated.
            </Text>
          ) : v.status === "declined" ? (
            <Text>
              We couldn&apos;t verify your identity from the documents provided. You can retry from
              your dashboard. Your profile stays live; verification improves your trust score.
            </Text>
          ) : (
            <Text>Your verification is still in review. We&apos;ll email you when it completes.</Text>
          )}
          <Section>
            <Button style={btn} href={`${env.siteUrl}/dashboard/worker/kyc`}>
              View verification
            </Button>
          </Section>
        </Layout>
      );
    case "employer_welcome":
      return (
        <Layout preview="Welcome — search and hire verified remote talent.">
          <Text>Hi {s(v.companyName, "there")},</Text>
          <Text>
            Welcome to {BRAND}. Search verified Pakistani remote workers for free. Subscribe to a
            plan to message candidates directly — no commissions, you hire and pay them directly.
          </Text>
          <Section>
            <Button style={btn} href={`${env.siteUrl}/pricing`}>
              Choose a plan
            </Button>
          </Section>
        </Layout>
      );
    case "subscription_receipt":
      return (
        <Layout preview="Your subscription receipt.">
          <Text>Hi {s(v.companyName, "there")},</Text>
          <Text>
            Thanks for subscribing to {BRAND} <strong>{s(v.plan)}</strong>
            {v.amount ? ` — $${String(v.amount)}/month` : ""}. Your plan is active
            {v.periodEnd ? ` until ${s(v.periodEnd)}` : ""}.
          </Text>
          <Section>
            <Button style={btn} href={`${env.siteUrl}/dashboard/employer/billing`}>
              Manage billing
            </Button>
          </Section>
        </Layout>
      );
    case "subscription_dunning":
      return (
        <Layout preview="Your payment failed — update your card.">
          <Text>Hi {s(v.companyName, "there")},</Text>
          <Text>
            We couldn&apos;t process your latest {BRAND} payment, so messaging is paused. Update your
            payment method to restore access to your contact quota.
          </Text>
          <Section>
            <Button style={btn} href={`${env.siteUrl}/dashboard/employer/billing`}>
              Update payment
            </Button>
          </Section>
        </Layout>
      );
    case "new_message":
      return (
        <Layout preview="You have a new message.">
          <Text>Hi {s(v.toName, "there")},</Text>
          <Text>
            {s(v.fromName, "Someone")} sent you a message on {BRAND}:
          </Text>
          <Text style={{ fontStyle: "italic", color: "#374151" }}>
            &ldquo;{s(v.snippet)}&rdquo;
          </Text>
          <Section>
            <Button style={btn} href={s(v.threadUrl, `${env.siteUrl}/dashboard`)}>
              Reply
            </Button>
          </Section>
        </Layout>
      );
    case "review_request":
      return (
        <Layout preview="Leave a review.">
          <Text>Hi {s(v.employerName, "there")},</Text>
          <Text>
            You recently connected with <strong>{s(v.workerName)}</strong> on {BRAND}. A short review
            helps other employers and improves the worker&apos;s trust score.
          </Text>
          <Section>
            <Button style={btn} href={s(v.reviewUrl, `${env.siteUrl}/dashboard`)}>
              Leave a review
            </Button>
          </Section>
          <Text style={{ fontSize: "12px", color: "#6b7280" }}>
            <Link href={`${env.siteUrl}/dashboard/employer`}>Manage notifications</Link>
          </Text>
        </Layout>
      );
  }
}

export async function renderEmail(
  template: EmailTemplate,
  vars: Vars,
): Promise<{ subject: string; html: string }> {
  const subject = EMAIL_SUBJECTS[template](vars);
  const html = await render(element(template, vars));
  return { subject, html };
}
