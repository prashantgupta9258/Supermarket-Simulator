import { X, ArrowLeft, ClipboardList, CheckCircle2 } from 'lucide-react';
import { EMPLOYEE_ROLE_META } from '../game/employees/EmployeeFactory';
import type { EmployeeRecord, EmployeeTaskType } from '../game/types';

interface EmployeeTaskModalProps {
  employee: EmployeeRecord;
  onAssignTask: (employeeId: string, task: EmployeeTaskType) => void;
  onBack: () => void;
  onClose: () => void;
}

const TASK_OPTIONS: Array<{
  id: EmployeeTaskType;
  label: string;
  description: string;
}> = [
  {
    id: 'AUTO',
    label: 'Auto (Role Default)',
    description: 'Automatically performs the primary job assigned to this employee’s role.',
  },
  {
    id: 'CHECKOUT',
    label: 'Operate Checkout Lane 01',
    description: 'Stands behind the register, scans queued baskets & completes payments.',
  },
  {
    id: 'RESTOCK_SHELVES',
    label: 'Restock Retail Shelves',
    description: 'Fetches real boxes from warehouse racks and refills low or empty shelves.',
  },
  {
    id: 'ORGANIZE_WAREHOUSE',
    label: 'Organize Warehouse Racks',
    description: 'Consolidates partial cartons and moves misplaced stock onto home racks.',
  },
  {
    id: 'CLEAN_STORE',
    label: 'Clean Store Aisles',
    description: 'Patrols aisles and sweeps customer floor litter to maintain 100% cleanliness.',
  },
  {
    id: 'SUPERVISE_STORE',
    label: 'Supervise Store Operations',
    description: 'Patrols aisles, checkout & storage to generate live management recommendations.',
  },
];

export function EmployeeTaskModal({
  employee,
  onAssignTask,
  onBack,
  onClose,
}: EmployeeTaskModalProps) {
  const roleMeta = EMPLOYEE_ROLE_META[employee.role];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 p-3 sm:p-5">
      <div className="cartoon-card w-full max-w-xl max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-sky-600 border-b-[3px] border-slate-800 px-5 sm:px-6 py-3.5 text-white gap-3">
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
              <h2 className="font-display text-xl font-bold leading-tight truncate">
                ASSIGN TASK · {employee.name}
              </h2>
              <div className="text-xs font-semibold text-sky-100 truncate">
                Role: {roleMeta.label} · Currently: {employee.statusText}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close task assignment"
            className="cartoon-btn flex h-11 w-11 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Task Choices */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#fffdf7] space-y-2.5">
          {TASK_OPTIONS.map((task) => {
            const active = employee.assignedTask === task.id;
            const isRoleDefault = task.id === roleMeta.defaultTask;

            return (
              <button
                key={task.id}
                type="button"
                onClick={() => onAssignTask(employee.id, task.id)}
                className={`w-full rounded-2xl border-2 border-slate-800 px-4 py-3 text-left flex items-start justify-between gap-3 cursor-pointer transition-colors ${
                  active
                    ? 'bg-amber-200 text-slate-900 shadow-[0_3px_0_#1e293b]'
                    : 'bg-white hover:bg-slate-50 text-slate-900'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-slate-700 shrink-0" />
                    <span className="font-display text-base font-bold">{task.label}</span>
                    {isRoleDefault && (
                      <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[11px] font-bold text-emerald-800">
                        Role Match
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-slate-600 mt-1">{task.description}</p>
                </div>

                {active && <CheckCircle2 className="h-5 w-5 text-emerald-700 shrink-0 mt-0.5" />}
              </button>
            );
          })}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between bg-slate-100 border-t-[3px] border-slate-800 px-5 sm:px-6 py-3.5">
          <button
            type="button"
            onClick={onBack}
            className="cartoon-btn rounded-xl bg-white hover:bg-slate-50 px-4 py-2 font-display text-sm font-bold text-slate-900 cursor-pointer whitespace-nowrap"
          >
            Back
          </button>
          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-slate-900 hover:bg-slate-800 px-6 py-2 font-display text-sm font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
