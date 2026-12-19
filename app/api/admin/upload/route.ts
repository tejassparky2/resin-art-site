import { isAdmin } from "@/lib/admin-auth";
import { saveFile, sniffImageType } from "@/lib/storage";

const MAX_BYTES = 8 * 1024 * 1024;

/** Product / gallery photo upload for the admin panel. With private=1: a customer's picture, never indexed. */
export async function POST(req: Request) {
  if (!(await isAdmin())) return Response.json({ error: "Not signed in" }, { status: 401 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return Response.json({ error: "No file provided" }, { status: 400 });
  if (file.size > MAX_BYTES) return Response.json({ error: "Image must be under 8 MB" }, { status: 413 });
  const data = Buffer.from(await file.arrayBuffer());
  const mediaType = sniffImageType(data);
  if (!mediaType) return Response.json({ error: "Please upload a JPEG, PNG or WebP image" }, { status: 415 });
  const url = await saveFile(data, mediaType, form?.get("private") === "1" ? "team" : "admin");
  return Response.json({ url });
}
