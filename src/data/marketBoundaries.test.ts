import { describe, expect, it } from "vitest";
import Graphic from "@arcgis/core/Graphic.js";
import Point from "@arcgis/core/geometry/Point.js";
import Polygon from "@arcgis/core/geometry/Polygon.js";
import { containsExecute } from "@arcgis/core/geometry/operators/containsOperator.js";
import { dissolveMarketBoundaries } from "./marketBoundaries";
import { markets } from "./markets";

function county(key: string, x: number) {
  return new Graphic({
    attributes: { market_key: key },
    geometry: new Polygon({ rings: [[[x, 0], [x, 1], [x + 1, 1], [x + 1, 0], [x, 0]]], spatialReference: { wkid: 4326 } }),
  });
}
describe("market boundary dissolve", () => {
  it("merges adjacent counties into one selectable feature per market", () => {
    const features = markets.map((m, i) => county(m.key, i * 4));
    features.push(county(markets[0].key, 1));
    const boundaries = dissolveMarketBoundaries(features);
    expect(boundaries).toHaveLength(7);
    expect(boundaries[0].attributes.market_key).toBe(markets[0].key);
    expect(containsExecute(boundaries[0].geometry!, new Point({ x: 0.5, y: 0.5, spatialReference: { wkid: 4326 } }))).toBe(true);
    expect(containsExecute(boundaries[0].geometry!, new Point({ x: 1.5, y: 0.5, spatialReference: { wkid: 4326 } }))).toBe(true);
    expect(boundaries[0].geometry?.extent?.xmax).toBe(2);
  });
  it("rejects incomplete or unrecognized county data", () => {
    const features = markets.map((m, i) => county(m.key, i * 4));
    expect(() => dissolveMarketBoundaries(features.slice(1))).toThrow("No county polygons");
    expect(() => dissolveMarketBoundaries([...features, county("UNKNOWN", 50)])).toThrow("unknown market");
    expect(() => dissolveMarketBoundaries([...features, new Graphic({ attributes: { market_key: markets[0].key } })])).toThrow("missing polygon geometry");
  });
});
