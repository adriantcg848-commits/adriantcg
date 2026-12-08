export type CashDirection = "NONE" | "CASH_IN" | "CASH_OUT";

export interface TradeGivenItem {
  cardId: string;
  cardName: string;
  set: string;
  tcg: string;
  cardType: string;
  condition: string;
  imageUrl: string;
  quantity: number;
  buyPrice: number;
  tradeValue: number;
  batchId?: string;
  productKey?: string;
}

export interface TradeReceivedItem {
  createdCardId: string;
  tcg: string;
  cardType: "RAW" | "SLAB" | "BOX" | "PACK";
  condition: string;
  name: string;
  set: string;
  number: string;
  lang: "EN" | "JP";
  imageUrl: string;
  quantity: number;
  buyPrice: number;
  targetPrice: number;
  tradeValue: number;
}

export interface TradeRecord {
  id: string;
  date: string;
  partner: string;
  note: string;
  givenItems: TradeGivenItem[];
  receivedItems: TradeReceivedItem[];
  cashDirection: CashDirection;
  cashAmount: number;
  totalGivenCost: number;
  totalGivenValue: number;
  totalReceivedValue: number;
  totalReceivedCost: number;
  netValueDiff: number;
  createdAt: string;
}

export interface TradeDraftReceivedInput {
  tempId: string;
  tcg: string;
  cardType: "RAW" | "SLAB" | "BOX" | "PACK";
  gradeCompany: string;
  gradeValue: string;
  name: string;
  set: string;
  number: string;
  lang: "EN" | "JP";
  imageUrl: string;
  quantity: number;
  tradeValue: number;
  targetPrice: number;
  manualBuyPrice: number | null;
}

export interface TradeSubmitPayload {
  date: string;
  partner: string;
  note: string;
  givenItems: TradeGivenItem[];
  receivedItems: Omit<TradeReceivedItem, "createdCardId">[];
  cashDirection: CashDirection;
  cashAmount: number;
}

export function formatTradeCondition(
  cardType: "RAW" | "SLAB" | "BOX" | "PACK",
  gradeCompany: string,
  gradeValue: string
): string {
  if (cardType === "SLAB") return `${gradeCompany || "PSA"} ${gradeValue || "10"}`;
  if (cardType === "BOX") return "Sealed Box";
  if (cardType === "PACK") return "Booster Pack";
  return "RAW";
}

/**
 * Proportionally allocates net cost basis across incoming trade items.
 * Net Cost Basis = max(0, totalGivenCost + cashOut - cashIn).
 * Items with manualBuyPrice keep their overridden unit cost; remaining basis is
 * split among auto-calculated items proportional to tradeValue (or targetPrice / qty).
 */
export function computeAutoUnitCosts(
  totalGivenCost: number,
  cashDirection: CashDirection,
  cashAmount: number,
  received: Pick<TradeDraftReceivedInput, "quantity" | "tradeValue" | "targetPrice" | "manualBuyPrice">[]
): number[] {
  if (received.length === 0) return [];
  const cashOut = cashDirection === "CASH_OUT" ? Math.max(0, cashAmount) : 0;
  const cashIn = cashDirection === "CASH_IN" ? Math.max(0, cashAmount) : 0;
  const totalBasis = Math.max(0, totalGivenCost + cashOut - cashIn);

  let manualTotal = 0;
  const autoIndices: number[] = [];
  received.forEach((item, idx) => {
    const qty = Math.max(1, Number(item.quantity || 1));
    if (item.manualBuyPrice !== null && item.manualBuyPrice >= 0) {
      manualTotal += item.manualBuyPrice * qty;
    } else {
      autoIndices.push(idx);
    }
  });

  const remainingBasis = Math.max(0, totalBasis - manualTotal);
  const weights = autoIndices.map((idx) => {
    const it = received[idx];
    const qty = Math.max(1, Number(it.quantity || 1));
    const val = Number(it.tradeValue || 0) || Number(it.targetPrice || 0);
    return val > 0 ? val * qty : 0;
  });
  const totalWeight = weights.reduce((s, w) => s + w, 0);
  const totalAutoQty = autoIndices.reduce(
    (s, idx) => s + Math.max(1, Number(received[idx].quantity || 1)),
    0
  );

  return received.map((item, idx) => {
    if (item.manualBuyPrice !== null && item.manualBuyPrice >= 0) {
      return Math.round(item.manualBuyPrice);
    }
    const qty = Math.max(1, Number(item.quantity || 1));
    const autoPos = autoIndices.indexOf(idx);
    if (totalWeight > 0) {
      const share = (weights[autoPos] / totalWeight) * remainingBasis;
      return Math.round(share / qty);
    }
    return totalAutoQty > 0 ? Math.round(remainingBasis / totalAutoQty) : 0;
  });
}

