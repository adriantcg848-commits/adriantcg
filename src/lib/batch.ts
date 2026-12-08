export interface BatchShippingLeg {
  id: string;
  label: string;
  amount: number;
  date: string;
}

export interface BatchRecord {
  id: string;
  name: string;
  shippingCost: number;
  date: string;
  shippingLegs?: BatchShippingLeg[];
}

export interface PurchaseLot {
  date: string;
  qty: number;
  unitPrice: number;
}

export function makeProductKey(cardType: string, name: string, condition?: string): string {
  const cleanName = String(name || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
  const condPart =
    cardType === "SLAB" && condition
      ? `::${String(condition).trim().replace(/\s+/g, " ").toLowerCase()}`
      : "";
  return `${cardType}::${cleanName}${condPart}`;
}

export function getCardNormalizedProductKey(card: any): string {
  return makeProductKey(card?.cardType || "RAW", card?.name || "", card?.condition || "");
}

/**
 * Computes the true total units ever acquired for a card:
 * active stock + sold units + traded-out units (always >= initialQuantity and >= 1).
 */
export function getCardTotalUnits(card: any, sales: any[] = [], trades: any[] = []): number {
  const activeQty = Math.max(0, Number(card?.quantity || 0));
  const soldQty = sales
    .filter((s) => !s?.isTrade && s?.cardId === card?.id)
    .reduce((sum, s) => sum + Math.max(1, Number(s?.quantity || 1)), 0);
  const tradedQty = trades.reduce(
    (sum, tr) =>
      sum +
      (tr?.givenItems || [])
        .filter((g: any) => g?.cardId === card?.id)
        .reduce((gs: number, g: any) => gs + Math.max(1, Number(g?.quantity || 1)), 0),
    0
  );
  const derivedTotal = activeQty + soldQty + tradedQty;
  const storedInit = Math.max(0, Number(card?.initialQuantity || 0));
  return Math.max(1, derivedTotal, storedInit);
}

/**
 * Computes the exact cumulative purchase cost (excluding batch shipping) for all units
 * of a card (both remaining stock and already-sold/traded units).
 */
export function getCardTotalBaseCost(card: any, totalUnits: number): number {
  if (Array.isArray(card?.purchaseLots) && card.purchaseLots.length > 0) {
    const lotUnits = card.purchaseLots.reduce(
      (sum: number, l: PurchaseLot) => sum + Math.max(0, Number(l?.qty || 0)),
      0
    );
    const lotCost = card.purchaseLots.reduce(
      (sum: number, l: PurchaseLot) =>
        sum + Math.max(0, Number(l?.qty || 0)) * Math.max(0, Number(l?.unitPrice || 0)),
      0
    );
    if (lotUnits === totalUnits && lotCost >= 0) {
      return lotCost;
    }
  }
  if (
    typeof card?.totalBaseCost === "number" &&
    Number.isFinite(card.totalBaseCost) &&
    card.totalBaseCost >= 0 &&
    Number(card?.initialQuantity || 0) === totalUnits
  ) {
    return card.totalBaseCost;
  }
  return Math.max(0, Number(card?.baseBuyPrice || 0)) * Math.max(1, totalUnits);
}

export function getBatchShippingLegs(batch: any, fallbackDate: string): BatchShippingLeg[] {
  if (Array.isArray(batch?.shippingLegs) && batch.shippingLegs.length > 0) {
    return batch.shippingLegs.map((leg: any, idx: number) => ({
      id: String(leg?.id || `leg_${idx + 1}`),
      label: String(leg?.label || "").trim() || `Ongkir Tahap ${idx + 1}`,
      amount: Math.max(0, Number(leg?.amount || 0)),
      date: String(leg?.date || batch?.date || fallbackDate),
    }));
  }
  const legacyCost = Math.max(0, Number(batch?.shippingCost || 0));
  return [
    {
      id: "leg_1",
      label: "Ongkir Utama",
      amount: legacyCost,
      date: String(batch?.date || fallbackDate),
    },
  ];
}

export function sumBatchShipping(legs: BatchShippingLeg[]): number {
  return legs.reduce((sum, leg) => sum + Math.max(0, Number(leg.amount || 0)), 0);
}

/**
 * Recalculates shipping cost per unit for specified batches (supporting multi-leg shipping),
 * updates linked Keuangan transactions (1 locked expense per leg by date), and recomputes
 * Average Costing across ALL units (active stock + already-sold + traded units) in the same
 * (productKey + batchId) group, syncing BOTH Collection cards and List Sold records.
 */
export function recalcBatchesAndAverages(params: {
  cards: any[];
  sales: any[];
  transactions: any[];
  batches: BatchRecord[];
  trades?: any[];
  affectedBatchIds?: string[];
  affectedAvgGroups?: Array<{ productKey: string; batchId: string }>;
  today: string;
}): {
  nextCards: any[];
  nextSales: any[];
  nextTx: any[];
} {
  let updatedCards = [...params.cards];
  let updatedSales = [...params.sales];
  let updatedTx = [...params.transactions];
  const trades = params.trades || [];

  const batchIds = Array.from(
    new Set((params.affectedBatchIds || []).filter((id) => Boolean(id)))
  );
  const avgGroupMap = new Map<string, { productKey: string; batchId: string }>();
  for (const grp of params.affectedAvgGroups || []) {
    if (!grp?.productKey || !grp?.batchId) continue;
    avgGroupMap.set(`${grp.productKey}|||${grp.batchId}`, {
      productKey: grp.productKey,
      batchId: grp.batchId,
    });
  }

  // 1. Recalculate shipping split for every affected batch (counting ALL units including already-sold!)
  for (const batchId of batchIds) {
    const batch = params.batches.find((b) => b.id === batchId);

    // Clear old shipping tx(s) for this batch first
    updatedTx = updatedTx.filter(
      (t) =>
        !(t.referenceId === batchId && t.referenceType === "BATCH_SHIPPING") &&
        t.id !== "tx_b_" + batchId &&
        !String(t.id || "").startsWith("tx_b_" + batchId + "_")
    );

    if (!batch) continue;

    const legs = getBatchShippingLegs(batch, params.today);
    const totalShipping = sumBatchShipping(legs);

    const bCards = updatedCards.filter((c) => c.batchId === batchId);
    const totalUnitsInBatch = bCards.reduce(
      (sum, c) => sum + getCardTotalUnits(c, updatedSales, trades),
      0
    );
    const shipPerUnit = totalUnitsInBatch > 0 ? Math.round(totalShipping / totalUnitsInBatch) : 0;

    updatedCards = updatedCards.map((c) => {
      if (c.batchId !== batchId) return c;
      const normKey = getCardNormalizedProductKey(c);
      const totalUnits = getCardTotalUnits(c, updatedSales, trades);
      const totalBaseCost = getCardTotalBaseCost(c, totalUnits);
      const avgBaseUnit = Math.round(totalBaseCost / Math.max(1, totalUnits));
      avgGroupMap.set(`${normKey}|||${batchId}`, {
        productKey: normKey,
        batchId,
      });
      return {
        ...c,
        productKey: normKey,
        initialQuantity: totalUnits,
        totalBaseCost,
        baseBuyPrice: avgBaseUnit,
        averageCost: true,
        shippingPerUnit: shipPerUnit,
        buyPrice: Math.round((totalBaseCost + totalUnits * shipPerUnit) / Math.max(1, totalUnits)),
      };
    });

    updatedSales = updatedSales.map((s) => {
      const parent = updatedCards.find((c) => c.id === s.cardId);
      if (parent && parent.batchId === batchId) {
        return {
          ...s,
          batchId: parent.batchId,
          productKey: parent.productKey,
          buyPrice: parent.buyPrice,
        };
      }
      return s;
    });

    // Add 1 locked EXPENSE transaction per shipping leg (with its own label & date)
    const positiveLegs = legs.filter((leg) => Number(leg.amount || 0) > 0);
    for (let i = positiveLegs.length - 1; i >= 0; i--) {
      const leg = positiveLegs[i];
      const legLabel =
        positiveLegs.length === 1 && leg.label === "Ongkir Utama"
          ? ""
          : ` — ${leg.label}`;
      updatedTx.unshift({
        id: `tx_b_${batchId}_${leg.id}`,
        type: "EXPENSE",
        category: "Ongkir Luar Negeri / Batch",
        amount: Number(leg.amount),
        date: leg.date || batch.date || params.today,
        desc: `Ongkir Batch: ${batch.name}${legLabel}`,
        referenceId: batchId,
        referenceType: "BATCH_SHIPPING",
      });
    }
  }

  // 2. Recalculate Average Costing per (normalized productKey + batchId) across ALL units (active + sold + traded)
  for (const { productKey, batchId } of avgGroupMap.values()) {
    if (!batchId) continue;
    const same = updatedCards.filter(
      (c) => getCardNormalizedProductKey(c) === productKey && (c.batchId || "") === batchId
    );
    if (same.length === 0) continue;

    let groupTotalCost = 0;
    let groupTotalUnits = 0;
    for (const c of same) {
      const units = getCardTotalUnits(c, updatedSales, trades);
      const baseCost = getCardTotalBaseCost(c, units);
      const shipCost = Math.max(0, Number(c.shippingPerUnit || 0)) * units;
      groupTotalCost += baseCost + shipCost;
      groupTotalUnits += units;
    }

    const avg = Math.round(groupTotalCost / Math.max(1, groupTotalUnits));
    const sameIds = new Set(same.map((c) => c.id));

    updatedCards = updatedCards.map((c) =>
      sameIds.has(c.id) ? { ...c, productKey, buyPrice: avg } : c
    );
    updatedSales = updatedSales.map((s) =>
      sameIds.has(s.cardId) ||
      (makeProductKey(s.cardType || "RAW", s.cardName || "", s.condition || "") === productKey &&
        (s.batchId || "") === batchId)
        ? { ...s, productKey, buyPrice: avg }
        : s
    );
  }

  return {
    nextCards: updatedCards,
    nextSales: updatedSales,
    nextTx: updatedTx,
  };
}
