import IpCheckPage, { getIpCheckMetadata } from "../../../components/IpCheckPage";

export const metadata = getIpCheckMetadata("en");

export default function EnIpCheckPage() {
  return <IpCheckPage locale="en" />;
}