function formatSimpleIDR(n: number) {
  return "Rp " + Math.round(Number(n || 0)).toLocaleString("id-ID");
}

export function buildTradeSaleEntries(tradeRecord: TradeRecord) {
  const receivedLabel = (tradeRecord.receivedItems || [])
    .map((r) => `${r.name}${r.condition && r.condition !== "RAW" ? ` (${r.condition})` : ""} x${r.quantity}`)
    .join(", ");

  const cashTag =
    tradeRecord.cashDirection === "CASH_IN" && tradeRecord.cashAmount > 0
      ? ` + Cash Masuk ${formatSimpleIDR(tradeRecord.cashAmount)}`
      : tradeRecord.cashDirection === "CASH_OUT" && tradeRecord.cashAmount > 0
      ? ` - Cash Keluar ${formatSimpleIDR(tradeRecord.cashAmount)}`
      : "";

  const tradeSummary = receivedLabel ? `Tukar → ${receivedLabel}${cashTag}` : `Trade${cashTag}`;

  return (tradeRecord.givenItems || []).map((g, idx) => ({
    id: `s_${tradeRecord.id}_${idx}`,
    cardId: g.cardId,
    batchId: g.batchId || "",
    productKey: g.productKey || "",
    cardName: g.cardName,
    set: g.set || "-",
    cardType: g.cardType || "RAW",
    condition: g.condition || "RAW",
    imageUrl: g.imageUrl || "",
    quantity: g.quantity,
    date: tradeRecord.date,
    buyPrice: Number(g.buyPrice || 0),
    soldPrice: Number(g.tradeValue || 0),
    isTrade: true,
    tradeId: tradeRecord.id,
    tradePartner: tradeRecord.partner && tradeRecord.partner !== "-" ? tradeRecord.partner : "",
    tradeNote: tradeRecord.note || "",
    tradeSummary,
  }));
}

