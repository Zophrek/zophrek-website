"use client";
import { useActionState, useState } from "react";
import { Star } from "lucide-react";
import { submitReviewAction, type ReviewState } from "@/lib/actions/reviews";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Shown to employers who have contacted the worker. RLS is the real gate. */
export function ReviewForm({
  workerId,
  slug,
  existing,
}: {
  workerId: string;
  slug: string;
  existing?: { rating: number; body: string | null } | null;
}) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(submitReviewAction, {});
  const [rating, setRating] = useState<number>(existing?.rating ?? 0);

  return (
    <form action={action} className="rounded-lg border p-4">
      <p className="font-medium">{existing ? "Update your review" : "Review this worker"}</p>
      <input type="hidden" name="workerId" value={workerId} />
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="rating" value={rating} />
      <div className="mt-2 flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => setRating(n)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
          >
            <Star
              className={cn(
                "h-6 w-6 transition-colors",
                n <= rating ? "fill-[var(--warning)] text-[var(--warning)]" : "text-muted-foreground",
              )}
            />
          </button>
        ))}
      </div>
      <Textarea
        name="body"
        rows={3}
        defaultValue={existing?.body ?? ""}
        placeholder="How was working with them? (optional)"
        className="mt-3"
      />
      {state.error && <p className="mt-2 text-sm text-destructive">{state.error}</p>}
      {state.ok && <p className="mt-2 text-sm text-[var(--success)]">Review saved — thank you.</p>}
      <Button type="submit" size="sm" className="mt-3" disabled={pending || rating === 0}>
        {pending ? "Saving…" : "Submit review"}
      </Button>
    </form>
  );
}
