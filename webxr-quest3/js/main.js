import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GestureDetector, GESTURE } from './gestures.js';
import { LocomotionController, SCALE_CONFIG } from './locomotion.js';
import { WebXRHandTracker } from './hand-tracking.js';
import { DesktopHandTracker } from './desktop-hands.js';
import { XRManager } from './xr-manager.js';

// --- DOM Referansları ---
const canvas = document.getElementById('xr-canvas');
const btnEnterVR = document.getElementById('btn-enter-vr');
const btnStartCam = document.getElementById('btn-start-cam');
const btnStopCam = document.getElementById('btn-stop-cam');
const btnResetPos = document.getElementById('btn-reset-pos');
const bannerEl = document.getElementById('status-banner');
const webcamContainer = document.getElementById('webcam-container');
const webcamVideo = document.getElementById('webcam-video');
const webcamOverlay = document.getElementById('webcam-overlay');

const dbgXR = document.getElementById('dbg-xr');
const dbgHandStatus = document.getElementById('dbg-hand-status');
const dbgActiveHand = document.getElementById('dbg-active-hand');
const dbgGesture = document.getElementById('dbg-gesture');
const dbgWalkSpeed = document.getElementById('dbg-walk-speed');
const dbgTurnSpeed = document.getElementById('dbg-turn-speed');
const dbgScale = document.getElementById('dbg-scale');
const dbgFPS = document.getElementById('dbg-fps');

function showBanner(message, isInfo = false) {
  bannerEl.textContent = message;
  bannerEl.classList.toggle('info', isInfo);
  bannerEl.classList.remove('hidden');
  clearTimeout(showBanner._timer);
  showBanner._timer = setTimeout(() => bannerEl.classList.add('hidden'), 6000);
}

// --- Three.js Renderer, Scene, Camera Rig ---
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.xr.enabled = true;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x161b22);
scene.fog = new THREE.Fog(0x161b22, 1.0, 6.0);

const cameraRig = new THREE.Group();
scene.add(cameraRig);

const camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.005, 50);
// Masaüstünde 1:70 ölçekte göz yüksekliği (~0.02286 m)
camera.position.set(0, SCALE_CONFIG.scaledEyeHeightM, 0);
cameraRig.add(camera);

// Işıklar
const hemiLight = new THREE.HemisphereLight(0xffffff, 0x334155, 0.9);
scene.add(hemiLight);

const dirLight = new THREE.DirectionalLight(0xffffff, 0.9);
dirLight.position.set(2, 4, 2);
scene.add(dirLight);

// --- 1:70 Ölçekli Örnek Mimari Sahne ---
// Gerçek boyutları 1:70 ile çarparak sahne birimine (metre) dönüştürür.
const modelGroup = new THREE.Group();
modelGroup.name = 'architectural-model-1-70';
scene.add(modelGroup);

