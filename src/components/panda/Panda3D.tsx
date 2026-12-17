'use client';

import { useMemo, useRef, type MutableRefObject } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';

export type PandaMood = 'idle' | 'thinking' | 'talking' | 'listening';

/** Mutable signals the chat UI writes to and the 3D scene reads every frame. */
export interface PandaSignals {
  mood: PandaMood;
  /** 0..1 spike set on each spoken word; decays in the render loop. */
  speechPulse: number;
  /** Timestamp (seconds, performance.now()/1000) until which the panda waves. */
  waveUntil: number;
}

export function createPandaSignals(): PandaSignals {
  return { mood: 'idle', speechPulse: 0, waveUntil: 0 };
}

const FUR_WHITE = '#f3efe6';
const FUR_BLACK = '#17171b';
const NOSE = '#0b0b0d';
const MOUTH = '#4a1621';
const TONGUE = '#e0707f';
const PAD = '#3a2b2f';
const BLUSH = '#ff8fa3';

function useMaterials() {
  return useMemo(() => {
    const fur = (color: string) =>
      new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.85,
        metalness: 0,
        sheen: 1,
        sheenRoughness: 0.6,
        sheenColor: new THREE.Color(color).lerp(new THREE.Color('#ffffff'), 0.35),
      });
    return {
      white: fur(FUR_WHITE),
      black: fur(FUR_BLACK),
      nose: new THREE.MeshPhysicalMaterial({ color: NOSE, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }),
      eye: new THREE.MeshPhysicalMaterial({ color: '#050507', roughness: 0.05, clearcoat: 1 }),
      eyeWhite: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
      shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      mouth: new THREE.MeshStandardMaterial({ color: MOUTH, roughness: 0.6 }),
      tongue: new THREE.MeshStandardMaterial({ color: TONGUE, roughness: 0.5 }),
      pad: new THREE.MeshStandardMaterial({ color: PAD, roughness: 0.9 }),
      blush: new THREE.MeshBasicMaterial({ color: BLUSH, transparent: true, opacity: 0.35, depthWrite: false }),
      bamboo: new THREE.MeshStandardMaterial({ color: '#6fae4b', roughness: 0.5 }),
      bambooLeaf: new THREE.MeshStandardMaterial({ color: '#4f8f34', roughness: 0.6, side: THREE.DoubleSide }),
    };
  }, []);
}

function Eye({ side, mats, eyeRef }: { side: 1 | -1; mats: ReturnType<typeof useMaterials>; eyeRef: (g: THREE.Group | null) => void }) {
  return (
    <group position={[0.3 * side, 0.08, 0.74]} rotation={[0, 0.28 * side, 0]}>
      {/* black eye patch, the classic panda teardrop */}
      <mesh material={mats.black} rotation={[0, 0, 0.55 * side]} scale={[0.2, 0.29, 0.11]} castShadow>
        <sphereGeometry args={[1, 32, 32]} />
      </mesh>
      <group ref={eyeRef} position={[0.015 * side, 0.03, 0.08]}>
        <mesh material={mats.eyeWhite} scale={[0.1, 0.11, 0.06]}>
          <sphereGeometry args={[1, 24, 24]} />
        </mesh>
        <mesh material={mats.eye} position={[0, 0, 0.035]} scale={[0.075, 0.085, 0.04]}>
          <sphereGeometry args={[1, 24, 24]} />
        </mesh>
        <mesh material={mats.shine} position={[0.025, 0.035, 0.07]} scale={0.022}>
          <sphereGeometry args={[1, 12, 12]} />
        </mesh>
        <mesh material={mats.shine} position={[-0.02, -0.025, 0.07]} scale={0.01}>
          <sphereGeometry args={[1, 8, 8]} />
        </mesh>
      </group>
    </group>
  );
}

