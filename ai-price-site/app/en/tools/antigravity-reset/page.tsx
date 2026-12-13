import QuotaResetTrackerPage from "../../../../components/QuotaResetTrackerPage";
import { quotaMetadata } from "../../../../lib/quota-reset-tracker";

export const metadata = quotaMetadata("en", "antigravity");

export default function Page() {
  return <QuotaResetTrackerPage locale="en" tool="antigravity" />;
}
