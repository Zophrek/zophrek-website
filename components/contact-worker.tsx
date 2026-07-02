"use client";
import { useActionState } from "react";
import Link from "next/link";
import { MessageSquare, Lock } from "lucide-react";
import { openContactAction, type ContactState } from "@/lib/actions/contacts";
import { Button } from "@/components/ui/button";

/**
 * Contact CTA on a worker profile. The button spends a contact via open_contact() (DB-enforced).
 * On a paywall failure the server action returns a reason we surface with the right upsell link.
 */
export function ContactWorker({
  workerId,
  canMessage,
}: {
  workerId: string;
  canMessage: boolean;
}) {
  const [state, action, pending] = useActionState<ContactState, FormData>(openContactAction, {});

  if (!canMessage) {
    return (
      <div className="rounded-lg border bg-secondary/50 p-4 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <Lock className="h-4 w-4" /> Messaging requires an employer subscription
        </p>
        <p className="mt-1 text-muted-foreground">
          Log in as an employer and subscribe to a plan to message this worker directly.
        </p>
        <div className="mt-3 flex gap-2">
          <Button asChild size="sm">
            <Link href="/pricing">See plans</Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/login">Log in</Link>
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="workerId" value={workerId} />
      <Button type="submit" className="w-full" disabled={pending}>
        <MessageSquare className="h-4 w-4" />
        {pending ? "Opening…" : "Message this worker"}
      </Button>
      {state.error && (
        <div className="rounded-md bg-secondary p-3 text-sm">
          <p>{state.error}</p>
          {(state.reason === "over_quota" ||
            state.reason === "no_subscription" ||
            state.reason === "expired") && (
            <Link href="/dashboard/employer/billing" className="mt-1 inline-block text-accent hover:underline">
              Manage subscription →
            </Link>
          )}
        </div>
      )}
    </form>
  );
}
