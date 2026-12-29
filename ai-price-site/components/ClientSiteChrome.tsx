"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useLayoutEffect, useState, type ReactNode } from "react";

// The root layout keeps its initial header on soft navigations. Let only the
// current article supply a replacement, including null for an unpublished translation.
export const GuideTranslationContext = createContext<string | null | undefined>(undefined);
const SetGuideTranslation = createContext<((href: string | null) => void) | null>(null);

export function GuideTranslation({ href }: { href: string | null }) {
  const setTranslation = useContext(SetGuideTranslation);
  useLayoutEffect(() => {
    setTranslation?.(href);
    return () => setTranslation?.(null);
  }, [href, setTranslation]);
  return null;
}

export default function ClientSiteChrome({
  children,
  header,
  footer,
}: {
  children: ReactNode;
  header: ReactNode;
  footer: ReactNode;
}) {
  const pathname = usePathname();
  const [translation, setTranslation] = useState<string | null>();

  const isAdminRoute =
    pathname.startsWith("/admin") || pathname.startsWith("/admin-login");

  if (isAdminRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <GuideTranslationContext value={translation}>{header}</GuideTranslationContext>
      <main>
        <SetGuideTranslation value={setTranslation}>{children}</SetGuideTranslation>
      </main>
      {footer}
    </>
  );
}
