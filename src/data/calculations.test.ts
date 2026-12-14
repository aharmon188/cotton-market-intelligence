import { describe, expect, it } from "vitest";
import { dailyMeans, matchedReport, periodChange, visibleObservations } from "./calculations";
import { marketFor } from "./markets";
import { colorFor } from "./colors";
import type { Filters, Observation, Quote, Report } from "./types";

const timestamp = (s: string) => Date.parse(`${s}T00:00:00Z`);
const quote = (date: string, value: number | null, kind = "upland_base", market = "Southeast"): Quote => ({ report_id: "a", report_date: timestamp(date), market, commodity: "Upland", kind, reported_price: value });
describe("market pricing", () => {
  it("calculates daily means without treating null as zero, preserving a real zero and quotation quality", () => {
    const data = [quote("2026-12-01", 0), quote("2026-12-01", 10), quote("2026-12-01", null), quote("2026-12-01", 90, "upland_second"), quote("2026-12-02", null)];
    expect(dailyMeans(data, "SOUTHEAST", "upland_base")).toEqual([{ date: "2026-12-01", value: 5 }]);
    expect(dailyMeans(data, "SOUTHEAST", "upland_second")[0].value).toBe(90);
    expect(dailyMeans([quote("2026-12-01", 0)], "SOUTHEAST", "upland_base")[0].value).toBe(0);
  });
  it("compares first and last valid distinct days, including unchanged and missing data", () => {
    const series = [{ date: "2026-12-01", value: 4 }, { date: "2026-12-04", value: 4 }, { date: "2026-12-08", value: 7 }];
    expect(periodChange(series, "2026-12-01", "2026-12-04")?.value).toBe(0);
    expect(periodChange(series, "2026-12-02", "2026-12-08")?.value).toBe(3);
    expect(periodChange(series, "2026-12-05", "2026-12-08")).toBeNull();
  });
  it("normalizes exact boundary names without guessing and keeps markets separate", () => {
    expect(marketFor("East Texas and South Texas")?.key).toBe("EAST_TX_SOUTH_TX");
    expect(marketFor("West Texas")).toBeUndefined();
    const data = [quote("2026-12-01", 4), quote("2026-12-01", 8, "upland_base", "North Delta")];
    expect(dailyMeans(data, "SOUTHEAST", "upland_base")[0].value).toBe(4);
    expect(dailyMeans(data, "NORTH_DELTA", "upland_base")[0].value).toBe(8);
  });
  it("uses the no-change color only for a zero change", () => {
    const values = [-10, -0.01, 0, 0.01, 10];
    const unchanged = colorFor(0, values, "change");
    expect(colorFor(-0.01, values, "change")).not.toBe(unchanged);
    expect(colorFor(0.01, values, "change")).not.toBe(unchanged);
    expect(colorFor(null, values, "change")).not.toBe(unchanged);
  });
});
describe("survey matching", () => {
  const report: Report = { globalid: "{ABC}", report_date: timestamp("2026-12-01") };
  const observation = { report_id: "abc", report_calendar_key: "2026-12-01" } as Observation;
  it("matches only unique report IDs, ignoring untrusted calendar keys", () => {
    expect(matchedReport(observation, [report])).toEqual(report);
    expect(matchedReport({ ...observation, report_id: null }, [report])).toBeNull();
    expect(matchedReport({ ...observation, report_calendar_key: "2026-12-02" }, [report])).toBeNull();
    expect(matchedReport({ ...observation, report_calendar_key: null }, [report])).toEqual(report);
    expect(matchedReport(observation, [report, report])).toBeNull();
    expect(matchedReport(observation, [report, { globalid: "other", report_date: report.report_date }])).toBeNull();
  });
  it("shows newest unlinked submissions regardless of date while preserving market and linked date filters", () => {
    const filters: Filters = { markets: ["SOUTHEAST"], date: "2026-12-01", start: "2026-12-01", end: "2026-12-01", kind: "upland_base", metric: "price", showObservations: true };
    const linked = { ...observation, objectid: 1, market: "Southeast" };
    const unlinked = { ...linked, objectid: 3, report_id: null, report_calendar_key: "2026-12-12" };
    const otherMarket = { ...unlinked, objectid: 4, market: "North Delta" };
    const wrongDay = { ...linked, objectid: 5, report_id: "other", report_calendar_key: null };
    const otherReport = { globalid: "other", report_date: timestamp("2026-12-02") };
    const result = visibleObservations([linked, unlinked, otherMarket, wrongDay], [report, otherReport], filters);
    expect(result.observations.map((item) => item.objectid)).toEqual([3, 1]);
    expect([...result.unlinkedIds]).toEqual([3]);
    expect(visibleObservations([linked, unlinked], [report], { ...filters, metric: "change", start: "2026-12-02", end: "2026-12-01" }).observations.map((item) => item.objectid)).toEqual([3]);
  });
});
