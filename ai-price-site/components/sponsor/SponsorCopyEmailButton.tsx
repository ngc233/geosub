"use client";

import { useEffect, useRef, useState } from "react";

type Props = { email: string; copy: string; copied: string; failed: string };

export default function SponsorCopyEmailButton({ email, copy, copied, failed }: Props) {
  const [feedback, setFeedback] = useState<"copied" | "failed" | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const request = useRef(0);

  useEffect(() => () => {
    request.current++;
    window.clearTimeout(timer.current);
  }, []);

  async function copyEmail() {
    const id = ++request.current;
    window.clearTimeout(timer.current);
    let success = false;
    try {
      await navigator.clipboard.writeText(email);
      success = true;
    } catch {
      // 剪贴板不可用时提示用户手动复制旁边的邮箱。
    }
    if (request.current !== id) return;
    setFeedback(success ? "copied" : "failed");
    timer.current = window.setTimeout(() => setFeedback(null), 1600);
  }

  return (
    <button type="button" aria-live="polite" onClick={copyEmail}
      className={feedback === "copied" ? "gs-sponsor-copy-btn is-copied" : "gs-sponsor-copy-btn"}>
      {feedback === "copied" ? copied : feedback === "failed" ? failed : copy}
    </button>
  );
}
