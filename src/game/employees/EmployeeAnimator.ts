import * as THREE from 'three';
import type { EmployeeRig } from './EmployeeFactory';
import type { EmployeeAIState } from '../types';

/**
 * Procedural skeletal-style animator for 3D cartoon supermarket employees.
 * Supports natural walking, box carrying, cashier barcode scanning, shelf restocking,
 * floor sweeping, manager clipboard oversight, and calm break/idle poses.
 */
export class EmployeeAnimator {
  private walkPhase = Math.random() * Math.PI * 2;
  private workPhase = Math.random() * Math.PI * 2;

  public update(
    rig: EmployeeRig,
    state: EmployeeAIState,
    moveSpeed: number,
    turnRate: number,
    isCarryingBox: boolean,
    dt: number
  ): void {
    const basePelvisY = 0.71 * rig.appearance.heightScale;

    let targetLeftLeg = 0;
    let targetRightLeg = 0;
    let targetLeftArmX = 0;
    let targetRightArmX = 0;
    let targetLeftArmZ = 0.07;
    let targetRightArmZ = -0.07;
    let targetHeadY = 0;
    let targetHeadX = 0;
    let targetTorsoX = 0;
    let targetTorsoZ = 0;
    let targetPelvisY = basePelvisY;

    const isWalking = moveSpeed > 0.1;

    if (isWalking) {
      this.walkPhase += dt * (4.6 + moveSpeed * 2.1);
      const stride = Math.sin(this.walkPhase);
      const bounce = Math.abs(Math.cos(this.walkPhase));

      targetLeftLeg = stride * 0.54;
      targetRightLeg = -stride * 0.54;
      targetPelvisY = basePelvisY + bounce * 0.03;
      targetTorsoX = 0.05;
      targetTorsoZ = THREE.MathUtils.clamp(-turnRate * 0.05, -0.09, 0.09);
      targetHeadY = THREE.MathUtils.clamp(turnRate * 0.08, -0.22, 0.22);

      if (isCarryingBox) {
        // Both arms bent forward supporting stock box
        targetLeftArmX = -1.05;
        targetRightArmX = -1.05;
        targetLeftArmZ = -0.14;
        targetRightArmZ = 0.14;
      } else if (rig.role === 'CLEANER') {
        targetLeftArmX = -stride * 0.4;
        targetRightArmX = -0.45 + stride * 0.12;
        targetRightArmZ = -0.12;
      } else if (rig.role === 'STORE_MANAGER') {
        targetLeftArmX = -0.78; // Holding clipboard
        targetRightArmX = stride * 0.38;
      } else {
        targetLeftArmX = -stride * 0.46;
        targetRightArmX = stride * 0.46;
      }
    } else if (state === 'SCANNING') {
      // Cashier actively scanning products & operating POS monitor
      this.workPhase += dt * 4.2;
      const swipe = Math.sin(this.workPhase);
      targetRightArmX = -0.82 + swipe * 0.24;
      targetRightArmZ = -0.18 + Math.cos(this.workPhase) * 0.14;
      targetLeftArmX = -0.68 - swipe * 0.12;
      targetLeftArmZ = 0.14;
      targetHeadY = Math.sin(this.workPhase * 0.5) * 0.22;
      targetHeadX = 0.12;
      targetTorsoX = 0.08;
    } else if (state === 'COLLECTING_STOCK' || state === 'RESTOCKING') {
      // Reaching toward warehouse rack or grocery shelf
      this.workPhase += dt * 3.4;
      const reach = Math.sin(this.workPhase) * 0.5 + 0.5;
      targetLeftArmX = -0.88 - reach * 0.36;
      targetRightArmX = -0.88 - reach * 0.36;
      targetLeftArmZ = -0.06;
      targetRightArmZ = 0.06;
      targetTorsoX = 0.14 * reach;
      targetHeadX = -0.08;
    } else if (state === 'CLEANING') {
      // Sweeping broom side-to-side across litter spot
      this.workPhase += dt * 5.2;
      const sweep = Math.sin(this.workPhase);
      targetRightArmX = -0.65 + sweep * 0.28;
      targetRightArmZ = -0.12 + sweep * 0.24;
      targetLeftArmX = -0.58 - sweep * 0.22;
      targetLeftArmZ = 0.18;
      targetTorsoX = 0.16;
      targetTorsoZ = sweep * 0.08;
      targetHeadX = 0.26;
      targetPelvisY = basePelvisY - 0.03;
    } else if (state === 'WORKING') {
      // Manager reviewing clipboard or worker checking rack
      this.workPhase += dt * 2.2;
      if (rig.role === 'STORE_MANAGER') {
        targetLeftArmX = -0.92;
        targetRightArmX = -0.65 + Math.sin(this.workPhase * 1.4) * 0.12;
        targetHeadX = 0.14;
        targetHeadY = Math.sin(this.workPhase * 0.6) * 0.32;
      } else {
        targetLeftArmX = isCarryingBox ? -1.05 : -0.4;
        targetRightArmX = isCarryingBox ? -1.05 : -0.45 + Math.sin(this.workPhase) * 0.16;
        targetHeadY = Math.sin(this.workPhase * 0.7) * 0.25;
      }
    } else {
      // IDLE, BREAK, OFF_DUTY: calm breathing
      this.workPhase += dt * 1.6;
      targetPelvisY = basePelvisY + Math.sin(this.workPhase) * 0.007;
      targetHeadY = Math.sin(this.workPhase * 0.5) * 0.18;
      if (isCarryingBox) {
        targetLeftArmX = -1.02;
        targetRightArmX = -1.02;
      } else if (rig.role === 'STORE_MANAGER') {
        targetLeftArmX = -0.72;
      } else if (rig.role === 'CLEANER') {
        targetRightArmX = -0.35;
      }
    }

    const lambda = 11;
    rig.pelvis.position.y = THREE.MathUtils.damp(rig.pelvis.position.y, targetPelvisY, lambda, dt);
    rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLeftLeg, lambda, dt);
    rig.rightLeg.rotation.x = THREE.MathUtils.damp(
      rig.rightLeg.rotation.x,
      targetRightLeg,
      lambda,
      dt
    );
    rig.leftArm.rotation.x = THREE.MathUtils.damp(
      rig.leftArm.rotation.x,
      targetLeftArmX,
      lambda,
      dt
    );
    rig.rightArm.rotation.x = THREE.MathUtils.damp(
      rig.rightArm.rotation.x,
      targetRightArmX,
      lambda,
      dt
    );
    rig.leftArm.rotation.z = THREE.MathUtils.damp(
      rig.leftArm.rotation.z,
      targetLeftArmZ,
      lambda,
      dt
    );
    rig.rightArm.rotation.z = THREE.MathUtils.damp(
      rig.rightArm.rotation.z,
      targetRightArmZ,
      lambda,
      dt
    );
    rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, targetHeadY, lambda, dt);
    rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, targetHeadX, lambda, dt);
    rig.torso.rotation.x = THREE.MathUtils.damp(rig.torso.rotation.x, targetTorsoX, lambda, dt);
    rig.torso.rotation.z = THREE.MathUtils.damp(rig.torso.rotation.z, targetTorsoZ, lambda, dt);
  }
}
