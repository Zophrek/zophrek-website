import Link from "next/link";
import { getCurrentUser, dashboardPath } from "@/lib/domain/auth";
import { signOutAction } from "@/lib/actions/auth";
import { Button } from "@/components/ui/button";

export async function SiteHeader() {
  const user = await getCurrentUser();
  return (
    <header className="border-b bg-background/95 sticky top-0 z-40 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 font-semibold text-lg">
          <span className="inline-block h-6 w-6 rounded bg-primary" aria-hidden />
          Zophrek
        </Link>
        <nav className="hidden gap-6 text-sm font-medium sm:flex">
          <Link href="/talent" className="hover:text-accent">Browse talent</Link>
          <Link href="/pricing" className="hover:text-accent">Pricing</Link>
          <Link href="/for-workers" className="hover:text-accent">For workers</Link>
        </nav>
        <div className="flex items-center gap-2">
          {user ? (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href={dashboardPath(user.role)}>Dashboard</Link>
              </Button>
              <form action={signOutAction}>
                <Button type="submit" variant="outline" size="sm">
                  Sign out
                </Button>
              </form>
            </>
          ) : (
            <>
              <Button asChild variant="ghost" size="sm">
                <Link href="/login">Log in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/signup">Sign up</Link>
              </Button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
