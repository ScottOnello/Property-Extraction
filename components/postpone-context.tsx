"use client";

import { createContext, useContext, useState, useSyncExternalStore } from "react";
import { postponeRecord, type AuctionRecord } from "@/lib/auction-model";

export const POSTPONE_KEY = "anchor-field-desk-postponements-v1";
const EVENT = "anchor-postponements";

export type StoredPostpone = {
  addressKey: string;
  nextAuctionDate: string;
  note: string;
  stamp: string;
  sync: "pending" | "phone" | "sheet" | "error";
  message: string;
};

const EMPTY: Record<string, StoredPostpone> = {};
let cachedRaw: string | null = null;
let cachedItems: Record<string, StoredPostpone> = EMPTY;

function readItems(): Record<string, StoredPostpone> {
  if (typeof window === "undefined") return EMPTY;
  const raw = window.localStorage.getItem(POSTPONE_KEY);
  if (raw === cachedRaw) return cachedItems;
  cachedRaw = raw;
  if (!raw) {
    cachedItems = EMPTY;
    return cachedItems;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    cachedItems = parsed && typeof parsed === "object" ? parsed as Record<string, StoredPostpone> : EMPTY;
  } catch {
    cachedItems = EMPTY;
  }
  return cachedItems;
}

function writeItems(items: Record<string, StoredPostpone>) {
  window.localStorage.setItem(POSTPONE_KEY, JSON.stringify(items));
  cachedRaw = null;
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

function alaskaStamp(now = new Date()) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "America/Anchorage", dateStyle: "medium", timeStyle: "short" }).format(now);
}

export function mergeRecord(record: AuctionRecord, items: Record<string, StoredPostpone>): AuctionRecord {
  const item = items[record.addressKey];
  if (!item) return record;
  if (record.nextAuctionDate === item.nextAuctionDate && record.statusKind === "postponed") return record;
  return postponeRecord(record, item.nextAuctionDate, item.note, item.stamp);
}

type PostponeApi = {
  items: Record<string, StoredPostpone>;
  toast: string;
  postpone: (record: AuctionRecord, nextAuctionDate: string, note: string) => void;
};

const PostponeContext = createContext<PostponeApi>({ items: EMPTY, toast: "", postpone: () => undefined });

export function PostponeProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribe, readItems, () => EMPTY);
  const [toast, setToast] = useState("");
  function postpone(record: AuctionRecord, nextAuctionDate: string, note: string) {
    const stamp = alaskaStamp();
    const pending: StoredPostpone = { addressKey: record.addressKey, nextAuctionDate, note, stamp, sync: "pending", message: "Moving this sale…" };
    setToast(pending.message);
    writeItems({ ...readItems(), [record.addressKey]: pending });
    void fetch("/api/auctions/postpone", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ addressKey: record.addressKey, nextAuctionDate, note }),
    }).then(async (response) => {
      const body = await response.json().catch(() => ({})) as { message?: string; error?: string; sourceUpdated?: boolean; configured?: boolean };
      const current = readItems()[record.addressKey];
      if (!current || current.stamp !== stamp) return;
      const sync = body.sourceUpdated ? "sheet" : body.configured === false ? "phone" : "error";
      const message = body.message || body.error || "The sheet did not confirm the postponement.";
      setToast(message);
      writeItems({ ...readItems(), [record.addressKey]: { ...current, sync, message } });
    }).catch(() => {
      const current = readItems()[record.addressKey];
      if (!current || current.stamp !== stamp) return;
      const message = "Saved on this phone. The sheet update did not finish.";
      setToast(message);
      writeItems({ ...readItems(), [record.addressKey]: { ...current, sync: "error", message } });
    });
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
  const warn = /not configured|failed|did not/i.test(toast);
  return <p className={`postpone-toast ${warn ? "is-warn" : "is-ok"}`} role="status">{toast}</p>;
}
