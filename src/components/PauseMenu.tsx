import { Play, Settings, Home } from 'lucide-react';

interface PauseMenuProps {
  onResume: () => void;
  onOpenSettings: () => void;
  onMainMenu: () => void;
}

export function PauseMenu({ onResume, onOpenSettings, onMainMenu }: PauseMenuProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/55 p-4">
      <div className="cartoon-card w-full max-w-sm rounded-3xl overflow-hidden">
        <div className="bg-amber-300 border-b-[3px] border-slate-800 px-6 py-4 text-center">
          <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
            GAME PAUSED
          </h2>
        </div>

        <div className="p-6 flex flex-col gap-3.5">
          <button
            type="button"
            onClick={onResume}
            className="cartoon-btn w-full flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3.5 font-display text-lg font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>RESUME</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="cartoon-btn w-full flex items-center justify-center gap-2.5 rounded-2xl bg-sky-500 hover:bg-sky-400 px-6 py-3 font-display text-lg font-bold text-white cursor-pointer whitespace-nowrap"
          >
            <Settings className="h-5 w-5" />
            <span>SETTINGS</span>
          </button>

          <button
            type="button"
            onClick={onMainMenu}
            className="cartoon-btn w-full flex items-center justify-center gap-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 px-6 py-3 font-display text-lg font-bold text-slate-900 cursor-pointer whitespace-nowrap"
          >
            <Home className="h-5 w-5" />
            <span>MAIN MENU</span>
          </button>
        </div>
      </div>
    </div>
  );
}
