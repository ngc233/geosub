import QuotaResetTrackerPage from "../../../../components/QuotaResetTrackerPage";
import { quotaMetadata } from "../../../../lib/quota-reset-tracker";

export const metadata = quotaMetadata("zh", "codex");

export default function Page() {
  return <QuotaResetTrackerPage locale="zh" tool="codex" />;
}
