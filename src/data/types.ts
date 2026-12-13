import type { MarketKey } from "./markets";
import type Geometry from "@arcgis/core/geometry/Geometry.js";

export type QuoteKind = "upland_base" | "upland_second";
export type Metric = "price" | "change";
export interface Report { globalid: string; report_date: number; source_name?: string; notes?: string }
export interface Quote {
  report_id: string; report_date: number; market: string; commodity: string;
  kind: string; reported_price: number | null; quality_json?: string | null;
}
export interface Observation {
  objectid: number; market: string | null; report_date: number | null;
  report_id: string | null; report_calendar_key: string | null;
  market_observations: string | null; trading_activity: string | null;
  producer_offerings: string | null; market_demand: string | null;
  producer_price_sentiment: string | null; emerging_market_concern: string | null;
  geometry: Geometry | null;
}
export interface Filters {
  markets: MarketKey[]; date: string; start: string; end: string;
  kind: QuoteKind; metric: Metric; showObservations: boolean;
}
