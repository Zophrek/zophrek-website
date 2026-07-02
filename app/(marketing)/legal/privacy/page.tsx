import type { Metadata } from "next";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <>
      <h1>Privacy Policy</h1>
      <p>Last updated: July 2026</p>

      <h2>1. What we collect</h2>
      <ul>
        <li><strong>Account data:</strong> email, password hash, name/company name, role.</li>
        <li><strong>Profile data (workers):</strong> headline, bio, city, skills, rates, portfolio links, photo — public by design, since profiles are a directory listing.</li>
        <li><strong>Contact details (workers):</strong> phone/WhatsApp/email are stored separately and shown only to employers who have used a paid contact on you, to you, and to our admins.</li>
        <li><strong>Usage & security data:</strong> device fingerprint hash and IP address at signup (fraud prevention), message content within the platform, and payment status from our payment provider.</li>
      </ul>

      <h2>2. Identity verification — handled by a specialist, not stored by us</h2>
      <p>
        When a worker chooses to verify, the entire verification (document capture, liveness check,
        face match) happens on our identity partner&apos;s systems (Didit, or an equivalent
        provider). <strong>Your CNIC image and CNIC number never touch Zophrek&apos;s servers and
        are never stored by us.</strong> We receive and store only: the verification result
        (approved/declined/pending), a reference ID, whether liveness passed, a face-match
        confidence score, a device-risk score, and an anonymous face-group identifier used to detect
        duplicate accounts. This is deliberate data minimization: we cannot leak what we do not
        hold.
      </p>
      <p>
        Verification checks document authenticity and biometric match. It is not a NADRA database
        lookup and we never claim government-database confirmation.
      </p>

      <h2>3. How we use data</h2>
      <ul>
        <li>Operating the directory, search, messaging, and subscriptions.</li>
        <li>Computing trust scores from the verification signals listed above.</li>
        <li>Fraud prevention: detecting duplicate/multi accounts via device, IP, and face-group signals. Flags are reviewed by humans; nothing is auto-banned.</li>
        <li>Transactional email (welcome, verification results, receipts, message notifications).</li>
      </ul>

      <h2>4. Sharing</h2>
      <ul>
        <li><strong>Payment:</strong> Stripe processes employer payments; we never see card numbers.</li>
        <li><strong>Verification:</strong> our identity partner processes verification data as described above.</li>
        <li><strong>Email:</strong> our email provider (Resend) delivers transactional email.</li>
        <li>We do not sell personal data.</li>
      </ul>

      <h2>5. Retention & deletion</h2>
      <p>
        You may delete your account at any time; profile and contact data are removed. Records we
        must keep (payment history, audit logs) are retained as required. Verification results are
        deleted with the account.
      </p>

      <h2>6. Your rights</h2>
      <p>
        Contact us to access, correct, or delete your data. Workers in Pakistan: our processing is
        designed to comply with data-minimization principles under Pakistani law (including PECA
        2016); EU/UK users have GDPR rights including access and erasure.
      </p>
    </>
  );
}
