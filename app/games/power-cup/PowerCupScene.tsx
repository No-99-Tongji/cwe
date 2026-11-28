"use client";

import { useEffect, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { powerCupAthletes, powerCupTileMarker, powerCupTrack, type PowerCupPlayer } from "./power-cup-engine";

type PowerCupSceneProps = {
  players: readonly PowerCupPlayer[];
  diceValue: number;
  diceRolling: boolean;
  resetLabel: string;
  onFallback: () => void;
};

const tileColors: Record<(typeof powerCupTrack)[number]["color"], number> = {
  blue: 0x4c9ff4,
  yellow: 0xf8d456,
  pink: 0xf29bc6,
  purple: 0xa884de,
  green: 0x6dca88,
  orange: 0xf28857,
};
const playerColors = [0xf05c65, 0x438ee8, 0x61b65b, 0x9165cd];
const DIE_REST_HEIGHT = 0.73;
// The camera looks down at the board, so a perfectly flat image plane can read as
// upright from a distance. This is still a physical fall: it tips almost flat and
// adds a small sideways lean so the fallen pose remains unmistakable in class view.
const FALL_TILT = -1.38;
const FALL_LEAN = 0.3;
const FALL_ART_ROLL = -Math.PI / 2;

function createTileDecal(text: string, color: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return new THREE.Mesh();
  canvas.width = 180;
  canvas.height = 112;
  context.font = "900 70px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.lineWidth = 9;
  context.strokeStyle = "rgba(255,255,255,.88)";
  context.strokeText(text, canvas.width / 2, canvas.height / 2 + 3);
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.5), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.165;
  return decal;
}

function createBoardLabel(text: string, accent: string) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return new THREE.Sprite();
  canvas.width = 320;
  canvas.height = 112;
  context.fillStyle = "rgba(255,255,255,.96)";
  context.strokeStyle = accent;
  context.lineWidth = 10;
  context.beginPath();
  context.roundRect(8, 8, canvas.width - 16, canvas.height - 16, 30);
  context.fill();
  context.stroke();
  context.fillStyle = "#18344e";
  context.font = "900 48px system-ui, sans-serif";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 3);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false, depthWrite: false }));
  label.scale.set(1.52, 0.53, 1);
  label.renderOrder = 10;
  return label;
}

function addTripDecal(parent: THREE.Object3D) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  if (!context) return;
  canvas.width = 180;
  canvas.height = 132;
  context.translate(90, 68);
  context.rotate(-0.18);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.fillStyle = "#fff3d9";
  context.strokeStyle = "#74413b";
  context.lineWidth = 9;
  context.beginPath();
  context.ellipse(15, 19, 42, 25, 0.15, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.arc(-31, -8, 25, 0, Math.PI * 2);
  context.fill();
  context.stroke();
  context.beginPath();
  context.moveTo(-48, -26);
  context.lineTo(-50, -48);
  context.lineTo(-31, -30);
  context.moveTo(-18, -27);
  context.lineTo(-10, -47);
  context.lineTo(0, -24);
  context.stroke();
  context.fillStyle = "#74413b";
  context.beginPath();
  context.arc(-39, -11, 3.5, 0, Math.PI * 2);
  context.arc(-23, -11, 3.5, 0, Math.PI * 2);
  context.fill();
  context.beginPath();
  context.arc(-31, 1, 8, 0.15, Math.PI - 0.15);
  context.stroke();
  context.beginPath();
  context.moveTo(45, 20);
  context.lineTo(66, 34);
  context.moveTo(38, 35);
  context.lineTo(57, 50);
  context.moveTo(-5, 40);
  context.lineTo(10, 53);
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const decal = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.58), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = 0.166;
  parent.add(decal);
}

function addStar(parent: THREE.Object3D, color: number) {
  const shape = new THREE.Shape();
  for (let point = 0; point < 10; point += 1) {
    const radius = point % 2 === 0 ? 0.26 : 0.12;
    const angle = Math.PI / 2 + point * Math.PI / 5;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (point === 0) shape.moveTo(x, y); else shape.lineTo(x, y);
  }
  shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.165;
  parent.add(mesh);
}

