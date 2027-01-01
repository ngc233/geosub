import type { Metadata } from "next";
import SponsorPageView, {
  getSponsorPageMetadata,
} from "../../../components/sponsor/SponsorPageView";

export const metadata: Metadata = {
  ...getSponsorPageMetadata("zh"),
  robots: { index: false, follow: true },
};

export default function SponsorPage() {
  return <SponsorPageView locale="zh" />;
}
