import * as T from 'three';
import { detourSteps } from './footpaths.js';
import { ROAD_NETWORK } from './routes.js';

const { smoothstep, clamp, damp } = T.MathUtils;
const vec = () => new T.Vector3();
const delta = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
const point = ([x, n, y]) => new T.Vector3(x - 500, y, 500 - n);

// The public foot network connects local circuits to crossings, paths and
// services. The road shoulder follows the surveyed grade at every bend.
function network(people, physics, hour) {
  const nodes = [],
    stops = [];
  function node(p, label) {
    const n = { p, links: [], id: nodes.length, label, visits: 0 };
    nodes.push(n);
    if (label) stops.push(n);
    return n;
  }
  function link(a, b, check = true) {
    const d = a.p.distanceTo(b.p);
    if (a === b || a.links.some((e) => e.to === b)) return;
    const segment = { checked: !check, clear: true };
    a.links.push({ to: b, d, segment });
    b.links.push({ to: a, d, segment });
  }
  function chain(coords) {
    let prev;
    for (const c of coords) {
      const p = point(c);
      const n = nodes.find((n) => n.p.distanceToSquared(p) < 0.01) || node(p, c[3]);
      if (prev) link(prev, n);
      prev = n;
    }
  }
  // The three stair streets and crosswalk. Their ends meet at the café.
  chain([
    [448, 159, 0.89, 'West pier'],
    [448, 166, 2.2, 'West pier entrance'],
    [448, 173, 2.2, 'Ferry quay'],
    [472, 173, 2.2, 'Promenade'],
    [498, 173, 2.2, 'East quay'],
    [498, 166, 2.2, 'Marina entrance'],
    [498, 159, 0.89, 'Marina'],
  ]);
  chain([
    [472, 173, 2.2],
    [472, 180, 1.94, 'Beach path'],
    [472, 190, 1.8],
    [472, 196, 1.92, 'Lower steps'],
    [476.12, 196, 2.01],
    [476.12, 216, 4.17, 'Bell lane'],
    [476.12, 236, 6.7, 'Hill garden'],
    [476, 244, 7.68],
  ]);
  for (const [n, y] of [
    [196, 2.67],
    [216, 5.07],
    [236, 7.67],
  ]) {
    const h = n === 196 ? 2.01 : n === 216 ? 4.17 : 6.7;
    chain([
      [424, n, y, 'West pergola'],
      [442, n, y],
      [461, n, y, 'Terrace'],
      [467.88, n, h],
      [476.12, n, h],
      [483, n, y, 'Taverna'],
      [498, n, y],
      [520, n, y, 'East pergola'],
    ]);
  }
  for (const x of [424, 520])
    chain([
      [x, 196, 2.67],
      [x, 216, 5.07],
      [x, 236, 7.67],
    ]);
  chain([
    [497, 348, 9.65, 'Canal'],
    [519, 348, 9.61, 'Trading gate'],
    [544, 348, 9.595, 'Fruit market'],
    [570, 348, 9.61, 'East bridge'],
    [598, 348, 9.62, 'Botanical garden'],
  ]);
  chain([
    [544, 337, 9.6, 'Spice stall'],
    [544, 348, 9.595],
    [544, 359, 9.6, 'Bakery'],
  ]);
  chain([
    [544, 484, 27.8],
    [544, 516, 28.08, 'Tram avenue'],
    [544, 521, 28.1],
    [533, 521, 28.1],
    [533, 543, 28.1],
    [544, 543, 28.1],
    [555, 543, 28.1],
    [555, 521, 28.1],
    [544, 521, 28.1],
  ]);
  chain([
    [544, 543, 28.1],
    [544, 548, 28.08, 'Fountain'],
    [544, 580, 28.1, 'Transit hub'],
    [544, 585.23, 28.14],
    [563, 585.23, 28.1],
    [577, 585.23, 28.1, 'Station'],
    [584.83, 583.33, 28.1],
    [590.13, 583.33, 30.56],
    [591.12, 583.33, 30.56],
    [596.85, 583.33, 33.04],
    [596.85, 586.2, 33.04, 'East platform'],
  ]);
  chain([
    [713.8, 219, 9.65, 'Panorama'],
    [724, 219, 9.65],
    [724, 215.5, 9.65, 'Coffee counter'],
  ]);
  chain([
    [724, 219, 9.65],
    [733.8, 219, 9.65, 'Coastal rest'],
  ]);
  chain([
    [138, 86, 6.55, 'Light station'],
    [154, 92, 6.56],
    [158, 87, 6.56],
    [170, 87, 2.32],
    [175.5, 87, 2.22],
    [178, 87, 0.89],
    [180, 87, 0.89, 'Island ferry'],
  ]);
  chain([
    [151, 900, 121.06, 'Planetarium'],
    [151, 897, 121.06],
    [165, 896, 121.02, 'Observation trail'],
  ]);
  const { pts } = ROAD_NETWORK[2];
  const arterial = [[476, 244, 7.68]];
  for (let i = 2; i < pts.length - 2; i += 3) {
    const [x, n, y] = pts[i],
      [u, v] = pts[i + 1];
    if (n < 246) continue;
    if (x > 543) break;
    const s = 2.77 / Math.hypot(u - x, v - n);
    const p = [x + (v - n) * s, n - (u - x) * s, y];
    if (n > 347 && arterial.at(-1)[1] < 347) arterial.push([497, 348, 9.65]);
    arterial.push(p);
  }
  chain([...arterial, [544, 484, 27.8]]);
  for (const w of people) {
    const local = w.path.points
      .slice(0, -1)
      .map((p, i) => node(p, i % 7 === 0 ? w.obj.userData.assetMeta.district : null));
    w.at = local[0];
    w.avoid = new Map();
    w.reroutes = 0;
    w.bypass = [];
    w.nextSearch = 0;
    w.home = w.at;
    w.trips = 0;
    w.route = [];
    w.blocked = 0;
    w.stall = 0;
    w.action = 'walking';
    local.forEach((n, i) => link(n, local[(i + 1) % local.length], false));
    const neighbors = new Map();
    for (const a of local) {
      for (const b of nodes) {
        if (b.id >= local[0].id || Math.abs(a.p.y - b.p.y) > 1.05) continue;
        const d = a.p.distanceTo(b.p);
        if (d < 13 && d < (neighbors.get(b)?.d ?? Infinity)) neighbors.set(b, { a, d });
      }
    }
    // Parallel paths need only a few well-spaced junctions.
    const used = [];
    for (const [b, { a }] of [...neighbors].sort((x, y) => x[1].d - y[1].d)) {
      if (used.some((p) => p.distanceTo(b.p) < 3.4)) continue;
      used.push(b.p);
      link(a, b);
      if (used.length >= 5) break;
    }
  }
  // Validate links lazily, excluding moving actors. A queue at the crossing
  // must never permanently disconnect a sidewalk. Cache the result both ways.
  function* pass(a, { segment, to }) {
    const count = Math.ceil(a.p.distanceTo(to.p) / 0.36);
    const sample = vec();
    let y = a.p.y;
    for (let j = 1; j <= count; j++) {
      yield;
      // A second walker may have completed the same link in the meantime.
      if (segment.checked) return segment.clear;
      sample.lerpVectors(a.p, to.p, j / count);
      const floor = physics.safe(sample.x, sample.z, y, null, 0.26, true);
      if (!floor || Math.abs(y - floor.y) > 0.43 || Math.abs(sample.y - floor.y) > 0.58) {
        segment.checked = true;
        return (segment.clear = false);
      }
      y = floor.y;
    }
    segment.checked = true;
    return (segment.clear = Math.abs(y - to.p.y) < 0.39);
  }
  // Dijkstra over verified edges. Penalize previously visited and congested
  // destinations. Each resident has a different, repeatable set of preferences.
  function* plan(w, time) {
    const from = w.at,
      dist = new Map([[from, 0]]),
      prev = new Map(),
      open = [from];
    const now = hour();
    const preferred =
      now > 17
        ? /garden|pergola|promenade|coffee|pier|Home/i
        : now < 9
          ? /bakery|station|market|counter|avenue|platform/i
          : w.person === 15
            ? /platform|station|transit/i
            : [2, 5, 11, 14, 17].includes(w.person)
              ? /orchard|bakery|market|botanical|grocer/i
              : [3, 9, 12, 18].includes(w.person)
                ? /pier|marina|quay|landing|ferry|station/i
                : /fountain|arcade|observatory|terrace/i;
    const range = w.trips === 0 ? 35 : w.trips % 5 === 3 ? 330 : 62;
    let best = -1,
      goal;
    while (open.length) {
      yield;
      let k = 0;
      for (let i = 1; i < open.length; i++) if (dist.get(open[i]) < dist.get(open[k])) k = i;
      const a = open.splice(k, 1)[0],
        cost = dist.get(a);
      if (a.label && cost > 2.8) {
        const score =
          ((((0.28 + Math.sin(a.id * 31.71 + w.person * 6.37 + w.trips * 4.1 + time * 0.025) ** 2) *
            (a.label !== from.label ? 2 : 1) *
            (preferred.test(a.label) ? 2.35 : 1) *
            (now >= 19 && a === w.home ? 6 : 1)) /
            (1 + people.filter((o) => o !== w && o.goal === a).length)) *
            Math.min(cost / 12, 1)) /
          (1 + 0.2 * a.visits + (a === w.previous ? 4 : 0));
        if (score > best) {
          goal = a;
          best = score;
        }
      }
      for (const e of a.links) {
        if ((w.avoid.get(e.to) || 0) > time) continue;
        const d = cost + e.d;
        if (d > range || d >= (dist.get(e.to) ?? Infinity)) continue;
        if (!(e.segment.checked ? e.segment.clear : yield* pass(a, e))) continue;
        dist.set(e.to, d);
        prev.set(e.to, a);
        if (!open.includes(e.to)) open.push(e.to);
      }
    }
    if (!goal) return;
    // Stop at the quay before descending to the pier. Only one passenger
    // should approach each narrow landing at a time.
    if (/^(West pier|Marina)$/.test(goal.label) && from !== prev.get(goal)) goal = prev.get(goal);
    goal.visits++;
    w.goal = goal;
    w.previous = from;
    for (let a = goal; a !== from; a = prev.get(a)) w.route.unshift(a);
  }
  return { nodes, stops, plan };
}

