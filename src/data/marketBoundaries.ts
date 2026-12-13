import Graphic from "@arcgis/core/Graphic.js";
import type Polygon from "@arcgis/core/geometry/Polygon.js";
import { unionExecuteMany } from "@arcgis/core/geometry/operators/unionOperator.js";
import { marketFor, markets, type MarketKey } from "./markets";

export function dissolveMarketBoundaries(features: Graphic[]): Graphic[] {
  const grouped = new Map<MarketKey, Polygon[]>();
  for (const feature of features) {
    const market = marketFor(feature.attributes?.market_key);
    if (!market || feature.geometry?.type !== "polygon") {
      throw new Error("A county has an unknown market key or missing polygon geometry; market boundaries were not displayed.");
    }
    const polygons = grouped.get(market.key) ?? [];
    polygons.push(feature.geometry);
    grouped.set(market.key, polygons);
  }
  return markets.map((market) => {
    const polygons = grouped.get(market.key);
    if (!polygons?.length) throw new Error(`No county polygons were returned for ${market.name}.`);
    const geometry = unionExecuteMany(polygons);
    if (!geometry || geometry.type !== "polygon") throw new Error(`Could not dissolve county polygons for ${market.name}.`);
    return new Graphic({ geometry, attributes: { market_key: market.key, market_name: market.name } });
  });
}
