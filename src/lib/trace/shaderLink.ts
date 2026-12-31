const KEY = 'shader';
/** A shader in a link: `#shader=void%20main…`. */
export const toShaderHash = (source: string) => `#${KEY}=${encodeURIComponent(source)}`;
export function fromShaderHash(hash: string): string | null {
  if (!hash.startsWith(`#${KEY}=`)) return null;
  try {
    return decodeURIComponent(hash.slice(KEY.length + 2)) || null;
  } catch {
    return null; // Cut off in the middle of a letter.
  }
}
