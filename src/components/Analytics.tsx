import { Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailyMeans, periodChange } from "../data/calculations";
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
export function ComparisonChart({ quotes, filters, change = false }: { quotes: Quote[]; filters: Filters; change?: boolean }) {
  const shown = filters.markets.length ? markets.filter((m) => filters.markets.includes(m.key)) : markets;
  const usAverage = change ? undefined : dailyMeans(quotes, "US Average", filters.kind).find((p) => p.date === filters.date)?.value;
  const data = shown.map((m) => {
    const series = dailyMeans(quotes, m.key, filters.kind);
    const delta = periodChange(series, filters.start, filters.end);
    return { name: m.name, short: m.name.replace(" - Kansas - Oklahoma", "").replace(" - South Texas", ""), value: change ? delta?.value : series.find((p) => p.date === filters.date)?.value, color: m.color, endpoints: delta ? `${prettyDate(delta.first.date)} – ${prettyDate(delta.last.date)}` : "Insufficient dates" };
  }).filter((d) => d.value != null);
  if (!data.length) return <div className="chart-empty">No comparable values for this selection.</div>;
  return <div className="chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={data} layout="vertical" margin={{ left: 4, right: 20, top: usAverage == null ? 0 : 22 }}>
    <CartesianGrid stroke="#e9eee9" horizontal={false} /><XAxis type="number" domain={[(min: number) => Math.min(0, min), (max: number) => Math.max(0, max)]} tickFormatter={(value: number) => String(Number(value.toFixed(2)))} tick={{ fontSize: 11 }} /><YAxis type="category" dataKey="short" width={115} tick={{ fontSize: 10 }} /><Tooltip formatter={(v) => `${Number(v).toFixed(2)} ¢/lb`} labelFormatter={(_, payload) => payload?.[0]?.payload ? `${payload[0].payload.name}${change ? ` · ${payload[0].payload.endpoints}` : ""}` : ""} /><ReferenceLine x={0} stroke="#89968f" />
    <Bar dataKey="value" name={change ? "Change" : "Calculated average"} radius={[0, 3, 3, 0]}>{data.map((d) => <Cell key={d.name} fill={d.color} />)}</Bar>
    {usAverage != null && <ReferenceLine x={usAverage} stroke="#193d31" strokeWidth={2} strokeDasharray="5 4" ifOverflow="extendDomain" label={{ value: `US avg. ${fmt(usAverage)} ¢/lb`, position: "insideTopRight", dy: -16, fill: "#193d31", fontSize: 11 }} />}
  </BarChart></ResponsiveContainer></div>;
}
