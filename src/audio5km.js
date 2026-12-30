// Unified 5 km Spatial Audio Engine — ONE single shared Web Audio Context with 4 working gain buses
// (`effects`, `vehicles`, `ambience`, `voices`). Replaces all 12 per-district AudioContexts (Audit #16 & #17).

export function create5kmAudioEngine() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let engineOsc = null;
  let humOsc = null;
  let tireNoise = null;
  let surfNoise = null;
  let windNoise = null;
  let forestNoise = null;

  const buses = {};
  const levels = { effects: 0.65, vehicles: 0.58, ambience: 0.55, voices: 0.42 };

  let stepAccum = 0;
  let lastGrounded = true;
  let lastSwimming = false;
  let birdTimer = 2.5;
  let lastGear = 1;

  function loadSavedLevels() {
    if (typeof localStorage === 'undefined') return;
    for (const key of Object.keys(levels)) {
      try {
        const raw = localStorage.getItem('aurelia.audio.' + key);
        if (raw !== null && Number.isFinite(Number(raw))) {
          levels[key] = Math.max(0, Math.min(1, Number(raw) / 100));
        }
      } catch {}
    }
  }
  loadSavedLevels();

  function setBusLevel(busName, pct) {
    if (!(busName in levels)) return;
    const val = Math.max(0, Math.min(1, Number(pct) / 100));
    levels[busName] = val;
    if (buses[busName] && ctx) {
      buses[busName].gain.setTargetAtTime(val, ctx.currentTime, 0.04);
    }
    try {
      localStorage.setItem('aurelia.audio.' + busName, String(Math.round(val * 100)));
    } catch {}
  }

  function bindSliders() {
    if (typeof document === 'undefined') return;
    for (const input of document.querySelectorAll('[data-bus]')) {
      const name = input.dataset.bus;
      if (!(name in levels)) continue;
      input.value = String(Math.round(levels[name] * 100));
      input.addEventListener('input', () => {
        setBusLevel(name, input.value);
        // Sync any duplicate sliders for the same bus (e.g., Settings modal + Dev panel)
        for (const other of document.querySelectorAll(`[data-bus="${name}"]`)) {
          if (other !== input) other.value = input.value;
        }
      });
    }
  }

  function makeVoice(bus, freq, kind, volume, pan = 0) {
    const gain = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const panner = ctx.createStereoPanner();
    const src = kind === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
    panner.pan.value = pan;
    gain.gain.value = volume;
    if (kind === 'noise') {
      src.buffer = noiseBuf;
      src.loop = true;
      filter.type = 'bandpass';
      filter.frequency.value = freq;
      filter.Q.value = 0.85;
    } else {
      src.type = kind;
      src.frequency.value = freq;
      filter.type = 'lowpass';
      filter.frequency.value = freq * 4.2;
    }
    src.connect(filter).connect(gain).connect(panner).connect(buses[bus]);
    src.start();
    return { src, gain: gain.gain, freq: kind === 'noise' ? filter.frequency : src.frequency, pan: panner.pan };
  }

  function burst(bus, frequency, volume, duration, kind = 'noise', pan = 0) {
    if (!activated || !ctx || ctx.state !== 'running' || !levels[bus]) return;
    const v = makeVoice(bus, frequency, kind, 0, pan);
    const now = ctx.currentTime;
    v.gain.setValueAtTime(0, now);
    v.gain.linearRampToValueAtTime(volume, now + 0.008);
    v.gain.exponentialRampToValueAtTime(0.00001, now + duration);
    v.src.stop(now + duration + 0.02);
  }

  // Build the silent graph during world loading. Opening the audio device
  // synchronously on the first steering key can block several frames.
  let activated = false;
  function prepare() {
    if (typeof window === 'undefined' || !window.AudioContext) return;
    if (!ctx) {
      try {
        ctx = new window.AudioContext();
      } catch {
        // Some browsers only allow creation during a trusted input event.
        return;
      }
      master = ctx.createGain();
      master.gain.value = 0;
      master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      for (const [bus, val] of Object.entries(levels)) {
        buses[bus] = ctx.createGain();
        buses[bus].gain.value = val;
        buses[bus].connect(master);
      }
      engineOsc = makeVoice('vehicles', 54, 'triangle', 0);
      humOsc = makeVoice('vehicles', 108, 'sawtooth', 0);
      tireNoise = makeVoice('vehicles', 480, 'noise', 0);
      surfNoise = makeVoice('ambience', 420, 'noise', 0);
      windNoise = makeVoice('ambience', 260, 'noise', 0);
      forestNoise = makeVoice('ambience', 1200, 'noise', 0);
    }
  }

  function unlock() {
    if (!ctx) prepare();
    if (!ctx || document.hidden) return;
    activated = true;
    if (ctx.state === 'suspended' || ctx.state === 'interrupted')
      ctx.resume().catch(() => {});
  }

  if (typeof window !== 'undefined') {
    prepare();
    if (ctx?.state === 'running') ctx.suspend().catch(() => {});
    for (const evt of ['keydown', 'pointerdown']) {
      window.addEventListener(evt, unlock, { capture: true });
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', () => {
        if (ctx && document.hidden) ctx.suspend().catch(() => {});
        else if (ctx && activated) unlock();
      });
    }
  }

  const MOTOR_BASE = { V01: 48, V02: 122, V03: 74, V04: 34, V05: 60, V06: 46 };
  const FOOT_FREQ = {
    asphalt: 1180,
    paving: 1260,
    gravel: 1680,
    sand: 860,
    mud: 540,
    grass: 980,
    rock: 1450,
    water: 2150,
  };

  function mod(param, val, tc = 0.06) {
    if (param && ctx) param.setTargetAtTime(val, ctx.currentTime, tc);
  }

  function update(dt, { paused = false, mode = 'free', speed = 0, grounded = true, swimming = false, surface = 'asphalt', altitude = 20, distToSea = 120, vehicle = null, lowRange = false, braking = false } = {}) {
    if (!activated || !ctx || ctx.state !== 'running') return;
    mod(master.gain, paused ? 0.04 : 0.52, 0.08);
    if (paused) return;

    const now = ctx.currentTime;
    const isVeh = mode === 'car' || mode === 'boat';

    // 1. Vehicle Engine, Gear Shifts, Tires & Surface Splashes
    if (isVeh && vehicle) {
      const base = MOTOR_BASE[vehicle.type] || 56;
      const ev = vehicle.type === 'V02';
      const maxS = vehicle.spec?.maxSpeed || 28;
      const load = Math.min(1.4, Math.abs(speed) / maxS);
      const lowBoost = lowRange ? 1.38 : 1.0;
      mod(engineOsc.freq, base * (0.9 + load * 1.55 * lowBoost));
      mod(humOsc.freq, base * (1.95 + load * 2.9 * lowBoost));
      mod(engineOsc.gain, (ev ? 0.016 : 0.048) + load * 0.044);
      mod(humOsc.gain, ev ? 0.004 : 0.011 + load * 0.018);

      const surfGain =
        surface === 'water' ? 0.19 : surface === 'mud' ? 0.15 : surface === 'gravel' || surface === 'sand' ? 0.13 : 0.055;
      mod(tireNoise.gain, load > 0.04 ? Math.min(0.22, load * surfGain) : 0);
      mod(tireNoise.freq, braking ? 3100 : surface === 'water' ? 1900 : 420 + Math.abs(speed) * 44);

      const gear = vehicle.motion?.gear || 1;
      if (gear !== lastGear && !ev && Math.abs(speed) > 4) {
        burst('vehicles', 135, 0.05, 0.09, 'triangle');
      }
      lastGear = gear;
    } else {
      mod(engineOsc.gain, 0);
      mod(humOsc.gain, 0);
      mod(tireNoise.gain, 0);
    }

    // 2. Footsteps, Jumping, Landing & Swimming
    if (mode === 'foot') {
      if (!lastGrounded && grounded) {
        burst('effects', 340, 0.45, 0.24);
        burst('effects', 88, 0.12, 0.16, 'triangle');
      }
      if (lastGrounded && !grounded && !swimming) {
        burst('effects', 960, 0.14, 0.14);
      }
      if (!lastSwimming && swimming) {
        burst('effects', 2400, 0.34, 0.48);
      }
      if ((grounded || swimming) && speed > 0.2) {
        const strideDur = swimming ? 0.65 : Math.max(0.26, 0.78 - speed * 0.075);
        stepAccum += dt / strideDur;
        if (stepAccum >= 1) {
          stepAccum %= 1;
          const f = FOOT_FREQ[swimming ? 'water' : surface] || 1150;
          const vol = Math.min(0.28, 0.11 + speed * 0.028);
          burst('effects', f * (0.9 + Math.random() * 0.2), vol, swimming ? 0.38 : 0.11);
          burst('effects', 96, vol * 0.24, 0.07, 'triangle');
        }
      }
    }
    lastGrounded = grounded;
    lastSwimming = swimming;

    // 3. Spatial Environmental Ambience (Ocean Surf, Mountain Wind, Forest Rustle & Birds)
    const seaFactor = Math.max(0, Math.min(1, 1 - distToSea / 340));
    mod(surfNoise.gain, 0.012 + seaFactor * (0.095 + 0.038 * Math.sin(now * 1.15)));
    mod(surfNoise.freq, 360 + 280 * (0.5 + 0.5 * Math.sin(now * 1.05)));

    const windFactor = Math.max(0.15, Math.min(1, (altitude - 15) / 170));
    mod(windNoise.gain, 0.018 + windFactor * 0.085);
    mod(windNoise.freq, 220 + windFactor * 420 + 60 * Math.sin(now * 0.6));

    const forestFactor = altitude > 12 && altitude < 165 ? 0.032 : 0.008;
    mod(forestNoise.gain, forestFactor);

    birdTimer -= dt;
    if (birdTimer <= 0 && altitude > 8 && altitude < 180) {
      birdTimer = 3.2 + Math.random() * 5.5;
      const pan = (Math.random() - 0.5) * 1.4;
      const pitch = 2100 + Math.random() * 1400;
      burst('ambience', pitch, 0.028, 0.11, 'sine', pan);
      setTimeout(() => burst('ambience', pitch * 1.18, 0.024, 0.09, 'sine', pan), 130);
    }
  }

  return {
    bindSliders,
    setBusLevel,
    getLevels: () => ({ ...levels }),
    unlock,
    update,
    getContextCount: () => (ctx ? 1 : 0),
    get running() {
      return ctx?.state === 'running';
    },
    horn() {
      burst('vehicles', 312, 0.11, 0.46, 'sawtooth');
      burst('vehicles', 392, 0.08, 0.46, 'triangle');
    },
    door(opening = true) {
      burst('effects', opening ? 1480 : 410, 0.34, 0.19);
      burst('effects', 88, 0.09, 0.13, 'triangle');
    },
    winch() {
      burst('vehicles', 620, 0.06, 0.22, 'sawtooth');
    },
    greet() {
      burst('voices', 235 + Math.random() * 65, 0.07, 0.26, 'triangle');
    },
    impact(strength = 1) {
      const s = Math.min(1, Math.max(0.2, strength));
      burst('effects', 340, 0.55 * s, 0.32);
      burst('effects', 62, 0.18 * s, 0.24, 'triangle');
    },
    objectiveComplete() {
      burst('effects', 523.25, 0.09, 0.22, 'sine');
      setTimeout(() => burst('effects', 659.25, 0.09, 0.24, 'sine'), 130);
      setTimeout(() => burst('effects', 783.99, 0.1, 0.36, 'sine'), 260);
    },
  };
}