export function createCitizens(actors, physics, player, fleet, hour = () => 10.5) {
  const people = actors.filter((w) => w.isCharacter),
    traffic = actors.filter((w) => w.road);
  const graph = network(people, physics, hour);
  const dir = vec(),
    next = vec(),
    offset = vec(),
    head = vec();
  let time = 0,
    lastPlan = -1;
  const up = T.Object3D.DEFAULT_UP;
  function canSee(a, b) {
    offset.subVectors(b, a);
    const gap = offset.length();
    if (gap < 0.01 || Math.abs(offset.y) > 1.45) return false;
    return physics.distance(head.copy(a).addScaledVector(up, 1.29), offset.normalize(), gap, 'wall') >= gap;
  }
  function split(w) {
    if (w.partner) {
      w.partner.partner = null;
      w.partner = null;
    }
  }
  function greet() {
    if (!player.isActive() || fleet.isDriving()) return;
    const p = player.root.position;
    let near,
      dist = 4.1;
    for (const w of people) {
      const gap = w.obj.position.distanceTo(p);
      if (gap >= dist || w.escape || w.detour || time < w.greetUntil || !canSee(p, w.obj.position)) continue;
      near = w;
      dist = gap;
    }
    if (!near) return;
    split(near);
    near.rest = 2.05;
    near.greetUntil = time + 1.9;
    near.socialAfter = time + 8;
    return near.obj.userData.assetMeta.name.replace(/^C[0-9]+ · /, '');
  }
  function safe(w, p) {
    const spot = physics.safe(p.x, p.z, w.obj.position.y, w.obj, 0.28);
    if (!spot || Math.abs(spot.y - w.obj.position.y) > 0.43) return false;
    p.y = spot.y;
    return true;
  }
  function risk(w, car, yaw, speed, width, length) {
    const pos = w.obj.position;
    offset.subVectors(pos, car.position);
    if (Math.abs(offset.y) > 2.1) return false;
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const along = (offset.x * s + offset.z * c) * Math.sign(speed) - length;
    const side = offset.x * c - offset.z * s;
    // A rotated walker's corners extend beyond its circular walking radius.
    // Clear the side of a stopped car too, or neither actor can move again.
    const beside = Math.abs(side) < width + 0.61 && Math.abs(offset.x * s + offset.z * c) < length + 0.62;
    if (
      !beside &&
      (Math.abs(speed) < 1.4 || along < -0.45 || along > Math.abs(speed) * 1.18 + 1.2 || Math.abs(side) > width + 1)
    ) return false;
    // Don't flee a car on the other side of a wall or balustrade.
    if (!canSee(pos, car.position)) return false;
    const sign = Math.sign(side) || 1;
    // On narrow paths the preferred landing can be outside a railing.
    // Try a closer shoulder that still clears the vehicle's footprint.
    for (const k of [sign, -sign, sign * 2, -sign * 2]) {
      const direction = Math.sign(k);
      if (beside && direction !== sign) continue;
      const p = vec()
        .set(c * direction, 0, -s * direction)
        .multiplyScalar(width + (Math.abs(k) === 1 ? 1.25 : 0.68) - side * direction)
        .add(pos);
      if (!safe(w, p)) continue;
      w.detour = p;
      split(w);
      w.bypass.length = 0;
      w.greetUntil = 0;
      w.escape = 0.94;
      w.rest = 0;
      return true;
    }
    return false;
  }
  // Share one CPU budget across the population, with fair turns for both
  // long journeys and short detours. Keep the current path until a result is
  // complete and discard work obsoleted by a moving obstacle or a dodge.
  const jobs = [];
  function schedule(w, task) {
    w.searching = true;
    jobs.push({ w, task });
  }
  function runJobs() {
    if (!jobs.length) return;
    const end = performance.now() + 1.65;
    let steps = 256;
    do {
      const job = jobs.shift();
      if (job.task.next().done) job.w.searching = false;
      else jobs.push(job);
    } while (jobs.length && --steps && performance.now() < end);
  }
  function* bypass(w, hero) {
    const goal = w.route[0],
      origin = w.obj.position.clone();
    const route = yield* detourSteps(physics, w.obj, goal.p, hero);
    if (w.route[0] !== goal || w.detour || w.escape || w.obj.position.distanceToSquared(origin) > 0.09)
      return;
    if (route) {
      w.bypass = route;
      w.reroutes++;
    } else if (w.at !== goal && w.at.links.length > 1) {
      w.avoid.set(goal, time + 7);
      w.bypass.length = 0;
      w.route = [w.at];
      w.reroutes++;
    }
  }
  function blocked(w, p, hero, heroGap) {
    return (
      physics.occupied(p.x, p.y, p.z, 0.33, w.obj) ||
      (hero &&
        Math.abs(hero.position.y - p.y) < 2 &&
        Math.hypot(hero.position.x - p.x, hero.position.z - p.z) < Math.min(0.78, heroGap - 0.000001))
    );
  }
  const poseState = { work: false },
    heroInfo = {};
  const stance = vec();
  let stanceSin = 0,
    stanceCos = 1;
  function floor(x, z) {
    return (
      physics.ground(
        stance.x + stanceCos * x + stanceSin * z,
        stance.z - stanceSin * x + stanceCos * z,
        stance.y,
        0.28,
      ) - stance.y
    );
  }
  function tick(w, dt, hero, car) {
    const pos = w.obj.position;
    if (!w.route.length && !w.searching) schedule(w, graph.plan(w, time));
    if (
      w.partner &&
      (w.rest <= 0 || w.partner.rest <= 0 || w.partner.obj.position.distanceToSquared(pos) > 7)
    )
      split(w);
    const crossing = Math.abs(pos.x + 28) < 2.1 && Math.abs(pos.z - 314) < 5.5;
    if (crossing || (Math.abs(pos.z + 80) < 3.5 && Math.abs(pos.x - 44) < 2)) {
      w.rest = 0;
      split(w);
    }
    // Only greet on the sidewalk, with a clear line of sight. A shared
    // cooldown prevents two neighbours from locking each other in place.
    if (
      !w.detour &&
      !w.partner &&
      !w.escape &&
      time > (w.socialAfter || 6) &&
      w.rest > 0.45 &&
      !(Math.abs(pos.x + 28) < 2 && Math.abs(pos.z - 314) < 5)
    ) {
      for (const other of people) {
        if (other === w || other.partner || other.detour || other.escape || time < (other.socialAfter || 6))
          continue;
        offset.subVectors(other.obj.position, pos);
        const gap = offset.length();
        if (gap < 1.05 || gap > 2.5 || Math.abs(offset.y) > 0.45) continue;
        if (
          physics.distance(
            head.copy(pos).addScaledVector(T.Object3D.DEFAULT_UP, 1.18),
            offset.normalize(),
            gap,
            'wall',
          ) < gap
        )
          continue;
        other.partner = w;
        w.partner = other;
        other.rest = w.rest = 2.6;
        other.socialAfter = w.socialAfter = time + 23;
        break;
      }
    }
    if (!crossing && !w.partner && w.dist >= w.nextStop) {
      w.rest = 1.25 + ((w.person * 0.83 + w.dist) % 2.9);
      w.nextStop += 11 + ((w.dist * 0.65 + w.person * 2.2) % 17);
    }
    w.rest = Math.max(0, w.rest - dt);
    w.escape = Math.max(0, (w.escape || 0) - dt);
    if (!w.escape) {
      if (car) risk(w, car.root, car.yaw, car.speed, car.spec.halfW, car.spec.halfL);
      if (!w.escape)
        for (const a of traffic) if (risk(w, a.obj, a.obj.rotation.y, a.pace, a.halfW, a.halfL)) break;
    }
    // Resolve the oncoming walker before the two collision radii touch.
    // Even if a player has pushed against the personal-space buffer, an
    // outward step is still legal, so neither actor can trap the other.
    const heroGap = hero ? Math.hypot(hero.position.x - pos.x, hero.position.z - pos.z) : Infinity;
    if (hero && !car && !w.escape && !w.detour && heroGap < 2.85 && canSee(pos, hero.position)) {
      const { yaw, speed: approach } = player.getInfo(heroInfo);
      const sx = Math.sin(yaw),
        cz = Math.cos(yaw);
      const dx = pos.x - hero.position.x,
        dz = pos.z - hero.position.z;
      const fore = dx * sx + dz * cz,
        lateral = dx * cz - dz * sx;
      if (Math.abs(lateral) < 0.87 && fore > -0.08 && fore < 0.89 + approach * 0.49) {
        const sign = Math.sign(lateral) || 1;
        for (const side of [sign, -sign]) {
          const landing = pos.clone().addScaledVector(offset.set(cz, 0, -sx), 1.28 * side - lateral);
          if (!safe(w, landing) || !canSee(pos, landing)) continue;
          split(w);
          w.rest = 0;
          w.greetUntil = 0;
          w.detour = landing;
          w.stepAside = true;
          break;
        }
      }
    }
    if (!w.detour || w.escape) w.stepAside = false;
    // Traffic and sidestep reactions must remain immediate while waiting on a path.
    if (!w.route.length && !w.detour) {
      w.pace = 0;
      w.action = 'yielding';
      w.pose(dt, 0);
      return;
    }
    const target = w.detour || w.bypass[0] || w.route[0].p;
    let gaze = 0,
      watch = false;
    if (hero) {
      head.subVectors(hero.position, pos);
      if (head.lengthSq() < 24 && Math.abs(head.y) < 2 && canSee(pos, hero.position)) {
        head.subVectors(hero.position, pos);
        const a = delta(w.obj.rotation.y, Math.atan2(head.x, head.z));
        if (Math.abs(a) < 2.45) {
          gaze = clamp(a, -0.84, 0.84);
          watch = true;
        }
      }
    }
    dir.subVectors(target, pos);
    dir.y = 0;
    const left = dir.length();
    dir.normalize();
    let yaw = Math.atan2(dir.x, dir.z);
    let turn = delta(w.obj.rotation.y, yaw);
    let speed = w.speed * (0.35 + 0.65 * smoothstep(Math.cos(turn), -0.6, 0.93));
    w.action = 'walking';
    if (w.escape > 0) {
      speed = 3.8;
      w.action = 'evading';
    } else if (w.stepAside) {
      w.action = 'sidestepping';
      speed = 2.35;
    } else if (w.rest > 0) {
      speed = 0;
      w.action =
        /bakery|workshop|market|counter|botanical|quarry|solar|station/i.test(w.at?.label || '') &&
        hour() < 18
          ? 'working'
          : 'looking';
      if (!watch) gaze = Math.sin(w.rest * 1.6 + w.person) * 0.5;
      const friend = w.partner?.obj || (time < w.greetUntil && !car ? hero : null);
      if (friend && pos.distanceToSquared(friend.position) < 20) {
        head.subVectors(friend.position, pos);
        turn = delta(w.obj.rotation.y, Math.atan2(head.x, head.z));
        gaze = clamp(turn * 0.4, -0.5, 0.5);
        w.action = w.partner ? 'chatting' : 'greeting';
      }
    }
    next.copy(pos).addScaledVector(dir, Math.min(0.52, left));
    if (speed && blocked(w, next, hero, heroGap)) {
      w.blocked += dt;
      speed = 0;
      w.action = 'yielding';
      if (w.blocked > 0.4 + (w.person % 5) * 0.08) {
        w.blocked = 0;
        if (w.detour) w.detour = null;
        else if (!w.searching && time >= w.nextSearch && time !== lastPlan) {
          lastPlan = time;
          w.nextSearch = time + 1.35;
          schedule(w, bypass(w, hero));
        }
      }
    } else w.blocked = 0;
    w.pace = damp(w.pace, speed, w.escape ? 12 : 8, dt);
    if (w.pace < 0.015) w.pace = 0;
    const step = Math.min(w.pace * dt, left);
    let moved = 0;
    if (step > 0) {
      next.copy(pos).addScaledVector(dir, step);
      const y = physics.ground(next.x, next.z, pos.y);
      next.y = y;
      if (
        !blocked(w, next, hero, heroGap) &&
        Math.abs(y - pos.y) < 0.44 &&
        !physics.wet(next.x, next.z, y) &&
        physics.distance(
          offset.copy(pos).addScaledVector(T.Object3D.DEFAULT_UP, 0.66),
          dir,
          step + 0.19,
          'wall',
        ) >=
          step + 0.19
      ) {
        moved = step;
        w.dist += step;
        pos.copy(next);
      } else {
        w.pace = 0;
        if (w.detour) w.detour = null;
        else if (!blocked(w, next, hero, heroGap)) {
          // Rejoin the last junction after a failed detour.
          w.bypass.length = 0;
          if (w.route.length && w.route[0] !== w.at) w.route.unshift(w.at);
        }
      }
    }
    w.stall = w.pace < 0.05 && !w.rest ? w.stall + dt : 0;
    if (w.stall > 2.6 && w.route.length && w.at !== w.route[0]) {
      w.stall = 0;
      w.detour = null;
      w.bypass.length = 0;
      w.route = [w.at];
    }
    if (Math.hypot(target.x - pos.x, target.z - pos.z) < 0.055) {
      if (target === w.detour) w.detour = null;
      else if (target === w.bypass[0]) w.bypass.shift();
      else if (target === w.route[0]?.p) {
        w.at = w.route.shift();
        if (!w.route.length) {
          if (w.at === w.goal) w.trips++;
          w.rest = 1.6 + ((w.person * 1.37 + w.trips) % 3.8);
        }
      }
    }
    w.obj.rotation.y += turn * (1 - Math.exp(-w.turnSpeed * dt));
    const nearby = hero && pos.distanceToSquared(hero.position) < 18 * 18;
    if (nearby) {
      stance.copy(pos);
      stanceCos = Math.cos(w.obj.rotation.y);
      stanceSin = Math.sin(w.obj.rotation.y);
    }
    poseState.work = w.action === 'working';
    w.pose(
      dt,
      dt ? moved / dt : 0,
      true,
      0,
      turn * w.turnSpeed,
      gaze,
      nearby ? floor : null,
      w.action === 'greeting'
        ? 1.25
        : w.action === 'chatting'
          ? 0.6 + 0.4 * Math.sin(time * 3.2 + w.person)
          : 0,
      poseState,
    );
  }
  return {
    graph,
    greet,
    update(dt) {
      time += dt;
      runJobs();
      const car = fleet.getActiveVehicle(),
        hero = player.isActive() ? (car?.root ?? player.root) : null;
      for (const w of people) tick(w, dt, hero, car);
    },
  };
}
