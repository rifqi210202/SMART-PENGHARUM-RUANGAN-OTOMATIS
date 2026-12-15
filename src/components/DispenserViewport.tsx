import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { CameraPreset, ScentProfile, SprayInterval } from '../logic/dispenserState';
import { buildAeroFreshDispenser, DispenserModelRig } from '../three/buildDispenserModel';
import { exportDispenserToGlb, GlbExportResult, inspectModelStats, ModelStats } from '../three/glbExporter';
import { MistVaporSystem } from '../three/mistSystem';
import { createContactShadowTexture } from '../three/textures';

export interface DispenserViewportHandle {
  triggerSprayVisual: (bursts: number, tintHex: string, intensity: number) => void;
  exportGlb: (pose: 'closed' | 'open' | 'exploded') => Promise<GlbExportResult>;
  getModelStats: () => ModelStats;
}

interface DispenserViewportProps {
  poweredOn: boolean;
  interval: SprayInterval;
  lowRefill: boolean;
  scent: ScentProfile;
  doorOpen: boolean;
  explodedAmount: number;
  cameraPreset: CameraPreset;
  cameraTriggerId: number;
  onDeviceButtonPress: () => void;
  onDeviceLatchClick: () => void;
  onDeviceNozzleClick: () => void;
  onStatsReady?: (stats: ModelStats) => void;
}

