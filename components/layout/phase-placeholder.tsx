import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";

interface PhasePlaceholderProps {
  title: string;
  phase: string;
  description: string;
  plannedItems: string[];
}

export function PhasePlaceholder({
  title,
  phase,
  description,
  plannedItems,
}: PhasePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="mt-1 text-sm text-muted">{description}</p>
        </div>
        <Badge variant="brand">Scheduled · {phase}</Badge>
      </div>

      <Card>
        <CardContent className="space-y-3 py-6">
          <p className="text-sm font-medium text-foreground">
            Planned deliverables for this module:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted">
            {plannedItems.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p className="pt-2 text-xs text-subtle">
            No placeholder or fake records are shown here. Database tables for this module are already provisioned in the Phase 1 Prisma schema.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

