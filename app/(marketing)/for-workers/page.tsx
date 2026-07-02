import type { Metadata } from "next";
import Link from "next/link";
import { ShieldCheck, UserPlus, BadgeCheck, MessageSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "For workers — get hired by global employers",
  description:
    "Create a free profile on Zophrek, verify your identity, and get discovered by employers worldwide. You keep 100% of your pay — no commissions, ever.",
};

const STEPS = [
  {
    icon: UserPlus,
    title: "1. Create your free profile",
    body: "Add your headline, skills, rate, and portfolio. Takes about 10 minutes. Profiles are free forever.",
  },
  {
    icon: BadgeCheck,
    title: "2. Verify your identity",
    body: "Complete a quick ID + selfie check from your phone. Verified workers earn a badge and rank higher in employer searches. We never store your CNIC image or number.",
  },
  {
    icon: MessageSquare,
    title: "3. Get contacted by employers",
    body: "Employers subscribe to message you. Replying is always free for you. Negotiate your rate and terms directly.",
  },
  {
    icon: ShieldCheck,
    title: "4. Get hired and paid directly",
    body: "You work directly with the employer and they pay you directly — bank transfer, Payoneer, Wise, whatever you agree. Zophrek takes 0% of your pay.",
  },
];

export default function ForWorkersPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-16">
      <div className="text-center">
        <h1 className="text-3xl font-bold sm:text-4xl">Get hired by employers worldwide</h1>
        <p className="mx-auto mt-3 max-w-2xl text-muted-foreground">
          Zophrek connects Pakistani remote workers with employers in the US, UK, Europe, and
          beyond. Free profile, free messaging, and you keep 100% of what you earn.
        </p>
        <Button asChild size="lg" className="mt-6">
          <Link href="/signup?role=worker">Create your free profile</Link>
        </Button>
      </div>

      <div className="mt-14 grid gap-4 sm:grid-cols-2">
        {STEPS.map((s) => (
          <Card key={s.title}>
            <CardContent className="p-6">
              <s.icon className="h-6 w-6 text-accent" />
              <h2 className="mt-3 font-semibold">{s.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{s.body}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <section className="mt-14 rounded-xl border bg-secondary/40 p-6">
        <h2 className="font-semibold">About identity verification & your privacy</h2>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm text-muted-foreground">
          <li>
            Verification is handled by a specialist identity partner. It checks that your document
            is authentic and that your selfie matches it (with liveness detection).
          </li>
          <li>
            <strong>We never store your CNIC image or number on our servers.</strong> We keep only
            the verification result and a reference ID.
          </li>
          <li>
            Verification is optional — but verified workers get a trust badge, rank higher, and win
            more contacts from employers.
          </li>
        </ul>
      </section>
    </div>
  );
}
