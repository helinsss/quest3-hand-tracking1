import * as THREE from 'three';
import { GESTURE } from './gestures.js';

export const SCALE_CONFIG = Object.freeze({
  modelScaleDenominator: 70,           // 1:70
  modelScale: 1 / 70,                  // ≈ 0.0142857
  referenceHumanHeightM: 1.70,         // metre
  referenceEyeHeightM: 1.60,           // metre
  scaledEyeHeightM: 1.60 / 70,         // ≈ 0.022857 metre (sahne birimi)
});

/**
 * Kullanıcı hareket (locomotion) kontrolcüsü.
 *
 * ÖNEMLİ:
 * - Quest 3'ün gerçek baş pozisyonu/rotasyonu (WebXR pose) ASLA 1/70 ile çarpılmaz.
 * - Bunun yerine mimari sahne (world/model) 1:70 ölçeğinde tutulur veya sanal dünya
 *   ölçeğiyle tutarlı bir rig dönüşümü uygulanır.
 * - cameraRig, kullanıcının sanal dünyadaki konumunu (X, Z) ve Y ekseni etrafındaki
 *   rotasyonunu (yaw) yönetir. Başın yerel yüksekliği ve dönüşü WebXR tarafından
 *   doğal biçimde sağlanır.
 */
export class LocomotionController {
  constructor(cameraRig, camera, options = {}) {
    this.cameraRig = cameraRig;
    this.camera = camera;

    // 1:70 ölçekte insan yürüyüş hızı:
    // Gerçek dünyada ~1.4 m/s yürüyüş, 1:70 modelde 1.4 / 70 = 0.02 sahne birimi/s
    this.baseWalkSpeedRealMps = options.walkSpeedRealMps ?? 1.4;
    this.scaleDenominator = options.scaleDenominator ?? SCALE_CONFIG.modelScaleDenominator;
    this.turnSpeedRadPerSec = options.turnSpeedRadPerSec ?? 1.2;

    this.currentWalkSpeed = 0;
    this.currentTurnSpeed = 0;

    this._forward = new THREE.Vector3();
    this._worldUp = new THREE.Vector3(0, 1, 0);
    this._startPosition = new THREE.Vector3(0, 0, 0);
    this._startYaw = 0;
  }

  get walkSpeedScaled() {
    return this.baseWalkSpeedRealMps / this.scaleDenominator;
  }

  setStartPose(x = 0, y = 0, z = 0, yaw = 0) {
    this._startPosition.set(x, y, z);
    this._startYaw = yaw;
    this.reset();
  }

  reset() {
    this.cameraRig.position.copy(this._startPosition);
    this.cameraRig.rotation.set(0, this._startYaw, 0);
    this.currentWalkSpeed = 0;
    this.currentTurnSpeed = 0;
  }

  /**
   * @param {string} gesture - GESTURE.*
   * @param {number} deltaTime - Saniye cinsinden kare süresi
   */
  update(gesture, deltaTime) {
    const dt = Math.min(Math.max(deltaTime, 0), 0.1);

    this.currentWalkSpeed = 0;
    this.currentTurnSpeed = 0;

    if (gesture === GESTURE.WALK_FORWARD) {
      // Kameranın (headset) baktığı yönü al, Y bileşenini sıfırlayarak yatay düzleme indirge
      this.camera.getWorldDirection(this._forward);
      this._forward.y = 0;

      if (this._forward.lengthSq() > 1e-6) {
        this._forward.normalize();
        const speed = this.walkSpeedScaled;
        this.cameraRig.position.addScaledVector(this._forward, speed * dt);
        this.currentWalkSpeed = speed;
      }
    } else if (gesture === GESTURE.TURN_RIGHT) {
      const angularVelocity = -this.turnSpeedRadPerSec;
      this.cameraRig.rotateOnWorldAxis(this._worldUp, angularVelocity * dt);
      this.currentTurnSpeed = angularVelocity;
    } else if (gesture === GESTURE.TURN_LEFT) {
      const angularVelocity = this.turnSpeedRadPerSec;
      this.cameraRig.rotateOnWorldAxis(this._worldUp, angularVelocity * dt);
      this.currentTurnSpeed = angularVelocity;
    }
  }
}
