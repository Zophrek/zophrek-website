/**
 * Mock email provider. Appends to an in-memory outbox (unit tests assert on it) and, if
 * EMAIL_MOCK_DIR is set, writes each message as JSON to disk. The domain email service
 * (lib/domain/email.ts) additionally records every send in the `email_log` table for integration
 * tests + audit — so email delivery is assertable at both layers with no live key.
 */
import { env } from "@/lib/config/env";
import type { EmailProvider, EmailTemplate, EmailSendResult } from "@/lib/adapters/types";

export interface SentEmail {
  template: EmailTemplate;
  to: string;
  vars: Record<string, unknown>;
  at: string;
}

const outbox: SentEmail[] = [];

export function getMockOutbox(): readonly SentEmail[] {
  return outbox;
}
export function clearMockOutbox(): void {
  outbox.length = 0;
}

export class MockEmailProvider implements EmailProvider {
  readonly name = "mock";

  async send(
    template: EmailTemplate,
    to: string,
    vars: Record<string, unknown>,
  ): Promise<EmailSendResult> {
    const rec: SentEmail = { template, to, vars, at: new Date().toISOString() };
    outbox.push(rec);
    if (env.emailMockDir) {
      try {
        const fs = await import("node:fs");
        const path = await import("node:path");
        fs.mkdirSync(env.emailMockDir, { recursive: true });
        fs.writeFileSync(
          path.join(env.emailMockDir, `${Date.now()}_${template}.json`),
          JSON.stringify(rec, null, 2),
        );
      } catch {
        // Best-effort; never let mock email logging break a flow.
      }
    }
    return { id: `mock_email_${outbox.length}`, provider: "mock" };
  }
}
