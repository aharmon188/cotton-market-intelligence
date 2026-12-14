import Point from "@arcgis/core/geometry/Point.js";
import { z } from "zod";
import { dateKey, dailyMeans, matchedReport, periodChange } from "../data/calculations";
import { markets, marketFor } from "../data/markets";
import type { Filters, Observation, Quote, Report } from "../data/types";

export const requestSchema = z.object({
  operation: z.enum(["price", "change", "increases", "select", "observations", "dashboard"]),
  markets: z.array(z.enum(markets.map((m) => m.key))).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  end: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  quality: z.enum(["upland_base", "upland_second"]).optional(),
});
export type MarketRequest = z.infer<typeof requestSchema>;
export interface MarketContext {
  filters: Filters;
  dates: string[];
  quotes: Quote[];
  reports: Report[];
  observations: Observation[];
  reportsReady: boolean;
  priceReady: boolean;
  observationsReady: boolean;
  updateFilters: (update: (filters: Filters) => Filters) => void;
  showDashboard: () => void;
}

export function runMarketRequest(input: MarketRequest, context: MarketContext): string {
  const { filters, dates, quotes, reports, observations } = context;
  const selected = input.markets?.length ? input.markets : filters.markets;
  const keys = selected.length ? selected : markets.map((m) => m.key);
  const kind = input.quality ?? filters.kind;
  const quality = kind === "upland_base" ? "base quality" : "second quality";
  const date = input.date ?? filters.date;
  const start = input.start ?? filters.start;
  const end = input.end ?? filters.end;
  if (input.operation === "dashboard") {
    context.showDashboard();
    return "Opened the dashboard. The assistant is available in the Map view.";
  }
  if (input.operation === "select") {
    if (!input.markets?.length) return "Please name one or more mapped markets to select.";
    context.updateFilters((f) => ({ ...f, markets: input.markets ?? [] }));
    return `Selected: ${input.markets.map((key) => marketFor(key)?.name).join(", ")}.`;
  }
  if (!context.reportsReady) return "Report data is unavailable or still loading. Please retry after the live service is available.";
  if (input.operation !== "observations" && !context.priceReady) return "Quotation data is unavailable or still loading. Please retry after the live service is available.";
  const range = input.operation === "change" || input.operation === "increases" || (input.operation === "observations" && (!!input.start || !!input.end || (!input.date && filters.metric === "change")));
  if (range) {
    if (!dates.includes(start) || !dates.includes(end)) return "Choose start and end dates from the available report dates.";
    if (start > end) return "The start date must be on or before the end date.";
  } else if (!dates.includes(date)) return "That report date is unavailable. Choose an available report date; missing days are not zero.";

  if (input.operation === "observations") {
    if (!context.observationsReady) return "The observation service is unavailable or still loading.";
    const matched = observations.flatMap((observation) => {
      const market = marketFor(observation.market);
      if (!market || !keys.includes(market.key)) return [];
      const report = matchedReport(observation, reports);
      if (!report) return [];
      const day = dateKey(report.report_date);
      if (range ? day < start || day > end : day !== date) return [];
      return [{ observation, day, market }];
    });
    context.updateFilters((f) => ({ ...f, markets: keys, date, start, end, metric: range ? "change" : "price", showObservations: true }));
    if (!matched.length) return "No matched observations were found for the requested markets and period. Unverified report dates are excluded.";
    const examples = matched.slice(0, 5).map(({ observation: o, day, market }) => {
      const point = o.geometry instanceof Point ? o.geometry : null;
      const location = point && point.latitude != null && point.longitude != null ? `; location ${point.latitude.toFixed(3)}, ${point.longitude.toFixed(3)}` : "; no mapped location";
      return `${market.name}, report ${day} (matched by ${o.report_id ? "ID" : "submitted report day"})${location}. Narrative: ${o.market_observations || "Not reported"}. Trading: ${o.trading_activity || "Not reported"}; offerings: ${o.producer_offerings || "Not reported"}; demand: ${o.market_demand || "Not reported"}; price sentiment: ${o.producer_price_sentiment || "Not reported"}; concern: ${o.emerging_market_concern || "Not reported"}.`;
    });
    return `${matched.length} matched observations; showing ${examples.length}. Individual observations are not representative statistics. The submitted market is authoritative; locations are not independently validated. AI-derived fields can be incorrect.\n\n${examples.join("\n\n")}\n\nThe full list and underlying narratives are available below the map. Survey intended local report dates are not independently verified.`;
  }
  if (input.operation === "price") {
    const lines = keys.map((key) => {
      const value = dailyMeans(quotes, key, kind).find((p) => p.date === date)?.value;
      return `${marketFor(key)?.name}: ${value == null ? "no data" : `${value.toFixed(2)} ¢/lb`}`;
    });
    return `Upland ${quality}, ${date} — calculated market-wide daily averages, not county prices:\n${lines.join("\n")}`;
  }
  const changes = keys.map((key) => ({ key, change: periodChange(dailyMeans(quotes, key, kind), start, end) }));
  if (input.operation === "increases") {
    const rising = changes.filter((item) => item.change && item.change.value > 0);
    if (!rising.length) return "No selected markets have a positive calculated change in this range. Markets without two valid reporting dates cannot be evaluated.";
    context.updateFilters((f) => ({ ...f, markets: rising.map((item) => item.key), start, end, kind, metric: "change" }));
    return `Selected markets with increases (${quality}):\n${rising.map(({ key, change }) => `${marketFor(key)?.name}: +${change!.value.toFixed(2)} ¢/lb (${change!.first.date} to ${change!.last.date})`).join("\n")}\nMarkets without two valid reporting dates cannot be evaluated.`;
  }
  return `Upland ${quality}, calculated last valid daily average minus first within ${start} to ${end}:\n${changes.map(({ key, change }) => `${marketFor(key)?.name}: ${change ? `${change.value > 0 ? "+" : ""}${change.value.toFixed(2)} ¢/lb (${change.first.date} to ${change.last.date})` : "insufficient data"}`).join("\n")}`;
}
