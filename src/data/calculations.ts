import { marketFor, type MarketKey } from "./markets";
import type { Filters, Observation, Quote, QuoteKind, Report } from "./types";

export const dateKey = (value: number) => new Date(value).toISOString().slice(0, 10);
const guid = (value: string | null | undefined) => value?.replace(/[{}]/g, "").toLowerCase();
const easternDay = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" });

export function dailyMeans(quotes: Quote[], market: MarketKey | "US Average", kind: QuoteKind) {
  const grouped = new Map<string, number[]>();
  for (const q of quotes) {
    const match = market === "US Average" ? q.market === market : marketFor(q.market)?.key === market;
    if (!match || q.commodity !== "Upland" || q.kind !== kind || typeof q.reported_price !== "number" || !Number.isFinite(q.reported_price) || !Number.isFinite(q.report_date)) continue;
    const day = dateKey(q.report_date);
    grouped.set(day, [...(grouped.get(day) ?? []), q.reported_price]);
  }
  return [...grouped].map(([date, values]) => ({ date, value: values.reduce((a, b) => a + b, 0) / values.length })).sort((a, b) => a.date.localeCompare(b.date));
}
export function periodChange(series: { date: string; value: number }[], start: string, end: string) {
  const days = series.filter((d) => d.date >= start && d.date <= end).sort((a, b) => a.date.localeCompare(b.date));
  if (days.length < 2 || days[0].date === days[days.length - 1].date) return null;
  return { first: days[0], last: days[days.length - 1], value: days[days.length - 1].value - days[0].value };
}
function submittedReportDay(observation: Observation): string | null {
  const timestamp = observation.report_date;
  if (typeof timestamp !== "number" || !Number.isFinite(new Date(timestamp).getTime())) return null;
  const parts = easternDay.formatToParts(timestamp);
  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;
  return year && month && day ? `${year}-${month}-${day}` : null;
}

export function matchedReport(observation: Observation, reports: Report[]): Report | null {
  if (!observation.report_id) {
    const day = submittedReportDay(observation);
    if (!day) return null;
    const matches = reports.filter((report) => Number.isFinite(report.report_date) && dateKey(report.report_date) === day);
    return matches.length === 1 ? matches[0] : null;
  }
  const matches = reports.filter((report) => guid(report.globalid) === guid(observation.report_id));
  if (matches.length !== 1 || !Number.isFinite(matches[0].report_date)) return null;
  const day = dateKey(matches[0].report_date);
  if (reports.filter((report) => Number.isFinite(report.report_date) && dateKey(report.report_date) === day).length !== 1) return null;
  const key = observation.report_calendar_key;
  if (key && (!/^\d{4}-\d{2}-\d{2}(?:T.*)?$/.test(key) || key.slice(0, 10) !== day)) return null;
  return matches[0];
}

export function visibleObservations(observations: Observation[], reports: Report[], filters: Filters) {
  const linked: Observation[] = [], unlinked: Observation[] = [];
  for (const observation of observations) {
    const market = marketFor(observation.market);
    if (filters.markets.length && (!market || !filters.markets.includes(market.key))) continue;
    const report = matchedReport(observation, reports);
    if (!report) { unlinked.push(observation); continue; }
    const day = dateKey(report.report_date);
    const inPeriod = filters.metric === "price" ? day === filters.date : filters.start <= filters.end && day >= filters.start && day <= filters.end;
    if (inPeriod) linked.push(observation);
  }
  unlinked.sort((a, b) => b.objectid - a.objectid);
  linked.sort((a, b) => b.objectid - a.objectid);
  return { observations: [...unlinked, ...linked], unlinkedIds: new Set(unlinked.map((observation) => observation.objectid)) };
}
