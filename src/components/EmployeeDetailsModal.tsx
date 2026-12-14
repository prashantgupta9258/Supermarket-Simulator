import { useState } from 'react';
import {
  X,
  ArrowLeft,
  Star,
  Clock,
  ClipboardList,
  Trash2,
  MapPin,
  Briefcase,
} from 'lucide-react';
import { EMPLOYEE_ROLES, EMPLOYEE_ROLE_META } from '../game/employees/EmployeeFactory';
import type { EmployeeRecord, EmployeeRole, EmployeeShift } from '../game/types';

interface EmployeeDetailsModalProps {
  employee: EmployeeRecord;
  onChangeRole: (employeeId: string, role: EmployeeRole) => void;
  onSetShift: (employeeId: string, shift: EmployeeShift) => void;
  onOpenTask: (employeeId: string) => void;
  onFireEmployee: (employeeId: string) => void;
  onBack: () => void;
  onClose: () => void;
}

const SHIFT_OPTIONS: Array<{ id: EmployeeShift; label: string; hours: string }> = [
  { id: 'full_day', label: 'Full Day', hours: '08:00 – 21:00 (Break 13:00)' },
  { id: 'morning', label: 'Morning', hours: '06:00 – 14:00 (Break 10:00)' },
  { id: 'evening', label: 'Evening', hours: '13:00 – 22:00 (Break 17:30)' },
];

export function EmployeeDetailsModal({
  employee,
  onChangeRole,
  onSetShift,
  onOpenTask,
  onFireEmployee,
  onBack,
  onClose,
}: EmployeeDetailsModalProps) {
  const [confirmFire, setConfirmFire] = useState(false);
  const roleMeta = EMPLOYEE_ROLE_META[employee.role];
  const xpIntoLevel = employee.experience % 120;
  const xpProgressPct = employee.skillLevel >= 5 ? 100 : Math.round((xpIntoLevel / 120) * 100);

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-2xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-slate-900 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={onBack}
              aria-label="Back to employee roster"
              className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-tight truncate">
                {employee.name}
              </h2>
              <div className="text-xs font-semibold text-slate-300 truncate">
                {employee.id} · Hired Day {employee.hiredDay} · {roleMeta.label}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close employee details"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-4">
          {/* Performance Overview */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Daily Wage</div>
              <div className="font-mono-num text-base font-bold text-rose-600">
                ${employee.salaryPerDay.toFixed(0)}/day
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Skill Level</div>
              <div className="font-mono-num text-base font-bold text-amber-600 flex items-center gap-1">
                <Star className="h-4 w-4 fill-amber-400 text-amber-500" />
                <span>Lv.{employee.skillLevel}</span>
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Productivity</div>
              <div className="font-mono-num text-base font-bold text-emerald-700">
                {employee.productivity.toFixed(2)}×
              </div>
            </div>

            <div className="rounded-2xl border-2 border-slate-800 bg-white px-3 py-2">
              <div className="text-[11px] font-bold text-slate-500">Tasks Done</div>
              <div className="font-mono-num text-base font-bold text-slate-900">
                {employee.tasksCompleted}
              </div>
            </div>
          </div>

          {/* Live Status & XP Bar */}
          <div className="rounded-2xl border-2 border-slate-800 bg-white p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-bold text-slate-900">
                Current Activity: <span className="text-indigo-700">{employee.statusText}</span>
              </div>
              <div className="flex items-center gap-1 font-mono-num text-xs font-semibold text-slate-500">
                <MapPin className="h-3.5 w-3.5" />
                <span>
                  ({employee.position.x.toFixed(1)}, {employee.position.z.toFixed(1)})
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs font-bold text-slate-600 mb-1">
                <span>Experience Progress</span>
                <span className="font-mono-num">
                  {employee.skillLevel >= 5 ? 'Max Level (Lv.5)' : `${xpIntoLevel} / 120 XP`}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full border border-slate-800 bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-amber-400 transition-all duration-300"
                  style={{ width: `${xpProgressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Role Reassignment */}
          <div className="rounded-2xl border-2 border-slate-800 bg-white p-4">
            <div className="flex items-center gap-2 mb-2.5">
              <Briefcase className="h-4 w-4 text-slate-700" />
              <h3 className="font-display text-base font-bold text-slate-900">
                Role &amp; Uniform
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {EMPLOYEE_ROLES.map((roleId) => {
                const meta = EMPLOYEE_ROLE_META[roleId];
                const active = employee.role === roleId;
                return (
                  <button
                    key={roleId}
                    type="button"
                    onClick={() => onChangeRole(employee.id, roleId)}
                    className={`rounded-xl border-2 border-slate-800 px-3 py-2 text-left cursor-pointer transition-colors ${
                      active
                        ? 'bg-amber-200 text-slate-900 shadow-[0_2px_0_#1e293b]'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-bold flex items-center gap-1.5">
                        <span
                          className="inline-block h-3 w-3 rounded-full border border-slate-800"
                          style={{ backgroundColor: meta.shirtColor }}
                        />
                        {meta.label}
                      </span>
                      <span className="font-mono-num text-xs font-bold text-slate-600">
                        ${meta.baseSalary + (employee.skillLevel - 1) * 9}/d
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Work Shift Selector */}
          <div className="rounded-2xl border-2 border-slate-800 bg-white p-4">
            <div className="flex items-center gap-2 mb-2.5">
              <Clock className="h-4 w-4 text-slate-700" />
              <h3 className="font-display text-base font-bold text-slate-900">Work Shift</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {SHIFT_OPTIONS.map((opt) => {
                const active = employee.shift === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => onSetShift(employee.id, opt.id)}
                    className={`rounded-xl border-2 border-slate-800 px-3 py-2 text-left cursor-pointer ${
                      active
                        ? 'bg-sky-200 text-slate-900 shadow-[0_2px_0_#1e293b]'
                        : 'bg-slate-50 hover:bg-slate-100 text-slate-800'
                    }`}
                  >
                    <div className="font-display text-sm font-bold">{opt.label}</div>
                    <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                      {opt.hours}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenTask(employee.id)}
              className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 px-4 font-display text-sm font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <ClipboardList className="h-4 w-4" />
              <span>Assign Task</span>
            </button>

            {confirmFire ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onFireEmployee(employee.id);
                    onBack();
                  }}
                  className="cartoon-btn h-10 rounded-xl bg-rose-600 hover:bg-rose-500 px-3.5 font-display text-sm font-bold text-white cursor-pointer whitespace-nowrap"
                >
                  Confirm Fire
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmFire(false)}
                  className="h-10 rounded-xl border-2 border-slate-800 bg-white px-3 text-xs font-bold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmFire(true)}
                className="cartoon-btn flex h-10 items-center gap-1.5 rounded-xl bg-rose-100 hover:bg-rose-200 px-3.5 font-display text-sm font-bold text-rose-800 cursor-pointer whitespace-nowrap"
              >
                <Trash2 className="h-4 w-4" />
                <span>Fire</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={onBack}
            className="cartoon-btn rounded-xl bg-slate-900 hover:bg-slate-800 px-5 py-2 font-display text-sm font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Back to Roster
          </button>
        </div>
      </div>
    </div>
  );
}
