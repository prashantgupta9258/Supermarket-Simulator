import { useState } from 'react';
import {
  Pause,
  Calendar,
  DollarSign,
  Clock,
  Store,
  Hand,
  MousePointerClick,
  Package,
  Box,
  Users,
  TrendingUp,
  ReceiptText,
  Truck,
  ShoppingCart,
  Tag,
  Wallet,
  BarChart3,
  Briefcase,
  Sparkles,
  UserCheck,
  Award,
  Star,
  ArrowUpCircle,
  Megaphone,
  Building2,
  X,
} from 'lucide-react';
import { getProductById, PRODUCT_CATEGORIES } from '../game/products/ProductCatalog';
import type { GameSettings, GameStateSnapshot } from '../game/types';

interface GameHUDProps {
  state: GameStateSnapshot;
  settings: GameSettings;
  modalOpen: boolean;
  onPause: () => void;
  onToggleInventory: () => void;
  onToggleReport: () => void;
  onOpenSuppliers: () => void;
  onOpenCart: () => void;
  onOpenPricing: () => void;
  onOpenExpenses: () => void;
  onOpenAnalytics: () => void;
  onOpenEmployees: () => void;
  onOpenUpgrades: () => void;
  onOpenProgression: () => void;
  onOpenMarketing: () => void;
  onOpenExpansions: () => void;
  onInteract: () => void;
  onLockPointer: () => void;
}