function createTrack(scene: THREE.Scene) {
  const starMeshes = new Map<number, THREE.Mesh>();
  const base = new THREE.Mesh(new RoundedBoxGeometry(14.7, 0.45, 10.5, 5, 0.35), new THREE.MeshStandardMaterial({ color: 0x17405c, roughness: 0.7, metalness: 0.05 }));
  base.position.y = -0.32;
  base.receiveShadow = true;
  scene.add(base);

  const grass = new THREE.Mesh(new RoundedBoxGeometry(12.9, 0.12, 8.65, 5, 0.24), new THREE.MeshStandardMaterial({ color: 0x4f9d76, roughness: 0.88 }));
  grass.position.y = -0.02;
  grass.receiveShadow = true;
  scene.add(grass);

  powerCupTrack.forEach((tile) => {
    const tileGroup = new THREE.Group();
    const geometry = new RoundedBoxGeometry(1.12, 0.3, 1.08, 4, 0.16);
    const material = new THREE.MeshStandardMaterial({ color: tileColors[tile.color], roughness: 0.48, metalness: 0.02 });
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    tileGroup.add(mesh);

    if (tile.effect === "star") {
      addStar(tileGroup, 0xffec6c);
      starMeshes.set(tile.order, tileGroup.children.at(-1) as THREE.Mesh);
    }
    if (tile.effect === "start" || tile.effect === "finish") {
      const label = createBoardLabel(tile.effect === "start" ? "START" : "FINISH", tile.effect === "finish" ? "#f3ad2f" : "#3d95df");
      // Keep the label within the board boundary while rendering above pieces and adjacent tiles.
      label.position.set(0.22, 0.9, 0);
      tileGroup.add(label);
    }
    const markerText = powerCupTileMarker(tile.effect);
    if (tile.effect === "trip") addTripDecal(tileGroup);
    if (markerText && tile.effect !== "star" && tile.effect !== "trip" && tile.effect !== "start" && tile.effect !== "finish") {
      const marker = createTileDecal(
        markerText,
        tile.effect.startsWith("boost") ? "#198755" : tile.effect.startsWith("back") ? "#555d98" : "#243f5c",
      );
      tileGroup.add(marker);
    }
    tileGroup.position.set(tile.position[0], 0.16, tile.position[1]);
    scene.add(tileGroup);
  });
  return starMeshes;
}

function addDiePips(group: THREE.Group) {
  const pipMaterial = new THREE.MeshStandardMaterial({ color: 0x17324f, roughness: 0.3, metalness: 0.08 });
  const positions: Record<number, Array<readonly [number, number]>> = {
    1: [[0, 0]], 2: [[-0.22, 0.22], [0.22, -0.22]], 3: [[-0.22, 0.22], [0, 0], [0.22, -0.22]],
    4: [[-0.22, 0.22], [0.22, 0.22], [-0.22, -0.22], [0.22, -0.22]],
    5: [[-0.22, 0.22], [0.22, 0.22], [0, 0], [-0.22, -0.22], [0.22, -0.22]],
    6: [[-0.22, 0.25], [-0.22, 0], [-0.22, -0.25], [0.22, 0.25], [0.22, 0], [0.22, -0.25]],
  };
  const faces: Array<{ value: number; normal: THREE.Vector3; u: THREE.Vector3; v: THREE.Vector3; color: number }> = [
    { value: 1, normal: new THREE.Vector3(0, 1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, -1), color: 0xf8d456 },
    { value: 6, normal: new THREE.Vector3(0, -1, 0), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 0, 1), color: 0xf28857 },
    { value: 2, normal: new THREE.Vector3(1, 0, 0), u: new THREE.Vector3(0, 0, -1), v: new THREE.Vector3(0, 1, 0), color: 0x5d9eea },
    { value: 5, normal: new THREE.Vector3(-1, 0, 0), u: new THREE.Vector3(0, 0, 1), v: new THREE.Vector3(0, 1, 0), color: 0xa884de },
    { value: 3, normal: new THREE.Vector3(0, 0, 1), u: new THREE.Vector3(1, 0, 0), v: new THREE.Vector3(0, 1, 0), color: 0xf29bc6 },
    { value: 4, normal: new THREE.Vector3(0, 0, -1), u: new THREE.Vector3(-1, 0, 0), v: new THREE.Vector3(0, 1, 0), color: 0x6dca88 },
  ];
  faces.forEach((face) => {
    const facePlane = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.94), new THREE.MeshStandardMaterial({ color: face.color, roughness: 0.42, side: THREE.DoubleSide }));
    // The rounded white core reaches roughly 0.56 units from its center.
    // Keep every colored face beyond it so the six face colors remain visible.
    facePlane.position.copy(face.normal.clone().multiplyScalar(0.575));
    facePlane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), face.normal);
    group.add(facePlane);
    positions[face.value].forEach(([u, v]) => {
      const pip = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), pipMaterial);
      pip.position.copy(face.normal.clone().multiplyScalar(0.605).add(face.u.clone().multiplyScalar(u)).add(face.v.clone().multiplyScalar(v)));
      group.add(pip);
    });
  });
}

