import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';

export interface ModelStats {
  meshCount: number;
  triangleCount: number;
  partCount: number;
}

export interface GlbExportResult {
  filename: string;
  byteSize: number;
  formattedSize: string;
  validGlbHeader: boolean;
  stats: ModelStats;
}

export function inspectModelStats(root: THREE.Object3D): ModelStats {
  let meshCount = 0;
  let triangleCount = 0;
  let partCount = 0;

  root.traverse((obj) => {
    partCount++;
    if ((obj as THREE.Mesh).isMesh) {
      meshCount++;
      const geo = (obj as THREE.Mesh).geometry;
      if (geo) {
        if (geo.index) {
          triangleCount += Math.floor(geo.index.count / 3);
        } else if (geo.attributes.position) {
          triangleCount += Math.floor(geo.attributes.position.count / 3);
        }
      }
    }
  });

  return { meshCount, triangleCount, partCount };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Exports the AeroFresh 3D Dispenser hierarchy into a standards-compliant binary `.glb` file
 * (glTF 2.0) and triggers an immediate file download.
 */
export async function exportDispenserToGlb(
  root: THREE.Object3D,
  poseLabel: 'closed' | 'open' | 'exploded' = 'closed',
): Promise<GlbExportResult> {
  const exporter = new GLTFExporter();
  const stats = inspectModelStats(root);

  const arrayBuffer = await new Promise<ArrayBuffer>((resolve, reject) => {
    exporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) {
          resolve(result);
        } else {
          const json = JSON.stringify(result);
          const encoded = new TextEncoder().encode(json);
          resolve(encoded.buffer);
        }
      },
      (err) => {
        reject(err instanceof Error ? err : new Error('Gagal mengekspor model GLB.'));
      },
      {
        binary: true,
        onlyVisible: true,
        includeCustomExtensions: false,
      },
    );
  });

  // Verify binary glTF 2.0 magic header ("glTF" = 0x46546C67 little-endian)
  const headerView = new DataView(arrayBuffer);
  const validGlbHeader = arrayBuffer.byteLength >= 12 && headerView.getUint32(0, true) === 0x46546c67;

  const filename = `aerofresh-smart-dispenser-${poseLabel}.glb`;
  const blob = new Blob([arrayBuffer], { type: 'model/gltf-binary' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  window.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 4000);

  return {
    filename,
    byteSize: arrayBuffer.byteLength,
    formattedSize: formatBytes(arrayBuffer.byteLength),
    validGlbHeader,
    stats,
  };
}
