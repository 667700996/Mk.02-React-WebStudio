/**
 * Parses the colour notations the token sheet uses — `#rgb`, `#rrggbb`, `#rrggbbaa`,
 * `rgb()` / `rgba()` in legacy or modern space-separated syntax — into gamma-encoded
 * sRGB channels in [0, 1], ready for a shader uniform. Returns null for anything else.
 */
export function parseColor(input: string): [number, number, number] | null {
  const value = input.trim().toLowerCase();

  const hex = /^#([\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/.exec(value);
  if (hex) {
    let digits = hex[1];
    if (digits.length <= 4) digits = [...digits].map((d) => d + d).join('');
    return [0, 2, 4].map((i) => parseInt(digits.slice(i, i + 2), 16) / 255) as [number, number, number];
  }

  const rgb = /^rgba?\(\s*([^)]+)\)$/.exec(value);
  if (rgb) {
    const parts = rgb[1].split(/[\s,/]+/).filter(Boolean).slice(0, 3);
    if (parts.length < 3) return null;
    const channels = parts.map((part) => (part.endsWith('%') ? (parseFloat(part) / 100) * 255 : parseFloat(part)));
    if (channels.some((channel) => !Number.isFinite(channel))) return null;
    return channels.map((channel) => Math.max(0, Math.min(255, channel)) / 255) as [number, number, number];
  }

  return null;
}
