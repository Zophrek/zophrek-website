"use server";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { sendEmail } from "@/lib/domain/email";
import { recordSignupDevice } from "@/lib/domain/fraud";
import { dashboardPath, type Role } from "@/lib/domain/auth";

const signUpSchema = z.object({
  role: z.enum(["worker", "employer"]),
  email: z.string().email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
  fullName: z.string().min(2).optional(),
  companyName: z.string().min(2).optional(),
});

export type ActionState = { error?: string; ok?: boolean; notice?: string };

async function deviceFingerprint(): Promise<{ hash: string; ip: string }> {
  const h = await headers();
  const ua = h.get("user-agent") ?? "unknown";
  const lang = h.get("accept-language") ?? "";
  const ip = (h.get("x-forwarded-for") ?? "0.0.0.0").split(",")[0].trim();
  const hash = createHash("sha256").update(`${ua}|${lang}`).digest("hex").slice(0, 32);
  return { hash, ip };
}

export async function signUpAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signUpSchema.safeParse({
    role: formData.get("role"),
    email: formData.get("email"),
    password: formData.get("password"),
    fullName: formData.get("fullName") || undefined,
    companyName: formData.get("companyName") || undefined,
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Invalid input" };
  const { role, email, password, fullName, companyName } = parsed.data;

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { role, full_name: fullName, company_name: companyName } },
  });
  if (error) return { error: error.message };
  const userId = data.user?.id;

  if (userId) {
    if (role === "worker") {
      const { hash, ip } = await deviceFingerprint();
      await recordSignupDevice(userId, hash, ip).catch(() => {});
      await sendEmail("worker_welcome", email, { name: fullName ?? "there" }).catch(() => {});
    } else {
      await sendEmail("employer_welcome", email, { companyName: companyName ?? "there" }).catch(
        () => {},
      );
    }
  }

  // Email confirmation disabled (local/dev) → session present; else ask them to confirm.
  if (data.session) redirect(dashboardPath(role as Role));
  redirect("/login?notice=check-email");
}

const signInSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  next: z.string().optional(),
});

export async function signInAction(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    next: formData.get("next") || undefined,
  });
  if (!parsed.success) return { error: "Enter a valid email and password" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { error: "Invalid email or password" };

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", (await supabase.auth.getUser()).data.user?.id ?? "")
    .single();
  redirect(parsed.data.next || dashboardPath((profile?.role ?? "worker") as Role));
}

export async function signOutAction() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}
