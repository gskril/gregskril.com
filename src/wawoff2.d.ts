/* wawoff2 ships no types; og.ts only unpacks WOFF2 fonts with it */
declare module 'wawoff2' {
  export function decompress(woff2: Uint8Array): Promise<Uint8Array>
  export function compress(sfnt: Uint8Array): Promise<Uint8Array>
}
