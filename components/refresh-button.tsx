"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { formatFetchedAt } from "@/lib/format";

export function RefreshButton({ fetchedAt }: { fetchedAt: string | null }) {
  const router = useRouter();
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [note, setNote] = useState("");

  async function refresh() {
    setState("loading");
    setNote("");
    try {
      const response = await fetch("/api/auctions/refresh", { method: "POST" });
      const body = await response.json().catch(() => ({})) as { error?: string; warning?: string | null };
      if (!response.ok) throw new Error(body.error || "Refresh failed.");
      router.refresh();
      setState(body.warning ? "error" : "done");
      setNote(body.warning || "Sheet reloaded.");
    } catch (error) {
      setState("error");
      setNote(error instanceof Error ? error.message : "Refresh failed.");
    }
  }

  return (
    <div className="refresh">
      <button type="button" onClick={refresh} disabled={state === "loading"} aria-busy={state === "loading"}>
        {state === "loading" ? "Refreshing…" : "Refresh"}
      </button>
      {fetchedAt ? <small>Updated {formatFetchedAt(fetchedAt)} AK</small> : <small>Sheet time unavailable</small>}
      {note ? <small className={state === "error" ? "is-warn" : "is-ok"}>{note}</small> : null}
    </div>
  );
}
