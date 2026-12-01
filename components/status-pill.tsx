import { statusLabel, type AuctionRecord } from "@/lib/auction-model";

export function StatusPill({ record }: { record: Pick<AuctionRecord, "status" | "statusKind"> }) {
  return <span className={`pill kind-${record.statusKind}`}>{statusLabel(record)}</span>;
}
