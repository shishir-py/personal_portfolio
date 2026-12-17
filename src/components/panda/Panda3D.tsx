'use client';

import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { ContactShadows } from '@react-three/drei';
import * as THREE from 'three';
import type { PandaController } from './pandaController';

/* ================================================================== */
/*  Look & materials                                                   */
/* ================================================================== */

const FUR_WHITE = '#f3efe6';
const FUR_BLACK = '#17171b';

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
      brow: new THREE.MeshStandardMaterial({ color: '#3a3a42', roughness: 0.9 }),
      nose: new THREE.MeshPhysicalMaterial({ color: '#0b0b0d', roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.2 }),
      eye: new THREE.MeshPhysicalMaterial({ color: '#050507', roughness: 0.05, clearcoat: 1 }),
      eyeWhite: new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.3 }),
      shine: new THREE.MeshBasicMaterial({ color: '#ffffff' }),
      mouth: new THREE.MeshStandardMaterial({ color: '#4a1621', roughness: 0.6 }),
      tongue: new THREE.MeshStandardMaterial({ color: '#e0707f', roughness: 0.5 }),
      pad: new THREE.MeshStandardMaterial({ color: '#3a2b2f', roughness: 0.9 }),
      blush: new THREE.MeshBasicMaterial({ color: '#ff8fa3', transparent: true, opacity: 0.35, depthWrite: false }),
      bamboo: new THREE.MeshStandardMaterial({ color: '#7cb956', roughness: 0.45 }),
      bambooNode: new THREE.MeshStandardMaterial({ color: '#4f8f34', roughness: 0.6 }),
      leaf: new THREE.MeshStandardMaterial({ color: '#4f8f34', roughness: 0.6, side: THREE.DoubleSide }),
    };
  }, []);
}

/* ================================================================== */
/*  Rig geometry constants (character space, base of the body at y=0)  */
/* ================================================================== */

const HEAD_Y = 2.4;
const HEAD_SCALE = 1.08;
const SHOULDER_L = new THREE.Vector3(0.88, 1.55, 0.12); // character's left = screen right
const SHOULDER_R = new THREE.Vector3(-0.88, 1.55, 0.12);
const PAW_LOCAL = new THREE.Vector3(0, -0.95, 0.12);
const MOUTH_POS = new THREE.Vector3(0.02, 2.0, 1.05);
const CHIN_POS = new THREE.Vector3(-0.05, 1.92, 0.95);
const DOWN = new THREE.Vector3(0, -1, 0);
/** top of the ears above the base, used to keep the whole panda on screen */
const CHARACTER_HEIGHT = 3.6;
const CHARACTER_HALF_WIDTH = 1.5;

const quatToward = (from: THREE.Vector3, to: THREE.Vector3) =>
  new THREE.Quaternion().setFromUnitVectors(DOWN, to.clone().sub(from).normalize());

// Left arm: resting (bamboo lowered by the side) and eating (paw raised to the mouth)
const L_ARM_REST = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.55, 0, 0.35));
const L_ARM_EAT = quatToward(SHOULDER_L, new THREE.Vector3(0.12, 2.05, 1.05));
// Bamboo world orientation: nearly upright when resting, sideways across the mouth when eating
const BAMBOO_REST = new THREE.Quaternion().setFromEuler(new THREE.Euler(0.5, 0, -0.25));
const BAMBOO_EAT = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0.35, Math.PI / 2 - 0.25));
// Right arm thinking pose: paw to chin
const R_ARM_THINK = quatToward(SHOULDER_R, CHIN_POS);

/* ================================================================== */
/*  The panda                                                          */
/* ================================================================== */

function Eye({
  side,
  mats,
  eyeRef,
  pupilRef,
}: {
  side: 1 | -1;
  mats: ReturnType<typeof useMaterials>;
  eyeRef: (g: THREE.Group | null) => void;
  pupilRef: (g: THREE.Group | null) => void;
}) {
  return (
    <group position={[0.3 * side, 0.08, 0.74]} rotation={[0, 0.28 * side, 0]}>
      <mesh material={mats.black} rotation={[0, 0, 0.55 * side]} scale={[0.2, 0.29, 0.11]} castShadow>
        <sphereGeometry args={[1, 32, 32]} />
      </mesh>
      <group ref={eyeRef} position={[0.015 * side, 0.03, 0.08]}>
        <mesh material={mats.eyeWhite} scale={[0.1, 0.11, 0.06]}>
          <sphereGeometry args={[1, 24, 24]} />
        </mesh>
        <group ref={pupilRef}>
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
    </group>
  );
}

