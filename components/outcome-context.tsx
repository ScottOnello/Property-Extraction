"use client";

import { createContext, useContext, useSyncExternalStore } from "react";
import type { OutcomeName } from "@/lib/google-sheets";

export const OUTCOME_STORAGE_KEY = "anchor-field-desk-outcomes-v1";
export const OUTCOME_EVENT = "anchor-outcomes";

export type StoredOutcome = {
  id: string;
  address: string;
  outcome: OutcomeName;
  winningBid: string;
  postponedTo: string;
  notes: string;
  updatedAt: string;
};

const EMPTY_OUTCOMES: Record<string, StoredOutcome> = {};
export const OutcomesContext = createContext<Record<string, StoredOutcome>>(EMPTY_OUTCOMES);
let cachedRaw: string | null = null;
let cachedOutcomes: Record<string, StoredOutcome> = EMPTY_OUTCOMES;

function subscribe(callback: () => void) {
  window.addEventListener(OUTCOME_EVENT, callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener(OUTCOME_EVENT, callback);
    window.removeEventListener("storage", callback);
  };
}

export function readOutcomes(): Record<string, StoredOutcome> {
  if (typeof window === "undefined") return EMPTY_OUTCOMES;
  const raw = window.localStorage.getItem(OUTCOME_STORAGE_KEY);
  if (raw === cachedRaw) return cachedOutcomes;
  cachedRaw = raw;
  if (!raw) {
    cachedOutcomes = EMPTY_OUTCOMES;
    return cachedOutcomes;
  }
  try {
    const parsed = JSON.parse(raw) as unknown;
    cachedOutcomes = parsed && typeof parsed === "object" ? parsed as Record<string, StoredOutcome> : EMPTY_OUTCOMES;
  } catch {
    cachedOutcomes = EMPTY_OUTCOMES;
  }
  return cachedOutcomes;
}

export function writeOutcomes(items: Record<string, StoredOutcome>) {
  window.localStorage.setItem(OUTCOME_STORAGE_KEY, JSON.stringify(items));
  window.dispatchEvent(new Event(OUTCOME_EVENT));
}

export function OutcomeProvider({ children }: { children: React.ReactNode }) {
  const items = useSyncExternalStore(subscribe, readOutcomes, () => EMPTY_OUTCOMES);
  return <OutcomesContext.Provider value={items}>{children}</OutcomesContext.Provider>;
}

export function LocalBadge({ id }: { id: string }) {
  const item = useContext(OutcomesContext)[id];
  if (!item) return null;
  return <span className="pill pill-local">On this phone · {item.outcome}</span>;
}
