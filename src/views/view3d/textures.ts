/** Procedural canvas textures and PBR floor materials cached by finish id. */
import * as THREE from 'three';
import { getFloorFinish, type FloorFinish } from '@/core/plan/finishes';

const floorMatCache = new Map<string, THREE.MeshStandardMaterial>();

function makeFloorTexture(f: FloorFinish): THREE.CanvasTexture | null {
  if (typeof document === 'undefined' || f.pattern === 'solid') return null;
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = f.color3d;
  ctx.fillRect(0, 0, size, size);

  if (f.pattern === 'plank') {
    const rows = 4;
    const rh = size / rows;
    ctx.strokeStyle = f.accent3d;
    ctx.lineWidth = 2;
    for (let i = 0; i < rows; i++) {
      const y = i * rh;
      // Subtle variation per plank row.
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)';
      ctx.fillRect(0, y, size, rh);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(size, y);
      const jointX = ((i * 97 + 48) % size);
      ctx.moveTo(jointX, y);
      ctx.lineTo(jointX, y + rh);
      ctx.stroke();
    }
  } else if (f.pattern === 'tile') {
    const cells = 2; // 2 tiles per 1 m UV repeat -> 50 cm tiles
    const cw = size / cells;
    ctx.strokeStyle = f.accent3d;
    ctx.lineWidth = 3;
    for (let i = 0; i < cells; i++) {
      for (let j = 0; j < cells; j++) {
        ctx.fillStyle = (i + j) % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.03)';
        ctx.fillRect(i * cw, j * cw, cw, cw);
      }
      ctx.beginPath();
      ctx.moveTo(i * cw, 0);
      ctx.lineTo(i * cw, size);
      ctx.moveTo(0, i * cw);
      ctx.lineTo(size, i * cw);
      ctx.stroke();
    }
  } else if (f.pattern === 'carpet') {
    ctx.fillStyle = f.accent3d;
    ctx.globalAlpha = 0.16;
    for (let y = 0; y < size; y += 4) {
      for (let x = (y % 8 === 0 ? 0 : 2); x < size; x += 4) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function getFloorMaterial(finishId?: string): THREE.MeshStandardMaterial {
  const f = getFloorFinish(finishId);
  let mat = floorMatCache.get(f.id);
  if (!mat) {
    const map = makeFloorTexture(f);
    mat = new THREE.MeshStandardMaterial({
      color: map ? '#ffffff' : f.color3d,
      map: map ?? null,
      roughness: f.roughness,
      metalness: 0.02,
    });
    floorMatCache.set(f.id, mat);
  }
  return mat;
}
