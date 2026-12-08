"use client";

import React, { useMemo, useState } from "react";
import { ArrowLeftRight, ArrowRight, Pencil, RotateCcw, Search, X } from "lucide-react";
import { TradeRecord } from "@/lib/trade";

function formatIDR(n: number) {
  return "Rp " + Math.round(Number(n || 0)).toLocaleString("id-ID");
}

function formatShortIDR(n: number) {
  const val = Number(n || 0);
  const sign = val < 0 ? "-" : "";
  const abs = Math.abs(val);
  if (abs >= 1000000) return sign + "Rp " + (abs / 1000000).toFixed(2).replace(".", ",") + "M";
  if (abs >= 1000) return sign + "Rp " + Math.round(abs / 1000) + "K";
  return sign + "Rp " + abs;
}

interface TradeHistoryViewProps {
  trades: TradeRecord[];
  onStartNewTrade: () => void;
  onRequestEditTrade: (trade: TradeRecord) => void;
  onRequestUndoTrade: (trade: TradeRecord) => void;
}

export default function TradeHistoryView({
  trades,
  onStartNewTrade,
  onRequestEditTrade,
  onRequestUndoTrade,
}: TradeHistoryViewProps) {
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return trades;
    return trades.filter((tr) => {
      if (String(tr.partner || "").toLowerCase().includes(q)) return true;
      if (String(tr.note || "").toLowerCase().includes(q)) return true;
      if (tr.givenItems.some((g) => g.cardName.toLowerCase().includes(q))) return true;
      if (tr.receivedItems.some((r) => r.name.toLowerCase().includes(q))) return true;
      return false;
    });
  }, [trades, query]);

  const stats = useMemo(() => {
    let totalGivenVal = 0;
    let totalReceivedVal = 0;
    let netCash = 0;
    let netDeal = 0;
    for (const tr of trades) {
      totalGivenVal += Number(tr.totalGivenValue || 0);
      totalReceivedVal += Number(tr.totalReceivedValue || 0);
      if (tr.cashDirection === "CASH_IN") netCash += Number(tr.cashAmount || 0);
      if (tr.cashDirection === "CASH_OUT") netCash -= Number(tr.cashAmount || 0);
      netDeal += Number(tr.netValueDiff || 0);
    }
    return { totalGivenVal, totalReceivedVal, netCash, netDeal };
  }, [trades]);

  if (trades.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
        <div className="w-11 h-11 rounded-2xl bg-violet-50 text-violet-600 flex items-center justify-center mx-auto">
          <ArrowLeftRight className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="text-sm font-extrabold text-slate-900">Belum Ada Riwayat Trade</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Catat pertukaran kartu (1-to-1, multi-card, maupun tukar tambah dengan cash) langsung
            dari Collection. Modal kartu baru & arus kas otomatis terhitung.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartNewTrade}
          className="inline-flex items-center gap-1.5 bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold px-4 py-2.5 rounded-xl transition shadow-sm"
        >
          <ArrowLeftRight className="w-4 h-4" /> Buat Trade Pertama
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Trade</p>
          <p className="text-base font-extrabold text-slate-900 mt-0.5">{trades.length}x</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Total Nilai Masuk</p>
          <p className="text-base font-extrabold text-emerald-700 mt-0.5">
            {formatShortIDR(stats.totalReceivedVal)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Net Cash Trade</p>
          <p
            className={`text-base font-extrabold mt-0.5 ${
              stats.netCash > 0
                ? "text-emerald-700"
                : stats.netCash < 0
                ? "text-rose-600"
                : "text-slate-700"
            }`}
          >
            {stats.netCash > 0 ? "+" : ""}
            {formatShortIDR(stats.netCash)}
          </p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5">
          <p className="text-[10px] font-bold uppercase text-slate-400">Akumulasi Selisih Deal</p>
          <p
            className={`text-base font-extrabold mt-0.5 ${
              stats.netDeal >= 0 ? "text-violet-700" : "text-rose-600"
            }`}
          >
            {stats.netDeal > 0 ? "+" : ""}
            {formatShortIDR(stats.netDeal)}
          </p>
        </div>
      </div>

      {/* Filter */}
      <div className="relative max-w-md">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari riwayat trade berdasarkan kartu / partner..."
          className="w-full bg-white border border-slate-200 text-xs rounded-xl pl-9 pr-8 py-2 outline-none focus:border-violet-500"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery("")}
            className="absolute right-2 top-2 w-5 h-5 rounded-full bg-slate-200 flex items-center justify-center"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Trade Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
          Tidak ada riwayat trade yang cocok dengan &ldquo;{query}&rdquo;.
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((tr) => {
            const diff = Number(tr.netValueDiff || 0);
            return (
              <div
                key={tr.id}
                className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs"
              >
                {/* Top bar */}
                <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-extrabold text-slate-900">{tr.date}</span>
                    {tr.partner && tr.partner !== "-" && (
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">
                        Partner: {tr.partner}
                      </span>
                    )}
                    {tr.cashDirection === "CASH_IN" && tr.cashAmount > 0 && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700">
                        + Cash Masuk {formatIDR(tr.cashAmount)}
                      </span>
                    )}
                    {tr.cashDirection === "CASH_OUT" && tr.cashAmount > 0 && (
                      <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">
                        - Cash Keluar {formatIDR(tr.cashAmount)}
                      </span>
                    )}
                    {tr.cashDirection === "NONE" && (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600">
                        Tukar Pas
                      </span>
                    )}
                    <span
                      className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                        diff > 0
                          ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                          : diff < 0
                          ? "bg-rose-50 text-rose-700 border border-rose-200"
                          : "bg-slate-100 text-slate-600"
                      }`}
                    >
                      Deal: {diff > 0 ? "+" : ""}
                      {formatIDR(diff)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onRequestEditTrade(tr)}
                      className="flex items-center gap-1 text-[11px] font-bold text-blue-600 hover:bg-blue-50 px-2.5 py-1 rounded-lg transition"
                      title="Edit data trade ini"
                    >
                      <Pencil className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => onRequestUndoTrade(tr)}
                      className="flex items-center gap-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 px-2.5 py-1 rounded-lg transition"
                      title="Batalkan / hapus trade dan kembalikan stok"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Hapus
                    </button>
                  </div>
                </div>

                {/* Body: Given -> Received */}
                <div className="p-3.5 grid grid-cols-1 md:grid-cols-11 gap-3 items-start">
                  {/* Given */}
                  <div className="md:col-span-5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-rose-700">
                      <span>Keluar (Kamu Kasih)</span>
                      <span>Nilai {formatIDR(tr.totalGivenValue)}</span>
                    </div>
                    <div className="space-y-1.5">
                      {tr.givenItems.map((g, i) => (
                        <div
                          key={`${g.cardId}_${i}`}
                          className="flex items-center gap-2.5 bg-rose-50/40 border border-rose-100 rounded-xl p-2"
                        >
                          <div className="w-9 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[9px] font-bold text-slate-400">
                            {g.imageUrl ? (
                              <img src={g.imageUrl} alt={g.cardName} className="w-full h-full object-cover" />
                            ) : (
                              g.cardType
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {g.cardName}{" "}
                              <span className="text-[10px] font-extrabold text-rose-700">
                                x{g.quantity}
                              </span>
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {g.condition} · {g.tcg}
                            </p>
                            <p className="text-[10px] text-slate-600">
                              Nilai: <b>{formatIDR(g.tradeValue)}</b> · Modal:{" "}
                              {formatIDR(g.buyPrice)}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Center arrow */}
                  <div className="md:col-span-1 flex items-center justify-center py-1 md:pt-8">
                    <div className="w-8 h-8 rounded-full bg-violet-100 text-violet-700 flex items-center justify-center">
                      <ArrowRight className="w-4 h-4 rotate-90 md:rotate-0" />
                    </div>
                  </div>

                  {/* Received */}
                  <div className="md:col-span-5 space-y-2">
                    <div className="flex items-center justify-between text-[10px] font-extrabold uppercase text-emerald-700">
                      <span>Masuk (Kamu Terima)</span>
                      <span>Nilai {formatIDR(tr.totalReceivedValue)}</span>
                    </div>
                    <div className="space-y-1.5">
                      {tr.receivedItems.map((r, i) => (
                        <div
                          key={`${r.createdCardId}_${i}`}
                          className="flex items-center gap-2.5 bg-emerald-50/40 border border-emerald-100 rounded-xl p-2"
                        >
                          <div className="w-9 h-12 rounded-lg bg-slate-100 overflow-hidden shrink-0 flex items-center justify-center text-[9px] font-bold text-slate-400">
                            {r.imageUrl ? (
                              <img src={r.imageUrl} alt={r.name} className="w-full h-full object-cover" />
                            ) : (
                              r.cardType
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-slate-900 truncate">
                              {r.name}{" "}
                              <span className="text-[10px] font-extrabold text-emerald-700">
                                x{r.quantity}
                              </span>
                            </p>
                            <p className="text-[10px] text-slate-500 truncate">
                              {r.condition} · {r.tcg}
                            </p>
                            <p className="text-[10px] text-slate-600">
                              Nilai: <b>{formatIDR(r.tradeValue)}</b> · Modal Baru:{" "}
                              <b className="text-slate-900">{formatIDR(r.buyPrice)}</b>
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>

                {tr.note && (
                  <div className="px-4 py-2 bg-slate-50/70 border-t border-slate-100 text-[11px] text-slate-600">
                    <span className="font-bold text-slate-700">Catatan:</span> {tr.note}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
