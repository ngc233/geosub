import IpGuidePage, { getIpGuideMetadata } from "../../../../components/IpGuidePage";

export const metadata = getIpGuideMetadata("cross-region-ip");

export default function CrossRegionIpGuidePage() {
  return <IpGuidePage slug="cross-region-ip" />;
}
