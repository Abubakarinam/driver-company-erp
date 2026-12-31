"use client";

import { useEffect, useState } from "react";
import type { Options } from "@/lib/options";

let last: Options | null = null;

/** Drivers, cars and people to choose from. The last answer is shown at once while a fresh one is on its way. */
export function useOptions(): Options | null {
  const [data, setData] = useState<Options | null>(last);
  useEffect(() => {
    let alive = true;
    fetch("/api/options", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Options>) : null))
      .then((d) => {
        if (d) last = d;
        if (alive && d) setData(d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  return data;
}
