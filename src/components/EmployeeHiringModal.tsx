import { useState } from 'react';
import {
  X,
  ArrowLeft,
  UserPlus,
  RefreshCw,
  Star,
  ThumbsDown,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { EMPLOYEE_ROLE_META } from '../game/employees/EmployeeFactory';
import type { EmployeeCandidate } from '../game/types';

interface EmployeeHiringModalProps {
  money: number;
  totalEmployees: number;
  maxEmployees: number;
  candidates: EmployeeCandidate[];
  onHireCandidate: (candidateId: string) => { ok: boolean; message: string };
  onRejectCandidate: (candidateId: string) => void;
  onRefreshCandidates: () => void;
  onBack: () => void;
  onClose: () => void;
}

export function EmployeeHiringModal({
  money,
  totalEmployees,
  maxEmployees,
  candidates,
  onHireCandidate,
  onRejectCandidate,
  onRefreshCandidates,
  onBack,
  onClose,
}: EmployeeHiringModalProps) {
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const atCapacity = totalEmployees >= maxEmployees;

  const handleHire = (cand: EmployeeCandidate) => {
    const res = onHireCandidate(cand.candidateId);
    setFeedback({ ok: res.ok, text: res.message });
  };

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-4xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-emerald-600 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to employee dashboard"
              className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                STAFF HIRING CENTER
              </h2>
              <div className="text-xs font-semibold text-emerald-100 truncate">
                Recruit Cashiers, Stockers, Warehouse Workers, Cleaners &amp; Managers
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close hiring center"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Status Bar */}
        <div className="p-4 sm:px-6 bg-amber-50/70 border-b-2 border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl border-2 border-slate-800 bg-white px-3.5 py-1.5">
              <span className="text-xs font-bold text-slate-500 mr-2">Balance</span>
              <span className="font-mono-num text-base font-bold text-emerald-700">
                ${money.toFixed(2)}
              </span>
            </div>

            <div className="rounded-xl border-2 border-slate-800 bg-white px-3.5 py-1.5">
              <span className="text-xs font-bold text-slate-500 mr-2">Staff Capacity</span>
              <span
                className={`font-mono-num text-base font-bold ${
                  atCapacity ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {totalEmployees} / {maxEmployees}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onRefreshCandidates();
              setFeedback(null);
            }}
            className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-amber-300 hover:bg-amber-200 px-3.5 font-display text-xs sm:text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="h-4 w-4" />
            <span>New Candidates</span>
          </button>
        </div>

        {/* Candidate Grid */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-4">
          {atCapacity && (
            <div className="rounded-xl border-2 border-slate-800 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-amber-900 flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                You reached the current staff limit ({maxEmployees}/{maxEmployees}). Dismiss an
                employee first to hire someone new.
              </span>
            </div>
          )}

          {feedback && (
            <div
              className={`rounded-xl border-2 border-slate-800 px-3.5 py-2.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                feedback.ok ? 'bg-emerald-50 text-emerald-900' : 'bg-rose-50 text-rose-900'
              }`}
            >
              {feedback.ok ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {candidates.map((cand) => {
              const meta = EMPLOYEE_ROLE_META[cand.role];
              const canAfford = money >= cand.hiringCost;
              const disabled = atCapacity || !canAfford;

              return (
                <div
                  key={cand.candidateId}
                  className="rounded-2xl border-2 border-slate-800 bg-white p-4 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className="inline-block h-3.5 w-3.5 rounded-full border border-slate-800 shrink-0"
                            style={{ backgroundColor: meta.shirtColor }}
                          />
                          <h3 className="font-display text-lg font-bold text-slate-900 truncate">
                            {cand.name}
                          </h3>
                        </div>
                        <span
                          className="inline-block mt-1 rounded-lg px-2.5 py-0.5 text-xs font-bold"
                          style={{ backgroundColor: meta.badgeBg, color: meta.badgeText }}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="flex items-center justify-end gap-0.5 text-amber-500">
                          {Array.from({ length: cand.skillLevel }).map((_, i) => (
                            <Star key={i} className="h-3.5 w-3.5 fill-amber-400" />
                          ))}
                        </div>
                        <div className="font-mono-num text-xs font-bold text-slate-600 mt-0.5">
                          Skill Lv.{cand.skillLevel} · {cand.productivity.toFixed(2)}×
                        </div>
                      </div>
                    </div>

                    <p className="text-xs font-semibold text-slate-600 mt-2.5 leading-relaxed">
                      {cand.bio}
                    </p>
                    <p className="text-[11px] font-semibold text-slate-500 mt-1">
                      {meta.description}
                    </p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-200 flex items-center justify-between gap-2">
                    <div>
                      <div className="text-[11px] font-bold text-slate-500">
                        Hiring Fee{' '}
                        <span
                          className={`font-mono-num text-sm ${
                            canAfford ? 'text-slate-900' : 'text-rose-600'
                          }`}
                        >
                          ${cand.hiringCost.toFixed(0)}
                        </span>
                      </div>
                      <div className="text-[11px] font-bold text-slate-500">
                        Daily Wage{' '}
                        <span className="font-mono-num text-rose-600">
                          ${cand.salaryPerDay.toFixed(0)}/day
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onRejectCandidate(cand.candidateId)}
                        title="Reject candidate"
                        aria-label={`Reject ${cand.name}`}
                        className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 cursor-pointer"
                      >
                        <ThumbsDown className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => handleHire(cand)}
                        className={`cartoon-btn flex h-10 items-center gap-1.5 rounded-xl px-4 font-display text-sm font-bold whitespace-nowrap ${
                          disabled
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed opacity-70'
                            : 'bg-emerald-500 hover:bg-emerald-400 text-white cursor-pointer'
                        }`}
                      >
                        <UserPlus className="h-4 w-4" />
                        <span>{canAfford ? 'Hire' : 'Low Funds'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={onBack}
            className="cartoon-btn rounded-xl bg-white hover:bg-slate-50 px-4 py-2 font-display text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Back to Staff Roster
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
