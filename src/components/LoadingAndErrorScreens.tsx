import { RefreshCw, AlertTriangle, RotateCcw } from 'lucide-react';

interface LoadingScreenProps {
  progress: number;
  stage: string;
}

export function LoadingScreen({ progress, stage }: LoadingScreenProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2b3d] p-6">
      <div className="cartoon-card w-full max-w-md rounded-3xl p-7 text-center">
        <h1 className="font-display text-3xl font-bold text-slate-900">
          SUPERMARKET SIMULATOR
        </h1>
        <p className="mt-2 text-sm font-semibold text-slate-600">{stage}</p>

        <div className="mt-6 h-5 w-full overflow-hidden rounded-full border-2 border-slate-900 bg-slate-200">
          <div
            className="h-full bg-emerald-500 transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${Math.max(0.08, Math.min(1, progress / 100))})` }}
          />
        </div>
        <div className="mt-2 font-mono-num text-xs font-bold text-slate-500">
          {Math.round(progress)}%
        </div>
      </div>
    </div>
  );
}

interface ErrorScreenProps {
  message: string;
  onRetry: () => void;
}

export function ErrorScreen({ message, onRetry }: ErrorScreenProps) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2b3d] p-6">
      <div className="cartoon-card w-full max-w-md rounded-3xl p-7 text-center">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 border-2 border-slate-900 text-rose-600">
          <AlertTriangle className="h-7 w-7" />
        </div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          3D Graphics Error
        </h2>
        <p className="mt-2 text-sm font-medium text-slate-600">{message}</p>
        <button
          type="button"
          onClick={onRetry}
          className="cartoon-btn mt-6 inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3 font-display text-base font-bold text-white cursor-pointer"
        >
          <RefreshCw className="h-4 w-4" />
          <span>Reload Store</span>
        </button>
      </div>
    </div>
  );
}

interface ExitScreenProps {
  onReturn: () => void;
}

export function ExitScreen({ onReturn }: ExitScreenProps) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/65 p-6">
      <div className="cartoon-card w-full max-w-sm rounded-3xl p-7 text-center">
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Thanks for Visiting!
        </h2>
        <p className="mt-2 text-sm font-medium text-slate-600">
          Your supermarket is locked up and waiting whenever you&apos;re ready to open for business.
        </p>
        <button
          type="button"
          onClick={onReturn}
          className="cartoon-btn mt-6 w-full inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-6 py-3 font-display text-lg font-bold text-white cursor-pointer"
        >
          <RotateCcw className="h-5 w-5" />
          <span>Back to Main Menu</span>
        </button>
      </div>
    </div>
  );
}
