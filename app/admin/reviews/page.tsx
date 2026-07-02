import { requireRole } from "@/lib/domain/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { moderateReviewAction } from "@/lib/actions/admin";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Star } from "lucide-react";

export const dynamic = "force-dynamic";

interface ReviewRow {
  id: string;
  rating: number;
  body: string | null;
  is_hidden: boolean;
  created_at: string;
  workers: { name: string } | null;
  employers: { company_name: string } | null;
}

export default async function AdminReviewsPage() {
  await requireRole("admin", "/admin/reviews");
  const admin = createAdminClient();
  const { data } = await admin
    .from("reviews")
    .select("id, rating, body, is_hidden, created_at, workers(name), employers(company_name)")
    .order("created_at", { ascending: false })
    .limit(50);
  const reviews = (data ?? []) as unknown as ReviewRow[];

  return (
    <div>
      <h1 className="text-2xl font-bold">Review moderation</h1>
      <div className="mt-6 space-y-3">
        {reviews.length === 0 && <p className="text-muted-foreground">No reviews yet.</p>}
        {reviews.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="flex text-[var(--warning)]">
                    {Array.from({ length: r.rating }).map((_, i) => (
                      <Star key={i} className="h-4 w-4 fill-current" />
                    ))}
                  </span>
                  <span className="text-sm">
                    <strong>{r.employers?.company_name ?? "Employer"}</strong> →{" "}
                    <strong>{r.workers?.name ?? "Worker"}</strong>
                  </span>
                  {r.is_hidden && <Badge variant="destructive">Hidden</Badge>}
                </div>
                <form action={moderateReviewAction}>
                  <input type="hidden" name="reviewId" value={r.id} />
                  <input type="hidden" name="action" value={r.is_hidden ? "unhide" : "hide"} />
                  <Button type="submit" size="sm" variant={r.is_hidden ? "outline" : "destructive"}>
                    {r.is_hidden ? "Restore" : "Hide"}
                  </Button>
                </form>
              </div>
              {r.body && <p className="mt-2 text-sm text-muted-foreground">{r.body}</p>}
              <p className="mt-1 text-xs text-muted-foreground">
                {new Date(r.created_at).toLocaleString()}
              </p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
