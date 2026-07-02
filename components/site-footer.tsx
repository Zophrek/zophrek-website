import Link from "next/link";
import { VERTICALS } from "@/lib/config/skills";

export function SiteFooter() {
  return (
    <footer className="border-t mt-16">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:grid-cols-2 md:grid-cols-4 text-sm">
        <div>
          <div className="flex items-center gap-2 font-semibold">
            <span className="inline-block h-5 w-5 rounded bg-primary" aria-hidden />
            Zophrek
          </div>
          <p className="mt-3 text-muted-foreground">
            Hire verified Pakistani remote talent. Direct hiring, no commissions.
          </p>
        </div>
        <div>
          <h3 className="font-medium">Categories</h3>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            {VERTICALS.slice(0, 5).map((v) => (
              <li key={v.slug}>
                <Link href={`/category/${v.slug}`} className="hover:text-foreground">
                  {v.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>
        <div>
          <h3 className="font-medium">Company</h3>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li><Link href="/pricing" className="hover:text-foreground">Pricing</Link></li>
            <li><Link href="/for-workers" className="hover:text-foreground">For workers</Link></li>
            <li><Link href="/talent" className="hover:text-foreground">Browse talent</Link></li>
          </ul>
        </div>
        <div>
          <h3 className="font-medium">Legal</h3>
          <ul className="mt-3 space-y-2 text-muted-foreground">
            <li><Link href="/legal/terms" className="hover:text-foreground">Terms</Link></li>
            <li><Link href="/legal/privacy" className="hover:text-foreground">Privacy</Link></li>
            <li><Link href="/legal/acceptable-use" className="hover:text-foreground">Acceptable use</Link></li>
            <li><Link href="/legal/anti-scam" className="hover:text-foreground">Anti-scam guide</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t py-6 text-center text-xs text-muted-foreground">
        © {new Date().getFullYear()} Zophrek. All rights reserved.
      </div>
    </footer>
  );
}
