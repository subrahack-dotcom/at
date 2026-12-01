import { cn } from "@/lib/utils";

const TONES: Record<string, string> = {
  Pending: "bg-gold/15 text-gold",
  "Setting up": "bg-primary/15 text-primary",
  Live: "bg-success/15 text-success",
  Cancelled: "bg-destructive/15 text-destructive",
  New: "bg-gold/15 text-gold",
  Reviewing: "bg-primary/15 text-primary",
  Quoted: "bg-flare/25 text-foreground",
  Closed: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span className={cn("rounded-full px-2.5 py-1 text-xs font-bold whitespace-nowrap", TONES[status] ?? "bg-muted")}>
      {status}
    </span>
  );
}
