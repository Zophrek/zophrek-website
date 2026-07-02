/**
 * Real Resend email adapter. Renders the React Email template to HTML and sends via Resend.
 * Only constructed when SERVICES_MODE=live and EMAIL_PROVIDER=resend. Re-check https://resend.com/docs
 * (and verify your sending domain) before enabling.
 */
import { Resend } from "resend";
import { env, requireEnv } from "@/lib/config/env";
import { renderEmail } from "@/emails";
import type { EmailProvider, EmailTemplate, EmailSendResult } from "@/lib/adapters/types";

export class ResendEmailProvider implements EmailProvider {
  readonly name = "resend";
  private resend = new Resend(requireEnv("RESEND_API_KEY"));

  async send(
    template: EmailTemplate,
    to: string,
    vars: Record<string, unknown>,
  ): Promise<EmailSendResult> {
    const { subject, html } = await renderEmail(template, vars);
    const { data, error } = await this.resend.emails.send({
      from: env.emailFrom,
      to,
      subject,
      html,
    });
    if (error) throw new Error(`Resend send failed: ${error.message}`);
    return { id: data?.id ?? "unknown", provider: "resend" };
  }
}
