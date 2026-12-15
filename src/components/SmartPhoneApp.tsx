import { useState } from 'react';
import {
  BatteryCharging,
  Bluetooth,
  CalendarClock,
  Check,
  Copy,
  Download,
  Droplets,
  Plus,
  Power,
  RefreshCw,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Trash2,
  Volume2,
  Wind,
  Zap,
} from 'lucide-react';
import {
  CameraPreset,
  DispenserState,
  formatCountdown,
  getBatteryVoltage,
  getRefillPercent,
  getScentById,
  isLowRefill,
  ROOM_PRESETS,
  SCENT_CATALOG,
  SensorMode,
  SprayInterval,
} from '../logic/dispenserState';
import { GlbExportResult, ModelStats } from '../three/glbExporter';

export type MobileTab = 'control' | 'schedule' | 'refill' | 'export';

interface SmartPhoneAppProps {
  variant: 'phone-frame' | 'native-mobile';
  state: DispenserState;
  isSpraying: boolean;
  cameraPreset: CameraPreset;
  modelStats: ModelStats;
  lastExport: GlbExportResult | null;
  exportingGlb: boolean;
  exportError: string | null;
  onTogglePower: () => void;
  onToggleConnect: () => void;
  onChangeRoom: (room: string) => void;
  onSpraySingle: () => void;
  onSprayBoost: () => void;
  onSelectInterval: (interval: SprayInterval) => void;
  onSelectSensorMode: (mode: SensorMode) => void;
  onChangeIntensity: (val: number) => void;
  onToggleDemoCycle: () => void;
  onChangeVolume: (vol: number) => void;
  onToggleAudio: () => void;
  onAddSchedule: (input: {
    label: string;
    time: string;
    mode: SprayInterval;
    days: string[];
  }) => string | null;
  onToggleSchedule: (id: string) => void;
  onDeleteSchedule: (id: string) => void;
  onReplaceCanister: (scentId: string) => void;
  onReplaceBatteries: () => void;
  onSelectCamera: (preset: CameraPreset) => void;
  onToggleDoor: () => void;
  onChangeExploded: (val: number) => void;
  onExportGlb: (pose: 'closed' | 'open' | 'exploded') => void;
}

const WEEKDAYS = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

const SENSOR_LABELS: Record<SensorMode, { title: string; desc: string }> = {
  '24h': { title: '24 Jam Aktif', desc: 'Semprot rutin sesuai timer' },
  daylight: { title: 'Sensor Cahaya', desc: 'Hanya aktif saat ruangan terang' },
  motion: { title: 'Sensor Gerak', desc: 'Otomatis saat ada penghuni' },
  sleep: { title: 'Mode Tidur', desc: 'Hening & interval hemat malam' },
};

/**
 * Deterministic crisp SVG QR matrix representing the mobile companion URL.
 */
function MobileAccessQr({ value }: { value: string }) {
  const size = 21;
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  const cells: Array<{ x: number; y: number }> = [];
  const isFinder = (r: number, c: number) =>
    (r < 7 && c < 7) || (r < 7 && c >= size - 7) || (r >= size - 7 && c < 7);

  const finderFilled = (r: number, c: number) => {
    const lr = r >= size - 7 ? r - (size - 7) : r;
    const lc = c >= size - 7 ? c - (size - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      let on = false;
      if (isFinder(r, c)) {
        on = finderFilled(r, c);
      } else {
        const bitSeed = Math.imul(hash ^ (r * 37 + c * 17), 2654435761) >>> 0;
        on = (bitSeed & 3) !== 0 && (bitSeed & 1) === 1;
      }
      if (on) cells.push({ x: c, y: r });
    }
  }

  return (
    <svg
      viewBox={`0 0 ${size + 2} ${size + 2}`}
      className="h-24 w-24 shrink-0 rounded-lg border border-[#E2DFD7] bg-white p-1"
      role="img"
      aria-label="Kode QR akses aplikasi mobile AeroFresh"
    >
      {cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + 1}
          y={cell.y + 1}
          width={0.92}
          height={0.92}
          rx={0.14}
          fill="#181A1F"
        />
      ))}
    </svg>
  );
}

