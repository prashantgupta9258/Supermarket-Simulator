import { useState } from 'react';
import {
  X,
  Users,
  UserPlus,
  Sparkles,
  AlertTriangle,
  ClipboardList,
  SlidersHorizontal,
  Trash2,
  Bot,
  Hand,
  Lightbulb,
  CheckCircle2,
} from 'lucide-react';
import { EMPLOYEE_ROLE_META } from '../game/employees/EmployeeFactory';
import type {
  CheckoutMode,
  EmployeeAIState,
  EmployeeShift,
  EmployeeTaskType,
  EmployeesStateSnapshot,
} from '../game/types';

interface EmployeeManagementModalProps {
  day: number;
  formattedTime: string;
  money: number;
  employeesState: EmployeesStateSnapshot;
  onOpenHiring: () => void;
  onOpenDetails: (employeeId: string) => void;
  onOpenTask: (employeeId: string) => void;
  onFireEmployee: (employeeId: string) => void;
  onAssignTask: (employeeId: string, task: EmployeeTaskType) => void;
  onSetCheckoutMode: (mode: CheckoutMode) => void;
  onSettleUnpaidWages: () => void;
  onDismissPayrollWarning: () => void;
  onClose: () => void;
}

function formatShiftLabel(shift: EmployeeShift): string {
  if (shift === 'morning') return 'Morning (06:00–14:00)';
  if (shift === 'evening') return 'Evening (13:00–22:00)';
  return 'Full Day (08:00–21:00)';
}

function formatStateLabel(state: EmployeeAIState): { label: string; colorClass: string } {
  switch (state) {
    case 'SCANNING':
      return { label: 'Scanning', colorClass: 'text-emerald-700' };
    case 'RESTOCKING':
      return { label: 'Restocking', colorClass: 'text-sky-700' };
    case 'COLLECTING_STOCK':
      return { label: 'Fetching Stock', colorClass: 'text-sky-700' };
    case 'CLEANING':
      return { label: 'Cleaning', colorClass: 'text-teal-700' };
    case 'MOVING_TO_TASK':
      return { label: 'Walking', colorClass: 'text-indigo-700' };
    case 'WORKING':
      return { label: 'Working', colorClass: 'text-emerald-700' };
    case 'RETURNING':
      return { label: 'Returning', colorClass: 'text-amber-700' };
    case 'BREAK':
      return { label: 'On Break', colorClass: 'text-amber-700' };
    case 'OFF_DUTY':
      return { label: 'Off Duty', colorClass: 'text-slate-500' };
    default:
      return { label: 'Idle', colorClass: 'text-slate-600' };
  }
}

