import { permanentRedirect } from "next/navigation";

export default function RootIpCheckRedirectPage() {
  permanentRedirect("/zh/ip-check");
}
