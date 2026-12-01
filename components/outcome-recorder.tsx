"use client";

import { useContext, useState, type FormEvent } from "react";
import { OUTCOMES, type OutcomeName } from "@/lib/google-sheets";
import { OutcomesContext, readOutcomes, writeOutcomes, type StoredOutcome } from "./outcome-context";

function csvCell(value: string): string {
  if (/[",\n\r]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function OutcomeRecorder({ id, address }: { id: string; address: string }) {
  const stored = useContext(OutcomesContext)[id];
  const [draft, setDraft] = useState<Pick<StoredOutcome, "outcome" | "winningBid" | "postponedTo" | "notes"> | null>(null);
  const outcome = draft?.outcome ?? stored?.outcome ?? "Scheduled";
  const winningBid = draft?.winningBid ?? stored?.winningBid ?? "";
  const postponedTo = draft?.postponedTo ?? stored?.postponedTo ?? "";
  const notes = draft?.notes ?? stored?.notes ?? "";
  const [localNote, setLocalNote] = useState("");
  const [sheetNote, setSheetNote] = useState("");
  const [busy, setBusy] = useState(false);

  function edit(next: Partial<Pick<StoredOutcome, "outcome" | "winningBid" | "postponedTo" | "notes">>) {
    setDraft({ outcome, winningBid, postponedTo, notes, ...next });
  }

  function persist(): StoredOutcome | null {
    if (outcome === "Postponed" && !postponedTo) {
      setLocalNote("Add the new auction date before saving a postponement.");
      return null;
    }
    const stored: StoredOutcome = {
      id,
      address,
      outcome,
      winningBid: winningBid.trim(),
      postponedTo,
      notes: notes.trim(),
      updatedAt: new Date().toISOString(),
    };
    writeOutcomes({ ...readOutcomes(), [id]: stored });
    setDraft(null);
    setLocalNote("Saved on this phone.");
    return stored;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    const stored = persist();
    if (!stored) return;
    setBusy(true);
    setSheetNote("Checking Google Sheets…");
    try {
      const response = await fetch("/api/auctions/outcome", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stored),
      });
      const body = await response.json().catch(() => ({})) as { message?: string; error?: string };
      setSheetNote(body.message || body.error || "The sheet did not confirm the write.");
    } catch {
      setSheetNote("Saved on this phone. The sheet write did not finish.");
    } finally {
      setBusy(false);
    }
  }

  async function copySummary() {
    const text = [
      address,
      `Outcome: ${outcome}`,
      `Winning bid: ${winningBid || "—"}`,
      `Postponed to: ${postponedTo || "—"}`,
      `Notes: ${notes || "—"}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(text);
      setLocalNote("Summary copied.");
    } catch {
      setLocalNote("Copy was blocked by the browser.");
    }
  }

  function downloadCsv() {
    const rows = Object.values(readOutcomes());
    const header = ["Updated", "Address", "Property ID", "Outcome", "Winning bid", "Postponed to", "Field notes"];
    const lines = [header, ...rows.map((row) => [row.updatedAt, row.address, row.id, row.outcome, row.winningBid, row.postponedTo, row.notes])];
    const csv = lines.map((line) => line.map(csvCell).join(",")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "anchor-field-outcomes.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  }

  function clearLocal() {
    const all = { ...readOutcomes() };
    delete all[id];
    writeOutcomes(all);
    setDraft(null);
    setLocalNote("Removed from this phone. The sheet was not changed.");
    setSheetNote("");
  }

  return (
    <section className="recorder" aria-labelledby="recorder-title">
      <div className="section-head">
        <h2 id="recorder-title">Auction outcome</h2>
        <p>Record the result at the steps. It stays in this browser even if the sheet write is not configured.</p>
      </div>
      {stored ? <p className="pill pill-local">On this phone · {stored.outcome}</p> : null}
      <form onSubmit={save}>
        <fieldset>
          <legend>Outcome</legend>
          <div className="outcome-choices">
            {OUTCOMES.map((choice) => (
              <label key={choice} className={outcome === choice ? "choice on" : "choice"}>
                <input type="radio" name="outcome" value={choice} checked={outcome === choice} onChange={() => edit({ outcome: choice })} />
                {choice}
              </label>
            ))}
          </div>
        </fieldset>
        <div className="calc-grid">
          <label>Winning bid
            <input inputMode="decimal" value={winningBid} onChange={(event) => edit({ winningBid: event.target.value })} />
          </label>
          <label>New date if postponed
            <input type="date" value={postponedTo} onChange={(event) => edit({ postponedTo: event.target.value })} required={outcome === "Postponed"} />
          </label>
        </div>
        <label className="notes-label">Field notes
          <textarea value={notes} onChange={(event) => edit({ notes: event.target.value })} rows={4} maxLength={4000} placeholder="Crowd, opening bid, condition, who took it" />
        </label>
        <div className="recorder-actions">
          <button type="submit" className="primary" disabled={busy}>{busy ? "Saving…" : "Save outcome"}</button>
          <button type="button" onClick={copySummary}>Copy summary</button>
          <button type="button" onClick={downloadCsv}>Download CSV</button>
          {stored ? <button type="button" onClick={clearLocal}>Remove from this phone</button> : null}
        </div>
      </form>
      {localNote ? <p className="save-note">{localNote}</p> : null}
      {sheetNote ? <p className="save-note">{sheetNote}</p> : null}
    </section>
  );
}
