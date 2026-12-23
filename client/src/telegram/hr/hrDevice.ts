/**
 * Davomat uchun qurilma imkoniyatlari: joylashuv va kamerani ilova ochilishida oldindan tayyorlaydi.
 * Ruxsat bir marta, ilova ochilganda so'raladi; «Kiriş» bosilganda esa joylashuv va kamera tayyor turadi.
 */
export type Coords = { lat: number; lng: number; accuracy: number };

type TgLocation = { latitude: number; longitude: number; horizontal_accuracy?: number | null };
type TgLocationManager = {
  isInited: boolean; isLocationAvailable: boolean; isAccessRequested: boolean; isAccessGranted: boolean;
  init: (cb?: () => void) => void; getLocation: (cb: (data: TgLocation | null) => void) => void; openSettings: () => void;
};
const tgLocation = (): TgLocationManager | undefined =>
  (window as unknown as { Telegram?: { WebApp?: { LocationManager?: TgLocationManager } } }).Telegram?.WebApp?.LocationManager;

const FRESH_MS = 120_000;
let cached: { coords: Coords; at: number } | null = null;
let watchId: number | null = null;
let started = false;
const listeners = new Set<(coords: Coords) => void>();

const KEEP_BEST_MS = 20_000;

/** Yangi o'lchov avvalgisidan ancha yomon bo'lsa (masalan, GPS dan keyin tarmoq), yaqinda olingan aniqrog'i saqlanadi. */
function remember(coords: Coords) {
  if (cached && Date.now() - cached.at < KEEP_BEST_MS && coords.accuracy > cached.coords.accuracy * 1.5) return;
  cached = { coords, at: Date.now() };
  listeners.forEach((listener) => listener(coords));
}

export function latestCoords(): Coords | null {
  return cached && Date.now() - cached.at < FRESH_MS ? cached.coords : null;
}

export function onCoords(listener: (coords: Coords) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

let tgTimer: number | null = null;

function startBrowserLocation() {
  if (!navigator.geolocation || watchId !== null) return;
  const ok = (position: GeolocationPosition) => remember({ lat: position.coords.latitude, lng: position.coords.longitude, accuracy: position.coords.accuracy });
  // Tez va taxminiy joylashuv (tarmoq/uyali), so'ng aniq (GPS) kuzatuv.
  navigator.geolocation.getCurrentPosition(ok, () => undefined, { enableHighAccuracy: false, timeout: 5000, maximumAge: 300_000 });
  watchId = navigator.geolocation.watchPosition(ok, () => undefined, { enableHighAccuracy: true, timeout: 20_000, maximumAge: 30_000 });
}

/**
 * Telegram'ning o'z joylashuv xizmati: ruxsat bot uchun bir marta so'raladi va eslab qolinadi.
 * Brauzer joylashuvi (har ochilganda qayta so'raydi) faqat Telegram xizmati bo'lmaganda ishlatiladi.
 */
function startTelegramLocation(): boolean {
  const manager = tgLocation();
  if (!manager) return false;
  const poll = () => manager.getLocation((data) => { if (data) remember({ lat: data.latitude, lng: data.longitude, accuracy: data.horizontal_accuracy ?? 100 }); });
  manager.init(() => {
    if (!manager.isLocationAvailable) { startBrowserLocation(); return; }
    poll();
    tgTimer = window.setInterval(poll, 6000);
  });
  return true;
}

/** Ilova ochilganda bir marta chaqiriladi: joylashuvni kuzatishni boshlaydi. */
export function startLocation() {
  if (started) return;
  started = true;
  if (!startTelegramLocation()) startBrowserLocation();
}

export function stopLocation() {
  if (tgTimer !== null) window.clearInterval(tgTimer);
  tgTimer = null;
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  started = false;
}

/** Joylashuvni kutadi: yetarlicha aniq (`goodM` metr) bo'lsa darhol, bo'lmasa `timeoutMs` gacha eng yaxshisini. */
export function waitCoords(timeoutMs = 8000, goodM = 100): Promise<Coords | null> {
  const ready = latestCoords();
  if (ready && ready.accuracy <= goodM) return Promise.resolve(ready);
  return new Promise((resolve) => {
    const done = () => { window.clearTimeout(timer); off(); resolve(latestCoords()); };
    const timer = window.setTimeout(done, timeoutMs);
    const off = onCoords((coords) => { if (coords.accuracy <= goodM) done(); });
  });
}

// ---- Kamera ----

const CAMERA = { video: { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { ideal: 24 } }, audio: false } as const;
const WARM_MS = 90_000;
let warm: MediaStream | null = null;
let warmTimer: number | null = null;

function release() {
  if (warmTimer !== null) window.clearTimeout(warmTimer);
  warmTimer = null;
  warm?.getTracks().forEach((track) => track.stop());
  warm = null;
}

function alive(stream: MediaStream | null): stream is MediaStream {
  return !!stream && stream.getVideoTracks().some((track) => track.readyState === 'live');
}

/** Kamerani oldindan ochadi (ruxsat shu paytda so'raladi) va 90 soniya ushlab turadi; ishlatilmasa o'zi o'chadi. */
export async function warmCamera(): Promise<void> {
  if (alive(warm) || !navigator.mediaDevices?.getUserMedia) return;
  try {
    // Ruxsat avval berilgan bo'lsagina oldindan ochamiz: aks holda ilova har ochilganda ruxsat so'rab turadi.
    const state = await navigator.permissions?.query({ name: 'camera' as PermissionName });
    if (state?.state !== 'granted') return;
    warm = await navigator.mediaDevices.getUserMedia(CAMERA);
    warmTimer = window.setTimeout(release, WARM_MS);
  } catch {
    warm = null;
  }
}

/** Tayyor kamera oqimini oladi (bo'lmasa yangisini ochadi). Oqim chaqiruvchiga o'tadi. */
export async function takeCamera(): Promise<MediaStream> {
  if (alive(warm)) {
    const stream = warm;
    warm = null;
    if (warmTimer !== null) window.clearTimeout(warmTimer);
    warmTimer = null;
    return stream;
  }
  return navigator.mediaDevices.getUserMedia(CAMERA);
}

export function releaseCamera() { release(); }
