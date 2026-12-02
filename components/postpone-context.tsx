"use client";

import { createContext, useContext, useState } from "react";
import { useRouter } from "next/navigation";
import { postponeRecord, type AuctionRecord } from "@/lib/auction-model";

export type StoredPostpone = {
  addressKey: string;
  nextAuctionDate: string;
  note: string;
  stamp: string;
  requestId: string;
  message: string;
};

type PostponeResult = { ok: boolean; message: string };

type PostponeApi = {
  items: Record<string, StoredPostpone>;
  toast: string;
  postpone: (record: AuctionRecord, nextAuctionDate: string, note: string) => Promise<PostponeResult>;
};

const PostponeContext = createContext<PostponeApi>({ items: {}, toast: "", postpone: async () => ({ ok: false, message: "" }) });

function alaskaStamp(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Anchorage", dateStyle: "medium", timeStyle: "short" }).format(now);
}

export function mergeRecord(record: AuctionRecord, items: Record<string, StoredPostpone>): AuctionRecord {
  const item = items[record.addressKey];
  if (!item) return record;
  if (record.nextAuctionDate === item.nextAuctionDate && record.statusKind === "postponed") return record;
  return postponeRecord(record, item.nextAuctionDate, item.note, item.stamp);
}

export function PostponeProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [items, setItems] = useState<Record<string, StoredPostpone>>({});
  const [toast, setToast] = useState("");

  async function postpone(record: AuctionRecord, nextAuctionDate: string, note: string): Promise<PostponeResult> {
    const requestId = `${record.addressKey}:${nextAuctionDate}:${Date.now()}`;
    const pending: StoredPostpone = {
      addressKey: record.addressKey,
      nextAuctionDate,
      note,
      stamp: alaskaStamp(),
      requestId,
      message: "Writing the new auction date to Google Sheets…",
    };
    setItems((current) => ({ ...current, [record.addressKey]: pending }));
    setToast(pending.message);
    const rollback = () => setItems((current) => {
      if (current[record.addressKey]?.requestId !== requestId) return current;
      const next = { ...current };
      delete next[record.addressKey];
      return next;
    });
    try {
      const response = await fetch("/api/auctions/postpone", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addressKey: record.addressKey, nextAuctionDate, note }),
      });
      const body = await response.json().catch(() => ({})) as { message?: string; error?: string; sourceUpdated?: boolean };
      if (!response.ok || !body.sourceUpdated) {
        rollback();
        const message = body.message || body.error || "The auction date was not written to the Google Sheet.";
        setToast(message);
        return { ok: false, message };
      }
      setToast(body.message || "The new auction date was written to the Google Sheet.");
      router.refresh();
      return { ok: true, message: body.message || "The new auction date was written to the Google Sheet." };
    } catch {
      rollback();
      const message = "The auction date was not written. The Google Sheet request did not finish.";
      setToast(message);
      return { ok: false, message };
    }
  }

  return <PostponeContext.Provider value={{ items, toast, postpone }}>{children}</PostponeContext.Provider>;
}

export function usePostpone() {
  return useContext(PostponeContext);
}

export function useLiveRecord(record: AuctionRecord) {
  const { items } = usePostpone();
  return mergeRecord(record, items);
}

export function PostponeToast() {
  const { toast } = usePostpone();
  if (!toast) return null;
  const warn = /not written|not configured|failed|did not/i.test(toast);
  return <p className={`postpone-toast ${warn ? "is-warn" : "is-ok"}`} role="status">{toast}</p>;
}
