import IpCheckPage, { getIpCheckMetadata } from "../../../components/IpCheckPage";

export const metadata = getIpCheckMetadata("zh");

export default function ZhIpCheckPage() {
  return <IpCheckPage locale="zh" />;
}