export function EmployeeManagementModal({
  day,
  formattedTime,
  money,
  employeesState,
  onOpenHiring,
  onOpenDetails,
  onOpenTask,
  onFireEmployee,
  onAssignTask,
  onSetCheckoutMode,
  onSettleUnpaidWages,
  onDismissPayrollWarning,
  onClose,
}: EmployeeManagementModalProps) {
  const [confirmFireId, setConfirmFireId] = useState<string | null>(null);

  const cleanlinessColor =
    employeesState.cleanliness.score >= 85
      ? 'text-emerald-700'
      : employeesState.cleanliness.score >= 60
        ? 'text-amber-700'
        : 'text-rose-600';

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-indigo-600 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Users className="h-6 w-6 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                EMPLOYEES &amp; AUTOMATION
              </h2>
              <div className="text-xs font-semibold text-indigo-100 truncate">
                Day {day} · {formattedTime} · Manage staff, shifts, tasks &amp; daily payroll
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenHiring}
              className="cartoon-btn flex h-11 items-center gap-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 px-3.5 font-display text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>Hire Staff</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close employee management"
              className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="p-4 sm:px-6 bg-amber-50/70 border-b-2 border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Staff Roster</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-slate-900">
              {employeesState.totalEmployees} / {employeesState.maxEmployees}
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              {employeesState.activeWorkingCount} on shift · {employeesState.onBreakCount} break
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Daily Payroll</div>
            <div className="font-mono-num text-base sm:text-lg font-bold text-rose-600">
              ${employeesState.dailyPayroll.toFixed(2)}/day
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              Balance ${money.toFixed(2)}
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500">Store Cleanliness</div>
            <div className={`font-mono-num text-base sm:text-lg font-bold flex items-center gap-1 ${cleanlinessColor}`}>
              <Sparkles className="h-4 w-4 shrink-0" />
              <span>{employeesState.cleanliness.score}%</span>
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              {employeesState.cleanliness.litterCount} litter · {employeesState.cleanliness.totalCleaned} swept
            </div>
          </div>

          <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
            <div className="text-[11px] font-bold text-slate-500 mb-1">Checkout Lane 01</div>
            <div className="grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => onSetCheckoutMode('auto')}
                className={`flex items-center justify-center gap-1 rounded-lg border-2 border-slate-800 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                  employeesState.checkoutMode === 'auto'
                    ? 'bg-emerald-500 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Bot className="h-3.5 w-3.5" />
                <span>Auto</span>
              </button>
              <button
                type="button"
                onClick={() => onSetCheckoutMode('manual')}
                className={`flex items-center justify-center gap-1 rounded-lg border-2 border-slate-800 py-1 text-xs font-bold cursor-pointer whitespace-nowrap ${
                  employeesState.checkoutMode === 'manual'
                    ? 'bg-amber-300 text-slate-900'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                <Hand className="h-3.5 w-3.5" />
                <span>Manual</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-5">
          {/* Unpaid Wages / Payroll Warning */}
          {(employeesState.unpaidWagesTotal > 0 || employeesState.latestPayrollWarning) && (
            <div className="rounded-2xl border-2 border-slate-800 bg-rose-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="font-display text-sm font-bold text-rose-900">
                    {employeesState.unpaidWagesTotal > 0
                      ? `Unpaid Staff Wages: $${employeesState.unpaidWagesTotal.toFixed(2)}`
                      : 'Payroll Notice'}
                  </div>
                  <p className="text-xs font-semibold text-rose-800 mt-0.5">
                    {employeesState.latestPayrollWarning ??
                      'Some end-of-day wages were deferred because cash balance was too low.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {employeesState.unpaidWagesTotal > 0 && (
                  <button
                    type="button"
                    onClick={onSettleUnpaidWages}
                    disabled={money <= 0}
                    className="cartoon-btn h-10 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 font-display text-xs sm:text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                  >
                    Settle Back Wages
                  </button>
                )}
                {employeesState.unpaidWagesTotal === 0 && (
                  <button
                    type="button"
                    onClick={onDismissPayrollWarning}
                    className="rounded-xl border-2 border-slate-800 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 cursor-pointer"
                  >
                    Dismiss
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Store Manager Recommendations */}
          <div className="rounded-2xl border-2 border-slate-800 bg-white p-4">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <Lightbulb className="h-4 w-4 text-violet-700 shrink-0" />
                <h3 className="font-display text-base font-bold text-slate-900">
                  Store Manager Oversight
                </h3>
              </div>
              <span className="text-xs font-bold text-slate-500">
                {employeesState.hasManager ? 'Live Insights Active' : 'No Manager Hired'}
              </span>
            </div>

            {!employeesState.hasManager ? (
              <div className="rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs sm:text-sm font-semibold text-slate-600">
                  Hire a <span className="font-bold text-slate-900">Store Manager</span> to patrol
                  aisles and receive real-time staffing, queue, stock &amp; cleanliness alerts.
                </p>
                <button
                  type="button"
                  onClick={onOpenHiring}
                  className="rounded-xl border-2 border-slate-800 bg-violet-100 hover:bg-violet-200 px-3 py-1.5 text-xs font-bold text-violet-900 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  Browse Managers
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {employeesState.managerRecommendations.map((rec) => {
                  const tone =
                    rec.severity === 'high'
                      ? 'bg-rose-50 border-rose-300 text-rose-900'
                      : rec.severity === 'medium'
                        ? 'bg-amber-50 border-amber-300 text-amber-900'
                        : 'bg-emerald-50 border-emerald-300 text-emerald-900';

                  return (
                    <div
                      key={rec.id}
                      className={`rounded-xl border-2 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${tone}`}
                    >
                      <div className="min-w-0">
                        <div className="font-display text-sm font-bold flex items-center gap-1.5">
                          {rec.severity === 'info' ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0" />
                          ) : (
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                          )}
                          <span>{rec.title}</span>
                        </div>
                        <div className="text-xs font-semibold opacity-90 mt-0.5">{rec.detail}</div>
                      </div>

                      {rec.suggestedEmployeeId && rec.suggestedTask && (
                        <button
                          type="button"
                          onClick={() =>
                            onAssignTask(rec.suggestedEmployeeId!, rec.suggestedTask!)
                          }
                          className="cartoon-btn h-9 rounded-lg bg-white hover:bg-slate-50 px-3 font-display text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap shrink-0 self-start sm:self-auto"
                        >
                          Apply Recommendation
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Employee Roster */}
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h3 className="font-display text-base font-bold text-slate-900">
                Hired Employees ({employeesState.totalEmployees})
              </h3>
              <span className="text-xs font-semibold text-slate-500">
                Payroll deducts automatically at end of each day
              </span>
            </div>

            {employeesState.employees.length === 0 ? (
              <div className="rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50 px-5 py-8 text-center">
                <div className="font-display text-lg font-bold text-slate-800">
                  No Employees Hired Yet
                </div>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-md mx-auto">
                  Hire Cashiers, Shelf Stockers, Warehouse Workers, Cleaners, or a Store Manager to
                  automate your supermarket operations.
                </p>
                <button
                  type="button"
                  onClick={onOpenHiring}
                  className="cartoon-btn mt-4 inline-flex h-11 items-center gap-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 px-5 font-display text-sm font-bold text-white cursor-pointer"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Open Hiring Center</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5">
                {employeesState.employees.map((emp) => {
                  const meta = EMPLOYEE_ROLE_META[emp.role];
                  const stateInfo = formatStateLabel(emp.state);
                  const confirmingFire = confirmFireId === emp.id;

                  return (
                    <div
                      key={emp.id}
                      className="rounded-2xl border-2 border-slate-800 bg-white px-4 py-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className="inline-block h-3 w-3 rounded-full border border-slate-800 shrink-0"
                            style={{ backgroundColor: meta.shirtColor }}
                          />
                          <span className="font-display text-base font-bold text-slate-900">
                            {emp.name}
                          </span>
                          <span
                            className="rounded-lg px-2 py-0.5 text-xs font-bold"
                            style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                          >
                            {meta.label}
                          </span>
                          <span className="font-mono-num text-xs font-bold text-slate-600">
                            Lv.{emp.skillLevel} · {emp.productivity.toFixed(2)}×
                          </span>
                        </div>

                        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs font-semibold text-slate-600">
                          <span className={`font-bold ${stateInfo.colorClass}`}>
                            {stateInfo.label}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="text-slate-800">{emp.statusText}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatShiftLabel(emp.shift)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num font-bold text-rose-600">
                            ${emp.salaryPerDay.toFixed(0)}/day
                          </span>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenTask(emp.id)}
                          className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-sky-100 hover:bg-sky-200 px-3 font-display text-xs font-bold text-sky-900 cursor-pointer whitespace-nowrap"
                        >
                          <ClipboardList className="h-3.5 w-3.5" />
                          <span>Task</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onOpenDetails(emp.id)}
                          className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 px-3 font-display text-xs font-bold text-slate-900 cursor-pointer whitespace-nowrap"
                        >
                          <SlidersHorizontal className="h-3.5 w-3.5" />
                          <span>Details</span>
                        </button>

                        {confirmingFire ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onFireEmployee(emp.id);
                                setConfirmFireId(null);
                              }}
                              className="cartoon-btn h-10 rounded-xl bg-rose-600 hover:bg-rose-500 px-3 font-display text-xs font-bold text-white cursor-pointer whitespace-nowrap"
                            >
                              Confirm Fire
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmFireId(null)}
                              className="h-10 rounded-xl border-2 border-slate-800 bg-white px-2.5 text-xs font-bold text-slate-700 cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmFireId(emp.id)}
                            aria-label={`Fire ${emp.name}`}
                            className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-rose-100 hover:bg-rose-200 text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5 gap-3">
          <div className="text-xs font-semibold text-slate-600 hidden sm:block">
            Tip: Switch Checkout Mode to Manual anytime to scan items yourself at Lane 01.
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap ml-auto"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
