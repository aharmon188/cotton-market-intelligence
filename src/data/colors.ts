const colors = ["#a8c9ae", "#76a884", "#468b63", "#246b49", "#104b32"];
const changeColors = ["#a63c3b", "#d9877a", "#f0eee7", "#9ebfd0", "#3b7895"];

export function colorFor(value: number | null, values: number[], metric: "price" | "change") {
  if (value === null || !values.length) return "#cbd2cc";
  if (metric === "change") {
    const max = Math.max(...values.map(Math.abs));
    if (max === 0 || value === 0) return changeColors[2];
    if (value < 0) return changeColors[Math.abs(value) / max < 0.5 ? 1 : 0];
    return changeColors[value / max < 0.5 ? 3 : 4];
  }
  const min = Math.min(...values), max = Math.max(...values);
  return colors[max === min ? 2 : Math.min(4, Math.floor((value - min) / (max - min) * 5))];
}
