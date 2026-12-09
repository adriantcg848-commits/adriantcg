import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { detectCardLanguage, hasJapaneseChars } from "@/lib/card-lang";
import {
  extractVariantFromName,
  normalizeSubTypeToVariant,
  normalizeVariantKey,
  stripVariantSuffix,
} from "@/lib/card-variant";

export const dynamic = "force-dynamic";

const USD_TO_IDR = 16200;

export interface CatalogCard {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  tcg: "Pokémon" | "One Piece" | "Yu-Gi-Oh!";
  language: "EN" | "JP";
  lang: "EN" | "JP";
  set_name: string;
  set: string;
  card_number: string;
  number: string;
  variant?: string;
  rarity?: string;
  image_url: string;
  imageUrl: string;
  market_price_usd: number;
  rawPrice: number;
  source?: string;
  tcgcsv_category_id?: number;
}

// Comprehensive EN -> JP dictionary for Pokémon & Trainers
const EN_TO_JP_POKEMON: Record<string, string> = {
  pikachu: "ピカチュウ",
  charizard: "リザードン",
  charmander: "ヒトカゲ",
  charmeleon: "リザード",
  bulbasaur: "フシギダネ",
  ivysaur: "フシギソウ",
  venusaur: "フシギバナ",
  squirtle: "ゼニガメ",
  wartortle: "カメール",
  blastoise: "カメックス",
  psyduck: "コダック",
  golduck: "ゴルダック",
  gengar: "ゲンガー",
  haunter: "ゴースト",
  gastly: "ゴース",
  mew: "ミュウ",
  mewtwo: "ミュウツー",
  eevee: "イーブイ",
  umbreon: "ブラッキー",
  espeon: "エーフィ",
  sylveon: "ニンフィア",
  leafeon: "リーフィア",
  glaceon: "グレイシア",
  vaporeon: "シャワーズ",
  jolteon: "サンダース",
  flareon: "ブースター",
  rayquaza: "レックウザ",
  lugia: "ルギア",
  "ho-oh": "ホウオウ",
  giratina: "ギラティナ",
  dragonite: "カイリュー",
  gyarados: "ギャラドス",
  magikarp: "コイキング",
  snorlax: "カビゴン",
  lucario: "ルカリオ",
  greninja: "ゲッコウガ",
  gardevoir: "サーナイト",
  mimikyu: "ミミッキュ",
  alakazam: "フーディン",
  machamp: "カイリキー",
  arcanine: "ウインディ",
  zapdos: "サンダー",
  articuno: "フリーザー",
  moltres: "ファイヤー",
  suicune: "スイクン",
  entei: "エンテイ",
  raikou: "ライコウ",
  celebi: "セレビィ",
  tyranitar: "バンギラス",
  latias: "ラティアス",
  latios: "ラティオス",
  kyogre: "カイオーガ",
  groudon: "グラードン",
  deoxys: "デオキシス",
  dialga: "ディアルガ",
  palkia: "パルキア",
  arceus: "アルセウス",
  darkrai: "ダークライ",
  zekrom: "ゼクロム",
  reshiram: "レシラム",
  garchomp: "ガブリアス",
  blaziken: "バシャーモ",
  sceptile: "ジュカイン",
  swampert: "ラグラージ",
  jigglypuff: "プリン",
  meowth: "ニャース",
  slowpoke: "ヤドン",
  slowbro: "ヤドラン",
  lapras: "ラプラス",
  ditto: "メタモン",
  aerodactyl: "プテラ",
  scizor: "ハッサム",
  scyther: "ストライク",
  metagross: "メタグロス",
  salamence: "ボーマンダ",
  zoroark: "ゾロアーク",
  hydreigon: "サザンドラ",
  miraidon: "ミライドン",
  koraidon: "コライドン",
  ceruledge: "ソウブレイズ",
  ogerpon: "オーガポン",
  terapagos: "テラパゴス",
  roaringmoon: "トドロクツキ",
  "roaring moon": "トドロクツキ",
  "iron valiant": "テツノブジン",
  "iron hands": "テツノカイナ",
  "flutter mane": "ハバタクカミ",
  "chien-pao": "パオジアン",
  "chi-yu": "イーユイ",
  "ting-lu": "ディンルー",
  "wo-chien": "チオンジェン",
  dragapult: "ドラパルト",
  kingdra: "キングドラ",
  umbreonex: "ブラッキーex",
  lillie: "リーリエ",
  iono: "ナンジャモ",
  cynthia: "シロナ",
  marnie: "マリィ",
  erika: "エリカ",
  misty: "カスミ",
  sabrina: "ナツメ",
  red: "レッド",
  blue: "グリーン",
  giovanni: "サカキ",
  acerola: "アセロラ",
  rosa: "メイ",
  serena: "セレナ",
  irida: "カイ",
  adaman: "セキ",
  perrin: "サザレ",
  carmine: "ゼイユ",
  kieran: "スグリ",
};

const MODIFIER_WORDS = new Set([
  "mega",
  "dark",
  "light",
  "shining",
  "radiant",
  "alolan",
  "galarian",
  "hisuian",
  "paldean",
  "ex",
  "gx",
  "v",
  "vmax",
  "vstar",
  "prime",
  "break",
  "tag",
  "team",
  "star",
  "lv",
  "lvx",
  "delta",
  "species",
]);

function getSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, { auth: { persistSession: false } });
}

function normalizeText(str: string): string {
  return (str || "").toLowerCase().trim();
}

function normalizeGameParam(raw: string): "all" | "pokemon" | "onepiece" | "yugioh" {
  const g = normalizeText(raw).replace(/[^a-z]/g, "");
  if (g.includes("onepiece")) return "onepiece";
  if (g.includes("yugioh")) return "yugioh";
  if (g.includes("pokemon")) return "pokemon";
  return "all";
}

function gameToTcgLabel(game: "pokemon" | "onepiece" | "yugioh"): "Pokémon" | "One Piece" | "Yu-Gi-Oh!" {
  if (game === "onepiece") return "One Piece";
  if (game === "yugioh") return "Yu-Gi-Oh!";
  return "Pokémon";
}

function looksLikeJapanese(str: string): boolean {
  return hasJapaneseChars(str);
}

function upgradeImageUrl(rawUrl: string): string {
  const url = (rawUrl || "").trim();
  if (!url) return "";
  if (url.includes("tcgplayer-cdn.tcgplayer.com") && /_\d+w\.(jpg|jpeg|png|webp)$/i.test(url)) {
    return url.replace(/_\d+w\.(jpg|jpeg|png|webp)$/i, "_in_1000x1000.$1");
  }
  if (url.includes("assets.tcgdex.net")) {
    if (url.endsWith("/low.webp") || url.endsWith("/low.png")) {
      return url.replace(/\/low\.(webp|png)$/i, "/high.webp");
    }
    if (!/\.(webp|png|jpg|jpeg)$/i.test(url)) {
      return `${url.replace(/\/$/, "")}/high.webp`;
    }
  }
  if (url.includes("images.pokemontcg.io") && url.endsWith(".png") && !url.endsWith("_hires.png")) {
    return url.replace(/\.png$/i, "_hires.png");
  }
  if (
    url.includes("storage.googleapis.com/images.pricecharting.com/") &&
    /\/60\.(jpg|jpeg|png|webp)$/i.test(url)
  ) {
    return url.replace(/\/60\.(jpg|jpeg|png|webp)$/i, "/240.$1");
  }
  return url;
}

