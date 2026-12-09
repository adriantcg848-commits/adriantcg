import { NextRequest, NextResponse } from "next/server";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const file = (searchParams.get("file") || "").trim();

  // Strictly allow only Bandai official One Piece card image filenames (e.g. ST21-014_p2.png)
  if (!/^[A-Za-z0-9_-]{3,40}\.(?:png|jpg|jpeg|webp)$/i.test(file)) {
    return new NextResponse("Invalid image file", { status: 400 });
  }

  const targetUrl = `https://www.onepiece-cardgame.com/images/cardlist/card/${file}`;
  try {
    const res = await fetch(targetUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        Referer: "https://www.onepiece-cardgame.com/cardlist/",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (!res.ok) {
      return new NextResponse("Image not found", { status: 404 });
    }
    const contentType = res.headers.get("content-type") || "image/png";
    const buffer = await res.arrayBuffer();
    return new NextResponse(buffer, {
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
      },
    });
  } catch {
    return new NextResponse("Failed to load image", { status: 502 });
  }
}
