import QuotaResetTrackerPage from "../../../../components/QuotaResetTrackerPage";
import { quotaMetadata } from "../../../../lib/quota-reset-tracker";

export const metadata = quotaMetadata("en", "codex");

export default function Page() {
  return <QuotaResetTrackerPage locale="en" tool="codex" />;
}