interface CameraTargetPose {
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: Record<CameraPreset, CameraTargetPose> = {
  hero: { position: [2.35, 2.02, 4.45], target: [0, 1.08, 0] },
  front: { position: [0, 1.16, 4.95], target: [0, 1.08, 0] },
  top: { position: [0.02, 4.18, 1.48], target: [0, 2.18, 0.04] },
  left: { position: [-4.85, 1.16, 0.08], target: [0, 1.08, 0] },
  right: { position: [4.85, 1.16, 0.08], target: [0, 1.08, 0] },
  back: { position: [0, 1.16, -4.95], target: [0, 1.08, 0] },
  bottom: { position: [0.04, -3.15, 1.42], target: [0, 0.28, 0] },
  interior: { position: [-0.46, 1.18, 5.15], target: [-0.36, 1.08, 0] },
};

// Scratch vectors allocated once outside render loop (zero GC)
const _camGoalPos = new THREE.Vector3();
const _camGoalTarget = new THREE.Vector3();
const _rayPointer = new THREE.Vector2();

function detectSoftwareWebGL(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const DispenserViewport = forwardRef<DispenserViewportHandle, DispenserViewportProps>(
  function DispenserViewport(props, ref) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const [contextLost, setContextLost] = useState(false);
    const [isSprayingVisually, setIsSprayingVisually] = useState(false);

    // Keep latest props & callbacks in refs so the WebGL scene mounts ONCE and never resets
    const propsRef = useRef(props);
    propsRef.current = props;

    const rigRef = useRef<DispenserModelRig | null>(null);
    const mistRef = useRef<MistVaporSystem | null>(null);
    const requestRenderRef = useRef<() => void>(() => {});
    const cameraTransitionRef = useRef<{ active: boolean; preset: CameraPreset }>({
      active: false,
      preset: props.cameraPreset,
    });

    // Animation state stored in mutable ref (never triggers 60Hz React re-renders)
    const animRef = useRef({
      doorAngle: props.doorOpen ? -Math.PI * 0.62 : 0,
      exploded: props.explodedAmount,
      buttonPress: 0,
      sprayActive: false,
      sprayElapsed: 0,
      sprayBurstsRemaining: 0,
      sprayTint: props.scent.mistTint,
      sprayIntensity: 2,
      burstEmitCounter: 0,
      lastTime: 0,
    });

    const applyPoseImmediate = (rig: DispenserModelRig, doorAngle: number, exploded: number) => {
      rig.doorPivot.rotation.y = doorAngle;
      rig.topPanelGroup.position.set(0, exploded * 0.56, 0);
      rig.actuatorGroup.position.set(0, exploded * 0.24, -exploded * 0.22);
      rig.batteryGroup.position.set(0, 0, exploded * 0.28);
      rig.canisterGroup.position.set(0, -exploded * 0.08, exploded * 0.62);
      rig.baseGroup.position.set(0, -exploded * 0.34, 0);
      rig.rearGroup.position.set(0, 0, -exploded * 0.28);
    };

    useImperativeHandle(
      ref,
      () => ({
        triggerSprayVisual: (bursts: number, tintHex: string, intensity: number) => {
          const anim = animRef.current;
          anim.sprayActive = true;
          anim.sprayElapsed = 0;
          anim.sprayBurstsRemaining = Math.max(1, bursts);
          anim.sprayTint = tintHex;
          anim.sprayIntensity = intensity;
          anim.burstEmitCounter = 0;
          setIsSprayingVisually(true);
          requestRenderRef.current();
        },
        exportGlb: async (pose: 'closed' | 'open' | 'exploded') => {
          const rig = rigRef.current;
          if (!rig) throw new Error('Model 3D belum siap.');
          const prevDoor = rig.doorPivot.rotation.y;
          const prevExploded = animRef.current.exploded;

          if (pose === 'closed') {
            applyPoseImmediate(rig, 0, 0);
          } else if (pose === 'open') {
            applyPoseImmediate(rig, -Math.PI * 0.62, 0);
          } else {
            applyPoseImmediate(rig, -Math.PI * 0.45, 0.85);
          }
          rig.root.updateMatrixWorld(true);

          try {
            return await exportDispenserToGlb(rig.root, pose);
          } finally {
            applyPoseImmediate(rig, prevDoor, prevExploded);
            rig.root.updateMatrixWorld(true);
            requestRenderRef.current();
          }
        },
        getModelStats: () => {
          if (!rigRef.current) return { meshCount: 0, triangleCount: 0, partCount: 0 };
          return inspectModelStats(rigRef.current.root);
        },
      }),
      [],
    );

    // Sync discrete prop changes to the live 3D rig without recreating WebGL
    useEffect(() => {
      const rig = rigRef.current;
      if (!rig) return;
      rig.updateIndicators({
        poweredOn: props.poweredOn,
        interval: props.interval,
        lowRefill: props.lowRefill,
        spraying: animRef.current.sprayActive,
      });
      requestRenderRef.current();
    }, [props.poweredOn, props.interval, props.lowRefill]);

    useEffect(() => {
      const rig = rigRef.current;
      if (!rig) return;
      rig.updateScentLabel(props.scent);
      requestRenderRef.current();
    }, [props.scent]);

    useEffect(() => {
      requestRenderRef.current();
    }, [props.doorOpen, props.explodedAmount]);

    useEffect(() => {
      cameraTransitionRef.current = { active: true, preset: props.cameraPreset };
      requestRenderRef.current();
    }, [props.cameraPreset, props.cameraTriggerId]);

    // Mount WebGL Renderer & Scene ONCE
    useEffect(() => {
      const container = mountRef.current;
      if (!container) return;

      const isSoftwareGl = detectSoftwareWebGL();

      let renderer: THREE.WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          antialias: !isSoftwareGl,
          powerPreference: 'high-performance',
          alpha: false,
        });
      } catch {
        setContextLost(true);
        return;
      }

      const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
      renderer.setPixelRatio(pixelRatio);
      renderer.setSize(container.clientWidth || 800, container.clientHeight || 600);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.04;
      renderer.shadowMap.enabled = !isSoftwareGl;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;

      container.innerHTML = '';
      container.appendChild(renderer.domElement);
      renderer.domElement.style.display = 'block';
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.outline = 'none';

      // Scene & Architectural Slate-Neutral Studio Cyclorama (gives pearl ABS & white mist crisp contrast!)
      const scene = new THREE.Scene();
      const studioBg = new THREE.Color(0xcdd2d8);
      scene.background = studioBg;
      scene.fog = new THREE.Fog(0xcdd2d8, 10.5, 26);

      // Procedural Studio Reflection Map (PMREM RoomEnvironment) on all devices
      const pmrem = new THREE.PMREMGenerator(renderer);
      const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
      scene.environment = envTarget.texture;
      pmrem.dispose();

      // Camera
      const aspect = (container.clientWidth || 800) / Math.max(1, container.clientHeight || 600);
      const camera = new THREE.PerspectiveCamera(36, aspect, 0.1, 45);
      const initPose = CAMERA_PRESETS[propsRef.current.cameraPreset] ?? CAMERA_PRESETS.hero;
      camera.position.set(...initPose.position);

      // OrbitControls
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(...initPose.target);
      controls.enableDamping = !isSoftwareGl;
      controls.dampingFactor = 0.08;
      controls.enablePan = false;
      controls.minDistance = 2.0;
      controls.maxDistance = 8.2;
      controls.maxPolarAngle = Math.PI * 0.94;
      controls.minPolarAngle = 0.08;
      controls.update();

      // 3-Point Warm/Cool Studio Lighting Rig with sculptured contrast
      const keyLight = new THREE.DirectionalLight(0xfff5e6, 1.65);
      keyLight.position.set(3.4, 5.2, 4.2);
      if (!isSoftwareGl) {
        keyLight.castShadow = true;
        keyLight.shadow.mapSize.set(1024, 1024);
        keyLight.shadow.camera.near = 1;
        keyLight.shadow.camera.far = 14;
        const d = 2.4;
        keyLight.shadow.camera.left = -d;
        keyLight.shadow.camera.right = d;
        keyLight.shadow.camera.top = d;
        keyLight.shadow.camera.bottom = -d;
        keyLight.shadow.bias = -0.0004;
        keyLight.shadow.normalBias = 0.02;
      }
      scene.add(keyLight);

      const hemiFill = new THREE.HemisphereLight(0xdbe5f2, 0xa8a49c, 0.72);
      hemiFill.position.set(0, 10, 0);
      scene.add(hemiFill);

      const rimLight = new THREE.DirectionalLight(0xeef5ff, 0.95);
      rimLight.position.set(-3.4, 3.1, -3.5);
      scene.add(rimLight);

      const underFill = new THREE.DirectionalLight(0xf6f3ee, 0.48);
      underFill.position.set(0.5, -3.2, 1.5);
      scene.add(underFill);

      // Softbox RectAreaLights on GPU for crisp elongated metallic bezel highlights
      if (!isSoftwareGl) {
        RectAreaLightUniformsLib.init();
        const softboxLeft = new THREE.RectAreaLight(0xffffff, 2.0, 2.2, 3.2);
        softboxLeft.position.set(-2.6, 2.2, 1.8);
        softboxLeft.lookAt(0, 1.25, 0);
        scene.add(softboxLeft);

        const softboxTop = new THREE.RectAreaLight(0xfffaf3, 1.6, 2.4, 1.8);
        softboxTop.position.set(0.6, 4.1, 1.2);
        softboxTop.lookAt(0, 2.2, 0);
        scene.add(softboxTop);
      }

      // Studio Ground Surface & Soft Radial Contact Shadow (disjoint Y offset)
      const floorGeo = new THREE.CircleGeometry(14, 48);
      const floorMat = new THREE.MeshStandardMaterial({
        color: 0xc2c7ce,
        roughness: 0.92,
        metalness: 0.0,
      });
      const floorMesh = new THREE.Mesh(floorGeo, floorMat);
      floorMesh.rotation.x = -Math.PI / 2;
      floorMesh.position.y = -0.002;
      floorMesh.receiveShadow = true;
      scene.add(floorMesh);

      const contactShadowTex = createContactShadowTexture();
      const shadowDiscGeo = new THREE.PlaneGeometry(1.75, 1.56);
      const shadowDiscMat = new THREE.MeshBasicMaterial({
        map: contactShadowTex,
        transparent: true,
        opacity: 0.68,
        depthWrite: false,
      });
      const shadowDisc = new THREE.Mesh(shadowDiscGeo, shadowDiscMat);
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.002;
      scene.add(shadowDisc);

      // Build AeroFresh 3D Dispenser Model
      const maxAniso = renderer.capabilities.getMaxAnisotropy();
      const rig = buildAeroFreshDispenser(propsRef.current.scent, maxAniso, isSoftwareGl);
      rigRef.current = rig;
      scene.add(rig.root);

      rig.updateIndicators({
        poweredOn: propsRef.current.poweredOn,
        interval: propsRef.current.interval,
        lowRefill: propsRef.current.lowRefill,
        spraying: false,
      });

      const stats = inspectModelStats(rig.root);
      propsRef.current.onStatsReady?.(stats);

      // Volumetric Mist / Vapor Particle System
      const mist = new MistVaporSystem();
      mist.setPixelRatio(pixelRatio);
      mistRef.current = mist;
      scene.add(mist.points);

      // Pre-warm shaders on hardware GPU only
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }

