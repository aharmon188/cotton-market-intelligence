import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailyMeans } from "../data/calculations";
import { markets } from "../data/markets";
import type { Filters, Quote } from "../data/types";

export function fmt(value: number | null | undefined) { return value == null ? "No data" : value.toFixed(2); }
export function signed(value: number | null | undefined) { return value == null ? "No data" : `${value > 0 ? "+" : ""}${value.toFixed(2)}`; }
export function prettyDate(date: string) {
  if (!date) return "Not available";
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}
export function TrendChart({ quotes, filters }: { quotes: Quote[]; filters: Filters }) {
  const shown = filters.markets.length ? markets.filter((m) => filters.markets.includes(m.key)) : markets;
  const rows = new Map<string, Record<string, string | number>>();
  for (const market of shown) for (const point of dailyMeans(quotes, market.key, filters.kind)) {
    if (point.date < filters.start || point.date > filters.end) continue;
    const row = rows.get(point.date) ?? { date: point.date };
    row[market.name] = point.value; rows.set(point.date, row);
  }
  const data = [...rows.values()].sort((a, b) => String(a.date).localeCompare(String(b.date)));
  if (!data.length) return <div className="chart-empty">No valid prices for the selected period.</div>;
  return <div className="chart"><ResponsiveContainer width="100%" height="100%"><LineChart data={data} margin={{ left: 0, right: 12, top: 10, bottom: 0 }}>
    <CartesianGrid stroke="#e9eee9" vertical={false} /><XAxis dataKey="date" tickFormatter={(d: string) => d.slice(5)} tick={{ fontSize: 11 }} /><YAxis domain={["auto", "auto"]} width={42} tick={{ fontSize: 11 }} /><Tooltip wrapperStyle={{ zIndex: 10 }} contentStyle={{ backgroundColor: "#fff", borderRadius: 4, boxShadow: "0 3px 12px #183a2c26" }} formatter={(v) => `${Number(v).toFixed(2)} ¢/lb`} labelFormatter={(d) => prettyDate(String(d))} /><Legend wrapperStyle={{ fontSize: 11 }} />
    {shown.map((m) => <Line key={m.key} type="monotone" dataKey={m.name} stroke={m.color} strokeWidth={2} dot={{ r: 3 }} connectNulls={false} />)}
  </LineChart></ResponsiveContainer></div>;
}
