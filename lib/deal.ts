export const HOLD_RULE_PROFIT = 100_000;

export type DealInput = {
  maxBid: number | null;
  rehab: number | null;
  closingHolding: number | null;
  arv: number | null;
  monthlyRent: number | null;
};

export type DealResult = {
  basis: number;
  flipProfit: number | null;
  roi: number | null;
  considerHold: boolean;
  clearsFlipBar: boolean;
  annualRent: number | null;
  grossYield: number | null;
  hasArv: boolean;
};

/**
 * Flip profit = Est ARV − opening bid − rehab − closing/holding.
 * Blank cost fields count as zero. A missing ARV does not invent a profit.
 * Scott's rule: consider a hold when estimated flip profit is under $100,000.
 */
export function analyzeDeal(input: DealInput): DealResult {
  const basis = (input.maxBid ?? 0) + (input.rehab ?? 0) + (input.closingHolding ?? 0);
  const hasArv = input.arv != null && Number.isFinite(input.arv);
  const flipProfit = hasArv ? (input.arv as number) - basis : null;
  const roi = flipProfit != null && basis > 0 ? flipProfit / basis : null;
  const annualRent = input.monthlyRent != null && Number.isFinite(input.monthlyRent) ? input.monthlyRent * 12 : null;
  const grossYield = annualRent != null && basis > 0 ? annualRent / basis : null;
  return {
    basis,
    flipProfit,
    roi,
    considerHold: flipProfit != null && flipProfit < HOLD_RULE_PROFIT,
    clearsFlipBar: flipProfit != null && flipProfit >= HOLD_RULE_PROFIT,
    annualRent,
    grossYield,
    hasArv,
  };
}

export function parseLooseNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/[$,\s]/g, "");
  if (!cleaned) return null;
  const value = Number(cleaned);
  return Number.isFinite(value) ? value : null;
}
