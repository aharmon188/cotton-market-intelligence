import { useCallback, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, FileText, Filter, RotateCcw, Sparkles, X } from "lucide-react";
import { map16 } from "@esri/calcite-ui-icons/js/map16.js";
import { dashboardGraph16 } from "@esri/calcite-ui-icons/js/dashboardGraph16.js";
import MarketMap from "./components/MarketMap";
import { colorFor } from "./data/colors";
import { ComparisonChart, fmt, prettyDate, signed, TrendChart } from "./components/Analytics";
import Observations, { ObservationCarousel, ObservationDetail } from "./components/Observations";
import MarketAssistant from "./components/MarketAssistant";
import MarketReport from "./components/MarketReport";
import { dateKey, dailyMeans, matchedReport, periodChange } from "./data/calculations";
import { markets, marketFor, type MarketKey } from "./data/markets";
import { errorMessage, loadObservations, loadQuotes, loadReports } from "./data/services";
import type { Filters, Observation, Quote, Report } from "./data/types";

const initial: Filters = { markets: [], date: "", start: "", end: "", kind: "upland_base", metric: "price", showObservations: true };
const normalizedGuid = (s: string) => s.replace(/[{}]/g, "").toLowerCase();

export default function App() {
  const [reportOpen, setReportOpen] = useState(false);
  const [view, setView] = useState<"map" | "dashboard">("map");
  const [filters, setFilters] = useState(initial);
  const [reports, setReports] = useState<Report[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [observations, setObservations] = useState<Observation[]>([]);
  const [loading, setLoading] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [reload, setReload] = useState(0);
  const [chatOpen, setChatOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [conditionsOpen, setConditionsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [detail, setDetail] = useState<Observation | null>(null);

  const reportError = useCallback((key: string, message: string) => setErrors((previous) => ({ ...previous, [key]: message })), []);
  useEffect(() => {
    let active = true;
    setLoading(true); setErrors({});
    Promise.allSettled([loadReports(), loadQuotes(), loadObservations()]).then((results) => {
      if (!active) return;
      const [r, q, o] = results;
      if (r.status === "fulfilled") {
        setReports(r.value);
        const dates = [...new Set(r.value.filter((x) => Number.isFinite(x.report_date)).map((x) => dateKey(x.report_date)))].sort();
        setFilters((f) => ({ ...f, date: dates.includes(f.date) ? f.date : dates.at(-1) ?? "", start: dates.includes(f.start) ? f.start : dates[0] ?? "", end: dates.includes(f.end) ? f.end : dates.at(-1) ?? "" }));
      } else { setReports([]); reportError("reports", `Reports: ${errorMessage(r.reason)}`); }
      if (q.status === "fulfilled") setQuotes(q.value); else { setQuotes([]); reportError("quotes", `Quotations: ${errorMessage(q.reason)}`); }
      if (o.status === "fulfilled") setObservations(o.value); else { setObservations([]); reportError("survey", `Observations: ${errorMessage(o.reason)}`); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [reload, reportError]);
  const dates = useMemo(() => [...new Set(reports.filter((r) => Number.isFinite(r.report_date)).map((r) => dateKey(r.report_date)))].sort(), [reports]);
  const validQuotes = useMemo(() => quotes.filter((q) => {
    if (!q.report_id || !Number.isFinite(q.report_date)) return false;
    const parents = reports.filter((r) => r.globalid && normalizedGuid(r.globalid) === normalizedGuid(q.report_id));
    return parents.length === 1 && Number.isFinite(parents[0].report_date) && dateKey(parents[0].report_date) === dateKey(q.report_date) && reports.filter((r) => Number.isFinite(r.report_date) && dateKey(r.report_date) === dateKey(q.report_date)).length === 1;
  }), [quotes, reports]);
  const invalidRange = Boolean(filters.start && filters.end && filters.start > filters.end);
  const values = useMemo(() => Object.fromEntries(markets.map((m) => {
    const series = dailyMeans(validQuotes, m.key, filters.kind);
    return [m.key, filters.metric === "price" ? series.find((p) => p.date === filters.date)?.value ?? null : invalidRange ? null : periodChange(series, filters.start, filters.end)?.value ?? null];
  })), [validQuotes, filters.kind, filters.metric, filters.date, filters.start, filters.end, invalidRange]);
  const observationGroups = useMemo(() => {
    const matched: Observation[] = [], unassigned: Observation[] = [];
    for (const o of observations) {
      const market = marketFor(o.market);
      if (filters.markets.length && (!market || !filters.markets.includes(market.key))) continue;
      const parent = matchedReport(o, reports);
      if (!parent) { unassigned.push(o); continue; }
      const day = dateKey(parent.report_date);
      const inPeriod = filters.metric === "price" ? day === filters.date : !invalidRange && day >= filters.start && day <= filters.end;
      if (inPeriod) matched.push(o);
    }
    return { matched, unassigned };
  }, [observations, reports, filters.markets, filters.metric, filters.date, filters.start, filters.end, invalidRange]);
  const toggleMarket = (key: MarketKey) => setFilters((f) => ({ ...f, markets: f.markets.includes(key) ? f.markets.filter((m) => m !== key) : [...f.markets, key] }));
  const reset = () => setFilters({ ...initial, date: dates.at(-1) ?? "", start: dates[0] ?? "", end: dates.at(-1) ?? "" });
  const selectedNames = filters.markets.length ? markets.filter((m) => filters.markets.includes(m.key)).map((m) => m.name).join(", ") : "All seven markets";
  const priceValues = Object.values(values).filter((v): v is number => v !== null && Number.isFinite(v));
  const kindLabel = filters.kind === "upland_base" ? "Base quality" : "Second quality";
  const mapError = useCallback((message: string) => reportError("map", message), [reportError]);
  const usAverage = dailyMeans(validQuotes, "US Average", filters.kind).find((p) => p.date === filters.date)?.value;

  return <div className="app">
    <header className="topbar">
      <div className="brand"><a className="brand-mark" href="https://www.usda.gov/" aria-label="U.S. Department of Agriculture"><img src="https://www.ams.usda.gov/themes/custom/usda_ams_theme/assets/img/usda-symbol.svg" alt="USDA" /></a><strong>Cotton Market Intelligence</strong></div>
      <nav aria-label="Primary navigation" className="main-nav"><button className={view === "map" ? "active" : ""} aria-current={view === "map" ? "page" : undefined} onClick={() => setView("map")}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={map16} /></svg> Map</button><button className={view === "dashboard" ? "active" : ""} aria-current={view === "dashboard" ? "page" : undefined} onClick={() => { setView("dashboard"); setChatOpen(false); }}><svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path fill="currentColor" d={dashboardGraph16} /></svg> Dashboard</button></nav>
      <button className="header-report" onClick={() => setReportOpen(true)}><FileText size={16} /> Generate report</button>
    </header>
    <div className="workspace map-workspace">
      <aside className={`filters ${filtersOpen ? "mobile-open" : ""}`}>
        <div className="sidebar-title"><h2>Filters</h2><button className="text-button" onClick={reset}><RotateCcw size={14} /> Reset</button><button className="mobile-close" onClick={() => setFiltersOpen(false)} aria-label="Close filters"><X size={20} /></button></div>
        <div className="sidebar-scroll">
          <div className="filter-group"><div className="group-heading"><span>MAP DISPLAY</span></div><label className="field-label" htmlFor="metric">Visualize by</label><select id="metric" value={filters.metric} onChange={(e) => setFilters({ ...filters, metric: e.target.value as Filters["metric"] })}><option value="price">Reported price</option><option value="change">Price change over range</option></select><label className="switch-row"><input type="checkbox" checked={filters.showObservations} onChange={(e) => setFilters({ ...filters, showObservations: e.target.checked })} /><span>Show field observations</span></label></div>
          <div className="filter-group"><div className="group-heading"><span>MARKETS</span><span className="count-badge">{filters.markets.length || "All"}</span></div><p className="filter-help">Select one or more regions to compare.</p><div className="market-list">{markets.map((m) => <label key={m.key} className="check-row"><input type="checkbox" checked={filters.markets.includes(m.key)} onChange={() => toggleMarket(m.key)} /><span className="market-dot" style={{ background: m.color }} /><span>{m.name}</span></label>)}</div></div>
          <div className="filter-group"><div className="group-heading"><span>REPORTING PERIOD</span></div>
            <label className="field-label" htmlFor="report-date">Report date</label><select id="report-date" value={filters.date} onChange={(e) => setFilters({ ...filters, date: e.target.value })} disabled={!dates.length}>{!dates.length && <option value="">No dates available</option>}{dates.map((d) => <option value={d} key={d}>{prettyDate(d)}</option>)}</select>
            <div className="date-grid"><div><label className="field-label" htmlFor="start-date">Range start</label><select id="start-date" value={filters.start} onChange={(e) => setFilters({ ...filters, start: e.target.value })} disabled={!dates.length}>{!dates.length && <option value="">No dates</option>}{dates.map((d) => <option key={d} value={d}>{prettyDate(d)}</option>)}</select></div><div><label className="field-label" htmlFor="end-date">Range end</label><select id="end-date" value={filters.end} onChange={(e) => setFilters({ ...filters, end: e.target.value })} disabled={!dates.length}>{!dates.length && <option value="">No dates</option>}{dates.map((d) => <option key={d} value={d}>{prettyDate(d)}</option>)}</select></div></div>
            {invalidRange && <p className="field-error" role="alert">Start date must be on or before end date.</p>}
          </div>
          <div className="filter-group"><div className="group-heading"><span>QUOTATION</span></div><label className="field-label" htmlFor="quality">Quotation type</label><select id="quality" value={filters.kind} onChange={(e) => setFilters({ ...filters, kind: e.target.value as Filters["kind"] })}><option value="upland_base">Base quality</option><option value="upland_second">Second quality</option></select></div>
        </div>
      </aside>
      <main className={`main-content map-content ${view === "dashboard" ? "dashboard-content" : ""}`} id="top">
        <div className="page-heading"><div><h1>{view === "map" ? "Explore cotton markets" : "Market overview"}</h1></div><button className="mobile-filter-button" onClick={() => setFiltersOpen(true)}><Filter size={16} /> Filters</button><div className="heading-date"><span>REPORT DATE</span><strong>{prettyDate(filters.date)}</strong></div></div>
        {Object.keys(errors).length > 0 && <div className="error-banner" role="alert"><div><strong>Some live data is unavailable.</strong>{Object.values(errors).map((e) => <div key={e}>{e}</div>)}</div><button onClick={() => setReload((n) => n + 1)}>Retry</button></div>}
        {loading && <div className="status-banner" role="status">Connecting to live ArcGIS services…</div>}
        {quotes.length > validQuotes.length && reports.length > 0 && <div className="status-banner">{quotes.length - validQuotes.length} quotation records could not be uniquely matched to a report and were excluded.</div>}
        {view === "map" ? <>
          <div className="map-stage">
          <section className="map-card">
            <MarketMap key={reload} values={values} selected={filters.markets} onSelect={toggleMarket} observations={observationGroups.matched} showObservations={filters.showObservations} onObservation={setDetail} metric={filters.metric} onError={mapError}>
              <div className="legend-heading">{filters.metric === "price" ? "Calculated avg. price" : "Change over period"} <span>¢ / lb</span></div>
              <div className="legend-steps">{(filters.metric === "price" ? [0, 1, 2, 3, 4] : [-1, -0.5, 0, 0.5, 1]).map((v, i) => <span key={i} style={{ background: colorFor(v, filters.metric === "price" ? [0, 4] : [-1, 1], filters.metric) }} />)}</div>
              <div className="legend-range">{filters.metric === "price" ? priceValues.length ? `${fmt(Math.min(...priceValues))} — ${fmt(Math.max(...priceValues))}` : "No available values" : "Decrease · No change · Increase"}</div>
              <div className="legend-key"><span className="no-data-key" /> No data</div>
              {filters.showObservations && <div className="legend-key"><span className="point-key" /> Field observation</div>}
            </MarketMap>
          </section>
          <div className={`insights-drawer ${insightsOpen ? "is-open" : ""}`}>
          <button className="insights-handle" onClick={() => setInsightsOpen((open) => !open)} aria-expanded={insightsOpen} aria-controls="map-insights">Market insights <ChevronDown size={16} className={insightsOpen ? "" : "point-up"} aria-hidden="true" /></button>
          <div id="map-insights" className="insights-content" hidden={!insightsOpen}>{insightsOpen && <>
          <div className="insights-context"><div><span className="eyebrow">MARKET CONTEXT</span><strong>{filters.markets.length > 1 ? `${filters.markets.length} markets selected` : filters.markets.length ? selectedNames : "All seven markets"}</strong></div>{filters.markets.length > 0 && <button className="text-button" onClick={() => setFilters({ ...filters, markets: [] })}>Clear selection <X size={14} /></button>}</div>
          {filters.markets.length > 0 && <div className="selected-prices" role="region" aria-label="Selected market prices" tabIndex={0}>{markets.filter((m) => filters.markets.includes(m.key)).map((m) => {
            const series = dailyMeans(validQuotes, m.key, filters.kind);
            const change = invalidRange ? null : periodChange(series, filters.start, filters.end);
            return <div key={m.key} className="selected-price"><span className="market-dot" style={{ background: m.color }} /><div><strong>{m.name}</strong><span>Calculated average · {kindLabel} · {prettyDate(filters.date)}</span></div><b>{fmt(series.find((p) => p.date === filters.date)?.value)} <small>¢/lb</small></b><span className="selected-change">{change ? `${signed(change.value)} ¢/lb · ${prettyDate(change.first.date)} – ${prettyDate(change.last.date)}` : "Change: insufficient data"}</span></div>;
          })}</div>}
          <div className="content-grid"><section className="panel trend-panel"><div className="panel-heading"><div><h3>Price over time</h3></div><span className="unit-pill">¢ / lb</span></div><p className="panel-description">Calculated daily average · Upland {kindLabel.toLowerCase()}</p><TrendChart quotes={validQuotes} filters={filters} /></section>
            <section className="panel"><div className="panel-heading"><div><h3>Recent observations</h3></div></div><p className="panel-description">Individual submissions, matched to a report by ID.</p><ObservationCarousel observations={observationGroups.matched} onChoose={setDetail} />{observationGroups.unassigned.length > 0 && <details className="unmatched"><summary>{observationGroups.unassigned.length} observation(s) have an unverified report day</summary><p>These are not included in the selected-period results.</p><Observations observations={observationGroups.unassigned} onChoose={setDetail} /></details>}</section></div>
          </>}</div>
          </div>
          </div>
        </> : <>
          <div className="dashboard-summary"><div className="summary-card"><span>SELECTED MARKETS</span><strong>{filters.markets.length || "All 7"}</strong></div><div className="summary-card"><span>REPORT DATE</span><strong>{prettyDate(filters.date)}</strong></div><div className="summary-card"><span>QUOTATION</span><strong>{kindLabel}</strong></div><div className="summary-card"><span>US AVERAGE</span><strong>{fmt(usAverage)} <small>¢/lb</small></strong></div></div>
          <div className="dashboard-stage">
          <div className="dashboard-grid"><section className="panel wide"><div className="panel-heading"><div><h3>Price trends</h3></div><span className="unit-pill">¢ / lb</span></div><p className="panel-description">Daily calculated averages for the selected range.</p><TrendChart quotes={validQuotes} filters={filters} /></section><section className="panel"><div className="panel-heading"><div><h3>Prices by market</h3></div></div><p className="panel-description">{prettyDate(filters.date)} · {kindLabel}</p><ComparisonChart quotes={validQuotes} filters={filters} /></section><section className="panel"><div className="panel-heading"><div><h3>Price change</h3></div></div><p className="panel-description">Last valid daily average minus first; dates may vary by market.</p><ComparisonChart quotes={validQuotes} filters={filters} change /></section></div>
          <div className={`insights-drawer conditions-drawer ${conditionsOpen ? "is-open" : ""}`}>
            <button className="insights-handle" onClick={() => setConditionsOpen((open) => !open)} aria-expanded={conditionsOpen} aria-controls="dashboard-conditions">Market conditions <ChevronDown size={16} className={conditionsOpen ? "" : "point-up"} aria-hidden="true" /></button>
            <div id="dashboard-conditions" className="insights-content" hidden={!conditionsOpen}>{conditionsOpen && <>
              <div className="panel-heading"><h3>Market conditions</h3></div><p className="panel-description">Individual observations are not representative statistics.</p>
              <Observations observations={observationGroups.matched} onChoose={setDetail} />{observationGroups.unassigned.length > 0 && <details className="unmatched"><summary>{observationGroups.unassigned.length} observation(s) have an unverified report day</summary><p>These are not included in the selected-period results.</p><Observations observations={observationGroups.unassigned} onChoose={setDetail} /></details>}
            </>}</div>
          </div>
          </div>
        </>}
        <footer>USDA AMS Cotton Market Intelligence <span>·</span> Prototype demonstration <span>·</span> Prices in cents per pound</footer>
      </main>
      {view === "map" && <aside id="assistant-panel" className={`chat-panel ${chatOpen ? "is-open" : ""}`} aria-hidden={!chatOpen} inert={!chatOpen}><div className="chat-panel-content"><div className="chat-head"><h2>Market assistant</h2><button onClick={() => setChatOpen(false)} aria-label="Close assistant"><X size={18} /></button></div><MarketAssistant context={{ filters, dates, quotes: validQuotes, reports, observations, reportsReady: !loading && !errors.reports, priceReady: !loading && !errors.quotes, observationsReady: !loading && !errors.survey, updateFilters: setFilters, showDashboard: () => { setView("dashboard"); setChatOpen(false); } }} /></div></aside>}
    </div>
    {view === "map" && <button className={`assistant-handle ${chatOpen ? "is-open" : ""}`} onClick={() => setChatOpen((open) => !open)} aria-expanded={chatOpen} aria-controls="assistant-panel" aria-label={chatOpen ? "Collapse market assistant" : "Open market assistant"} title={chatOpen ? "Collapse market assistant" : "Open market assistant"}><Sparkles size={18} aria-hidden="true" />{chatOpen ? <ChevronRight size={14} aria-hidden="true" /> : <ChevronLeft size={14} aria-hidden="true" />}</button>}
    {detail && <ObservationDetail observation={detail} reports={reports} onClose={() => setDetail(null)} />}
    {reportOpen && <MarketReport filters={filters} quotes={validQuotes} reports={reports} observations={observations} loading={loading} errors={[errors.reports, errors.quotes, errors.survey].filter((message): message is string => Boolean(message))} excludedQuotes={quotes.length - validQuotes.length} onClose={() => setReportOpen(false)} />}
  </div>;
}