function PandaRig({ brain, onGrab }: { brain: PandaController; onGrab: (e: ThreeEvent<PointerEvent>) => void }) {
  const mats = useMaterials();
  const root = useRef<THREE.Group>(null);
  const squashG = useRef<THREE.Group>(null);
  const body = useRef<THREE.Group>(null);
  const head = useRef<THREE.Group>(null);
  const mouth = useRef<THREE.Group>(null);
  const chin = useRef<THREE.Mesh>(null);
  const rightArm = useRef<THREE.Group>(null);
  const leftArm = useRef<THREE.Group>(null);
  const bamboo = useRef<THREE.Group>(null);
  const legs = useRef<(THREE.Group | null)[]>([]);
  const earL = useRef<THREE.Group>(null);
  const earR = useRef<THREE.Group>(null);
  const brows = useRef<(THREE.Mesh | null)[]>([]);
  const eyes = useRef<(THREE.Group | null)[]>([]);
  const pupils = useRef<(THREE.Group | null)[]>([]);

  const tmp = useMemo(
    () => ({
      q: new THREE.Quaternion(),
      q2: new THREE.Quaternion(),
      inv: new THREE.Quaternion(),
      e: new THREE.Euler(),
      v: new THREE.Vector3(),
      v2: new THREE.Vector3(),
    }),
    [],
  );
  const anim = useRef({ nextBlink: 2, blinkT: -1, earT: -1, nextEar: 5, browL: 0, browR: 0, eyeOpen: 1, eyeSize: 1 });

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    brain.update(dt);
    const o = brain.out;
    const t = state.clock.elapsedTime;
    const a = anim.current;
    const st = brain.state;
    const damp = THREE.MathUtils.damp;

    /* ---- whole body: position, roll, squash ---- */
    if (root.current) {
      root.current.position.set(brain.pos.x, brain.pos.y, 0);
      root.current.rotation.z = brain.tilt;
    }
    if (squashG.current) {
      const sq = brain.squash;
      squashG.current.scale.set(1 - sq.x + sq.y * 0.6, 1 - sq.y + sq.x * 0.6, 1 + (sq.x + sq.y) * 0.3);
    }
    if (body.current) {
      const breath = 1 + Math.sin(t * 1.8) * 0.012;
      body.current.scale.set(1 + (breath - 1) * 0.6, breath, 1 + (breath - 1) * 0.6);
    }

    /* ---- head ---- */
    if (head.current) {
      let ry = o.look.x * 0.55;
      let rx = -o.look.y * 0.3;
      let rz = 0;
      if (o.thinkingPose) rz = 0.2;
      if (brain.listening) rz = -0.12;
      if (st === 'TALKING') {
        rx += Math.sin(t * 5.2) * 0.035 + o.viseme.open * 0.05;
        rz += Math.sin(t * 1.7) * 0.05;
        ry += Math.sin(t * 0.9) * 0.06;
      }
      if (st === 'EATING') rx += o.chew * 0.04;
      if (o.expression === 'hurt') ry += Math.sin(t * 22) * 0.04 * o.squeeze;
      head.current.rotation.y = damp(head.current.rotation.y, ry, 6, dt);
      head.current.rotation.x = damp(head.current.rotation.x, rx, 6, dt);
      head.current.rotation.z = damp(head.current.rotation.z, rz, 5, dt);
    }

    /* ---- mouth: visemes (open / wide / round) ---- */
    const vis = o.viseme;
    if (mouth.current) {
      mouth.current.scale.x = 1 + vis.wide * 0.55 - vis.round * 0.45;
      mouth.current.scale.y = 0.1 + vis.open * 0.95 + vis.round * 0.3;
    }
    if (chin.current) chin.current.position.y = -0.4 - vis.open * 0.07;

    /* ---- eyes: blink, gaze, expression ---- */
    if (a.blinkT < 0 && t > a.nextBlink) a.blinkT = 0;
    let lid = 1;
    if (a.blinkT >= 0) {
      a.blinkT += dt;
      const p = a.blinkT / 0.16;
      lid = p < 0.5 ? 1 - p * 2 : (p - 0.5) * 2;
      if (p >= 1) {
        a.blinkT = -1;
        lid = 1;
        a.nextBlink = t + 1.6 + Math.random() * 3.8;
      }
    }
    const expr = o.expression;
    const openTarget = expr === 'happy' ? 0.5 : expr === 'hurt' ? 0.12 : brain.thinking ? 0.8 : 1;
    const sizeTarget = expr === 'surprised' ? 1.28 : expr === 'curious' ? 1.08 : 1;
    a.eyeOpen = damp(a.eyeOpen, openTarget, 12, dt);
    a.eyeSize = damp(a.eyeSize, sizeTarget, 12, dt);
    eyes.current.forEach((g, i) => {
      if (!g) return;
      const curiousBoost = expr === 'curious' && i === 0 ? 1.1 : 1;
      g.scale.set(a.eyeSize * curiousBoost, Math.max(0.06, lid * a.eyeOpen) * a.eyeSize * curiousBoost, 1);
      g.position.y = damp(g.position.y, expr === 'happy' ? 0.045 : 0.03, 8, dt);
    });
    pupils.current.forEach((p) => {
      if (!p) return;
      p.position.x = damp(p.position.x, o.look.x * 0.025, 10, dt);
      p.position.y = damp(p.position.y, o.look.y * 0.025, 10, dt);
    });

    /* ---- brows ---- */
    let bl = 0;
    let br = 0;
    let tiltIn = 0; // inner ends up (worried / hurt)
    if (expr === 'surprised') bl = br = 0.09;
    else if (expr === 'happy') bl = br = 0.03;
    else if (expr === 'hurt') {
      bl = br = 0.02;
      tiltIn = 0.45;
    } else if (expr === 'curious') {
      bl = 0.08;
      br = -0.01;
    } else if (st === 'TALKING') bl = br = Math.max(0, vis.open - 0.5) * 0.06;
    a.browL = damp(a.browL, bl, 10, dt);
    a.browR = damp(a.browR, br, 10, dt);
    brows.current.forEach((m, i) => {
      if (!m) return;
      const side = i === 0 ? 1 : -1;
      m.position.y = 0.42 + (i === 0 ? a.browL : a.browR);
      m.rotation.z = side * (-0.25 + tiltIn);
    });

    /* ---- ears ---- */
    if (a.earT < 0 && t > a.nextEar) a.earT = 0;
    let ear = 0;
    if (a.earT >= 0) {
      a.earT += dt;
      ear = Math.sin(a.earT * 30) * 0.18 * Math.max(0, 1 - a.earT / 0.5);
      if (a.earT > 0.5) {
        a.earT = -1;
        a.nextEar = t + 3 + Math.random() * 6;
      }
    }
    if (brain.listening) ear += 0.14;
    if (expr === 'hurt') ear -= 0.25 * o.squeeze;
    if (st === 'TALKING') ear += Math.sin(t * 3) * 0.04;
    if (earL.current) earL.current.rotation.z = ear;
    if (earR.current) earR.current.rotation.z = -ear;

    /* ---- right arm: wave / gesture / thinking / dangle ---- */
    if (rightArm.current) {
      let rz: number;
      let rx = 0;
      if (st === 'DRAGGING') {
        rz = -0.9 + Math.sin(t * 9) * 0.25;
        rx = -0.2;
      } else if (st === 'FALLING') {
        rz = -1.8 + Math.sin(t * 14) * 0.3;
      } else {
        rz = -0.35 + (-0.25 + Math.sin(t * 2.6) * 0.18) * o.gesture;
        rx = (-0.35 + Math.sin(t * 3.1) * 0.12) * o.gesture;
        rz = rz * (1 - o.wave) + (-2.3 + Math.sin(t * 10) * 0.35) * o.wave;
        rx = rx * (1 - o.wave) + -0.2 * o.wave;
      }
      tmp.e.set(rx, 0, rz);
      tmp.q.setFromEuler(tmp.e);
      if (o.thinkingPose) tmp.q.slerp(R_ARM_THINK, 0.85);
      rightArm.current.quaternion.slerp(tmp.q, 1 - Math.exp(-8 * dt));
    }

    /* ---- left arm + bamboo: lowered <-> at the mouth ---- */
    if (leftArm.current && bamboo.current) {
      const r = o.bambooRaise;
      tmp.q.slerpQuaternions(L_ARM_REST, L_ARM_EAT, r);
      if (st === 'DRAGGING' || st === 'FALLING') {
        tmp.e.set(-0.2, 0, 0.9 + Math.sin(t * 8) * 0.2);
        tmp.q.setFromEuler(tmp.e);
      } else if (o.gesture > 0) {
        tmp.e.set(Math.sin(t * 2.2 + 1) * 0.12 * o.gesture, 0, 0);
        tmp.q2.setFromEuler(tmp.e);
        tmp.q.multiply(tmp.q2);
      }
      if (o.chew > 0) {
        tmp.e.set(-o.chew * 0.05, 0, 0);
        tmp.q2.setFromEuler(tmp.e);
        tmp.q.multiply(tmp.q2);
      }
      leftArm.current.quaternion.slerp(tmp.q, 1 - Math.exp(-10 * dt));

      // bamboo: world orientation blends from upright to across-the-mouth,
      // position blends from the paw to just in front of the mouth
      const armQ = leftArm.current.quaternion;
      tmp.inv.copy(armQ).invert();
      tmp.q2.slerpQuaternions(BAMBOO_REST, BAMBOO_EAT, r);
      bamboo.current.quaternion.copy(tmp.inv).multiply(tmp.q2);
      tmp.v.copy(PAW_LOCAL).applyQuaternion(armQ).add(SHOULDER_L);
      tmp.v2.copy(tmp.v).lerp(MOUTH_POS, r * 0.85);
      tmp.v2.sub(SHOULDER_L).applyQuaternion(tmp.inv);
      bamboo.current.position.copy(tmp.v2);
    }

    /* ---- legs: sit normally, dangle when lifted, kick when falling ---- */
    legs.current.forEach((g, i) => {
      if (!g) return;
      const side = i === 0 ? -1 : 1;
      let rx = 1.25;
      if (st === 'DRAGGING' || (brain.pos.y > 0.05 && st !== 'FALLING')) rx = 0.35 + Math.sin(t * 7 + i) * 0.25;
      if (st === 'FALLING') rx = 0.9 + Math.sin(t * 16 + i * 2) * 0.35;
      g.rotation.x = damp(g.rotation.x, rx, 8, dt);
      g.rotation.z = -0.18 * side;
    });
  });

  return (
    <group ref={root}>
      <group ref={squashG}>
        <group
          onPointerDown={onGrab}
          onPointerOver={() => (document.body.style.cursor = 'grab')}
          onPointerOut={() => (document.body.style.cursor = '')}
        >
          <group ref={body}>
            <mesh material={mats.white} position={[0, 0.95, 0]} scale={[1.12, 1.18, 1.0]} castShadow receiveShadow>
              <sphereGeometry args={[1, 64, 64]} />
            </mesh>
            <mesh material={mats.black} position={[0, 1.62, -0.06]} scale={[1.0, 0.5, 0.86]} castShadow>
              <sphereGeometry args={[1, 48, 48]} />
            </mesh>

            {([-1, 1] as const).map((side, i) => (
              <group
                key={side}
                ref={(g) => { legs.current[i] = g; }}
                position={[0.62 * side, 0.32, 0.45]}
                rotation={[1.25, 0, -0.18 * side]}
              >
                <mesh material={mats.black} castShadow>
                  <capsuleGeometry args={[0.36, 0.45, 12, 24]} />
                </mesh>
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

            <group ref={rightArm} position={SHOULDER_R.toArray()}>
              <mesh material={mats.black} position={[0, -0.5, 0]} castShadow>
                <capsuleGeometry args={[0.24, 0.6, 12, 24]} />
              </mesh>
            </group>

            <group ref={leftArm} position={SHOULDER_L.toArray()}>
              <mesh material={mats.black} position={[0, -0.5, 0]} castShadow>
                <capsuleGeometry args={[0.24, 0.6, 12, 24]} />
              </mesh>
              <group ref={bamboo} position={PAW_LOCAL.toArray()}>
                <mesh material={mats.bamboo} castShadow>
                  <cylinderGeometry args={[0.055, 0.055, 1.0, 16]} />
                </mesh>
                {[-0.3, 0.05, 0.38].map((y) => (
                  <mesh key={y} material={mats.bambooNode} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}>
                    <torusGeometry args={[0.058, 0.014, 8, 20]} />
                  </mesh>
                ))}
                <mesh material={mats.leaf} position={[0.13, 0.5, 0]} rotation={[0, 0, -0.8]} scale={[0.06, 0.22, 0.012]}>
                  <sphereGeometry args={[1, 12, 12]} />
                </mesh>
                <mesh material={mats.leaf} position={[-0.1, 0.42, 0.02]} rotation={[0, 0, 0.9]} scale={[0.05, 0.18, 0.012]}>
                  <sphereGeometry args={[1, 12, 12]} />
                </mesh>
              </group>
            </group>
          </group>

          <group ref={head} position={[0, HEAD_Y, 0.08]} scale={HEAD_SCALE}>
            <mesh material={mats.white} scale={[1.0, 0.9, 0.9]} castShadow>
              <sphereGeometry args={[0.86, 64, 64]} />
            </mesh>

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

            <Eye side={1} mats={mats} eyeRef={(g) => (eyes.current[0] = g)} pupilRef={(g) => (pupils.current[0] = g)} />
            <Eye side={-1} mats={mats} eyeRef={(g) => (eyes.current[1] = g)} pupilRef={(g) => (pupils.current[1] = g)} />

            {([1, -1] as const).map((side, i) => (
              <mesh
                key={side}
                ref={(m) => { brows.current[i] = m; }}
                material={mats.brow}
                position={[0.3 * side, 0.42, 0.7]}
                rotation={[0, 0.28 * side, -0.25 * side]}
                scale={[0.11, 0.025, 0.03]}
              >
                <sphereGeometry args={[1, 16, 16]} />
              </mesh>
            ))}

            {([-1, 1] as const).map((side) => (
              <mesh key={side} material={mats.blush} position={[0.48 * side, -0.2, 0.62]} rotation={[0, 0.6 * side, 0]} scale={[0.13, 0.08, 0.02]}>
                <sphereGeometry args={[1, 16, 16]} />
              </mesh>
            ))}

            <mesh material={mats.white} position={[0, -0.24, 0.62]} scale={[0.36, 0.25, 0.24]} castShadow>
              <sphereGeometry args={[1, 48, 48]} />
            </mesh>
            <mesh material={mats.nose} position={[0, -0.12, 0.85]} scale={[0.11, 0.07, 0.06]}>
              <sphereGeometry args={[1, 32, 32]} />
            </mesh>

            <group ref={mouth} position={[0, -0.33, 0.83]}>
              <mesh material={mats.mouth} scale={[0.12, 0.1, 0.04]}>
                <sphereGeometry args={[1, 24, 24]} />
              </mesh>
              <mesh material={mats.tongue} position={[0, -0.04, 0.01]} scale={[0.08, 0.05, 0.035]}>
                <sphereGeometry args={[1, 16, 16]} />
              </mesh>
            </group>
            <mesh ref={chin} material={mats.white} position={[0, -0.4, 0.7]} scale={[0.2, 0.09, 0.14]}>
              <sphereGeometry args={[1, 24, 24]} />
            </mesh>
          </group>
        </group>
      </group>
    </group>
  );
}

/* ================================================================== */
/*  Stage: camera fit, bounds, pointer dragging                        */
/* ================================================================== */

const FOV = 35;

function Stage({ brain }: { brain: PandaController }) {
  const { camera, size, gl } = useThree();
  const view = useRef({ W: 6, H: 5, camY: 2 });
  const grabOffset = useRef({ x: 0, y: 0 });

  // Fit the camera so the panda keeps its proportions and has room to be dragged around.
  useEffect(() => {
    const aspect = size.width / Math.max(1, size.height);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const H = Math.max(5.2, 4.6 / aspect);
    const W = H * aspect;
    const D = H / (2 * tanHalf);
    const camY = H / 2 - 0.35;
    const cam = camera as THREE.PerspectiveCamera;
    cam.fov = FOV;
    cam.position.set(0, camY, D);
    cam.lookAt(0, camY, 0);
    cam.updateProjectionMatrix();
    view.current = { W, H, camY };
    brain.bounds = {
      minX: Math.min(0, -W / 2 + CHARACTER_HALF_WIDTH),
      maxX: Math.max(0, W / 2 - CHARACTER_HALF_WIDTH),
      floor: 0,
      maxY: Math.max(0.2, H - 0.35 - CHARACTER_HEIGHT),
      halfW: W / 2,
    };
  }, [brain, camera, size.width, size.height]);

  // screen -> world point on the z=0 plane (camera looks straight ahead)
  const toWorld = (clientX: number, clientY: number) => {
    const rect = gl.domElement.getBoundingClientRect();
    const nx = ((clientX - rect.left) / rect.width) * 2 - 1;
    const ny = -(((clientY - rect.top) / rect.height) * 2 - 1);
    const { W, H, camY } = view.current;
    return { x: (nx * W) / 2, y: camY + (ny * H) / 2, nx, ny };
  };

  // gaze follows the pointer anywhere on the page
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const p = toWorld(e.clientX, e.clientY);
      brain.setPointer(THREE.MathUtils.clamp(p.nx, -1.5, 1.5), THREE.MathUtils.clamp(p.ny, -1.5, 1.5));
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [brain]);

  const onGrab = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const ne = e.nativeEvent;
    const p = toWorld(ne.clientX, ne.clientY);
    grabOffset.current = { x: brain.pos.x - p.x, y: brain.pos.y - p.y };
    brain.grab(brain.pos.x, brain.pos.y);
    document.body.style.cursor = 'grabbing';
    try {
      gl.domElement.setPointerCapture(ne.pointerId);
    } catch {
      /* capture is best-effort */
    }
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== ne.pointerId) return;
      ev.preventDefault();
      const q = toWorld(ev.clientX, ev.clientY);
      brain.dragTo(q.x + grabOffset.current.x, q.y + grabOffset.current.y);
    };
    const up = (ev: PointerEvent) => {
      if (ev.pointerId !== ne.pointerId) return;
      brain.release();
      document.body.style.cursor = '';
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  };

  return (
    <>
      <ambientLight intensity={0.75} />
      <hemisphereLight args={['#dbeafe', '#1e293b', 0.6]} />
      <directionalLight position={[3, 7, 6]} intensity={1.9} castShadow shadow-mapSize-width={1024} shadow-mapSize-height={1024} />
      <directionalLight position={[-4, 3, -3]} intensity={0.8} color="#93c5fd" />
      <pointLight position={[0, 2.5, 4]} intensity={0.4} />
      <PandaRig brain={brain} onGrab={onGrab} />
      <ContactShadows position={[0, -0.01, 0]} opacity={0.45} scale={12} blur={2.4} far={4} />
    </>
  );
}

