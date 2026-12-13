import FeatureLayer from "@arcgis/core/layers/FeatureLayer.js";
import type Graphic from "@arcgis/core/Graphic.js";
import { config } from "../config";
import type { Observation, Quote, Report } from "./types";
import { marketFor } from "./markets";
import { dissolveMarketBoundaries } from "./marketBoundaries";

async function allFeatures(url: string, outFields: string[], returnGeometry = false) {
  const layer = new FeatureLayer({ url });
  try {
    await layer.load();
    const [ids, count] = await Promise.all([layer.queryObjectIds({ where: "1=1" }), layer.queryFeatureCount({ where: "1=1" })]);
    if (!ids) throw new Error("The service did not return object IDs.");
    if (new Set(ids).size !== count) throw new Error("The service returned an incomplete object ID list; results were not used.");
    const features: Graphic[] = [];
    for (let i = 0; i < ids.length; i += 500) {
      const batch = ids.slice(i, i + 500);
      const result = await layer.queryFeatures({ objectIds: batch, outFields, returnGeometry, outSpatialReference: { wkid: 4326 } });
      if (result.exceededTransferLimit || result.features.length !== batch.length) throw new Error("The service returned an incomplete batch; results were not used.");
      features.push(...result.features);
    }
    return features;
  } finally { layer.destroy(); }
}
export async function loadReports(): Promise<Report[]> {
  return (await allFeatures(config.reports, ["globalid", "report_date", "source_name", "notes"])).map((f) => f.attributes as Report);
}
export async function loadQuotes(): Promise<Quote[]> {
  return (await allFeatures(config.quotes, ["report_id", "report_date", "market", "commodity", "kind", "reported_price", "quality_json"])).map((f) => f.attributes as Quote);
}
export async function loadObservations(): Promise<Observation[]> {
  const fields = ["objectid", "market", "report_date", "report_id", "report_calendar_key", "market_observations", "trading_activity", "producer_offerings", "market_demand", "producer_price_sentiment", "emerging_market_concern"];
  return (await allFeatures(config.survey, fields, true)).map((f) => ({ ...f.attributes, geometry: f.geometry ?? null } as Observation));
}
export async function loadMarketBoundaries(): Promise<Graphic[]> {
  return dissolveMarketBoundaries(await allFeatures(config.counties, ["market_key"], true));
}
export async function observationCoverage(observation: Observation): Promise<string> {
  if (!observation.geometry) return "No location was supplied; the observation remains in its submitted market list.";
  const layer = new FeatureLayer({ url: config.counties });
  try {
    await layer.load();
    const result = await layer.queryFeatures({ geometry: observation.geometry, spatialRelationship: "intersects", outFields: ["market_key", "market_name"], returnGeometry: false });
    if (result.exceededTransferLimit) return "Location check was incomplete; the submitted market is unchanged.";
    if (!result.features.length) return "Location is outside mapped county coverage; the submitted market is unchanged.";
    const submitted = marketFor(observation.market);
    const geographicMarkets = result.features.map((f) => marketFor(f.attributes.market_key) ?? marketFor(f.attributes.market_name));
    if (!submitted || geographicMarkets.some((m) => !m)) return "Location or submitted market could not be normalized; the submitted market is unchanged.";
    if (!geographicMarkets.some((m) => m?.key === submitted.key)) return "Location conflicts with the submitted market; the submitted market is unchanged.";
    return "Location intersects the submitted market's mapped county coverage.";
  } finally { layer.destroy(); }
}
export function errorMessage(error: unknown) {
  const text = error instanceof Error ? error.message : String(error);
  return /499|token|identity|credential|unauthori[sz]ed/i.test(text)
    ? "Access denied or token required. Check that the service or approved read-only view is shared publicly."
    : `Service could not be loaded: ${text}`;
}
