import { useEffect, useState } from "react";
import { marketFor } from "../data/markets";
import { matchedReport } from "../data/calculations";
import { errorMessage, observationCoverage } from "../data/services";
import type { Observation, Report } from "../data/types";
import { prettyDate } from "./Analytics";

function ObservationButton({ observation: o, onChoose, unlinked }: { observation: Observation; onChoose: (o: Observation) => void; unlinked?: boolean }) {
  return <button className="observation" onClick={() => onChoose(o)}>
    <span className="observation-top"><strong>{marketFor(o.market)?.name ?? o.market ?? "Unknown market"}</strong><span>#{o.objectid} · View details →</span></span>
    {unlinked && <span className="observation-meta">Shown regardless of selected date</span>}
    <span>{o.market_observations || "No original narrative provided."}</span>
    <span className="observation-meta">Demand: {o.market_demand || "Not reported"} · Trading: {o.trading_activity || "Not reported"}</span>
  </button>;
}

export default function Observations({ observations, onChoose, compact = false, unlinkedIds }: { observations: Observation[]; onChoose: (o: Observation) => void; compact?: boolean; unlinkedIds?: ReadonlySet<number> }) {
  if (!observations.length) return <div className="empty">No observations for these filters.</div>;
  return <div className="observation-list">{(compact ? observations.slice(0, 3) : observations).map((o) => <ObservationButton key={o.objectid} observation={o} onChoose={onChoose} unlinked={unlinkedIds?.has(o.objectid)} />)}
  {compact && observations.length > 3 && <span className="muted small">Showing 3 of {observations.length} observations. Open the dashboard to see all.</span>}
  </div>;
}

export function ObservationCarousel({ observations, onChoose, unlinkedIds }: { observations: Observation[]; onChoose: (o: Observation) => void; unlinkedIds?: ReadonlySet<number> }) {
  const [index, setIndex] = useState(0);
  useEffect(() => { setIndex(0); }, [observations]);
  const currentIndex = Math.min(index, observations.length - 1);
  const observation = observations[currentIndex];
  if (!observation) return <div className="empty">No observations for these filters.</div>;
  return <div className="observation-carousel" aria-label="Field observations">
    <ObservationButton observation={observation} onChoose={onChoose} unlinked={unlinkedIds?.has(observation.objectid)} />
    <div className="carousel-navigation">
      <button onClick={() => setIndex(currentIndex - 1)} disabled={currentIndex === 0} aria-label="Previous observation">‹</button>
      <span aria-live="polite">{currentIndex + 1} of {observations.length}</span>
      <button onClick={() => setIndex(currentIndex + 1)} disabled={currentIndex === observations.length - 1} aria-label="Next observation">›</button>
    </div>
  </div>;
}
export function ObservationDetail({ observation, reports, onClose }: { observation: Observation; reports: Report[]; onClose: () => void }) {
  const [coverage, setCoverage] = useState("Checking location against mapped counties…");
  useEffect(() => {
    let active = true;
    observationCoverage(observation).then((value) => { if (active) setCoverage(value); }, (error: unknown) => { if (active) setCoverage(`Location check unavailable. ${errorMessage(error)}`); });
    return () => { active = false; };
  }, [observation]);
  const report = matchedReport(observation, reports);
  const rows = [["Trading activity", observation.trading_activity], ["Producer offerings", observation.producer_offerings], ["Market demand", observation.market_demand], ["Price sentiment", observation.producer_price_sentiment], ["Emerging concern", observation.emerging_market_concern]];
  return <div className="detail-backdrop" onClick={onClose}><section className="detail-dialog" role="dialog" aria-modal="true" aria-labelledby="detail-title" onClick={(e) => e.stopPropagation()}>
    <button className="close" onClick={onClose} aria-label="Close observation details">×</button><span className="eyebrow">FIELD OBSERVATION #{observation.objectid}</span><h2 id="detail-title">{observation.market || "Unknown market"}</h2>
    <p className="muted">{report ? `Linked report: ${prettyDate(new Date(report.report_date).toISOString().slice(0, 10))} (matched by ID). The survey's intended local day is not independently verified.` : "Survey submission · shown regardless of the selected date."}</p>
    <p className="muted">{coverage}</p>
    <h3>Original narrative</h3><p>{observation.market_observations || "No narrative provided."}</p>
    <h3>Extracted fields</h3><p className="muted small">AI-derived classifications may be incorrect; review the original narrative.</p>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value || "Not reported"}</dd></div>)}</dl>
  </section></div>;
}