      // --- Coalesced On-Demand & Software-WebGL Paced Render Loop ---
      let frameId = 0;
      let disposed = false;
      let renderBusy = false;
      let renderDirty = false;
      const raycaster = new THREE.Raycaster();

      const afterDraw = (cb: () => void) => {
        if (disposed) return;
        const gl = renderer.getContext() as WebGL2RenderingContext;
        if (typeof gl.fenceSync !== 'function') {
          frameId = window.setTimeout(cb, 80);
          return;
        }
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (disposed) {
            if (sync) gl.deleteSync(sync);
            return;
          }
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            frameId = window.setTimeout(cb, 80);
          }
        };
        frameId = window.setTimeout(poll, 5);
      };

      const stepSimulation = (dt: number): boolean => {
        const anim = animRef.current;
        const p = propsRef.current;
        let needsMoreFrames = false;

        // 1. Smooth Camera Preset Transition (cancelled immediately if user drags OrbitControls)
        if (cameraTransitionRef.current.active) {
          const pose = CAMERA_PRESETS[cameraTransitionRef.current.preset];
          _camGoalPos.set(...pose.position);
          _camGoalTarget.set(...pose.target);

          const dampK = isSoftwareGl ? 12 : 6.5;
          const alpha = 1 - Math.exp(-dampK * dt);
          camera.position.lerp(_camGoalPos, alpha);
          controls.target.lerp(_camGoalTarget, alpha);

          if (
            camera.position.distanceTo(_camGoalPos) < 0.015 &&
            controls.target.distanceTo(_camGoalTarget) < 0.015
          ) {
            camera.position.copy(_camGoalPos);
            controls.target.copy(_camGoalTarget);
            cameraTransitionRef.current.active = false;
          } else {
            needsMoreFrames = true;
          }
        }

        // 2. Smooth Hinged Door Swing
        const targetDoorAngle = p.doorOpen ? -Math.PI * 0.62 : 0;
        const doorNext = THREE.MathUtils.damp(
          anim.doorAngle,
          targetDoorAngle,
          isSoftwareGl ? 14 : 7.5,
          dt,
        );
        if (Math.abs(doorNext - targetDoorAngle) > 0.002) {
          anim.doorAngle = doorNext;
          needsMoreFrames = true;
        } else {
          anim.doorAngle = targetDoorAngle;
        }

        // 3. Smooth Exploded View Layer Separation
        const targetExp = p.explodedAmount;
        const expNext = THREE.MathUtils.damp(anim.exploded, targetExp, isSoftwareGl ? 14 : 7.5, dt);
        if (Math.abs(expNext - targetExp) > 0.002) {
          anim.exploded = expNext;
          needsMoreFrames = true;
        } else {
          anim.exploded = targetExp;
        }

        applyPoseImmediate(rig, anim.doorAngle, anim.exploded);

        // 4. Tactile Top Power Button Press Recoil
        if (anim.buttonPress > 0.001) {
          anim.buttonPress = THREE.MathUtils.damp(anim.buttonPress, 0, 14, dt);
          rig.powerButtonMesh.position.y = 0.013 - anim.buttonPress * 0.008;
          needsMoreFrames = true;
        } else {
          rig.powerButtonMesh.position.y = 0.013;
        }

        // 5. Mechanical Spray Actuation Cycle + Volumetric Mist Emission
        if (anim.sprayActive) {
          anim.sprayElapsed += dt;
          const cycleDur = 0.72;
          const phase = (anim.sprayElapsed % cycleDur) / cycleDur;
          const completedBursts = Math.floor(anim.sprayElapsed / cycleDur);

          if (completedBursts >= anim.sprayBurstsRemaining) {
            anim.sprayActive = false;
            rig.rockerArmPivot.rotation.z = 0;
            rig.returnSpring.scale.y = 1;
            rig.canisterNozzleCap.position.y = 1.185;
            rig.updateIndicators({
              poweredOn: p.poweredOn,
              interval: p.interval,
              lowRefill: p.lowRefill,
              spraying: false,
            });
            setIsSprayingVisually(false);
          } else {
            needsMoreFrames = true;
            // Motor shaft & gears spin smoothly while cam completes 1 full turn per burst
            rig.motorShaft.rotation.x += dt * 36;
            rig.spurGear.rotation.z -= dt * 8.5;
            rig.camWheel.rotation.z = phase * Math.PI * 2;

            // Rocker lever dips smoothly during 0.14..0.68 of burst to depress nozzle
            const pressCurve =
              phase > 0.1 && phase < 0.72
                ? Math.sin(((phase - 0.1) / 0.62) * Math.PI)
                : 0;
            rig.rockerArmPivot.rotation.z = -pressCurve * 0.24;
            rig.returnSpring.scale.y = 1 - pressCurve * 0.22;
            rig.canisterNozzleCap.position.y = 1.185 - pressCurve * 0.028;

            // Emit pressurized aerosol mist cloud during active nozzle depression window
            if (phase > 0.08 && phase < 0.65) {
              const origin = p.doorOpen ? rig.canisterNozzleCap : rig.sprayOriginAnchor;
              const emitCount = anim.burstEmitCounter === 0 ? 22 : isSoftwareGl ? 10 : 12;
              anim.burstEmitCounter++;
              mist.emitBurst(origin, emitCount, anim.sprayTint, 0.85 + anim.sprayIntensity * 0.16);
            }
          }
        }

        // 6. Update Volumetric Mist Particles
        if (mist.hasActiveParticles()) {
          mist.update(dt);
          if (mist.hasActiveParticles()) {
            needsMoreFrames = true;
          }
        }

        return needsMoreFrames;
      };

      const requestRender = () => {
        if (disposed) return;
        if (renderBusy) {
          renderDirty = true;
          return;
        }
        renderBusy = true;
        frameId = requestAnimationFrame((now) => {
          if (disposed) return;
          renderDirty = false;
          const anim = animRef.current;
          const dt = anim.lastTime > 0 ? Math.min((now - anim.lastTime) / 1000, 0.08) : 0.016;
          anim.lastTime = now;

          const keepGoing = stepSimulation(dt);
          const dampingMoved = controls.update();
          renderer.render(scene, camera);

          const done = () => {
            if (disposed) return;
            renderBusy = false;
            if (renderDirty || keepGoing || dampingMoved) {
              requestRender();
            } else {
              anim.lastTime = 0;
            }
          };

          if (isSoftwareGl) {
            afterDraw(done);
          } else {
            done();
          }
        });
      };

      requestRenderRef.current = requestRender;

      // Cancel camera preset transition immediately if user manually orbits
      const onControlStart = () => {
        cameraTransitionRef.current.active = false;
        requestRender();
      };
      const onControlChange = () => {
        requestRender();
      };
      controls.addEventListener('start', onControlStart);
      controls.addEventListener('change', onControlChange);

      // Interactive Raycasting on 3D Hardware Parts (Power Button, Side Latch, Nozzle)
      let downX = 0;
      let downY = 0;
      const onPointerDown = (e: PointerEvent) => {
        downX = e.clientX;
        downY = e.clientY;
      };
      const onPointerUp = (e: PointerEvent) => {
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return; // Was an orbit drag
        const rect = renderer.domElement.getBoundingClientRect();
        _rayPointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        _rayPointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        raycaster.setFromCamera(_rayPointer, camera);
        const hits = raycaster.intersectObjects(rig.interactables, false);
        if (hits.length === 0) return;

        const action = hits[0].object.userData?.action;
        if (action === 'cycleMode') {
          animRef.current.buttonPress = 1;
          propsRef.current.onDeviceButtonPress();
          requestRender();
        } else if (action === 'toggleDoor') {
          propsRef.current.onDeviceLatchClick();
        } else if (action === 'spray') {
          propsRef.current.onDeviceNozzleClick();
        }
      };

      renderer.domElement.addEventListener('pointerdown', onPointerDown);
      renderer.domElement.addEventListener('pointerup', onPointerUp);

      // WebGL Context Loss Safeguards
      const onContextLost = (e: Event) => {
        e.preventDefault();
        setContextLost(true);
      };
      const onContextRestored = () => {
        setContextLost(false);
        requestRender();
      };
      renderer.domElement.addEventListener('webglcontextlost', onContextLost);
      renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

      // Resize Observer for responsive desktop/mobile split panes
      const resizeObserver = new ResizeObserver(() => {
        if (disposed) return;
        const w = container.clientWidth;
        const h = container.clientHeight;
        if (w <= 0 || h <= 0) return;
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h);
        requestRender();
      });
      resizeObserver.observe(container);

      // Initial render
      requestRender();

      return () => {
        disposed = true;
        cancelAnimationFrame(frameId);
        window.clearTimeout(frameId);
        resizeObserver.disconnect();
        controls.removeEventListener('start', onControlStart);
        controls.removeEventListener('change', onControlChange);
        renderer.domElement.removeEventListener('pointerdown', onPointerDown);
        renderer.domElement.removeEventListener('pointerup', onPointerUp);
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
        controls.dispose();
        rig.dispose();
        mist.dispose();
        floorGeo.dispose();
        floorMat.dispose();
        shadowDiscGeo.dispose();
        shadowDiscMat.dispose();
        contactShadowTex.dispose();
        envTarget.dispose();
        renderer.dispose();
        rigRef.current = null;
        mistRef.current = null;
      };
    }, []);

    return (
      <div
        className="relative w-full h-full overflow-hidden select-none bg-[#CDD2D8]"
        data-testid="dispenser-canvas"
        data-door-open={String(props.doorOpen)}
        data-spraying={String(isSprayingVisually)}
        data-camera-preset={props.cameraPreset}
        data-powered-on={String(props.poweredOn)}
      >
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {contextLost && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#CDD2D8] p-6 text-center">
            <p className="font-display text-lg font-semibold text-[#181A1F]">
              Tampilan 3D WebGL Terhenti
            </p>
            <p className="mt-2 max-w-sm text-sm text-[#5A5D66]">
              Konteks grafis browser terputus sementara. Muat ulang halaman untuk menampilkan model
              3D AeroFresh kembali.
            </p>
          </div>
        )}
      </div>
    );
  },
);
