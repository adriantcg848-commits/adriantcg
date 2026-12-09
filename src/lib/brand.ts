const rawPrimary = process.env.NEXT_PUBLIC_BRAND_PRIMARY;
const rawSecondary = process.env.NEXT_PUBLIC_BRAND_SECONDARY;

export const BRAND_PRIMARY = rawPrimary?.trim() || "KOI";
export const BRAND_SECONDARY =
  rawSecondary !== undefined
    ? rawSecondary.trim()
    : rawPrimary?.trim()
      ? ""
      : "Card Shop";

export const BRAND_FULL_NAME = [BRAND_PRIMARY, BRAND_SECONDARY]
  .filter(Boolean)
  .join(" ");

export const BRAND_FILE_PREFIX =
  BRAND_FULL_NAME.replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-+|-+$/g, "") ||
  "TCG-Shop";