function createDie(scene: THREE.Scene) {
  const rig = new THREE.Group();
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 1.04, 0.18, 48), new THREE.MeshStandardMaterial({ color: 0x6178d7, roughness: 0.34, metalness: 0.12 }));
  pedestal.position.y = 0.09;
  pedestal.castShadow = true;
  pedestal.receiveShadow = true;
  const pedestalTop = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.035, 48), new THREE.MeshStandardMaterial({ color: 0xf4f7ff, roughness: 0.3, metalness: 0.05 }));
  pedestalTop.position.y = 0.197;
  pedestalTop.receiveShadow = true;
  rig.add(pedestal, pedestalTop);

  const group = new THREE.Group();
  const cube = new THREE.Mesh(new RoundedBoxGeometry(1.12, 1.12, 1.12, 5, 0.16), new THREE.MeshStandardMaterial({ color: 0xfdf9ee, roughness: 0.34, metalness: 0.06 }));
  cube.castShadow = true;
  group.add(cube);
  addDiePips(group);
  group.position.y = DIE_REST_HEIGHT;
  rig.add(group);
  scene.add(rig);
  return group;
}

function dieRotation(value: number) {
  if (value === 6) return new THREE.Euler(Math.PI, 0, 0);
  if (value === 2) return new THREE.Euler(0, 0, Math.PI / 2);
  if (value === 5) return new THREE.Euler(0, 0, -Math.PI / 2);
  if (value === 3) return new THREE.Euler(-Math.PI / 2, 0, 0);
  if (value === 4) return new THREE.Euler(Math.PI / 2, 0, 0);
  return new THREE.Euler(0, 0, 0);
}

function createToken(player: PowerCupPlayer, colorIndex: number) {
  const athlete = powerCupAthletes[player.activeAthlete!];
  const texture = new THREE.TextureLoader().load(athlete.image);
  texture.colorSpace = THREE.SRGBColorSpace;
  const token = new THREE.Group();
  token.userData.athleteId = player.activeAthlete;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.065, 10, 28), new THREE.MeshStandardMaterial({ color: playerColors[colorIndex % playerColors.length], roughness: 0.28, metalness: 0.1 }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.38;
  ring.castShadow = true;
  const contactShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 24),
    new THREE.MeshBasicMaterial({ color: 0x243542, transparent: true, opacity: 0.16, depthWrite: false }),
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.325;

  // A Sprite always billboards, so it cannot physically lie on the tile. The image plane
  // lives below a pivot at its feet: the pivot tips down while the player-colour base stays put.
  const artPivot = new THREE.Group();
  artPivot.position.y = 0.45;
  const billboard = new THREE.Group();
  billboard.position.y = 0.58;
  const art = new THREE.Mesh(
    new THREE.PlaneGeometry(1.16, 1.16),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.02, depthWrite: false, side: THREE.DoubleSide }),
  );
  art.renderOrder = 2;
  billboard.add(art);
  artPivot.add(billboard);
  const shield = new THREE.Mesh(new THREE.SphereGeometry(0.68, 18, 14), new THREE.MeshBasicMaterial({ color: 0x8ed7ff, transparent: true, opacity: 0.28, depthWrite: false }));
  shield.position.y = 0.78;
  shield.visible = false;
  token.userData.shield = shield;
  token.userData.artPivot = artPivot;
  token.userData.art = art;
  token.userData.billboard = billboard;
  token.userData.contactShadow = contactShadow;
  token.add(contactShadow, ring, artPivot, shield);
  return token;
}

