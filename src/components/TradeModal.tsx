"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  Image as ImageIcon,
  Loader2,
  Minus,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { detectCardLanguage } from "@/lib/card-lang";
import { getVariantBadgeClass } from "@/lib/card-variant";
import {
  CashDirection,
  TradeDraftReceivedInput,
  TradeGivenItem,
  TradeRecord,
  TradeSubmitPayload,
  computeAutoUnitCosts,
  formatTradeCondition,
} from "@/lib/trade";

const GRADING_COMPANIES = ["PSA", "CGC", "BGS", "ARS", "SGC"];
const GRADING_SCALE: Record<string, string[]> = {
  PSA: ["10", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  CGC: ["10 Pristine", "10 Gem Mint", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  BGS: ["10 Black Label", "10 Pristine", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
  ARS: ["10+", "10", "9", "8", "7", "6", "5", "4", "3", "2", "1"],
  SGC: ["10", "9.5", "9", "8.5", "8", "7.5", "7", "6.5", "6", "5.5", "5", "4.5", "4", "3.5", "3", "2.5", "2", "1.5", "1"],
};

function formatIDR(n: number) {
  return "Rp " + Math.round(Number(n || 0)).toLocaleString("id-ID");
}
function formatDots(v: string | number) {
  const d = String(v ?? "").replace(/\D/g, "");
  return d ? d.replace(/\B(?=(\d{3})+(?!\d))/g, ".") : "";
}
function parseDots(v: string) {
  const d = String(v ?? "").replace(/\D/g, "");
  return d ? Number(d) : 0;
}

interface OutgoingSelection {
  cardId: string;
  quantity: number;
  tradeValueStr: string;
}

interface TradeModalProps {
  open: boolean;
  onClose: () => void;
  activeCards: any[];
  initialCardId?: string | null;
  initialReceivedCard?: Partial<TradeDraftReceivedInput> | null;
  editingTrade?: TradeRecord | null;
  today: string;
  onSubmitTrade: (payload: TradeSubmitPayload) => void;
}

function parseSlabCondition(condition: string): { company: string; grade: string } {
  const parts = String(condition || "").trim().split(/\s+/);
  const comp = parts[0] && GRADING_COMPANIES.includes(parts[0]) ? parts[0] : "PSA";
  const grade = parts.slice(1).join(" ") || (GRADING_SCALE[comp]?.[0] ?? "10");
  return { company: comp, grade };
}

function createEmptyReceived(prefill?: Partial<TradeDraftReceivedInput>): TradeDraftReceivedInput {
  return {
    tempId: "in_" + Date.now() + "_" + Math.random().toString(36).slice(2, 6),
    tcg: prefill?.tcg || "Pokémon",
    cardType: prefill?.cardType || "RAW",
    gradeCompany: prefill?.gradeCompany || "PSA",
    gradeValue: prefill?.gradeValue || "10",
    name: prefill?.name || "",
    set: prefill?.set || "",
    number: prefill?.number || "",
    lang: prefill?.lang || "EN",
    imageUrl: prefill?.imageUrl || "",
    quantity: prefill?.quantity || 1,
    tradeValue: prefill?.tradeValue || 0,
    targetPrice: prefill?.targetPrice || prefill?.tradeValue || 0,
    manualBuyPrice: prefill?.manualBuyPrice ?? null,
  };
}

export default function TradeModal({
  open,
  onClose,
  activeCards,
  initialCardId,
  initialReceivedCard,
  editingTrade,
  today,
  onSubmitTrade,
}: TradeModalProps) {
  const [date, setDate] = useState(today);
  const [partner, setPartner] = useState("");
  const [note, setNote] = useState("");

  // Outgoing (given from activeCards)
  const [outgoing, setOutgoing] = useState<OutgoingSelection[]>([]);
  const [outPickerQuery, setOutPickerQuery] = useState("");
  const [showOutPicker, setShowOutPicker] = useState(false);

  // Incoming (received into collection)
  const [incoming, setIncoming] = useState<TradeDraftReceivedInput[]>([]);
  const [catQuery, setCatQuery] = useState("");
  const [catTcg, setCatTcg] = useState("Semua");
  const [catLang, setCatLang] = useState<"ALL" | "EN" | "JP">("ALL");
  const [catResults, setCatResults] = useState<any[]>([]);
  const [catLoading, setCatLoading] = useState(false);
  const [expandedPhotoId, setExpandedPhotoId] = useState<string | null>(null);
  const catAbortRef = useRef<AbortController | null>(null);

  // Cash top-up
  const [cashDirection, setCashDirection] = useState<CashDirection>("NONE");
  const [cashAmountStr, setCashAmountStr] = useState("");
  const [formError, setFormError] = useState("");

  // Initialize state every time modal opens
  useEffect(() => {
    if (!open) return;
    setOutPickerQuery("");
    setCatQuery("");
    setCatTcg("Semua");
    setCatLang("ALL");
    setCatResults([]);
    setExpandedPhotoId(null);
    setFormError("");

    if (editingTrade) {
      setShowOutPicker(false);
      setDate(editingTrade.date || today);
      setPartner(editingTrade.partner && editingTrade.partner !== "-" ? editingTrade.partner : "");
      setNote(editingTrade.note || "");
      setCashDirection(editingTrade.cashDirection || "NONE");
      setCashAmountStr(
        editingTrade.cashDirection !== "NONE" && editingTrade.cashAmount > 0
          ? formatDots(editingTrade.cashAmount)
          : ""
      );
      setOutgoing(
        (editingTrade.givenItems || []).map((g) => ({
          cardId: g.cardId,
          quantity: Math.max(1, Number(g.quantity || 1)),
          tradeValueStr: formatDots(g.tradeValue || 0),
        }))
      );
      setIncoming(
        (editingTrade.receivedItems || []).length > 0
          ? editingTrade.receivedItems.map((r, idx) => {
              const parsed = parseSlabCondition(r.condition);
              return createEmptyReceived({
                tempId: `edit_in_${idx}_${Date.now()}`,
                tcg: r.tcg || "Pokémon",
                cardType: r.cardType || "RAW",
                gradeCompany: parsed.company,
                gradeValue: parsed.grade,
                name: r.name || "",
                set: r.set && r.set !== "-" ? r.set : "",
                number: r.number || "",
                lang: r.lang || "EN",
                imageUrl: r.imageUrl || "",
                quantity: Math.max(1, Number(r.quantity || 1)),
                tradeValue: Number(r.tradeValue || 0),
                targetPrice: Number(r.targetPrice || 0),
                manualBuyPrice: null,
              });
            })
          : [createEmptyReceived()]
      );
      return;
    }

    setDate(today);
    setPartner("");
    setNote("");
    setCashDirection("NONE");
    setCashAmountStr("");

    if (initialCardId) {
      const target = activeCards.find((c) => c.id === initialCardId);
      if (target) {
        setOutgoing([
          {
            cardId: target.id,
            quantity: 1,
            tradeValueStr: formatDots(target.targetPrice || target.buyPrice || 0),
          },
        ]);
        setShowOutPicker(false);
      } else {
        setOutgoing([]);
        setShowOutPicker(true);
      }
    } else {
      setOutgoing([]);
      setShowOutPicker(true);
    }

    if (initialReceivedCard && initialReceivedCard.name) {
      setIncoming([createEmptyReceived(initialReceivedCard)]);
    } else {
      setIncoming([createEmptyReceived()]);
    }
  }, [open, initialCardId, initialReceivedCard, editingTrade, today]); // eslint-disable-line react-hooks/exhaustive-deps

  // Catalog search inside modal (debounced, always ready)
  useEffect(() => {
    if (!open) return;
    const clean = catQuery.trim();
    if (!clean) {
      setCatResults([]);
      setCatLoading(false);
      return;
    }
    const timer = setTimeout(async () => {
      if (catAbortRef.current) catAbortRef.current.abort();
      const ctrl = new AbortController();
      catAbortRef.current = ctrl;
      setCatLoading(true);
      try {
        const gameParam =
          catTcg === "Pokémon"
            ? "POKEMON"
            : catTcg === "One Piece"
            ? "ONE_PIECE"
            : catTcg === "Yu-Gi-Oh!"
            ? "YUGIOH"
            : "ALL";
        const res = await fetch(
          `/api/catalog/search?q=${encodeURIComponent(clean)}&game=${gameParam}&lang=${catLang}`,
          { signal: ctrl.signal }
        );
        const data = await res.json();
        const rows = Array.isArray(data.results) ? data.results : [];
        const filtered = rows.filter((c: any) => {
          const tcgVal = c.tcg || (c.game === "onepiece" ? "One Piece" : c.game === "yugioh" ? "Yu-Gi-Oh!" : "Pokémon");
          if (catTcg !== "Semua" && tcgVal !== catTcg) return false;
          if (catLang !== "ALL" && detectCardLanguage(c) !== catLang) return false;
          return true;
        });
        setCatResults(filtered.slice(0, 15));
      } catch (err: any) {
        if (err?.name !== "AbortError") setCatResults([]);
      } finally {
        setCatLoading(false);
      }
    }, 320);
    return () => clearTimeout(timer);
  }, [open, catQuery, catTcg, catLang]);

  const cardById = useMemo(() => {
    const map = new Map<string, any>();
    for (const c of activeCards) map.set(c.id, c);
    return map;
  }, [activeCards]);

  const selectedOutIds = useMemo(() => new Set(outgoing.map((o) => o.cardId)), [outgoing]);

  const availableOutOptions = useMemo(() => {
    const q = outPickerQuery.trim().toLowerCase();
    return activeCards.filter((c) => {
      if (selectedOutIds.has(c.id)) return false;
      if (!q) return true;
      return (
        String(c.name || "").toLowerCase().includes(q) ||
        String(c.set || "").toLowerCase().includes(q) ||
        String(c.condition || "").toLowerCase().includes(q)
      );
    });
  }, [activeCards, selectedOutIds, outPickerQuery]);

  const cashAmount = cashDirection === "NONE" ? 0 : parseDots(cashAmountStr);

  const totalGivenCost = useMemo(
    () =>
      outgoing.reduce((sum, sel) => {
        const card = cardById.get(sel.cardId);
        return sum + Number(card?.buyPrice || 0) * sel.quantity;
      }, 0),
    [outgoing, cardById]
  );

  const totalGivenValue = useMemo(
    () =>
      outgoing.reduce(
        (sum, sel) => sum + parseDots(sel.tradeValueStr) * Math.max(1, sel.quantity),
        0
      ),
    [outgoing]
  );

  const totalReceivedValue = useMemo(
    () =>
      incoming.reduce(
        (sum, it) => sum + Number(it.tradeValue || 0) * Math.max(1, Number(it.quantity || 1)),
        0
      ),
    [incoming]
  );

  const autoUnitCosts = useMemo(
    () => computeAutoUnitCosts(totalGivenCost, cashDirection, cashAmount, incoming),
    [totalGivenCost, cashDirection, cashAmount, incoming]
  );

  const totalNewModal = useMemo(
    () =>
      incoming.reduce(
        (sum, it, idx) => sum + (autoUnitCosts[idx] || 0) * Math.max(1, Number(it.quantity || 1)),
        0
      ),
    [incoming, autoUnitCosts]
  );

  const cashIn = cashDirection === "CASH_IN" ? cashAmount : 0;
  const cashOut = cashDirection === "CASH_OUT" ? cashAmount : 0;
  const netValueDiff = totalReceivedValue + cashIn - (totalGivenValue + cashOut);
  const rawValueGap = totalGivenValue - totalReceivedValue; // >0 means partner owes us cash, <0 means we owe cash

  if (!open) return null;

  function addOutgoingCard(card: any) {
    setOutgoing((prev) => [
      ...prev,
      {
        cardId: card.id,
        quantity: 1,
        tradeValueStr: formatDots(card.targetPrice || card.buyPrice || 0),
      },
    ]);
    setOutPickerQuery("");
    setShowOutPicker(false);
    setFormError("");
  }

  function addCatalogCardToIncoming(c: any, asSlabPsa10 = false) {
    const langTag = detectCardLanguage(c);
    const rawIdr = Number(c.rawPrice || 0);
    const estPrice = asSlabPsa10 && rawIdr > 0 ? Math.round(rawIdr * 3.15) : rawIdr;
    const nameWithVar =
      c.variant && !String(c.name || "").toLowerCase().includes(String(c.variant).toLowerCase())
        ? `${c.name} (${c.variant})`
        : c.name || "";

    const newItem = createEmptyReceived({
      tcg: c.tcg || "Pokémon",
      cardType: asSlabPsa10 ? "SLAB" : "RAW",
      gradeCompany: "PSA",
      gradeValue: "10",
      name: nameWithVar,
      set: c.set || c.set_name || "",
      number: c.number || c.card_number || "",
      lang: langTag,
      imageUrl: c.imageUrl || c.image_url || "",
      quantity: 1,
      tradeValue: estPrice,
      targetPrice: estPrice,
    });

    setIncoming((prev) => {
      // If there's only 1 blank manual row, replace it seamlessly
      if (prev.length === 1 && !prev[0].name.trim() && !prev[0].imageUrl) {
        return [newItem];
      }
      return [...prev, newItem];
    });
    setCatQuery("");
    setCatResults([]);
    setFormError("");
  }

  function updateIncoming(tempId: string, patch: Partial<TradeDraftReceivedInput>) {
    setIncoming((prev) =>
      prev.map((item) => (item.tempId === tempId ? { ...item, ...patch } : item))
    );
  }

  function handleIncomingPhotoUpload(tempId: string, e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      if (typeof ev.target?.result === "string") {
        updateIncoming(tempId, { imageUrl: ev.target.result });
      }
    };
    reader.readAsDataURL(file);
  }

  function handleAutoFillCash() {
    if (rawValueGap > 0) {
      setCashDirection("CASH_IN");
      setCashAmountStr(formatDots(rawValueGap));
    } else if (rawValueGap < 0) {
      setCashDirection("CASH_OUT");
      setCashAmountStr(formatDots(Math.abs(rawValueGap)));
    } else {
      setCashDirection("NONE");
      setCashAmountStr("");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError("");

    if (outgoing.length === 0) {
      setFormError("Pilih minimal 1 item keluar dari Collection kamu.");
      return;
    }

    const validIncoming = incoming.filter((it) => it.name.trim().length > 0);
    if (validIncoming.length === 0) {
      setFormError("Tambahkan minimal 1 item masuk yang diterima (isi nama item).");
      return;
    }

    const givenItems: TradeGivenItem[] = [];
    for (const sel of outgoing) {
      const card = cardById.get(sel.cardId);
      if (!card) continue;
      const qty = Math.min(Number(card.quantity || 1), Math.max(1, sel.quantity));
      givenItems.push({
        cardId: card.id,
        cardName: card.name,
        set: card.set || "-",
        tcg: card.tcg || "Pokémon",
        cardType: card.cardType || "RAW",
        condition: card.condition || "RAW",
        imageUrl: card.imageUrl || "",
        quantity: qty,
        buyPrice: Number(card.buyPrice || 0),
        tradeValue: parseDots(sel.tradeValueStr),
        batchId: card.batchId || "",
        productKey: card.productKey || "",
      });
    }

    if (givenItems.length === 0) {
      setFormError("Item keluar tidak ditemukan di stok aktif.");
      return;
    }

    const finalCosts = computeAutoUnitCosts(
      totalGivenCost,
      cashDirection,
      cashAmount,
      validIncoming
    );

    const receivedItems = validIncoming.map((it, idx) => {
      const cond = formatTradeCondition(it.cardType, it.gradeCompany, it.gradeValue);
      const unitBuy = finalCosts[idx] ?? 0;
      const unitTarget = it.targetPrice > 0 ? it.targetPrice : it.tradeValue || unitBuy;
      return {
        tcg: it.tcg,
        cardType: it.cardType,
        condition: cond,
        name: it.name.trim(),
        set: it.set.trim() || "-",
        number: it.number.trim(),
        lang: it.lang,
        imageUrl: it.imageUrl,
        quantity: Math.max(1, Number(it.quantity || 1)),
        buyPrice: unitBuy,
        targetPrice: unitTarget,
        tradeValue: it.tradeValue || unitTarget,
      };
    });

    onSubmitTrade({
      date: date || today,
      partner: partner.trim(),
      note: note.trim(),
      givenItems,
      receivedItems,
      cashDirection: cashAmount > 0 ? cashDirection : "NONE",
      cashAmount: cashDirection === "NONE" ? 0 : cashAmount,
    });
  }

  return (
    <div
      className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3 shrink-0 bg-white">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-violet-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-slate-900 truncate">
                {editingTrade ? "Edit Trade / Tukar Tambah" : "Trade / Tukar Tambah Collection"}
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                {editingTrade
                  ? "Ubah item keluar/masuk, nilai trade, partner, atau selisih cash — stok & keuangan ikut diperbarui."
                  : "Stok keluar otomatis dikurangi, kartu masuk otomatis terhitung modalnya."}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {formError && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
              {formError}
            </div>
          )}

          {/* Meta info */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Tanggal Trade
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full border border-slate-200 rounded-xl px-3 py-2 font-semibold bg-white outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Partner / Lawan Trade
              </label>
              <input
                value={partner}
                onChange={(e) => setPartner(e.target.value)}
                placeholder="Misal: Budi / Toko X / Event TCG"
                className="w-full border border-slate-200 rounded-xl px-3 py-2 bg-white outline-none focus:border-violet-500"
              />
            </div>
            <div>
              <label className="block text-[10px] font-bold uppercase text-slate-500 mb-1">
                Catatan (Opsional)
              </label>
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Kondisi, COD, dll..."
                className="w-full border border-slate-200 rounded-xl px-3 py-2 bg-white outline-none focus:border-violet-500"
              />
            </div>
          </div>

          {/* 2-Column Trade Workspace */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* LEFT: OUTGOING (KAMU KASIH) */}
            <div className="bg-rose-50/40 border border-rose-200/80 rounded-2xl p-3.5 space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-rose-100 text-rose-700">
                    Keluar · Kamu Kasih
                  </span>
                  <div className="text-xs font-extrabold text-slate-900 mt-1">
                    {outgoing.reduce((s, o) => s + o.quantity, 0)} unit · Nilai{" "}
                    <span className="text-rose-700">{formatIDR(totalGivenValue)}</span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowOutPicker((v) => !v)}
                  className="flex items-center gap-1 bg-white hover:bg-rose-50 border border-rose-300 text-rose-700 text-[11px] font-bold px-2.5 py-1.5 rounded-xl transition shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" /> Pilih dari Stok
                </button>
              </div>

              {/* Outgoing Collection Picker */}
              {showOutPicker && (
                <div className="bg-white border border-rose-200 rounded-xl p-2.5 space-y-2 shadow-sm">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                    <input
                      value={outPickerQuery}
                      onChange={(e) => setOutPickerQuery(e.target.value)}
                      placeholder="Cari kartu di Collection aktif..."
                      className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-3 py-1.5 text-xs outline-none focus:bg-white focus:border-violet-500"
                      autoFocus
                    />
                  </div>
                  <div className="max-h-44 overflow-y-auto divide-y divide-slate-100">
                    {availableOutOptions.length === 0 ? (
                      <div className="py-4 text-center text-[11px] text-slate-400">
                        {activeCards.length === 0
                          ? "Collection aktif masih kosong."
                          : "Tidak ada item lain yang cocok."}
                      </div>
                    ) : (
                      availableOutOptions.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => addOutgoingCard(c)}
                          className="w-full py-2 px-1.5 flex items-center gap-2.5 text-left hover:bg-slate-50 rounded-lg transition"
                        >
                          <div className="w-8 h-11 rounded bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[8px] font-bold text-slate-400">
                            {c.imageUrl ? (
                              <img src={c.imageUrl} alt={c.name} className="w-full h-full object-cover" />
                            ) : (
                              c.cardType
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 truncate">{c.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {c.condition} · Stok x{c.quantity} · Target {formatIDR(c.targetPrice)}
                            </p>
                          </div>
                          <span className="text-[10px] font-bold text-rose-600 shrink-0">+ Pilih</span>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* Selected Outgoing Cards */}
              {outgoing.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setShowOutPicker(true)}
                  className="w-full py-7 border border-dashed border-rose-300 rounded-xl bg-white/70 hover:bg-white text-xs text-slate-500 font-semibold transition"
                >
                  + Klik untuk pilih item dari Collection yang mau ditukar
                </button>
              ) : (
                <div className="space-y-2">
                  {outgoing.map((sel) => {
                    const card = cardById.get(sel.cardId);
                    if (!card) return null;
                    const maxQty = Math.max(1, Number(card.quantity || 1));
                    return (
                      <div
                        key={sel.cardId}
                        className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2"
                      >
                        <div className="flex items-start gap-2.5">
                          <div className="w-10 h-14 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[9px] font-bold text-slate-400">
                            {card.imageUrl ? (
                              <img src={card.imageUrl} alt={card.name} className="w-full h-full object-cover" />
                            ) : (
                              card.cardType
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-1">
                              <p className="text-xs font-bold text-slate-900 leading-tight truncate">
                                {card.name}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  setOutgoing((prev) => prev.filter((o) => o.cardId !== sel.cardId))
                                }
                                className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                                title="Hapus dari daftar keluar"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                            <p className="text-[10px] text-slate-500">
                              {card.condition} · {card.tcg} · Stok: x{maxQty}
                            </p>
                            <p className="text-[10px] text-slate-500 mt-0.5">
                              Modal/unit: <b className="text-slate-700">{formatIDR(card.buyPrice)}</b>
                            </p>
                          </div>
                        </div>

                        <div className="grid grid-cols-12 gap-2 items-end pt-1 border-t border-slate-100">
                          <div className="col-span-5">
                            <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                              Qty Keluar
                            </label>
                            <div className="flex items-center border border-slate-200 rounded-lg overflow-hidden bg-slate-50">
                              <button
                                type="button"
                                onClick={() =>
                                  setOutgoing((prev) =>
                                    prev.map((o) =>
                                      o.cardId === sel.cardId
                                        ? { ...o, quantity: Math.max(1, o.quantity - 1) }
                                        : o
                                    )
                                  )
                                }
                                className="px-2 py-1.5 hover:bg-slate-200 text-slate-700"
                              >
                                <Minus className="w-3 h-3" />
                              </button>
                              <span className="flex-1 text-center text-xs font-extrabold">
                                {sel.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  setOutgoing((prev) =>
                                    prev.map((o) =>
                                      o.cardId === sel.cardId
                                        ? { ...o, quantity: Math.min(maxQty, o.quantity + 1) }
                                        : o
                                    )
                                  )
                                }
                                className="px-2 py-1.5 hover:bg-slate-200 text-slate-700"
                              >
                                <Plus className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                          <div className="col-span-7">
                            <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                              Nilai Trade / Unit (Rp)
                            </label>
                            <input
                              value={sel.tradeValueStr}
                              onChange={(e) =>
                                setOutgoing((prev) =>
                                  prev.map((o) =>
                                    o.cardId === sel.cardId
                                      ? { ...o, tradeValueStr: formatDots(e.target.value) }
                                      : o
                                  )
                                )
                              }
                              placeholder="0"
                              className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 outline-none focus:border-violet-500"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="mt-auto pt-2 border-t border-rose-200/70 flex items-center justify-between text-[11px]">
                <span className="text-slate-600">Total Modal Keluar:</span>
                <span className="font-extrabold text-slate-900">{formatIDR(totalGivenCost)}</span>
              </div>
            </div>

            {/* RIGHT: INCOMING (KAMU TERIMA) */}
            <div className="bg-emerald-50/40 border border-emerald-200/80 rounded-2xl p-3.5 space-y-3 flex flex-col">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-700">
                    Masuk · Kamu Terima
                  </span>
                  <div className="text-xs font-extrabold text-slate-900 mt-1">
                    {incoming.reduce((s, it) => s + Math.max(1, it.quantity), 0)} unit · Nilai{" "}
                    <span className="text-emerald-700">{formatIDR(totalReceivedValue)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIncoming((prev) => [...prev, createEmptyReceived()])}
                    className="flex items-center gap-1 bg-white hover:bg-emerald-50 border border-emerald-300 text-emerald-700 text-[11px] font-bold px-2.5 py-1.5 rounded-xl transition"
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Manual
                  </button>
                </div>
              </div>

              {/* Always-Visible Catalog Search Box */}
              <div className="bg-white border border-blue-200 rounded-xl p-2.5 space-y-2 shadow-xs">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-blue-500 absolute left-2.5 top-2.5" />
                  <input
                    value={catQuery}
                    onChange={(e) => setCatQuery(e.target.value)}
                    placeholder="Cari kartu katalog EN/JP (nama / nomor: Charizard, 199/165, OP05-119)..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-lg pl-8 pr-7 py-1.5 text-xs outline-none focus:bg-white focus:border-blue-500"
                  />
                  {catQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setCatQuery("");
                        setCatResults([]);
                      }}
                      className="absolute right-2 top-1.5 w-5 h-5 rounded-full bg-slate-200 hover:bg-slate-300 flex items-center justify-center"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={catTcg}
                    onChange={(e) => setCatTcg(e.target.value)}
                    className="border border-slate-200 rounded-lg px-2 py-1 text-[10px] font-bold bg-slate-50 text-slate-700"
                  >
                    <option value="Semua">Semua TCG</option>
                    <option value="Pokémon">Pokémon</option>
                    <option value="One Piece">One Piece</option>
                    <option value="Yu-Gi-Oh!">Yu-Gi-Oh!</option>
                  </select>
                  <div className="flex gap-1">
                    {(
                      [
                        { id: "ALL", label: "EN & JP" },
                        { id: "EN", label: "EN" },
                        { id: "JP", label: "JP" },
                      ] as const
                    ).map((lg) => (
                      <button
                        key={lg.id}
                        type="button"
                        onClick={() => setCatLang(lg.id)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border transition ${
                          catLang === lg.id
                            ? "bg-blue-600 text-white border-blue-600"
                            : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                      >
                        {lg.label}
                      </button>
                    ))}
                  </div>
                </div>

                {(catLoading || catQuery.trim().length > 0) && (
                  <div className="max-h-52 overflow-y-auto divide-y divide-slate-100 border-t border-slate-100 pt-1">
                    {catLoading ? (
                      <div className="py-4 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                        <span>Mencari katalog EN & JP...</span>
                      </div>
                    ) : catResults.length === 0 ? (
                      <div className="py-3 text-center text-[11px] text-slate-400">
                        Tidak ditemukan di katalog. Kamu bisa langsung isi manual di bawah.
                      </div>
                    ) : (
                      catResults.map((c) => {
                        const img = c.imageUrl || c.image_url || "";
                        const langTag = detectCardLanguage(c);
                        const numLabel = c.number || c.card_number || "";
                        return (
                          <div
                            key={c.id}
                            className="py-2 px-1 flex items-center gap-2 hover:bg-blue-50/40 rounded-lg transition"
                          >
                            <div className="w-8 h-11 rounded bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[8px] font-bold text-slate-400">
                              {img ? (
                                <img src={img} alt={c.name} loading="lazy" className="w-full h-full object-cover" />
                              ) : (
                                c.tcg || "TCG"
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1 flex-wrap">
                                <span
                                  className={`text-[9px] font-extrabold px-1 rounded shrink-0 ${
                                    langTag === "JP"
                                      ? "bg-rose-100 text-rose-700"
                                      : "bg-blue-50 text-blue-700"
                                  }`}
                                >
                                  {langTag}
                                </span>
                                {c.variant && (
                                  <span
                                    className={`text-[8px] font-extrabold px-1 rounded border shrink-0 ${getVariantBadgeClass(
                                      c.variant
                                    )}`}
                                  >
                                    {c.variant}
                                  </span>
                                )}
                                <p className="text-[11px] font-bold text-slate-900 truncate">
                                  {c.name} {numLabel ? `#${numLabel}` : ""}
                                </p>
                              </div>
                              <p className="text-[10px] text-slate-500 truncate">
                                {c.tcg} · {c.set || c.set_name || "-"}
                                {c.rawPrice > 0 ? ` · RAW ${formatIDR(c.rawPrice)}` : ""}
                              </p>
                            </div>
                            <div className="flex flex-col gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => addCatalogCardToIncoming(c, false)}
                                className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-emerald-100 hover:bg-emerald-200 text-emerald-800 transition"
                              >
                                + RAW
                              </button>
                              <button
                                type="button"
                                onClick={() => addCatalogCardToIncoming(c, true)}
                                className="text-[10px] font-extrabold px-2 py-1 rounded-md bg-blue-100 hover:bg-blue-200 text-blue-800 transition"
                              >
                                + PSA 10
                              </button>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Incoming Items List */}
              {incoming.length === 0 ? (
                <button
                  type="button"
                  onClick={() => setIncoming([createEmptyReceived()])}
                  className="w-full py-6 border border-dashed border-emerald-300 rounded-xl bg-white/70 hover:bg-white text-xs text-slate-500 font-semibold transition"
                >
                  Belum ada item masuk. Cari dari katalog di atas atau klik di sini untuk input manual.
                </button>
              ) : (
              <div className="space-y-2.5">
                {incoming.map((item, idx) => {
                  const computedCost = autoUnitCosts[idx] ?? 0;
                  const isPhotoOpen = expandedPhotoId === item.tempId;
                  return (
                    <div
                      key={item.tempId}
                      className="bg-white border border-slate-200 rounded-xl p-2.5 space-y-2 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {item.imageUrl && (
                            <img
                              src={item.imageUrl}
                              alt={item.name || "Card"}
                              className="w-7 h-10 rounded object-cover border border-slate-200 shrink-0"
                            />
                          )}
                          <span className="text-[10px] font-extrabold text-emerald-700 uppercase">
                            Item Masuk #{idx + 1}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedPhotoId(isPhotoOpen ? null : item.tempId)
                            }
                            className="text-[10px] font-bold text-slate-500 hover:text-blue-600 flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-slate-100"
                          >
                            <ImageIcon className="w-3 h-3" /> Foto
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setIncoming((prev) =>
                                prev.filter((x) => x.tempId !== item.tempId)
                              )
                            }
                            title="Hapus item masuk ini"
                            className="bg-rose-50 hover:bg-rose-100 text-rose-600 p-1 rounded-md transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* TCG + Category + Lang */}
                      <div className="grid grid-cols-3 gap-1.5">
                        <select
                          value={item.tcg}
                          onChange={(e) => updateIncoming(item.tempId, { tcg: e.target.value })}
                          className="border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold bg-white"
                        >
                          <option value="Pokémon">Pokémon</option>
                          <option value="One Piece">One Piece</option>
                          <option value="Yu-Gi-Oh!">Yu-Gi-Oh!</option>
                        </select>
                        <select
                          value={item.cardType}
                          onChange={(e) =>
                            updateIncoming(item.tempId, {
                              cardType: e.target.value as TradeDraftReceivedInput["cardType"],
                            })
                          }
                          className="border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold bg-white"
                        >
                          <option value="RAW">RAW</option>
                          <option value="SLAB">SLAB</option>
                          <option value="BOX">BOX</option>
                          <option value="PACK">PACK</option>
                        </select>
                        <select
                          value={item.lang}
                          onChange={(e) =>
                            updateIncoming(item.tempId, { lang: e.target.value as "EN" | "JP" })
                          }
                          className="border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold bg-white"
                        >
                          <option value="EN">EN</option>
                          <option value="JP">JP</option>
                        </select>
                      </div>

                      {item.cardType === "SLAB" && (
                        <div className="grid grid-cols-2 gap-1.5">
                          <select
                            value={item.gradeCompany}
                            onChange={(e) =>
                              updateIncoming(item.tempId, {
                                gradeCompany: e.target.value,
                                gradeValue: GRADING_SCALE[e.target.value]?.[0] || "10",
                              })
                            }
                            className="border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold bg-white"
                          >
                            {GRADING_COMPANIES.map((gc) => (
                              <option key={gc} value={gc}>
                                {gc}
                              </option>
                            ))}
                          </select>
                          <select
                            value={item.gradeValue}
                            onChange={(e) =>
                              updateIncoming(item.tempId, { gradeValue: e.target.value })
                            }
                            className="border border-slate-200 rounded-lg px-2 py-1.5 text-[11px] font-semibold bg-white"
                          >
                            {(GRADING_SCALE[item.gradeCompany] || GRADING_SCALE.PSA).map((gv) => (
                              <option key={gv} value={gv}>
                                {gv}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Name */}
                      <input
                        required
                        value={item.name}
                        onChange={(e) => updateIncoming(item.tempId, { name: e.target.value })}
                        placeholder="Nama kartu / produk yang diterima *"
                        className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold outline-none focus:border-emerald-500"
                      />

                      {/* Set + Qty */}
                      <div className="grid grid-cols-12 gap-1.5">
                        <input
                          value={item.set}
                          onChange={(e) => updateIncoming(item.tempId, { set: e.target.value })}
                          placeholder="Nama Set (opsional)"
                          className="col-span-8 border border-slate-200 rounded-lg px-2.5 py-1.5 text-[11px] outline-none focus:border-emerald-500"
                        />
                        <div className="col-span-4 flex items-center gap-1">
                          <span className="text-[10px] font-bold text-slate-400">Qty</span>
                          <input
                            type="text"
                            inputMode="numeric"
                            pattern="[0-9]*"
                            required
                            value={item.quantity}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, "");
                              updateIncoming(item.tempId, {
                                quantity: Math.max(1, parseInt(digits || "1", 10) || 1),
                              });
                            }}
                            className="w-full border border-slate-200 rounded-lg px-2 py-1.5 text-xs font-bold text-center outline-none focus:border-emerald-500"
                          />
                        </div>
                      </div>

                      {/* Trade Value + Target Price */}
                      <div className="grid grid-cols-2 gap-1.5">
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                            Nilai Trade / Unit (Rp)
                          </label>
                          <input
                            value={formatDots(item.tradeValue)}
                            onChange={(e) => {
                              const val = parseDots(e.target.value);
                              updateIncoming(item.tempId, {
                                tradeValue: val,
                                targetPrice:
                                  item.targetPrice === 0 || item.targetPrice === item.tradeValue
                                    ? val
                                    : item.targetPrice,
                              });
                            }}
                            placeholder="1.000.000"
                            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold outline-none focus:border-emerald-500"
                          />
                        </div>
                        <div>
                          <label className="block text-[9px] font-bold text-slate-400 uppercase mb-0.5">
                            Target Jual / Unit (Rp)
                          </label>
                          <input
                            value={formatDots(item.targetPrice)}
                            onChange={(e) =>
                              updateIncoming(item.tempId, {
                                targetPrice: parseDots(e.target.value),
                              })
                            }
                            placeholder="1.200.000"
                            className="w-full border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-bold text-blue-700 outline-none focus:border-blue-500"
                          />
                        </div>
                      </div>

                      {/* Modal / Unit (auto or manual override) */}
                      <div className="bg-slate-50 border border-slate-200/80 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-semibold text-slate-500">
                            Modal Masuk / Unit{" "}
                            {item.manualBuyPrice === null ? (
                              <span className="text-[9px] font-bold text-violet-600">(Auto)</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  updateIncoming(item.tempId, { manualBuyPrice: null })
                                }
                                className="text-[9px] font-bold text-blue-600 underline ml-1"
                              >
                                Reset Auto
                              </button>
                            )}
                          </span>
                        </div>
                        <input
                          value={formatDots(computedCost)}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/\D/g, "");
                            updateIncoming(item.tempId, {
                              manualBuyPrice: raw === "" ? null : Number(raw),
                            });
                          }}
                          className="w-28 text-right bg-white border border-slate-200 rounded-md px-2 py-1 text-[11px] font-extrabold text-slate-900 outline-none focus:border-violet-500"
                        />
                      </div>

                      {/* Optional Photo Picker */}
                      {isPhotoOpen && (
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-2 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] font-bold text-slate-600">
                              Foto Item Masuk
                            </span>
                            {item.imageUrl && (
                              <button
                                type="button"
                                onClick={() => updateIncoming(item.tempId, { imageUrl: "" })}
                                className="text-[10px] font-bold text-rose-600"
                              >
                                Hapus
                              </button>
                            )}
                          </div>
                          <label className="flex items-center justify-center gap-1.5 bg-white border border-dashed border-slate-300 hover:border-blue-500 rounded-lg py-1.5 px-2 cursor-pointer text-[10px] font-semibold text-slate-700">
                            <Upload className="w-3 h-3 text-blue-600" />
                            <span>Upload dari Galeri</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => handleIncomingPhotoUpload(item.tempId, e)}
                              className="hidden"
                            />
                          </label>
                          <input
                            value={item.imageUrl.startsWith("data:") ? "" : item.imageUrl}
                            onChange={(e) =>
                              updateIncoming(item.tempId, { imageUrl: e.target.value })
                            }
                            placeholder="Atau tempel URL foto (https://...)"
                            className="w-full bg-white border border-slate-200 rounded-lg px-2 py-1 text-[11px]"
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
              )}

              <div className="mt-auto pt-2 border-t border-emerald-200/70 flex items-center justify-between text-[11px]">
                <span className="text-slate-600">Total Modal Masuk (Inventory Baru):</span>
                <span className="font-extrabold text-slate-900">{formatIDR(totalNewModal)}</span>
              </div>
            </div>
          </div>

          {/* CASH TOP-UP SECTION */}
          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  Selisih Cash / Tukar Tambah (Opsional)
                </p>
                <p className="text-[10px] text-slate-500">
                  Otomatis tercatat di Laporan Keuangan & menyesuaikan modal kartu masuk.
                </p>
              </div>
              {rawValueGap !== 0 && (
                <button
                  type="button"
                  onClick={handleAutoFillCash}
                  className="flex items-center gap-1 text-[10px] font-bold bg-violet-100 hover:bg-violet-200 text-violet-800 px-2.5 py-1.5 rounded-lg transition"
                >
                  <Sparkles className="w-3 h-3" />
                  Isi otomatis:{" "}
                  {rawValueGap > 0
                    ? `Terima ${formatIDR(rawValueGap)}`
                    : `Bayar ${formatIDR(Math.abs(rawValueGap))}`}
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: "NONE", label: "Tukar Pas (Rp 0)" },
                  { id: "CASH_IN", label: "+ Terima Cash" },
                  { id: "CASH_OUT", label: "- Bayar Cash" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setCashDirection(opt.id);
                    if (opt.id === "NONE") setCashAmountStr("");
                  }}
                  className={`py-2 px-2 rounded-xl text-[11px] font-bold border transition ${
                    cashDirection === opt.id
                      ? opt.id === "CASH_IN"
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-sm"
                        : opt.id === "CASH_OUT"
                        ? "bg-rose-600 text-white border-rose-600 shadow-sm"
                        : "bg-slate-900 text-white border-slate-900 shadow-sm"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {cashDirection !== "NONE" && (
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  {cashDirection === "CASH_IN"
                    ? "Nominal Cash yang Kamu Terima (Masuk ke Pemasukan Keuangan)"
                    : "Nominal Cash yang Kamu Bayarkan (Masuk ke Pengeluaran Keuangan)"}
                </label>
                <input
                  required
                  value={cashAmountStr}
                  onChange={(e) => setCashAmountStr(formatDots(e.target.value))}
                  placeholder="Contoh: 250.000"
                  className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-xs font-extrabold outline-none focus:border-violet-500"
                />
              </div>
            )}
          </div>

          {/* LIVE SUMMARY BAR */}
          <div className="bg-slate-900 text-white rounded-2xl p-4 space-y-2.5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="bg-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-slate-300">Nilai Keluar</div>
                <div className="font-extrabold mt-0.5">{formatIDR(totalGivenValue)}</div>
              </div>
              <div className="bg-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-slate-300">Nilai Masuk</div>
                <div className="font-extrabold text-emerald-300 mt-0.5">
                  {formatIDR(totalReceivedValue)}
                </div>
              </div>
              <div className="bg-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-slate-300">Selisih Cash</div>
                <div
                  className={`font-extrabold mt-0.5 ${
                    cashIn > 0
                      ? "text-emerald-300"
                      : cashOut > 0
                      ? "text-rose-300"
                      : "text-slate-200"
                  }`}
                >
                  {cashIn > 0
                    ? `+${formatIDR(cashIn)}`
                    : cashOut > 0
                    ? `-${formatIDR(cashOut)}`
                    : "Tukar Pas"}
                </div>
              </div>
              <div className="bg-white/10 rounded-xl p-2.5">
                <div className="text-[10px] text-slate-300">Selisih Nilai Deal</div>
                <div
                  className={`font-extrabold mt-0.5 ${
                    netValueDiff > 0
                      ? "text-emerald-300"
                      : netValueDiff < 0
                      ? "text-rose-300"
                      : "text-slate-200"
                  }`}
                >
                  {netValueDiff > 0 ? "+" : ""}
                  {formatIDR(netValueDiff)}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition"
              >
                Batal
              </button>
              <button
                type="submit"
                className="px-5 py-2.5 rounded-xl bg-violet-500 hover:bg-violet-400 text-white text-xs font-extrabold shadow-md flex items-center justify-center gap-1.5 transition"
              >
                <ArrowLeftRight className="w-4 h-4" />{" "}
                {editingTrade ? "Simpan Perubahan Trade" : "Konfirmasi Trade"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
