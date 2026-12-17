/**
 * WebXR immersive-vr Oturum Yöneticisi (Meta Quest 3 uyumlu)
 */
export class XRManager {
  constructor(renderer, { onSessionStart, onSessionEnd, onError } = {}) {
    this.renderer = renderer;
    this.onSessionStart = onSessionStart || (() => {});
    this.onSessionEnd = onSessionEnd || (() => {});
    this.onError = onError || (() => {});

    this.session = null;
    this.referenceSpace = null;
    this.isSupported = false;
    this.handTrackingSupported = false;
  }

  async checkSupport() {
    if (!navigator.xr) {
      this.isSupported = false;
      return false;
    }
    try {
      this.isSupported = await navigator.xr.isSessionSupported('immersive-vr');
    } catch {
      this.isSupported = false;
    }
    return this.isSupported;
  }

  async enterVR() {
    if (this.session) return true;

    if (!navigator.xr) {
      this.onError('Bu tarayıcı WebXR API desteklemiyor. Meta Quest 3 Browser kullanın.');
      return false;
    }

    const supported = await this.checkSupport();
    if (!supported) {
      this.onError('immersive-vr bu cihazda/tarayıcıda desteklenmiyor.');
      return false;
    }

    try {
      const sessionInit = {
        optionalFeatures: ['hand-tracking', 'local-floor', 'bounded-floor'],
      };

      const session = await navigator.xr.requestSession('immersive-vr', sessionInit);
      this.session = session;

      // Referans alanı fallback: local-floor -> local
      try {
        this.referenceSpace = await session.requestReferenceSpace('local-floor');
      } catch {
        this.referenceSpace = await session.requestReferenceSpace('local');
        this.onError('local-floor kullanılamadı, local referans alanına geçildi.');
      }

      this.handTrackingSupported = Boolean(
        session.enabledFeatures && session.enabledFeatures.includes('hand-tracking')
      );

      session.addEventListener('end', this._handleSessionEnd);
      await this.renderer.xr.setSession(session);

      if (!this.handTrackingSupported) {
        this.onError("Hand tracking özelliği aktif değil. Quest ayarlarından Hand Tracking'i açın.");
      }

      this.onSessionStart(session, this.referenceSpace);
      return true;
    } catch (err) {
      this.onError(`VR oturumu başlatılamadı: ${err.message || err}`);
      return false;
    }
  }

  async exitVR() {
    if (this.session) {
      await this.session.end();
    }
  }

  _handleSessionEnd = () => {
    if (this.session) {
      this.session.removeEventListener('end', this._handleSessionEnd);
    }
    this.session = null;
    this.referenceSpace = null;
    this.handTrackingSupported = false;
    this.onSessionEnd();
  };
}
