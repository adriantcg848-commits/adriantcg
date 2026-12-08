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
 * Average Costing across BOTH active cards and already-sold entries in the same productKey+batch group.
 */
export function recalcBatchesAndAverages(params: {
  cards: any[];
  sales: any[];
  transactions: any[];
  batches: BatchRecord[];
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

  const batchIds = Array.from(
    new Set((params.affectedBatchIds || []).filter((id) => Boolean(id)))
  );
  const avgGroupMap = new Map<string, { productKey: string; batchId: string }>();
  for (const grp of params.affectedAvgGroups || []) {
    if (!grp?.productKey) continue;
    const bId = grp.batchId || "";
    avgGroupMap.set(`${grp.productKey}|||${bId}`, {
      productKey: grp.productKey,
      batchId: bId,
    });
  }

  // 1. Recalculate shipping split for every affected batch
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
    const totalUnits = bCards.reduce(
      (s, c) => s + Math.max(1, Number(c.initialQuantity || c.quantity || 1)),
      0
    );
    const shipPerUnit = totalUnits > 0 ? Math.round(totalShipping / totalUnits) : 0;

    updatedCards = updatedCards.map((c) => {
      if (c.batchId !== batchId) return c;
      if (c.productKey) {
        avgGroupMap.set(`${c.productKey}|||${batchId}`, {
          productKey: c.productKey,
          batchId,
        });
      }
      return {
        ...c,
        averageCost: true,
        shippingPerUnit: shipPerUnit,
        buyPrice: Number(c.baseBuyPrice || 0) + shipPerUnit,
      };
    });

    updatedSales = updatedSales.map((s) => {
      const parent = updatedCards.find((c) => c.id === s.cardId);
      if (parent && parent.batchId === batchId) {
        return { ...s, batchId: parent.batchId, buyPrice: parent.buyPrice };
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

  // 2. Recalculate Average Costing per (productKey + batchId) group across ALL cards & Sold items in that group
  for (const { productKey, batchId } of avgGroupMap.values()) {
    const same = updatedCards.filter(
      (c) => c.productKey === productKey && (c.batchId || "") === batchId
    );
    if (same.length === 0) continue;

    // Inside a Batch, Average Costing is ALWAYS automatic; outside a Batch, require averageCost enabled
    const shouldAverage = Boolean(batchId) || same.some((c) => Boolean(c.averageCost));
    if (!shouldAverage) continue;

    const totalCost = same.reduce(
      (sum, c) =>
        sum +
        (Number(c.baseBuyPrice || 0) + Number(c.shippingPerUnit || 0)) *
          Math.max(1, Number(c.initialQuantity || c.quantity || 1)),
      0
    );
    const totalUnits = same.reduce(
      (sum, c) => sum + Math.max(1, Number(c.initialQuantity || c.quantity || 1)),
      0
    );
    const avg = Math.round(totalCost / Math.max(1, totalUnits));
    const sameIds = new Set(same.map((c) => c.id));

    updatedCards = updatedCards.map((c) =>
      sameIds.has(c.id) ? { ...c, buyPrice: avg } : c
    );
    updatedSales = updatedSales.map((s) =>
      sameIds.has(s.cardId) ||
      (s.productKey === productKey && (s.batchId || "") === batchId)
        ? { ...s, buyPrice: avg }
        : s
    );
  }

  return {
    nextCards: updatedCards,
    nextSales: updatedSales,
    nextTx: updatedTx,
  };
}
