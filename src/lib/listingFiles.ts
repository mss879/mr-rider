import type { SupabaseClient } from "@supabase/supabase-js";
import { PHOTO_BUCKET, UPLOAD_BUCKET } from "@/lib/listings";

/* Photos and proof files for member listings. Browser only.

   Every photo is redrawn and saved again as a JPEG, twice: once on the
   seller's device before it is uploaded, and once on the admin's when the
   item is approved. The first keeps uploads small on a phone and removes the
   location a phone writes into a photo. The second is the one that protects
   visitors: a seller could bypass the form and upload anything at all under
   a .jpg name, but only pixels survive being redrawn, so only a real picture
   ever reaches the public bucket. */

const PHOTO_EDGE = 1600; // sharp on a full-width phone or half a desktop
const PROOF_EDGE = 2200; // small print on a receipt has to stay readable
const MAX_PDF_BYTES = 5 * 1024 * 1024; // the bucket's limit

/** Redraw an image as a JPEG no larger than `edge` on its longest side.
    Null when the browser cannot read it as a picture. */
export async function redrawJpeg(file: Blob, edge: number): Promise<Blob | null> {
  // Applies the rotation a phone stores beside the pixels.
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  try {
    const scale = Math.min(1, edge / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    // JPEG has no transparency; without this a cut-out PNG turns black.
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.84));
  } finally {
    bitmap.close();
  }
}

export type Uploaded = { path: string; error: null } | { path: null; error: string };

async function put(
  sb: SupabaseClient,
  bucket: string,
  path: string,
  body: Blob,
  contentType: string,
): Promise<Uploaded> {
  const { error } = await sb.storage
    .from(bucket)
    .upload(path, body, { contentType, cacheControl: "31536000", upsert: false });
  return error
    ? { path: null, error: "The upload did not go through. Check your connection and try again." }
    : { path, error: null };
}

/** A photo of the item, into the seller's own private folder. */
export async function uploadListingPhoto(
  sb: SupabaseClient,
  userId: string,
  file: File,
): Promise<Uploaded> {
  const jpeg = await redrawJpeg(file, PHOTO_EDGE);
  if (!jpeg) return { path: null, error: `${file.name}: this is not a photo we can read. Use JPEG or PNG.` };
  return put(sb, UPLOAD_BUCKET, `${userId}/${crypto.randomUUID()}.jpg`, jpeg, "image/jpeg");
}

/** A receipt, invoice or serial number: a photo, or a PDF. */
export async function uploadProofFile(
  sb: SupabaseClient,
  userId: string,
  file: File,
): Promise<Uploaded> {
  const head = new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const isPdf = String.fromCharCode(...head) === "%PDF-";
  if (isPdf) {
    if (file.size > MAX_PDF_BYTES) return { path: null, error: `${file.name}: PDFs can be up to 5 MB.` };
    return put(sb, UPLOAD_BUCKET, `${userId}/${crypto.randomUUID()}.pdf`, file, "application/pdf");
  }
  const jpeg = await redrawJpeg(file, PROOF_EDGE);
  if (!jpeg) return { path: null, error: `${file.name}: use a photo (JPEG or PNG) or a PDF.` };
  return put(sb, UPLOAD_BUCKET, `${userId}/${crypto.randomUUID()}.jpg`, jpeg, "image/jpeg");
}

/** Short-lived links to private files, in one request. Missing ones are "". */
export async function signUploads(
  sb: SupabaseClient,
  paths: string[],
  seconds = 900,
): Promise<Record<string, string>> {
  if (paths.length === 0) return {};
  const { data } = await sb.storage.from(UPLOAD_BUCKET).createSignedUrls(paths, seconds);
  return Object.fromEntries((data ?? []).map((d) => [d.path ?? "", d.signedUrl ?? ""]));
}

/** Best effort: a file left behind is untidy, never a reason to fail. */
export async function removeFiles(
  sb: SupabaseClient,
  bucket: typeof UPLOAD_BUCKET | typeof PHOTO_BUCKET,
  paths: string[],
): Promise<void> {
  if (paths.length === 0) return;
  await sb.storage.from(bucket).remove(paths).catch(() => null);
}

/** Admin, on approval: clean copies of the seller's photos in the public
    bucket, in the same order. All of them or none. */
export async function publishPhotos(
  sb: SupabaseClient,
  listingId: string,
  uploads: string[],
): Promise<{ photos: string[]; error: null } | { photos: null; error: string }> {
  const done = await Promise.all(
    uploads.map(async (path, i): Promise<Uploaded> => {
      const { data } = await sb.storage.from(UPLOAD_BUCKET).download(path);
      const jpeg = data ? await redrawJpeg(data, PHOTO_EDGE) : null;
      if (!jpeg) {
        return { path: null, error: `Photo ${i + 1} cannot be opened. Ask the seller to replace it.` };
      }
      return put(sb, PHOTO_BUCKET, `${listingId}/${crypto.randomUUID()}.jpg`, jpeg, "image/jpeg");
    }),
  );
  const failed = done.find((d) => d.error !== null);
  const photos = done.flatMap((d) => (d.path ? [d.path] : []));
  if (failed?.error) {
    await removeFiles(sb, PHOTO_BUCKET, photos);
    return { photos: null, error: failed.error };
  }
  return { photos, error: null };
}
