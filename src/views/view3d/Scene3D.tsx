import { Edges, OrbitControls, PointerLockControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { type ComponentRef, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { pointInPolygon, scale } from '@/core/math/vec';
import type { Instance, Project } from '@/core/model/schema';
import { instanceFootprint } from '@/core/placement/footprint';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { useUiStore, type CameraMode } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { buildCeilingZones, buildFloors, buildWalls, colorMaterial } from './builders';
import { ClosetModel, FurnitureModel } from './models';
import { getFloorMaterial } from './textures';

const MM = 0.001;
const frameMaterial = new THREE.MeshStandardMaterial({ color: '#edeae2', roughness: 0.65 });
const doorLeafMaterial = new THREE.MeshStandardMaterial({ color: '#e5dfd4', roughness: 0.55 });
const handleMaterial = new THREE.MeshStandardMaterial({ color: '#8e9399', roughness: 0.3, metalness: 0.75 });
const glassMaterial = new THREE.MeshStandardMaterial({
  color: '#a9c8e0',
  transparent: true,
  opacity: 0.35,
  roughness: 0.1,
});
/** Lowered ceilings, see-through so the room below stays visible from above. */
const bulkheadMaterial = new THREE.MeshStandardMaterial({
  color: '#ece6f5',
  transparent: true,
  opacity: 0.55,
  roughness: 0.9,
  depthWrite: false,
});
const hiddenMaterial = new THREE.MeshBasicMaterial({ visible: false });

function planBounds(project: Project) {
  const ns = Object.values(project.plan.nodes);
  if (!ns.length) return { cx: 0, cy: 0, size: 6000 };
  const xs = ns.map((n) => n.x);
  const ys = ns.map((n) => n.y);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, size: Math.max(x1 - x0, y1 - y0, 3000) };
}

function InstanceObject({
  project,
  inst,
  selected,
}: {
  project: Project;
  inst: Instance;
  selected: boolean;
}) {
  const fp = instanceFootprint(project, inst);
  const select = useUiStore((s) => s.select);
  if (!fp) return null;
  return (
    <group
      position={[inst.x, 0, inst.y]}
      rotation={[0, -inst.rotation, 0]}
      onClick={(e) => {
        e.stopPropagation();
        select({ kind: 'instance', id: inst.id });
      }}
    >
      {inst.kind === 'closet' && fp.build ? (
        <group position={[-fp.w / 2, 0, -fp.d / 2]}>
          <ClosetModel build={fp.build} materials={project.materials} />
        </group>
      ) : inst.kind === 'furniture' ? (
        <FurnitureModel inst={inst} />
      ) : null}
      {selected && (
        <mesh
          material={hiddenMaterial}
          position={[0, (fp.bottom + fp.h) / 2, 0]}
          scale={[fp.w + 10, fp.h - fp.bottom + 10, fp.d + 10]}
        >
          <boxGeometry />
          <Edges color="#3b6fd8" lineWidth={2} />
        </mesh>
      )}
    </group>
  );
}

function RoomContents() {
  const project = useProject();
  const geom = usePlanGeometry();
  const { dollhouse, autoCutaway, cameraMode, selection, select } = useUiStore();
  const { camera } = useThree();
  const [loweredWalls, setLoweredWalls] = useState<Set<string>>(() => new Set());
  const loweredKey = useRef('');
  const frameSkip = useRef(0);

  // Dynamically lower exterior walls facing the camera when Auto-cutaway is enabled.
  useFrame(() => {
    if (!autoCutaway || dollhouse || cameraMode === 'walk' || cameraMode === 'top') {
      if (loweredKey.current) {
        loweredKey.current = '';
        setLoweredWalls(new Set());
      }
      return;
    }
    if (frameSkip.current++ % 4 !== 0) return;
    const camX = camera.position.x / MM;
    const camZ = camera.position.z / MM;
    const next: string[] = [];
    for (const g of Object.values(geom.walls)) {
      const hasLeft = !!g.leftRoom;
      const hasRight = !!g.rightRoom;
      if (hasLeft === hasRight) continue; // Interior or freestanding wall
      const outward = hasLeft ? scale(g.normal, -1) : g.normal;
      const mx = (g.a.x + g.b.x) / 2;
      const mz = (g.a.y + g.b.y) / 2;
      const vx = camX - mx;
      const vz = camZ - mz;
      const len = Math.hypot(vx, vz) || 1;
      if ((vx * outward.x + vz * outward.y) / len > 0.3) next.push(g.id);
    }
    next.sort();
    const key = next.join(',');
    if (key !== loweredKey.current) {
      loweredKey.current = key;
      setLoweredWalls(new Set(next));
    }
  });

  const walls = useMemo(
    () => buildWalls(project.plan, geom, dollhouse ? 1200 : Infinity, loweredWalls),
    [project.plan, geom, dollhouse, loweredWalls],
  );
  const floors = useMemo(() => buildFloors(project.plan, geom), [project.plan, geom]);
  const bulkheads = useMemo(
    () => (dollhouse ? null : buildCeilingZones(project.plan, geom)),
    [project.plan, geom, dollhouse],
  );
  useEffect(() => () => bulkheads?.dispose(), [bulkheads]);
  useEffect(
    () => () => {
      walls.wallGroups.forEach((wg) => wg.geometry.dispose());
      walls.frames?.dispose();
      walls.doors?.dispose();
      walls.handles?.dispose();
      walls.glass?.dispose();
    },
    [walls],
  );
  useEffect(() => () => floors.forEach((f) => f.geometry.dispose()), [floors]);

  return (
    <group scale={MM}>
      {walls.wallGroups.map((wg) => (
        <mesh
          key={wg.color}
          geometry={wg.geometry}
          material={colorMaterial(wg.color, 0.92)}
          castShadow
          receiveShadow
        />
      ))}
      {walls.frames && <mesh geometry={walls.frames} material={frameMaterial} castShadow receiveShadow />}
      {walls.doors && <mesh geometry={walls.doors} material={doorLeafMaterial} castShadow receiveShadow />}
      {walls.handles && <mesh geometry={walls.handles} material={handleMaterial} />}
      {walls.glass && <mesh geometry={walls.glass} material={glassMaterial} />}
      {floors.map((f) => (
        <mesh
          key={f.finishId}
          geometry={f.geometry}
          material={getFloorMaterial(f.finishId)}
          receiveShadow
          onClick={(e) => {
            e.stopPropagation();
            const pt = { x: e.point.x / MM, y: e.point.z / MM };
            const hit = geom.rooms.find((r) => pointInPolygon(pt, r.polygon));
            if (hit) select({ kind: 'room', key: hit.key });
          }}
        />
      ))}
      {bulkheads && <mesh geometry={bulkheads} material={bulkheadMaterial} />}
      {Object.values(project.instances).map((inst) => (
        <InstanceObject
          key={inst.id}
          project={project}
          inst={inst}
          selected={selection?.kind === 'instance' && selection.id === inst.id}
        />
      ))}
    </group>
  );
}

function WalkControls({ center }: { center: THREE.Vector3 }) {
  const keys = useRef(new Set<string>());
  const { camera, gl } = useThree();
  useEffect(() => {
    camera.position.set(center.x, 1.6, center.z);
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    const blur = () => keys.current.clear();
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const el = gl.domElement;
    const pDown = (e: PointerEvent) => {
      if (document.pointerLockElement === el) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const pMove = (e: PointerEvent) => {
      if (!dragging || document.pointerLockElement === el) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      lastX = e.clientX;
      lastY = e.clientY;
      const euler = new THREE.Euler(0, 0, 0, 'YXZ').setFromQuaternion(camera.quaternion);
      euler.y -= dx * 0.003;
      euler.x = Math.max(-Math.PI / 2.2, Math.min(Math.PI / 2.2, euler.x - dy * 0.003));
      camera.quaternion.setFromEuler(euler);
    };
    const pUp = () => {
      dragging = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    el.addEventListener('pointerdown', pDown);
    window.addEventListener('pointermove', pMove);
    window.addEventListener('pointerup', pUp);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      el.removeEventListener('pointerdown', pDown);
      window.removeEventListener('pointermove', pMove);
      window.removeEventListener('pointerup', pUp);
    };
  }, [camera, center, gl.domElement]);
  useFrame((_, dt) => {
    const k = keys.current;
    const speed = (k.has('shift') ? 3 : 1.4) * dt;
    const fwd = new THREE.Vector3();
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    const right = new THREE.Vector3().crossVectors(fwd, camera.up).normalize();
    if (k.has('w') || k.has('arrowup')) camera.position.addScaledVector(fwd, speed);
    if (k.has('s') || k.has('arrowdown')) camera.position.addScaledVector(fwd, -speed);
    if (k.has('d') || k.has('arrowright')) camera.position.addScaledVector(right, speed);
    if (k.has('a') || k.has('arrowleft')) camera.position.addScaledVector(right, -speed);
    camera.position.y = 1.6;
  });
  return <PointerLockControls />;
}

function CameraRig({
  mode,
  center,
  size,
  projectId,
  resetNonce,
}: {
  mode: CameraMode;
  center: THREE.Vector3;
  size: number;
  projectId: string;
  resetNonce: number;
}) {
  const { camera, size: viewport } = useThree();
  const controlsRef = useRef<ComponentRef<typeof OrbitControls>>(null);
  const lastTrigger = useRef({ mode: '' as string, projectId: '', resetNonce: -1 });
  // Narrow (portrait) viewports need the camera further back to fit the plan horizontally.
  const fit = size * Math.max(1, 1.25 / (viewport.width / Math.max(1, viewport.height)));
  useEffect(() => {
    const t = lastTrigger.current;
    if (t.mode === mode && t.projectId === projectId && t.resetNonce === resetNonce) return;
    lastTrigger.current = { mode, projectId, resetNonce };
    if (mode === 'orbit') camera.position.set(center.x + fit * 0.6, fit * 1.05, center.z + fit * 0.95);
    if (mode === 'top') camera.position.set(center.x, fit * 1.6, center.z + 0.001);
    camera.lookAt(center);
    if (controlsRef.current) {
      controlsRef.current.target.copy(center);
      controlsRef.current.update();
    }
  }, [mode, projectId, resetNonce, camera, center, fit]);
  if (mode === 'walk') return <WalkControls center={center} />;
  return (
    <OrbitControls
      ref={controlsRef}
      makeDefault
      maxPolarAngle={Math.PI / 2 - 0.02}
      enableRotate={mode !== 'top'}
      screenSpacePanning
    />
  );
}

export function Scene3D() {
  const project = useProject();
  const { cameraMode, dollhouse, autoCutaway, cameraResetNonce, set } = useUiStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const b = planBounds(project);
  const center = useMemo(() => new THREE.Vector3(b.cx * MM, 0, b.cy * MM), [b.cx, b.cy]);
  const size = b.size * MM;

  const savePng = () => {
    const canvas = containerRef.current?.querySelector('canvas');
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `${project.name.replace(/\W+/g, '-').toLowerCase() || 'room'}-3d.png`;
    a.click();
  };

  return (
    <div className="scene-3d" ref={containerRef}>
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        gl={{ preserveDrawingBuffer: true }}
        camera={{ fov: 50, near: 0.05, far: 500 }}
        onPointerMissed={() => useUiStore.getState().select(null)}
      >
        <color attach="background" args={['#e9ecf0']} />
        <fog attach="fog" args={['#e9ecf0', size * 3.5, size * 16]} />
        <hemisphereLight args={['#ffffff', '#a89f90', 1.5]} />
        <ambientLight intensity={0.35} />
        <directionalLight
          castShadow
          position={[center.x + size * 0.5, size * 3, center.z + size * 0.8]}
          intensity={1.3}
          shadow-mapSize={[2048, 2048]}
          shadow-camera-left={-size * 1.5}
          shadow-camera-right={size * 1.5}
          shadow-camera-top={size * 1.5}
          shadow-camera-bottom={-size * 1.5}
          shadow-bias={-0.0005}
        />
        <mesh
          rotation={[-Math.PI / 2, 0, 0]}
          position={[center.x, -0.021, center.z]}
          receiveShadow
          material={colorMaterial('#dfe2e6', 1)}
        >
          <planeGeometry args={[size * 40, size * 40]} />
        </mesh>
        <RoomContents />
        <CameraRig
          mode={cameraMode}
          center={center}
          size={size}
          projectId={project.id}
          resetNonce={cameraResetNonce}
        />
      </Canvas>
      <div className="view3d-controls">
        {(
          [
            ['orbit', 'orbit', 'Orbit'],
            ['top', 'top', 'Top view'],
            ['walk', 'walk', 'Walk (click or drag to look, WASD to move, Esc to exit)'],
          ] as const
        ).map(([m, icon, title]) => (
          <button
            key={m}
            className={`icon-btn ${cameraMode === m ? 'on' : ''}`}
            title={title}
            onClick={() => set({ cameraMode: m })}
          >
            <Icon name={icon} />
          </button>
        ))}
        <span className="sep" />
        <button
          className={`icon-btn ${dollhouse ? 'on' : ''}`}
          title="Cut walls (dollhouse)"
          aria-pressed={dollhouse}
          onClick={() => set({ dollhouse: !dollhouse })}
        >
          <Icon name="expand" />
        </button>
        <button
          className={`icon-btn ${autoCutaway ? 'on' : ''}`}
          title="Smart cutaway (lower front-facing exterior walls)"
          aria-pressed={autoCutaway}
          onClick={() => set({ autoCutaway: !autoCutaway })}
        >
          <Icon name="eye" />
        </button>
        <span className="sep" />
        <button
          className="icon-btn"
          title="Reset camera view"
          onClick={() => set({ cameraResetNonce: cameraResetNonce + 1 })}
        >
          <Icon name="fit" />
        </button>
        <button className="icon-btn" title="Save 3D view as PNG" onClick={savePng}>
          <Icon name="image" />
        </button>
      </div>
      {cameraMode === 'walk' && (
        <div className="plan-hint">
          Click or drag to look around · WASD to move · Shift to run · Esc to release
        </div>
      )}
    </div>
  );
}
