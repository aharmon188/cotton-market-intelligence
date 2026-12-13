// Exact labels from the supplied market_mapping.json.
export const markets = [
  { key: "SOUTHEAST", name: "Southeast", boundary: "Southeast", color: "#2b6f5c" },
  { key: "NORTH_DELTA", name: "North Delta", boundary: "North Delta", color: "#b78336" },
  { key: "SOUTH_DELTA", name: "South Delta", boundary: "South Delta", color: "#6d789e" },
  { key: "EAST_TX_SOUTH_TX", name: "East Texas - South Texas", boundary: "East Texas and South Texas", color: "#ba6c53" },
  { key: "WEST_TX_KS_OK", name: "West Texas - Kansas - Oklahoma", boundary: "West Texas, Kansas, and Oklahoma", color: "#498391" },
  { key: "DESERT_SW", name: "Desert Southwest", boundary: "Desert Southwest", color: "#907da4" },
  { key: "SAN_JOAQUIN_VALLEY", name: "San Joaquin Valley", boundary: "San Joaquin Valley", color: "#8a9050" },
] as const;
export type MarketKey = (typeof markets)[number]["key"];
export function marketFor(value: string | null | undefined) {
  return markets.find((m) => m.key === value || m.name === value || m.boundary === value);
}
