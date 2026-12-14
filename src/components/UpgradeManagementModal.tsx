import { useState } from 'react';
import {
  X,
  TrendingUp,
  Briefcase,
  Package,
  HeartHandshake,
  Paintbrush,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Award,
  Star,
} from 'lucide-react';
import { UPGRADE_CATEGORY_META } from '../game/progression/UpgradeManager';
import type {
  ProgressionStateSnapshot,
  UpgradeCategory,
  UpgradeId,
} from '../game/types';

interface UpgradeManagementModalProps {
  day: number;
  formattedTime: string;
  money: number;
  progression: ProgressionStateSnapshot;
  onPurchaseUpgrade: (upgradeId: UpgradeId) => { ok: boolean; message: string };
  onOpenProgression: () => void;
  onClose: () => void;
}

const CATEGORY_ORDER: UpgradeCategory[] = [
  'business',
  'inventory',
  'customer_experience',
  'appearance',
];

function CategoryIcon({ category }: { category: UpgradeCategory }) {
  if (category === 'business') return <Briefcase className="h-4 w-4 shrink-0" />;
  if (category === 'inventory') return <Package className="h-4 w-4 shrink-0" />;
  if (category === 'customer_experience') return <HeartHandshake className="h-4 w-4 shrink-0" />;
  return <Paintbrush className="h-4 w-4 shrink-0" />;
}

