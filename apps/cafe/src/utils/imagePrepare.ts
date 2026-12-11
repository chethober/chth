/** How uploaded brand/profile images are resized without flattening alpha. */

export type PreparedImageFormat = { mime: 'image/png' | 'image/webp'; quality?: number };

/** True when any pixel is not fully opaque (PNG/WebP with transparency). */
export function canvasHasAlpha(data: Uint8ClampedArray | Uint8Array): boolean {
  for (let i = 3; i < data.length; i += 4) {
    if (data[i]! < 255) return true;
  }
  return false;
}

/**
 * Formats with alpha stay as PNG so the canvas never flattens them onto a background.
 * Opaque photos stay as lossy WebP to keep the data URL small.
 */
export function encodeFormatForAlpha(hasAlpha: boolean): PreparedImageFormat {
  return hasAlpha ? { mime: 'image/png' } : { mime: 'image/webp', quality: 0.82 };
}

export function encodeCanvas(
  canvas: HTMLCanvasElement,
  format: PreparedImageFormat
): string {
  return format.quality === undefined
    ? canvas.toDataURL(format.mime)
    : canvas.toDataURL(format.mime, format.quality);
}
