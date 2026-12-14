import * as THREE from 'three';
import type { CustomerRig } from './CustomerFactory';
import type { CustomerState } from '../types';

/**
 * Procedural skeletal-style animator for 3D cartoon customers.
 * Drives smooth walking, idle/queue waiting, shelf searching, product pickup, and turning poses.
 */
export class CustomerAnimator {
  private walkPhase = Math.random() * Math.PI * 2;
  private idlePhase = Math.random() * Math.PI * 2;
  private pickupProgress = 0;

  public resetPickupAnimation(): void {
    this.pickupProgress = 0;
  }

  public update(
    rig: CustomerRig,
    state: CustomerState,
    moveSpeed: number,
    turnRate: number,
    dt: number
  ): void {
    const usesTrolley = rig.appearance.usesTrolley;
    const basePelvisY = 0.71 * rig.appearance.heightScale;

    let targetLeftLeg = 0;
    let targetRightLeg = 0;
    let targetLeftArmX = 0;
    let targetRightArmX = 0;
    let targetLeftArmZ = 0.06;
    let targetRightArmZ = -0.06;
    let targetHeadY = 0;
    let targetHeadX = 0;
    let targetTorsoX = 0;
    let targetTorsoZ = 0;
    let targetPelvisY = basePelvisY;

    const isWalking =
      moveSpeed > 0.12 &&
      (state === 'ENTERING' ||
        state === 'WALKING_TO_AISLE' ||
        state === 'WALKING_TO_NEXT_PRODUCT' ||
        state === 'GOING_TO_CHECKOUT' ||
        state === 'LEAVING');

    if (isWalking) {
      this.walkPhase += dt * (4.4 + moveSpeed * 2.1);
      const stride = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.cos(this.walkPhase));

      targetLeftLeg = stride * 0.56;
      targetRightLeg = -stride * 0.56;
      targetPelvisY = basePelvisY + bounce * 0.032;
      targetTorsoX = 0.06;
      targetTorsoZ = THREE.MathUtils.clamp(-turnRate * 0.06, -0.1, 0.1);
      targetHeadY = THREE.MathUtils.clamp(turnRate * 0.08, -0.25, 0.25);

      if (usesTrolley) {
        // Both hands forward gripping trolley bar
        targetLeftArmX = -0.82;
        targetRightArmX = -0.82;
        targetLeftArmZ = -0.05;
        targetRightArmZ = 0.05;
      } else {
        // Left arm swings naturally, right arm holds basket comfortably at side
        targetLeftArmX = -stride * 0.45;
        targetRightArmX = -0.22 + stride * 0.06;
        targetRightArmZ = -0.16;
      }
    } else if (state === 'SEARCHING_FOR_PRODUCT') {
      // Curious shelf inspection: gentle side-to-side head scan & slight upward/downward glance
      this.idlePhase += dt * 2.4;
      targetHeadY = Math.sin(this.idlePhase) * 0.34;
      targetHeadX = Math.sin(this.idlePhase * 0.7) * 0.12;
      targetTorsoX = 0.05;
      targetPelvisY = basePelvisY + Math.sin(this.idlePhase * 1.5) * 0.008;

      if (usesTrolley) {
        targetLeftArmX = -0.78;
        targetRightArmX = -0.78;
      } else {
        targetLeftArmX = -0.35; // Hand near chin/ready to pick
        targetRightArmX = -0.2;
        targetRightArmZ = -0.16;
      }
    } else if (state === 'PICKING_PRODUCT') {
      // Reach forward toward shelf, grab product, and bring back to basket/trolley
      this.pickupProgress = Math.min(1, this.pickupProgress + dt * 1.35);
      const reachWave = Math.sin(this.pickupProgress * Math.PI);

      targetTorsoX = reachWave * 0.16;
      targetHeadX = -reachWave * 0.1;
      targetLeftArmX = -0.25 - reachWave * 1.05;
      targetLeftArmZ = 0.08 - reachWave * 0.14;

      if (usesTrolley) {
        targetRightArmX = -0.78;
      } else {
        targetRightArmX = -0.28;
        targetRightArmZ = -0.18;
      }
    } else {
      // WAITING_IN_QUEUE or brief IDLE: calm breathing + subtle look toward checkout
      this.idlePhase += dt * 1.8;
      targetPelvisY = basePelvisY + Math.sin(this.idlePhase) * 0.007;
      targetHeadY = Math.sin(this.idlePhase * 0.55) * 0.22;
      targetTorsoZ = Math.sin(this.idlePhase * 0.5) * 0.025;

      if (usesTrolley) {
        targetLeftArmX = -0.78;
        targetRightArmX = -0.78;
      } else {
        targetLeftArmX = 0.04;
        targetRightArmX = -0.22;
        targetRightArmZ = -0.15;
      }
    }

    const lambda = 11;
    rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, targetPelvisY, lambda, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLeg, lambda, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetRightLeg, lambda, dt);
    rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetLeftArmX, lambda, dt);
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetRightArmX, lambda, dt);
    rig.leftArm.rotation.z = THREE.MathUtils.damp(rig.leftArm.rotation.z, targetLeftArmZ, lambda, dt);
    rig.rightArm.rotation.z = THREE.MathUtils.damp(rig.rightArm.rotation.z, targetRightArmZ, lambda, dt);
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, targetHeadY, lambda, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, targetHeadX, lambda, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, lambda, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, targetTorsoZ, lambda, dt);
  }
}
