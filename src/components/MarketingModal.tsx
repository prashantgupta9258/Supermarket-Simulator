import { useState } from 'react';
import {
  X,
  Megaphone,
  Heart,
  History,
  Clock,
  Lock,
  CheckCircle2,
  Sparkles,
  AlertCircle,
  Users,
  DollarSign,
} from 'lucide-react';
import type {
  LifetimeStatsSnapshot,
  LoyaltyStateSnapshot,
  MarketingCampaignId,
  MarketingStateSnapshot,
} from '../game/types';

interface MarketingModalProps {
  storeLevel: number;
  money: number;
  marketing: MarketingStateSnapshot;
  loyalty: LoyaltyStateSnapshot;
  lifetimeStats: LifetimeStatsSnapshot;
  onStartCampaign: (campaignId: MarketingCampaignId) => { ok: boolean; message: string };
  onClose: () => void;
}

type MarketingTab = 'campaigns' | 'loyalty' | 'history';

function formatGameDuration(mins: number): string {
  const rounded = Math.max(0, Math.ceil(mins));
  const hrs = Math.floor(rounded / 60);
  const rem = rounded % 60;
  if (hrs > 0 && rem > 0) return `${hrs}h ${rem}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${rem}m`;
}

export function MarketingModal({
  storeLevel,
  money,
  marketing,
  loyalty,
  lifetimeStats,
  onStartCampaign,
  onClose,
}: MarketingModalProps) {
  const [tab, setTab] = useState<MarketingTab>('campaigns');
  const [confirmId, setConfirmId] = useState<MarketingCampaignId | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const handleConfirmLaunch = (id: MarketingCampaignId) => {
    const res = onStartCampaign(id);
    setFeedback({ ok: res.ok, text: res.message });
    setConfirmId(null);
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-2.5 sm:p-5">
      <div className="cartoon-card flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl bg-[#fffdf7] text-slate-900">
        {/* Modal Header */}
        <div className="flex items-center justify-between gap-3 border-b-2 border-slate-900 bg-rose-50 px-4 py-3.5 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-slate-900 bg-rose-500 text-white shadow-[0_3px_0_#1e293b]">
              <Megaphone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold leading-tight truncate">
                Marketing &amp; Customer Loyalty
              </h2>
              <p className="text-xs font-semibold text-slate-600 truncate">
                Store Level {storeLevel} · Real foot-traffic campaigns &amp; returning regulars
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
              aria-label="Close Marketing Modal"
              className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b-2 border-slate-200 bg-white px-4 py-2.5 sm:px-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => setTab('campaigns')}
            className={`flex h-10 items-center gap-2 rounded-xl border-2 px-3.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'campaigns'
                ? 'border-slate-900 bg-rose-500 text-white shadow-[0_2px_0_#1e293b]'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Megaphone className="h-4 w-4" />
            <span>Campaigns</span>
            {marketing.activeCampaigns.length > 0 && (
              <span className="font-mono-num rounded-md bg-amber-300 px-1.5 py-0.5 text-[11px] text-slate-900 border border-slate-900">
                {marketing.activeCampaigns.length} Live
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setTab('loyalty')}
            className={`flex h-10 items-center gap-2 rounded-xl border-2 px-3.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'loyalty'
                ? 'border-slate-900 bg-amber-500 text-white shadow-[0_2px_0_#1e293b]'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <Heart className="h-4 w-4" />
            <span>Returning Regulars</span>
            <span className="font-mono-num rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] text-slate-900 border border-slate-800/30">
              {loyalty.totalReturningCustomers}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setTab('history')}
            className={`flex h-10 items-center gap-2 rounded-xl border-2 px-3.5 text-xs sm:text-sm font-bold whitespace-nowrap cursor-pointer transition-colors ${
              tab === 'history'
                ? 'border-slate-900 bg-slate-800 text-white shadow-[0_2px_0_#1e293b]'
                : 'border-slate-300 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <History className="h-4 w-4" />
            <span>History</span>
            <span className="font-mono-num rounded-md bg-white/90 px-1.5 py-0.5 text-[11px] text-slate-900 border border-slate-800/30">
              {marketing.completedCampaigns.length}
            </span>
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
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

          {/* TAB 1: CAMPAIGNS */}
          {tab === 'campaigns' && (
            <>
              {/* Active Campaigns Live Banner */}
              {marketing.activeCampaigns.length > 0 && (
                <div className="rounded-2xl border-2 border-slate-900 bg-amber-50 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 font-display text-sm sm:text-base font-bold text-slate-900">
                      <Sparkles className="h-4 w-4 text-amber-600" />
                      <span>Active Marketing Campaigns ({marketing.activeCampaigns.length})</span>
                    </div>
                    <span className="text-xs font-bold text-amber-800">
                      Real-time store effects active
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {marketing.activeCampaigns.map((active) => (
                      <div
                        key={active.instanceId}
                        className="rounded-xl border-2 border-slate-900 bg-white p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-sm font-bold text-slate-900 truncate">
                            {active.campaignName}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-lg bg-amber-100 border border-slate-800 px-2 py-0.5 font-mono-num text-xs font-bold text-amber-900 shrink-0">
                            <Clock className="h-3 w-3" />
                            {formatGameDuration(active.remainingGameMinutes)} left
                          </span>
                        </div>

                        <div className="h-2.5 w-full overflow-hidden rounded-full border border-slate-900 bg-slate-200">
                          <div
                            className="h-full bg-rose-500 transition-all"
                            style={{ width: `${active.progressPct}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-xs font-semibold text-slate-600">
                          <span>
                            Arrivals:{' '}
                            <strong className="font-mono-num text-slate-900">
                              {active.customersArrivedDuring}
                            </strong>
                          </span>
                          <span>
                            Sales during promo:{' '}
                            <strong className="font-mono-num text-emerald-700">
                              {active.transactionsDuring}
                            </strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Available & Locked Campaign Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {marketing.campaigns.map((camp) => {
                  const isConfirming = confirmId === camp.id;
                  const isActive = camp.status === 'active';
                  const isLocked = camp.status === 'locked';
                  const canLaunch = !isActive && !isLocked && camp.canAfford;

                  return (
                    <div
                      key={camp.id}
                      className={`flex flex-col justify-between rounded-2xl border-2 p-4 space-y-3 ${
                        isActive
                          ? 'border-rose-600 bg-rose-50/70'
                          : isLocked
                            ? 'border-slate-300 bg-slate-100/80'
                            : 'border-slate-900 bg-white'
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h3 className="font-display text-base font-bold text-slate-900 leading-tight">
                              {camp.name}
                            </h3>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-bold">
                              <span className="inline-flex items-center gap-1 text-slate-600">
                                <Clock className="h-3.5 w-3.5 text-sky-600" />
                                {formatGameDuration(camp.durationGameMinutes)}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="text-slate-600">
                                Req. Lv.{camp.requiredStoreLevel}
                              </span>
                              {camp.timesRun > 0 && (
                                <>
                                  <span className="text-slate-300">·</span>
                                  <span className="text-emerald-700">
                                    Run {camp.timesRun}x
                                  </span>
                                </>
                              )}
                            </div>
                          </div>

                          <div className="rounded-xl border-2 border-slate-900 bg-amber-100 px-2.5 py-1 font-mono-num text-sm font-bold text-slate-900 shrink-0">
                            ${camp.cost.toFixed(0)}
                          </div>
                        </div>

                        <p className="text-xs font-medium text-slate-600 leading-relaxed">
                          {camp.description}
                        </p>

                        <div className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-800">
                          {camp.effectSummary}
                        </div>
                      </div>

                      {/* Action Footer */}
                      <div className="pt-1">
                        {isActive && camp.activeInstance ? (
                          <div className="flex h-11 items-center justify-between rounded-xl border-2 border-rose-700 bg-rose-100 px-3.5 text-xs font-bold text-rose-900">
                            <span>Running Now</span>
                            <span className="font-mono-num">
                              {formatGameDuration(camp.activeInstance.remainingGameMinutes)} remaining
                            </span>
                          </div>
                        ) : isLocked ? (
                          <div className="flex h-11 items-center justify-center gap-2 rounded-xl border-2 border-slate-300 bg-slate-200 px-3 text-xs font-bold text-slate-600">
                            <Lock className="h-3.5 w-3.5" />
                            <span>Unlocks at Store Level {camp.requiredStoreLevel}</span>
                          </div>
                        ) : isConfirming ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleConfirmLaunch(camp.id)}
                              className="cartoon-btn flex-1 h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 font-display text-sm font-bold text-white cursor-pointer"
                            >
                              Confirm (-${camp.cost.toFixed(0)})
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmId(null)}
                              className="h-11 rounded-xl border-2 border-slate-900 bg-slate-100 hover:bg-slate-200 px-3 text-xs font-bold text-slate-800 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={!canLaunch}
                            onClick={() => setConfirmId(camp.id)}
                            className={`w-full h-11 rounded-xl font-display text-sm font-bold transition-colors ${
                              canLaunch
                                ? 'cartoon-btn bg-rose-500 hover:bg-rose-400 text-white cursor-pointer'
                                : 'border-2 border-slate-300 bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                          >
                            {camp.canAfford
                              ? `Launch Campaign ($${camp.cost.toFixed(0)})`
                              : `Need $${(camp.cost - money).toFixed(2)} More`}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {/* TAB 2: RETURNING REGULARS (LOYALTY) */}
          {tab === 'loyalty' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl border-2 border-slate-900 bg-amber-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-amber-800">
                    Returning Regulars
                  </div>
                  <div className="font-mono-num text-xl font-bold text-slate-900">
                    {loyalty.totalReturningCustomers}
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-slate-900 bg-violet-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-violet-800">
                    VIP / Gold Tier
                  </div>
                  <div className="font-mono-num text-xl font-bold text-slate-900">
                    {loyalty.vipCount} / {loyalty.goldCount}
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-slate-900 bg-emerald-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-emerald-800">
                    Regular Spend
                  </div>
                  <div className="font-mono-num text-xl font-bold text-emerald-800">
                    ${loyalty.totalLoyaltySpend.toFixed(2)}
                  </div>
                </div>
                <div className="rounded-2xl border-2 border-slate-900 bg-sky-50 p-3">
                  <div className="text-[11px] font-bold uppercase text-sky-800">
                    Receipt Discounts
                  </div>
                  <div className="font-mono-num text-xl font-bold text-sky-900">
                    ${lifetimeStats.lifetimeLoyaltyDiscounts.toFixed(2)}
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border-2 border-slate-300 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-700 leading-relaxed">
                Customers join your loyalty roster strictly after completing a real checkout
                purchase. Returning regulars revisit wearing their signature outfit, buy larger
                baskets, boost store reputation, and receive transparent receipt discounts at{' '}
                <strong className="text-amber-700">Gold (4%)</strong> and{' '}
                <strong className="text-violet-700">VIP (6%)</strong> tiers.
              </div>

              {loyalty.customers.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center space-y-2">
                  <Users className="mx-auto h-8 w-8 text-slate-400" />
                  <p className="font-display text-base font-bold text-slate-700">
                    No Returning Regulars Yet
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    Complete checkout sales with shoppers to build your neighborhood regular base!
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {loyalty.customers.map((cust) => {
                    const tierStyle =
                      cust.loyaltyLevel >= 4
                        ? 'bg-violet-600 text-white'
                        : cust.loyaltyLevel === 3
                          ? 'bg-amber-400 text-slate-950'
                          : cust.loyaltyLevel === 2
                            ? 'bg-slate-300 text-slate-900'
                            : 'bg-sky-100 text-sky-900';

                    return (
                      <div
                        key={cust.customerId}
                        className="flex items-center justify-between gap-3 rounded-2xl border-2 border-slate-900 bg-white p-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className="h-9 w-9 shrink-0 rounded-xl border-2 border-slate-900"
                            style={{ backgroundColor: cust.appearance.shirtColor }}
                            title={`${cust.name}'s signature outfit`}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="font-display text-sm font-bold text-slate-900 truncate">
                                {cust.name}
                              </span>
                              <span
                                className={`rounded-md border border-slate-900 px-1.5 py-0.5 text-[10px] font-bold ${tierStyle}`}
                              >
                                {cust.tierLabel}
                              </span>
                            </div>
                            <div className="text-xs font-semibold text-slate-500">
                              <span className="font-mono-num">{cust.previousVisits}</span> visit
                              {cust.previousVisits === 1 ? '' : 's'} · Last Day {cust.lastVisitDay}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-sm font-bold text-emerald-700">
                            ${cust.totalSpent.toFixed(2)}
                          </div>
                          {cust.rewardsClaimed > 0 && (
                            <div className="text-[10px] font-bold text-violet-700">
                              {cust.rewardsClaimed} reward{cust.rewardsClaimed === 1 ? '' : 's'}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: CAMPAIGN HISTORY */}
          {tab === 'history' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-slate-900 bg-slate-100 px-4 py-3">
                <span className="text-xs sm:text-sm font-bold text-slate-700">
                  Lifetime Marketing Investment
                </span>
                <span className="font-mono-num text-base font-bold text-rose-700">
                  ${lifetimeStats.lifetimeMarketingSpending.toFixed(2)}
                </span>
              </div>

              {marketing.completedCampaigns.length === 0 ? (
                <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-xs font-semibold text-slate-500">
                  Completed marketing campaigns will be logged here once their duration finishes.
                </div>
              ) : (
                <div className="space-y-2">
                  {marketing.completedCampaigns.map((item) => (
                    <div
                      key={item.instanceId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-slate-900 bg-white px-4 py-3 text-xs sm:text-sm"
                    >
                      <div>
                        <div className="font-display font-bold text-slate-900">
                          {item.campaignName}
                        </div>
                        <div className="text-xs font-semibold text-slate-500">
                          Day {item.startedDay} → Day {item.completedDay} ({item.completedTime})
                        </div>
                      </div>
                      <div className="flex items-center gap-4 font-mono-num text-xs font-bold">
                        <span className="text-sky-700">
                          {item.customersArrivedDuring} arrivals
                        </span>
                        <span className="text-emerald-700">
                          {item.transactionsDuring} sales
                        </span>
                        <span className="text-rose-700">-${item.cost.toFixed(2)}</span>
                      </div>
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
