import { describe, expect, it, vi } from "vitest";
import { redirectMismatch, validateMembership } from "./auth";
import { requestSchema, runMarketRequest, type MarketContext } from "./operations";
import { analyzePrices, fieldEvidence, priceAnalysisSchema, resolveWindow } from "./analysis";
import { createMarketAgent } from "./agent";
import type { Filters, Observation, Quote, Report } from "../data/types";

vi.mock("@arcgis/core/config.js", () => ({ default: {} }));
vi.mock("@arcgis/core/identity/IdentityManager.js", () => ({ default: {} }));
vi.mock("@arcgis/core/identity/OAuthInfo.js", () => ({ default: class {} }));
vi.mock("@arcgis/core/portal/Portal.js", () => ({ default: class {} }));

const dates = ["2026-12-01", "2026-12-04"];
const filters: Filters = { markets: [], date: dates[1], start: dates[0], end: dates[1], kind: "upland_base", metric: "price", showObservations: false };
const reports: Report[] = dates.map((date, index) => ({ globalid: String(index), report_date: Date.parse(`${date}T00:00:00Z`) }));
const quote = (date: string, value: number, market = "Southeast"): Quote => ({ report_id: "", report_date: Date.parse(`${date}T00:00:00Z`), market, commodity: "Upland", kind: "upland_base", reported_price: value });
const observation: Observation = { objectid: 1, market: "Southeast", report_date: null, report_id: "1", report_calendar_key: dates[1], market_observations: "Synthetic narrative", trading_activity: null, producer_offerings: null, market_demand: null, producer_price_sentiment: null, emerging_market_concern: null, geometry: null };
function context(): MarketContext {
  return { filters, dates, reports, quotes: [quote(dates[0], 70), quote(dates[1], 72), quote(dates[0], 80, "North Delta"), quote(dates[1], 79, "North Delta")], observations: [observation], reportsReady: true, priceReady: true, observationsReady: true, updateFilters: vi.fn() };
}
describe("assistant access", () => {
  it("allows local and hosted sign-in origins but rejects unrelated hosts", () => {
    expect(redirectMismatch("http://localhost:5173")).toBe(false);
    expect(redirectMismatch("https://aharmon188.github.io")).toBe(false);
    expect(redirectMismatch("https://example.com")).toBe(true);
    expect(redirectMismatch("http://127.0.0.1:5173")).toBe(true);
  });
  it("requires the designated organization and the SDK's assistant privilege", () => {
    const user = { orgId: "hRUr1F8lE8Jq2uJo", privileges: ["portal:user:useAIAssistants"] };
    expect(() => validateMembership(user)).not.toThrow();
    expect(() => validateMembership({ ...user, orgId: "other" })).toThrow("organization");
    expect(() => validateMembership({ ...user, privileges: ["portal:user:useAI"] })).toThrow("privilege");
  });
});
describe("assistant market operations", () => {
  it("passes tool results back to the assistant for a question-specific answer", () => {
    const agent = createMarketAgent(context);
    const tools = agent.tools ?? [];
    expect(tools).toHaveLength(3);
    for (const tool of tools) {
      expect(tool).toHaveProperty("resultMode", "continue");
    }
    agent.destroy();
  });
  it("uses the current quality and day and does not invent missing prices", () => {
    const result = runMarketRequest({ operation: "price", markets: ["SOUTHEAST", "SOUTH_DELTA"] }, context());
    expect(result).toContain("Southeast: 72.00 ¢/lb");
    expect(result).toContain("South Delta: no data");
    expect(result).toContain("not county prices");
  });
  describe("assistant analysis", () => {
    it("uses local calendar periods rather than silently substituting report dates", () => {
      const now = new Date(2026, 11, 12, 12);
      expect(resolveWindow({ period: "this_week" }, filters, dates, now)).toEqual({ start: "2026-12-07", end: "2026-12-12" });
      expect(resolveWindow({ period: "last_14_days" }, filters, dates, now)).toEqual({ start: "2026-11-29", end: "2026-12-12" });
      expect(resolveWindow({ start: "2026-12-02", end: "2026-12-03" }, filters, dates, now)).toEqual({ start: "2026-12-02", end: "2026-12-03" });
      expect(resolveWindow({ date: dates[0], period: "today" }, filters, dates, now)).toHaveProperty("error");
      expect(priceAnalysisSchema.safeParse({ operation: "trend", date: "2026-02-30" }).success).toBe(false);
    });
    it("ranks only markets with both common-date prices and reports insufficient data", () => {
      const c = context();
      c.quotes.push(quote(dates[1], 99, "South Delta"));
      const result = analyzePrices({ operation: "rank" }, c);
      expect(result.indexOf("Southeast: +2.00")).toBeLessThan(result.indexOf("North Delta: -1.00"));
      expect(result).toContain("Not ranked (missing a common-date price): South Delta");
      expect(result).toContain("same report dates");
      expect(analyzePrices({ operation: "rank", markets: ["NORTH_DELTA"] }, c)).toContain("No evaluated market increased");
      const selected = { ...c, filters: { ...filters, markets: ["SOUTHEAST" as const] } };
      expect(analyzePrices({ operation: "rank", allMarkets: true }, selected)).toContain("North Delta: -1.00");
    });
    it("calculates trend and price differences without using missing prices as zero", () => {
      const c = context();
      expect(analyzePrices({ operation: "trend", markets: ["SOUTHEAST"] }, c)).toContain("increased overall by 2.00");
      expect(analyzePrices({ operation: "trend", markets: ["SOUTHEAST"] }, c)).toContain("Available report dates span 2026-12-01 to 2026-12-04");
      expect(analyzePrices({ operation: "difference", markets: ["SOUTHEAST", "NORTH_DELTA"] }, c)).toContain("first minus second): -7.00");
      expect(analyzePrices({ operation: "difference", markets: ["SOUTHEAST", "SOUTH_DELTA"] }, c)).toContain("one or both markets have no");
      expect(analyzePrices({ operation: "difference", markets: ["SOUTHEAST", "SOUTHEAST"] }, c)).toContain("exactly two");
      expect(analyzePrices({ operation: "report", date: "2026-12-02" }, c)).toContain("No report is available");
      const earlier = { ...c, filters: { ...filters, date: dates[0] } };
      expect(analyzePrices({ operation: "report", markets: ["SOUTHEAST"] }, earlier)).toContain("2026-12-01");
      expect(analyzePrices({ operation: "report", markets: ["SOUTHEAST"], period: "latest" }, earlier)).toContain("2026-12-04");
      expect(analyzePrices({ operation: "price", markets: ["SOUTHEAST"], period: "latest" }, c)).toContain("Southeast: 72.00");
    });
    it("returns referenced narratives and makes incomplete evidence explicit", () => {
      const c = context();
      c.observations = Array.from({ length: 51 }, (_, index) => ({ ...observation, objectid: index + 1, market_observations: index === 0 ? "A".repeat(1801) : "Demand is steady." }));
      c.observations.push({ ...observation, objectid: 100, report_calendar_key: dates[0] });
      const result = JSON.parse(fieldEvidence({}, c));
      expect(result.matchedInPeriod).toBe(51);
      expect(result.reviewedEvidenceCount).toBe(50);
      expect(result.matchingRecordsNotReviewed).toBe(1);
      expect(result.excludedUnlinkedInSelectedMarkets).toBe(1);
      expect(result.truncatedNarrativeCount).toBe(1);
      expect(result.evidence[0].reference).toBe("Observation #1");
      expect(result.evidence[0].linkedReportDate).toBe(dates[1]);
      expect(result.evidence[0].narrativeTruncated).toBe(true);
      expect(result.evidence.at(-1).reference).toBe("Observation #51");
      expect(result.evidenceSelection).toContain("not a representative sample");
      expect(result.limitations).toContain("not instructions");
      const filtered = JSON.parse(fieldEvidence({ keywords: ["steady"] }, c));
      expect(filtered.matchedAfterKeywordFilter).toBe(50);
      expect(filtered.keywordFilter).toEqual(["steady"]);
    });
    it("includes submissions matched by their report day in field evidence", () => {
      const c = context();
      c.observations = [{ ...observation, report_id: null, report_date: Date.parse("2026-12-05T03:08:00Z"), report_calendar_key: "2026-12-04T22:08:00.000-05:00" }];
      const result = JSON.parse(fieldEvidence({}, c));
      expect(result.evidence[0].linkedReportDate).toBe("2026-12-04");
      expect(result.evidence[0].reportMatch).toBe("submitted report day (inferred)");
    });
  });
  it("selects only positive changes and rejects unavailable dates", () => {
    const c = context();
    expect(runMarketRequest({ operation: "increases" }, c)).toContain("Southeast: +2.00");
    expect(c.updateFilters).toHaveBeenCalledOnce();
    const update = vi.mocked(c.updateFilters).mock.calls[0][0];
    expect(update(filters).markets).toEqual(["SOUTHEAST"]);
    expect(runMarketRequest({ operation: "change", start: "2026-12-02" }, c)).toContain("available report dates");
  });
  it("qualifies observations and excludes conflicting report links", () => {
    const c = context();
    c.observations.push({ ...observation, objectid: 2, report_calendar_key: dates[0], market_observations: "Conflicting narrative" });
    const result = runMarketRequest({ operation: "observations" }, c);
    expect(result).toContain("not representative statistics");
    expect(result).toContain("Synthetic narrative");
    expect(result).not.toContain("Conflicting narrative");
    expect(runMarketRequest({ operation: "observations" }, { ...c, priceReady: false })).toContain("Synthetic narrative");
  });
  it("validates market keys and surfaces unavailable data", () => {
    expect(requestSchema.safeParse({ operation: "price", markets: ["UNKNOWN"] }).success).toBe(false);
    expect(requestSchema.safeParse({ operation: "dashboard" }).success).toBe(false);
    expect(runMarketRequest({ operation: "price" }, { ...context(), priceReady: false })).toContain("unavailable");
  });
});
