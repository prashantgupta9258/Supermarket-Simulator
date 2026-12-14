import { useState } from 'react';
import {
  X,
  Award,
  Star,
  Trophy,
  History,
  TrendingUp,
  TrendingDown,
  Minus,
  CheckCircle2,
  Lock,
  ArrowUpRight,
  ThumbsUp,
  AlertTriangle,
} from 'lucide-react';
import { STORE_LEVELS } from '../game/progression/StoreProgressionManager';
import { UPGRADE_CATEGORY_META } from '../game/progression/UpgradeManager';
import type { ProgressionStateSnapshot } from '../game/types';

interface StoreProgressionModalProps {
  day: number;
  formattedTime: string;
  progression: ProgressionStateSnapshot;
  onOpenUpgrades: () => void;
  onClose: () => void;
}

type ProgressionTab = 'levels' | 'reputation' | 'achievements' | 'history';

export function StoreProgressionModal({
  day,
  formattedTime,
  progression,
  onOpenUpgrades,
  onClose,
}: StoreProgressionModalProps) {
  const [activeTab, setActiveTab] = useState<ProgressionTab>('levels');

  const rep = progression.reputation;
  const trendConfig =
    rep.trend === 'rising'
      ? { label: 'Rising', bg: 'bg-emerald-100 text-emerald-900 border-emerald-700', Icon: TrendingUp }
      : rep.trend === 'falling'
        ? { label: 'Falling', bg: 'bg-rose-100 text-rose-900 border-rose-700', Icon: TrendingDown }
        : { label: 'Steady', bg: 'bg-slate-100 text-slate-800 border-slate-600', Icon: Minus };
  const TrendIcon = trendConfig.Icon;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-amber-500 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-slate-950 gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Award className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                STORE PROGRESSION &amp; REPUTATION
              </h2>
              <div className="text-xs font-bold text-amber-950/80 truncate">
                Day {day} · {formattedTime} · Lv.{progression.storeLevel} {progression.storeTitle}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenUpgrades}
              className="cartoon-btn flex h-11 items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 font-display text-sm font-bold text-slate-950 cursor-pointer whitespace-nowrap"
            >
              <ArrowUpRight className="h-4 w-4" />
              <span>Upgrades</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close store progression"
              className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 sm:px-6 pt-3 pb-2 bg-white border-b-2 border-slate-200 flex items-center gap-2 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveTab('levels')}
            className={`cartoon-btn flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'levels' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'
            }`}
          >
            <Award className="h-4 w-4" />
            <span>Store Levels</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('reputation')}
            className={`cartoon-btn flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'reputation' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'
            }`}
          >
            <Star className="h-4 w-4" />
            <span>Reputation ({rep.score})</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('achievements')}
            className={`cartoon-btn flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'achievements' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'
            }`}
          >
            <Trophy className="h-4 w-4" />
            <span>
              Achievements ({progression.unlockedAchievementCount}/{progression.achievements.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`cartoon-btn flex h-11 items-center gap-1.5 rounded-xl px-3.5 text-sm font-bold cursor-pointer whitespace-nowrap shrink-0 ${
              activeTab === 'history' ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'
            }`}
          >
            <History className="h-4 w-4" />
            <span>Upgrade History ({progression.upgradeHistory.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50 space-y-4">
          {/* TAB 1: STORE LEVELS */}
          {activeTab === 'levels' && (
            <>
              {progression.nextLevel ? (
                <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold uppercase tracking-wide text-emerald-700">
                        Next Milestone
                      </div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Level {progression.nextLevel.level}: {progression.nextLevel.title}
                      </h3>
                    </div>
                    <span className="font-mono-num text-sm font-bold px-3 py-1 rounded-xl bg-amber-100 border-2 border-slate-800 text-slate-900">
                      {progression.overallLevelProgressPct}% Complete
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Revenue Progress */}
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span>Lifetime Revenue</span>
                        <span className="font-mono-num text-slate-900">
                          {progression.revenueProgressPct}%
                        </span>
                      </div>
                      <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                        ${progression.lifetimeRevenue.toFixed(2)} / $
                        {progression.nextLevel.requiredRevenue.toFixed(0)}
                      </div>
                      <div className="mt-2 h-2.5 w-full rounded-full bg-slate-200 overflow-hidden border border-slate-300">
                        <div
                          className="h-full bg-emerald-500"
                          style={{ width: `${progression.revenueProgressPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Transactions Progress */}
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span>Completed Sales</span>
                        <span className="font-mono-num text-slate-900">
                          {progression.transactionsProgressPct}%
                        </span>
                      </div>
                      <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                        {progression.lifetimeTransactions} /{' '}
                        {progression.nextLevel.requiredTransactions} sales
                      </div>
                      <div className="mt-2 h-2.5 w-full rounded-full bg-slate-200 overflow-hidden border border-slate-300">
                        <div
                          className="h-full bg-sky-500"
                          style={{ width: `${progression.transactionsProgressPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Reputation Progress */}
                    <div className="rounded-xl border border-slate-300 bg-slate-50 p-3">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-600">
                        <span>Store Reputation</span>
                        <span className="font-mono-num text-slate-900">
                          {progression.reputationProgressPct}%
                        </span>
                      </div>
                      <div className="font-mono-num text-sm font-bold text-slate-900 mt-1">
                        {rep.score} / {progression.nextLevel.requiredReputation} rep
                      </div>
                      <div className="mt-2 h-2.5 w-full rounded-full bg-slate-200 overflow-hidden border border-slate-300">
                        <div
                          className="h-full bg-amber-500"
                          style={{ width: `${progression.reputationProgressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border-2 border-emerald-700 bg-emerald-50 p-4 text-emerald-950 font-bold flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-emerald-600 shrink-0" />
                  <span>
                    Maximum Store Level ({progression.maxStoreLevel}) reached! Your supermarket is a Grand Retail Empire.
                  </span>
                </div>
              )}

              {/* Store Level Roadmap */}
              <div className="space-y-2.5">
                {STORE_LEVELS.map((lvl) => {
                  const unlocked = progression.unlockedLevels.includes(lvl.level);
                  const isCurrent = progression.storeLevel === lvl.level;
                  return (
                    <div
                      key={lvl.level}
                      className={`rounded-2xl border-2 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        isCurrent
                          ? 'border-emerald-700 bg-emerald-50/70'
                          : unlocked
                            ? 'border-slate-800 bg-white'
                            : 'border-slate-300 bg-slate-100/70'
                      }`}
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          {unlocked ? (
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Lock className="h-4 w-4 text-slate-500 shrink-0" />
                          )}
                          <span className="font-display text-base font-bold text-slate-900">
                            Level {lvl.level} · {lvl.title}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white">
                              CURRENT
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-slate-600">
                          Rewards: {lvl.rewards.join(' · ')}
                        </div>
                      </div>

                      <div className="font-mono-num text-xs font-bold text-slate-700 sm:text-right shrink-0">
                        {lvl.level === 1 ? (
                          <span>Starter Level</span>
                        ) : (
                          <span>
                            ${lvl.requiredRevenue} rev · {lvl.requiredTransactions} sales ·{' '}
                            {lvl.requiredReputation} rep
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* TAB 2: REPUTATION */}
          {activeTab === 'reputation' && (
            <div className="space-y-4">
              <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-bold uppercase text-slate-500">
                    Live Store Reputation
                  </div>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="font-mono-num text-3xl font-extrabold text-slate-900">
                      {rep.score}
                    </span>
                    <span className="font-mono-num text-sm font-bold text-slate-500">/ 100</span>
                  </div>
                </div>

                <div className="flex-1 min-w-[180px] max-w-sm">
                  <div className="h-4 w-full rounded-full bg-slate-200 overflow-hidden border-2 border-slate-800">
                    <div
                      className={`h-full ${
                        rep.score >= 70
                          ? 'bg-emerald-500'
                          : rep.score >= 45
                            ? 'bg-amber-400'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${rep.score}%` }}
                    />
                  </div>
                  <div className="text-xs font-semibold text-slate-500 mt-1">
                    Driven strictly by real transactions, queue wait times, stock, cleanliness &amp; staff
                  </div>
                </div>

                <div
                  className={`flex items-center gap-1.5 rounded-xl border-2 px-3 py-1.5 text-sm font-bold ${trendConfig.bg}`}
                >
                  <TrendIcon className="h-4 w-4" />
                  <span>{trendConfig.label}</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-2">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-emerald-800">
                    <ThumbsUp className="h-4 w-4" />
                    <span>Positive Factors</span>
                  </div>
                  {rep.positiveFactors.length === 0 ? (
                    <p className="text-xs font-semibold text-slate-500">
                      Complete checkouts, keep shelves stocked, and maintain a clean floor to build positive momentum.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {rep.positiveFactors.map((f, i) => (
                        <li
                          key={i}
                          className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2"
                        >
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-2">
                  <div className="flex items-center gap-2 font-display text-base font-bold text-rose-800">
                    <AlertTriangle className="h-4 w-4" />
                    <span>Negative Factors</span>
                  </div>
                  {rep.negativeFactors.length === 0 ? (
                    <p className="text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                      No active issues dragging down your store reputation right now.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {rep.negativeFactors.map((f, i) => (
                        <li
                          key={i}
                          className="text-xs font-semibold text-rose-900 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2"
                        >
                          {f}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              {/* Recent Changes Log */}
              <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-2.5">
                <h4 className="font-display text-base font-bold text-slate-900">
                  Recent Reputation Changes
                </h4>
                {rep.recentChanges.length === 0 ? (
                  <p className="text-xs font-semibold text-slate-500">
                    No reputation events recorded yet. Open your store and serve customers to start building reputation.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {rep.recentChanges.map((ev) => (
                      <div
                        key={ev.id}
                        className="py-2 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-800">{ev.reason}</div>
                          <div className="text-slate-500 font-semibold">
                            Day {ev.day} · {ev.formattedTime}
                          </div>
                        </div>
                        <span
                          className={`font-mono-num font-extrabold px-2 py-0.5 rounded-lg shrink-0 ${
                            ev.delta >= 0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {ev.delta >= 0 ? `+${ev.delta.toFixed(1)}` : ev.delta.toFixed(1)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: ACHIEVEMENTS */}
          {activeTab === 'achievements' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {progression.achievements.map((ach) => {
                const pct = Math.min(
                  100,
                  Math.round((ach.currentProgress / Math.max(1, ach.targetProgress)) * 100)
                );
                return (
                  <div
                    key={ach.id}
                    className={`rounded-2xl border-2 p-4 space-y-2 ${
                      ach.unlocked
                        ? 'border-emerald-700 bg-emerald-50/70'
                        : 'border-slate-800 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Trophy
                          className={`h-5 w-5 shrink-0 ${
                            ach.unlocked ? 'text-amber-500 fill-amber-400' : 'text-slate-400'
                          }`}
                        />
                        <h4 className="font-display text-base font-bold text-slate-900">
                          {ach.title}
                        </h4>
                      </div>
                      {ach.unlocked ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-emerald-600 text-white whitespace-nowrap">
                          Day {ach.unlockedDay ?? 1}
                        </span>
                      ) : (
                        <span className="font-mono-num text-xs font-bold text-slate-600 whitespace-nowrap">
                          {ach.currentProgress}/{ach.targetProgress} {ach.unitLabel}
                        </span>
                      )}
                    </div>

                    <p className="text-xs font-medium text-slate-600">{ach.description}</p>

                    <div className="h-2.5 w-full rounded-full bg-slate-200 overflow-hidden border border-slate-300">
                      <div
                        className={`h-full ${ach.unlocked ? 'bg-emerald-500' : 'bg-amber-400'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TAB 4: UPGRADE HISTORY */}
          {activeTab === 'history' && (
            <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-display text-base font-bold text-slate-900">
                  Purchased Store Upgrades
                </h4>
                <span className="font-mono-num text-sm font-bold text-slate-700">
                  Total Invested: ${progression.totalUpgradeSpend.toFixed(2)}
                </span>
              </div>

              {progression.upgradeHistory.length === 0 ? (
                <p className="text-xs font-semibold text-slate-500 py-4 text-center">
                  No store upgrades purchased yet. Open Store Upgrades to invest in your supermarket.
                </p>
              ) : (
                <div className="divide-y divide-slate-200">
                  {progression.upgradeHistory.map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900">
                          {item.upgradeName} · Lv.{item.newLevel}
                        </div>
                        <div className="text-slate-500 font-semibold">
                          {UPGRADE_CATEGORY_META[item.category].shortLabel} · Day {item.day} ·{' '}
                          {item.formattedTime} · {item.id}
                        </div>
                      </div>
                      <span className="font-mono-num font-bold text-rose-700 shrink-0">
                        -${item.cost.toFixed(2)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
