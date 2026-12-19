// Path: src/lib/now.ts   Change type: NEW
import { useEffect, useState } from "react";

/** Current time, refreshed every second while a timer runs, otherwise twice a minute. */
export function useNow(fast: boolean): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), fast ? 1000 : 30_000);
    return () => window.clearInterval(id);
  }, [fast]);
  return now;
}
