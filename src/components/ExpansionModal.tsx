import { useState } from 'react';
import {
  X,
  Building2,
  CheckCircle2,
  Lock,
  Sparkles,
  DollarSign,
  AlertCircle,
  Clock,
  Award,
} from 'lucide-react';
import type {
  ExpansionStateSnapshot,
  ExpansionZoneId,
  LifetimeStatsSnapshot,
  ProgressionStateSnapshot,
} from '../game/types';

interface ExpansionModalProps {
  money: number;
  progression: ProgressionStateSnapshot;
  expansions: ExpansionStateSnapshot;
  lifetimeStats: LifetimeStatsSnapshot;
  onPurchaseExpansion: (zoneId: ExpansionZoneId) => { ok: boolean; message: string };
  onClose: () => void;
}

export function ExpansionModal({
  money,
  progression,
  expansions,
  lifetimeStats,
  onPurchaseExpansion,
  onClose,
}: ExpansionModalProps) {
  const [confirmZoneId, setConfirmZoneId] = useState<ExpansionZoneId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const activeZonesCount = expansions.zones.filter((z) => !z.isLockedFuture).length;

  const handleConfirmPurchase = (zoneId: ExpansionZoneId) => {
    const res = onPurchaseExpansion(zoneId);
    setFeedback({ ok: res.ok, text: res.message });
    setConfirmZoneId(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-2.5 sm:p-5">
      <div className="cartoon-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#fffdf7] text-slate-900">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 bg-teal-50 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-900 bg-teal-600 text-white shadow-[0_3px_0_#1e293b]">
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate">
                Store Expansion Zones
              </h2>
              <p className="text-xs font-semibold text-slate-600 truncate">
                Lv.{progression.storeLevel} {progression.storeTitle} · {expansions.unlockedCount}/
                {activeZonesCount} physical zones unlocked
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center gap-1 rounded-xl border-2 border-slate-900 bg-emerald-50 px-3 py-1.5 font-mono-num text-sm font-bold text-emerald-800">
              <DollarSign className="h-4 w-4 text-emerald-600" />
              {money.toLocaleString('en-US', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Store Expansion Modal"
              className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {/* Lifetime Store Record Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border-2 border-slate-900 bg-amber-50 p-3">
              <div className="flex items-center gap-1 text-[11px] font-bold uppercase text-amber-800">
                <Award className="h-3.5 w-3.5" />
                Store Level
              </div>
              <div className="font-display text-lg font-bold text-slate-900">
                Level {progression.storeLevel}/{progression.maxStoreLevel}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-slate-900 bg-sky-50 p-3">
              <div className="text-[11px] font-bold uppercase text-sky-800">
                Lifetime Sales
              </div>
              <div className="font-mono-num text-lg font-bold text-slate-900">
                {lifetimeStats.lifetimeTransactions} tx
              </div>
            </div>
            <div className="rounded-2xl border-2 border-slate-900 bg-emerald-50 p-3">
              <div className="text-[11px] font-bold uppercase text-emerald-800">
                Lifetime Revenue
              </div>
              <div className="font-mono-num text-lg font-bold text-emerald-800">
                ${lifetimeStats.lifetimeRevenue.toFixed(0)}
              </div>
            </div>
            <div className="rounded-2xl border-2 border-slate-900 bg-teal-50 p-3">
              <div className="text-[11px] font-bold uppercase text-teal-800">
                Expansion Spend
              </div>
              <div className="font-mono-num text-lg font-bold text-teal-900">
                ${expansions.totalExpansionSpend.toFixed(0)}
              </div>
            </div>
          </div>

          {feedback && (
            <div
              className={`flex items-center gap-2.5 rounded-2xl border-2 px-4 py-2.5 text-sm font-bold ${
                feedback.ok
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-rose-700 bg-rose-50 text-rose-900'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          {/* Zone Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {expansions.zones.map((zone) => {
              const isConfirming = confirmZoneId === zone.id;
              const canBuy =
                !zone.isLockedFuture &&
                !zone.purchased &&
                !zone.isLevelLocked &&
                zone.canAfford;

              return (
                <div
                  key={zone.id}
                  className={`flex flex-col justify-between rounded-2xl border-2 p-4 space-y-3 ${
                    zone.purchased
                      ? 'border-emerald-700 bg-emerald-50/70'
                      : zone.isLockedFuture
                        ? 'border-slate-300 bg-slate-100/90'
                        : zone.isLevelLocked
                          ? 'border-slate-300 bg-slate-50'
                          : 'border-slate-900 bg-white'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-bold uppercase tracking-wide text-teal-700">
                          {zone.zoneLabel}
                        </span>
                        <h3 className="font-display text-base font-bold text-slate-900 leading-tight">
                          {zone.name}
                        </h3>
                      </div>

                      {zone.purchased ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border-2 border-emerald-800 bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white shrink-0">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Unlocked
                        </span>
                      ) : zone.isLockedFuture ? (
                        <span className="inline-flex items-center gap-1 rounded-xl border-2 border-slate-400 bg-slate-200 px-2.5 py-1 text-xs font-bold text-slate-700 shrink-0">
                          <Clock className="h-3.5 w-3.5" />
                          Future
                        </span>
                      ) : (
                        <span className="rounded-xl border-2 border-slate-900 bg-amber-100 px-2.5 py-1 font-mono-num text-sm font-bold text-slate-900 shrink-0">
                          ${zone.cost.toFixed(0)}
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-slate-600 leading-relaxed">
                      {zone.description}
                    </p>

                    <div className="rounded-xl border border-slate-300 bg-white/90 px-3 py-2 text-xs font-bold text-slate-800 flex items-start gap-2">
                      <Sparkles className="h-3.5 w-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>{zone.effectSummary}</span>
                    </div>

                    {zone.futureNote && (
                      <div className="rounded-xl border border-slate-300 bg-slate-200/70 px-3 py-2 text-[11px] font-semibold text-slate-600">
                        {zone.futureNote}
                      </div>
                    )}
                  </div>

                  {/* Footer CTA */}
                  <div className="pt-1">
                    {zone.purchased ? (
                      <div className="flex h-11 items-center justify-between rounded-xl border-2 border-emerald-700 bg-emerald-100 px-3.5 text-xs font-bold text-emerald-900">
                        <span>Built in Supermarket</span>
                        {zone.purchasedDay && (
                          <span className="font-mono-num">
                            Day {zone.purchasedDay} · {zone.purchasedTime}
                          </span>
                        )}
                      </div>
                    ) : zone.isLockedFuture ? (
                      <div className="flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-200 px-3 text-xs font-bold text-slate-600">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Locked Future Expansion</span>
                      </div>
                    ) : zone.isLevelLocked ? (
                      <div className="flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-100 px-3 text-xs font-bold text-slate-600">
                        <Lock className="h-3.5 w-3.5" />
                        <span>Requires Store Level {zone.requiredStoreLevel}</span>
                      </div>
                    ) : isConfirming ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmPurchase(zone.id)}
                          className="cartoon-btn flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 font-display text-sm font-bold text-white cursor-pointer"
                        >
                          Confirm Build (-${zone.cost.toFixed(0)})
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmZoneId(null)}
                          className="h-11 rounded-xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 px-3 text-xs font-bold text-slate-800 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={!canBuy}
                        onClick={() => setConfirmZoneId(zone.id)}
                        className={`w-full h-11 rounded-xl font-display text-sm font-bold transition-colors ${
                          canBuy
                            ? 'cartoon-btn bg-teal-600 hover:bg-teal-500 text-white cursor-pointer'
                            : 'border-2 border-slate-300 bg-slate-100 text-slate-400 cursor-not-allowed'
                        }`}
                      >
                        {zone.canAfford
                          ? `Unlock & Build ($${zone.cost.toFixed(0)})`
                          : `Insufficient Funds (Need $${(zone.cost - money).toFixed(2)} More)`}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