export function SmartPhoneApp({
  variant,
  state,
  isSpraying,
  cameraPreset,
  modelStats,
  lastExport,
  exportingGlb,
  exportError,
  onTogglePower,
  onToggleConnect,
  onChangeRoom,
  onSpraySingle,
  onSprayBoost,
  onSelectInterval,
  onSelectSensorMode,
  onChangeIntensity,
  onToggleDemoCycle,
  onChangeVolume,
  onToggleAudio,
  onAddSchedule,
  onToggleSchedule,
  onDeleteSchedule,
  onReplaceCanister,
  onReplaceBatteries,
  onSelectCamera,
  onToggleDoor,
  onChangeExploded,
  onExportGlb,
}: SmartPhoneAppProps) {
  const [activeTab, setActiveTab] = useState<MobileTab>('control');
  const [exportPose, setExportPose] = useState<'closed' | 'open' | 'exploded'>('closed');
  const [copiedUrl, setCopiedUrl] = useState(false);

  // Schedule creation form state
  const [showAddSchedule, setShowAddSchedule] = useState(false);
  const [schLabel, setSchLabel] = useState('');
  const [schTime, setSchTime] = useState('09:00');
  const [schMode, setSchMode] = useState<SprayInterval>('20');
  const [schDays, setSchDays] = useState<string[]>(['Sen', 'Sel', 'Rab', 'Kam', 'Jum']);
  const [schError, setSchError] = useState<string | null>(null);

  const refillPct = getRefillPercent(state.remainingSprays, state.maxSprays);
  const lowRefill = isLowRefill(state.remainingSprays, state.maxSprays);
  const currentScent = getScentById(state.scentId);
  const voltage = getBatteryVoltage(state.batteryPercent);

  const mobileUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?view=phone`
      : 'https://aerofresh.app/?view=phone';

  const handleCopyMobileUrl = async () => {
    try {
      await navigator.clipboard.writeText(mobileUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      setCopiedUrl(false);
    }
  };

  const toggleDay = (day: string) => {
    setSchDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day],
    );
  };

  const handleCreateSchedule = (e: React.FormEvent) => {
    e.preventDefault();
    const err = onAddSchedule({
      label: schLabel,
      time: schTime,
      mode: schMode,
      days: schDays,
    });
    if (err) {
      setSchError(err);
      return;
    }
    setSchError(null);
    setSchLabel('');
    setShowAddSchedule(false);
  };

  const innerContent = (
    <div className="flex h-full flex-col bg-[#FAF9F7] text-[#181A1F]">
      {/* App Status & Device Header */}
      <div className="border-b border-[#E6E3DC] bg-white px-4 pt-3.5 pb-3">
        {variant === 'phone-frame' && (
          <div className="mb-2.5 flex items-center justify-between text-[11px] font-medium text-[#6B6E76]">
            <span className="font-mono">09:41</span>
            <div className="h-4 w-20 rounded-full bg-[#181A1F]" aria-hidden="true" />
            <span className="font-mono">5G · 98%</span>
          </div>
        )}

        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="font-display text-sm font-bold tracking-tight text-[#181A1F] truncate">
                AeroFresh Smart
              </span>
              <span className="text-xs text-[#6B6E76]" aria-hidden="true">
                ·
              </span>
              <span className="text-xs font-medium text-[#1F6F5B] whitespace-nowrap">
                {state.connected ? 'BLE Terhubung' : 'Terputus'}
              </span>
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs text-[#5A5D66]">
              <label htmlFor="room-select" className="sr-only">
                Pilih Ruangan
              </label>
              <select
                id="room-select"
                value={state.roomName}
                onChange={(e) => onChangeRoom(e.target.value)}
                className="rounded border border-[#E2DFD7] bg-[#FAF9F7] px-1.5 py-0.5 text-xs font-medium text-[#2A2D34] focus:border-[#1F6F5B] focus:outline-none"
              >
                {ROOM_PRESETS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
              <span aria-hidden="true">·</span>
              <span className="font-mono">Refill {refillPct}%</span>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleConnect}
              aria-label={state.connected ? 'Putuskan Koneksi Bluetooth' : 'Hubungkan Bluetooth'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                state.connected
                  ? 'border-[#1F6F5B]/30 bg-[#1F6F5B]/10 text-[#1F6F5B]'
                  : 'border-[#E2DFD7] bg-[#FAF9F7] text-[#7A7D85]'
              }`}
            >
              <Bluetooth className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={onTogglePower}
              aria-label={state.poweredOn ? 'Matikan Perangkat' : 'Nyalakan Perangkat'}
              className={`flex h-9 w-9 items-center justify-center rounded-lg border transition-colors ${
                state.poweredOn
                  ? 'border-[#1F6F5B] bg-[#1F6F5B] text-white hover:bg-[#175948]'
                  : 'border-[#DBD8D0] bg-white text-[#5A5D66] hover:bg-[#F2F1EE]'
              }`}
            >
              <Power className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Scrollable Tab Body */}
      <div className="phone-scroll flex-1 overflow-y-auto px-4 py-3.5">
        {!state.connected && (
          <div className="mb-3 rounded-lg border border-[#E3C9A2] bg-[#FCF6EC] px-3 py-2 text-xs text-[#7D4E12]">
            Perangkat belum terhubung via Bluetooth. Ketuk ikon Bluetooth di atas untuk menyinkronkan
            kontrol jarak jauh.
          </div>
        )}

        {activeTab === 'control' && (
          <div className="space-y-4">
            {/* Live Status & Next Spray Countdown */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-xs text-[#6B6E76]">Status Dispenser</p>
                  <p className="mt-0.5 font-display text-base font-semibold text-[#181A1F]">
                    {!state.poweredOn
                      ? 'Perangkat Mati'
                      : isSpraying
                        ? 'Menyemprot Uap Aroma'
                        : lowRefill
                          ? 'Refill Hampir Habis'
                          : 'Aktif · Otomatis'}
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A5D66]">{currentScent.name}</p>
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#6B6E76]">Semprot Berikutnya</p>
                  <p className="mt-0.5 font-mono text-xl font-semibold text-[#1F6F5B]">
                    {state.poweredOn ? formatCountdown(state.countdownSec) : '--:--'}
                  </p>
                </div>
              </div>

              {/* Primary Spray & Boost Triggers */}
              <div className="mt-3.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onSpraySingle}
                  disabled={!state.poweredOn || !state.connected || state.remainingSprays <= 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-[#1F6F5B] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#175948] disabled:cursor-not-allowed disabled:bg-[#C6C8CC] whitespace-nowrap"
                >
                  <Wind className="h-4 w-4" />
                  <span>Semprot Sekarang</span>
                </button>
                <button
                  type="button"
                  onClick={onSprayBoost}
                  disabled={!state.poweredOn || !state.connected || state.remainingSprays <= 0}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-[#1F6F5B]/35 bg-[#EFF6F3] px-3 py-2 text-xs font-semibold text-[#175948] transition-colors hover:bg-[#E1F0EA] disabled:cursor-not-allowed disabled:border-[#E2DFD7] disabled:bg-[#F4F3F0] disabled:text-[#989A9F] whitespace-nowrap"
                >
                  <Zap className="h-4 w-4" />
                  <span>Boost 2× Uap</span>
                </button>
              </div>
            </div>

            {/* Interval Selector synced with 3D Top Panel LEDs */}
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-[#2A2D34]">Interval Semprotan</span>
                <button
                  type="button"
                  onClick={onToggleDemoCycle}
                  className={`text-xs font-medium transition-colors ${
                    state.autoDemoCycle ? 'text-[#1F6F5B] underline' : 'text-[#6B6E76] hover:text-[#181A1F]'
                  }`}
                >
                  {state.autoDemoCycle ? 'Simulasi 60× Aktif' : 'Uji Cepat 60×'}
                </button>
              </div>
              <div className="grid grid-cols-4 gap-1.5 rounded-lg bg-[#ECEAE4] p-1">
                {(['10', '20', '40', 'boost'] as SprayInterval[]).map((mode) => {
                  const selected = state.interval === mode;
                  const label = mode === 'boost' ? 'Boost' : `${mode} min`;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={!state.connected}
                      onClick={() => onSelectInterval(mode)}
                      className={`min-h-[38px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        selected
                          ? 'bg-white text-[#181A1F] shadow-xs'
                          : 'text-[#5A5D66] hover:text-[#181A1F]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Smart Sensor Mode */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#2A2D34]">Mode Sensor Pintar</p>
              <div className="grid grid-cols-2 gap-2">
                {(Object.keys(SENSOR_LABELS) as SensorMode[]).map((mode) => {
                  const active = state.sensorMode === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      disabled={!state.connected}
                      onClick={() => onSelectSensorMode(mode)}
                      className={`rounded-lg border px-3 py-2 text-left transition-colors ${
                        active
                          ? 'border-[#1F6F5B] bg-[#EFF6F3]'
                          : 'border-[#E6E3DC] bg-white hover:border-[#CCC8BE]'
                      }`}
                    >
                      <p className="text-xs font-semibold text-[#181A1F]">
                        {SENSOR_LABELS[mode].title}
                      </p>
                      <p className="mt-0.5 text-[11px] leading-snug text-[#5A5D66]">
                        {SENSOR_LABELS[mode].desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Mist Intensity & Audio Controls */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2A2D34]">Intensitas Uap</span>
                <div className="flex items-center gap-1 rounded-lg bg-[#ECEAE4] p-0.5">
                  {[
                    { v: 1, l: 'Ringan' },
                    { v: 2, l: 'Normal' },
                    { v: 3, l: 'Kuat' },
                  ].map((opt) => (
                    <button
                      key={opt.v}
                      type="button"
                      onClick={() => onChangeIntensity(opt.v)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                        state.intensity === opt.v
                          ? 'bg-white text-[#181A1F] shadow-xs'
                          : 'text-[#5A5D66]'
                      }`}
                    >
                      {opt.l}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1 border-t border-[#F0EDE6]">
                <button
                  type="button"
                  onClick={onToggleAudio}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#2A2D34]"
                >
                  <Volume2 className={`h-4 w-4 ${state.audioEnabled ? 'text-[#1F6F5B]' : 'text-[#9A9CA3]'}`} />
                  <span>Audio Semprotan</span>
                </button>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={state.audioEnabled ? Math.round(state.audioVolume * 100) : 0}
                  onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                  aria-label="Volume Audio Semprotan"
                  className="studio-slider w-28"
                />
              </div>
            </div>
          </div>
        )}

        {activeTab === 'schedule' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-display text-sm font-semibold text-[#181A1F]">Jadwal Otomatis</p>
                <p className="text-xs text-[#6B6E76]">Atur waktu semprot harian per ruangan</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowAddSchedule((v) => !v);
                  setSchError(null);
                }}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg bg-[#1F6F5B] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#175948] whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah</span>
              </button>
            </div>

            {showAddSchedule && (
              <form
                onSubmit={handleCreateSchedule}
                className="rounded-xl border border-[#D8D5CC] bg-white p-3.5 space-y-2.5"
              >
                <div>
                  <label htmlFor="sch-label" className="block text-xs font-medium text-[#2A2D34]">
                    Nama Jadwal
                  </label>
                  <input
                    id="sch-label"
                    type="text"
                    value={schLabel}
                    onChange={(e) => setSchLabel(e.target.value)}
                    placeholder="Contoh: Aroma Ruang Kerja"
                    className="mt-1 w-full rounded-lg border border-[#DBD8D0] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#181A1F] focus:border-[#1F6F5B] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="sch-time" className="block text-xs font-medium text-[#2A2D34]">
                      Jam Aktif
                    </label>
                    <input
                      id="sch-time"
                      type="time"
                      value={schTime}
                      onChange={(e) => setSchTime(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-[#DBD8D0] bg-[#FAF9F7] px-2.5 py-1.5 font-mono text-xs text-[#181A1F] focus:border-[#1F6F5B] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="sch-mode" className="block text-xs font-medium text-[#2A2D34]">
                      Interval
                    </label>
                    <select
                      id="sch-mode"
                      value={schMode}
                      onChange={(e) => setSchMode(e.target.value as SprayInterval)}
                      className="mt-1 w-full rounded-lg border border-[#DBD8D0] bg-[#FAF9F7] px-2.5 py-1.5 text-xs text-[#181A1F] focus:border-[#1F6F5B] focus:outline-none"
                    >
                      <option value="10">10 min</option>
                      <option value="20">20 min</option>
                      <option value="40">40 min</option>
                      <option value="boost">Boost</option>
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-medium text-[#2A2D34]">Hari Aktif</span>
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {WEEKDAYS.map((d) => {
                      const active = schDays.includes(d);
                      return (
                        <button
                          key={d}
                          type="button"
                          onClick={() => toggleDay(d)}
                          className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                            active
                              ? 'bg-[#1F6F5B] text-white'
                              : 'bg-[#ECEAE4] text-[#5A5D66] hover:text-[#181A1F]'
                          }`}
                        >
                          {d}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {schError && (
                  <p role="alert" className="text-xs font-medium text-[#B83B28]">
                    {schError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowAddSchedule(false)}
                    className="rounded-lg border border-[#DBD8D0] px-3 py-1.5 text-xs font-medium text-[#4A4D55]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="rounded-lg bg-[#1F6F5B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#175948]"
                  >
                    Simpan Jadwal
                  </button>
                </div>
              </form>
            )}

            {state.schedules.length === 0 ? (
              <div className="rounded-xl border border-[#E6E3DC] bg-white p-5 text-center text-xs text-[#6B6E76]">
                Belum ada jadwal otomatis. Tekan &ldquo;Tambah&rdquo; untuk membuat rutinitas baru.
              </div>
            ) : (
              <div className="space-y-2">
                {state.schedules.map((sch) => (
                  <div
                    key={sch.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E6E3DC] bg-white px-3.5 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-semibold text-[#181A1F]">
                          {sch.time}
                        </span>
                        <span className="text-xs font-medium text-[#2A2D34] truncate">
                          {sch.label}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#6B6E76]">
                        Mode {sch.mode === 'boost' ? 'Boost' : `${sch.mode} min`} ·{' '}
                        {sch.days.join(', ')}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={sch.enabled}
                        aria-label={`Aktifkan jadwal ${sch.label}`}
                        onClick={() => onToggleSchedule(sch.id)}
                        className={`relative h-6 w-10 rounded-full transition-colors ${
                          sch.enabled ? 'bg-[#1F6F5B]' : 'bg-[#D5D2CA]'
                        }`}
                      >
                        <span
                          className={`block h-4.5 w-4.5 rounded-full bg-white shadow-xs transition-transform ${
                            sch.enabled ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSchedule(sch.id)}
                        aria-label={`Hapus jadwal ${sch.label}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-[#7A7D85] hover:bg-[#F3ECEA] hover:text-[#B83B28]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {activeTab === 'refill' && (
          <div className="space-y-3.5">
            {/* Refill Level Card */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-xs text-[#6B6E76]">Sisa Tabung Aerosol</p>
                  <p className="mt-0.5 font-display text-sm font-semibold text-[#181A1F]">
                    {currentScent.name}
                  </p>
                </div>
                <span
                  className={`font-mono text-lg font-semibold ${
                    lowRefill ? 'text-[#C8641E]' : 'text-[#1F6F5B]'
                  }`}
                >
                  {refillPct}%
                </span>
              </div>
              <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECEAE4]">
                <div
                  className={`h-full rounded-full transition-all ${
                    lowRefill ? 'bg-[#C8641E]' : 'bg-[#1F6F5B]'
                  }`}
                  style={{ width: `${refillPct}%` }}
                />
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-[#6B6E76]">
                <span className="font-mono">
                  {state.remainingSprays.toLocaleString('id-ID')} /{' '}
                  {state.maxSprays.toLocaleString('id-ID')} semprot
                </span>
                <span>{lowRefill ? 'LED Refill Menyala' : 'Normal'}</span>
              </div>
            </div>

            {/* Scent Cartridge Selector & Refill Replacement */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#2A2D34]">
                Ganti Tabung & Pilih Aroma Refill
              </p>
              <div className="space-y-1.5">
                {SCENT_CATALOG.map((scent) => {
                  const isCurrent = scent.id === state.scentId;
                  return (
                    <div
                      key={scent.id}
                      className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                        isCurrent
                          ? 'border-[#1F6F5B] bg-[#EFF6F3]'
                          : 'border-[#E6E3DC] bg-white'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#181A1F] truncate">{scent.name}</p>
                        <p className="text-[11px] text-[#5A5D66] truncate">{scent.notes}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReplaceCanister(scent.id)}
                        className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 ${
                          isCurrent
                            ? 'bg-[#1F6F5B] text-white hover:bg-[#175948]'
                            : 'border border-[#DBD8D0] bg-[#FAF9F7] text-[#2A2D34] hover:border-[#1F6F5B]'
                        }`}
                      >
                        {isCurrent ? 'Isi Penuh' : 'Pasang'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 2x AA Battery Health */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BatteryCharging className="h-4 w-4 text-[#1F6F5B]" />
                  <div>
                    <p className="text-xs font-semibold text-[#181A1F]">2× Baterai AA Alkaline</p>
                    <p className="font-mono text-[11px] text-[#6B6E76]">
                      {Math.round(state.batteryPercent)}% · {voltage.toFixed(2)}V DC
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onReplaceBatteries}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBD8D0] bg-[#FAF9F7] px-2.5 py-1.5 text-[11px] font-medium text-[#2A2D34] hover:border-[#1F6F5B]"
                >
                  <RefreshCw className="h-3 w-3" />
                  <span>Ganti AA</span>
                </button>
              </div>
            </div>

            {/* Live Spray History Log */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-[#2A2D34]">Riwayat Semprotan</p>
              <div className="rounded-xl border border-[#E6E3DC] bg-white divide-y divide-[#F0EDE6]">
                {state.history.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-medium text-[#181A1F] truncate">{item.scentName}</p>
                      <p className="text-[11px] text-[#6B6E76]">
                        {item.source === 'boost'
                          ? 'Mode Boost'
                          : item.source === 'mobile'
                            ? 'Aplikasi HP'
                            : item.source === 'device'
                              ? 'Tombol Alat'
                              : item.source === 'auto'
                                ? 'Timer Otomatis'
                                : 'Manual Studio'}{' '}
                        · {item.bursts}× uap
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#5A5D66] shrink-0">
                      {item.timestamp}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-3.5">
            {/* Binary GLB Export Card */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 space-y-3">
              <div>
                <p className="font-display text-sm font-semibold text-[#181A1F]">
                  Ekspor Model 3D (.GLB)
                </p>
                <p className="mt-0.5 text-xs text-[#5A5D66]">
                  Format biner glTF 2.0 siap pakai untuk Blender, Unity, Unreal Engine, atau AR
                  Viewer.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#ECEAE4] p-1">
                {[
                  { id: 'closed' as const, label: 'Tertutup' },
                  { id: 'open' as const, label: 'Pintu Buka' },
                  { id: 'exploded' as const, label: 'Exploded' },
                ].map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setExportPose(p.id)}
                    className={`rounded-md py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                      exportPose === p.id
                        ? 'bg-white text-[#181A1F] shadow-xs'
                        : 'text-[#5A5D66]'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={exportingGlb}
                onClick={() => onExportGlb(exportPose)}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#1F6F5B] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#175948] disabled:bg-[#A6B3AE]"
              >
                <Download className="h-4 w-4" />
                <span>{exportingGlb ? 'Menyusun File .GLB...' : 'Unduh File .GLB'}</span>
              </button>

              <div className="flex items-center justify-between text-[11px] text-[#5A5D66] font-mono pt-1 border-t border-[#F0EDE6]">
                <span>{modelStats.meshCount} mesh</span>
                <span>{modelStats.triangleCount.toLocaleString('id-ID')} segitiga</span>
                <span>glTF 2.0</span>
              </div>

              {lastExport && (
                <div className="rounded-lg border border-[#CBE0D7] bg-[#EFF6F3] px-3 py-2 text-[11px] text-[#175948]">
                  Berhasil mengunduh <span className="font-mono font-semibold">{lastExport.filename}</span>{' '}
                  ({lastExport.formattedSize} · Header GLB valid)
                </div>
              )}

              {exportError && (
                <p role="alert" className="text-xs font-medium text-[#B83B28]">
                  {exportError}
                </p>
              )}
            </div>

            {/* Quick 3D Inspection Shortcuts (useful especially on mobile!) */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5 space-y-2.5">
              <p className="text-xs font-semibold text-[#2A2D34]">Inspeksi Sisi 3D</p>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    ['front', 'Depan'],
                    ['top', 'Atas'],
                    ['back', 'Belakang'],
                    ['bottom', 'Bawah'],
                    ['left', 'Kiri'],
                    ['right', 'Kanan'],
                    ['interior', 'Interior'],
                    ['hero', '3/4'],
                  ] as Array<[CameraPreset, string]>
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectCamera(id)}
                    className={`rounded-md border py-1.5 text-[11px] font-medium transition-colors ${
                      cameraPreset === id
                        ? 'border-[#1F6F5B] bg-[#EFF6F3] text-[#175948]'
                        : 'border-[#E6E3DC] bg-[#FAF9F7] text-[#4A4D55]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleDoor}
                  className="rounded-lg border border-[#DBD8D0] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#181A1F]"
                >
                  {state.doorOpen ? 'Tutup Pintu Depan' : 'Buka Pintu Depan'}
                </button>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-[#5A5D66]">Exploded</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={Math.round(state.explodedAmount * 100)}
                    onChange={(e) => onChangeExploded(Number(e.target.value) / 100)}
                    aria-label="Exploded View"
                    className="studio-slider w-20"
                  />
                </div>
              </div>
            </div>

            {/* Mobile Phone Access QR & Direct Link */}
            <div className="rounded-xl border border-[#E6E3DC] bg-white p-3.5">
              <div className="flex items-center gap-3">
                <MobileAccessQr value={mobileUrl} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-[#181A1F]">
                    <Smartphone className="h-3.5 w-3.5 text-[#1F6F5B]" />
                    <span>Buka di Handphone</span>
                  </p>
                  <p className="mt-1 text-[11px] leading-relaxed text-[#5A5D66]">
                    Pindai QR atau salin tautan untuk membuka tampilan kontrol HP secara langsung.
                  </p>
                  <button
                    type="button"
                    onClick={handleCopyMobileUrl}
                    className="mt-2 inline-flex items-center gap-1.5 rounded-md border border-[#DBD8D0] bg-[#FAF9F7] px-2.5 py-1 text-[11px] font-medium text-[#2A2D34] hover:border-[#1F6F5B]"
                  >
                    {copiedUrl ? <Check className="h-3 w-3 text-[#1F6F5B]" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUrl ? 'Tautan Disalin' : 'Salin Link HP'}</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom 4-Tab Mobile Navigation Bar */}
      <nav
        aria-label="Navigasi Aplikasi Smart AeroFresh"
        className="grid grid-cols-4 border-t border-[#E6E3DC] bg-white px-1 py-1.5"
      >
        {[
          { id: 'control' as const, label: 'Kontrol', Icon: SlidersHorizontal },
          { id: 'schedule' as const, label: 'Jadwal', Icon: CalendarClock },
          { id: 'refill' as const, label: 'Isi Ulang', Icon: Droplets },
          { id: 'export' as const, label: '3D & GLB', Icon: Sparkles },
        ].map(({ id, label, Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 rounded-lg text-[11px] font-medium transition-colors ${
                active ? 'text-[#1F6F5B]' : 'text-[#6B6E76] hover:text-[#181A1F]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );

  if (variant === 'native-mobile') {
    return <section className="flex flex-1 flex-col overflow-hidden">{innerContent}</section>;
  }

  return (
    <aside
      aria-label="Simulator Aplikasi Handphone AeroFresh Smart"
      className="flex h-full w-full items-center justify-center bg-[#ECEAE4] p-4 border-l border-[#DFDCD4]"
    >
      {/* Clean industrial smartphone chassis */}
      <div className="flex h-full max-h-[760px] w-[352px] flex-col overflow-hidden rounded-[34px] border-[8px] border-[#1F2126] bg-[#FAF9F7] shadow-[0_18px_46px_rgba(24,26,31,0.16)]">
        {innerContent}
      </div>
    </aside>
  );
}
