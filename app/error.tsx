"use client";

export default function DeskError({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="desk-main narrow">
      <p className="kicker">Anchor Field Desk</p>
      <h1>This page did not finish loading.</h1>
      <p className="lede">The sheet is still the source of truth. Try the page again, or return to the field summary.</p>
      <button type="button" className="primary" onClick={() => reset()}>Try again</button>
    </main>
  );
}
