import { surfaceAt } from './surfaces.js';

// Interactive sound effects only. The noise buffer and continuous sources
// are shared. Short envelopes stop at their release time.
export function soundscape() {
  let ctx,
    master,
    noise,
    engine,
    surf,
    road,
    rail,
    hum,
    steps = 0,
    lastGround = true,
    lastWater = false,
    lastDoor = false,
    alarm = false,
    next = 0;
  const buses = {},
    levels = {};
  for (const input of document.querySelectorAll('[data-bus]')) {
    const name = input.dataset.bus;
    try {
      input.value = localStorage.getItem('aurelia.audio.' + name) ?? input.value;
    } catch {}
    function change() {
      levels[name] = Number(input.value) / 100;
      if (buses[name]) buses[name].gain.setTargetAtTime(levels[name], ctx.currentTime, 0.04);
    }
    change();
    input.oninput = () => {
      change();
      try {
        localStorage.setItem('aurelia.audio.' + name, input.value);
      } catch {}
    };
  }
  function voice(bus, freq, kind, volume, pan = 0) {
    const gain = ctx.createGain(),
      filter = ctx.createBiquadFilter(),
      place = ctx.createStereoPanner();
    const src = kind === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
    place.pan.value = pan;
    gain.gain.value = volume;
    if (kind === 'noise') {
      src.buffer = noise;
      src.loop = true;
      filter.frequency.value = freq;
    } else {
      src.type = kind;
      src.frequency.value = freq;
      filter.frequency.value = freq * 4;
    }
    src.connect(filter).connect(gain).connect(place).connect(buses[bus]);
    src.start();
    return {
      src,
      gain: gain.gain,
      freq: kind === 'noise' ? filter.frequency : src.frequency,
      pan: place.pan,
    };
  }
  function burst(bus, frequency, volume, duration, kind = 'noise', pan = 0) {
    if (!ctx || ctx.state !== 'running' || !levels[bus]) return;
    const v = voice(bus, frequency, kind, 0, pan),
      now = ctx.currentTime;
    v.gain.setValueAtTime(0, now);
    v.gain.linearRampToValueAtTime(volume, now + 0.009);
    v.gain.exponentialRampToValueAtTime(0.00001, now + duration);
    v.src.stop(now + duration + 0.01);
  }
  function unlock() {
    if (!window.AudioContext) return;
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const [bus, value] of Object.entries(levels)) {
        buses[bus] = ctx.createGain();
        buses[bus].gain.value = value;
        buses[bus].connect(master);
      }
      engine = voice('vehicles', 49, 'triangle', 0);
      hum = voice('vehicles', 73, 'sawtooth', 0);
      road = voice('vehicles', 460, 'noise', 0);
      surf = voice('ambience', 600, 'noise', 0);
      rail = voice('ambience', 170, 'noise', 0);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  for (const key of ['keydown', 'pointerdown']) window.addEventListener(key, unlock, { capture: true });
  document.addEventListener('visibilitychange', () => {
    if (ctx && document.hidden) ctx.suspend().catch(() => {});
    else if (ctx) unlock();
  });
  const motors = { V01: 47, V02: 118, V03: 74, V04: 32, V05: 62, V06: 48 };
  const listener = {};
  let now = 0;
  function mod(a, f) {
    a.setTargetAtTime(f, now, 0.064);
  }
  function update(dt, player, v, transfer, tram, car, walkers, paused) {
    if (!ctx) return;
    now = ctx.currentTime;
    mod(master.gain, player.isActive() && !paused ? 0.48 : 0);
    if (!player.isActive() || paused) return;
    const p = player.root.position,
      info = player.getInfo(listener),
      speed = Math.abs(v?.speed || 0);
    const motor = motors[v?.type] || 46;
    const ev = v?.type === 'V02',
      load = v ? speed / v.spec.maxSpeed : 0;
    mod(engine.freq, motor * (1 + load * 1.6));
    mod(hum.freq, motor * (2.06 + load * 3.24));
    mod(engine.gain, v ? (ev ? 0.014 : 0.044) + load * 0.042 : 0);
    mod(hum.gain, v && !ev ? 0.009 + load * 0.014 : 0);
    mod(road.gain, v?.motion?.free ? 0 : load * (v?.surface === 'asphalt' ? 0.057 : 0.137));
    mod(road.freq, v?.braking ? 3200 : 410 + speed * 46);
    if (v?.impact > 3 && !v.impactHeard) {
      burst('effects', 380, 0.68, 0.38);
      burst('effects', 58, 0.19, 0.23, 'triangle');
      v.impactHeard = true;
    } else if (v && !v.impact) v.impactHeard = false;
    const door = !!transfer?.door?.hinge.parent;
    if (door !== lastDoor) {
      burst('effects', door ? 1650 : 430, 0.38, 0.21);
      burst('effects', 89, 0.096, 0.13, 'triangle');
    }
    lastDoor = door;
    const nearSea = Math.max(0, Math.min(1, (245 - info.my) / 80));
    mod(surf.gain, 0.014 + nearSea * (0.105 + 0.048 * Math.sin(now * 1.52)));
    mod(surf.freq, 410 + 360 * (1 + Math.sin(now * 1.46)));
    mod(rail.gain, (Math.min(1, tram.speed / 10) * 0.29) / (1 + car.position.distanceTo(p) * 0.066));
    mod(rail.pan, Math.tanh((car.position.x - p.x) / 10));
    if (tram.blocked && !alarm) burst('vehicles', 465, 0.125, 0.62, 'sine');
    alarm = tram.blocked;
    if (!v && !tram.riding) {
      const ground = surfaceAt(p);
      const f = ground === 'earth' ? 710 : ground === 'gravel' ? 1560 : 1180;
      if (!lastGround && info.grounded) burst('effects', 380, 0.58, 0.34);
      if (lastGround && !info.grounded) burst('effects', 1080, 0.17, 0.19);
      if (!lastWater && info.swimming) burst('effects', 2890, 0.35, 0.57);
      if (info.grounded || info.swimming || info.climbing)
        steps += dt * (info.climbing ? 3.9 : info.speed / Math.min(1.4, 0.69 + info.speed * 0.13));
      if (steps >= 1) {
        steps %= 1;
        burst(
          'effects',
          info.swimming ? 1950 : f * (0.88 + 0.21 * Math.random()),
          0.22,
          info.swimming ? 0.49 : 0.131,
        );
        burst('effects', 101, 0.045, 0.09, 'triangle');
      }
    }
    lastGround = info.grounded;
    lastWater = info.swimming;
    if (now > next) {
      next = now + 0.35 + Math.random() * 0.77;
      const person = walkers.find(
        (w) => (w.action === 'chatting' || w.action === 'working') && w.obj.position.distanceTo(p) < 13,
      );
      if (person)
        burst(
          'voices',
          260 + Math.random() * 110,
          0.029,
          0.28,
          'triangle',
          Math.tanh((person.obj.position.x - p.x) / 7),
        );
      const auto = walkers.find((w) => w.road && w.pace > 1 && w.obj.position.distanceTo(p) < 25);
      if (auto) burst('vehicles', 490, 0.12, 0.9, 'noise', Math.tanh((auto.obj.position.x - p.x) / 8));
    }
  }
  return {
    update,
    get running() {
      return ctx?.state === 'running';
    },
    horn() {
      burst('vehicles', 319, 0.088, 0.49, 'sawtooth');
    },
    greet() {
      burst('voices', 215, 0.062, 0.28, 'triangle');
    },
  };
}
