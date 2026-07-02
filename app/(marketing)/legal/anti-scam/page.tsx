import type { Metadata } from "next";

export const metadata: Metadata = { title: "Anti-scam guidance for employers" };

export default function AntiScamPage() {
  return (
    <>
      <h1>Anti-scam guidance for employers</h1>
      <p>
        Zophrek verifies worker identity (document authenticity + biometric match) and shows a trust
        score, but no directory can eliminate risk entirely. Here is how to hire safely.
      </p>

      <h2>Green flags</h2>
      <ul>
        <li>A &ldquo;Verified&rdquo; trust badge — the worker passed ID verification with liveness and face match.</li>
        <li>Reviews from other employers, a consistent work history, and portfolio links that check out.</li>
        <li>Willingness to do a short paid trial task and a video call.</li>
      </ul>

      <h2>Red flags</h2>
      <ul>
        <li>Asking you to pay <em>before</em> any work (deposits, &ldquo;registration fees,&rdquo; equipment money).</li>
        <li>Refusing a brief video call, or the person on the call not matching the profile photo.</li>
        <li>Pressure to move to untraceable payment methods (gift cards, crypto to unknown wallets).</li>
        <li>Portfolio work that reverse-image-searches to someone else.</li>
      </ul>

      <h2>Safe hiring pattern</h2>
      <ul>
        <li><strong>Start small:</strong> a paid trial task of a few hours before any long engagement.</li>
        <li><strong>Verify on video:</strong> a 15-minute call confirms identity, English level, and fit.</li>
        <li><strong>Pay in arrears at first:</strong> weekly payment for the first month, then whatever cadence you both prefer.</li>
        <li><strong>Use traceable payments:</strong> bank transfer, Wise, or Payoneer — not gift cards.</li>
        <li><strong>Keep early conversations on-platform</strong> so context exists if something goes wrong.</li>
      </ul>

      <h2>Filter by trust score</h2>
      <p>
        You can set a minimum trust score in search and in your employer settings. A low score does
        not mean a worker is fraudulent — new workers start low — but for sensitive roles (finance,
        customer data), prefer Verified workers with review history.
      </p>

      <h2>If something goes wrong</h2>
      <p>
        Report the profile from its page or contact support with the conversation link. Our team
        reviews fraud reports, can suspend accounts, and will preserve evidence on request.
      </p>
    </>
  );
}
