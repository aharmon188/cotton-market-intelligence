import { useState } from "react";
import { FileText, Printer, X } from "lucide-react";
import { config } from "../config";
import { buildMarketReport } from "../data/marketReport";
import { errorMessage } from "../data/services";
import type { Filters, Observation, Quote, Report } from "../data/types";
import { fmt, prettyDate, signed } from "./Analytics";

type ReportData = ReturnType<typeof buildMarketReport>;

export function ReportDocument({ data, filters, generatedAt, excludedQuotes }: { data: ReportData; filters: Filters; generatedAt: string; excludedQuotes: number }) {
  const missingPrices = data.rows.filter((row) => row.price === null).map((row) => row.market);
  const missingChanges = data.rows.filter((row) => !row.change).map((row) => row.market);
  return <article className="market-report">
    <header className="report-heading"><span>USDA AMS · Prototype demonstration</span><h1>Cotton Market Intelligence</h1><h2>Market intelligence report</h2><p>Generated {generatedAt}</p></header>
    <dl className="report-filters"><div><dt>Report date</dt><dd>{prettyDate(filters.date)}</dd></div><div><dt>Price-history range</dt><dd>{prettyDate(filters.start)} – {prettyDate(filters.end)}</dd></div><div><dt>Quotation</dt><dd>Upland · {filters.kind === "upland_base" ? "Base quality" : "Second quality"} · cents per pound</dd></div><div><dt>Markets</dt><dd>{data.rows.map((row) => row.market).join(", ")}</dd></div></dl>
    <section><h2>Reported prices and period changes</h2><p>US average on {prettyDate(filters.date)}: <strong>{fmt(data.usAverage)}{data.usAverage !== null && " ¢/lb"}</strong></p>
      <table><thead><tr><th>Market</th><th>Price (¢/lb)</th><th>Change (¢/lb)</th><th>Actual change dates</th></tr></thead><tbody>{data.rows.map((row) => <tr key={row.market}><th scope="row">{row.market}</th><td>{fmt(row.price)}</td><td>{row.change ? signed(row.change.value) : "Insufficient data"}</td><td>{row.change ? `${prettyDate(row.change.first.date)} – ${prettyDate(row.change.last.date)}` : "—"}</td></tr>)}</tbody></table>
      <p>Prices are calculated daily arithmetic means of valid reported quotations for one quality. Changes use the first and last available daily means within the range; endpoints may differ between markets and are not common-date rankings.</p>
    </section>
    <section><h2>Price history</h2>{data.rows.map((row) => <div className="report-history" key={row.market}><h3>{row.market}</h3>{row.series.length ? <table><thead><tr><th>Report date</th><th>Price (¢/lb)</th></tr></thead><tbody>{row.series.map((point) => <tr key={point.date}><td>{prettyDate(point.date)}</td><td>{fmt(point.value)}</td></tr>)}</tbody></table> : <p>No valid prices in the selected range.</p>}</div>)}</section>
    <section><h2>Field observations</h2><p>{filters.metric === "price" ? `Matched to the ${prettyDate(filters.date)} report.` : `Matched to reports between ${prettyDate(filters.start)} and ${prettyDate(filters.end)}.`} {data.fieldEvidence.length} observation(s). Individual observations are not representative statistics.</p>
      {data.fieldEvidence.length ? data.fieldEvidence.map(({ observation, reportDate }) => <div className="report-observation" key={observation.objectid}><h3>Observation #{observation.objectid} · {observation.market || "Unknown market"}</h3><p>Report: {prettyDate(reportDate)} (matched by {observation.report_id ? "ID" : "submitted report day"}).</p><p className="report-narrative">{observation.market_observations || "No original narrative provided."}</p></div>) : <p>No matched observations for the selected filters. This does not establish that there was no market activity.</p>}
    </section>
    <section className="report-limitations"><h2>Coverage and limitations</h2><ul>
      <li>Available report dates: {data.availableDates.map(prettyDate).join("; ") || "None"}. Missing dates and prices are not interpolated or treated as zero.</li>
      {missingPrices.length > 0 && <li>No selected-date price: {missingPrices.join(", ")}.</li>}
      {missingChanges.length > 0 && <li>Insufficient dates for change: {missingChanges.join(", ")}.</li>}
      {data.usAverage === null && <li>No US-average quotation for the selected date and quality.</li>}
      <li>{data.unlinkedCount} observation(s) in the selected markets have unverified report links and are excluded from dated results.</li>
      <li>{excludedQuotes} quotation record(s) could not be uniquely matched to a report and were excluded before analysis.</li>
      <li>Observation locations and intended local reporting dates are not independently validated. Narratives are reproduced as submitted, not AI-generated summaries.</li>
      <li>This report summarizes available quotations and observations, not the full USDA narrative report. It provides no forecasts.</li>
    </ul></section>
    <section className="report-sources"><h2>Source services</h2><ul><li><a href={config.reports}>USDA cotton reports</a></li><li><a href={config.quotes}>Cotton quotations</a></li><li><a href={config.survey}>Field observations</a></li></ul></section>
  </article>;
}

export default function MarketReport({ filters, quotes, reports, observations, loading, errors, excludedQuotes, onClose }: { filters: Filters; quotes: Quote[]; reports: Report[]; observations: Observation[]; loading: boolean; errors: string[]; excludedQuotes: number; onClose: () => void }) {
  const [error, setError] = useState("");
  const [document, setDocument] = useState<{ data: ReportData; generatedAt: string } | null>(null);
  const generate = () => {
    setError("");
    try { setDocument({ data: buildMarketReport(quotes, reports, observations, filters), generatedAt: new Date().toLocaleString() }); }
    catch (reason) { setError(errorMessage(reason)); }
  };
  return <div className="report-backdrop"><section className="report-dialog" role="dialog" aria-modal="true" aria-labelledby="report-title">
    <div className="report-toolbar"><h2 id="report-title"><FileText size={20} /> Generate report</h2><button onClick={onClose} aria-label="Close report"><X size={20} /></button></div>
      <div className="report-actions"><p>Selected markets, {prettyDate(filters.date)} · {filters.kind === "upland_base" ? "Base quality" : "Second quality"}</p><button className="report-primary" onClick={generate} disabled={loading || errors.length > 0}>{document ? "Regenerate report" : "Generate preview"}</button>{document && <button className="report-primary" onClick={() => window.print()}><Printer size={16} /> Print / Save as PDF</button>}</div>
      {loading && <p className="assistant-status" role="status">Waiting for live market data…</p>}
      {errors.length > 0 && <div className="assistant-error" role="alert">Report generation is unavailable until the live data loads successfully.{errors.map((message) => <p key={message}>{message}</p>)}</div>}
      {document && <ReportDocument data={document.data} filters={filters} generatedAt={document.generatedAt} excludedQuotes={excludedQuotes} />}
    {error && <p className="assistant-error" role="alert">{error}</p>}
  </section></div>;
}
