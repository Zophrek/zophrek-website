import { ShieldCheck, ShieldAlert, Shield } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { trustBand } from "@/lib/config/trust";
import { cn } from "@/lib/utils";

/** Visualizes a worker's identity trust score (0-100) as a labelled badge. */
export function TrustBadge({
  score,
  kycStatus,
  showScore = true,
  className,
}: {
  score: number;
  kycStatus?: string;
  showScore?: boolean;
  className?: string;
}) {
  const band = trustBand(score);
  if (band === "verified") {
    return (
      <Badge variant="success" className={cn("gap-1", className)}>
        <ShieldCheck className="h-3.5 w-3.5" />
        Verified{showScore ? ` · ${score}` : ""}
      </Badge>
    );
  }
  if (band === "established") {
    return (
      <Badge variant="secondary" className={cn("gap-1", className)}>
        <Shield className="h-3.5 w-3.5" />
        Established{showScore ? ` · ${score}` : ""}
      </Badge>
    );
  }
  return (
    <Badge variant="warning" className={cn("gap-1", className)}>
      <ShieldAlert className="h-3.5 w-3.5" />
      {kycStatus === "none" ? "Unverified" : "Building trust"}
      {showScore ? ` · ${score}` : ""}
    </Badge>
  );
}
