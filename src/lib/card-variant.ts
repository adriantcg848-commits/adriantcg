export type CardVariant =
  | ""
  | "Holo"
  | "Non-Holo"
  | "Reverse Holo"
  | "1st Edition"
  | "1st Edition Holo"
  | "1st Edition Non-Holo"
  | "Unlimited"
  | "Unlimited Holo"
  | "Unlimited Non-Holo"
  | "Shadowless"
  | "Master Ball"
  | "Poké Ball"
  | "Cosmos Holo"
  | "Cracked Ice Holo"
  | "Shattered Holo"
  | "Confetti Holo"
  | "Crosshatch Holo"
  | "Water Web Holo"
  | "Mirror Holo"
  | "Tinsel Holo"
  | "Prerelease"
  | "Pokémon Center"
  | "Play! Pokémon"
  | "League"
  | "Deck Exclusive"
  | "Staff";

export const QUICK_VARIANT_OPTIONS: { id: CardVariant; label: string }[] = [
  { id: "", label: "Default" },
  { id: "Holo", label: "Holo" },
  { id: "Non-Holo", label: "Non-Holo" },
  { id: "Reverse Holo", label: "Reverse Holo" },
  { id: "1st Edition", label: "1st Edition" },
  { id: "Unlimited", label: "Unlimited" },
  { id: "Shadowless", label: "Shadowless" },
  { id: "Master Ball", label: "Master Ball" },
  { id: "Poké Ball", label: "Poké Ball" },
];

export const SPECIAL_FOIL_VARIANTS: CardVariant[] = [
  "Cosmos Holo",
  "Cracked Ice Holo",
  "Shattered Holo",
  "Confetti Holo",
  "Crosshatch Holo",
  "Water Web Holo",
  "Mirror Holo",
  "Tinsel Holo",
  "Prerelease",
  "Pokémon Center",
  "Play! Pokémon",
  "League",
  "Deck Exclusive",
  "Staff",
];

export function normalizeSubTypeToVariant(
  rawSubType: string,
  hasMultiplePrintings = true
): CardVariant {
  const s = (rawSubType || "").trim().toLowerCase().replace(/[_-]+/g, " ");
  if (!s) return "";

  if (s.includes("master ball")) return "Master Ball";
  if (s.includes("poke ball") || s.includes("poké ball")) return "Poké Ball";
  if (s.includes("shadowless")) return "Shadowless";
  if (s.includes("cracked ice")) return "Cracked Ice Holo";
  if (s.includes("shattered")) return "Shattered Holo";
  if (s.includes("confetti")) return "Confetti Holo";
  if (s.includes("crosshatch") || s.includes("cross hatch")) return "Crosshatch Holo";
  if (s.includes("water web")) return "Water Web Holo";
  if (s.includes("mirror holo")) return "Mirror Holo";
  if (s.includes("tinsel")) return "Tinsel Holo";
  if (s.includes("cosmos")) return "Cosmos Holo";
  if (s.includes("pokemon center") || s.includes("pokémon center")) return "Pokémon Center";
  if (s.includes("prerelease") || s.includes("pre release")) return "Prerelease";
  if (s.includes("play! pokemon") || s.includes("play pokemon") || s.includes("prize pack")) {
    return "Play! Pokémon";
  }
  if (s.includes("league")) return "League";
  if (s.includes("deck exclusive") || s.includes("theme deck")) return "Deck Exclusive";
  if (s.includes("staff")) return "Staff";

  if (s.includes("1st edition") || s.includes("1stedition") || s.includes("first edition")) {
    if (s.includes("holo")) return "1st Edition Holo";
    if (s.includes("normal") || s.includes("non holo")) return "1st Edition Non-Holo";
    return "1st Edition";
  }

  if (s.includes("unlimited")) {
    if (s.includes("holo")) return "Unlimited Holo";
    if (s.includes("normal") || s.includes("non holo")) return "Unlimited Non-Holo";
    return "Unlimited";
  }

  if (s.includes("reverse")) return "Reverse Holo";
  if (s.includes("non holo") || s === "normal") {
    return hasMultiplePrintings ? "Non-Holo" : "";
  }
  if (s.includes("holo")) {
    return hasMultiplePrintings ? "Holo" : "";
  }

  return "";
}