export function GameHUD({
  state,
  settings,
  modalOpen,
  onPause,
  onToggleInventory,
  onToggleReport,
  onOpenSuppliers,
  onOpenCart,
  onOpenPricing,
  onOpenExpenses,
  onOpenAnalytics,
  onOpenEmployees,
  onOpenUpgrades,
  onOpenProgression,
  onOpenMarketing,
  onOpenExpansions,
  onInteract,
  onLockPointer,
}: GameHUDProps) {
  const [manageMenuOpen, setManageMenuOpen] = useState(false);

  const isMobile = state.activeControlType === 'mobile';
  const interactable = modalOpen ? null : state.activeInteractable;
  const carriedProduct = state.carriedBox ? getProductById(state.carriedBox.productId) : null;
  const carriedCat = carriedProduct ? PRODUCT_CATEGORIES[carriedProduct.category] : null;
  const checkoutReady = state.checkout.state === 'CUSTOMER_READY';
  const cartUnits = state.business.totalCartUnitsAllSuppliers;
  const emp = state.employees;
  const prog = state.progression;
  const cleanlinessColor =
    emp.cleanliness.score >= 85
      ? 'text-emerald-700'
      : emp.cleanliness.score >= 60
        ? 'text-amber-700'
        : 'text-rose-600';

  const triggerManageAction = (fn: () => void) => {
    setManageMenuOpen(false);
    fn();
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar: Store HUD Info (Left) & Management + Core Action Cluster (Right) */}
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex flex-col items-start gap-2 min-w-0">
          {/* Compact Cartoon Store Status HUD */}
          <div className="cartoon-hud-panel pointer-events-auto rounded-2xl px-3.5 py-2 sm:px-4 sm:py-2.5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-slate-900">
            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <Calendar className="h-4 w-4 text-sky-600 shrink-0" />
              <span className="font-display text-sm sm:text-base font-bold">
                Day {state.day}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-300 font-bold" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1 whitespace-nowrap">
              <DollarSign className="h-4 w-4 text-emerald-600 shrink-0" />
              <span className="font-mono-num text-sm sm:text-base font-bold text-emerald-700">
                $
                {state.money.toLocaleString('en-US', {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                })}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-300 font-bold" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1 whitespace-nowrap">
              <TrendingUp className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="font-mono-num text-xs sm:text-sm font-bold text-amber-700">
                +${state.dailyRevenue.toFixed(2)}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-300 font-bold" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <Store
                className={`h-4 w-4 shrink-0 ${
                  state.storeOpen ? 'text-emerald-600' : 'text-rose-600'
                }`}
              />
              <span
                className={`font-display text-sm sm:text-base font-bold ${
                  state.storeOpen ? 'text-emerald-700' : 'text-rose-700'
                }`}
              >
                {state.storeOpen ? 'Open' : 'Closed'}
              </span>
            </div>

            <span className="hidden sm:inline text-slate-300 font-bold" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="h-4 w-4 text-amber-600 shrink-0" />
              <span className="font-mono-num text-sm sm:text-base font-bold text-slate-800">
                {state.formattedTime}
              </span>
            </div>
          </div>

          {/* Compact Customer Counter Strip */}
          <div className="cartoon-hud-panel pointer-events-auto rounded-xl px-3 py-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-bold text-slate-800">
            <Users className="h-3.5 w-3.5 text-sky-600 shrink-0" />
            <span className="whitespace-nowrap">
              Active{' '}
              <span className="font-mono-num text-slate-950">
                {state.customerStats.activeCount}
              </span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="whitespace-nowrap">
              Waiting{' '}
              <span className="font-mono-num text-amber-700">
                {state.customerStats.waitingCount}
              </span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="whitespace-nowrap">
              Served{' '}
              <span className="font-mono-num text-emerald-700">
                {state.customerStats.servedCount}
              </span>
            </span>
            {checkoutReady && state.checkout.waitingCustomerName && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="whitespace-nowrap text-blue-700">
                  Lane 01: {state.checkout.waitingCustomerName} ready
                </span>
              </>
            )}
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className={`whitespace-nowrap inline-flex items-center gap-1 ${cleanlinessColor}`}>
              <Sparkles className="h-3 w-3 shrink-0" />
              <span className="font-mono-num">{emp.cleanliness.score}%</span>
            </span>
          </div>

          {/* Compact Store Level & Reputation Strip (clickable to open Progression modal) */}
          <button
            type="button"
            onClick={onOpenProgression}
            className="cartoon-hud-panel pointer-events-auto rounded-xl px-3 py-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-bold text-slate-800 hover:bg-amber-50 cursor-pointer transition-colors"
          >
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-slate-900">
              <Award className="h-3.5 w-3.5 text-amber-600 shrink-0" />
              <span className="font-display">Lv.{prog.storeLevel}</span>
            </span>
            <span className="text-slate-300" aria-hidden="true">
              ·
            </span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap text-amber-700">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-600 shrink-0" />
              <span className="font-mono-num">Rep {prog.reputation.score}</span>
            </span>
            {prog.nextLevel && (
              <>
                <span className="text-slate-300" aria-hidden="true">
                  ·
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-12 h-2 rounded-full bg-slate-200 overflow-hidden border border-slate-400 inline-block">
                    <span
                      className="block h-full bg-emerald-500"
                      style={{ width: `${prog.overallLevelProgressPct}%` }}
                    />
                  </span>
                  <span className="font-mono-num text-[11px] text-emerald-700">
                    {prog.overallLevelProgressPct}%
                  </span>
                </span>
              </>
            )}
          </button>

          {/* Compact Staff Status Strip (shown once at least 1 employee is hired) */}
          {emp.totalEmployees > 0 && (
            <button
              type="button"
              onClick={onOpenEmployees}
              className="cartoon-hud-panel pointer-events-auto rounded-xl px-3 py-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-bold text-slate-800 hover:bg-indigo-50 cursor-pointer transition-colors"
            >
              <UserCheck className="h-3.5 w-3.5 text-indigo-600 shrink-0" />
              <span className="whitespace-nowrap">
                Staff{' '}
                <span className="font-mono-num text-indigo-700">
                  {emp.activeWorkingCount}/{emp.totalEmployees}
                </span>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="whitespace-nowrap">
                Tasks <span className="font-mono-num text-emerald-700">{emp.activeTaskCount}</span>
              </span>
              <span className="text-slate-300" aria-hidden="true">
                ·
              </span>
              <span className="whitespace-nowrap">
                Payroll{' '}
                <span className="font-mono-num text-rose-600">${emp.dailyPayroll.toFixed(0)}/d</span>
              </span>
              {emp.unpaidWagesTotal > 0 && (
                <>
                  <span className="text-slate-300" aria-hidden="true">
                    ·
                  </span>
                  <span className="whitespace-nowrap text-rose-600">
                    Unpaid ${emp.unpaidWagesTotal.toFixed(0)}
                  </span>
                </>
              )}
            </button>
          )}

          {/* Compact Active Marketing Campaign Indicator */}
          {state.marketing.activeCampaigns.length > 0 && (
            <button
              type="button"
              onClick={onOpenMarketing}
              className="cartoon-hud-panel pointer-events-auto rounded-xl px-3 py-1 flex items-center gap-2 text-xs font-bold text-rose-900 bg-rose-50 hover:bg-rose-100 cursor-pointer transition-colors"
            >
              <Megaphone className="h-3.5 w-3.5 text-rose-600 shrink-0" />
              <span className="whitespace-nowrap truncate max-w-[180px]">
                {state.marketing.activeCampaigns[0].campaignName}
              </span>
              <span className="font-mono-num text-rose-700 whitespace-nowrap">
                {Math.ceil(state.marketing.activeCampaigns[0].remainingGameMinutes)}m
              </span>
              {state.marketing.activeCampaigns.length > 1 && (
                <span className="font-mono-num rounded bg-rose-200 px-1 text-[10px] text-rose-900">
                  +{state.marketing.activeCampaigns.length - 1}
                </span>
              )}
            </button>
          )}
        </div>

        {/* Top-Right Action Cluster */}
        <div className="flex flex-col items-end gap-2 shrink-0 relative">
          {/* Primary Row: Core Actions */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Compact Business Drawer Button on small/mobile screens */}
            <button
              type="button"
              onClick={() => setManageMenuOpen((prev) => !prev)}
              aria-label="Open Business Management Menu"
              className="md:hidden cartoon-btn pointer-events-auto flex h-11 items-center gap-1.5 rounded-2xl bg-violet-500 hover:bg-violet-400 px-3 font-display text-sm font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
            >
              {manageMenuOpen ? (
                <X className="h-4 w-4" />
              ) : (
                <Briefcase className="h-4 w-4" />
              )}
              <span>Office</span>
              {cartUnits > 0 && (
                <span className="font-mono-num text-xs bg-amber-300 text-slate-900 rounded-md px-1.5 py-0.5 border border-slate-800">
                  {cartUnits}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleReport}
              aria-label="Open Daily Report"
              className="hidden md:flex cartoon-btn pointer-events-auto h-11 items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-3.5 font-display text-sm sm:text-base font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
            >
              <ReceiptText className="h-4 w-4" />
              <span>Report</span>
              {!isMobile && (
                <span className="hidden xl:inline font-mono-num text-xs text-slate-900 bg-white/90 rounded-md px-1.5 py-0.5 border border-slate-800/30">
                  R
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleInventory}
              aria-label="Open Inventory"
              className="cartoon-btn pointer-events-auto flex h-11 items-center gap-1.5 sm:gap-2 rounded-2xl bg-sky-500 hover:bg-sky-400 px-3 sm:px-3.5 font-display text-sm sm:text-base font-bold text-white cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Package className="h-4 w-4" />
              <span className="hidden sm:inline">Inventory</span>
              {!isMobile && (
                <span className="hidden xl:inline font-mono-num text-xs text-slate-900 bg-white/90 rounded-md px-1.5 py-0.5 border border-slate-800/30">
                  I
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onPause}
              aria-label="Pause Game"
              className="cartoon-btn pointer-events-auto flex h-11 items-center gap-1.5 sm:gap-2 rounded-2xl bg-amber-300 hover:bg-amber-200 px-3 sm:px-3.5 font-display text-sm sm:text-base font-bold text-slate-900 cursor-pointer shrink-0 whitespace-nowrap"
            >
              <Pause className="h-4 w-4 fill-current" />
              <span className="hidden sm:inline">Pause</span>
              {!isMobile && (
                <span className="hidden xl:inline font-mono-num text-xs text-slate-700 bg-white/80 rounded-md px-1.5 py-0.5 border border-slate-800/30">
                  ESC
                </span>
              )}
            </button>
          </div>

          {/* Desktop/Tablet Compact Business Bar (Row 2) */}
          <div className="hidden md:flex flex-wrap justify-end items-center gap-1.5 max-w-[740px] pointer-events-auto">
            <button
              type="button"
              onClick={onOpenSuppliers}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-sky-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Truck className="h-3.5 w-3.5 text-sky-600" />
              <span>Suppliers</span>
            </button>

            <button
              type="button"
              onClick={onOpenCart}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-amber-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <ShoppingCart className="h-3.5 w-3.5 text-amber-600" />
              <span>Cart</span>
              {cartUnits > 0 && (
                <span className="font-mono-num rounded-md bg-amber-300 border border-slate-800 px-1.5 text-[11px] text-slate-900">
                  {cartUnits}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenPricing}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-violet-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Tag className="h-3.5 w-3.5 text-violet-600" />
              <span>Pricing</span>
            </button>

            <button
              type="button"
              onClick={onOpenExpenses}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-rose-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Wallet className="h-3.5 w-3.5 text-rose-600" />
              <span>Expenses</span>
            </button>

            <button
              type="button"
              onClick={onOpenAnalytics}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-emerald-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <BarChart3 className="h-3.5 w-3.5 text-emerald-600" />
              <span>Analytics</span>
            </button>

            <button
              type="button"
              onClick={onOpenEmployees}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-white hover:bg-indigo-50 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
              <span>Employees</span>
              {emp.totalEmployees > 0 && (
                <span className="font-mono-num rounded-md bg-indigo-100 border border-slate-800 px-1.5 text-[11px] text-indigo-900">
                  {emp.totalEmployees}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenUpgrades}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-amber-100 hover:bg-amber-200 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <ArrowUpCircle className="h-3.5 w-3.5 text-emerald-700" />
              <span>Upgrades</span>
              {prog.totalUpgradesPurchased > 0 && (
                <span className="font-mono-num rounded-md bg-emerald-200 border border-slate-800 px-1.5 text-[11px] text-emerald-950">
                  {prog.totalUpgradesPurchased}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenMarketing}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Megaphone className="h-3.5 w-3.5 text-rose-600" />
              <span>Marketing</span>
              {state.marketing.activeCampaigns.length > 0 && (
                <span className="font-mono-num rounded-md bg-rose-500 border border-slate-800 px-1.5 text-[11px] text-white">
                  {state.marketing.activeCampaigns.length}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onOpenExpansions}
              className="cartoon-hud-panel flex h-9 items-center gap-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 px-2.5 text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <Building2 className="h-3.5 w-3.5 text-teal-700" />
              <span>Expand</span>
              {state.expansions.unlockedCount > 0 && (
                <span className="font-mono-num rounded-md bg-teal-200 border border-slate-800 px-1.5 text-[11px] text-teal-950">
                  {state.expansions.unlockedCount}
                </span>
              )}
            </button>
          </div>

          {/* Mobile Business Popover Menu (keeps viewport & bottom joystick unobstructed) */}
          {manageMenuOpen && !modalOpen && (
            <div className="md:hidden cartoon-card pointer-events-auto absolute top-13 right-0 w-56 max-h-[72vh] overflow-y-auto rounded-2xl bg-[#fffdf7] p-2 space-y-1.5 z-30">
              <button
                type="button"
                onClick={() => triggerManageAction(onOpenSuppliers)}
                className="w-full flex h-11 items-center gap-2.5 rounded-xl border-2 border-slate-800 bg-sky-50 hover:bg-sky-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <Truck className="h-4 w-4 text-sky-600 shrink-0" />
                <span>Suppliers</span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenCart)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-amber-50 hover:bg-amber-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ShoppingCart className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Purchase Cart</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-slate-700">
                  {cartUnits}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenPricing)}
                className="w-full flex h-11 items-center gap-2.5 rounded-xl border-2 border-slate-800 bg-violet-50 hover:bg-violet-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <Tag className="h-4 w-4 text-violet-600 shrink-0" />
                <span>Product Pricing</span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenExpenses)}
                className="w-full flex h-11 items-center gap-2.5 rounded-xl border-2 border-slate-800 bg-rose-50 hover:bg-rose-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <Wallet className="h-4 w-4 text-rose-600 shrink-0" />
                <span>Expenses</span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenAnalytics)}
                className="w-full flex h-11 items-center gap-2.5 rounded-xl border-2 border-slate-800 bg-emerald-50 hover:bg-emerald-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <BarChart3 className="h-4 w-4 text-emerald-600 shrink-0" />
                <span>Analytics &amp; Profit</span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenEmployees)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-indigo-50 hover:bg-indigo-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <UserCheck className="h-4 w-4 text-indigo-600 shrink-0" />
                  <span>Employees</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-indigo-800">
                  {emp.activeWorkingCount}/{emp.totalEmployees}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenUpgrades)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-amber-100 hover:bg-amber-200 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <ArrowUpCircle className="h-4 w-4 text-emerald-700 shrink-0" />
                  <span>Store Upgrades</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-emerald-900">
                  {prog.totalUpgradesPurchased}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenProgression)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-amber-50 hover:bg-amber-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Award className="h-4 w-4 text-amber-600 shrink-0" />
                  <span>Levels &amp; Rep</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-amber-800">
                  Lv.{prog.storeLevel}
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenMarketing)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-rose-50 hover:bg-rose-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Megaphone className="h-4 w-4 text-rose-600 shrink-0" />
                  <span>Marketing</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-rose-800">
                  {state.marketing.activeCampaigns.length} live
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onOpenExpansions)}
                className="w-full flex h-11 items-center justify-between gap-2 rounded-xl border-2 border-slate-800 bg-teal-50 hover:bg-teal-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Building2 className="h-4 w-4 text-teal-700 shrink-0" />
                  <span>Store Expansion</span>
                </span>
                <span className="font-mono-num text-xs font-bold text-teal-900">
                  {state.expansions.unlockedCount}/4
                </span>
              </button>

              <button
                type="button"
                onClick={() => triggerManageAction(onToggleReport)}
                className="w-full flex h-11 items-center gap-2.5 rounded-xl border-2 border-slate-800 bg-white hover:bg-slate-100 px-3 text-sm font-bold text-slate-900 cursor-pointer"
              >
                <ReceiptText className="h-4 w-4 text-slate-700 shrink-0" />
                <span>Daily Report</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center Crosshair & Interaction Prompt */}
      {!modalOpen && (
        <div className="pointer-events-none fixed inset-0 flex items-center justify-center">
          <div
            className={`rounded-full border-2 transition-transform duration-150 ${
              interactable
                ? 'h-3.5 w-3.5 bg-amber-300 border-slate-900 scale-125'
                : 'h-2 w-2 bg-white/90 border-slate-900/75 scale-100'
            }`}
          />

          {interactable && (
            <div className="absolute top-[56%] flex flex-col items-center px-4">
              <button
                type="button"
                onClick={onInteract}
                className="cartoon-hud-panel pointer-events-auto flex items-center gap-3 rounded-2xl px-4 py-2.5 cursor-pointer hover:bg-amber-50 transition-colors max-w-xs sm:max-w-sm"
              >
                <span className="flex h-8 min-w-8 items-center justify-center rounded-xl bg-emerald-500 border-2 border-slate-900 px-2 font-display text-sm font-bold text-white shadow-[0_2px_0_#1e293b] shrink-0">
                  {isMobile ? <Hand className="h-4 w-4" /> : 'E'}
                </span>
                <div className="text-left min-w-0">
                  <div className="font-display text-sm sm:text-base font-bold text-slate-900 leading-tight truncate">
                    {interactable.name}
                  </div>
                  <div className="text-xs font-bold text-emerald-700 leading-tight truncate">
                    {interactable.actionLabel}
                  </div>
                  {interactable.detailText && (
                    <div className="text-[11px] font-medium text-slate-500 leading-tight truncate mt-0.5">
                      {interactable.detailText}
                    </div>
                  )}
                </div>
              </button>
            </div>
          )}
        </div>
      )}

      {/* Action Feedback Toast */}
      {state.feedbackToast && (
        <div className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md flex justify-center">
          <div
            key={state.feedbackToast.id}
            className="cartoon-hud-panel rounded-2xl border-slate-700 px-4 py-2 text-center text-sm font-semibold shadow-lg"
            style={{ backgroundColor: 'rgba(15, 23, 42, 0.94)', color: '#fffdf7' }}
          >
            {state.feedbackToast.message}
          </div>
        </div>
      )}

      {/* Carried Box Indicator (tucked cleanly so it never covers crosshair or mobile joystick) */}
      {state.carriedBox && carriedProduct && carriedCat && !modalOpen && (
        <div
          className={`pointer-events-none fixed z-15 ${
            isMobile ? 'top-28 left-3' : 'bottom-16 left-4'
          }`}
        >
          <div className="cartoon-hud-panel rounded-2xl px-3.5 py-2 flex items-center gap-2.5 text-slate-900">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl border-2 border-slate-900 text-white shrink-0"
              style={{ backgroundColor: carriedCat.boxColor }}
            >
              <Box className="h-4 w-4" />
            </div>
            <div className="text-left">
              <div className="text-[11px] font-semibold text-slate-500 leading-none">
                Carrying Box
              </div>
              <div className="font-display text-sm font-bold text-slate-900 leading-tight">
                {carriedProduct.name}{' '}
                <span className="font-mono-num text-emerald-700">
                  ({state.carriedBox.quantity}/{state.carriedBox.maxQuantity})
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Area: PC Pointer-Lock & Controls Hint */}
      {!isMobile && !modalOpen && (
        <div className="flex flex-col items-center gap-2 pb-1">
          {!state.isPointerLocked && (
            <button
              type="button"
              onClick={onLockPointer}
              className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-slate-900 bg-amber-300 hover:bg-amber-200 px-3.5 py-1.5 text-xs font-bold text-slate-900 shadow-[0_3px_0_#1e293b] cursor-pointer"
            >
              <MousePointerClick className="h-3.5 w-3.5" />
              <span>Click view to lock mouse look (or drag to look)</span>
            </button>
          )}

          {settings.showControlsHint && (
            <div className="rounded-xl bg-slate-950/78 border border-white/15 px-4 py-1.5 text-xs font-medium text-slate-100 flex flex-wrap items-center justify-center gap-x-3 gap-y-1">
              <span>WASD Move</span>
              <span aria-hidden="true">·</span>
              <span>Shift Sprint</span>
              <span aria-hidden="true">·</span>
              <span>Mouse Look</span>
              <span aria-hidden="true">·</span>
              <span>E Interact</span>
              <span aria-hidden="true">·</span>
              <span>I Inventory</span>
              <span aria-hidden="true">·</span>
              <span>R Report</span>
              <span aria-hidden="true">·</span>
              <span>ESC Pause</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
