"use client";

import { useMemo, useState } from "react";
import { analyzeDeal, parseLooseNumber } from "@/lib/deal";
import { formatMoney, formatPercent, inputAmount } from "@/lib/format";

export function DealCalculator({ priceOwed, estResale }: { priceOwed: number | null; estResale: number | null }) {
  const [bid, setBid] = useState(inputAmount(priceOwed));
  const [rehab, setRehab] = useState("");
  const [costs, setCosts] = useState("");
  const [arv, setArv] = useState(inputAmount(estResale));
  const [rent, setRent] = useState("");
  const result = useMemo(() => analyzeDeal({
    maxBid: parseLooseNumber(bid),
    rehab: parseLooseNumber(rehab),
    closingHolding: parseLooseNumber(costs),
    arv: parseLooseNumber(arv),
    monthlyRent: parseLooseNumber(rent),
  }), [arv, bid, costs, rehab, rent]);

  return (
    <section className="calc" aria-labelledby="calc-title">
      <div className="section-head">
        <h2 id="calc-title">Flip vs. hold</h2>
        <p>Blank cost fields count as $0. Profit is the est. resale value minus the opening bid, rehab, and closing or holding costs.</p>
      </div>
      <div className="calc-grid">
        <label>Max / opening bid{priceOwed != null ? <small>Prefilled from Price / Owed</small> : null}
          <input inputMode="decimal" value={bid} onChange={(event) => setBid(event.target.value)} />
        </label>
        <label>Rehab estimate
          <input inputMode="decimal" value={rehab} onChange={(event) => setRehab(event.target.value)} />
        </label>
        <label>Closing / holding costs
          <input inputMode="decimal" value={costs} onChange={(event) => setCosts(event.target.value)} />
        </label>
        <label>Est. ARV{estResale != null ? <small>Prefilled from Est Resale value</small> : null}
          <input inputMode="decimal" value={arv} onChange={(event) => setArv(event.target.value)} />
        </label>
        <label>Est. monthly rent
          <input inputMode="decimal" value={rent} onChange={(event) => setRent(event.target.value)} />
        </label>
      </div>
      {result.considerHold ? (
        <p className="hold-flag" role="status">Consider a hold. Estimated flip profit is under $100,000.</p>
      ) : null}
      {result.clearsFlipBar ? (
        <p className="flip-flag" role="status">Flip profit clears Scott&apos;s $100,000 bar.</p>
      ) : null}
      {!result.hasArv ? <p className="rule-note">Enter an est. resale value to test the $100,000 flip rule.</p> : null}
      <dl className="result-grid">
        <div><dt>Total basis</dt><dd>{formatMoney(result.basis)}</dd></div>
        <div><dt>Est. flip profit</dt><dd>{formatMoney(result.flipProfit)}</dd></div>
        <div><dt>Flip ROI</dt><dd>{formatPercent(result.roi)}</dd></div>
        <div><dt>Gross annual rent</dt><dd>{formatMoney(result.annualRent)}</dd></div>
        <div><dt>Gross yield on basis</dt><dd>{formatPercent(result.grossYield)}</dd></div>
      </dl>
    </section>
  );
}