const PAREN_VARIANT_PATTERNS: [RegExp, CardVariant][] = [
  [/\(\s*1st\s*edition\s*holo(?:foil)?\s*\)/i, "1st Edition Holo"],
  [/\(\s*1st\s*edition\s*(?:non[\s-]*holo|normal)\s*\)/i, "1st Edition Non-Holo"],
  [/\(\s*(?:1st|first)\s*edition\s*\)/i, "1st Edition"],
  [/\(\s*unlimited\s*holo(?:foil)?\s*\)/i, "Unlimited Holo"],
  [/\(\s*unlimited\s*(?:non[\s-]*holo|normal)\s*\)/i, "Unlimited Non-Holo"],
  [/\(\s*unlimited\s*\)/i, "Unlimited"],
  [/\(\s*shadowless\s*\)/i, "Shadowless"],
  [/\(\s*master\s*ball(?:\s*(?:reverse\s*)?holo)?\s*\)/i, "Master Ball"],
  [/\(\s*pok[eé]\s*ball(?:\s*(?:reverse\s*)?holo)?\s*\)/i, "Poké Ball"],
  [/\(\s*cracked\s*ice(?:\s*holo(?:foil)?)?\s*\)/i, "Cracked Ice Holo"],
  [/\(\s*shattered(?:\s*glass)?\s*holo(?:foil)?\s*\)/i, "Shattered Holo"],
  [/\(\s*confetti\s*holo(?:foil)?\s*\)/i, "Confetti Holo"],
  [/\(\s*cross[\s-]*hatch(?:\s*holo(?:foil)?)?\s*\)/i, "Crosshatch Holo"],
  [/\(\s*water\s*web(?:\s*holo(?:foil)?)?\s*\)/i, "Water Web Holo"],
  [/\(\s*mirror\s*holo(?:foil)?\s*\)/i, "Mirror Holo"],
  [/\(\s*tinsel\s*holo(?:foil)?\s*\)/i, "Tinsel Holo"],
  [/\(\s*cosmos\s*holo(?:foil)?\s*\)/i, "Cosmos Holo"],
  [/\(\s*pok[eé]mon\s*center(?:\s*exclusive|\s*stamped)?\s*\)/i, "Pokémon Center"],
  [/\(\s*pre[\s-]*release(?:\s*promo|\s*stamped)?\s*\)/i, "Prerelease"],
  [/\(\s*play!?\s*pok[eé]mon(?:\s*stamped|\s*prize\s*pack)?\s*\)/i, "Play! Pokémon"],
  [/\(\s*(?:pok[eé]mon\s*)?league(?:\s*promo)?\s*\)/i, "League"],
  [/\(\s*(?:theme\s*)?deck\s*exclusive\s*\)/i, "Deck Exclusive"],
  [/\(\s*reverse\s*holo(?:foil)?\s*\)/i, "Reverse Holo"],
  [/\(\s*non[\s-]*holo\s*\)/i, "Non-Holo"],
  [/\(\s*holo(?:foil)?\s*\)/i, "Holo"],
  [/\(\s*staff(?:\s*promo|\s*stamped)?\s*\)/i, "Staff"],
];

export function extractVariantFromName(rawName: string): {
  cleanName: string;
  variant: CardVariant;
} {
  const name = (rawName || "").trim();
  for (const [rx, variant] of PAREN_VARIANT_PATTERNS) {
    if (rx.test(name)) {
      const cleanName = name.replace(rx, "").replace(/\s+/g, " ").trim();
      return { cleanName, variant };
    }
  }
  return { cleanName: name, variant: "" };
}

