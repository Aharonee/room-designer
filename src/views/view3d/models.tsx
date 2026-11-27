/** 3D models for closets and furniture, shared by the room view and the closet designer preview. */
import { useMemo } from 'react';
import * as THREE from 'three';
import type { ClosetBuild } from '@/core/closet/generate';
import type { Panel } from '@/core/closet/types';
import { getFurnitureType } from '@/core/furniture/catalog';
import { resolveParams } from '@/core/params';
import type { Solid } from '@/core/solids';
import type { FurnitureInstance, Material } from '@/core/model/schema';
import { colorMaterial } from './builders';

const unitBox = new THREE.BoxGeometry(1, 1, 1);
const unitCyl = new THREE.CylinderGeometry(1, 1, 1, 16);
const metal = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.35, metalness: 0.6 });

export function SolidMesh({ s, color }: { s: Solid; color: string }) {
  if (s.shape === 'box') {
    const [x, y, z] = s.min;
    const [w, h, d] = s.size;
    return (
      <mesh
        geometry={unitBox}
        material={colorMaterial(s.color ?? color)}
        position={[x + w / 2, y + h / 2, z + d / 2]}
        scale={[w, h, d]}
        castShadow
        receiveShadow
      />
    );
  }
  const from = new THREE.Vector3(...s.from);
  const to = new THREE.Vector3(...s.to);
  const len = from.distanceTo(to);
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    to.clone().sub(from).normalize(),
  );
  const isHw = s.tag === 'rod' || s.tag === 'handle' || s.tag === 'door-handle';
  return (
    <mesh
      geometry={unitCyl}
      material={isHw ? metal : colorMaterial(s.color ?? color)}
      position={from.clone().add(to).multiplyScalar(0.5)}
      quaternion={q}
      scale={[s.radius, len, s.radius]}
      castShadow
    />
  );
}

function PanelMesh({
  p,
  materials,
  open,
  attached,
}: {
  p: Panel;
  materials: Record<string, Material>;
  open: number;
  attached: Solid[];
}) {
  const color = materials[p.material]?.color ?? '#dddddd';
  const { x, y, z, w, h, d } = p.box;
  const isFront = p.role === 'door' || p.role === 'drawer-front';
  const body = (
    <>
      <mesh
        geometry={unitBox}
        material={colorMaterial(color, isFront ? 0.6 : 0.8)}
        position={[x + w / 2, y + h / 2, z + d / 2]}
        scale={[w, h, d]}
        castShadow
        receiveShadow
      />
      {attached.map((s, i) => (
        <SolidMesh key={i} s={s} color="#999" />
      ))}
    </>
  );
  if (p.role !== 'door' || !p.hinge || open <= 0) return body;
  // Swing outward around the hinge edge on the door's front face; the door and everything
  // attached to it (handles) keep closet coordinates inside the pivot group.
  const hx = p.hinge === 'left' ? x : x + w;
  const hz = z + d;
  const sign = p.hinge === 'left' ? -1 : 1;
  return (
    <group position={[hx, 0, hz]} rotation={[0, sign * open * (Math.PI / 2) * 0.95, 0]}>
      <group position={[-hx, 0, -hz]}>{body}</group>
    </group>
  );
}

/** Closet in its local frame (origin back-left-bottom, z toward the front). */
export function ClosetModel({
  build,
  materials,
  showFronts = true,
  openDoors = 0,
}: {
  build: ClosetBuild;
  materials: Record<string, Material>;
  showFronts?: boolean;
  openDoors?: number;
}) {
  const panels = showFronts ? build.panels : build.panels.filter((p) => p.role !== 'door');
  const visible = new Set(panels.map((p) => p.id));
  // Solids attached to a panel are drawn with it (and hidden with it).
  const byPanel = new Map<string, Solid[]>();
  const loose: Solid[] = [];
  for (const s of build.solids) {
    if (s.attach) {
      if (!visible.has(s.attach)) continue;
      byPanel.set(s.attach, [...(byPanel.get(s.attach) ?? []), s]);
    } else loose.push(s);
  }
  return (
    <group>
      {panels.map((p) => (
        <PanelMesh
          key={p.id}
          p={p}
          materials={materials}
          open={openDoors}
          attached={byPanel.get(p.id) ?? []}
        />
      ))}
      {loose.map((s, i) => (
        <SolidMesh key={i} s={s} color="#999" />
      ))}
    </group>
  );
}

export function FurnitureModel({ inst }: { inst: FurnitureInstance }) {
  const solids = useMemo(() => {
    const t = getFurnitureType(inst.type);
    return t ? t.build(resolveParams(t.params, inst.params), inst.color) : [];
  }, [inst.type, inst.params, inst.color]);
  return (
    <group>
      {solids.map((s, i) => (
        <SolidMesh key={i} s={s} color={inst.color} />
      ))}
    </group>
  );
}
