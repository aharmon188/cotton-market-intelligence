import { useEffect, useRef, useState, type ReactNode } from "react";
import { Layers3 } from "lucide-react";
import Map from "@arcgis/core/Map.js";
import MapView from "@arcgis/core/views/MapView.js";
import GraphicsLayer from "@arcgis/core/layers/GraphicsLayer.js";
import Graphic from "@arcgis/core/Graphic.js";
import Color from "@arcgis/core/Color.js";
import Point from "@arcgis/core/geometry/Point.js";
import Viewpoint from "@arcgis/core/Viewpoint.js";
import SimpleFillSymbol from "@arcgis/core/symbols/SimpleFillSymbol.js";
import SimpleMarkerSymbol from "@arcgis/core/symbols/SimpleMarkerSymbol.js";
import { marketFor, type MarketKey } from "../data/markets";
import type { Observation } from "../data/types";
import { errorMessage, loadMarketBoundaries } from "../data/services";
import { colorFor } from "../data/colors";

const homeViewpoint = new Viewpoint({
  targetGeometry: new Point({ x: -11040523.599095799, y: 4186749.261853599, spatialReference: { wkid: 3857 } }),
  scale: 18489297.737236,
  rotation: 0,
});

function styleMarkets(layer: GraphicsLayer, values: Props["values"], selected: MarketKey[], metric: Props["metric"]) {
  const allValues = Object.values(values).filter((x): x is number => x !== null && Number.isFinite(x));
  layer.graphics.forEach((graphic) => {
    const market = marketFor(graphic.attributes?.market_key);
    if (!market) return;
    const active = selected.includes(market.key);
    const fillColor = new Color(colorFor(values[market.key] ?? null, allValues, metric));
    fillColor.a = 0.7;
    graphic.symbol = new SimpleFillSymbol({
      color: fillColor,
      outline: { color: active ? "#008b8b" : "#ffffff", width: active ? 1.8 : 0.45 },
    });
  });
}

interface Props {
  children: ReactNode;
  values: Record<string, number | null>;
  selected: MarketKey[];
  onSelect: (key: MarketKey) => void;
  observations: Observation[];
  onObservation: (observation: Observation) => void;
  showObservations: boolean;
  metric: "price" | "change";
  onError: (message: string) => void;
}
export default function MarketMap({ children, values, selected, onSelect, observations, onObservation, showObservations, metric, onError }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const viewRef = useRef<MapView | null>(null);
  const marketRef = useRef<GraphicsLayer | null>(null);
  const pointsRef = useRef<GraphicsLayer | null>(null);
  const callbacks = useRef({ onSelect, onObservation, onError, observations });
  callbacks.current = { onSelect, onObservation, onError, observations };
  const style = useRef({ values, selected, metric });
  style.current = { values, selected, metric };
  const [legendOpen, setLegendOpen] = useState(true);
  const [ready, setReady] = useState(false);
  const [boundariesReady, setBoundariesReady] = useState(false);

  useEffect(() => {
    let active = true;
    const marketLayer = new GraphicsLayer({ title: "Cotton market regions" });
    const points = new GraphicsLayer({ title: "Field observations" });
    const map = new Map({ basemap: "gray-vector", layers: [marketLayer, points] });
    const view = new MapView({ container: container.current!, map, viewpoint: homeViewpoint, popupEnabled: false, constraints: { minZoom: 2, snapToZoom: false } });
    marketRef.current = marketLayer; pointsRef.current = points; viewRef.current = view;
    view.when(() => { if (active) setReady(true); }, (e: unknown) => { if (active) callbacks.current.onError(errorMessage(e)); });
    loadMarketBoundaries().then((boundaries) => {
      if (!active) return;
      marketLayer.addMany(boundaries);
      styleMarkets(marketLayer, style.current.values, style.current.selected, style.current.metric);
      setBoundariesReady(true);
    }, (e: unknown) => {
      if (active) { setBoundariesReady(true); callbacks.current.onError(`Market boundaries: ${errorMessage(e)}`); }
    });
    const handle = view.on("click", async (event) => {
      const hit = await view.hitTest(event, { include: [points, marketLayer] });
      for (const result of hit.results) {
        if (result.type !== "graphic") continue;
        if (result.graphic.layer === points) {
          const observation = callbacks.current.observations.find((o) => o.objectid === result.graphic.attributes?.objectid);
          if (observation) callbacks.current.onObservation(observation);
          return;
        }
        const market = marketFor(result.graphic.attributes?.market_key) ?? marketFor(result.graphic.attributes?.market_name);
        if (market) { callbacks.current.onSelect(market.key); return; }
      }
    });
    return () => { active = false; handle.remove(); view.destroy(); marketRef.current = null; pointsRef.current = null; viewRef.current = null; };
  }, []);

  useEffect(() => {
    const layer = marketRef.current;
    if (!layer) return;
    styleMarkets(layer, values, selected, metric);
  }, [values, selected, metric]);
  useEffect(() => {
    const layer = pointsRef.current;
    if (!layer) return;
    layer.removeAll();
    layer.visible = showObservations;
    layer.addMany(observations.filter((o) => o.geometry).map((o) => new Graphic({
      geometry: o.geometry!, attributes: { objectid: o.objectid },
      symbol: new SimpleMarkerSymbol({ color: "#b46b3c", size: 8, outline: { color: "#ffffff", width: 1.5 } }),
    })));
  }, [observations, showObservations]);
  return <div className="map-wrap">
    <div ref={container} className="map-canvas" aria-label="Interactive map of cotton market regions" />
    {(!ready || !boundariesReady) && <div className="map-loading">Loading market boundaries…</div>}
    <button className="home-map" onClick={() => viewRef.current?.goTo(homeViewpoint)} aria-label="Return map to national view" title="Return to national view">⌂</button>
    <div className="legend-control">
      <button className="legend-toggle" onClick={() => setLegendOpen((open) => !open)} aria-expanded={legendOpen} aria-controls="map-legend"><Layers3 size={16} aria-hidden="true" /> Legend</button>
      {legendOpen && <div id="map-legend" className="map-legend">{children}</div>}
    </div>
  </div>;
}
