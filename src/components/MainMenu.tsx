import { Play, Settings, LogOut } from 'lucide-react';

interface MainMenuProps {
  onPlay: () => void;
  onOpenSettings: () => void;
  onExit: () => void;
}

export function MainMenu({ onPlay, onOpenSettings, onExit }: MainMenuProps) {
  return (
    <div className="fixed inset-0 z-20 flex items-center justify-center bg-slate-950/38 p-4">
      <div className="cartoon-card w-full max-w-md rounded-3xl overflow-hidden">
        {/* Stylized Cartoon Storefront Awning Header */}
        <div
          className="h-7 w-full border-b-[3px] border-slate-800"
          style={{
            backgroundImage:
              'repeating-linear-gradient(90deg, #ef4444 0px, #ef4444 28px, #fffdf7 28px, #fffdf7 56px)',
          }}
        />

        <div className="px-7 pt-7 pb-8 flex flex-col items-center text-center">
          {/* Custom Cartoon Supermarket Emblem */}
          <div className="mb-4 flex h-20 w-20 items-center justify-center rounded-2xl bg-amber-300 border-[3px] border-slate-800 shadow-[0_4px_0_#1e293b]">
            <svg
              viewBox="0 0 64 64"
              className="h-12 w-12"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 14H15L21 40H49L55 21H18"
                stroke="#1e293b"
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <rect x="24" y="25" width="9" height="10" rx="2" fill="#10b981" stroke="#1e293b" strokeWidth="2.5" />
              <rect x="36" y="22" width="10" height="13" rx="2" fill="#f97316" stroke="#1e293b" strokeWidth="2.5" />
              <circle cx="24" cy="49" r="4.5" fill="#fffdf7" stroke="#1e293b" strokeWidth="3.5" />
              <circle cx="45" cy="49" r="4.5" fill="#fffdf7" stroke="#1e293b" strokeWidth="3.5" />
            </svg>
          </div>

          <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 leading-tight text-balance">
            SUPERMARKET SIMULATOR
          </h1>
          <p className="mt-2 text-sm font-medium text-slate-600">
            Explore your store, test the entrance &amp; checkout, and prepare for opening day.
          </p>

          {/* Primary Menu Buttons */}
          <div className="mt-7 w-full flex flex-col gap-3.5">
            <button
              type="button"
              onClick={onPlay}
              className="cartoon-btn w-full flex items-center justify-center gap-2.5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3.5 font-display text-xl font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>PLAY</span>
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
              onClick={onExit}
              className="cartoon-btn w-full flex items-center justify-center gap-2.5 rounded-2xl bg-rose-500 hover:bg-rose-400 px-6 py-3 font-display text-lg font-bold text-white cursor-pointer whitespace-nowrap"
            >
              <LogOut className="h-5 w-5" />
              <span>EXIT</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
