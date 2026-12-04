import IpGuidePage, { getIpGuideMetadata } from "../../../../components/IpGuidePage";

export const metadata = getIpGuideMetadata("claude-ban-ip");

export default function ClaudeBanIpGuidePage() {
  return <IpGuidePage slug="claude-ban-ip" />;
}
