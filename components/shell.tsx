import Link from "next/link";
import { OutcomeProvider } from "./outcome-context";
import { PostponeProvider, PostponeToast } from "./postpone-context";
import { RefreshButton } from "./refresh-button";

const LINKS = [
  { href: "/", id: "desk", label: "Desk" },
  { href: "/calendar", id: "calendar", label: "Calendar" },
  { href: "/properties", id: "properties", label: "Properties" },
] as const;

export function Shell({
  active,
  query,
  fetchedAt,
  warning,
  children,
}: {
  active: "desk" | "calendar" | "properties";
  query?: string;
  fetchedAt: string | null;
  warning: string | null;
  children: React.ReactNode;
}) {
  return (
    <div className="desk">
      <a className="skip" href="#content">Skip to content</a>
      <header className="topbar">
        <Link href="/" className="brand">
          <span className="brand-mark" aria-hidden="true">A</span>
          <span className="brand-name"><strong>Anchor</strong><small>Field Desk</small></span>
        </Link>
        <nav className="nav-links" aria-label="Primary">
          {LINKS.map((link) => (
            <Link key={link.id} href={link.href} aria-current={active === link.id ? "page" : undefined}>{link.label}</Link>
          ))}
        </nav>
        <form className="global-search" action={active === "desk" ? "/" : "/properties"} method="get" role="search">
          <label className="sr-only" htmlFor="global-q">Search address, owner, trustee, file number, or notes</label>
          <input id="global-q" name="q" type="search" placeholder="Search address or file #" defaultValue={query ?? ""} enterKeyHint="search" />
          <button type="submit">Search</button>
        </form>
        <RefreshButton fetchedAt={fetchedAt} />
      </header>
      {warning ? <p className="warning-banner" role="status">{warning}</p> : null}
      <OutcomeProvider>
        <PostponeProvider>
          <PostponeToast />
          <main id="content" className="desk-main">{children}</main>
        </PostponeProvider>
      </OutcomeProvider>
      <footer className="desk-foot">
        <p>Live rows from Upcoming, Library, Past/Watch, Sold, Strong deals, and Holdings. Sheet figures are not appraisals.</p>
        <form action="/api/logout" method="post"><button className="text-btn" type="submit">Sign out</button></form>
      </footer>
      <nav className="tabbar" aria-label="Sections">
        {LINKS.map((link) => (
          <Link key={link.id} href={link.href} aria-current={active === link.id ? "page" : undefined}>{link.label}</Link>
        ))}
      </nav>
    </div>
  );
}
