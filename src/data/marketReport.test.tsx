import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import MarketReport, { ReportDocument } from "../components/MarketReport";
import { buildMarketReport } from "./marketReport";
import type { Filters, Observation, Quote, Report } from "./types";

vi.mock("./services", () => ({ errorMessage: String }));

const filters: Filters = { markets: ["SOUTHEAST"], date: "2026-12-10", start: "2026-12-01", end: "2026-12-10", kind: "upland_base", metric: "price", showObservations: false };
const reports: Report[] = ["2026-12-01", "2026-12-10"].map((date, index) => ({ globalid: String(index), report_date: Date.parse(`${date}T00:00:00Z`) }));
const quote = (market: string, date: string, value: number, kind = "upland_base"): Quote => ({ market, report_id: "1", report_date: Date.parse(`${date}T00:00:00Z`), commodity: "Upland", kind, reported_price: value });
const quotes = [quote("Southeast", filters.start, 0), quote("Southeast", filters.date, 72), quote("Southeast", filters.date, 100, "upland_second"), quote("North Delta", filters.date, 80), quote("US Average", filters.date, 75)];
const observation = (objectid: number, report_id: string, market = "Southeast"): Observation => ({ objectid, report_id, market, report_date: null, report_calendar_key: null, market_observations: "<script>untrusted narrative</script>", trading_activity: null, producer_offerings: null, market_demand: null, producer_price_sentiment: null, emerging_market_concern: null, geometry: null });

describe("market report", () => {
  it("keeps selected quality and markets, preserves zero prices, and excludes unlinked observations", () => {
    const data = buildMarketReport(quotes, reports, [observation(1, "1"), observation(2, "0"), observation(3, "missing"), observation(4, "1", "North Delta")], filters);
    expect(data.rows).toHaveLength(1);
    expect(data.rows[0].price).toBe(72);
    expect(data.rows[0].change?.value).toBe(72);
    expect(data.rows[0].series[0].value).toBe(0);
    expect(data.usAverage).toBe(75);
    expect(data.fieldEvidence.map(({ observation: o }) => o.objectid)).toEqual([1]);
    expect(data.unlinkedCount).toBe(1);
    const range = buildMarketReport(quotes, reports, [observation(1, "1"), observation(2, "0")], { ...filters, metric: "change" });
    expect(range.fieldEvidence.map(({ observation: o }) => o.objectid)).toEqual([2, 1]);
  });
  it("reports missing prices and insufficient changes without inventing values", () => {
    const data = buildMarketReport(quotes, reports, [], { ...filters, markets: ["SOUTH_DELTA", "NORTH_DELTA"], kind: "upland_second" });
    expect(data.rows.every((row) => row.price === null && row.change === null)).toBe(true);
    expect(data.usAverage).toBeNull();
    expect(() => buildMarketReport(quotes, reports, [], { ...filters, start: "2026-12-11" })).toThrow("Range start");
    expect(() => buildMarketReport(quotes, reports, [], { ...filters, date: "" })).toThrow("Select a report date");
    expect(() => buildMarketReport(quotes, reports, [], { ...filters, date: "2026-12-09" })).toThrow("unavailable");
  });
  it("includes a date-matched submission and identifies the inferred match", () => {
    const submitted = { ...observation(5, ""), report_id: null, report_date: Date.parse("2026-12-11T03:08:00Z"), report_calendar_key: "2026-12-10T22:08:00.000-05:00" };
    const data = buildMarketReport(quotes, reports, [submitted], filters);
    expect(data.fieldEvidence.map(({ observation: o }) => o.objectid)).toEqual([5]);
    expect(data.unlinkedCount).toBe(0);
    const html = renderToStaticMarkup(<ReportDocument data={data} filters={filters} generatedAt="Test time" excludedQuotes={0} />);
    expect(html).toContain("matched by submitted report day");
  });
  it("renders printable evidence, dates, gap disclosures, and escaped original narratives", () => {
    const selection: Filters = { ...filters, markets: ["SOUTHEAST", "SOUTH_DELTA"] };
    const data = buildMarketReport(quotes, reports, [observation(1, "1")], selection);
    const html = renderToStaticMarkup(<ReportDocument data={data} filters={selection} generatedAt="Test time" excludedQuotes={3} />);
    expect(html).toContain("Observation #1");
    expect(html).toContain("Dec 10, 2026");
    expect(html).toContain("No selected-date price: South Delta");
    expect(html).toContain("3 quotation record(s)");
    expect(html).toContain("&lt;script&gt;untrusted narrative&lt;/script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain("not common-date rankings");
    expect(html).toContain("Source services");
  });
  it("offers report generation without authentication while blocking unavailable data", () => {
    const props = { filters, quotes, reports, observations: [], loading: false, errors: [], excludedQuotes: 0, onClose: vi.fn() };
    const html = renderToStaticMarkup(<MarketReport {...props} />);
    expect(html).toContain("Generate preview");
    expect(html).not.toContain("Sign in");
    expect(html).not.toContain("disabled");
    const blocked = renderToStaticMarkup(<MarketReport {...props} errors={["Quotations unavailable"]} />);
    expect(blocked).toContain("disabled");
    expect(blocked).toContain("Quotations unavailable");
  });
});
