import { Award, Trophy, X } from 'lucide-react';
import type { ProgressionNotification } from '../game/types';

interface AchievementNotificationProps {
  notification: ProgressionNotification | null;
  onDismiss: () => void;
}

/**
 * Compact, non-blocking top banner notifying the player of newly unlocked Store Levels
 * or Achievements without covering the crosshair or interactive gameplay space.
 */
export function AchievementNotification({
  notification,
  onDismiss,
}: AchievementNotificationProps) {
  if (!notification) return null;

  const isLevelUp = notification.kind === 'level_up';

  return (
    <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,420px)] px-2">
      <div
        className={`pointer-events-auto rounded-2xl border-[3px] border-slate-900 shadow-[0_6px_0_#0f172a] p-3.5 flex items-start gap-3 ${
          isLevelUp ? 'bg-amber-300 text-slate-950' : 'bg-emerald-500 text-slate-950'
        }`}
      >
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-slate-900 bg-white">
          {isLevelUp ? (
            <Award className="h-6 w-6 text-amber-600" />
          ) : (
            <Trophy className="h-6 w-6 text-emerald-600" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="font-display text-sm sm:text-base font-extrabold leading-tight">
            {notification.title}
          </div>
          <div className="text-xs font-bold text-slate-900/85 mt-0.5 leading-snug">
            {notification.subtitle}
          </div>
          {notification.rewards && notification.rewards.length > 0 && (
            <ul className="mt-1.5 space-y-0.5">
              {notification.rewards.map((r, idx) => (
                <li key={idx} className="text-[11px] font-bold text-slate-900">
                  • {r}
                </li>
              ))}
            </ul>
          )}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-slate-900 bg-white/90 hover:bg-white text-slate-900 cursor-pointer"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
