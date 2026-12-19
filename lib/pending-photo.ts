import { downscaleImage } from "@/lib/downscale";

/**
 * A photo picked on a product page ("Upload your photo", owner 4 Nov 2026)
 * travels to the studio in this tab's sessionStorage, so the customer doesn't
 * have to choose it twice. Shrunk first so it fits; dropped after 30 minutes.
 */
const KEY = "y3d-pending-photo";
const MAX_AGE_MS = 30 * 60_000;

type Pending = { dataUrl: string; name: string; type: string; at: number };

export async function savePendingPhoto(file: File): Promise<boolean> {
  try {
    const { blob, mediaType } = await downscaleImage(file, 1600, 0.85);
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const pending: Pending = { dataUrl, name: file.name || "photo.jpg", type: mediaType, at: Date.now() };
    window.sessionStorage.setItem(KEY, JSON.stringify(pending));
    return true;
  } catch {
    return false; // storage full or blocked: the customer picks the photo again in the studio
  }
}

/** The waiting photo as a File (and forget it), or null. */
export function takePendingPhoto(): File | null {
  try {
    const raw = window.sessionStorage.getItem(KEY);
    if (!raw) return null;
    window.sessionStorage.removeItem(KEY);
    const p = JSON.parse(raw) as Pending;
    if (Date.now() - p.at > MAX_AGE_MS || !p.dataUrl.startsWith("data:image/")) return null;
    const bin = atob(p.dataUrl.slice(p.dataUrl.indexOf(",") + 1));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], p.name, { type: p.type });
  } catch {
    return null;
  }
}
