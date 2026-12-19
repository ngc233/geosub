import SoftwarePurchasePage, { softwarePurchaseMetadata } from "../../../../components/SoftwarePurchasePage";
import { overviewOwnsSearchIntent } from "../../../../lib/software-purchase-scope";
import PricingDetailPage, {
  getPricingDetailMetadata,
  type PricingDetailPageProps,
} from "../../../../components/PricingDetailPage";

export const revalidate = 1800;

export async function generateMetadata(props: PricingDetailPageProps) {
  if (overviewOwnsSearchIntent((await props.params).slug)) return softwarePurchaseMetadata({ ...props, locale: "en" });
  return getPricingDetailMetadata({ ...props, locale: "en" });
}

export default async function SoftwarePricingDetailPage(props: PricingDetailPageProps) {
  if (overviewOwnsSearchIntent((await props.params).slug)) return <SoftwarePurchasePage {...props} locale="en" />;
  return (
    <PricingDetailPage
      {...props}
      locale="en"
      routeCategory="software"
    />
  );
}
