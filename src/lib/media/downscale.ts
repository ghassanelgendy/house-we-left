import { MAX_MEDIA_BYTES } from "../store/types.ts";

/** Longest side, in pixels, of a photo kept with a memory. */
export const MAX_PHOTO_SIDE = 1600;

/** The size that fits inside `max` by `max` keeping the shape; never larger than the original. */
export function fitWithin(w: number, h: number, max = MAX_PHOTO_SIDE): { w: number; h: number } {
  if (!(w > 0) || !(h > 0)) return { w: 0, h: 0 };
  const scale = Math.min(1, max / Math.max(w, h));
  return { w: Math.max(1, Math.round(w * scale)), h: Math.max(1, Math.round(h * scale)) };
}

/** Qualities tried in turn, from the one asked for, until the photo fits under the size limit. */
export function qualitySteps(start: number): number[] {
  const steps = [start];
  for (const q of [0.75, 0.65, 0.55, 0.45, 0.35]) if (q < start - 0.001) steps.push(q);
  return steps;
}

/** Types whose pictures may be see-through, so they are kept as WebP rather than flattened. */
function mayBeClear(type: string): boolean {
  return type === "image/png" || type === "image/webp" || type === "image/gif";
}

interface Surface {
  draw: (bitmap: ImageBitmap, w: number, h: number, fill: string | null) => void;
  encode: (type: string, quality: number) => Promise<Blob | null>;
}

function makeSurface(w: number, h: number): Surface {
  if (typeof OffscreenCanvas === "function") {
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No 2d canvas");
    return {
      draw(bitmap, dw, dh, fill) {
        ctx.clearRect(0, 0, dw, dh);
        if (fill) {
          ctx.fillStyle = fill;
          ctx.fillRect(0, 0, dw, dh);
        }
        ctx.drawImage(bitmap, 0, 0, dw, dh);
      },
      encode: (type, quality) => canvas.convertToBlob({ type, quality }).catch(() => null),
    };
  }
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("No 2d canvas");
  return {
    draw(bitmap, dw, dh, fill) {
      ctx.clearRect(0, 0, dw, dh);
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fillRect(0, 0, dw, dh);
      }
      ctx.drawImage(bitmap, 0, 0, dw, dh);
    },
    encode: (type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality)),
  };
}

/**
 * A photo no larger than `max` pixels on its longest side and, as far as
 * lowering the quality allows, no larger than MAX_MEDIA_BYTES. Browser only.
 * The original comes back untouched when it already fits on both counts.
 * Throws when the browser cannot read the picture.
 */
export async function downscaleImage(file: File, max = MAX_PHOTO_SIDE, quality = 0.85): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  try {
    const size = fitWithin(bitmap.width, bitmap.height, max);
    if (size.w === bitmap.width && size.h === bitmap.height && file.size <= MAX_MEDIA_BYTES) return file;

    const surface = makeSurface(size.w, size.h);
    let type = mayBeClear(file.type) ? "image/webp" : "image/jpeg";
    surface.draw(bitmap, size.w, size.h, type === "image/jpeg" ? "#ffffff" : null);

    let best: Blob | null = null;
    for (const q of qualitySteps(quality)) {
      let blob = await surface.encode(type, q);
      // Some browsers cannot write WebP and hand back a PNG; flatten onto white and use JPEG then.
      if (blob && blob.type !== type && type === "image/webp") {
        type = "image/jpeg";
        surface.draw(bitmap, size.w, size.h, "#ffffff");
        blob = await surface.encode(type, q);
      }
      if (!blob) continue;
      if (!best || blob.size < best.size) best = blob;
      if (blob.size <= MAX_MEDIA_BYTES) return blob;
    }
    if (!best) throw new Error("The picture could not be written.");
    return best;
  } finally {
    bitmap.close();
  }
}
