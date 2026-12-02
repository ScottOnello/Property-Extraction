"use client";

import { useId, useState, type FormEvent } from "react";
import type { AuctionRecord } from "@/lib/auction-model";
import { addDays, alaskaToday, formatSheetDate, formatShortDate } from "@/lib/format";
import { useLiveRecord, usePostpone } from "./postpone-context";

const PRESETS = [30, 45, 60] as const;

export function PostponeButton({ record, prominent = false }: { record: AuctionRecord; prominent?: boolean }) {
  const live = useLiveRecord(record);
  const { postpone } = usePostpone();
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const titleId = useId();
  const base = live.nextAuctionDate && live.nextAuctionDate > alaskaToday() ? live.nextAuctionDate : alaskaToday();

  function choose(days: number) {
    setDate(addDays(base, days));
    setError("");
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!date) {
      setError("Choose a new auction date.");
      return;
    }
    if (date <= alaskaToday()) {
      setError("Pick a date after today in Alaska.");
      return;
    }
    setSaving(true);
    setError("");
    const result = await postpone(live, date, note.trim());
    setSaving(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setOpen(false);
    setNote("");
  }

  return (
    <>
      <button type="button" className={prominent ? "postpone-btn prominent" : "postpone-btn"} onClick={() => { setDate(""); setOpen(true); }}>
        Postpone
      </button>
      {open ? (
        <div className="postpone-overlay" role="presentation">
          <form className="postpone-card" role="dialog" aria-modal="true" aria-labelledby={titleId} onSubmit={submit}>
            <h2 id={titleId}>Postpone</h2>
            <p className="card-meta">{live.address}</p>
            <p>Current sale date: <strong>{live.nextAuctionDate ? formatShortDate(live.nextAuctionDate) : "none on the sheet"}</strong></p>
            <div className="preset-row">
              {PRESETS.map((days) => {
                const next = addDays(base, days);
                return (
                  <button type="button" key={days} className={date === next ? "on" : ""} onClick={() => choose(days)}>
                    +{days} days
                    <small>{formatSheetDate(next)}</small>
                  </button>
                );
              })}
            </div>
            <label>New auction date
              <input type="date" value={date} min={addDays(alaskaToday(), 1)} onChange={(event) => { setDate(event.target.value); setError(""); }} required />
            </label>
            <label>Note <small>optional</small>
              <input value={note} maxLength={500} placeholder="Trustee confirmation or reason" onChange={(event) => setNote(event.target.value)} />
            </label>
            {error ? <p className="save-note">{error}</p> : null}
            <p className="card-meta">This writes the new date to Property Library and Upcoming auctions. If the sheet write fails, the listing stays on its current date.</p>
            <div className="recorder-actions">
              <button type="submit" className="primary" disabled={saving}>{saving ? "Writing to the sheet…" : "Save postponement"}</button>
              <button type="button" onClick={() => setOpen(false)}>Cancel</button>
            </div>
          </form>
        </div>
      ) : null}
    </>
  );
}