export function applyTradeToVault(
  cards: any[],
  sales: any[],
  transactions: any[],
  trades: TradeRecord[],
  payload: TradeSubmitPayload
): {
  nextCards: any[];
  nextSales: any[];
  nextTx: any[];
  nextTrades: TradeRecord[];
  tradeRecord: TradeRecord;
} {
  const tradeId = "tr_" + Date.now();
  const tradeDate = payload.date || new Date().toISOString().slice(0, 10);
  const partner = payload.partner.trim();
  const note = payload.note.trim();

  // 1. Deduct outgoing items from existing collection cards
  const givenQtyByCard = new Map<string, number>();
  for (const g of payload.givenItems) {
    givenQtyByCard.set(g.cardId, (givenQtyByCard.get(g.cardId) || 0) + g.quantity);
  }

  let nextCards = cards.map((c) => {
    const deduct = givenQtyByCard.get(c.id);
    if (!deduct) return c;
    const remain = Math.max(0, Number(c.quantity || 0) - deduct);
    return {
      ...c,
      quantity: remain,
      status: remain <= 0 ? "TRADED" : "AVAILABLE",
    };
  });

  // 2. Create new incoming items in collection
  const receivedWithIds: TradeReceivedItem[] = payload.receivedItems.map((r, idx) => ({
    ...r,
    createdCardId: `c_${tradeId}_${idx}`,
  }));

  const newCollectionCards = receivedWithIds.map((r) => ({
    id: r.createdCardId,
    tcg: r.tcg,
    cardType: r.cardType,
    condition: r.condition,
    name: r.name.trim(),
    set: r.set.trim() || "-",
    number: r.number.trim(),
    lang: r.lang,
    language: r.lang,
    quantity: r.quantity,
    initialQuantity: r.quantity,
    baseBuyPrice: r.buyPrice,
    shippingPerUnit: 0,
    buyPrice: r.buyPrice,
    targetPrice: r.targetPrice,
    batchId: "",
    imageUrl: r.imageUrl,
    averageCost: false,
    productKey: `${r.cardType}::${r.name.trim().toLowerCase()}`,
    status: "AVAILABLE",
    date: tradeDate,
    sourceTradeId: tradeId,
    sourceTradePartner: partner || "",
  }));

  nextCards = [...newCollectionCards, ...nextCards];

  // 3. Summary calculations
  const totalGivenCost = payload.givenItems.reduce(
    (s, g) => s + Number(g.buyPrice || 0) * Math.max(1, Number(g.quantity || 1)),
    0
  );
  const totalGivenValue = payload.givenItems.reduce(
    (s, g) => s + Number(g.tradeValue || 0) * Math.max(1, Number(g.quantity || 1)),
    0
  );
  const totalReceivedValue = receivedWithIds.reduce(
    (s, r) => s + Number(r.tradeValue || 0) * Math.max(1, Number(r.quantity || 1)),
    0
  );
  const totalReceivedCost = receivedWithIds.reduce(
    (s, r) => s + Number(r.buyPrice || 0) * Math.max(1, Number(r.quantity || 1)),
    0
  );
  const cashIn = payload.cashDirection === "CASH_IN" ? Math.max(0, payload.cashAmount) : 0;
  const cashOut = payload.cashDirection === "CASH_OUT" ? Math.max(0, payload.cashAmount) : 0;
  const netValueDiff = totalReceivedValue + cashIn - (totalGivenValue + cashOut);

  const tradeRecord: TradeRecord = {
    id: tradeId,
    date: tradeDate,
    partner: partner || "-",
    note,
    givenItems: payload.givenItems,
    receivedItems: receivedWithIds,
    cashDirection: payload.cashAmount > 0 ? payload.cashDirection : "NONE",
    cashAmount: payload.cashDirection === "NONE" ? 0 : Math.max(0, payload.cashAmount),
    totalGivenCost,
    totalGivenValue,
    totalReceivedValue,
    totalReceivedCost,
    netValueDiff,
    createdAt: new Date().toISOString(),
  };

  // 4. Record outgoing traded cards in List Sold (with Trade tag & notes; no duplicate cash income)
  const tradeSaleEntries = buildTradeSaleEntries(tradeRecord);
  const nextSales = [...tradeSaleEntries, ...sales];

  // 5. Record cash difference in Keuangan if any
  let nextTx = [...transactions];
  if (tradeRecord.cashDirection !== "NONE" && tradeRecord.cashAmount > 0) {
    const outLabel =
      payload.givenItems.length === 1
        ? `${payload.givenItems[0].cardName} x${payload.givenItems[0].quantity}`
        : `${payload.givenItems.length} item keluar`;
    const inLabel =
      receivedWithIds.length === 1
        ? `${receivedWithIds[0].name} x${receivedWithIds[0].quantity}`
        : `${receivedWithIds.length} item masuk`;
    const partnerTag = partner ? ` (${partner})` : "";

    nextTx = [
      {
        id: "tx_" + tradeId,
        type: tradeRecord.cashDirection === "CASH_IN" ? "INCOME" : "EXPENSE",
        category:
          tradeRecord.cashDirection === "CASH_IN"
            ? "Trade-In Cash (Tukar Tambah)"
            : "Trade-Out Cash (Tukar Tambah)",
        amount: tradeRecord.cashAmount,
        date: tradeDate,
        desc: `Trade${partnerTag}: ${outLabel} → ${inLabel}`,
        referenceId: tradeId,
        referenceType: "TRADE_CASH",
      },
      ...nextTx,
    ];
  }

  return {
    nextCards,
    nextSales,
    nextTx,
    nextTrades: [tradeRecord, ...trades],
    tradeRecord,
  };
}

