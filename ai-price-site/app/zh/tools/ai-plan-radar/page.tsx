import AiPlanRadarPage from "../../../../components/AiPlanRadarPage";
import { getRadarMetadata } from "../../../../lib/ai-plan-radar";

export const metadata = getRadarMetadata("zh");

export default function Page() {
  return <AiPlanRadarPage locale="zh" />;
}
