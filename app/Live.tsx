"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

/**
 * Keeps an open page current. Checks for new events every 10 s and reloads the data only when there are some;
 * with `reels` it also re-reads the reel list every 30 s. Pauses while the tab is hidden.
 */
export function Live({ rev, reels }: { rev: number; reels?: boolean }) {
  const router = useRouter();
  const [ok, setOk] = useState(true);

  // The server renders days and hours, so it needs the viewer's clock.
  useEffect(() => {
    const tz = `tz=${-new Date().getTimezoneOffset()}`;
    if (document.cookie.split("; ").includes(tz)) return;
    document.cookie = `${tz}; path=/; max-age=31536000; samesite=lax`;
    router.refresh();
  }, [router]);

  useEffect(() => {
    const check = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch("/api/pulse");
        if (!res.ok) throw new Error(String(res.status));
        setOk(true);
        if ((await res.json()).rev !== rev) router.refresh();
      } catch {
        setOk(false);
      }
    };
    const pulse = setInterval(check, 10_000);
    const list = reels ? setInterval(() => !document.hidden && router.refresh(), 30_000) : undefined;
    // Coming back from the Instagram app should show the new reel straight away.
    const back = () => !document.hidden && (reels ? router.refresh() : check());
    document.addEventListener("visibilitychange", back);
    return () => {
      clearInterval(pulse);
      clearInterval(list);
      document.removeEventListener("visibilitychange", back);
    };
  }, [rev, reels, router]);

  return (
    <span className={ok ? "live" : "live off"} role="status">
      {ok ? "Live" : "Reconnecting"}
    </span>
  );
}
