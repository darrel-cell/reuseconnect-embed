export type SlaTone = "ok" | "amber" | "red";

export function stageSlaTone(
  slaStages: Record<string, SlaTone> | undefined,
  status: string
): "amber" | "red" | null {
  const tone = slaStages?.[status];
  return tone === "amber" || tone === "red" ? tone : null;
}

export function slaIconClasses(tone: "amber" | "red" | null): string | null {
  if (tone === "red") return "border-destructive bg-destructive/10";
  if (tone === "amber") return "border-amber-500 bg-amber-500/10";
  return null;
}

export function slaGlyphClass(tone: "amber" | "red" | null): string | null {
  if (tone === "red") return "text-destructive";
  if (tone === "amber") return "text-amber-600";
  return null;
}

export function slaBadgeClass(tone: "amber" | "red" | null, fallback: string): string {
  if (tone === "red") return "bg-destructive/10 text-destructive border-destructive/30";
  if (tone === "amber") return "bg-amber-500/15 text-amber-800 border-amber-500/40";
  return fallback;
}

export function slaTitle(tone: "amber" | "red" | null): string | undefined {
  if (tone === "red") return "Over the agreed service time";
  if (tone === "amber") return "Approaching the agreed service time";
  return undefined;
}
