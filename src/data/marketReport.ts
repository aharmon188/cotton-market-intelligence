import { dailyMeans, dateKey, matchedReport, periodChange } from "./calculations";
import { markets, marketFor } from "./markets";
import type { Filters, Observation, Quote, Report } from "./types";

export function buildMarketReport(quotes: Quote[], reports: Report[], observations: Observation[], filters: Filters) {
  if (!filters.date || !filters.start || !filters.end) throw new Error("Select a report date and date range before generating a report.");
  if (filters.start > filters.end) throw new Error("Range start must be on or before range end.");
  if (!reports.some((report) => Number.isFinite(report.report_date) && dateKey(report.report_date) === filters.date)) {
    throw new Error("The selected report date is unavailable.");
  }
  const selected = filters.markets.length ? markets.filter((market) => filters.markets.includes(market.key)) : markets;
  const rows = selected.map((market) => {
    const series = dailyMeans(quotes, market.key, filters.kind);
    return {
      market: market.name,
      price: series.find((point) => point.date === filters.date)?.value ?? null,
      change: periodChange(series, filters.start, filters.end),
      series: series.filter((point) => point.date >= filters.start && point.date <= filters.end),
    };
  });
  const fieldEvidence: { observation: Observation; reportDate: string }[] = [];
  let unlinkedCount = 0;
  for (const observation of observations) {
    const market = marketFor(observation.market);
    if (filters.markets.length && (!market || !filters.markets.includes(market.key))) continue;
    const parent = matchedReport(observation, reports);
    if (!parent) { unlinkedCount++; continue; }
    const reportDate = dateKey(parent.report_date);
    const included = filters.metric === "price" ? reportDate === filters.date : reportDate >= filters.start && reportDate <= filters.end;
    if (included) fieldEvidence.push({ observation, reportDate });
  }
  fieldEvidence.sort((a, b) => a.reportDate.localeCompare(b.reportDate) || a.observation.objectid - b.observation.objectid);
  return {
    rows,
    usAverage: dailyMeans(quotes, "US Average", filters.kind).find((point) => point.date === filters.date)?.value ?? null,
    fieldEvidence,
    unlinkedCount,
    availableDates: [...new Set(reports.filter((report) => Number.isFinite(report.report_date)).map((report) => dateKey(report.report_date)))].sort(),
  };
}
