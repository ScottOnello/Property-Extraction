import Link from "next/link";

export default function DeskNotFound() {
  return (
    <main className="desk-main narrow">
      <p className="kicker">Missing row</p>
      <h1>That property is not on the current sheet.</h1>
      <p className="lede">The address may have been renamed, or the row was removed since this link was saved.</p>
      <Link className="source-link" href="/properties">Back to properties</Link>
    </main>
  );
}
