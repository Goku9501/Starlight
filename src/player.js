import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { getTerrainHeight, mapToWorld } from './terrain.js';
import { getWorldBounds } from './worldData.js';
import { ladders } from './harbor.js';
import { driverRig } from './driver.js';
import { createLocomotion } from './locomotion.js';

const WALK_SPEED = 1.92;
const SPRINT_SPEED = 5.6;
const JUMP_VELOCITY = 6.55;
const GRAVITY = -22.5;
const STEP_UP_MAX = 0.46;
const PLAYER_RADIUS = 0.42;

function shortestAngleDiff(cur, tgt) {
  let diff = ((tgt - cur + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

/**
 * Third-person Playable Character controller for Aurelia (1km x 1km).
 * Clones any loaded resident GLB (C01-C18) via SkeletonUtils so all 18 NPCs
 * stay completely independent, with smooth WASD/Arrow camera-relative motion,
 * Shift sprint, Space jump, surface/bridge/stair grounding, obstacle sliding,
 * and idle/walk/run skeletal animation blending.
 */
export function createPlayerController({
  scene,
  camera,
  controls,
  physics,
  characterRoutes,
  gltfCache,
  onBeforeTeleport = null,
  worldSize = getWorldBounds().size,
}) {
  const bounds = getWorldBounds(worldSize);
  const worldLimit = bounds.playerLimit;
  const halfWorld = bounds.half;
  const toWorld = (mx, my) => (worldSize === 1000 ? mapToWorld(mx, my) : { x: mx - halfWorld, z: halfWorld - my });
  const root = new THREE.Group();
  root.name = 'AureliaPlayer';
  root.visible = false;
  scene.add(root);

  // Soft foot contact in shaded streets, without a selection ring.
  const shadowGeo = new THREE.PlaneGeometry(0.81, 0.63).rotateX(-Math.PI / 2);
  const footShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){ v=uv-.5; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader:
        'varying vec2 v; void main(){ gl_FragColor=vec4(.08,.05,.03,.37*(1.-smoothstep(.0,.5,length(v)))); }',
    }),
  );
  footShadow.position.y = 0.018;
  root.add(footShadow);

  const rayOrigin = new THREE.Vector3();
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const wish = new THREE.Vector3();
  const probeDir = new THREE.Vector3();
  const prevPos = new THREE.Vector3();
  const deltaMove = new THREE.Vector3();

  let active = false;
  let currentIndex = 6; // Default to C07_TrailExplorer (index 6 in C01..C18)
  let currentId = 'C07';
  let currentName = 'C07 · Trail Explorer';
  let avatarObj = null;
  // Switching heroes should not repeatedly allocate dynamic garment
  // buffers and steering variants. Retain one playable rig per resident.
  const heroes = new Map();
  let pose;
  const velocity = new THREE.Vector3();
  let turnRate = 0;
  let yaw = 0;
  let speed = 0;
  let velY = 0;
  let grounded = true;
  let coyoteTimer = 0;
  let jumpQueued = 0;

  let swimming = false,
    climb = null,
    landing = 0,
    waterTime = 0,
    seated = null;
  const nearbyLadder = () =>
    ladders.find(
      (l) =>
        l.y > root.position.y + 0.34 &&
        Math.hypot(l.x - root.position.x, l.z - root.position.z) < (l.y < 1 ? 1.55 : 2.5) &&
        (!swimming || l.y < 1),
    );
  function climbOut() {
    const l = nearbyLadder();
    if (!l || climb) return false;
    const dest = physics.safe(
      l.x + Math.sin(l.yaw) * 0.89,
      l.z + Math.cos(l.yaw) * (l.y > 1 ? 1.41 : 1.12),
      l.y + 0.08,
      null,
      0.26,
    );
    if (!dest || Math.abs(l.y - dest.y) > 0.25) return false;
    climb = { start: root.position.clone(), l, dest, time: 0 };
    grounded = false;
    swimming = false;
    velocity.set(0, 0, 0);
    velY = jumpQueued = speed = 0;
    return true;
  }
  const benches = [306, 596].flatMap((x) => [-6, 6].map((u) => ({ x: x + u - 500, z: -85.49, y: 33.04 })));
  const benchNear = () =>
    benches.find(
      (b) =>
        Math.hypot(b.x - root.position.x, b.z - root.position.z) < 1.83 &&
        Math.abs(b.y - root.position.y) < 0.25,
    );
  function bench() {
    if (seated) {
      const s = seated;
      seated = null;
      setWorldPose(s.origin.x, s.origin.y, s.origin.z, Math.PI);
      return true;
    }
    const b = benchNear();
    if (!grounded || !b) return false;
    seated = { b, origin: root.position.clone(), t: 0 };
    return true;
  }
  function hint() {
    if (seated) return 'E  ·  Stand';
    if (benchNear()) return 'E  ·  Sit';
    if (climb) return 'Climbing';
    if (nearbyLadder()) return 'E  ·  Climb ladder';
    if (swimming) return 'Swim toward a beach or pier ladder';
    return '';
  }
  let driver;
  function enableShadows(obj) {
    obj.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
  }

  const sampleGroundY = physics.ground;
  function collidesAt(nx, y, nz, dx, dz) {
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) return false;
    if (physics.occupied(nx, y, nz, 0.34)) return true;
    probeDir.set(dx / length, 0, dz / length);
    const reach = length + PLAYER_RADIUS;
    for (const side of [-0.24, 0, 0.24])
      for (const height of [0.51, 1.28]) {
        rayOrigin.set(root.position.x + side * probeDir.z, y + height, root.position.z - side * probeDir.x);
        if (physics.distance(rayOrigin, probeDir, reach, 'wall') < reach) return true;
      }
    return false;
  }

  async function setCharacterByIndex(index) {
    const total = characterRoutes.length;
    if (!total) return false;
    const wrapped = ((index % total) + total) % total;

    // Find first available loaded character starting from wrapped index
    for (let offset = 0; offset < total; offset++) {
      const idx = (wrapped + offset) % total;
      const spec = characterRoutes[idx];
      const gltf = await gltfCache.get(spec.file)?.catch(() => null);
      if (!gltf) continue;

      if (avatarObj) {
        seatDriver(null);
        root.remove(avatarObj);

        avatarObj = null;
      }
      currentIndex = idx;
      currentId = spec.id;
      currentName = spec.name;
      if (!heroes.has(currentId)) {
        const clone = SkeletonUtils.clone(gltf.scene);
        clone.visible = true;
        clone.position.set(0, 0, 0);
        clone.rotation.set(0, 0, 0);
        clone.scale.setScalar(1);
        enableShadows(clone);
        root.add(clone);
        const motion = createLocomotion(clone, currentId);
        heroes.set(currentId, { clone, motion, rig: driverRig(clone, currentId, root, motion) });
      }
      const stored = heroes.get(currentId);
      avatarObj = stored.clone;
      if (avatarObj.parent !== root) root.add(avatarObj);
      pose = stored.motion;
      driver = stored.rig;
      pose.reset?.();
      return true;
    }
    return false;
  }

  function seatDriver(vehicle) {
    driver?.attach?.(vehicle);
  }
  function updateDriver(vehicle, dt, transfer) {
    driver?.drive?.(vehicle, dt, transfer);
  }
  function stepTo(position, heading, dt) {
    const distance = root.position.distanceTo(position);
    root.position.copy(position);
    const turn = shortestAngleDiff(yaw, heading);
    yaw += turn * (1 - Math.exp(-dt * 15));
    root.rotation.y = yaw;
    pose(dt, distance / Math.max(0.001, dt), true, 0, turn * 6);
  }

  function teleportToMap(mx, my, refY, yawAtDestination = yaw) {
    const w = toWorld(mx, my);
    onBeforeTeleport?.(w.x, w.z);
    for (const r of [0, 1.3, 2.8, 4.5]) {
      for (let i = 0; i < (r ? 12 : 1); i++) {
        const x = w.x + r * Math.cos((i * Math.PI) / 6),
          z = w.z + r * Math.sin((i * Math.PI) / 6);
        const spot = physics.safe(x, z, refY ?? Math.max(1.1, getTerrainHeight(x, z) + 2.1));
        if (!spot) continue;
        setWorldPose(x, spot.y, z, yawAtDestination);
        return true;
      }
    }
    return false;
  }

  function snapCameraBehind() {
    const focusY = root.position.y + 1.18;
    controls.target.set(root.position.x, focusY, root.position.z);
    const dist = 4.35;
    camera.position.set(
      root.position.x - Math.sin(yaw) * dist,
      root.position.y + 2.12,
      root.position.z - Math.cos(yaw) * dist,
    );
  }

  function spawnDefault() {
    // Spawn on sunlit Harbor Boulevard promenade facing north toward Old Town & Downtown!
    yaw = Math.PI; // -Z (North)
    root.rotation.y = yaw;
    if (!teleportToMap(472, 186)) teleportToMap(479, 186);
  }

  function setWorldPose(x, y, z, newYaw = yaw) {
    swimming = false;
    climb = seated = null;
    landing = 0;
    jumpQueued = 0;
    coyoteTimer = 0;
    root.position.set(x, y, z);
    pose?.reset?.();
    yaw = newYaw;
    root.rotation.y = yaw;
    velY = 0;
    grounded = true;
    velocity.set(0, 0, 0);
    speed = 0;
    if (active) snapCameraBehind();
  }

  function enterPlayMode() {
    if (!avatarObj) return false;
    root.visible = true;
    active = true;
    footShadow.visible = true;
    pose?.reset?.();
    snapCameraBehind();
    return true;
  }

  function exitPlayMode() {
    root.visible = false;
    active = false;
    footShadow.visible = false;
    velocity.set(0, 0, 0);
    speed = 0;
    jumpQueued = 0;
  }

  function triggerJump() {
    if (active) {
      jumpQueued = 0.135;
    }
  }

  function update(dt, keys) {
    if (!avatarObj) return;

    if (!active || dt <= 0) return;
    prevPos.copy(root.position);

    if (seated) {
      if (['a', 's', 'w', 'd', 'arrowup', 'arrowdown', 'arrowright', 'arrowleft'].some((k) => keys.has(k))) {
        bench();
        return;
      }
      const { b, origin } = seated;
      seated.t += dt;
      const t = THREE.MathUtils.smoothstep(seated.t, 0, 0.64);

      root.position.lerpVectors(
        origin,
        new THREE.Vector3(b.x, b.y + 0.5 - (pose.hipHeight ?? 0.9), b.z - 0.06),
        t,
      );
      root.rotation.y = yaw += shortestAngleDiff(yaw, Math.PI) * Math.min(1, dt * 10);
      pose(dt, 0, true, 0, 0, 0, null, 0, { sit: t });
      footShadow.visible = false;
      carryCamera(dt);
      return;
    }
    waterTime += dt;
    landing = Math.max(0, landing - dt);
    if (climb) {
      const { l, dest, start } = climb;
      climb.time += dt;
      const u = climb.time / (1.16 + 0.36 * l.y),
        smooth = THREE.MathUtils.smoothstep;
      const a = smooth(u, 0, 0.29),
        b = smooth(u, 0.76, 1);
      const x = l.x - Math.sin(l.yaw) * 0.39,
        z = l.z - Math.cos(l.yaw) * 0.39;
      root.position.set(
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(start.x, x, a), dest.x, b),
        THREE.MathUtils.lerp(start.y, dest.y, smooth(u, 0.18, 0.84)) + 0.1 * Math.sin(Math.PI * b),
        THREE.MathUtils.lerp(THREE.MathUtils.lerp(start.z, z, a), dest.z, b),
      );
      root.rotation.y = yaw += shortestAngleDiff(yaw, l.yaw) * Math.min(1, dt * 12);
      pose(dt, 0, false, 0, 0, 0, null, 0, { climb: u });
      footShadow.visible = false;
      carryCamera(dt);
      if (u >= 1) {
        grounded = true;
        climb = null;
        pose.reset?.();
      }
      return;
    }
    // 1. Camera-relative directional input (WASD + Arrow keys)
    const forwardIn =
      (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
    const strafeIn =
      (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    const sprinting = keys.has('shift');

    camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
    fwd.normalize();
    right.crossVectors(fwd, THREE.Object3D.DEFAULT_UP).normalize();

    wish.set(0, 0, 0);
    wish.addScaledVector(fwd, forwardIn);
    wish.addScaledVector(right, strafeIn);
    const hasInput = wish.lengthSq() > 1e-4;
    if (hasInput) wish.normalize();

    // Lead a reversal with the eyes and shoulders, plant, then push
    // off the other leg. Turning at rest must not depend on linear speed.
    const strafe = keys.has('q') && !swimming;
    const heading = strafe ? Math.atan2(fwd.x, fwd.z) : hasInput ? Math.atan2(wish.x, wish.z) : yaw;
    const angle = shortestAngleDiff(yaw, heading);
    turnRate = hasInput ? THREE.MathUtils.clamp(angle * 14, -11.6, 11.6) : 0;
    const rotation = turnRate * dt;
    yaw += rotation;
    root.rotation.y = yaw;
    const alignment = grounded ? THREE.MathUtils.smoothstep(Math.cos(angle), -0.8, 0.8) : 1;
    const effort = swimming
      ? sprinting
        ? 2.65
        : 1.45
      : strafe
        ? 1.62
        : sprinting
          ? SPRINT_SPEED
          : WALK_SPEED;
    const targetSpeed = hasInput ? effort * (strafe ? 1 : alignment) * (1 - landing * 2.2) : 0;
    // Carry momentum through turns and brake before reversing direction.
    const response = swimming ? 4.7 : grounded ? (hasInput && alignment > 0.5 ? 9.5 : 16) : 2.4;
    velocity.lerp(wish.multiplyScalar(targetSpeed), 1 - Math.exp(-response * dt));
    speed = velocity.length();
    // 2. Horizontal movement with wall sliding & shoreline guard
    if (speed > 0.04) {
      const dx = velocity.x * dt;
      const dz = velocity.z * dt;

      const tryMove = (mx, mz) => {
        const nx = THREE.MathUtils.clamp(root.position.x + mx, -worldLimit, worldLimit);
        const nz = THREE.MathUtils.clamp(root.position.z + mz, -worldLimit, worldLimit);
        const nextGround = sampleGroundY(nx, nz, root.position.y);
        // Prevent walking into deep sea or up near-vertical cliff faces
        if (nextGround >= -0.06 && physics.wet(nx, nz, nextGround)) return false;
        if (swimming && nextGround > -0.06 && nextGround > root.position.y + STEP_UP_MAX) return false;
        // Swimmers must surface at the edge, never below a pier or a quay.
        if ((swimming || root.position.y < 0.3) && nextGround < 0 && sampleGroundY(nx, nz, 2.35) > 0)
          return false;
        if (nextGround - root.position.y > STEP_UP_MAX) return false;
        if (collidesAt(nx, root.position.y, nz, nx - root.position.x, nz - root.position.z)) return false;
        root.position.x = nx;
        root.position.z = nz;
        return true;
      };

      if (!tryMove(dx, dz)) {
        // Axis-separated wall sliding
        tryMove(dx, 0);
        tryMove(0, dz);
      }
    }

    // 3. Vertical jump, gravity & ground snapping
    if (grounded) coyoteTimer = 0.12;
    else coyoteTimer = Math.max(0, coyoteTimer - dt);

    if (jumpQueued && !swimming && coyoteTimer > 0) {
      velY = JUMP_VELOCITY;
      grounded = false;
      coyoteTimer = 0;
      jumpQueued = 0;
    }

    jumpQueued = Math.max(0, jumpQueued - dt);
    const groundY = sampleGroundY(root.position.x, root.position.z, root.position.y);
    const floatY =
      (currentId === 'C01' ? -0.68 : currentId === 'C02' ? -0.91 : -1.18) + Math.sin(waterTime * 3.6) * 0.042;
    swimming = groundY < floatY && root.position.y <= floatY + 0.1;
    if (swimming) {
      grounded = false;
      velY = 0;
      root.position.y = floatY;
      jumpQueued = coyoteTimer = 0;
    } else if (!grounded) {
      velY += GRAVITY * dt;
      root.position.y += velY * dt;
      if (root.position.y <= groundY) {
        if (velY < -8) landing = Math.min(0.33, (-velY - 8) * 0.032);
        root.position.y = groundY;
        velY = 0;
        grounded = true;
      }
    } else {
      // Follow slopes/stairs smoothly, or fall cleanly off ledges > 0.6m
      const drop = root.position.y - groundY;
      if (drop > 0.65) {
        grounded = false;
      } else {
        root.position.y = THREE.MathUtils.lerp(root.position.y, groundY, Math.min(1, dt * 22));
      }
    }

    const actualSpeed = Math.hypot(root.position.x - prevPos.x, root.position.z - prevPos.z) / dt;
    const c = Math.cos(yaw),
      s = Math.sin(yaw);
    function surface(side, along) {
      const { x, y, z } = root.position;
      return sampleGroundY(x + c * side + s * along, z - s * side + c * along, y, 0.24) - y;
    }
    pose(
      dt,
      actualSpeed,
      grounded,
      velY,
      turnRate,
      THREE.MathUtils.clamp(angle * 0.51, -0.8, 0.8),
      surface,
      0,
      { swimming, strafe: strafe ? strafeIn : 0, back: strafe && forwardIn < 0 },
    );

    footShadow.visible = grounded;
    footShadow.position.y = groundY - root.position.y + 0.018;
    if (grounded && actualSpeed < 0.01) velocity.set(0, 0, 0);

    carryCamera(dt);
  }
  function carryCamera(dt) {
    // 5. Carry OrbitControls camera & target smoothly along with player displacement!
    // This lets the player freely drag-orbit 360° and zoom around their character while running!
    deltaMove.subVectors(root.position, prevPos);
    deltaMove.y = (root.position.y + 1.18 - controls.target.y) * (1 - Math.exp(-14 * dt));
    camera.position.add(deltaMove);
    controls.target.add(deltaMove);
  }

  return {
    root,
    isActive: () => active,
    getInfo: (result = {}) => {
      result.active = active;
      result.id = currentId;
      result.name = currentName;
      result.index = currentIndex;
      result.x = root.position.x;
      result.y = root.position.y;
      result.z = root.position.z;
      result.mx = result.x + halfWorld;
      result.my = halfWorld - result.z;
      result.yaw = yaw;
      result.speed = speed;
      result.grounded = grounded;
      result.sitting = !!seated;
      result.swimming = swimming;
      result.climbing = !!climb;
      result.landing = landing;
      return result;
    },
    stepTo,
    climbOut,
    hint,
    bench,
    seatDriver,
    updateDriver,
    setCharacterByIndex,
    nextCharacter: () => setCharacterByIndex(currentIndex + 1),
    prevCharacter: () => setCharacterByIndex(currentIndex - 1),
    spawnDefault,
    teleportToMap,
    setWorldPose,
    enterPlayMode,
    exitPlayMode,
    triggerJump,
    cancelJump: () => {
      jumpQueued = 0;
      velocity.set(0, 0, 0);
      speed = 0;
    },
    update,
  };
}
