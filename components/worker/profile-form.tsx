"use client";
import { useActionState } from "react";
import { updateProfileAction, type WorkerProfileState } from "@/lib/actions/worker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { VERTICALS, ENGLISH_LEVELS, PK_CITIES } from "@/lib/config/skills";
import { cn } from "@/lib/utils";
import { useState } from "react";

export interface ProfileFormValues {
  headline: string;
  city: string | null;
  bio: string | null;
  rate_type: "hourly" | "monthly";
  rate_amount: number | null;
  availability: string | null;
  english_level: string | null;
  portfolio_links: string[];
  is_hidden: boolean;
  phone: string | null;
  whatsapp: string | null;
  skillSlugs: string[];
}

export function WorkerProfileForm({ initial }: { initial: ProfileFormValues }) {
  const [state, action, pending] = useActionState<WorkerProfileState, FormData>(
    updateProfileAction,
    {},
  );
  const [selected, setSelected] = useState<Set<string>>(new Set(initial.skillSlugs));

  function toggleSkill(slug: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(slug)) next.delete(slug);
      else if (next.size < 15) next.add(slug);
      return next;
    });
  }

  return (
    <form action={action} className="space-y-6">
      {Array.from(selected).map((s) => (
        <input key={s} type="hidden" name="skills" value={s} />
      ))}

      <div className="space-y-1.5">
        <Label htmlFor="headline">Headline</Label>
        <Input
          id="headline"
          name="headline"
          defaultValue={initial.headline}
          placeholder="e.g. E-commerce VA — Shopify & Amazon FBA specialist"
          required
          minLength={8}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="city">City</Label>
          <select
            id="city"
            name="city"
            defaultValue={initial.city ?? ""}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="">Select city</option>
            {PK_CITIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="english_level">English level</Label>
          <select
            id="english_level"
            name="english_level"
            defaultValue={initial.english_level ?? ""}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm capitalize"
          >
            <option value="">Select level</option>
            {ENGLISH_LEVELS.map((e) => (
              <option key={e} value={e} className="capitalize">{e}</option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="rate_type">Rate type</Label>
          <select
            id="rate_type"
            name="rate_type"
            defaultValue={initial.rate_type}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            <option value="hourly">Hourly (USD)</option>
            <option value="monthly">Monthly (USD)</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="rate_amount">Rate (USD)</Label>
          <Input
            id="rate_amount"
            name="rate_amount"
            type="number"
            min={1}
            defaultValue={initial.rate_amount ?? ""}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="availability">Availability</Label>
          <Input
            id="availability"
            name="availability"
            defaultValue={initial.availability ?? ""}
            placeholder="e.g. Full-time, US hours"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="bio">About you</Label>
        <Textarea
          id="bio"
          name="bio"
          rows={6}
          defaultValue={initial.bio ?? ""}
          placeholder="Your experience, the tools you use, and the results you've delivered. At least 60 characters for your profile to be indexable."
        />
      </div>

      <div className="space-y-2">
        <Label>Skills (up to 15)</Label>
        {VERTICALS.map((v) => (
          <div key={v.slug} className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground">{v.name}</p>
            <div className="flex flex-wrap gap-1.5">
              {v.subSkills.map((s) => (
                <button key={s.slug} type="button" onClick={() => toggleSkill(s.slug)}>
                  <Badge
                    variant={selected.has(s.slug) ? "default" : "outline"}
                    className={cn("cursor-pointer", !selected.has(s.slug) && "hover:bg-secondary")}
                  >
                    {s.name}
                  </Badge>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="portfolio_links">Portfolio links (one per line, up to 5)</Label>
        <Textarea
          id="portfolio_links"
          name="portfolio_links"
          rows={3}
          defaultValue={initial.portfolio_links.join("\n")}
          placeholder={"https://github.com/you\nhttps://yourportfolio.com"}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="phone">Phone (shown only to paying employers)</Label>
          <Input id="phone" name="phone" defaultValue={initial.phone ?? ""} placeholder="+92 3xx xxxxxxx" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="whatsapp">WhatsApp (shown only to paying employers)</Label>
          <Input id="whatsapp" name="whatsapp" defaultValue={initial.whatsapp ?? ""} placeholder="+92 3xx xxxxxxx" />
        </div>
      </div>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="is_hidden" defaultChecked={initial.is_hidden} className="h-4 w-4" />
        Hide my profile from search (you can still reply to existing conversations)
      </label>

      {state.error && <p className="text-sm text-destructive">{state.error}</p>}
      {state.ok && <p className="text-sm text-[var(--success)]">Profile saved.</p>}
      <Button type="submit" disabled={pending}>
        {pending ? "Saving…" : "Save profile"}
      </Button>
    </form>
  );
}
