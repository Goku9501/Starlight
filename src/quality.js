// A shared profile avoids rebuilding visibility closures on a settings change.
export const profiles = {
  low: { ratio: 0.9, pixels: 780000, shadow: 512, range: 0.55, detail: 0.62, effects: 0.3 },
  medium: { ratio: 1.2, pixels: 1450000, shadow: 1024, range: 0.78, detail: 0.82, effects: 0.65 },
  high: { ratio: 1.5, pixels: 2200000, shadow: 2048, range: 1, detail: 1, effects: 1 },
  ultra: { ratio: 2.0, pixels: 3686400, shadow: 4096, range: 1.25, detail: 1.2, effects: 1.25 },
};
export const graphics = { ...profiles.high };
export function pixelRatio(dpr, width, height, capture, scale) {
  const budget = capture ? Math.min(graphics.pixels, 921600) : graphics.pixels;
  return Math.min(dpr, graphics.ratio, Math.sqrt(budget / (width * height))) * scale;
}

// Ignore a single moderately slow sample. Reduce on sustained overload, recover slowly so a
// camera near a detail boundary doesn't resize the drawing buffer every second.
export function adaptiveResolution() {
  let scale = 1,
    slow = 0,
    fast = 0;
  let misses = 0, cooldown = 0, lateWindow = 0, hold = 0;
  return {
    get scale() {
      return scale;
    },
    reset() {
      scale = 1;
      slow = fast = misses = cooldown = lateWindow = hold = 0;
    },
    // Respond to a cluster of missed refreshes before the one-second
    // meter sample. Isolated GC or input stalls should not cause a resize.
    frame(ms, recording = false) {
      // Periodic readbacks can miss a refresh every couple of seconds
      // while still averaging 59 FPS. Leave headroom until capture settles.
      if (recording) {
        hold = Math.max(0, hold - ms);
        lateWindow = Math.max(0, lateWindow - ms);
        if (ms >= 29) {
          if (lateWindow > 0) {
            hold = 20000;
            fast = 0;
            if (scale > .8 && cooldown <= 0) {
              scale = .8;
              cooldown = 650;
              misses = slow = 0;
              return true;
            }
          }
          lateWindow = 4000;
        }
      }
      if (cooldown > 0) {
        cooldown -= ms;
        return false;
      }
      misses = ms > 21 ? misses + 1 : Math.max(0, misses - .5);
      if (misses < 4 || scale <= .6) return false;
      scale = Math.max(.6, scale - .1);
      cooldown = 650;
      slow = fast = misses = 0;
      return true;
    },
    sample(fps) {
      slow = fps < 54 ? slow + 1 : 0;
      fast = fps >= 58 ? fast + 1 : 0;
      const before = scale;
      if (slow >= 2 || fps < 30) {
        scale = Math.max(0.6, scale - 0.1);
        slow = 0;
      } else if (fast >= 6 && (!hold || scale < .8)) {
        scale = Math.min(1, scale + 0.05);
        fast = 0;
      }
      return Math.abs(scale - before) > 0.001;
    },
  };
}
