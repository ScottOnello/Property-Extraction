"use client";

import { useState } from "react";

export function NoticePanel({ text }: { text: string }) {
  const [note, setNote] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setNote("Notice copied.");
    } catch {
      setNote("Copy was blocked by the browser.");
    }
  }
  return (
    <details className="notice">
      <summary>Full original notice text</summary>
      {text ? (
        <>
          <button type="button" onClick={copy}>Copy notice</button>
          {note ? <p className="save-note">{note}</p> : null}
          <pre>{text}</pre>
        </>
      ) : <p>No notice text is stored on this row.</p>}
    </details>
  );
}
