import { useRef, useState, type PointerEvent } from 'react';
import { Hand, Zap, Package } from 'lucide-react';
import type { InteractableInfo } from '../game/types';

interface MobileControlsProps {
  activeInteractable: InteractableInfo | null;
  onMoveChange: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprintChange: (sprinting: boolean) => void;
  onInteract: () => void;
  onToggleInventory: () => void;
}

const JOYSTICK_RADIUS = 52;

/**
 * Isolated multi-touch Mobile Controls using Pointer Events (pointerId tracking):
 * - Bottom-left virtual joystick (works simultaneously with camera look)
 * - Right-side camera look pad
 * - Sprint toggle button & Interact button (responsive across mobile screen sizes)
 */
export function MobileControls({
  activeInteractable,
  onMoveChange,
  onLookDelta,
  onSprintChange,
  onInteract,
  onToggleInventory,
}: MobileControlsProps) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);

  const joystickPointerId = useRef<number | null>(null);
  const joystickCenter = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joystickBaseRef = useRef<HTMLDivElement | null>(null);

  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  // --- Virtual Joystick Handlers ---
  const handleJoystickDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (joystickPointerId.current !== null || !joystickBaseRef.current) return;
    joystickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = joystickBaseRef.current.getBoundingClientRect();
    joystickCenter.current = {
      x: rect.left + rect.width / 2,
      y: rect.top + rect.height / 2,
    };
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoystickMove = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== joystickPointerId.current) return;
    updateJoystickFromPoint(e.clientX, e.clientY);
  };

  const handleJoystickUp = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    if (e.pointerId !== joystickPointerId.current) return;
    joystickPointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    setKnob({ x: 0, y: 0 });
    onMoveChange(0, 0);
  };

  const updateJoystickFromPoint = (clientX: number, clientY: number) => {
    const dx = clientX - joystickCenter.current.x;
    const dy = clientY - joystickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, JOYSTICK_RADIUS);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 0.001 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 0.001 ? Math.sin(angle) * clamped : 0;

    setKnob({ x: kx, y: ky });
    onMoveChange(kx / JOYSTICK_RADIUS, -ky / JOYSTICK_RADIUS);
  };

  // --- Right-Side Camera Look Pad ---
  const handleLookDown = (e: PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== null) return;
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastLookPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx, dy);
  };

  const handleLookUp = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== lookPointerId.current) return;
    lookPointerId.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const toggleSprint = () => {
    const next = !sprintLocked;
    setSprintLocked(next);
    onSprintChange(next);
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-15 touch-none-strict">
      {/* Right Half Camera-Look Touch Pad */}
      <div
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        className="pointer-events-auto fixed top-16 right-0 bottom-0 left-[44%] touch-none-strict"
        aria-label="Camera look area"
      />

      {/* Bottom-Left Virtual Joystick */}
      <div
        ref={joystickBaseRef}
        onPointerDown={handleJoystickDown}
        onPointerMove={handleJoystickMove}
        onPointerUp={handleJoystickUp}
        onPointerCancel={handleJoystickUp}
        className="pointer-events-auto fixed bottom-6 left-5 sm:bottom-8 sm:left-8 flex h-32 w-32 sm:h-36 sm:w-36 items-center justify-center rounded-full border-[3px] border-slate-900/80 bg-slate-900/35 touch-none-strict"
        aria-label="Movement joystick"
      >
        <div className="h-14 w-14 rounded-full border-2 border-white/25" />
        <div
          className="absolute h-14 w-14 rounded-full border-[3px] border-slate-900 bg-amber-300 shadow-[0_3px_0_#1e293b]"
          style={{
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>

      {/* Bottom-Right Mobile Action Buttons: Inventory + Sprint + Interact */}
      <div className="pointer-events-auto fixed bottom-6 right-5 sm:bottom-8 sm:right-8 flex flex-col items-end gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onToggleInventory}
            aria-label="Open Inventory"
            className="cartoon-btn flex h-14 w-14 flex-col items-center justify-center rounded-2xl bg-sky-500 text-white font-display text-[11px] font-bold cursor-pointer"
          >
            <Package className="h-5 w-5" />
            <span>INV</span>
          </button>

          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={toggleSprint}
            aria-pressed={sprintLocked}
            className={`cartoon-btn flex h-14 w-14 flex-col items-center justify-center rounded-2xl font-display text-[11px] font-bold cursor-pointer ${
              sprintLocked
                ? 'bg-amber-400 text-slate-900'
                : 'bg-white/95 text-slate-800'
            }`}
          >
            <Zap className={`h-5 w-5 ${sprintLocked ? 'fill-current' : ''}`} />
            <span>{sprintLocked ? 'SPRINT' : 'RUN'}</span>
          </button>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={onInteract}
          disabled={!activeInteractable}
          className={`cartoon-btn flex h-18 w-18 sm:h-20 sm:w-20 flex-col items-center justify-center rounded-full font-display text-xs font-bold cursor-pointer ${
            activeInteractable
              ? 'bg-emerald-500 text-white'
              : 'bg-slate-200/80 text-slate-500 opacity-75 cursor-not-allowed'
          }`}
        >
          <Hand className="h-6 w-6 mb-0.5" />
          <span>USE</span>
        </button>
      </div>
    </div>
  );
}
