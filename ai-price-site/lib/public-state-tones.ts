import type { IpRiskAssessment } from "./ip-risk-evaluator";
import type { RadarCountryNode } from "./public-map-views";

export function getRadarTones(node: RadarCountryNode | null) {
  if (!node?.latestEvent) {
    return { tone: "monitored", pulseTone: undefined, bubbleTone: "baseline", pillTone: undefined } as const;
  }

  const tone = node.latestEvent.direction === "decrease" ? "low" : "high";
  return {
    tone,
    pulseTone: tone,
    bubbleTone: tone,
    // A mixed count summarizes both directions, unlike the latest event.
    pillTone: node.eventCount > 1 && node.status === "mixed" ? undefined : tone,
  } as const;
}

export function getTimezoneTone({ loading, isCustomQuery, assessment }: {
  loading: boolean;
  isCustomQuery: boolean;
  assessment?: Pick<IpRiskAssessment, "timezoneConsistent" | "riskLevel">;
}) {
  if (loading || isCustomQuery || assessment?.timezoneConsistent == null) return undefined;
  if (assessment.timezoneConsistent) return "low";
  return assessment.riskLevel === "high" ? "high" : "medium";
}
