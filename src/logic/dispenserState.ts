export type SprayInterval = '10' | '20' | '40' | 'boost';
export type SensorMode = '24h' | 'daylight' | 'motion' | 'sleep';
export type CameraPreset =
  | 'hero'
  | 'front'
  | 'top'
  | 'left'
  | 'right'
  | 'back'
  | 'bottom'
  | 'interior';

export interface ScentProfile {
  id: string;
  name: string;
  notes: string;
  canisterAccent: string;
  mistTint: string;
  labelSubtitle: string;
}

export interface SmartSchedule {
  id: string;
  label: string;
  time: string; // HH:MM
  mode: SprayInterval;
  days: string[];
  enabled: boolean;
}

export interface SprayLogEntry {
  id: string;
  timestamp: string;
  source: 'manual' | 'boost' | 'auto' | 'mobile' | 'device';
  scentName: string;
  bursts: number;
}

export interface DispenserState {
  poweredOn: boolean;
  connected: boolean;
  roomName: string;
  interval: SprayInterval;
  sensorMode: SensorMode;
  intensity: number; // 1 to 3
  remainingSprays: number;
  maxSprays: number;
  batteryPercent: number;
  scentId: string;
  doorOpen: boolean;
  explodedAmount: number; // 0 to 1
  audioEnabled: boolean;
  audioVolume: number; // 0 to 1
  countdownSec: number;
  autoDemoCycle: boolean;
  schedules: SmartSchedule[];
  history: SprayLogEntry[];
}

export const MAX_REFILL_SPRAYS = 2400;
export const LOW_REFILL_THRESHOLD_PERCENT = 15;

export const SCENT_CATALOG: ScentProfile[] = [
  {
    id: 'white-tea',
    name: 'White Tea & Bergamot',
    notes: 'Teh putih segar, bergamot Italia, cedar lembut',
    canisterAccent: '#DDE6E2',
    mistTint: '#F2FAF7',
    labelSubtitle: 'WHITE TEA',
  },
  {
    id: 'nordic-pine',
    name: 'Nordic Pine & Eucalyptus',
    notes: 'Daun pinus dingin, eucalyptus organik, lumut hijau',
    canisterAccent: '#D5E4DC',
    mistTint: '#ECF9F2',
    labelSubtitle: 'NORDIC PINE',
  },
  {
    id: 'ocean-linen',
    name: 'Ocean Linen & Cotton',
    notes: 'Angin laut bersih, kapas hangat, bunga melati',
    canisterAccent: '#DAE5F0',
    mistTint: '#F0F7FF',
    labelSubtitle: 'OCEAN LINEN',
  },
  {
    id: 'kyoto-citrus',
    name: 'Kyoto Yuzu & Verbena',
    notes: 'Yuzu Jepang, verbena lemon, jahe putih',
    canisterAccent: '#F0EAD6',
    mistTint: '#FFFBF0',
    labelSubtitle: 'KYOTO YUZU',
  },
  {
    id: 'warm-oud',
    name: 'Warm Vanilla & Sandalwood',
    notes: 'Kayu cendana, vanila Madagaskar, amber halus',
    canisterAccent: '#EAE0D5',
    mistTint: '#FCF7F0',
    labelSubtitle: 'SANDALWOOD',
  },
];

export const ROOM_PRESETS = [
  'Ruang Tamu',
  'Kamar Utama',
  'Ruang Kerja',
  'Kamar Mandi',
  'Lobby Studio',
];

export function intervalToSeconds(interval: SprayInterval): number {
  switch (interval) {
    case '10':
      return 10 * 60;
    case '20':
      return 20 * 60;
    case '40':
      return 40 * 60;
    case 'boost':
      return 5 * 60;
  }
}

export function getRefillPercent(remaining: number, max: number = MAX_REFILL_SPRAYS): number {
  if (max <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round((remaining / max) * 100)));
}

