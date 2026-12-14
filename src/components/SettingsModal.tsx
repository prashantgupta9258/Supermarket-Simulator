import { X, RotateCcw, Volume2, VolumeX, Monitor, Smartphone, Sparkles, Gauge } from 'lucide-react';
import {
  DEFAULT_SETTINGS,
  type ControlMode,
  type DifficultyLevel,
  type GameSettings,
  type PerformanceMode,
  type TargetFps,
} from '../game/types';

interface SettingsModalProps {
  settings: GameSettings;
  onChange: (next: GameSettings) => void;
  onClose: () => void;
}

export function SettingsModal({ settings, onChange, onClose }: SettingsModalProps) {
  const update = <K extends keyof GameSettings>(key: K, value: GameSettings[K]) => {
    onChange({ ...settings, [key]: value });
  };

  const controlOptions: { value: ControlMode; label: string }[] = [
    { value: 'auto', label: 'Auto' },
    { value: 'pc', label: 'PC' },
    { value: 'mobile', label: 'Mobile' },
  ];

  const difficultyOptions: { value: DifficultyLevel; label: string }[] = [
    { value: 'relaxed', label: 'Relaxed' },
    { value: 'normal', label: 'Normal' },
    { value: 'busy', label: 'Busy' },
  ];

  const fpsOptions: { value: TargetFps; label: string }[] = [
    { value: 60, label: '60 FPS' },
    { value: 120, label: '120 FPS' },
    { value: 150, label: '150+ FPS' },
    { value: 240, label: 'Max' },
  ];

  const performanceOptions: { value: PerformanceMode; label: string }[] = [
    { value: 'ultra_fps', label: 'Ultra FPS' },
    { value: 'balanced', label: 'Balanced' },
    { value: 'high_quality', label: 'Quality' },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/65 p-4">
      <div className="cartoon-card w-full max-w-lg max-h-[90vh] rounded-3xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between bg-sky-500 border-b-[3px] border-slate-800 px-6 py-4">
          <h2 className="font-display text-2xl font-bold text-white tracking-tight">
            SETTINGS
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="cartoon-btn flex h-10 w-10 items-center justify-center rounded-xl bg-white text-slate-900 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="p-6 overflow-y-auto space-y-5 text-slate-800">
          {/* Control Mode */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-bold text-slate-800">Input Controls</span>
              <span className="text-xs font-medium text-slate-500">
                Switch anytime to test PC or Mobile
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {controlOptions.map((opt) => {
                const active = settings.controlMode === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => update('controlMode', opt.value)}
                    className={`flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-800 py-2.5 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-emerald-500 text-white shadow-[0_3px_0_#1e293b]'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {opt.value === 'pc' && <Monitor className="h-4 w-4" />}
                    {opt.value === 'mobile' && <Smartphone className="h-4 w-4" />}
                    {opt.value === 'auto' && <Sparkles className="h-4 w-4" />}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Performance & Target FPS */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="flex items-center gap-1.5 text-sm font-bold text-slate-800">
                  <Gauge className="h-4 w-4 text-emerald-600" />
                  Target Frame Rate (FPS)
                </span>
                <span className="text-xs font-medium text-slate-500">
                  Up to display max Hz
                </span>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {fpsOptions.map((opt) => {
                  const active = (settings.targetFps ?? 150) === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('targetFps', opt.value)}
                      className={`rounded-xl border-2 border-slate-800 py-2 text-xs sm:text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-emerald-500 text-white shadow-[0_3px_0_#1e293b]'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-slate-800">Graphics Mode</span>
                <span className="text-xs font-medium text-slate-500">
                  Auto-scales resolution for high FPS
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {performanceOptions.map((opt) => {
                  const active = (settings.performanceMode ?? 'ultra_fps') === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('performanceMode', opt.value)}
                      className={`rounded-xl border-2 border-slate-800 py-2 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-sky-500 text-white shadow-[0_3px_0_#1e293b]'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Mouse Sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="mouse-sens" className="text-sm font-bold">
                Mouse Sensitivity
              </label>
              <span className="font-mono-num text-sm font-bold text-slate-700">
                {settings.mouseSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="mouse-sens"
              type="range"
              min="0.3"
              max="2.5"
              step="0.1"
              value={settings.mouseSensitivity}
              onChange={(e) => update('mouseSensitivity', parseFloat(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Touch Sensitivity */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="touch-sens" className="text-sm font-bold">
                Touch Look Sensitivity
              </label>
              <span className="font-mono-num text-sm font-bold text-slate-700">
                {settings.touchSensitivity.toFixed(1)}x
              </span>
            </div>
            <input
              id="touch-sens"
              type="range"
              min="0.3"
              max="2.5"
              step="0.1"
              value={settings.touchSensitivity}
              onChange={(e) => update('touchSensitivity', parseFloat(e.target.value))}
              className="w-full accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Field of View */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="fov-slider" className="text-sm font-bold">
                Camera Field of View (FOV)
              </label>
              <span className="font-mono-num text-sm font-bold text-slate-700">
                {settings.fov}°
              </span>
            </div>
            <input
              id="fov-slider"
              type="range"
              min="60"
              max="95"
              step="1"
              value={settings.fov}
              onChange={(e) => update('fov', parseInt(e.target.value, 10))}
              className="w-full accent-sky-500 cursor-pointer"
            />
          </div>

          {/* Sound Volume & Toggle */}
          <div className="space-y-2.5 pt-1 border-t border-slate-200">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold">Sound Effects</span>
              <button
                type="button"
                onClick={() => update('sfxEnabled', !settings.sfxEnabled)}
                className={`flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  settings.sfxEnabled ? 'bg-emerald-500 text-white' : 'bg-slate-200 text-slate-700'
                }`}
              >
                {settings.sfxEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
                <span>{settings.sfxEnabled ? 'On' : 'Muted'}</span>
              </button>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="volume-slider" className="text-xs font-semibold text-slate-600">
                  Master Volume
                </label>
                <span className="font-mono-num text-xs font-bold text-slate-700">
                  {Math.round(settings.masterVolume * 100)}%
                </span>
              </div>
              <input
                id="volume-slider"
                type="range"
                min="0"
                max="1"
                step="0.05"
                disabled={!settings.sfxEnabled}
                value={settings.masterVolume}
                onChange={(e) => update('masterVolume', parseFloat(e.target.value))}
                className="w-full accent-amber-500 cursor-pointer disabled:opacity-40"
              />
            </div>
          </div>

          {/* Customer Simulation Settings */}
          <div className="space-y-3 pt-2 border-t border-slate-200">
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-slate-800">Customer Traffic Difficulty</span>
                <span className="text-xs font-medium text-slate-500">
                  Controls spawn rate &amp; list size
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {difficultyOptions.map((opt) => {
                  const active = settings.customerDifficulty === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => update('customerDifficulty', opt.value)}
                      className={`rounded-xl border-2 border-slate-800 py-2 text-sm font-bold cursor-pointer transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-amber-300 text-slate-900 shadow-[0_3px_0_#1e293b]'
                          : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="max-customers" className="text-sm font-bold">
                  Max Active Customers
                </label>
                <span className="font-mono-num text-sm font-bold text-slate-700">
                  {settings.maxCustomers}
                </span>
              </div>
              <input
                id="max-customers"
                type="range"
                min="2"
                max="12"
                step="1"
                value={settings.maxCustomers}
                onChange={(e) => update('maxCustomers', parseInt(e.target.value, 10))}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </div>
          </div>

          {/* Toggles */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-200">
            <label className="flex items-center justify-between rounded-xl border-2 border-slate-300 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
              <span className="text-sm font-bold text-slate-800">Invert Y-Axis</span>
              <input
                type="checkbox"
                checked={settings.invertY}
                onChange={(e) => update('invertY', e.target.checked)}
                className="h-4 w-4 accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between rounded-xl border-2 border-slate-300 bg-slate-50 px-3.5 py-2.5 cursor-pointer">
              <span className="text-sm font-bold text-slate-800">Show Controls Bar</span>
              <input
                type="checkbox"
                checked={settings.showControlsHint}
                onChange={(e) => update('showControlsHint', e.target.checked)}
                className="h-4 w-4 accent-emerald-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 bg-slate-100 border-t-[3px] border-slate-800 px-6 py-4">
          <button
            type="button"
            onClick={() => onChange({ ...DEFAULT_SETTINGS })}
            className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white px-4 py-2 text-sm font-bold text-slate-800 hover:bg-slate-50 cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Reset</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="cartoon-btn rounded-xl bg-emerald-500 hover:bg-emerald-400 px-6 py-2 font-display text-base font-bold text-white cursor-pointer whitespace-nowrap"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