export function undoTradeInVault(
  tradeId: string,
  cards: any[],
  sales: any[],
  transactions: any[],
  trades: TradeRecord[]
):
  | { ok: false; error: string }
  | { ok: true; nextCards: any[]; nextSales: any[]; nextTx: any[]; nextTrades: TradeRecord[] } {
  const target = trades.find((t) => t.id === tradeId);
  if (!target) {
    return { ok: false, error: "Data trade tidak ditemukan." };
  }

  const createdIds = new Set(target.receivedItems.map((r) => r.createdCardId));

  // Guard: do not allow undo if any received card was already sold or traded again
  const soldConflict = sales.find(
    (s) => s.tradeId !== tradeId && s.cardId && createdIds.has(s.cardId)
  );
  if (soldConflict) {
    return {
      ok: false,
      error: `Kartu "${soldConflict.cardName}" hasil trade ini sudah terjual. Hapus data Sold terlebih dulu jika ingin membatalkan trade.`,
    };
  }

  const chainedTrade = trades.find(
    (tr) => tr.id !== tradeId && tr.givenItems.some((g) => createdIds.has(g.cardId))
  );
  if (chainedTrade) {
    return {
      ok: false,
      error: "Salah satu kartu hasil trade ini sudah dipakai di trade lain. Batalkan trade terbaru terlebih dulu.",
    };
  }

  // Remove cards created by this trade
  let nextCards = cards.filter((c) => !createdIds.has(c.id));

  // Restore outgoing cards' quantities
  const restoreMap = new Map<string, TradeGivenItem>();
  for (const g of target.givenItems) {
    const existing = restoreMap.get(g.cardId);
    if (existing) {
      restoreMap.set(g.cardId, { ...existing, quantity: existing.quantity + g.quantity });
    } else {
      restoreMap.set(g.cardId, { ...g });
    }
  }

  const foundIds = new Set<string>();
  nextCards = nextCards.map((c) => {
    const g = restoreMap.get(c.id);
    if (!g) return c;
    foundIds.add(c.id);
    return {
      ...c,
      quantity: Number(c.quantity || 0) + g.quantity,
      status: "AVAILABLE",
    };
  });

  // If an outgoing card had been removed from cards array, re-insert it safely
  for (const [cardId, g] of restoreMap.entries()) {
    if (!foundIds.has(cardId)) {
      nextCards.unshift({
        id: cardId,
        tcg: g.tcg,
        cardType: g.cardType,
        condition: g.condition,
        name: g.cardName,
        set: g.set || "-",
        number: "",
        lang: "EN",
        language: "EN",
        quantity: g.quantity,
        initialQuantity: g.quantity,
        baseBuyPrice: g.buyPrice,
        shippingPerUnit: 0,
        buyPrice: g.buyPrice,
        targetPrice: g.tradeValue,
        batchId: g.batchId || "",
        imageUrl: g.imageUrl || "",
        averageCost: false,
        productKey: g.productKey || `${g.cardType}::${g.cardName.toLowerCase()}`,
        status: "AVAILABLE",
        date: target.date,
      });
    }
  }

  // Remove trade-linked entries from List Sold
  const nextSales = sales.filter((s) => s.tradeId !== tradeId);

  const nextTx = transactions.filter(
    (t) =>
      !(t.referenceId === tradeId && t.referenceType === "TRADE_CASH") &&
      t.id !== "tx_" + tradeId
  );

  const nextTrades = trades.filter((t) => t.id !== tradeId);

  return { ok: true, nextCards, nextSales, nextTx, nextTrades };
}

export function updateTradeInVault(
  tradeId: string,
  cards: any[],
  sales: any[],
  transactions: any[],
  trades: TradeRecord[],
  payload: TradeSubmitPayload
):
  | { ok: false; error: string }
  | {
      ok: true;
      nextCards: any[];
      nextSales: any[];
      nextTx: any[];
      nextTrades: TradeRecord[];
      tradeRecord: TradeRecord;
    } {
  const existing = trades.find((t) => t.id === tradeId);
  if (!existing) {
    return { ok: false, error: "Data trade tidak ditemukan." };
  }

  // First safely revert the old trade effects (blocks if a received card was already sold or re-traded)
  const reverted = undoTradeInVault(tradeId, cards, sales, transactions, trades);
  if ("error" in reverted) {
    return {
      ok: false,
      error: reverted.error.replace("membatalkan", "mengedit"),
    };
  }

  // Re-apply the edited trade while preserving the original tradeId & createdAt and position in list
  const applied = applyTradeToVault(
    reverted.nextCards,
    reverted.nextSales,
    reverted.nextTx,
    reverted.nextTrades,
    payload
  );

  const newTradeId = applied.tradeRecord.id;
  const updatedRecord: TradeRecord = {
    ...applied.tradeRecord,
    id: existing.id,
    createdAt: existing.createdAt,
  };

  // Remap sourceTradeId on newly created cards, tradeId on trade sales, and referenceId on trade cash tx
  const nextCards = applied.nextCards.map((c) =>
    c.sourceTradeId === newTradeId ? { ...c, sourceTradeId: existing.id } : c
  );

  const nextSales = applied.nextSales.map((s) =>
    s.tradeId === newTradeId
      ? {
          ...s,
          id: String(s.id || "").replace(newTradeId, existing.id),
          tradeId: existing.id,
        }
      : s
  );

  const nextTx = applied.nextTx.map((t) =>
    t.referenceType === "TRADE_CASH" && t.referenceId === newTradeId
      ? { ...t, id: "tx_" + existing.id, referenceId: existing.id }
      : t
  );

  const nextTrades = trades.map((tr) => (tr.id === existing.id ? updatedRecord : tr));

  return {
    ok: true,
    nextCards,
    nextSales,
    nextTx,
    nextTrades,
    tradeRecord: updatedRecord,
  };
}