function buildSampleScene() {
  const s = SCALE_CONFIG.modelScale;

  // Zemin (gerçek 40m x 40m)
  const floorGeo = new THREE.PlaneGeometry(40 * s, 40 * s);
  const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a313c, roughness: 0.9 });
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.rotation.x = -Math.PI / 2;
  modelGroup.add(floor);

  // Grid (1:70 ölçekte her kare = gerçek 1 metre)
  const grid = new THREE.GridHelper(40 * s, 40, 0x38bdf8, 0x3f4754);
  grid.position.y = 0.0005;
  modelGroup.add(grid);

  const wallMat = new THREE.MeshStandardMaterial({ color: 0xd0d7de, roughness: 0.7 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0x2f81f7, roughness: 0.5 });

  // Kapı açıklıklı duvar (gerçek 6m genişlik, 3m yükseklik, ortada 1.2m kapı)
  const wallZ = -4 * s;
  const sideWallGeo = new THREE.BoxGeometry(2.4 * s, 3 * s, 0.2 * s);
  const leftWall = new THREE.Mesh(sideWallGeo, wallMat);
  leftWall.position.set(-1.8 * s, 1.5 * s, wallZ);
  modelGroup.add(leftWall);

  const rightWall = new THREE.Mesh(sideWallGeo, wallMat);
  rightWall.position.set(1.8 * s, 1.5 * s, wallZ);
  modelGroup.add(rightWall);

  // Kapı üstü lento
  const lintelGeo = new THREE.BoxGeometry(1.2 * s, 0.8 * s, 0.2 * s);
  const lintel = new THREE.Mesh(lintelGeo, accentMat);
  lintel.position.set(0, 2.6 * s, wallZ);
  modelGroup.add(lintel);

  // Farklı yüksekliklerde test kutuları
  const boxHeightsReal = [0.5, 1.0, 1.7, 2.5];
  boxHeightsReal.forEach((h, i) => {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.8 * s, h * s, 0.8 * s),
      new THREE.MeshStandardMaterial({ color: i === 2 ? 0x3fb950 : 0x6e7681 })
    );
    box.position.set((-3.5 + i * 2.3) * s, (h / 2) * s, -8 * s);
    modelGroup.add(box);
  });

  // 1.70 m insan boyu referans sütunu
  const humanRef = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * s, 0.18 * s, SCALE_CONFIG.referenceHumanHeightM * s, 12),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b })
  );
  humanRef.position.set(1.5 * s, (SCALE_CONFIG.referenceHumanHeightM / 2) * s, -2 * s);
  modelGroup.add(humanRef);

  // Yön oku (Z ekseninde ileri işaret)
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.25 * s, 0.6 * s, 4),
    accentMat
  );
  arrow.rotation.x = -Math.PI / 2;
  arrow.position.set(0, 0.1 * s, -1.5 * s);
  modelGroup.add(arrow);
}

buildSampleScene();

/**
 * İleride .glb/.gltf mimari modelleri yüklemek için modüler yardımcı fonksiyon.
 * Örn: loadArchitecturalModel('./assets/models/building.glb');
 */
export async function loadArchitecturalModel(url, scale = SCALE_CONFIG.modelScale) {
  const loader = new GLTFLoader();
  const gltf = await loader.loadAsync(url);
  gltf.scene.scale.setScalar(scale);
  modelGroup.add(gltf.scene);
  return gltf.scene;
}

// --- VR İçi Görüşü Kapatmayan Küçük Durum Göstergesi (HUD Dot) ---
const vrHudDot = new THREE.Mesh(
  new THREE.SphereGeometry(0.008, 12, 12),
  new THREE.MeshBasicMaterial({ color: 0x6e7681, transparent: true, opacity: 0.75 })
);
vrHudDot.position.set(0, -0.09, -0.35);
vrHudDot.visible = false;
camera.add(vrHudDot);

function updateVrHudColor(gesture) {
  if (gesture === GESTURE.WALK_FORWARD) vrHudDot.material.color.setHex(0x3fb950);
  else if (gesture === GESTURE.TURN_RIGHT) vrHudDot.material.color.setHex(0x2f81f7);
  else if (gesture === GESTURE.TURN_LEFT) vrHudDot.material.color.setHex(0xf59e0b);
  else vrHudDot.material.color.setHex(0x6e7681);
}

// --- Modüller ---
const gestureDetector = new GestureDetector();
const locomotion = new LocomotionController(cameraRig, camera);
const xrHandTracker = new WebXRHandTracker();
const desktopHandTracker = new DesktopHandTracker(webcamVideo, webcamOverlay, (msg) => showBanner(msg));

const xrManager = new XRManager(renderer, {
  onSessionStart: () => {
    // VR başladığında masaüstü kamerasını durdurarak çakışmayı önle
    desktopHandTracker.stop();
    webcamContainer.classList.add('hidden');
    btnStartCam.disabled = true;
    btnStopCam.disabled = true;
    btnEnterVR.textContent = 'Exit VR';
    dbgXR.textContent = 'VR Aktif (immersive-vr)';
    vrHudDot.visible = true;
    // VR'da head pose yerel yüksekliği Quest 3'ten gelir; kamerayı sıfırla
    camera.position.set(0, 0, 0);
    gestureDetector.reset();
  },
  onSessionEnd: () => {
    btnEnterVR.textContent = 'Enter VR';
    btnStartCam.disabled = false;
    dbgXR.textContent = 'Masaüstü (Aktif Değil)';
    vrHudDot.visible = false;
    // Masaüstü göz yüksekliğini geri yükle
    camera.position.set(0, SCALE_CONFIG.scaledEyeHeightM, 0);
    gestureDetector.reset();
  },
  onError: (msg) => showBanner(msg),
});

