import type { Metadata } from "next";

export const metadata: Metadata = { title: "Acceptable Use Policy" };

export default function AcceptableUsePage() {
  return (
    <>
      <h1>Acceptable Use Policy</h1>
      <p>Last updated: July 2026</p>

      <h2>Everyone</h2>
      <ul>
        <li>No illegal activity, harassment, hate speech, or threats in profiles, messages, or reviews.</li>
        <li>No malware, phishing links, or attempts to compromise other users or the platform.</li>
        <li>No scraping, bulk data extraction, or automated account creation.</li>
      </ul>

      <h2>Workers</h2>
      <ul>
        <li>One account per person. Duplicate or shared identities are flagged for review.</li>
        <li>Profiles must describe you truthfully — your real name, your real skills, your real portfolio.</li>
        <li>No reselling access to your account or fronting for someone else&apos;s work.</li>
      </ul>

      <h2>Employers</h2>
      <ul>
        <li>Use contacts to discuss legitimate work opportunities only — no MLM/pyramid recruiting, &ldquo;pay-to-apply&rdquo; schemes, or requests for money from workers (see our Anti-Scam Guide).</li>
        <li>No requesting identity documents from workers directly; verification is handled by the platform.</li>
        <li>No harvesting contact details to spam outside the platform.</li>
      </ul>

      <h2>Enforcement</h2>
      <p>
        Violations can lead to content removal, feature limits, or account suspension. Fraud flags
        are always reviewed by a human before suspension. To report abuse, contact support with the
        profile or message link.
      </p>
    </>
  );
}
