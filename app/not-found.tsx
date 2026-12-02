import Link from "next/link";

export default function NotFound() {
  return (
    <main className="desk-main narrow">
      <p className="kicker">Anchor Field Desk</p>
      <h1>That page is not on the desk.</h1>
      <Link className="source-link" href="/">Back to the field summary</Link>
    </main>
  );
}
