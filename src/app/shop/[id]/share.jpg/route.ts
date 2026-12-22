import { getProductPreview } from "@/lib/db";
import { MAX_IMAGE_BYTES } from "@/lib/images";
import { ownPhotoUrl, sharePhotoPath } from "@/lib/linkPreview";
import { SITE_OG_SIZE } from "@/lib/site";

/* The photo on a shared product link's card (src/lib/linkPreview.ts).

   The catalogue is stored as WebP in whatever shape the supplier shot it.
   Chat apps want a JPEG of 1200×630, and WhatsApp drops a heavy one, so the
   first photo is fitted whole onto a white card here.

   Public on purpose: it is the photo the open grids already show. Made once
   per photo, then kept by the CDN. */

const redirectTo = (location: string, cache: string) =>
  new Response(null, { status: 307, headers: { Location: location, "Cache-Control": cache } });

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  let id = (await params).id;
  try {
    id = decodeURIComponent(id);
  } catch {
    return new Response("Not found", { status: 404 });
  }

  const product = await getProductPreview(id);
  const photo = ownPhotoUrl(product?.image);
  if (!product?.image || !photo) {
    return new Response("Not found", { status: 404, headers: { "Cache-Control": "public, max-age=60" } });
  }

  /* Only the photo's own address makes an image. Anything else is pointed at
     it, so made-up ?v= values cannot keep the server converting photos. */
  const path = sharePhotoPath(product.id, product.image);
  if (new URL(request.url).searchParams.get("v") !== path.split("?v=")[1]) {
    return redirectTo(path, "public, max-age=60");
  }

  try {
    const res = await fetch(photo, {
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`photo answered ${res.status}`);
    if (Number(res.headers.get("content-length")) > MAX_IMAGE_BYTES) throw new Error("photo too large");
    const bytes = await res.arrayBuffer();
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error("photo too large");

    const { default: sharp } = await import("sharp");
    const jpeg = await sharp(bytes, { limitInputPixels: 50_000_000 })
      .rotate() // the way up the camera meant it
      .resize(SITE_OG_SIZE.width, SITE_OG_SIZE.height, { fit: "contain", background: "#ffffff" })
      .flatten({ background: "#ffffff" })
      .jpeg({ quality: 80 })
      .toBuffer();

    return new Response(new Uint8Array(jpeg), {
      headers: {
        "Content-Type": "image/jpeg",
        "Cache-Control": "public, max-age=86400",
        // A changed photo has a new address, so the CDN can keep this one.
        "Netlify-CDN-Cache-Control": "public, durable, max-age=31536000",
        "Netlify-Vary": "query=v",
      },
    });
  } catch (error) {
    // The original photo is a worse card than ours, and a better one than none.
    console.error(`[share] ${product.id}: ${error instanceof Error ? error.message : error}`);
    return redirectTo(photo, "no-store");
  }
}