export function isLowRefill(remaining: number, max: number = MAX_REFILL_SPRAYS): boolean {
  if (max <= 0) return true;
  return (remaining / max) * 100 <= LOW_REFILL_THRESHOLD_PERCENT;
}

export function getBatteryVoltage(batteryPercent: number): number {
  const clamped = Math.max(0, Math.min(100, batteryPercent));
  // 2x AA alkaline: 3.12V fresh down to 2.20V depleted
  return Number((2.2 + (clamped / 100) * 0.92).toFixed(2));
}

export function getScentById(scentId: string): ScentProfile {
  return SCENT_CATALOG.find((s) => s.id === scentId) ?? SCENT_CATALOG[0];
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function createInitialDispenserState(): DispenserState {
  return {
    poweredOn: true,
    connected: true,
    roomName: 'Ruang Tamu',
    interval: '20',
    sensorMode: '24h',
    intensity: 2,
    remainingSprays: 2140,
    maxSprays: MAX_REFILL_SPRAYS,
    batteryPercent: 94,
    scentId: 'white-tea',
    doorOpen: false,
    explodedAmount: 0,
    audioEnabled: true,
    audioVolume: 0.75,
    countdownSec: intervalToSeconds('20'),
    autoDemoCycle: false,
    schedules: [
      {
        id: 'sch-morning',
        label: 'Segar Pagi Hari',
        time: '07:00',
        mode: '10',
        days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum'],
        enabled: true,
      },
      {
        id: 'sch-evening',
        label: 'Relaksasi Sore',
        time: '18:30',
        mode: '20',
        days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
        enabled: true,
      },
      {
        id: 'sch-night',
        label: 'Mode Hemat Malam',
        time: '22:30',
        mode: '40',
        days: ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'],
        enabled: false,
      },
    ],
    history: [
      {
        id: 'log-1',
        timestamp: '08:20',
        source: 'auto',
        scentName: 'White Tea & Bergamot',
        bursts: 1,
      },
      {
        id: 'log-2',
        timestamp: '08:00',
        source: 'mobile',
        scentName: 'White Tea & Bergamot',
        bursts: 1,
      },
    ],
  };
}

export function applySprayEvent(
  state: DispenserState,
  source: SprayLogEntry['source'],
  bursts: number = 1,
  timeLabel?: string,
): { nextState: DispenserState; didSpray: boolean; reason?: string } {
  if (!state.poweredOn) {
    return { nextState: state, didSpray: false, reason: 'Perangkat dalam keadaan mati' };
  }
  if (state.remainingSprays <= 0) {
    return { nextState: state, didSpray: false, reason: 'Tabung isi ulang habis' };
  }
  if (state.batteryPercent <= 0) {
    return { nextState: state, didSpray: false, reason: 'Baterai AA habis' };
  }

  const safeBursts = Math.max(1, Math.min(3, Math.floor(bursts)));
  const actualConsumed = Math.min(state.remainingSprays, safeBursts);
  const nextRemaining = Math.max(0, state.remainingSprays - actualConsumed);
  // Subtle battery usage every few sprays (fractional rounded cleanly)
  const nextBattery = Math.max(0, Number((state.batteryPercent - 0.04 * actualConsumed).toFixed(2)));
  const scent = getScentById(state.scentId);
  const now = new Date();
  const formattedTime =
    timeLabel ??
    `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(
      now.getSeconds(),
    ).padStart(2, '0')}`;

  const entry: SprayLogEntry = {
    id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: formattedTime,
    source,
    scentName: scent.name,
    bursts: actualConsumed,
  };

  return {
    didSpray: true,
    nextState: {
      ...state,
      remainingSprays: nextRemaining,
      batteryPercent: nextBattery,
      countdownSec: intervalToSeconds(state.interval),
      history: [entry, ...state.history].slice(0, 18),
    },
  };
}

export function setDispenserInterval(state: DispenserState, interval: SprayInterval): DispenserState {
  return {
    ...state,
    interval,
    countdownSec: intervalToSeconds(interval),
  };
}

export function cycleDeviceMode(state: DispenserState): DispenserState {
  if (!state.poweredOn) {
    return {
      ...state,
      poweredOn: true,
      interval: '10',
      countdownSec: intervalToSeconds('10'),
    };
  }
  const order: SprayInterval[] = ['10', '20', '40', 'boost'];
  const idx = order.indexOf(state.interval);
  const nextInterval = order[(idx + 1) % order.length];
  return setDispenserInterval(state, nextInterval);
}

export function replaceRefillCanister(state: DispenserState, scentId: string): DispenserState {
  const scent = getScentById(scentId);
  return {
    ...state,
    scentId: scent.id,
    remainingSprays: state.maxSprays,
  };
}

export function replaceBatteries(state: DispenserState): DispenserState {
  return {
    ...state,
    batteryPercent: 100,
  };
}

export function validateScheduleInput(label: string, time: string, days: string[]): string | null {
  if (!label.trim()) return 'Nama jadwal wajib diisi.';
  if (label.trim().length > 36) return 'Nama jadwal maksimal 36 karakter.';
  if (!/^\d{2}:\d{2}$/.test(time)) return 'Format waktu harus JJ:MM.';
  if (days.length === 0) return 'Pilih minimal satu hari aktif.';
  return null;
}

export function addSmartSchedule(
  state: DispenserState,
  input: { label: string; time: string; mode: SprayInterval; days: string[] },
): { nextState: DispenserState; error: string | null } {
  const error = validateScheduleInput(input.label, input.time, input.days);
  if (error) {
    return { nextState: state, error };
  }
  const newSchedule: SmartSchedule = {
    id: `sch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label: input.label.trim(),
    time: input.time,
    mode: input.mode,
    days: [...input.days],
    enabled: true,
  };
  return {
    error: null,
    nextState: {
      ...state,
      schedules: [newSchedule, ...state.schedules],
    },
  };
}

export function toggleSmartSchedule(state: DispenserState, id: string): DispenserState {
  return {
    ...state,
    schedules: state.schedules.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s)),
  };
}

export function deleteSmartSchedule(state: DispenserState, id: string): DispenserState {
  return {
    ...state,
    schedules: state.schedules.filter((s) => s.id !== id),
  };
}

export function tickDispenserCountdown(
  state: DispenserState,
  deltaSeconds: number = 1,
): { nextState: DispenserState; shouldAutoSpray: boolean } {
  if (!state.poweredOn || state.remainingSprays <= 0 || state.batteryPercent <= 0) {
    return { nextState: state, shouldAutoSpray: false };
  }
  const speedMultiplier = state.autoDemoCycle ? 60 : 1;
  const nextCountdown = state.countdownSec - deltaSeconds * speedMultiplier;
  if (nextCountdown <= 0) {
    return {
      nextState: {
        ...state,
        countdownSec: intervalToSeconds(state.interval),
      },
      shouldAutoSpray: true,
    };
  }
  return {
    nextState: {
      ...state,
      countdownSec: nextCountdown,
    },
    shouldAutoSpray: false,
  };
}

const STORAGE_KEY = 'aerofresh_smart_dispenser_v1';

export function serializeDispenserState(state: DispenserState): string {
  return JSON.stringify(state);
}

export function deserializeDispenserState(raw: string | null): DispenserState {
  const fallback = createInitialDispenserState();
  if (!raw) return fallback;
  try {
    const parsed = JSON.parse(raw) as Partial<DispenserState>;
    return {
      ...fallback,
      ...parsed,
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : fallback.schedules,
      history: Array.isArray(parsed.history) ? parsed.history : fallback.history,
    };
  } catch {
    return fallback;
  }
}

export function loadSavedDispenserState(): DispenserState {
  if (typeof window === 'undefined') return createInitialDispenserState();
  try {
    return deserializeDispenserState(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return createInitialDispenserState();
  }
}

export function saveDispenserState(state: DispenserState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, serializeDispenserState(state));
  } catch {
    // Ignore storage quota errors
  }
}