export function UpgradeManagementModal({
  day,
  formattedTime,
  money,
  progression,
  onPurchaseUpgrade,
  onOpenProgression,
  onClose,
}: UpgradeManagementModalProps) {
  const [activeCategory, setActiveCategory] = useState<UpgradeCategory>('business');
  const [confirmId, setConfirmId] = useState<UpgradeId | null>(null);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const visibleUpgrades = progression.upgrades.filter((u) => u.category === activeCategory);
  const catMeta = UPGRADE_CATEGORY_META[activeCategory];

  const handleConfirmPurchase = (id: UpgradeId) => {
    const res = onPurchaseUpgrade(id);
    setConfirmId(null);
    setStatusMessage({ ok: res.ok, text: res.message });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-emerald-600 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <TrendingUp className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                STORE UPGRADES
              </h2>
              <div className="text-xs font-semibold text-emerald-100 truncate">
                Day {day} · {formattedTime} · Store Lv.{progression.storeLevel} ({progression.storeTitle})
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenProgression}
              className="cartoon-btn flex h-11 items-center gap-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 px-3.5 font-display text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Award className="h-4 w-4" />
              <span className="hidden sm:inline">Levels &amp; Rep</span>
              <span className="sm:hidden">Progress</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close store upgrades"
              className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="p-4 sm:px-6 bg-amber-50/80 border-b-2 border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Store Level</div>
            <div className="flex items-baseline justify-between gap-1">
              <span className="font-mono-num text-base sm:text-lg font-bold text-slate-900">
                Lv.{progression.storeLevel} / {progression.maxStoreLevel}
              </span>
              <span className="font-mono-num text-xs font-bold text-emerald-700">
                {progression.overallLevelProgressPct}%
              </span>
            </div>
            <div className="mt-1 h-2 w-full rounded-full bg-slate-200 overflow-hidden border border-slate-300">
              <div
                className="h-full bg-emerald-500"
                style={{ width: `${progression.overallLevelProgressPct}%` }}
              />
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Reputation</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-amber-700 flex items-center gap-1">
              <Star className="h-4 w-4 fill-amber-400 text-amber-600 shrink-0" />
              <span>{progression.reputation.score} / 100</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500 capitalize">
              Trend: {progression.reputation.trend}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Available Cash</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-emerald-700">
              ${money.toFixed(2)}
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              Upgrades deduct cleanly
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Upgrades Owned</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900">
              {progression.totalUpgradesPurchased} tiers
            </div>
            <div className="text-[11px] font-semibold text-slate-500 font-mono-num">
              Invested ${progression.totalUpgradeSpend.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Category Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-white border-b-2 border-slate-200 flex items-center gap-2 overflow-x-auto">
          {CATEGORY_ORDER.map((cat) => {
            const active = cat === activeCategory;
            const catItems = progression.upgrades.filter((u) => u.category === cat);
            const ownedTiers = catItems.reduce((acc, u) => acc + u.currentLevel, 0);
            const maxTiers = catItems.reduce((acc, u) => acc + u.maxLevel, 0);
            return (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setConfirmId(null);
                }}
                className={`cartoon-btn flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                }`}
              >
                <CategoryIcon category={cat} />
                <span>{UPGRADE_CATEGORY_META[cat].shortLabel}</span>
                <span
                  className={`font-mono-num text-xs px-1.5 py-0.5 rounded-md ${
                    active ? 'bg-emerald-500 text-slate-950' : 'bg-white text-slate-700'
                  }`}
                >
                  {ownedTiers}/{maxTiers}
                </span>
              </button>
            );
          })}
        </div>

        {/* Upgrade Grid Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">{catMeta.label}</h3>
              <p className="text-xs font-semibold text-slate-600">{catMeta.description}</p>
            </div>
          </div>

          {statusMessage && (
            <div
              className={`rounded-2xl border-2 px-4 py-2.5 text-sm font-bold flex items-center gap-2 ${
                statusMessage.ok
                  ? 'border-emerald-700 bg-emerald-50 text-emerald-900'
                  : 'border-rose-700 bg-rose-50 text-rose-900'
              }`}
            >
              {statusMessage.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
              )}
              <span>{statusMessage.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {visibleUpgrades.map((upg) => {
              const isConfirming = confirmId === upg.id;
              const shortfall =
                upg.nextCost !== null ? Math.max(0, upg.nextCost - money) : 0;

              return (
                <div
                  key={upg.id}
                  className={`rounded-2xl border-2 border-slate-800 bg-white p-4 flex flex-col justify-between gap-3 ${
                    upg.isLocked ? 'opacity-85 bg-slate-100/80' : ''
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="font-display text-base font-bold text-slate-900 leading-snug">
                          {upg.name}
                        </h4>
                        <p className="text-xs font-medium text-slate-600 mt-0.5 leading-relaxed">
                          {upg.description}
                        </p>
                      </div>
                      <span
                        className={`font-mono-num text-xs font-bold px-2.5 py-1 rounded-lg border-2 border-slate-800 whitespace-nowrap shrink-0 ${
                          upg.isMaxed
                            ? 'bg-emerald-200 text-emerald-950'
                            : upg.currentLevel > 0
                              ? 'bg-amber-200 text-slate-900'
                              : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        Lv.{upg.currentLevel}/{upg.maxLevel}
                      </span>
                    </div>

                    {/* Tier Progress Segments */}
                    <div className="grid grid-cols-3 gap-1.5">
                      {Array.from({ length: upg.maxLevel }).map((_, idx) => (
                        <div
                          key={idx}
                          className={`h-2 rounded-full border border-slate-800 ${
                            idx < upg.currentLevel ? 'bg-emerald-500' : 'bg-slate-200'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="rounded-xl bg-slate-100 border border-slate-300 px-3 py-2 text-xs">
                      <div className="font-bold text-slate-800">Effect: {upg.effectSummary}</div>
                      <div className="font-semibold text-emerald-700 mt-0.5">
                        Active: {upg.activeEffectLabel}
                      </div>
                    </div>
                  </div>

                  {/* Action Footer */}
                  <div className="pt-1 border-t border-slate-200">
                    {upg.isMaxed ? (
                      <div className="flex items-center justify-center gap-1.5 h-11 rounded-xl bg-emerald-100 border-2 border-emerald-700 text-emerald-900 font-display text-sm font-bold">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>MAX LEVEL REACHED</span>
                      </div>
                    ) : upg.isLocked ? (
                      <div className="flex items-center justify-between gap-2 h-11 rounded-xl bg-slate-200 border-2 border-slate-500 px-3 text-slate-700 text-xs font-bold">
                        <span className="flex items-center gap-1.5">
                          <Lock className="h-4 w-4 shrink-0" />
                          Requires Store Level {upg.requiredStoreLevel}
                        </span>
                        {upg.nextCost !== null && (
                          <span className="font-mono-num">${upg.nextCost.toFixed(0)}</span>
                        )}
                      </div>
                    ) : isConfirming && upg.nextCost !== null ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleConfirmPurchase(upg.id)}
                          className="cartoon-btn flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-display text-sm font-bold cursor-pointer whitespace-nowrap"
                        >
                          Confirm -${upg.nextCost.toFixed(0)}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmId(null)}
                          className="cartoon-btn h-11 px-4 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold text-sm cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        {!upg.canAfford && shortfall > 0 && (
                          <div className="flex items-center gap-1.5 text-xs font-bold text-rose-600">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span className="font-mono-num">
                              Insufficient funds (need ${shortfall.toFixed(2)} more)
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          disabled={!upg.canAfford}
                          onClick={() => setConfirmId(upg.id)}
                          className={`cartoon-btn w-full h-11 rounded-xl font-display text-sm font-bold flex items-center justify-between px-4 whitespace-nowrap ${
                            upg.canAfford
                              ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 cursor-pointer'
                              : 'bg-slate-200 text-slate-500 cursor-not-allowed opacity-75'
                          }`}
                        >
                          <span>Upgrade to Lv.{upg.currentLevel + 1}</span>
                          <span className="font-mono-num">
                            ${upg.nextCost !== null ? upg.nextCost.toFixed(0) : '—'}
                          </span>
                        </button>
                      </div>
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