function PandaModel({ signals }: { signals: MutableRefObject<PandaSignals> }) {
  const mats = useMaterials();
  const root = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Group>(null);
  const chin = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const eyes = useRef<(THREE.Group | null)[]>([]);

  const anim = useRef({ mouthOpen: 0, nextBlink: 2, blinkT: -1, earWiggleT: -1, nextEarWiggle: 5 });

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime;
    const now = performance.now() / 1000;
    const s = signals.current;
    const a = anim.current;
    const dt = Math.min(delta, 0.05);

    // Breathing
    if (body.current) {
      const breath = 1 + Math.sin(t * 1.8) * 0.012;
      body.current.scale.set(1 + (breath - 1) * 0.6, breath, 1 + (breath - 1) * 0.6);
    }
    if (root.current) root.current.position.y = Math.sin(t * 0.9) * 0.025;

    // Head looks at the visitor's cursor; tilts when thinking; nods while talking
    if (head.current) {
      const px = state.pointer.x;
      const py = state.pointer.y;
      let targetY = px * 0.55;
      let targetX = -py * 0.25;
      let targetZ = 0;
      if (s.mood === 'thinking') {
        targetZ = 0.22;
        targetX = -0.18;
        targetY = 0.25;
      } else if (s.mood === 'listening') {
        targetZ = -0.12;
      } else if (s.mood === 'talking') {
        targetX += Math.sin(t * 5.2) * 0.04 + a.mouthOpen * 0.06;
        targetZ = Math.sin(t * 1.7) * 0.05;
      }
      head.current.rotation.y = THREE.MathUtils.damp(head.current.rotation.y, targetY, 5, dt);
      head.current.rotation.x = THREE.MathUtils.damp(head.current.rotation.x, targetX, 5, dt);
      head.current.rotation.z = THREE.MathUtils.damp(head.current.rotation.z, targetZ, 4, dt);
    }

    // Mouth: driven by word boundaries from speech + a natural syllable rhythm
    s.speechPulse = Math.max(0, s.speechPulse - dt * 4);
    let mouthTarget = 0;
    if (s.mood === 'talking') {
      const syllables = Math.abs(Math.sin(t * 13)) * 0.55 + Math.abs(Math.sin(t * 7.3 + 1.3)) * 0.35;
      mouthTarget = Math.min(1, 0.15 + syllables * 0.7 + s.speechPulse * 0.5);
    }
    a.mouthOpen = THREE.MathUtils.damp(a.mouthOpen, mouthTarget, 18, dt);
    if (mouth.current) mouth.current.scale.y = 0.12 + a.mouthOpen * 0.95;
    if (chin.current) chin.current.position.y = -0.4 - a.mouthOpen * 0.06;

    // Blinking
    if (a.blinkT < 0 && t > a.nextBlink) a.blinkT = 0;
    let lid = 1;
    if (a.blinkT >= 0) {
      a.blinkT += dt;
      const p = a.blinkT / 0.16;
      lid = p < 0.5 ? 1 - p * 2 : (p - 0.5) * 2;
      if (p >= 1) {
        a.blinkT = -1;
        lid = 1;
        a.nextBlink = t + 1.8 + Math.random() * 3.5;
      }
    }
    const eyeSquash = s.mood === 'thinking' ? 0.75 : 1;
    eyes.current.forEach((g) => {
      if (!g) return;
      g.scale.y = Math.max(0.08, lid) * eyeSquash;
      // pupils glance up while thinking
      g.position.y = THREE.MathUtils.damp(g.position.y, s.mood === 'thinking' ? 0.06 : 0.03, 6, dt);
    });

    // Ear wiggle now and then
    if (a.earWiggleT < 0 && t > a.nextEarWiggle) a.earWiggleT = 0;
    let ear = 0;
    if (a.earWiggleT >= 0) {
      a.earWiggleT += dt;
      ear = Math.sin(a.earWiggleT * 30) * 0.18 * Math.max(0, 1 - a.earWiggleT / 0.5);
      if (a.earWiggleT > 0.5) {
        a.earWiggleT = -1;
        a.nextEarWiggle = t + 4 + Math.random() * 6;
      }
    }
    if (s.mood === 'listening') ear += 0.12;
    if (earL.current) earL.current.rotation.z = ear;
    if (earR.current) earR.current.rotation.z = -ear;

    // Arms: wave hello, gesture while talking, rest otherwise
    if (rightArm.current) {
      let rz = -0.35;
      let rx = 0;
      if (now < s.waveUntil) {
        rz = -2.3 + Math.sin(t * 10) * 0.35;
        rx = -0.2;
      } else if (s.mood === 'talking') {
        rz = -0.55 + Math.sin(t * 2.6) * 0.18;
        rx = -0.35 + Math.sin(t * 3.1) * 0.12;
      }
      rightArm.current.rotation.z = THREE.MathUtils.damp(rightArm.current.rotation.z, rz, 8, dt);
      rightArm.current.rotation.x = THREE.MathUtils.damp(rightArm.current.rotation.x, rx, 8, dt);
    }
    if (leftArm.current) {
      let lx = -0.6;
      if (s.mood === 'thinking') lx = -1.9; // paw to chin
      else if (s.mood === 'talking') lx = -0.75 + Math.sin(t * 2.2 + 1) * 0.15;
      leftArm.current.rotation.x = THREE.MathUtils.damp(leftArm.current.rotation.x, lx, 6, dt);
      leftArm.current.rotation.z = THREE.MathUtils.damp(leftArm.current.rotation.z, s.mood === 'thinking' ? -0.6 : 0.35, 6, dt);
    }
  });

  return (
    <group ref={root}>
      <group ref={body}>
        {/* Belly */}
        <mesh material={mats.white} position={[0, 0.95, 0]} scale={[1.12, 1.18, 1.0]} castShadow receiveShadow>
          <sphereGeometry args={[1, 64, 64]} />
        </mesh>
        {/* Black shoulder band */}
        <mesh material={mats.black} position={[0, 1.62, -0.06]} scale={[1.0, 0.5, 0.86]} castShadow>
          <sphereGeometry args={[1, 48, 48]} />
        </mesh>

        {/* Legs (sitting) */}
        {([-1, 1] as const).map((side) => (
          <group key={side} position={[0.62 * side, 0.32, 0.45]} rotation={[1.25, 0, -0.18 * side]}>
            <mesh material={mats.black} castShadow>
              <capsuleGeometry args={[0.36, 0.45, 12, 24]} />
            </mesh>
            {/* foot pad */}
            <mesh material={mats.pad} position={[0, 0.55, 0.12]} rotation={[-0.3, 0, 0]} scale={[0.22, 0.04, 0.24]}>
              <sphereGeometry args={[1, 24, 24]} />
            </mesh>
            {[-1, 0, 1].map((toe) => (
              <mesh key={toe} material={mats.pad} position={[toe * 0.13, 0.6, -0.22]} scale={0.065}>
                <sphereGeometry args={[1, 12, 12]} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Arms, pivoting at the shoulder */}
        <group ref={rightArm} position={[-0.88, 1.55, 0.12]}>
          <mesh material={mats.black} position={[0, -0.5, 0]} castShadow>
            <capsuleGeometry args={[0.24, 0.6, 12, 24]} />
          </mesh>
        </group>
        <group ref={leftArm} position={[0.88, 1.55, 0.12]}>
          <mesh material={mats.black} position={[0, -0.5, 0]} castShadow>
            <capsuleGeometry args={[0.24, 0.6, 12, 24]} />
          </mesh>
          {/* a little bamboo stick in the left paw */}
          <group position={[0, -0.95, 0.18]} rotation={[1.3, 0, 0.2]}>
            <mesh material={mats.bamboo}>
              <cylinderGeometry args={[0.05, 0.05, 0.9, 16]} />
            </mesh>
            {[-0.2, 0.15].map((y) => (
              <mesh key={y} material={mats.bambooLeaf} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.055, 0.012, 8, 20]} />
              </mesh>
            ))}
            <mesh material={mats.bambooLeaf} position={[0.12, 0.42, 0]} rotation={[0, 0, -0.8]} scale={[0.06, 0.22, 0.01]}>
              <sphereGeometry args={[1, 12, 12]} />
            </mesh>
          </group>
        </group>
      </group>

      {/* Head */}
      <group ref={head} position={[0, 2.4, 0.08]} scale={1.08}>
        <mesh material={mats.white} scale={[1.0, 0.9, 0.9]} castShadow>
          <sphereGeometry args={[0.86, 64, 64]} />
        </mesh>

        {/* Ears */}
        <group ref={earL} position={[0.6, 0.62, -0.08]}>
          <mesh material={mats.black} scale={[0.3, 0.28, 0.2]} castShadow>
            <sphereGeometry args={[1, 32, 32]} />
          </mesh>
        </group>
        <group ref={earR} position={[-0.6, 0.62, -0.08]}>
          <mesh material={mats.black} scale={[0.3, 0.28, 0.2]} castShadow>
            <sphereGeometry args={[1, 32, 32]} />
          </mesh>
        </group>

        <Eye side={1} mats={mats} eyeRef={(g) => (eyes.current[0] = g)} />
        <Eye side={-1} mats={mats} eyeRef={(g) => (eyes.current[1] = g)} />

        {/* Cheeks */}
        {([-1, 1] as const).map((side) => (
          <mesh key={side} material={mats.blush} position={[0.48 * side, -0.2, 0.62]} rotation={[0, 0.6 * side, 0]} scale={[0.13, 0.08, 0.02]}>
            <sphereGeometry args={[1, 16, 16]} />
          </mesh>
        ))}

        {/* Muzzle */}
        <mesh material={mats.white} position={[0, -0.24, 0.62]} scale={[0.36, 0.25, 0.24]} castShadow>
          <sphereGeometry args={[1, 48, 48]} />
        </mesh>
        <mesh material={mats.nose} position={[0, -0.12, 0.85]} scale={[0.11, 0.07, 0.06]}>
          <sphereGeometry args={[1, 32, 32]} />
        </mesh>

        {/* Mouth (scaled open/closed for lip sync) */}
        <group ref={mouth} position={[0, -0.33, 0.83]}>
          <mesh material={mats.mouth} scale={[0.12, 0.1, 0.04]}>
            <sphereGeometry args={[1, 24, 24]} />
          </mesh>
          <mesh material={mats.tongue} position={[0, -0.04, 0.01]} scale={[0.08, 0.05, 0.035]}>
            <sphereGeometry args={[1, 16, 16]} />
          </mesh>
        </group>
        {/* Chin, drops slightly when the mouth opens */}
        <mesh ref={chin} material={mats.white} position={[0, -0.4, 0.7]} scale={[0.2, 0.09, 0.14]}>
          <sphereGeometry args={[1, 24, 24]} />
        </mesh>
      </group>
    </group>
  );
}

export default function Panda3D({
  signals,
  className,
}: {
  signals: MutableRefObject<PandaSignals>;
  className?: string;
}) {
  return (
    <div className={className}>
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 2.1, 7.2], fov: 32 }}
        gl={{ antialias: true, alpha: true }}
        onCreated={({ camera }) => camera.lookAt(0, 1.55, 0)}
      >
        <ambientLight intensity={0.75} />
        <hemisphereLight args={['#dbeafe', '#1e293b', 0.6]} />
        <directionalLight
          position={[3, 6, 5]}
          intensity={1.9}
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
        />
        <directionalLight position={[-4, 3, -3]} intensity={0.8} color="#93c5fd" />
        <pointLight position={[0, 2.5, 3]} intensity={0.4} />
        <PandaModel signals={signals} />
        <ContactShadows position={[0, -0.02, 0]} opacity={0.45} scale={6} blur={2.4} far={3} />
      </Canvas>
    </div>
  );
}
