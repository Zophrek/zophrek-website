import type { Metadata } from "next";

export const metadata: Metadata = { title: "Terms of Service" };

export default function TermsPage() {
  return (
    <>
      <h1>Terms of Service</h1>
      <p>Last updated: July 2026</p>

      <h2>1. What Zophrek is (and is not)</h2>
      <p>
        Zophrek is a talent directory and introduction service. We connect employers with remote
        workers in Pakistan. We are <strong>not</strong> a party to any employment or contracting
        relationship formed between employers and workers. We do not process worker pay, hold funds
        in escrow, or take commissions. All hiring, payment, and work terms are agreed directly
        between the employer and the worker, off-platform.
      </p>

      <h2>2. Accounts</h2>
      <ul>
        <li>Workers may create one profile representing themselves truthfully. Duplicate or impersonated accounts may be flagged and suspended after review.</li>
        <li>Employers are responsible for activity under their organization&apos;s account.</li>
        <li>You must be at least 18 to use Zophrek.</li>
      </ul>

      <h2>3. Subscriptions & contacts</h2>
      <ul>
        <li>Employer subscriptions bill monthly through our payment provider (Stripe) and renew automatically until canceled via the billing portal.</li>
        <li>A &ldquo;contact&rdquo; is consumed the first time you initiate a conversation with a given worker in a billing period. Contact quotas reset at the start of each billing period and unused contacts do not roll over.</li>
        <li>Canceling stops future renewals; access continues to the end of the paid period. Fees are non-refundable except where required by law.</li>
      </ul>

      <h2>4. Verification & trust scores</h2>
      <p>
        Identity verification is performed by a specialist third-party provider and checks document
        authenticity and biometric match (liveness + face match). It is <strong>not</strong> a
        government-database confirmation, a background check, or a guarantee of work quality. Trust
        scores reflect identity confidence signals only. Employers must exercise their own judgment
        when hiring.
      </p>

      <h2>5. Prohibited conduct</h2>
      <ul>
        <li>Circumventing the contact system to scrape or mass-solicit workers.</li>
        <li>Fraud, misrepresentation, fake reviews, or multiple worker identities.</li>
        <li>Any activity described in our Acceptable Use Policy.</li>
      </ul>

      <h2>6. Liability</h2>
      <p>
        Zophrek provides the platform &ldquo;as is.&rdquo; To the maximum extent permitted by law we
        disclaim liability for disputes, losses, or damages arising from hiring relationships formed
        through the platform. Our total liability is limited to the subscription fees you paid in
        the 12 months preceding a claim.
      </p>

      <h2>7. Changes</h2>
      <p>We may update these terms; material changes will be notified by email or in-app notice.</p>
    </>
  );
}
