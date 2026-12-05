/**
 * How far the Destination is, as the screen shows it: in metres to the nearest 10 ("240 м"), and from a kilometre on
 * in kilometres to one decimal ("1,2 км").
 */
export function distanceText(metres: number): string {
  const rounded = Math.round(metres / 10) * 10;
  if (rounded < 1000) return `${rounded} м`;
  return `${(metres / 1000).toFixed(1).replace('.', ',')} км`;
}