export function PowerCupScene({ players, diceValue, diceRolling, resetLabel, onFallback }: PowerCupSceneProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const resetViewRef = useRef<() => void>(() => {});
  const playersRef = useRef(players);
  const diceRef = useRef({ value: diceValue, rolling: diceRolling });
  useEffect(() => { playersRef.current = players; }, [players]);
  useEffect(() => { diceRef.current = { value: diceValue, rolling: diceRolling }; }, [diceRolling, diceValue]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch {
      onFallback();
      return;
    }
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xe6f1f8);
    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
    camera.position.set(0, 12, 15);
    camera.lookAt(0, 0, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x7c9fb2, 2.65));
    const sun = new THREE.DirectionalLight(0xfff5da, 2.15);
    sun.position.set(-4, 11, 6);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.normalBias = 0.02;
    scene.add(sun);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minDistance = 8.8;
    controls.maxDistance = 24;
    controls.minPolarAngle = 0.66;
    controls.maxPolarAngle = 1.2;
    const starMeshes = createTrack(scene);
    const die = createDie(scene);
    type TokenState = {
      group: THREE.Group;
      target: THREE.Vector3;
      waypoints: THREE.Vector3[];
      position: number;
      downed: boolean;
      shielded: boolean;
      /** The billboard yaw is frozen during a fall so camera tracking cannot undo the tilt. */
      frozenYaw?: number;
      pose?: {
        fromTilt: number;
        toTilt: number;
        fromLean: number;
        toLean: number;
        fromArtRoll: number;
        toArtRoll: number;
        fromHeight: number;
        toHeight: number;
        startedAt: number;
      };
    };
    const tokens = new Map<string, TokenState>();
    let previousPlayers: readonly PowerCupPlayer[] | null = null;
    const syncTokens = () => {
      const source = playersRef.current;
      if (source === previousPlayers) return;
      previousPlayers = source;
      const grouped = new Map<number, PowerCupPlayer[]>();
      source.forEach((player) => {
        if (!player.activeAthlete || player.finishedAt !== undefined) return;
        grouped.set(player.position, [...(grouped.get(player.position) ?? []), player]);
      });
      const visible = new Set<string>();
      grouped.forEach((groupPlayers, tileIndex) => {
        groupPlayers.forEach((player, index) => {
          visible.add(player.id);
          const offset = [[-0.34, -0.3], [0.34, -0.3], [-0.34, 0.3], [0.34, 0.3]][index] ?? [0, 0];
          const positionFor = (position: number) => {
            const tile = powerCupTrack[Math.min(position, powerCupTrack.length - 1)];
            return new THREE.Vector3(tile.position[0] + offset[0], 0, tile.position[1] + offset[1]);
          };
          const target = positionFor(player.position);
          const existing = tokens.get(player.id);
          if (existing && existing.group.userData.athleteId === player.activeAthlete) {
            if (existing.position !== player.position) {
              const direction = Math.sign(player.position - existing.position);
              const steps = Math.min(Math.abs(player.position - existing.position), powerCupTrack.length - 1);
              existing.waypoints = Array.from({ length: steps }, (_, step) => positionFor(existing.position + direction * (step + 1)));
              existing.target.copy(existing.waypoints.shift() ?? target);
              existing.position = player.position;
            } else if (!existing.waypoints.length) existing.target.copy(target);
            if (existing.downed !== player.downed) {
              const artPivot = existing.group.userData.artPivot as THREE.Group;
              const art = existing.group.userData.art as THREE.Mesh;
              existing.pose = {
                fromTilt: artPivot.rotation.x,
                toTilt: player.downed ? FALL_TILT : 0,
                fromLean: artPivot.rotation.z,
                toLean: player.downed ? FALL_LEAN : 0,
                fromArtRoll: art.rotation.z,
                // The plane is physically resting on the tile. Rotate the printed cutout too,
                // so its prone pose remains legible from the classroom camera angle.
                toArtRoll: player.downed ? FALL_ART_ROLL : 0,
                fromHeight: artPivot.position.y,
                toHeight: player.downed ? 0.37 : 0.45,
                startedAt: performance.now(),
              };
              if (player.downed) existing.frozenYaw = (existing.group.userData.billboard as THREE.Group).rotation.y;
              else existing.frozenYaw = undefined;
              existing.downed = player.downed;
            }
            existing.shielded = player.protectionTurns > 0;
            return;
          }
          if (existing) scene.remove(existing.group);
          const token = createToken(player, source.indexOf(player));
          token.position.copy(target);
          const artPivot = token.userData.artPivot as THREE.Group;
          const contactShadow = token.userData.contactShadow as THREE.Mesh;
          if (player.downed) {
            artPivot.rotation.set(FALL_TILT, 0, FALL_LEAN);
            (token.userData.art as THREE.Mesh).rotation.z = FALL_ART_ROLL;
            artPivot.position.y = 0.37;
            contactShadow.scale.set(1.28, 0.72, 1);
          }
          scene.add(token);
          tokens.set(player.id, { group: token, target, waypoints: [], position: player.position, downed: player.downed, shielded: player.protectionTurns > 0 });
        });
      });
      tokens.forEach((token, id) => {
        if (!visible.has(id)) { scene.remove(token.group); tokens.delete(id); }
      });
      starMeshes.forEach((star, tileIndex) => {
        const eligible = source.filter((player) => player.activeAthlete && player.finishedAt === undefined);
        const claimedByEveryone = eligible.length > 0 && eligible.every((player) => player.collectedStarTiles.includes(tileIndex));
        star.visible = !claimedByEveryone;
      });
    };

    const resetCamera = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      camera.aspect = width / height;
      const verticalHalf = THREE.MathUtils.degToRad(camera.fov / 2);
      const requiredDistance = Math.max(8.25 / (Math.tan(verticalHalf) * camera.aspect), 6.35 / Math.tan(verticalHalf)) * 1.36;
      camera.position.set(0, requiredDistance * 0.62, requiredDistance * 0.78);
      controls.target.set(0, 0, 0);
      controls.update();
    };
    resetViewRef.current = resetCamera;
    const resize = () => {
      const { width, height } = host.getBoundingClientRect();
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      resetCamera();
      camera.updateProjectionMatrix();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();
    let frame = 0;
    let active = true;
    const render = () => {
      if (!active) return;
      frame += 1;
      syncTokens();
      const target = dieRotation(diceRef.current.value);
      if (diceRef.current.rolling) {
        die.rotation.x += 0.28;
        die.rotation.y += 0.34;
        die.rotation.z += 0.18;
        die.position.y = DIE_REST_HEIGHT + Math.abs(Math.sin(frame * 0.24)) * 0.32;
        die.scale.setScalar(1 + Math.abs(Math.sin(frame * 0.24)) * 0.06);
      } else {
        die.rotation.x += (target.x - die.rotation.x) * 0.16;
        die.rotation.y += (target.y - die.rotation.y) * 0.16;
        die.rotation.z += (target.z - die.rotation.z) * 0.16;
        die.position.y += (DIE_REST_HEIGHT - die.position.y) * 0.18;
        die.scale.setScalar(1);
      }
      const now = performance.now();
      tokens.forEach((token) => {
        const { group, target: tokenTarget, waypoints, shielded } = token;
        const moving = group.position.distanceTo(tokenTarget) > 0.06;
        group.position.lerp(tokenTarget, 0.24);
        if (!moving && waypoints.length) tokenTarget.copy(waypoints.shift()!);
        if (token.pose) {
          const progress = Math.min(1, (now - token.pose.startedAt) / 400);
          const eased = 1 - (1 - progress) ** 3;
          const artPivot = group.userData.artPivot as THREE.Group;
          const art = group.userData.art as THREE.Mesh;
          artPivot.rotation.x = THREE.MathUtils.lerp(token.pose.fromTilt, token.pose.toTilt, eased);
          artPivot.rotation.z = THREE.MathUtils.lerp(token.pose.fromLean, token.pose.toLean, eased);
          art.rotation.z = THREE.MathUtils.lerp(token.pose.fromArtRoll, token.pose.toArtRoll, eased);
          artPivot.position.y = THREE.MathUtils.lerp(token.pose.fromHeight, token.pose.toHeight, eased);
          if (progress === 1) token.pose = undefined;
        }
        const billboard = group.userData.billboard as THREE.Group;
        const cameraYaw = Math.atan2(camera.position.x - group.position.x, camera.position.z - group.position.z);
        if (token.downed) {
          // A fallen PNG is a real plane resting on the tile. Do not re-billboard it,
          // otherwise the camera-facing update makes the animal appear to stand again.
          token.frozenYaw ??= cameraYaw;
          billboard.rotation.y = token.frozenYaw;
        } else {
          token.frozenYaw = undefined;
          billboard.rotation.y = cameraYaw;
        }
        const contactShadow = group.userData.contactShadow as THREE.Mesh;
        const shadowScale = token.downed ? [1.28, 0.72] : [1, 1];
        contactShadow.scale.x += (shadowScale[0] - contactShadow.scale.x) * 0.2;
        contactShadow.scale.y += (shadowScale[1] - contactShadow.scale.y) * 0.2;
        const shield = group.userData.shield as THREE.Mesh;
        shield.visible = shielded;
      });
      controls.update();
      renderer.render(scene, camera);
      requestAnimationFrame(render);
    };
    render();
    const lost = () => onFallback();
    renderer.domElement.addEventListener("webglcontextlost", lost, { once: true });
    return () => {
      active = false;
      observer.disconnect();
      controls.dispose();
      renderer.domElement.removeEventListener("webglcontextlost", lost);
      renderer.dispose();
      scene.traverse((object) => {
        const mesh = object as THREE.Mesh;
        mesh.geometry?.dispose?.();
        const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(material) ? material : [material]).forEach((item) => item?.dispose?.());
      });
      host.replaceChildren();
    };
  }, [onFallback]);

  return <div className="power-cup-three-canvas">
    <div ref={hostRef} className="power-cup-three-stage" aria-label="Interactive three-dimensional Pinyin Power Cup board" />
    <button type="button" className="power-cup-three-reset" onClick={() => resetViewRef.current()} aria-label={resetLabel} title={resetLabel}>⌂</button>
  </div>;
}