/* ================================================================== */
/*  Canvas wrapper: pause when hidden, reduced motion, graceful errors */
/* ================================================================== */

class SceneErrorBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error('Pandu 3D failed to load:', error);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

function hasWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

const Fallback = () => (
  <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-slate-400">
    <span className="text-5xl" aria-hidden>
      🐼
    </span>
    Pandu can&apos;t appear in 3D on this device, but you can still chat with Pandu.
  </div>
);

export default function Panda3D({ brain, className }: { brain: PandaController; className?: string }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(true);
  const [webgl, setWebgl] = useState(true);

  useEffect(() => {
    setWebgl(hasWebGL());
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    brain.reducedMotion = mq.matches;
    const onMq = () => (brain.reducedMotion = mq.matches);
    mq.addEventListener?.('change', onMq);

    // Don't render continuously when the tab is hidden or Pandu is off screen.
    let visible = true;
    let tabVisible = !document.hidden;
    const sync = () => setActive(visible && tabVisible);
    const onVis = () => {
      tabVisible = !document.hidden;
      sync();
    };
    document.addEventListener('visibilitychange', onVis);
    const io = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    });
    if (wrap.current) io.observe(wrap.current);
    return () => {
      mq.removeEventListener?.('change', onMq);
      document.removeEventListener('visibilitychange', onVis);
      io.disconnect();
    };
  }, [brain]);

  return (
    <div ref={wrap} className={className} style={{ touchAction: 'none' }}>
      {webgl ? (
        <SceneErrorBoundary fallback={<Fallback />}>
          <Canvas
            shadows
            dpr={[1, 2]}
            frameloop={active ? 'always' : 'never'}
            camera={{ position: [0, 2.2, 8], fov: FOV }}
            gl={{ antialias: true, alpha: true }}
            aria-label="Pandu the panda. You can drag Pandu around."
          >
            <Stage brain={brain} />
          </Canvas>
        </SceneErrorBoundary>
      ) : (
        <Fallback />
      )}
    </div>
  );
}
