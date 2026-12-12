import AiPlanRadarPage from "../../../../components/AiPlanRadarPage";
import { getRadarMetadata } from "../../../../lib/ai-plan-radar";

export const metadata = getRadarMetadata("en");

export default function Page() {
  return <AiPlanRadarPage locale="en" />;
}
