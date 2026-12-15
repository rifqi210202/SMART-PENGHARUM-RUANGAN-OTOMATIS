import * as THREE from 'three';
import { ScentProfile } from '../logic/dispenserState';

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Subtle matte ABS micro-pebble grain bump texture (tileable grayscale).
 */
export function createPlasticBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Deterministic pseudo-random fine sandblasted ABS texture
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < data.length; i += 4) {
    const v = Math.floor(118 + rand() * 24);
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, false, maxAnisotropy, 6, 6);
}

/**
 * Brushed satin metal directional hairline bump texture.
 */
export function createBrushedMetalBumpTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, w, h);

  let seed = 4242;
  const rand = () => {
    seed = (seed * 48271) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let y = 0; y < h; y++) {
    const lum = Math.floor(110 + rand() * 36);
    ctx.fillStyle = `rgb(${lum},${lum},${lum})`;
    ctx.fillRect(0, y, w, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, false, maxAnisotropy, 3, 2);
}

/**
 * Top slanted control panel graphic matching Image 5:
 * Left: 10 min / 20 min / 40 min / Boost
 * Right: Power icon + label, Refill label
 * Bottom-center: recessed circular power symbol
 */
export function createTopPanelTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 768;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Warm pearl off-white background matching ABS housing
  ctx.fillStyle = '#EDEAE2';
  ctx.fillRect(0, 0, w, h);

  // Subtle recessed inner oval groove line
  ctx.save();
  ctx.strokeStyle = 'rgba(130, 124, 114, 0.38)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(62, 54, w - 124, h - 108, 230);
  ctx.stroke();
  ctx.restore();

  // Left labels: 10 min, 20 min, 40 min, Boost
  const leftLabels = ['10 min', '20 min', '40 min', 'Boost'];
  const startY = 232;
  const stepY = 74;
  ctx.fillStyle = '#55534E';
  ctx.font = '500 34px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';

  leftLabels.forEach((label, idx) => {
    const y = startY + idx * stepY;
    // Recessed bezel shadow ring around LED lens hole
    ctx.beginPath();
    ctx.arc(178, y, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#C9C5BC';
    ctx.fill();
    ctx.strokeStyle = 'rgba(90,85,78,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#52504B';
    ctx.fillText(label, 210, y + 1);
  });

  // Right column: Power icon + "Power"
  const rightX = 545;
  ctx.save();
  ctx.strokeStyle = '#62605A';
  ctx.lineWidth = 4.5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(rightX, 246, 17, -Math.PI * 0.25, Math.PI * 1.25, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(rightX, 224);
  ctx.lineTo(rightX, 245);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#52504B';
  ctx.font = '500 33px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Power', rightX, 298);

  // Right column: Refill LED socket + "Refill"
  ctx.beginPath();
  ctx.arc(rightX, 412, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#C9C5BC';
  ctx.fill();
  ctx.strokeStyle = 'rgba(90,85,78,0.35)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#52504B';
  ctx.fillText('Refill', rightX, 464);

  // Center-bottom circular power button ring (physical button mesh sits right over this)
  ctx.beginPath();
  ctx.arc(w / 2, 548, 56, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(120, 115, 105, 0.45)';
  ctx.lineWidth = 4;
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Tactile circular Power button cap texture with engraved power icon.
 */
export function createPowerButtonTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#ECE9E1';
  ctx.fillRect(0, 0, size, size);

  // Subtle concentric depression shading
  const grad = ctx.createRadialGradient(size / 2, size / 2, 18, size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#E5E1D8');
  grad.addColorStop(0.8, '#EFECE5');
  grad.addColorStop(1, '#DCD8CE');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Power symbol
  ctx.strokeStyle = '#6E6B64';
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2 + 6, 46, -Math.PI * 0.28, Math.PI * 1.28, false);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(size / 2, size / 2 - 52);
  ctx.lineTo(size / 2, size / 2 + 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Front lower branding decal ("AEROFRESH / AUTOMATIC REFILLABLE DISPENSER") matching Image 7.
 */
export function createFrontLogoTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 1024;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);

  ctx.fillStyle = '#7A7872';
  ctx.font = '600 94px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AEROFRESH', w / 2, 102);

  ctx.fillStyle = '#8C8982';
  ctx.font = '500 28px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.fillText('AUTOMATIC REFILLABLE DISPENSER', w / 2, 174);

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Rear embossed regulatory spec plate matching Image 6.
 */
export function createBackSpecPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 220;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E8E5DC';
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(135, 130, 120, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(8, 8, w - 16, h - 16, 18);
  ctx.stroke();

  ctx.fillStyle = '#9D988E';
  ctx.font = '500 18px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Model: AEROFRESH AF-300 SMART', 28, 46);
  ctx.fillText('Input: 3.0V DC (2 x 1.5V AA Alkaline)', 28, 76);
  ctx.fillText('Connectivity: BLE 5.2 / Smart App Sync', 28, 106);
  ctx.fillText('Spray Capacity: 2400 Metered Bursts', 28, 136);

  ctx.font = '500 17px "DM Sans", sans-serif';
  ctx.fillText('Designed for Indoor Use', 28, 184);

  // Embossed CE mark
  ctx.font = '700 44px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#A8A39A';
  ctx.fillText('CE', 330, 186);

  // Embossed WEEE bin icon
  ctx.strokeStyle = '#A8A39A';
  ctx.lineWidth = 3;
  ctx.strokeRect(422, 144, 34, 40);
  ctx.beginPath();
  ctx.moveTo(416, 144);
  ctx.lineTo(462, 144);
  ctx.moveTo(415, 142);
  ctx.lineTo(464, 188);
  ctx.moveTo(464, 142);
  ctx.lineTo(415, 188);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Bottom base embossed markings matching Image 3 (arrows, CE, WEEE, house, model info).
 */
export function createBottomPlateTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 768;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#E8E4DC';
  ctx.fillRect(0, 0, w, h);

  // Sliding cover panel outline
  ctx.strokeStyle = 'rgba(135, 130, 120, 0.55)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.roundRect(54, 336, w - 108, 224, 18);
  ctx.stroke();

  // Left & Right embossed arrows
  ctx.strokeStyle = '#ABA69C';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left arrow
  ctx.beginPath();
  ctx.moveTo(118, 392);
  ctx.lineTo(74, 392);
  ctx.moveTo(88, 380);
  ctx.lineTo(74, 392);
  ctx.lineTo(88, 404);
  ctx.stroke();

  // Right arrow
  ctx.beginPath();
  ctx.moveTo(394, 392);
  ctx.lineTo(438, 392);
  ctx.moveTo(424, 380);
  ctx.lineTo(438, 392);
  ctx.lineTo(424, 404);
  ctx.stroke();

  // Embossed spec text inside lower cover
  ctx.fillStyle = '#A8A39A';
  ctx.font = '500 17px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('Model No: AEROFRESH AF-300', 82, 444);
  ctx.fillText('Automatic Refillable Dispenser', 82, 470);
  ctx.fillText('Smart BLE / 3.0V DC (2xAA)', 82, 496);
  ctx.fillText('Certified Indoor Appliance', 82, 522);

  // Down chevron indicator above bottom latch
  ctx.beginPath();
  ctx.moveTo(238, 534);
  ctx.lineTo(274, 534);
  ctx.lineTo(256, 552);
  ctx.closePath();
  ctx.stroke();

  // Up arrow right of bottom latch
  ctx.beginPath();
  ctx.moveTo(324, 622);
  ctx.lineTo(324, 582);
  ctx.moveTo(314, 594);
  ctx.lineTo(324, 582);
  ctx.lineTo(334, 594);
  ctx.stroke();

  // Bottom CE + WEEE bin + Indoor House icon (matching Image 3)
  ctx.font = '700 42px "Plus Jakarta Sans", sans-serif';
  ctx.fillStyle = '#ABA69C';
  ctx.fillText('CE', 150, 694);

  // WEEE bin
  ctx.strokeStyle = '#ABA69C';
  ctx.lineWidth = 3;
  ctx.strokeRect(242, 662, 28, 34);
  ctx.beginPath();
  ctx.moveTo(236, 660);
  ctx.lineTo(276, 698);
  ctx.moveTo(276, 660);
  ctx.lineTo(236, 698);
  ctx.stroke();

  // Indoor house icon
  ctx.beginPath();
  ctx.moveTo(306, 680);
  ctx.lineTo(326, 660);
  ctx.lineTo(346, 680);
  ctx.lineTo(340, 680);
  ctx.lineTo(340, 698);
  ctx.lineTo(312, 698);
  ctx.lineTo(312, 680);
  ctx.closePath();
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Copper-top + black jacket AA Alkaline battery wrap matching Image 1.
 */
export function createBatteryWrapTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Top 33% copper metallic band (corresponds to + end of cylinder)
  const copperGrad = ctx.createLinearGradient(0, 0, w, 0);
  copperGrad.addColorStop(0, '#B9784E');
  copperGrad.addColorStop(0.25, '#DF9F73');
  copperGrad.addColorStop(0.5, '#C48054');
  copperGrad.addColorStop(0.75, '#E4A57B');
  copperGrad.addColorStop(1, '#B9784E');
  ctx.fillStyle = copperGrad;
  ctx.fillRect(0, 0, w, Math.floor(h * 0.34));

  // Thin gold hairline border
  ctx.fillStyle = '#E8BE96';
  ctx.fillRect(0, Math.floor(h * 0.34), w, 6);

  // Lower 66% glossy black jacket
  ctx.fillStyle = '#18181A';
  ctx.fillRect(0, Math.floor(h * 0.34) + 6, w, h);

  // Draw + and - symbols at two sides so always visible from front view
  [128, 384].forEach((cx) => {
    ctx.fillStyle = '#2B1B11';
    ctx.font = '700 68px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('+', cx, h * 0.17);

    ctx.fillStyle = '#D5D2CC';
    ctx.font = '700 68px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('−', cx, h * 0.85);

    ctx.fillStyle = '#948A7E';
    ctx.font = '600 22px "Plus Jakarta Sans", sans-serif';
    ctx.fillText('ALKALINE AA 1.5V', cx, h * 0.56);
  });

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Refillable aerosol canister satin white wrap with subtle "SCENT REFILL" embossing matching Image 1.
 */
export function createCanisterLabelTexture(
  scent: ScentProfile,
  maxAnisotropy: number,
): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#F3F2EF';
  ctx.fillRect(0, 0, w, h);

  // Subtle pastel botanical accent band near bottom of canister
  ctx.fillStyle = scent.canisterAccent;
  ctx.fillRect(0, h - 68, w, 34);

  // Front-facing text (cylinder UV front seam is near u = 0.5 / 0.25 depending on rotation)
  [w * 0.25, w * 0.75].forEach((cx) => {
    ctx.fillStyle = '#D2CFC8';
    ctx.font = '600 36px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('SCENT REFILL', cx, h * 0.52);

    ctx.fillStyle = '#AEAAA2';
    ctx.font = '500 20px "DM Sans", sans-serif';
    ctx.fillText(`${scent.labelSubtitle} · 250 mL`, cx, h * 0.62);
  });

  const tex = new THREE.CanvasTexture(canvas);
  return configureTexture(tex, true, maxAnisotropy);
}

/**
 * Soft multi-layered cloud puff alpha sprite for realistic volumetric mist/vapor plume.
 */
export function createMistPuffTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // Layered offset radial gradients to create organic wispy vapor cloud silhouette
  const blobs = [
    { x: 64, y: 64, r: 58, a: 0.42 },
    { x: 52, y: 58, r: 38, a: 0.28 },
    { x: 76, y: 60, r: 36, a: 0.26 },
    { x: 62, y: 74, r: 34, a: 0.22 },
  ];

  blobs.forEach((b) => {
    const g = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, `rgba(255, 255, 255, ${b.a})`);
    g.addColorStop(0.42, `rgba(248, 252, 255, ${b.a * 0.55})`);
    g.addColorStop(0.75, `rgba(240, 248, 252, ${b.a * 0.14})`);
    g.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Soft elliptical floor contact shadow texture.
 */
export function createContactShadowTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(size / 2, size / 2, 16, size / 2, size / 2, size / 2);
  grad.addColorStop(0, 'rgba(24, 26, 31, 0.34)');
  grad.addColorStop(0.45, 'rgba(24, 26, 31, 0.16)');
  grad.addColorStop(0.78, 'rgba(24, 26, 31, 0.04)');
  grad.addColorStop(1, 'rgba(24, 26, 31, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
