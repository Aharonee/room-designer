import { Bounds, OrbitControls } from '@react-three/drei';
import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { ClosetBuild } from '@/core/closet/generate';
import type { ClosetDef, Material } from '@/core/model/schema';
import { ClosetModel } from '../view3d/models';

const highlight = new THREE.MeshBasicMaterial({
  color: '#3b6fd8',
  transparent: true,
  opacity: 0.18,
  depthWrite: false,
});

export function ClosetPreview3D({
  def,
  build,
  materials,
  showFronts,
  open,
  selectedSection,
}: {
  def: ClosetDef;
  build: ClosetBuild;
  materials: Record<string, Material>;
  showFronts: boolean;
  open: number;
  selectedSection: string | null;
}) {
  const W = def.width / 1000;
  const H = def.height / 1000;
  const D = build.totalDepth / 1000;
  const sel = selectedSection ? build.sections[selectedSection]?.box : undefined;
  const dist = Math.max(W, H) * 1.6 + 1;
  return (
    <Canvas
      shadows="percentage"
      dpr={[1, 2]}
      camera={{ fov: 40, position: [W * 0.6 + dist * 0.35, H * 0.65, D + dist], near: 0.05, far: 100 }}
    >
      <color attach="background" args={['#eef0f3']} />
      <hemisphereLight args={['#ffffff', '#a59c8c', 1.5]} />
      <ambientLight intensity={0.4} />
      <directionalLight castShadow position={[2, 4, 3]} intensity={1.2} shadow-mapSize={[1024, 1024]} />
      {/* Re-fit the camera whenever the closet's outer size changes. */}
      <Bounds key={`${W}x${H}x${D}`} fit observe margin={1.15}>
        <group scale={0.001} position={[-W / 2, 0, -D / 2]}>
          <ClosetModel build={build} materials={materials} showFronts={showFronts} openDoors={open} />
        </group>
      </Bounds>
      {sel && (
        <group scale={0.001} position={[-W / 2, 0, -D / 2]}>
          <mesh
            material={highlight}
            position={[sel.x + sel.w / 2, sel.y + sel.h / 2, sel.z + sel.d / 2]}
            scale={[sel.w, sel.h, sel.d]}
          >
            <boxGeometry />
          </mesh>
        </group>
      )}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[Math.max(W, D) * 1.5 + 0.5, 48]} />
        <meshStandardMaterial color="#dcdfe3" roughness={1} />
      </mesh>
      <OrbitControls makeDefault target={[0, H / 2, 0]} maxPolarAngle={Math.PI / 2 - 0.02} />
    </Canvas>
  );
}
