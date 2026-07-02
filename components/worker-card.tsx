import Link from "next/link";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { TrustBadge } from "@/components/trust-badge";
import { formatRate } from "@/lib/utils";
import { MapPin } from "lucide-react";

export interface WorkerCardData {
  slug: string;
  name: string;
  headline: string;
  city: string | null;
  skills: string[];
  rateType: "hourly" | "monthly";
  rateAmount: number | null;
  trustScore: number;
  kycStatus?: string;
  englishLevel?: string | null;
}

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function WorkerCard({ w }: { w: WorkerCardData }) {
  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <Avatar className="h-12 w-12">
            <AvatarFallback>{initials(w.name || "ZK")}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <div className="flex items-center justify-between gap-2">
              <Link href={`/workers/${w.slug}`} className="truncate font-semibold hover:underline">
                {w.name}
              </Link>
              <TrustBadge score={w.trustScore} kycStatus={w.kycStatus} showScore={false} />
            </div>
            <p className="mt-0.5 line-clamp-1 text-sm text-muted-foreground">{w.headline}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {w.city && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3" /> {w.city}
                </span>
              )}
              <span className="font-medium text-foreground">
                {formatRate(w.rateType, w.rateAmount)}
              </span>
              {w.englishLevel && <span className="capitalize">English: {w.englishLevel}</span>}
            </div>
          </div>
        </div>
        {w.skills.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {w.skills.slice(0, 4).map((s) => (
              <Badge key={s} variant="outline">
                {s}
              </Badge>
            ))}
            {w.skills.length > 4 && (
              <Badge variant="outline">+{w.skills.length - 4}</Badge>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
