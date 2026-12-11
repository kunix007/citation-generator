"use client";

import { useEffect, useState } from "react";

/**
 * This week's real results, counted from the site's own event log
 * (task_complete rows the tool records in D1). Nothing is invented:
 * when the count cannot be read, the line stays empty rather than
 * guessing a number.
 */
export function ResultsCount() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/_site/stats", { headers: { accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { results7d?: number | null } | null) => {
        if (alive && data && typeof data.results7d === "number") setCount(data.results7d);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  if (count === null) return null;
  return (
    <p className="results-count" data-shipsite-live-results>
      Results this week: {count.toLocaleString("en-US")} formatted reference{count === 1 ? "" : "s"}, counted from this site&rsquo;s own event log. No other numbers are shown because none are measured yet.
    </p>
  );
}
