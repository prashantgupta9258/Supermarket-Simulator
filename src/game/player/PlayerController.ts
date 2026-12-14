import * as THREE from 'three';
import type { CollisionSystem } from '../world/CollisionSystem';
import type { SoundManager } from '../audio/SoundManager';
import type { GameSettings } from '../types';

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

export interface PlayerControllerCallbacks {
  onInteract: () => void;
  onRequestPause: () => void;
  onToggleInventory: () => void;
  onToggleReport?: () => void;
  onPointerLockChange: (locked: boolean) => void;
}

/**
 * First-Person Player Controller supporting both PC (WASD + Shift + Mouse/PointerLock + E + ESC)
 * and Mobile (Virtual Joystick + Look Pad + Sprint + Interact) without input interference.
 */
export class PlayerController {
  private camera: THREE.PerspectiveCamera;
  private domElement: HTMLElement;
  private collisions: CollisionSystem;
  private sound: SoundManager;
  private callbacks: PlayerControllerCallbacks;
  private settings: GameSettings;

  // Spatial state
  public readonly position = new THREE.Vector3(0, 1.65, 7.6);
  private readonly eyeHeight = 1.65;
  private readonly playerRadius = 0.42;
  private readonly walkSpeed = 4.1;
  private readonly sprintSpeed = 6.8;

  private yaw = 0; // Radians; 0 looks along -Z into the supermarket
  private pitch = -0.04;
  private velocity = new THREE.Vector3();
  private bobTimer = 0;
  private stepAccum = 0;
  private currentFov = 72;

  // Runtime mode flags
  private enabled = false;
  private isMobileMode = false;
  private pointerLocked = false;
  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private suppressUnlockPause = false;

  // PC keyboard state
  private keys = new Set<string>();

  // Mobile isolated input state
  private mobileMoveX = 0; // -1..1 (left/right)
  private mobileMoveY = 0; // -1..1 (down/up => backward/forward)
  private mobileSprinting = false;

  public isSprinting = false;
  public isMoving = false;

  // Bound event listeners for guaranteed cleanup
  private boundKeyDown: (e: KeyboardEvent) => void;
  private boundKeyUp: (e: KeyboardEvent) => void;
  private boundBlur: () => void;
  private boundMouseMove: (e: MouseEvent) => void;
  private boundMouseDown: (e: MouseEvent) => void;
  private boundMouseUp: () => void;
  private boundPointerLockChange: () => void;
  private boundPointerLockError: () => void;

