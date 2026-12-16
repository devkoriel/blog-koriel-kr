/** The eight bytes that every PNG file starts with. */
export const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

/** What the first bytes of a PNG file say about it. */
export interface PngHeader {
  signature: number[];
  width: number;
  height: number;
}

/**
 * The signature of a PNG and the size its IHDR chunk gives. That chunk comes
 * first, so the width and the height sit at bytes 16 to 23.
 */
export function pngHeader(png: Uint8Array): PngHeader {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return {
    signature: [...png.subarray(0, 8)],
    width: view.getUint32(16),
    height: view.getUint32(20),
  };
}
