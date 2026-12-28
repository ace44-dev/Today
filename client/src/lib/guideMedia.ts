import { assetUrl } from "../services/siteApi";

/** YouTube havolasidan video identifikatori (watch, youtu.be, shorts, embed, live); topilmasa null. Server bilan bir xil qoida. */
export function youtubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  const host = parsed.hostname.replace(/^www\.|^m\./, "").toLowerCase();
  let id: string | null = null;
  if (host === "youtu.be") id = parsed.pathname.slice(1).split("/")[0] || null;
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    if (parsed.pathname === "/watch") id = parsed.searchParams.get("v");
    else {
      const match = parsed.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/);
      id = match ? match[1] : null;
    }
  }
  return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
}

export type GuideVideo =
  | { kind: "youtube"; id: string; embed: string; thumb: string; watch: string }
  | { kind: "file"; src: string }
  | { kind: "link"; href: string };

/** Video manzilini ko'rsatish usuliga aylantiradi: YouTube ichida o'ynaydi, yuklangan fayl `<video>` bilan, boshqasi havola. */
export function guideVideo(url: string | null | undefined): GuideVideo | null {
  if (!url) return null;
  const id = youtubeId(url);
  if (id) {
    return {
      kind: "youtube",
      id,
      embed: `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1&playsinline=1`,
      thumb: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
      watch: `https://www.youtube.com/watch?v=${id}`,
    };
  }
  if (url.startsWith("/uploads/")) return { kind: "file", src: assetUrl(url) };
  return { kind: "link", href: url };
}

export const GUIDE_AUDIENCE_LABEL: Record<"all" | "probation" | "active", string> = {
  all: "Sinovdagi va işdagilar",
  probation: "Faqat sinovdagilar",
  active: "Faqat işdagilar",
};