export function stripVariantSuffix(rawName: string): string {
  return extractVariantFromName(rawName).cleanName;
}

export function normalizeVariantKey(variant?: string): string {
  return (variant || "")
    .toLowerCase()
    .replace(/é/g, "e")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function detectVariantFromPriceChartingSlug(cardSlug: string): CardVariant {
  const s = (cardSlug || "").toLowerCase();
  if (s.includes("1st-edition") || s.includes("first-edition")) return "1st Edition";
  if (s.includes("shadowless")) return "Shadowless";
  if (s.includes("master-ball")) return "Master Ball";
  if (s.includes("poke-ball")) return "Poké Ball";
  if (s.includes("cracked-ice")) return "Cracked Ice Holo";
  if (s.includes("shattered-holo") || s.includes("shattered-glass")) return "Shattered Holo";
  if (s.includes("confetti-holo")) return "Confetti Holo";
  if (s.includes("crosshatch") || s.includes("cross-hatch")) return "Crosshatch Holo";
  if (s.includes("water-web")) return "Water Web Holo";
  if (s.includes("mirror-holo")) return "Mirror Holo";
  if (s.includes("tinsel-holo")) return "Tinsel Holo";
  if (s.includes("cosmos-holo") || /(?:^|-)cosmos(?:-|$)/.test(s)) return "Cosmos Holo";
  if (s.includes("pokemon-center")) return "Pokémon Center";
  if (s.includes("prerelease") || s.includes("pre-release")) return "Prerelease";
  if (s.includes("play-pokemon") || s.includes("prize-pack")) return "Play! Pokémon";
  if (s.includes("league")) return "League";
  if (s.includes("deck-exclusive") || s.includes("theme-deck")) return "Deck Exclusive";
  if (s.includes("reverse-holo")) return "Reverse Holo";
  if (s.includes("non-holo")) return "Non-Holo";
  if (s.includes("staff")) return "Staff";
  if (s.includes("unlimited")) return "Unlimited";
  if (/(?:^|-)holo(?:-|$)/.test(s)) return "Holo";
  return "";
}

export function getVariantBadgeClass(variant?: string): string {
  const v = (variant || "").toLowerCase();
  if (v.includes("1st edition")) return "bg-amber-100 text-amber-800 border-amber-200";
  if (v.includes("shadowless")) return "bg-indigo-100 text-indigo-800 border-indigo-200";
  if (v.includes("master ball")) return "bg-fuchsia-100 text-fuchsia-800 border-fuchsia-200";
  if (v.includes("poké ball") || v.includes("poke ball")) return "bg-rose-100 text-rose-800 border-rose-200";
  if (v.includes("cracked ice") || v.includes("shattered")) return "bg-cyan-100 text-cyan-800 border-cyan-200";
  if (v.includes("cosmos") || v.includes("confetti") || v.includes("tinsel") || v.includes("mirror")) {
    return "bg-violet-100 text-violet-800 border-violet-200";
  }
  if (v.includes("crosshatch") || v.includes("water web")) return "bg-teal-100 text-teal-800 border-teal-200";
  if (v.includes("pokémon center") || v.includes("pokemon center") || v.includes("prerelease") || v.includes("play!") || v.includes("league")) {
    return "bg-orange-100 text-orange-800 border-orange-200";
  }
  if (v.includes("deck exclusive")) return "bg-stone-100 text-stone-700 border-stone-200";
  if (v.includes("reverse")) return "bg-purple-100 text-purple-800 border-purple-200";
  if (v.includes("unlimited")) return "bg-emerald-100 text-emerald-800 border-emerald-200";
  if (v.includes("non-holo")) return "bg-slate-100 text-slate-700 border-slate-200";
  if (v.includes("holo")) return "bg-sky-100 text-sky-800 border-sky-200";
  if (v.includes("staff")) return "bg-orange-100 text-orange-800 border-orange-200";
  return "bg-slate-100 text-slate-600 border-slate-200";
}
