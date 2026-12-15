import { ChevronDown, ChevronUp, DoorOpen, Layers, Volume2, VolumeX, Wind } from 'lucide-react';
import { CameraPreset } from '../logic/dispenserState';

interface BottomDockProps {
  cameraPreset: CameraPreset;
  onSelectCamera: (preset: CameraPreset) => void;
  doorOpen: boolean;
  onToggleDoor: () => void;
  explodedAmount: number;
  onChangeExploded: (val: number) => void;
  onSprayNow: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  canSpray: boolean;
}

const CAMERA_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'hero', label: '3/4' },
  { id: 'front', label: 'Depan' },
  { id: 'top', label: 'Atas' },
  { id: 'left', label: 'Kiri' },
  { id: 'right', label: 'Kanan' },
  { id: 'back', label: 'Belakang' },
  { id: 'bottom', label: 'Bawah' },
  { id: 'interior', label: 'Interior' },
];

export function BottomDock({
  cameraPreset,
  onSelectCamera,
  doorOpen,
  onToggleDoor,
  explodedAmount,
  onChangeExploded,
  onSprayNow,
  audioEnabled,
  onToggleAudio,
  collapsed,
  onToggleCollapse,
  canSpray,
}: BottomDockProps) {
  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex flex-col items-center px-4">
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!collapsed}
        aria-label={collapsed ? 'Tampilkan Panel Kontrol 3D' : 'Sembunyikan Panel Kontrol 3D'}
        className="pointer-events-auto mb-1.5 inline-flex items-center gap-1.5 rounded-t-lg border border-[#DBD8D0] bg-[#FAF9F7] px-3 py-1 text-xs font-medium text-[#4A4D55] shadow-sm transition-colors hover:bg-white hover:text-[#181A1F] whitespace-nowrap shrink-0"
      >
        {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        <span>{collapsed ? 'Tampilkan Kontrol 3D' : 'Mode Fokus 3D'}</span>
      </button>

      {!collapsed && (
        <div
          role="toolbar"
          aria-label="Kontrol Inspeksi Model 3D"
          className="pointer-events-auto flex max-w-[96%] items-center gap-2 overflow-x-auto rounded-xl border border-[#C6C9CE] bg-[#FAF9F7] px-2.5 py-2 shadow-[0_8px_28px_rgba(24,26,31,0.12)]"
        >
          {/* Camera angle segmented buttons */}
          <div className="flex items-center gap-0.5 rounded-lg bg-[#ECEAE4] p-0.5 shrink-0">
            {CAMERA_OPTIONS.map((opt) => {
              const active = cameraPreset === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onSelectCamera(opt.id)}
                  className={`rounded-md px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-white text-[#181A1F] shadow-xs'
                      : 'text-[#5A5D66] hover:text-[#181A1F]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="h-5 w-px bg-[#DFDCD4] shrink-0" aria-hidden="true" />

          {/* Mechanical inspection controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleDoor}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                doorOpen
                  ? 'border-[#1F6F5B] bg-[#1F6F5B]/10 text-[#175948]'
                  : 'border-[#DBD8D0] bg-white text-[#2A2D34] hover:border-[#C5C1B7]'
              }`}
            >
              <DoorOpen className="h-3.5 w-3.5" />
              <span>{doorOpen ? 'Tutup Pintu' : 'Buka Pintu'}</span>
            </button>

            <label className="flex items-center gap-1.5 rounded-lg border border-[#DBD8D0] bg-white px-2 py-1.5 text-[11px] text-[#4A4D55] shrink-0">
              <Layers className="h-3.5 w-3.5 text-[#5A5D66]" />
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(explodedAmount * 100)}
                onChange={(e) => onChangeExploded(Number(e.target.value) / 100)}
                aria-label="Persentase Exploded View"
                className="studio-slider w-14"
              />
              <span className="w-7 text-right font-mono text-[11px] text-[#181A1F]">
                {Math.round(explodedAmount * 100)}%
              </span>
            </label>

            <button
              type="button"
              onClick={onToggleAudio}
              aria-label={audioEnabled ? 'Matikan Audio Semprotan' : 'Aktifkan Audio Semprotan'}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#DBD8D0] bg-white text-[#2A2D34] transition-colors hover:border-[#C5C1B7] shrink-0"
            >
              {audioEnabled ? <Volume2 className="h-3.5 w-3.5 text-[#1F6F5B]" /> : <VolumeX className="h-3.5 w-3.5 text-[#8B8E96]" />}
            </button>

            <button
              type="button"
              onClick={onSprayNow}
              disabled={!canSpray}
              className="inline-flex items-center gap-1 rounded-lg bg-[#1F6F5B] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[#175948] disabled:cursor-not-allowed disabled:bg-[#B4B7BC] whitespace-nowrap shrink-0"
            >
              <Wind className="h-3.5 w-3.5" />
              <span>Semprot</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
