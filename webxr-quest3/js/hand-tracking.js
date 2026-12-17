/**
 * Meta Quest 3 / WebXR Native Hand Tracking Adaptörü
 * XRHand joint pose verilerini ortak GestureDetector formatına dönüştürür.
 */

const JOINT_MAP = {
  wrist: 'wrist',
  middleMcp: 'middle-finger-metacarpal',
  thumbTip: 'thumb-tip',
  indexTip: 'index-finger-tip',
  ringTip: 'ring-finger-tip',
  pinkyTip: 'pinky-finger-tip',
};

export class WebXRHandTracker {
  constructor() {
    this._posePos = {};
  }

  /**
   * @param {XRFrame} xrFrame
   * @param {XRSession} session
   * @param {XRReferenceSpace} referenceSpace
   * @returns {{ left: object|null, right: object|null, trackedCount: number }}
   */
  sampleHands(xrFrame, session, referenceSpace) {
    const result = { left: null, right: null, trackedCount: 0 };
    if (!xrFrame || !session || !referenceSpace) return result;

    for (const inputSource of session.inputSources) {
      if (!inputSource.hand) continue;
      const handedness = inputSource.handedness;
      if (handedness !== 'left' && handedness !== 'right') continue;

      const landmarks = {};
      let allValid = true;

      for (const [key, jointName] of Object.entries(JOINT_MAP)) {
        const jointSpace = inputSource.hand.get(jointName);
        if (!jointSpace) {
          allValid = false;
          break;
        }
        const jointPose = xrFrame.getJointPose(jointSpace, referenceSpace);
        if (!jointPose) {
          allValid = false;
          break;
        }
        const p = jointPose.transform.position;
        landmarks[key] = { x: p.x, y: p.y, z: p.z };
      }

      if (allValid) {
        result[handedness] = landmarks;
        result.trackedCount += 1;
      }
    }

    return result;
  }
}
