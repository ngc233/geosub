import IpGuidePage, { getIpGuideMetadata } from "../../../../components/IpGuidePage";

export const metadata = getIpGuideMetadata("chatgpt-downgrade");

export default function ChatgptDowngradeGuidePage() {
  return <IpGuidePage slug="chatgpt-downgrade" />;
}