  constructor(
    camera: THREE.PerspectiveCamera,
    domElement: HTMLElement,
    collisions: CollisionSystem,
    sound: SoundManager,
    settings: GameSettings,
    callbacks: PlayerControllerCallbacks
  ) {
    this.camera = camera;
    this.domElement = domElement;
    this.collisions = collisions;
    this.sound = sound;
    this.settings = { ...settings };
    this.currentFov = settings.fov;
    this.callbacks = callbacks;

    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    this.boundBlur = this.handleWindowBlur.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundMouseUp = this.handleMouseUp.bind(this);
    this.boundPointerLockChange = this.handlePointerLockChange.bind(this);
    this.boundPointerLockError = this.handlePointerLockError.bind(this);

    this.bindEvents();
    this.syncCameraTransform(0);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.boundKeyDown);
    window.addEventListener('keyup', this.boundKeyUp);
    window.addEventListener('blur', this.boundBlur);
    window.addEventListener('mousemove', this.boundMouseMove);
    this.domElement.addEventListener('mousedown', this.boundMouseDown);
    window.addEventListener('mouseup', this.boundMouseUp);
    document.addEventListener('pointerlockchange', this.boundPointerLockChange);
    document.addEventListener('pointerlockerror', this.boundPointerLockError);
  }

  public setSettings(settings: GameSettings): void {
    this.settings = { ...settings };
  }

  public setControlType(type: 'pc' | 'mobile'): void {
    this.isMobileMode = type === 'mobile';
    if (this.isMobileMode) {
      this.unlockPointer(true);
      this.keys.clear();
    } else {
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.mobileSprinting = false;
    }
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      this.keys.clear();
      this.mobileMoveX = 0;
      this.mobileMoveY = 0;
      this.isMouseDragging = false;
      this.velocity.set(0, 0, 0);
      this.isSprinting = false;
      this.isMoving = false;
      this.unlockPointer(true);
    }
  }

  public resetToSpawn(): void {
    this.position.set(0, this.eyeHeight, 7.6);
    this.yaw = 0;
    this.pitch = -0.04;
    this.velocity.set(0, 0, 0);
    this.bobTimer = 0;
    this.stepAccum = 0;
    this.syncCameraTransform(0);
  }

  public requestPointerLock(): void {
    if (this.isMobileMode || !this.enabled) return;
    if (typeof this.domElement.requestPointerLock === 'function') {
      try {
        const result = this.domElement.requestPointerLock() as unknown as Promise<void> | undefined;
        if (result && typeof result.catch === 'function') {
          result.catch(() => {
            // Gracefully fall back to click-drag look if iframe blocks pointer lock
          });
        }
      } catch {
        // Fallback click-drag look remains active
      }
    }
  }

  public unlockPointer(suppressPauseCallback = true): void {
    if (document.pointerLockElement === this.domElement) {
      this.suppressUnlockPause = suppressPauseCallback;
      try {
        document.exitPointerLock();
      } catch {
        this.suppressUnlockPause = false;
      }
    }
  }

  public isPointerLocked(): boolean {
    return this.pointerLocked;
  }

  // --- Mobile Control Bridge (isolated from PC mouse/keyboard) ---
  public setMobileMove(x: number, y: number): void {
    this.mobileMoveX = THREE.MathUtils.clamp(x, -1, 1);
    this.mobileMoveY = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setMobileSprint(active: boolean): void {
    this.mobileSprinting = active;
  }

  public applyMobileLookDelta(deltaX: number, deltaY: number): void {
    if (!this.enabled) return;
    const sens = 0.0044 * this.settings.touchSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;
    this.yaw -= deltaX * sens;
    this.pitch = THREE.MathUtils.clamp(
      this.pitch - deltaY * sens * ySign,
      -Math.PI * 0.44,
      Math.PI * 0.44
    );
  }

  // --- PC Event Handlers ---
  private handleKeyDown(e: KeyboardEvent): void {
    if (!this.enabled) return;

    if (e.code === 'Escape' || e.code === 'KeyP') {
      e.preventDefault();
      this.callbacks.onRequestPause();
      return;
    }

    if (e.code === 'KeyE' && !e.repeat) {
      e.preventDefault();
      this.callbacks.onInteract();
      return;
    }

    if (e.code === 'KeyI' && !e.repeat) {
      e.preventDefault();
      this.callbacks.onToggleInventory();
      return;
    }

    if (e.code === 'KeyR' && !e.repeat) {
      e.preventDefault();
      this.callbacks.onToggleReport?.();
      return;
    }

    if (
      e.code === 'KeyW' ||
      e.code === 'KeyA' ||
      e.code === 'KeyS' ||
      e.code === 'KeyD' ||
      e.code === 'ArrowUp' ||
      e.code === 'ArrowDown' ||
      e.code === 'ArrowLeft' ||
      e.code === 'ArrowRight' ||
      e.code === 'ShiftLeft' ||
      e.code === 'ShiftRight'
    ) {
      this.keys.add(e.code);
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    this.keys.delete(e.code);
  }

  private handleWindowBlur(): void {
    this.keys.clear();
    this.isMouseDragging = false;
  }

  private handleMouseDown(e: MouseEvent): void {
    if (!this.enabled || this.isMobileMode) return;
    if (e.button !== 0) return;

    if (!this.pointerLocked) {
      this.requestPointerLock();
      this.isMouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
  }

  private handleMouseUp(): void {
    this.isMouseDragging = false;
  }

  private handleMouseMove(e: MouseEvent): void {
    if (!this.enabled || this.isMobileMode) return;

    const sens = 0.0022 * this.settings.mouseSensitivity;
    const ySign = this.settings.invertY ? -1 : 1;

    if (this.pointerLocked) {
      // Clamp sudden browser movement spikes
      const dx = THREE.MathUtils.clamp(e.movementX, -140, 140);
      const dy = THREE.MathUtils.clamp(e.movementY, -140, 140);
      this.yaw -= dx * sens;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * sens * ySign,
        -Math.PI * 0.44,
        Math.PI * 0.44
      );
    } else if (this.isMouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sens * 1.35;
      this.pitch = THREE.MathUtils.clamp(
        this.pitch - dy * sens * 1.35 * ySign,
        -Math.PI * 0.44,
        Math.PI * 0.44
      );
    }
  }

  private handlePointerLockChange(): void {
    const locked = document.pointerLockElement === this.domElement;
    const wasLocked = this.pointerLocked;
    this.pointerLocked = locked;
    this.callbacks.onPointerLockChange(locked);

    // When browser consumes ESC to exit pointer lock during gameplay, open Pause Menu cleanly
    if (wasLocked && !locked && this.enabled && !this.isMobileMode && !this.suppressUnlockPause) {
      this.callbacks.onRequestPause();
    }
    this.suppressUnlockPause = false;
  }

  private handlePointerLockError(): void {
    this.pointerLocked = false;
    this.callbacks.onPointerLockChange(false);
  }

  /**
   * Frame-rate independent movement, collision sliding, head-bob, and FOV response.
   */
  public update(dt: number): void {
    if (!this.enabled) return;

    const clampedDt = Math.min(dt, 0.05);

    // Read directional input (isolated by active mode)
    let inputForward = 0;
    let inputRight = 0;
    let wantsSprint = false;

    if (this.isMobileMode) {
      inputForward = this.mobileMoveY;
      inputRight = this.mobileMoveX;
      wantsSprint = this.mobileSprinting;
    } else {
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) inputRight += 1;
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) inputRight -= 1;
      wantsSprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    }

    // Compute camera-relative horizontal basis vectors
    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));

    _moveDir.set(0, 0, 0);
    _moveDir.addScaledVector(_forward, inputForward);
    _moveDir.addScaledVector(_right, inputRight);

    const inputMag = Math.min(1, _moveDir.length());
    if (inputMag > 0.001) {
      _moveDir.normalize();
    }

    this.isSprinting = wantsSprint && inputMag > 0.15 && inputForward > -0.1;
    const targetSpeed = (this.isSprinting ? this.sprintSpeed : this.walkSpeed) * inputMag;

    // Smooth exponential acceleration/deceleration
    const targetVx = _moveDir.x * targetSpeed;
    const targetVz = _moveDir.z * targetSpeed;
    const accelLambda = inputMag > 0.01 ? 14 : 16;

    this.velocity.x = THREE.MathUtils.damp(this.velocity.x, targetVx, accelLambda, clampedDt);
    this.velocity.z = THREE.MathUtils.damp(this.velocity.z, targetVz, accelLambda, clampedDt);

    // Apply displacement + sliding AABB collision resolution
    this.position.x += this.velocity.x * clampedDt;
    this.position.z += this.velocity.z * clampedDt;
    this.collisions.resolveMovement(this.position, this.playerRadius);

    // Head-bob + procedural tile footsteps
    const horizSpeed = Math.hypot(this.velocity.x, this.velocity.z);
    this.isMoving = horizSpeed > 0.35;
    let bobOffsetY = 0;
    if (this.isMoving) {
      const freq = this.isSprinting ? 12.5 : 8.5;
      const amp = this.isSprinting ? 0.052 : 0.032;
      this.bobTimer += clampedDt * freq;
      bobOffsetY = Math.sin(this.bobTimer) * amp * Math.min(1, horizSpeed / this.walkSpeed);

      this.stepAccum += horizSpeed * clampedDt;
      const stride = this.isSprinting ? 2.15 : 1.85;
      if (this.stepAccum >= stride) {
        this.stepAccum = 0;
        this.sound.playFootstep(this.isSprinting);
      }
    } else {
      this.bobTimer = 0;
      this.stepAccum = 1.2;
    }

    // Subtle sprint FOV boost
    const targetFov = this.settings.fov + (this.isSprinting ? 5.5 : 0);
    if (Math.abs(this.currentFov - targetFov) > 0.05) {
      this.currentFov = THREE.MathUtils.damp(this.currentFov, targetFov, 9, clampedDt);
      this.camera.fov = this.currentFov;
      this.camera.updateProjectionMatrix();
    }

    this.syncCameraTransform(bobOffsetY);
  }

  private syncCameraTransform(bobOffsetY: number): void {
    this.camera.position.set(this.position.x, this.eyeHeight + bobOffsetY, this.position.z);
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
  }

  public dispose(): void {
    this.unlockPointer(true);
    window.removeEventListener('keydown', this.boundKeyDown);
    window.removeEventListener('keyup', this.boundKeyUp);
    window.removeEventListener('blur', this.boundBlur);
    window.removeEventListener('mousemove', this.boundMouseMove);
    this.domElement.removeEventListener('mousedown', this.boundMouseDown);
    window.removeEventListener('mouseup', this.boundMouseUp);
    document.removeEventListener('pointerlockchange', this.boundPointerLockChange);
    document.removeEventListener('pointerlockerror', this.boundPointerLockError);
  }
}