function normalizeNameForDedupe(rawName: string): string {
  return normalizeText(stripVariantSuffix(rawName))
    .replace(/[-–—]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSetForDedupe(setName: string): string {
  return normalizeText(setName)
    .replace(
      /^(?:xy|sm|bw|dp|pl|hgss|swsh|sv|me|s-p|sv-p|sm-p|xy-p|bw-p|m-p)[a-z0-9-]{0,6}\s*[:\-]\s*/i,
      ""
    )
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeNumberForDedupe(cardNumber: string): string {
  const raw = normalizeText(cardNumber).replace(/^#/, "");
  if (!raw) return "";
  const [left, right] = raw.split("/");
  const cleanLeft = (left || "").replace(/^0+/, "") || left || "";
  if (!right) return cleanLeft;
  const cleanRight = right.replace(/^0+/, "") || right;
  return `${cleanLeft}/${cleanRight}`;
}

function imageQualityScore(url: string): number {
  const u = (url || "").toLowerCase();
  if (!u) return 0;
  if (u.includes("images.pokemontcg.io")) return 3;
  if (u.includes("tcgplayer-cdn.tcgplayer.com") && u.includes("_in_1000x1000")) return 2;
  if (u.includes("assets.tcgdex.net") && u.includes("/high.")) return 2;
  return 1;
}

function pickBestImage(urlA: string, urlB: string): string {
  return imageQualityScore(urlB) > imageQualityScore(urlA) ? urlB : urlA || urlB;
}

async function translateSingleTokenToJp(token: string): Promise<string | null> {
  if (!token) return null;
  if (EN_TO_JP_POKEMON[token]) return EN_TO_JP_POKEMON[token];
  if (token.length >= 3) {
    try {
      const res = await fetch(
        `https://pokeapi.co/api/v2/pokemon-species/${encodeURIComponent(token)}`,
        { signal: AbortSignal.timeout(2500) }
      );
      if (res.ok) {
        const data = await res.json();
        const jpEntry = Array.isArray(data?.names)
          ? data.names.find(
              (n: { language?: { name?: string }; name?: string }) =>
                n?.language?.name === "ja-Hrkt" || n?.language?.name === "ja"
            )
          : null;
        if (jpEntry?.name) return String(jpEntry.name);
      }
    } catch {
      // ignore timeout
    }
  }
  return null;
}

async function resolveJapanesePokemonTokens(rawQuery: string): Promise<{
  jpTokens: string[];
  tokenJpMap: Map<string, string>;
}> {
  const cleanedTokens = normalizeText(rawQuery)
    .split(/\s+/)
    .map((t) => t.replace(/[^a-z0-9-]/g, ""))
    .filter((t) => t && !/^[0-9]+(\/[0-9a-z-]+)?$/i.test(t));

  const tokenJpMap = new Map<string, string>();
  if (cleanedTokens.length === 0) return { jpTokens: [], tokenJpMap };

  // 1. Check multi-word match first (e.g., "roaring moon", "iron valiant")
  const joinedFull = cleanedTokens.join(" ");
  if (EN_TO_JP_POKEMON[joinedFull]) {
    const jpVal = EN_TO_JP_POKEMON[joinedFull];
    for (const ct of cleanedTokens) tokenJpMap.set(ct, jpVal);
    return { jpTokens: [jpVal], tokenJpMap };
  }

  // 2. Translate core species/trainer tokens and map each back to its exact EN token
  const coreTokens = cleanedTokens
    .filter((t) => !MODIFIER_WORDS.has(t))
    .slice(0, 3);
  const targets = coreTokens.length > 0 ? coreTokens : [cleanedTokens[0]];

  const translatedPairs = await Promise.all(
    targets.map(async (tok) => [tok, await translateSingleTokenToJp(tok)] as const)
  );
  const jpTokens: string[] = [];
  for (const [tok, jp] of translatedPairs) {
    if (jp) {
      tokenJpMap.set(tok, jp);
      if (!jpTokens.includes(jp)) jpTokens.push(jp);
    }
  }
  return { jpTokens, tokenJpMap };
}

function makeCard(params: {
  id: string;
  name: string;
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  set_name: string;
  card_number: string;
  variant?: string;
  rarity?: string;
  image_url: string;
  market_price_usd: number;
  raw_price_idr?: number;
  source?: string;
  tcgcsv_category_id?: number;
}): CatalogCard {
  const usd = Number((params.market_price_usd || 0).toFixed(2));
  const idr =
    params.raw_price_idr && params.raw_price_idr > 0
      ? Math.round(params.raw_price_idr)
      : Math.round(usd * USD_TO_IDR);
  const hdImage = upgradeImageUrl(params.image_url);
  const parsed = extractVariantFromName(params.name);
  const finalVariant = params.variant || parsed.variant || "";
  const finalName = parsed.variant ? parsed.cleanName : params.name;

  return {
    id: params.id,
    name: finalName,
    game: params.game,
    tcg: gameToTcgLabel(params.game),
    language: params.language,
    lang: params.language,
    set_name: params.set_name || "Unknown Set",
    set: params.set_name || "Unknown Set",
    card_number: params.card_number || "",
    number: params.card_number || "",
    ...(finalVariant ? { variant: finalVariant } : {}),
    rarity: params.rarity || "",
    image_url: hdImage,
    imageUrl: hdImage,
    market_price_usd: usd,
    rawPrice: idr,
    source: params.source,
    ...(params.tcgcsv_category_id ? { tcgcsv_category_id: params.tcgcsv_category_id } : {}),
  };
}

function isNumericCardToken(token: string): boolean {
  return /^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(token);
}

function isAlphanumericCardCodeToken(token: string): boolean {
  return /^#?[a-z]{1,5}-?\d+[a-z0-9-]*$/i.test(token);
}

function normalizeCardCodeSegments(code: string): string {
  const base = normalizeText(code).replace(/^#/, "").split("/")[0];
  return base
    .split("-")
    .map((seg) => seg.replace(/^([a-z]*)0+(\d+)$/, "$1$2"))
    .join("-");
}

function buildFlexibleCodeLikePatterns(rawToken: string): string[] {
  const clean = normalizeText(rawToken).replace(/^#/, "").split("/")[0];
  if (!clean) return [];
  const patterns = new Set<string>([clean]);

  if (/^\d+$/.test(clean)) {
    const unpad = clean.replace(/^0+/, "") || clean;
    patterns.add(unpad);
    if (unpad.length < 3) patterns.add(unpad.padStart(3, "0"));
  } else {
    // e.g. "op5-119" -> "op%5%119", "st21-14" -> "st21%14", "p-43" -> "p%43"
    const dashMatch = clean.match(/^([a-z]+)0*(\d*)-0*(\d+)$/i);
    if (dashMatch) {
      const [, letters, setDigits, cardDigits] = dashMatch;
      const wildcard = setDigits
        ? `${letters}%${setDigits}%${cardDigits}`
        : `${letters}%${cardDigits}`;
      patterns.add(wildcard);
      if (cardDigits.length < 3) {
        const paddedCard = cardDigits.padStart(3, "0");
        patterns.add(
          setDigits ? `${letters}%${setDigits}-${paddedCard}` : `${letters}-${paddedCard}`
        );
      }
    } else {
      const compactMatch = clean.match(/^([a-z]+)0*(\d+)$/i);
      if (compactMatch) {
        const [, letters, digits] = compactMatch;
        patterns.add(`${letters}%${digits}`);
      }
    }
  }

  return Array.from(patterns).slice(0, 4);
}

function matchesSingleToken(
  card: CatalogCard,
  rawToken: string,
  tokenJpMap?: Map<string, string>
): boolean {
  const t = normalizeText(rawToken).replace(/^#/, "");
  if (!t) return true;

  const rawCardNum = normalizeText(card.card_number).replace(/^#/, "");
  const [rawLeft, rawRight] = rawCardNum.split("/");
  const cardNumLeft = (rawLeft || "").replace(/^0+/, "") || rawLeft || "";
  const cardNumRight = (rawRight || "").replace(/^0+/, "").replace(/-/g, "");

  // 1. Fraction card number token (e.g. "41/147", "041/147", "227/s-p") -> BOTH numerator & denominator must match!
  if (/^0*\d+\/[a-z0-9-]+$/i.test(t)) {
    const [tLeft, tRight] = t.split("/");
    const cleanTLeft = (tLeft || "").replace(/^0+/, "") || tLeft;
    const cleanTRight = (tRight || "").replace(/^0+/, "").replace(/-/g, "");
    return cardNumLeft === cleanTLeft && cardNumRight === cleanTRight;
  }

  // 2. Pure numeric token (e.g. "41", "014", "119", "151"):
  //    - Exact Pokémon-style numerator ("041/147" -> "41")
  //    - Trailing card number after "-" in One Piece / Yu-Gi-Oh! / Promo codes ("ST21-014" -> "14", "OP05-119" -> "119", "P-043" -> "43")
  //    - Standalone number in set_name (e.g. "151")
  if (/^\d+$/.test(t)) {
    const targetNum = t.replace(/^0+/, "") || t;
    if (cardNumLeft === targetNum) return true;
    const baseNumPart = rawLeft || rawCardNum;
    if (baseNumPart.includes("-")) {
      const dashParts = baseNumPart.split("-");
      const lastSeg = dashParts[dashParts.length - 1] || "";
      const trailingDigits = lastSeg.match(/^(?:en|jp|kr|fr|de|it|sp|pt)?0*(\d+)$/i)?.[1];
      if (trailingDigits && trailingDigits === targetNum) return true;
    }
    const escapedTarget = targetNum.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const setNumRx = new RegExp(`(?:^|[^0-9])0*${escapedTarget}(?![0-9])`, "i");
    if (setNumRx.test(card.set_name)) return true;
    return false;
  }

  // 3. Alphanumeric card code token (e.g. "sm241", "op05-119", "op5-119", "st21-014", "st21-14", "p-043", "p43", "sv4a", "h29")
  if (/^[a-z]{1,5}-?\d+[a-z0-9-]*$/i.test(t)) {
    const normT = normalizeCardCodeSegments(t);
    const normCardNum = normalizeCardCodeSegments(rawCardNum);
    if (normCardNum === normT) return true;

    const compactT = normT.replace(/-/g, "");
    const compactCardNum = normCardNum.replace(/-/g, "");
    if (compactCardNum === compactT || compactCardNum.startsWith(`${compactT}/`)) return true;

    const rawCompactT = t.replace(/-/g, "");
    const rawCompactCardNum = rawCardNum.replace(/-/g, "");
    if (rawCompactCardNum === rawCompactT || rawCompactCardNum.startsWith(`${rawCompactT}/`)) {
      return true;
    }

    const escapedT = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const codeRx = new RegExp(`(?:^|[^a-z0-9])${escapedT}(?![a-z0-9])`, "i");
    return (
      codeRx.test(card.card_number) ||
      codeRx.test(card.set_name) ||
      codeRx.test(card.name)
    );
  }

  // 4. Text / word token (e.g. "umbreon", "aquapolis", "magazine", "ex", "reverse", "holo", "1st")
  const jpWord = tokenJpMap?.get(t);
  if (jpWord && card.name.includes(jpWord)) return true;

  const haystack = normalizeText(
    `${card.name} ${card.variant || ""} ${card.set_name} ${card.card_number} ${card.game} ${card.tcg} ${card.language}`
  );
  const escapedT = t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (t.length <= 2) {
    const shortWordRx = new RegExp(`(?:^|[^a-z0-9])${escapedT}(?![a-z0-9])`, "i");
    return shortWordRx.test(haystack);
  }

  return haystack.includes(t);
}

function matchesAllTokens(
  card: CatalogCard,
  tokens: string[],
  tokenJpMap?: Map<string, string>
): boolean {
  return tokens.every((t) => matchesSingleToken(card, t, tokenJpMap));
}

async function searchSupabase(
  q: string,
  game: string,
  lang: string,
  jpTranslatedTokens: string[],
  tokenJpMap: Map<string, string>
): Promise<CatalogCard[]> {
  const supabase = getSupabase();
  if (!supabase) return [];

  try {
    const tokens = normalizeText(q)
      .split(/\s+/)
      .filter((t) => t.length > 0);
    if (tokens.length === 0) return [];

    const safeTokens = tokens
      .map((t) => t.replace(/[%_,()]/g, ""))
      .filter((t) => t.length > 0);
    if (safeTokens.length === 0) return [];

    const nameTokens = safeTokens.filter(
      (t) => !isNumericCardToken(t) && !isAlphanumericCardCodeToken(t)
    );
    const numTokens = safeTokens.filter(
      (t) => isNumericCardToken(t) || isAlphanumericCardCodeToken(t)
    );

    // Pick the rarest/longest non-modifier token as primary for single-token OR query
    const primaryToken =
      [...safeTokens]
        .filter((t) => !MODIFIER_WORDS.has(t) && t.length >= 2)
        .sort((a, b) => b.length - a.length)[0] || safeTokens[0];
    const cleanPrimary = primaryToken.replace(/^#/, "");

    const orClauses: string[] = [
      `name.ilike.%${cleanPrimary}%`,
      `set_name.ilike.%${cleanPrimary}%`,
      `card_number.ilike.%${cleanPrimary.split("/")[0]}%`,
    ];
    for (const pat of buildFlexibleCodeLikePatterns(cleanPrimary)) {
      const clause = `card_number.ilike.%${pat}%`;
      if (!orClauses.includes(clause)) orClauses.push(clause);
    }
    if (jpTranslatedTokens[0]) {
      orClauses.push(`name.ilike.%${jpTranslatedTokens[0]}%`);
    }

    const applyGameAndCategory = (
      baseQ: ReturnType<ReturnType<typeof supabase.from>["select"]>,
      categoryMode: "all" | "jp85" | "non_jp85"
    ) => {
      let query = baseQ;
      if (game && game !== "all") {
        const dbGamePattern =
          game === "onepiece"
            ? "%one%piece%"
            : game === "yugioh"
            ? "%yu%gi%oh%"
            : `%${game}%`;
        query = query.ilike("game", dbGamePattern);
      }
      if (categoryMode === "jp85") {
        query = query.eq("tcgcsv_category_id", 85);
      } else if (categoryMode === "non_jp85") {
        query = query.neq("tcgcsv_category_id", 85);
      }
      return query;
    };

    const buildOrQuery = (categoryMode: "all" | "jp85" | "non_jp85", limitCount: number) => {
      let query = applyGameAndCategory(
        supabase.from("catalog_cards").select("*").limit(limitCount),
        categoryMode
      );
      query = query.or(orClauses.join(","));
      // Prioritize cards that have real market prices so priced TCGCSV cards appear inside the limit!
      query = query.order("market_price_idr", { ascending: false, nullsFirst: false });
      return query;
    };

    // Dedicated multi-token AND query: e.g. "pikachu zekrom" chains name.ilike.%pikachu% AND name.ilike.%zekrom%
    const buildMultiTokenNameQuery = (
      categoryMode: "all" | "jp85" | "non_jp85",
      limitCount: number
    ) => {
      let query = applyGameAndCategory(
        supabase.from("catalog_cards").select("*").limit(limitCount),
        categoryMode
      );
      for (const nt of nameTokens.slice(0, 4)) {
        query = query.ilike("name", `%${nt}%`);
      }
      for (const numT of numTokens.slice(0, 2)) {
        const patterns = buildFlexibleCodeLikePatterns(numT);
        const clauses = patterns.flatMap((p) => [
          `card_number.ilike.%${p}%`,
          `set_name.ilike.%${p}%`,
          ...(isAlphanumericCardCodeToken(numT) ? [`name.ilike.%${p}%`] : []),
        ]);
        if (clauses.length > 0) {
          query = query.or(Array.from(new Set(clauses)).join(","));
        }
      }
      query = query.order("market_price_idr", { ascending: false, nullsFirst: false });
      return query;
    };

    // Dedicated Name + Set query: e.g. "umbreon aquapolis" -> name.ilike.%umbreon% AND set_name.ilike.%aquapolis%
    // (and reversed "aquapolis umbreon" -> set_name.ilike.%aquapolis% AND name.ilike.%umbreon%)
    const buildNameSetSplitQueries = (
      categoryMode: "all" | "jp85" | "non_jp85",
      limitCount: number
    ) => {
      if (nameTokens.length < 2) return [];
      const first = nameTokens[0];
      const rest = nameTokens.slice(1, 3);
      const last = nameTokens[nameTokens.length - 1];
      const beforeLast = nameTokens.slice(0, -1).slice(0, 2);

      const q1 = applyGameAndCategory(
        supabase.from("catalog_cards").select("*").limit(limitCount),
        categoryMode
      ).ilike("name", `%${first}%`);
      let q1Final = q1;
      for (const r of rest) q1Final = q1Final.ilike("set_name", `%${r}%`);
      for (const numT of numTokens.slice(0, 1)) {
        const pats = buildFlexibleCodeLikePatterns(numT);
        if (pats.length > 0) {
          q1Final = q1Final.or(pats.map((p) => `card_number.ilike.%${p}%`).join(","));
        }
      }
      q1Final = q1Final.order("market_price_idr", { ascending: false, nullsFirst: false });

      let q2Final = applyGameAndCategory(
        supabase.from("catalog_cards").select("*").limit(limitCount),
        categoryMode
      ).ilike("name", `%${last}%`);
      for (const b of beforeLast) q2Final = q2Final.ilike("set_name", `%${b}%`);
      for (const numT of numTokens.slice(0, 1)) {
        const pats = buildFlexibleCodeLikePatterns(numT);
        if (pats.length > 0) {
          q2Final = q2Final.or(pats.map((p) => `card_number.ilike.%${p}%`).join(","));
        }
      }
      q2Final = q2Final.order("market_price_idr", { ascending: false, nullsFirst: false });

      return [q1Final, q2Final];
    };

    const queries: ReturnType<typeof buildOrQuery>[] = [];
    const wantPokemon = !game || game === "all" || game === "pokemon";
    const isMultiToken = nameTokens.length >= 2 || (nameTokens.length >= 1 && numTokens.length >= 1);

    if (lang === "jp") {
      if (wantPokemon) {
        if (isMultiToken) {
          queries.push(buildMultiTokenNameQuery("jp85", 160));
          queries.push(...buildNameSetSplitQueries("jp85", 120));
        }
        queries.push(buildOrQuery("jp85", 200));
      }
      if (isMultiToken) {
        queries.push(buildMultiTokenNameQuery("all", 100));
        queries.push(...buildNameSetSplitQueries("all", 100));
      }
      queries.push(buildOrQuery("all", 120));
    } else if (lang === "en") {
      const mode = wantPokemon ? "non_jp85" : "all";
      if (isMultiToken) {
        queries.push(buildMultiTokenNameQuery(mode, 160));
        queries.push(...buildNameSetSplitQueries(mode, 120));
      }
      queries.push(buildOrQuery(mode, 200));
    } else {
      if (isMultiToken) {
        queries.push(buildMultiTokenNameQuery("non_jp85", 120));
        queries.push(...buildNameSetSplitQueries("non_jp85", 120));
        if (wantPokemon) {
          queries.push(buildMultiTokenNameQuery("jp85", 120));
          queries.push(...buildNameSetSplitQueries("jp85", 100));
        }
      }
      queries.push(buildOrQuery("non_jp85", 160));
      if (wantPokemon) {
        queries.push(buildOrQuery("jp85", 160));
      }
    }

    const queryResults = await Promise.allSettled(queries);
    const allRows: Record<string, unknown>[] = [];
    const seenRowIds = new Set<string>();

    for (const qr of queryResults) {
      if (qr.status !== "fulfilled" || qr.value.error || !Array.isArray(qr.value.data)) continue;
      for (const row of qr.value.data as Record<string, unknown>[]) {
        const key = String(
          row.id || `${row.tcgcsv_category_id || ""}-${row.tcgcsv_product_id || ""}-${row.name || ""}`
        );
        if (seenRowIds.has(key)) continue;
        seenRowIds.add(key);
        allRows.push(row);
      }
    }

    if (allRows.length === 0) return [];

    const mapped: CatalogCard[] = allRows.map((row: Record<string, unknown>) => {
      const rawGame = normalizeText(String(row.game || row.tcg || "pokemon"));
      const normalizedGame: "pokemon" | "onepiece" | "yugioh" =
        rawGame.includes("one")
          ? "onepiece"
          : rawGame.includes("yu")
          ? "yugioh"
          : "pokemon";

      const rawName = String(row.name || "");
      const rawSet = String(row.set_name || row.set || "");
      const catId = Number(row.tcgcsv_category_id || 0);
      let detectedLang = detectCardLanguage({
        lang: row.lang,
        language: row.language,
        name: rawName,
        set_name: rawSet,
        card_number: row.card_number || row.number,
        id: row.id,
        image_url: row.image_url || row.imageUrl,
        tcgcsv_category_id: catId,
      });

      // One Piece (cat 68) and Yu-Gi-Oh! (cat 2) share one TCGCSV catalog without a separate JP category ID;
      // when user explicitly filters Japanese (JP), expose their JP/OCG edition so they appear & price via JP markets
      let finalSet = rawSet || "Unknown Set";
      let finalId = String(row.id || `${normalizedGame}-${catId || "db"}-${rawName}-${row.card_number}`);
      if (lang === "jp" && (normalizedGame === "onepiece" || normalizedGame === "yugioh") && detectedLang !== "JP") {
        detectedLang = "JP";
        const suffix = normalizedGame === "yugioh" ? " (OCG JP)" : " (JP)";
        if (!/\(jp\)|\(ocg jp\)/i.test(finalSet)) {
          finalSet = `${finalSet}${suffix}`;
        }
        finalId = `${finalId}-jp`;
      }

      const priceIdr = Number(row.market_price_idr || row.raw_price || row.rawPrice || 0);
      const priceUsd =
        Number(row.market_price_usd) ||
        (priceIdr > 0 ? priceIdr / USD_TO_IDR : 0) ||
        0;

      return makeCard({
        id: finalId,
        name: rawName,
        game: normalizedGame,
        language: detectedLang,
        set_name: finalSet,
        card_number: String(row.card_number || row.number || ""),
        rarity: String(row.rarity || ""),
        image_url: String(row.image_url || row.imageUrl || ""),
        market_price_usd: priceUsd,
        raw_price_idr: priceIdr,
        source: "supabase",
        tcgcsv_category_id: catId || undefined,
      });
    });

    return mapped.filter((c) => {
      if (game && game !== "all" && c.game !== game) return false;
      if (lang && lang !== "all" && c.language !== lang.toUpperCase()) return false;
      return matchesAllTokens(c, tokens, tokenJpMap);
    });
  } catch {
    return [];
  }
}

async function searchTCGdex(
  q: string,
  langCode: "en" | "ja",
  jpTranslatedTokens: string[],
  tokenJpMap: Map<string, string>
): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const queryTokens = normalizeText(trimmed).split(/\s+/).filter(Boolean);
    const isNumberQuery = /^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(trimmed);
    const localNum = trimmed.replace(/^#/, "").split("/")[0].replace(/^0+/, "") || trimmed;

    const endpoints: string[] = [];
    if (isNumberQuery) {
      endpoints.push(
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(trimmed.replace(/^#/, ""))}`,
        `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum)}`
      );
      if (localNum.length < 3) {
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(localNum.padStart(3, "0"))}`
        );
      }
    } else {
      const tokens = trimmed.split(/\s+/);
      const textTokens = tokens.filter((t) => !/^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(t));
      const namePart = textTokens.join(" ");
      const numPart = tokens.find((t) => /^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(t));

      if (langCode === "ja") {
        // For multi-token queries (e.g. "pikachu zekrom" -> ["ピカチュウ", "ゼクロム"]),
        // query with the rarer 2nd token too; final filter enforces ALL query tokens!
        if (looksLikeJapanese(namePart)) {
          endpoints.push(
            `https://api.tcgdex.net/v2/ja/cards?name=${encodeURIComponent(namePart)}`
          );
        } else if (jpTranslatedTokens.length > 0) {
          const queryTok =
            jpTranslatedTokens.length >= 2
              ? jpTranslatedTokens[jpTranslatedTokens.length - 1]
              : jpTranslatedTokens[0];
          endpoints.push(
            `https://api.tcgdex.net/v2/ja/cards?name=${encodeURIComponent(queryTok)}`
          );
        }
      } else if (namePart) {
        endpoints.push(
          `https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(namePart)}`
        );
        // Also query first text token so "umbreon aquapolis" still fetches Umbreon cards for filtering
        if (textTokens.length >= 2 && textTokens[0].length >= 3) {
          endpoints.push(
            `https://api.tcgdex.net/v2/en/cards?name=${encodeURIComponent(textTokens[0])}`
          );
        }
      }

      if (numPart && textTokens.length === 0) {
        const cleanNum = numPart.replace(/^#/, "").split("/")[0];
        endpoints.push(
          `https://api.tcgdex.net/v2/${langCode}/cards?localId=${encodeURIComponent(cleanNum)}`
        );
      }
    }

    if (endpoints.length === 0) return [];

    const responses = await Promise.allSettled(
      endpoints.map((url) =>
        fetch(url, {
          headers: { "User-Agent": "KOICardShop/3.1" },
          signal: AbortSignal.timeout(6500),
        }).then((r) => (r.ok ? r.json() : []))
      )
    );

    const seen = new Set<string>();
    let results: CatalogCard[] = [];

    for (const res of responses) {
      if (res.status !== "fulfilled" || !Array.isArray(res.value)) continue;
      for (const item of res.value.slice(0, 100)) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);

        const setPrefix = String(item.id).split("-")[0] || "Pokémon";
        const imageBase = item.image ? `${item.image}/high.webp` : "";

        results.push(
          makeCard({
            id: `tcgdex-${langCode}-${item.id}`,
            name: String(item.name || "Unknown Card"),
            game: "pokemon",
            language: langCode === "ja" ? "JP" : "EN",
            set_name:
              langCode === "ja"
                ? `${setPrefix.toUpperCase()} (JP)`
                : setPrefix.toUpperCase(),
            card_number: String(item.localId || ""),
            image_url: imageBase,
            market_price_usd: 0,
            source: `tcgdex-${langCode}`,
          })
        );
      }
    }

    // Strictly require ALL query tokens to match (prevents "umbreon aquapolis" returning random JP sets
    // and prevents "umbreon 41" returning Sandslash #41 / Parasect #41!)
    results = results.filter((c) => matchesAllTokens(c, queryTokens, tokenJpMap));
    return results;
  } catch {
    return [];
  }
}

async function searchPokemonTCGEn(q: string): Promise<CatalogCard[]> {
  try {
    const trimmed = q.trim();
    const isNumberOnly = /^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(trimmed);
    const numOnly = trimmed.replace(/^#/, "").split("/")[0];
    const unpaddedNum = numOnly.replace(/^0+/, "") || numOnly;

    let lucene = "";
    if (isNumberOnly) {
      const variants = Array.from(
        new Set([numOnly, unpaddedNum, unpaddedNum.padStart(3, "0")])
      );
      lucene = variants.map((v) => `number:${v}`).join(" OR ");
    } else {
      const tokens = trimmed.split(/\s+/).filter(Boolean);
      const numTokens = tokens.filter((t) => /^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(t));
      const textTokens = tokens.filter((t) => !/^#?[0-9]+(\/[0-9a-z-]+)?$/i.test(t));
      const parts: string[] = [];

      // Each text token can match either card name OR set name (e.g. "umbreon aquapolis" -> name:umbreon AND set.name:aquapolis!)
      for (const tok of textTokens.slice(0, 4)) {
        const cleanTok = tok.replace(/[^a-zA-Z0-9-]/g, "");
        if (!cleanTok) continue;
        parts.push(`(name:*${cleanTok}* OR set.name:*${cleanTok}*)`);
      }
      for (const nt of numTokens.slice(0, 2)) {
        const cleanN = nt.replace(/^#/, "");
        const left = cleanN.split("/")[0];
        const unpad = left.replace(/^0+/, "") || left;
        const numChoices = Array.from(new Set([left, unpad, unpad.padStart(3, "0")]))
          .map((v) => `number:${v}`);
        if (!cleanN.includes("/")) {
          numChoices.push(`set.name:*${unpad}*`);
        }
        parts.push(`(${numChoices.join(" OR ")})`);
      }
      lucene = parts.join(" ");
    }

    if (!lucene) return [];

    const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(
      lucene
    )}&pageSize=60&orderBy=-set.releaseDate`;

    const headers: Record<string, string> = { "User-Agent": "KOICardShop/3.1" };
    if (process.env.POKEMONTCG_API_KEY) {
      headers["X-Api-Key"] = process.env.POKEMONTCG_API_KEY;
    }

    const res = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(8500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.flatMap((c: Record<string, unknown>) => {
      const setObj = (c.set as Record<string, unknown>) || {};
      const images = (c.images as Record<string, string>) || {};
      const tcgp = (c.tcgplayer as Record<string, unknown>) || {};
      const prices = (tcgp.prices as Record<string, Record<string, number>>) || {};
      const cm = (c.cardmarket as Record<string, unknown>) || {};
      const cmPrices = (cm.prices as Record<string, number>) || {};

      const total = setObj.printedTotal ? `/${setObj.printedTotal}` : "";
      const cardNumber = `${String(c.number || "")}${total}`;
      const baseFields = {
        name: String(c.name || ""),
        game: "pokemon" as const,
        language: "EN" as const,
        set_name: String(setObj.name || "Pokémon"),
        card_number: cardNumber,
        rarity: String(c.rarity || ""),
        image_url: images.large || images.small || "",
        source: "pokemontcg",
      };

      // Extract ALL distinct printing variants from tcgplayer.prices
      // (e.g. normal, holofoil, reverseHolofoil, 1stEditionHolofoil, 1stEditionNormal, unlimitedHolofoil)
      const bucketKeys = Object.keys(prices).filter((k) => {
        const b = prices[k];
        return b && Number(b.market || b.mid || b.low || 0) > 0;
      });

      if (bucketKeys.length > 1) {
        const has1stHolo = bucketKeys.some((k) => /1stedition.*holo/i.test(k));
        const has1stNorm = bucketKeys.some((k) => /1stedition.*normal/i.test(k));
        const hasUnlHolo = bucketKeys.some((k) => /unlimited.*holo/i.test(k));
        const hasUnlNorm = bucketKeys.some((k) => /unlimited.*normal/i.test(k));

        const seenVariants = new Set<string>();
        const cardsOut: CatalogCard[] = [];

        for (const key of bucketKeys) {
          const b = prices[key];
          const market = Number(b.market || b.mid || b.low || 0);
          let variant = normalizeSubTypeToVariant(
            key.replace(/([a-z])([A-Z])/g, "$1 $2"),
            true
          );
          if (variant === "1st Edition Holo" && !has1stNorm) variant = "1st Edition";
          if (variant === "1st Edition Non-Holo" && !has1stHolo) variant = "1st Edition";
          if (variant === "Unlimited Holo" && !hasUnlNorm) variant = "Unlimited";
          if (variant === "Unlimited Non-Holo" && !hasUnlHolo) variant = "Unlimited";

          const vKey = normalizeVariantKey(variant) || key.toLowerCase();
          if (seenVariants.has(vKey)) continue;
          seenVariants.add(vKey);

          cardsOut.push(
            makeCard({
              ...baseFields,
              id: `ptcg-${String(c.id)}-${vKey}`,
              variant: variant || undefined,
              market_price_usd: market,
            })
          );
        }

        if (cardsOut.length > 0) return cardsOut;
      }

      const firstKey = bucketKeys[0];
      const firstPriceBucket =
        (firstKey ? prices[firstKey] : null) ||
        prices.holofoil ||
        prices.reverseHolofoil ||
        prices.normal ||
        Object.values(prices)[0];

      const market =
        firstPriceBucket?.market ||
        firstPriceBucket?.mid ||
        firstPriceBucket?.low ||
        cmPrices.trendPrice ||
        cmPrices.averageSellPrice ||
        0;

      const singleVariant = firstKey
        ? normalizeSubTypeToVariant(firstKey.replace(/([a-z])([A-Z])/g, "$1 $2"), false)
        : "";

      return [
        makeCard({
          ...baseFields,
          id: `ptcg-${String(c.id)}`,
          variant: singleVariant || undefined,
          market_price_usd: Number(market || 0),
        }),
      ];
    });
  } catch {
    return [];
  }
}

let onePieceCache: { data: Record<string, unknown>[]; fetchedAt: number } | null = null;
const ONEPIECE_CACHE_TTL_MS = 15 * 60 * 1000;

async function getOnePieceCatalog(): Promise<Record<string, unknown>[]> {
  if (onePieceCache && Date.now() - onePieceCache.fetchedAt < ONEPIECE_CACHE_TTL_MS) {
    return onePieceCache.data;
  }
  const endpoints = [
    "https://optcgapi.com/api/allSetCards/",
    "https://optcgapi.com/api/allSTCards/",
    "https://optcgapi.com/api/allPromos/",
  ];
  const results = await Promise.allSettled(
    endpoints.map((ep) =>
      fetch(ep, {
        headers: { "User-Agent": "KOICardShop/3.1" },
        signal: AbortSignal.timeout(6500),
      }).then((r) => (r.ok ? r.json() : []))
    )
  );
  const combined: Record<string, unknown>[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && Array.isArray(r.value)) {
      combined.push(...(r.value as Record<string, unknown>[]));
    }
  }
  if (combined.length > 0) {
    onePieceCache = { data: combined, fetchedAt: Date.now() };
  }
  return combined;
}

async function searchOnePiece(
  q: string,
  targetLang: "EN" | "JP" = "EN"
): Promise<CatalogCard[]> {
  if (q.trim().length < 2) return [];
  try {
    const list = await getOnePieceCatalog();
    if (!Array.isArray(list) || list.length === 0) return [];

    const tokens = normalizeText(q).split(/\s+/).filter(Boolean);
    const matched: CatalogCard[] = [];

    for (const item of list) {
      const baseSet = String(item.set_name || item.set_id || "One Piece");
      const setLabel =
        targetLang === "JP" && !/\(jp\)/i.test(baseSet)
          ? `${baseSet} (JP)`
          : baseSet;
      const card = makeCard({
        id: `op-${targetLang.toLowerCase()}-${item.card_set_id || item.card_image_id || Math.random()}`,
        name: String(item.card_name || ""),
        game: "onepiece",
        language: targetLang,
        set_name: setLabel,
        card_number: String(item.card_set_id || ""),
        rarity: String(item.rarity || ""),
        image_url: String(item.card_image || ""),
        market_price_usd: Number(item.market_price || 0),
        source: targetLang === "JP" ? "optcgapi-jp" : "optcgapi",
      });
      if (matchesAllTokens(card, tokens)) {
        matched.push(card);
        if (matched.length >= 80) break;
      }
    }
    return matched;
  } catch {
    return [];
  }
}

async function searchYugioh(
  q: string,
  targetLang: "EN" | "JP" = "EN"
): Promise<CatalogCard[]> {
  if (q.trim().length < 2) return [];
  try {
    const trimmed = q.trim();
    const isCode = /^[A-Za-z0-9]+-[A-Za-z0-9]+$/.test(trimmed);
    const url = isCode
      ? `https://db.ygoprodeck.com/api/v7/cardinfo.php?cardset=${encodeURIComponent(trimmed)}`
      : `https://db.ygoprodeck.com/api/v7/cardinfo.php?fname=${encodeURIComponent(trimmed)}&num=60&offset=0`;

    const res = await fetch(url, {
      headers: { "User-Agent": "KOICardShop/3.1" },
      signal: AbortSignal.timeout(6500),
    });
    if (!res.ok) return [];
    const json = await res.json();
    const list = Array.isArray(json?.data) ? json.data : [];

    return list.slice(0, 60).map((c: Record<string, unknown>) => {
      const sets = Array.isArray(c.card_sets) ? c.card_sets : [];
      const firstSet = (sets[0] as Record<string, string>) || {};
      const imgs = Array.isArray(c.card_images) ? c.card_images : [];
      const firstImg = (imgs[0] as Record<string, string>) || {};
      const prices = Array.isArray(c.card_prices) ? c.card_prices : [];
      const firstPrice = (prices[0] as Record<string, string>) || {};
      const market =
        Number(firstPrice.tcgplayer_price) ||
        Number(firstPrice.ebay_price) ||
        0;

      const baseSet = firstSet.set_name || "Yu-Gi-Oh!";
      const setLabel =
        targetLang === "JP" && !/\(ocg jp\)|\(jp\)/i.test(baseSet)
          ? `${baseSet} (OCG JP)`
          : baseSet;

      return makeCard({
        id: `ygo-${targetLang.toLowerCase()}-${String(c.id)}`,
        name: String(c.name || ""),
        game: "yugioh",
        language: targetLang,
        set_name: setLabel,
        card_number: firstSet.set_code || String(c.id || ""),
        rarity: firstSet.set_rarity || "",
        image_url: firstImg.image_url || firstImg.image_url_small || "",
        market_price_usd: market,
        source: targetLang === "JP" ? "ygoprodeck-jp" : "ygoprodeck",
      });
    });
  } catch {
    return [];
  }
}

const priceChartingCache = new Map<
  string,
  { data: CatalogCard[]; fetchedAt: number }
>();
const PRICECHARTING_CACHE_TTL_MS = 5 * 60 * 1000;

function decodeHtmlEntities(str: string): string {
  return (str || "")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stripHtmlTags(str: string): string {
  return decodeHtmlEntities((str || "").replace(/<[^>]+>/g, " "));
}

function classifyPriceChartingSetSlug(setSlug: string): {
  game: "pokemon" | "onepiece" | "yugioh";
  language: "EN" | "JP";
  fallbackSetName: string;
} | null {
  const slug = (setSlug || "").toLowerCase();
  let game: "pokemon" | "onepiece" | "yugioh" | null = null;
  if (slug.startsWith("one-piece-")) game = "onepiece";
  else if (slug.startsWith("pokemon-")) game = "pokemon";
  else if (slug.startsWith("yugioh-")) game = "yugioh";
  if (!game) return null;

  const isJp =
    slug.includes("-japanese-") ||
    slug.endsWith("-japanese") ||
    slug.includes("japanese-");

  const fallbackSetName = slug
    .split("-")
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");

  return { game, language: isJp ? "JP" : "EN", fallbackSetName };
}

function parsePriceChartingTitle(
  rawTitle: string,
  cardSlug: string
): { name: string; cardNumber: string } {
  let text = decodeHtmlEntities(rawTitle);
  let cardNumber = "";

  // 1. Extract explicit #cardNumber (e.g. "#ST21-014", "#227/S-P", "#OP05-119", "#4")
  const endHashMatch = text.match(/#([A-Za-z0-9][A-Za-z0-9./-]*)\s*$/);
  if (endHashMatch) {
    cardNumber = endHashMatch[1].trim();
    text = text.slice(0, endHashMatch.index).trim();
  } else {
    const anyHashMatch = text.match(/#([A-Za-z0-9][A-Za-z0-9/-]*)/);
    if (anyHashMatch) {
      cardNumber = anyHashMatch[1].trim();
      text = text.replace(anyHashMatch[0], " ").replace(/\s+/g, " ").trim();
    } else {
      const codeMatch = text.match(
        /\b((?:OP|ST|EB|PRB|P)[0-9]{0,2}-[0-9]{2,4}|[A-Z]{2,5}-(?:EN|JP)?[0-9]{2,4})\b/i
      );
      if (codeMatch) {
        cardNumber = codeMatch[1].toUpperCase();
        text = text.replace(codeMatch[0], " ").replace(/\s+/g, " ").trim();
      }
    }
  }

  // Fallback: extract One Piece / promo code from URL slug (e.g. "...-st21-014")
  if (!cardNumber && cardSlug) {
    const slugCode = cardSlug.match(
      /(?:^|-)((?:op|st|eb|prb|p)\d{0,2}-\d{2,4})(?:-|$)/i
    );
    if (slugCode) {
      cardNumber = slugCode[1].toUpperCase();
    }
  }

  // Convert "[Magazine Promo]" -> "(Magazine Promo)" so makeCard keeps promo labels
  // in card name while still extracting standard foil variants like "(Reverse Holo)"
  text = text
    .replace(/\[([^\]]+)\]/g, (_, inner) => {
      const clean = String(inner || "").trim();
      return clean ? ` (${clean})` : "";
    })
    .replace(/\s+/g, " ")
    .trim();

  return {
    name: text || decodeHtmlEntities(rawTitle),
    cardNumber,
  };
}

function normalizePriceChartingImage(rawUrl: string): string {
  const u = (rawUrl || "").trim();
  if (!u) return "";
  if (/pricecharting\.com\/images\/(ebay|tcgplayer|icon|logo|placeholder|no-image)/i.test(u)) {
    return "";
  }
  return u.startsWith("//") ? `https:${u}` : u;
}

async function searchPriceCharting(
  q: string,
  game: "all" | "pokemon" | "onepiece" | "yugioh",
  lang: string
): Promise<CatalogCard[]> {
  const trimmed = q.trim();
  if (trimmed.length < 3) return [];

  const qLower = normalizeText(trimmed);
  let pcQuery = trimmed;
  if (game === "onepiece" && !qLower.includes("one piece")) {
    pcQuery = `one piece ${trimmed}`;
  } else if (game === "pokemon" && !qLower.includes("pokemon") && !qLower.includes("pokémon")) {
    pcQuery = `pokemon ${trimmed}`;
  } else if (game === "yugioh" && !qLower.includes("yugioh") && !qLower.includes("yu-gi-oh")) {
    pcQuery = `yugioh ${trimmed}`;
  }
  if (lang === "jp" && !qLower.includes("japanese") && !/\bjp\b/i.test(qLower)) {
    pcQuery = `${pcQuery} japanese`;
  }

  const cacheKey = `${game}|${lang}|${normalizeText(pcQuery)}`;
  const cached = priceChartingCache.get(cacheKey);
  if (cached && Date.now() - cached.fetchedAt < PRICECHARTING_CACHE_TTL_MS) {
    return cached.data;
  }

  try {
    const searchUrl = `https://www.pricecharting.com/search-products?q=${encodeURIComponent(
      pcQuery
    )}&type=prices`;
    const res = await fetch(searchUrl, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
      },
      signal: AbortSignal.timeout(4500),
    });
    if (!res.ok) return [];
    const html = await res.text();
    if (!html) return [];

    const results: CatalogCard[] = [];
    const seenIds = new Set<string>();

    const pushParsedCard = (params: {
      href: string;
      rawTitle: string;
      rawSetName: string;
      rawImage: string;
      priceUsd: number;
    }) => {
      const cleanHref = decodeHtmlEntities(params.href);
      const afterGame = cleanHref.split("/game/")[1];
      if (!afterGame) return;
      const segments = afterGame.split(/[?#]/)[0].split("/").filter(Boolean);
      if (segments.length < 2) return;

      const setSlug = segments[0];
      const cardSlug = segments[segments.length - 1];
      const classified = classifyPriceChartingSetSlug(setSlug);
      if (!classified) return;

      if (game !== "all" && classified.game !== game) return;
      if (lang !== "all" && classified.language.toLowerCase() !== lang) return;

      const id = `pc-${classified.language.toLowerCase()}-${setSlug}-${cardSlug}`;
      if (seenIds.has(id)) return;
      seenIds.add(id);

      const { name, cardNumber } = parsePriceChartingTitle(params.rawTitle, cardSlug);
      if (!name) return;

      const setName = params.rawSetName || classified.fallbackSetName;
      results.push(
        makeCard({
          id,
          name,
          game: classified.game,
          language: classified.language,
          set_name: setName,
          card_number: cardNumber,
          image_url: normalizePriceChartingImage(params.rawImage),
          market_price_usd: params.priceUsd,
          source: "pricecharting",
        })
      );
    };

    // Case A: Direct redirect to a single product page
    if (html.includes('id="used_price"') && html.includes('id="product_name"')) {
      const canonM =
        html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) ||
        html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']+)["']/i);
      const h1M = html.match(/<h1[^>]*id=["']product_name["'][^>]*>([\s\S]*?)<\/h1>/i);
      if (canonM?.[1] && h1M?.[1]) {
        const setAnchorM = h1M[1].match(/<a[^>]*>([\s\S]*?)<\/a>/i);
        const rawSetName = setAnchorM ? stripHtmlTags(setAnchorM[1]) : "";
        const rawTitle = stripHtmlTags(h1M[1].replace(/<a[^>]*>[\s\S]*?<\/a>/gi, " "));
        const imgM =
          html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ||
          html.match(
            /(?:data-src|src)=["']((?:https?:)?\/\/storage\.googleapis\.com\/images\.pricecharting\.com\/[^"']+)["']/i
          );
        const priceM = html.match(
          /<td[^>]*id=["']used_price["'][^>]*>[\s\S]*?\$([\d,]+(?:\.\d{1,2})?)/i
        );
        const priceUsd = priceM ? Number(priceM[1].replace(/,/g, "")) || 0 : 0;

        pushParsedCard({
          href: canonM[1],
          rawTitle,
          rawSetName,
          rawImage: imgM?.[1] || "",
          priceUsd,
        });
      }
    } else {
      // Case B: Search results table (<tr id="product-..."> / <tr data-product="...">)
      const rowMatches = [
        ...html.matchAll(
          /<tr[^>]*(?:id=["']product-\d+["']|data-product=["']\d+["'])[^>]*>([\s\S]*?)<\/tr>/gi
        ),
      ];
      for (const rm of rowMatches.slice(0, 45)) {
        const rowHtml = rm[1] || "";
        const titleCellM = rowHtml.match(
          /<td[^>]*class=["'][^"']*title[^"']*["'][^>]*>([\s\S]*?)<\/td>/i
        );
        const titleSource = titleCellM ? titleCellM[1] : rowHtml;
        const linkM = titleSource.match(
          /<a[^>]+href=["']([^"']*\/game\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/i
        );
        if (!linkM) continue;

        const consoleCellM = rowHtml.match(
          /<td[^>]*class=["'][^"']*console[^"']*["'][^>]*>([\s\S]*?)<\/td>/i
        );
        const rawSetName = consoleCellM ? stripHtmlTags(consoleCellM[1]) : "";
        const imgM = rowHtml.match(
          /(?:data-src|data-original|src)=["']((?:https?:)?\/\/storage\.googleapis\.com\/images\.pricecharting\.com\/[^"']+)["']/i
        );
        const priceM =
          rowHtml.match(
            /<td[^>]*class=["'][^"']*used_price[^"']*["'][^>]*>[\s\S]*?\$([\d,]+(?:\.\d{1,2})?)/i
          ) || rowHtml.match(/class=["'][^"']*js-price[^"']*["'][^>]*>\s*\$([\d,]+(?:\.\d{1,2})?)/i);
        const priceUsd = priceM ? Number(priceM[1].replace(/,/g, "")) || 0 : 0;

        pushParsedCard({
          href: linkM[1],
          rawTitle: stripHtmlTags(linkM[2]),
          rawSetName,
          rawImage: imgM?.[1] || "",
          priceUsd,
        });
      }
    }

    if (priceChartingCache.size >= 80) {
      const oldestKey = priceChartingCache.keys().next().value;
      if (oldestKey) priceChartingCache.delete(oldestKey);
    }
    priceChartingCache.set(cacheKey, { data: results, fetchedAt: Date.now() });
    return results;
  } catch {
    return [];
  }
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const game = normalizeGameParam(searchParams.get("game") || "all");
  const lang = normalizeText(searchParams.get("lang") || "all");

  if (!q) {
    return NextResponse.json({ results: [], total: 0 });
  }

  const wantPokemon = game === "all" || game === "pokemon";
  const wantOnePiece = game === "all" || game === "onepiece";
  const wantYugioh = game === "all" || game === "yugioh";

  const wantEN = lang === "all" || lang === "en";
  const wantJP = lang === "all" || lang === "jp" || looksLikeJapanese(q);

  const queryTokens = normalizeText(q).split(/\s+/).filter(Boolean);
  const { jpTokens: jpTranslatedTokens, tokenJpMap } =
    wantPokemon && wantJP && !looksLikeJapanese(q)
      ? await resolveJapanesePokemonTokens(q)
      : { jpTokens: [] as string[], tokenJpMap: new Map<string, string>() };

  const tasks: Promise<CatalogCard[]>[] = [
    searchSupabase(q, game, lang, jpTranslatedTokens, tokenJpMap),
  ];

  if (wantPokemon) {
    if (wantEN) {
      tasks.push(searchPokemonTCGEn(q));
      tasks.push(searchTCGdex(q, "en", [], tokenJpMap));
    }
    if (wantJP) {
      tasks.push(searchTCGdex(q, "ja", jpTranslatedTokens, tokenJpMap));
    }
  }
  if (wantOnePiece) {
    if (wantEN) tasks.push(searchOnePiece(q, "EN"));
    if (lang === "jp") tasks.push(searchOnePiece(q, "JP"));
  }
  if (wantYugioh) {
    if (wantEN) tasks.push(searchYugioh(q, "EN"));
    if (lang === "jp") tasks.push(searchYugioh(q, "JP"));
  }
  if (q.length >= 3) {
    tasks.push(searchPriceCharting(q, game, lang));
  }

  const settled = await Promise.allSettled(tasks);
  const byKey = new Map<string, CatalogCard>();

  for (const s of settled) {
    if (s.status !== "fulfilled") continue;
    for (const card of s.value) {
      if (lang !== "all" && card.language.toLowerCase() !== lang) continue;
      if (game !== "all" && card.game !== game) continue;
      if (lang === "en" && looksLikeJapanese(card.name)) continue;
      // Universal strict query gate across ALL sources (Supabase, pokemontcg.io, TCGdex, One Piece, Yu-Gi-Oh!)
      if (!matchesAllTokens(card, queryTokens, tokenJpMap)) continue;

      const cleanNum = normalizeNumberForDedupe(card.card_number);
      const baseName = normalizeNameForDedupe(card.name);
      const cleanSet = normalizeSetForDedupe(card.set_name);
      const variantKey = normalizeVariantKey(card.variant);
      const dedupeKey = `${card.game}|${card.language}|${baseName}|${cleanNum}|${cleanSet}|${variantKey}`;

      const existing = byKey.get(dedupeKey);
      if (!existing) {
        byKey.set(dedupeKey, card);
      } else {
        const bestImg = pickBestImage(existing.image_url, card.image_url);
        if ((card.rawPrice || 0) > (existing.rawPrice || 0)) {
          byKey.set(dedupeKey, {
            ...card,
            image_url: bestImg,
            imageUrl: bestImg,
          });
        } else {
          byKey.set(dedupeKey, {
            ...existing,
            image_url: bestImg,
            imageUrl: bestImg,
          });
        }
      }
    }
  }

  // If the same card (game|lang|baseName|num|set) has explicit variant rows (e.g. Holo + Reverse Holo)
  // AND an older generic empty-variant row, hide the generic duplicate so search results stay crisp!
  const groupsWithExplicitVariant = new Set<string>();
  for (const card of byKey.values()) {
    if (card.variant) {
      const groupKey = `${card.game}|${card.language}|${normalizeNameForDedupe(
        card.name
      )}|${normalizeNumberForDedupe(card.card_number)}|${normalizeSetForDedupe(card.set_name)}`;
      groupsWithExplicitVariant.add(groupKey);
    }
  }

  const combined = Array.from(byKey.values()).filter((card) => {
    if (card.variant) return true;
    const groupKey = `${card.game}|${card.language}|${normalizeNameForDedupe(
      card.name
    )}|${normalizeNumberForDedupe(card.card_number)}|${normalizeSetForDedupe(card.set_name)}`;
    return !groupsWithExplicitVariant.has(groupKey);
  });
  const qLower = normalizeText(q);
  const textQueryTokens = queryTokens.filter(
    (t) => !isNumericCardToken(t) && !isAlphanumericCardCodeToken(t)
  );
  const numQueryTokens = queryTokens.filter(
    (t) => isNumericCardToken(t) || isAlphanumericCardCodeToken(t)
  );

  // Per-token word-start boundary check (matches "Monkey.D.Luffy" for "luffy" AND "Umbreon"+"Aquapolis"
  // across name + set_name, while still rejecting mid-word accidents like "Fluffy Berry" for "luffy"!)
  const isWordMatch = (c: CatalogCard) => {
    const combinedText = `${c.name} ${c.variant || ""} ${c.set_name} ${c.card_number}`;
    return textQueryTokens.every((tok) => {
      const jpWord = tokenJpMap.get(tok);
      if (jpWord && c.name.includes(jpWord)) return true;
      const esc = tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`(?:^|[\\s.\\-/(#])${esc}`, "i").test(combinedText);
    });
  };

  // If user searched "<pokemonName> <cardNumber>" (e.g. "umbreon 41") and there are cards whose NAME matches
  // the Pokemon token, exclude unrelated cards (e.g. Victini #041/040) that only happened to mention it in a deck/set name!
  let narrowed = combined;
  if (numQueryTokens.length > 0 && textQueryTokens.length === 1) {
    const nameTok = textQueryTokens[0];
    const jpWord = tokenJpMap.get(nameTok);
    const directNameMatches = combined.filter((c) => {
      const nLower = normalizeText(c.name);
      return nLower.includes(nameTok) || (jpWord ? c.name.includes(jpWord) : false);
    });
    if (directNameMatches.length > 0) {
      narrowed = directNameMatches;
    }
  }

  // If we have genuine word-boundary matches (e.g. "Monkey.D.Luffy"), exclude mid-word accidents (e.g. "Fluffy Berry")
  const wordMatches = narrowed.filter(isWordMatch);
  const candidateList = wordMatches.length > 0 ? wordMatches : narrowed;

  // If Supabase/TCGCSV already returned priced JP cards (RAW Rp... | PSA 10 Rp...),
  // hide priceless TCGdex-ja cards with no price ("Cek Median eBay") so JP search looks just as clean as English!
  const pricedSupabaseJpCount = candidateList.filter(
    (c) => c.language === "JP" && c.rawPrice > 0
  ).length;
  const finalList =
    pricedSupabaseJpCount >= 3
      ? candidateList.filter(
          (c) => !(c.source === "tcgdex-ja" && (!c.rawPrice || c.rawPrice <= 0))
        )
      : candidateList;

  finalList.sort((a, b) => {
    // Always prioritize cards with real catalog prices (RAW Rp... | PSA 10 Rp...) first!
    const aHasPrice = a.rawPrice > 0 ? 1 : 0;
    const bHasPrice = b.rawPrice > 0 ? 1 : 0;
    if (aHasPrice !== bHasPrice) return bHasPrice - aHasPrice;

    const aWord = isWordMatch(a) ? 1 : 0;
    const bWord = isWordMatch(b) ? 1 : 0;
    if (aWord !== bWord) return bWord - aWord;

    const aExact =
      normalizeText(a.name).startsWith(qLower) ||
      normalizeText(a.card_number).includes(qLower)
        ? 1
        : 0;
    const bExact =
      normalizeText(b.name).startsWith(qLower) ||
      normalizeText(b.card_number).includes(qLower)
        ? 1
        : 0;
    if (aExact !== bExact) return bExact - aExact;

    const aHasImg = a.image_url ? 1 : 0;
    const bHasImg = b.image_url ? 1 : 0;
    if (aHasImg !== bHasImg) return bHasImg - aHasImg;

    return (b.rawPrice || 0) - (a.rawPrice || 0);
  });

  const sliced = finalList.slice(0, 200);
  return NextResponse.json({
    results: sliced,
    total: finalList.length,
  });
}
