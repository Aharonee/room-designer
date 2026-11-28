import { Edges, OrbitControls, PointerLockControls } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { instanceFootprint } from '@/core/placement/footprint';
import type { Instance, Project } from '@/core/model/schema';
import { usePlanGeometry, useProject } from '@/store/hooks';
import { useUiStore, type CameraMode } from '@/store/uiStore';
import { Icon } from '@/ui/Icon';
import { buildCeilingZones, buildFloors, buildWalls, colorMaterial } from './builders';
import { ClosetModel, FurnitureModel } from './models';

const MM = 0.001;
const wallMaterial = new THREE.MeshStandardMaterial({ color: '#f3f1ec', roughness: 0.95 });
const glassMaterial = new THREE.MeshStandardMaterial({
  color: '#a9c8e0',
  transparent: true,
  opacity: 0.35,
  roughness: 0.1,
});
const floorMaterial = new THREE.MeshStandardMaterial({ color: '#cdb497', roughness: 0.85 });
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
  const dollhouse = useUiStore((s) => s.dollhouse);
  const selection = useUiStore((s) => s.selection);
  const walls = useMemo(
    () => buildWalls(project.plan, geom, dollhouse ? 1200 : Infinity),
    [project.plan, geom, dollhouse],
  );
  const floors = useMemo(() => buildFloors(geom), [geom]);
  const bulkheads = useMemo(
    () => (dollhouse ? null : buildCeilingZones(project.plan, geom)),
    [project.plan, geom, dollhouse],
  );
  useEffect(() => () => bulkheads?.dispose(), [bulkheads]);
  useEffect(
    () => () => {
      walls.walls?.dispose();
      walls.glass?.dispose();
    },
    [walls],
  );
  useEffect(() => () => floors?.dispose(), [floors]);
  return (
    <group scale={MM}>
      {walls.walls && <mesh geometry={walls.walls} material={wallMaterial} castShadow receiveShadow />}
      {walls.glass && <mesh geometry={walls.glass} material={glassMaterial} />}
      {floors && <mesh geometry={floors} material={floorMaterial} receiveShadow />}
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
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(center.x, 1.6, center.z);
    const down = (e: KeyboardEvent) => keys.current.add(e.key.toLowerCase());
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase());
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [camera, center]);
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

function CameraRig({ mode, center, size }: { mode: CameraMode; center: THREE.Vector3; size: number }) {
  const { camera, size: viewport } = useThree();
  // Narrow (portrait) viewports need the camera further back to fit the plan horizontally.
  const fit = size * Math.max(1, 1.25 / (viewport.width / Math.max(1, viewport.height)));
  useEffect(() => {
    if (mode === 'orbit') camera.position.set(center.x + fit * 0.75, fit * 1.45, center.z + fit * 1.25);
    if (mode === 'top') camera.position.set(center.x, fit * 1.6, center.z + 0.001);
    camera.lookAt(center);
  }, [mode, camera, center, fit]);
  if (mode === 'walk') return <WalkControls center={center} />;
  return (
    <OrbitControls
      makeDefault
      target={center}
      maxPolarAngle={Math.PI / 2 - 0.02}
      enableRotate={mode !== 'top'}
      screenSpacePanning
    />
  );
}

export function Scene3D() {
  const project = useProject();
  const { cameraMode, dollhouse, set } = useUiStore();
  const b = planBounds(project);
  const center = useMemo(() => new THREE.Vector3(b.cx * MM, 0, b.cy * MM), [b.cx, b.cy]);
  const size = b.size * MM;
  return (
    <div className="scene-3d">
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ fov: 50, near: 0.05, far: 500 }}
        onPointerMissed={() => useUiStore.getState().select(null)}
      >
        <color attach="background" args={['#e9ecf0']} />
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
          <planeGeometry args={[size * 8, size * 8]} />
        </mesh>
        <RoomContents />
        <CameraRig mode={cameraMode} center={center} size={size} />
      </Canvas>
      <div className="view3d-controls">
        {(
          [
            ['orbit', 'orbit', 'Orbit'],
            ['top', 'top', 'Top view'],
            ['walk', 'walk', 'Walk (click to look, WASD to move, Esc to exit)'],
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
          onClick={() => set({ dollhouse: !dollhouse })}
        >
          <Icon name="expand" />
        </button>
      </div>
      {cameraMode === 'walk' && (
        <div className="plan-hint">
          Click the view to look around · WASD to move · Shift to run · Esc to release
        </div>
      )}
    </div>
  );
}
