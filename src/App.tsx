import { useCallback, useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { DispenserAudioEngine } from './audio/sprayAudio';
import { BottomDock } from './components/BottomDock';
import { DispenserViewport, DispenserViewportHandle } from './components/DispenserViewport';
import { SmartPhoneApp } from './components/SmartPhoneApp';
import {
  addSmartSchedule,
  applySprayEvent,
  CameraPreset,
  cycleDeviceMode,
  deleteSmartSchedule,
  DispenserState,
  getScentById,
  isLowRefill,
  loadSavedDispenserState,
  replaceBatteries,
  replaceRefillCanister,
  saveDispenserState,
  SensorMode,
  setDispenserInterval,
  SprayInterval,
  SprayLogEntry,
  tickDispenserCountdown,
  toggleSmartSchedule,
} from './logic/dispenserState';
import { GlbExportResult, ModelStats } from './three/glbExporter';

export default function App() {
  const [state, setState] = useState<DispenserState>(() => loadSavedDispenserState());
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [cameraTriggerId, setCameraTriggerId] = useState(0);
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showPhonePane, setShowPhonePane] = useState(true);
  const [forceMobileMode, setForceMobileMode] = useState(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('view') === 'phone';
  });

  const [isSpraying, setIsSpraying] = useState(false);
  const [modelStats, setModelStats] = useState<ModelStats>({
    meshCount: 0,
    triangleCount: 0,
    partCount: 0,
  });
  const [exportingGlb, setExportingGlb] = useState(false);
  const [lastExport, setLastExport] = useState<GlbExportResult | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const viewportRef = useRef<DispenserViewportHandle | null>(null);
  const audioRef = useRef<DispenserAudioEngine | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Initialize Web Audio synthesizer once
  useEffect(() => {
    const engine = new DispenserAudioEngine();
    audioRef.current = engine;
    return () => {
      engine.dispose();
      audioRef.current = null;
    };
  }, []);

  // Keep audio engine config synced
  useEffect(() => {
    audioRef.current?.setConfig(state.audioEnabled, state.audioVolume);
  }, [state.audioEnabled, state.audioVolume]);

  // Persist user settings, schedules, refill count, and spray history
  useEffect(() => {
    saveDispenserState(state);
  }, [state]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
  }, []);

  useEffect(() => {
    if (!statusNotice) return;
    const t = window.setTimeout(() => setStatusNotice(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusNotice]);

  // Unified spray execution: updates logic state, plays Web Audio hiss/motor, triggers 3D mechanism + mist plume
  const executeSpray = useCallback(
    (source: SprayLogEntry['source'], bursts: number = 1) => {
      const current = stateRef.current;
      const { nextState, didSpray, reason } = applySprayEvent(current, source, bursts);
      if (!didSpray) {
        if (reason) showNotice(reason);
        return;
      }

      setState(nextState);
      setIsSpraying(true);
      const scent = getScentById(nextState.scentId);

      audioRef.current?.playSpraySequence(bursts, nextState.intensity);
      viewportRef.current?.triggerSprayVisual(bursts, scent.mistTint, nextState.intensity);

      window.setTimeout(() => {
        setIsSpraying(false);
      }, bursts * 740);
    },
    [showNotice],
  );

  // Automatic 1-second timer countdown tick
  useEffect(() => {
    const id = window.setInterval(() => {
      const { nextState, shouldAutoSpray } = tickDispenserCountdown(stateRef.current, 1);
      if (shouldAutoSpray) {
        executeSpray('auto', nextState.interval === 'boost' ? 2 : 1);
      } else if (nextState !== stateRef.current) {
        setState(nextState);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [executeSpray]);

  // Keyboard shortcuts (Space = Spray, O = Open Door, H = Hide HUD)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        executeSpray('manual', 1);
      } else if (e.key === 'o' || e.key === 'O') {
        audioRef.current?.playMechanicalClick(true);
        setState((prev) => ({ ...prev, doorOpen: !prev.doorOpen }));
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((c) => !c);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [executeSpray]);

  const handleSelectCamera = useCallback((preset: CameraPreset) => {
    setCameraPreset(preset);
    setCameraTriggerId((n) => n + 1);
    if (preset === 'interior') {
      audioRef.current?.playMechanicalClick(true);
      setState((prev) => ({ ...prev, doorOpen: true }));
    } else if (preset === 'top') {
      setState((prev) => (prev.doorOpen ? { ...prev, doorOpen: false } : prev));
    }
  }, []);

  const handleToggleDoor = useCallback(() => {
    audioRef.current?.playMechanicalClick(true);
    setState((prev) => {
      const opening = !prev.doorOpen;
      if (opening) {
        setCameraPreset('interior');
        setCameraTriggerId((n) => n + 1);
      }
      return { ...prev, doorOpen: opening };
    });
  }, []);

  const handleExportGlb = useCallback(
    async (pose: 'closed' | 'open' | 'exploded' = 'closed') => {
      if (!viewportRef.current || exportingGlb) return;
      setExportingGlb(true);
      setExportError(null);
      try {
        const result = await viewportRef.current.exportGlb(pose);
        setLastExport(result);
        showNotice(`File ${result.filename} (${result.formattedSize}) siap diunduh.`);
      } catch (err) {
        setExportError(err instanceof Error ? err.message : 'Gagal mengekspor GLB.');
      } finally {
        setExportingGlb(false);
      }
    },
    [exportingGlb, showNotice],
  );

  const handleDeviceButtonPress = useCallback(() => {
    audioRef.current?.playMechanicalClick(false);
    setState((prev) => {
      const next = cycleDeviceMode(prev);
      showNotice(
        `Mode tombol fisik: ${next.interval === 'boost' ? 'Boost' : `${next.interval} min`}`,
      );
      return next;
    });
  }, [showNotice]);

  const handleReplaceCanister = useCallback(
    (scentId: string) => {
      audioRef.current?.playMechanicalClick(true);
      setState((prev) => ({
        ...replaceRefillCanister(prev, scentId),
        doorOpen: true,
      }));
      setCameraPreset('interior');
      setCameraTriggerId((n) => n + 1);
      const scent = getScentById(scentId);
      showNotice(`Tabung refill diganti ke ${scent.name} (100%).`);
    },
    [showNotice],
  );

  const handleReplaceBatteries = useCallback(() => {
    audioRef.current?.playMechanicalClick(true);
    setState((prev) => ({
      ...replaceBatteries(prev),
      doorOpen: true,
    }));
    setCameraPreset('interior');
    setCameraTriggerId((n) => n + 1);
    showNotice('2× Baterai AA Alkaline diganti baru (100%).');
  }, [showNotice]);

  const currentScent = getScentById(state.scentId);
  const lowRefill = isLowRefill(state.remainingSprays, state.maxSprays);
  const canSpray = state.poweredOn && state.remainingSprays > 0 && state.batteryPercent > 0;

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#F2F1EE] text-[#181A1F]">
      {/* Top Bar Contract: 3 clean zones (Brand | Single-line Nav Links | 1 Primary CTA) */}
      <header className="z-30 flex h-14 shrink-0 items-center justify-between gap-4 border-b border-[#DFDCD4] bg-[#FAF9F7] px-4 md:gap-8 md:px-6">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            setForceMobileMode(false);
            handleSelectCamera('hero');
          }}
          className="font-display text-lg font-bold tracking-tight text-[#181A1F] whitespace-nowrap shrink-0"
        >
          AeroFresh
        </a>

        <nav
          aria-label="Navigasi Utama Studio"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-[#5A5D66]"
        >
          <button
            type="button"
            onClick={() => {
              setForceMobileMode(false);
              setState((p) => ({ ...p, doorOpen: false, explodedAmount: 0 }));
              handleSelectCamera('hero');
            }}
            className="transition-colors hover:text-[#181A1F] whitespace-nowrap shrink-0"
          >
            Studio 3D
          </button>
          <button
            type="button"
            onClick={() => {
              setForceMobileMode(false);
              handleSelectCamera('interior');
            }}
            className="transition-colors hover:text-[#181A1F] whitespace-nowrap shrink-0"
          >
            Bedah Interior
          </button>
          <button
            type="button"
            onClick={() => {
              setForceMobileMode(false);
              setShowPhonePane((v) => !v);
            }}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              showPhonePane && !forceMobileMode
                ? 'text-[#1F6F5B] font-semibold'
                : 'hover:text-[#181A1F]'
            }`}
          >
            Aplikasi HP
          </button>
          <button
            type="button"
            onClick={() => setForceMobileMode((v) => !v)}
            className={`transition-colors whitespace-nowrap shrink-0 ${
              forceMobileMode ? 'text-[#1F6F5B] font-semibold' : 'hover:text-[#181A1F]'
            }`}
          >
            Tampilan Mobile
          </button>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={exportingGlb}
            onClick={() =>
              void handleExportGlb(
                state.explodedAmount > 0.2 ? 'exploded' : state.doorOpen ? 'open' : 'closed',
              )
            }
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#1F6F5B] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#175948] disabled:bg-[#A5B4AE] whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{exportingGlb ? 'Mengekspor...' : 'Unduh .GLB'}</span>
          </button>
        </div>
      </header>

      {/* Main Workspace: Desktop 2-Pane Split (Unobstructed 3D + Collapsible Phone App) OR Responsive Mobile Stack */}
      <main
        className={`relative flex flex-1 overflow-hidden ${
          forceMobileMode ? 'flex-col mx-auto w-full max-w-[430px] border-x border-[#DFDCD4]' : 'flex-col lg:flex-row'
        }`}
      >
        {/* 3D Studio Viewport Pane */}
        <section
          aria-label="Viewport Model 3D AeroFresh"
          className={`relative overflow-hidden ${
            forceMobileMode
              ? 'h-[38vh] min-h-[250px] shrink-0 border-b border-[#DFDCD4]'
              : 'h-[42vh] min-h-[270px] shrink-0 border-b border-[#DFDCD4] lg:h-full lg:flex-1 lg:border-b-0'
          }`}
        >
          <DispenserViewport
            ref={viewportRef}
            poweredOn={state.poweredOn}
            interval={state.interval}
            lowRefill={lowRefill}
            scent={currentScent}
            doorOpen={state.doorOpen}
            explodedAmount={state.explodedAmount}
            cameraPreset={cameraPreset}
            cameraTriggerId={cameraTriggerId}
            onDeviceButtonPress={handleDeviceButtonPress}
            onDeviceLatchClick={handleToggleDoor}
            onDeviceNozzleClick={() => executeSpray('device', 1)}
            onStatsReady={setModelStats}
          />

          {/* Subtle static top-left caption (zero pills, zero telemetry dots) */}
          <div className="pointer-events-none absolute top-4 left-4 z-10 hidden sm:block">
            <h1 className="font-display text-sm font-semibold text-[#181A1F]">
              AeroFresh AF-300 Smart Dispenser
            </h1>
            <p className="mt-0.5 text-xs text-[#5A5D66]">
              Seret untuk memutar 360° · Klik tombol atas atau kunci samping
            </p>
          </div>

          {/* Non-intrusive transient feedback notice */}
          {statusNotice && (
            <div
              role="status"
              className="pointer-events-none absolute top-4 right-4 z-20 rounded-lg border border-[#D4D1C8] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#181A1F] shadow-sm"
            >
              {statusNotice}
            </div>
          )}

          {/* Desktop Collapsible Bottom Control Dock (hidden in narrow mobile stacked view where Phone App has controls) */}
          {!forceMobileMode && (
            <div className="hidden lg:block">
              <BottomDock
                cameraPreset={cameraPreset}
                onSelectCamera={handleSelectCamera}
                doorOpen={state.doorOpen}
                onToggleDoor={handleToggleDoor}
                explodedAmount={state.explodedAmount}
                onChangeExploded={(val) => setState((prev) => ({ ...prev, explodedAmount: val }))}
                onSprayNow={() => executeSpray('manual', 1)}
                audioEnabled={state.audioEnabled}
                onToggleAudio={() =>
                  setState((prev) => ({ ...prev, audioEnabled: !prev.audioEnabled }))
                }
                collapsed={dockCollapsed}
                onToggleCollapse={() => setDockCollapsed((c) => !c)}
                canSpray={canSpray}
              />
            </div>
          )}
        </section>

        {/* Smart Mobile Companion App Pane */}
        {(showPhonePane || forceMobileMode) && (
          <div
            className={
              forceMobileMode
                ? 'flex flex-1 flex-col overflow-hidden'
                : 'flex flex-1 flex-col overflow-hidden lg:w-[404px] lg:flex-none'
            }
          >
            <div className={forceMobileMode ? 'flex h-full flex-col' : 'hidden lg:block lg:h-full'}>
              <SmartPhoneApp
                variant={forceMobileMode ? 'native-mobile' : 'phone-frame'}
                state={state}
                isSpraying={isSpraying}
                cameraPreset={cameraPreset}
                modelStats={modelStats}
                lastExport={lastExport}
                exportingGlb={exportingGlb}
                exportError={exportError}
                onTogglePower={() => {
                  audioRef.current?.playMechanicalClick(false);
                  setState((p) => ({ ...p, poweredOn: !p.poweredOn }));
                }}
                onToggleConnect={() => {
                  audioRef.current?.playMechanicalClick(false);
                  setState((p) => ({ ...p, connected: !p.connected }));
                }}
                onChangeRoom={(roomName) => setState((p) => ({ ...p, roomName }))}
                onSpraySingle={() => executeSpray('mobile', 1)}
                onSprayBoost={() => executeSpray('boost', 2)}
                onSelectInterval={(interval) => {
                  audioRef.current?.playMechanicalClick(false);
                  setState((p) => setDispenserInterval(p, interval));
                }}
                onSelectSensorMode={(sensorMode) => setState((p) => ({ ...p, sensorMode }))}
                onChangeIntensity={(intensity) => setState((p) => ({ ...p, intensity }))}
                onToggleDemoCycle={() =>
                  setState((p) => ({ ...p, autoDemoCycle: !p.autoDemoCycle }))
                }
                onChangeVolume={(audioVolume) =>
                  setState((p) => ({ ...p, audioVolume, audioEnabled: audioVolume > 0 }))
                }
                onToggleAudio={() => setState((p) => ({ ...p, audioEnabled: !p.audioEnabled }))}
                onAddSchedule={(input) => {
                  let errMsg: string | null = null;
                  setState((prev) => {
                    const res = addSmartSchedule(prev, input);
                    errMsg = res.error;
                    return res.nextState;
                  });
                  return errMsg;
                }}
                onToggleSchedule={(id) => setState((p) => toggleSmartSchedule(p, id))}
                onDeleteSchedule={(id) => setState((p) => deleteSmartSchedule(p, id))}
                onReplaceCanister={handleReplaceCanister}
                onReplaceBatteries={handleReplaceBatteries}
                onSelectCamera={handleSelectCamera}
                onToggleDoor={handleToggleDoor}
                onChangeExploded={(explodedAmount) =>
                  setState((p) => ({ ...p, explodedAmount }))
                }
                onExportGlb={(pose) => void handleExportGlb(pose)}
              />
            </div>

            {/* Native Mobile view automatically shown on < lg screens when not forced */}
            {!forceMobileMode && (
              <div className="flex flex-1 flex-col overflow-hidden lg:hidden">
                <SmartPhoneApp
                  variant="native-mobile"
                  state={state}
                  isSpraying={isSpraying}
                  cameraPreset={cameraPreset}
                  modelStats={modelStats}
                  lastExport={lastExport}
                  exportingGlb={exportingGlb}
                  exportError={exportError}
                  onTogglePower={() => {
                    audioRef.current?.playMechanicalClick(false);
                    setState((p) => ({ ...p, poweredOn: !p.poweredOn }));
                  }}
                  onToggleConnect={() => {
                    audioRef.current?.playMechanicalClick(false);
                    setState((p) => ({ ...p, connected: !p.connected }));
                  }}
                  onChangeRoom={(roomName) => setState((p) => ({ ...p, roomName }))}
                  onSpraySingle={() => executeSpray('mobile', 1)}
                  onSprayBoost={() => executeSpray('boost', 2)}
                  onSelectInterval={(interval) => {
                    audioRef.current?.playMechanicalClick(false);
                    setState((p) => setDispenserInterval(p, interval));
                  }}
                  onSelectSensorMode={(sensorMode) => setState((p) => ({ ...p, sensorMode }))}
                  onChangeIntensity={(intensity) => setState((p) => ({ ...p, intensity }))}
                  onToggleDemoCycle={() =>
                    setState((p) => ({ ...p, autoDemoCycle: !p.autoDemoCycle }))
                  }
                  onChangeVolume={(audioVolume) =>
                    setState((p) => ({ ...p, audioVolume, audioEnabled: audioVolume > 0 }))
                  }
                  onToggleAudio={() => setState((p) => ({ ...p, audioEnabled: !p.audioEnabled }))}
                  onAddSchedule={(input) => {
                    let errMsg: string | null = null;
                    setState((prev) => {
                      const res = addSmartSchedule(prev, input);
                      errMsg = res.error;
                      return res.nextState;
                    });
                    return errMsg;
                  }}
                  onToggleSchedule={(id) => setState((p) => toggleSmartSchedule(p, id))}
                  onDeleteSchedule={(id) => setState((p) => deleteSmartSchedule(p, id))}
                  onReplaceCanister={handleReplaceCanister}
                  onReplaceBatteries={handleReplaceBatteries}
                  onSelectCamera={handleSelectCamera}
                  onToggleDoor={handleToggleDoor}
                  onChangeExploded={(explodedAmount) =>
                    setState((p) => ({ ...p, explodedAmount }))
                  }
                  onExportGlb={(pose) => void handleExportGlb(pose)}
                />
              </div>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