// --- İsteğe Bağlı Masaüstü Klavye Kontrolleri ---
const keys = new Set();
window.addEventListener('keydown', (e) => keys.add(e.code));
window.addEventListener('keyup', (e) => keys.delete(e.code));

function getKeyboardGesture() {
  if (keys.has('KeyW') || keys.has('ArrowUp')) return GESTURE.WALK_FORWARD;
  if (keys.has('KeyD') || keys.has('ArrowRight')) return GESTURE.TURN_RIGHT;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) return GESTURE.TURN_LEFT;
  return GESTURE.STOP;
}

// --- Buton Olayları ---
btnEnterVR.addEventListener('click', async () => {
  if (xrManager.session) {
    await xrManager.exitVR();
  } else {
    await xrManager.enterVR();
  }
});

btnStartCam.addEventListener('click', async () => {
  if (xrManager.session) return;
  const ok = await desktopHandTracker.start();
  if (ok) {
    webcamContainer.classList.remove('hidden');
    btnStartCam.disabled = true;
    btnStopCam.disabled = false;
    showBanner('Webcam el takibi aktif.', true);
  }
});

btnStopCam.addEventListener('click', () => {
  desktopHandTracker.stop();
  webcamContainer.classList.add('hidden');
  btnStartCam.disabled = false;
  btnStopCam.disabled = true;
  gestureDetector.reset();
});

btnResetPos.addEventListener('click', () => {
  locomotion.reset();
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

dbgScale.textContent = `1:${SCALE_CONFIG.modelScaleDenominator} (Göz: ${SCALE_CONFIG.scaledEyeHeightM.toFixed(4)} m)`;

// --- Ana Render Döngüsü (Desktop + WebXR) ---
let prevTime = performance.now();
let fpsFrames = 0;
let fpsLastTime = performance.now();

renderer.setAnimationLoop((timestamp, xrFrame) => {
  const dt = (timestamp - prevTime) / 1000;
  prevTime = timestamp;

  let handsData = { left: null, right: null, trackedCount: 0 };

  if (xrManager.session && xrFrame && xrManager.referenceSpace) {
    handsData = xrHandTracker.sampleHands(xrFrame, xrManager.session, xrManager.referenceSpace);
    dbgHandStatus.textContent = handsData.trackedCount > 0
      ? `VR Takip (${handsData.trackedCount} el)`
      : 'VR El Bekleniyor';
  } else if (desktopHandTracker.isRunning) {
    handsData = desktopHandTracker.detect(timestamp);
    dbgHandStatus.textContent = handsData.trackedCount > 0
      ? `Webcam Takip (${handsData.trackedCount} el)`
      : 'Webcam El Bekleniyor';
  } else {
    dbgHandStatus.textContent = 'Beklemede';
  }

  const gestureResult = gestureDetector.update(handsData);
  let activeGesture = gestureResult.gesture;

  // Masaüstünde el jesti yoksa klavye fallback'i kullan
  if (!xrManager.session && activeGesture === GESTURE.STOP) {
    activeGesture = getKeyboardGesture();
  }

  locomotion.update(activeGesture, dt);
  updateVrHudColor(activeGesture);

  // Debug panel güncellemesi
  dbgActiveHand.textContent = gestureResult.activeHand || (activeGesture !== GESTURE.STOP ? 'keyboard' : '-');
  dbgGesture.textContent = activeGesture;
  dbgWalkSpeed.textContent = `${locomotion.currentWalkSpeed.toFixed(4)} m/s`;
  dbgTurnSpeed.textContent = `${locomotion.currentTurnSpeed.toFixed(2)} rad/s`;

  fpsFrames += 1;
  if (timestamp - fpsLastTime >= 500) {
    const fps = Math.round((fpsFrames * 1000) / (timestamp - fpsLastTime));
    dbgFPS.textContent = String(fps);
    fpsFrames = 0;
    fpsLastTime = timestamp;
  }

  renderer.render(scene, camera);
});
