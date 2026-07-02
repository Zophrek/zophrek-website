import Link from "next/link";
import { requireUser, dashboardPath } from "@/lib/domain/auth";
import { signOutAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";
import { LayoutDashboard, MessageSquare, CreditCard, ShieldCheck, Search } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser("/dashboard");

  const nav =
    user.role === "employer"
      ? [
          { href: "/dashboard/employer", label: "Overview", icon: LayoutDashboard },
          { href: "/talent", label: "Search talent", icon: Search },
          { href: "/dashboard/messages", label: "Messages", icon: MessageSquare },
          { href: "/dashboard/employer/billing", label: "Billing", icon: CreditCard },
        ]
      : user.role === "worker"
        ? [
            { href: "/dashboard/worker", label: "My profile", icon: LayoutDashboard },
            { href: "/dashboard/worker/kyc", label: "Verification", icon: ShieldCheck },
            { href: "/dashboard/messages", label: "Messages", icon: MessageSquare },
          ]
        : [{ href: "/admin", label: "Admin", icon: LayoutDashboard }];

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-semibold">
            <span className="inline-block h-5 w-5 rounded bg-primary" aria-hidden />
            Zophrek
          </Link>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted-foreground sm:inline">{user.email}</span>
            <form action={signOutAction}>
              <Button type="submit" variant="outline" size="sm">
                Sign out
              </Button>
            </form>
          </div>
        </div>
      </header>
      <div className="mx-auto flex w-full max-w-6xl flex-1 gap-8 px-4 py-8">
        <aside className="hidden w-48 shrink-0 sm:block">
          <nav className="space-y-1">
            {nav.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className="flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium hover:bg-secondary"
              >
                <n.icon className="h-4 w-4" />
                {n.label}
              </Link>
            ))}
          </nav>
        </aside>
        <main className="min-w-0 flex-1">{children}</main>
      </div>
    </div>
  );
}
