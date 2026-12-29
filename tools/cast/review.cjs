// Orthographic design review rendered directly from the shipped GLBs.
const { chromium } = require('playwright'),
  { spawn } = require('node:child_process'),
  fs = require('node:fs');
const dir = process.argv[2] || 'audit/cast',
  quick = process.argv.includes('--quick');
fs.mkdirSync(dir, { recursive: true });
const port = 19738,
  server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: String(port) } });
let browser;
(async () => {
  await new Promise((ok, fail) => {
    server.stdout.once('data', ok);
    server.on('exit', () => fail(new Error('server unavailable')));
  });
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  page.on('pageerror', console.error);
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
  });
  await page.route('**/src/main.js', (r) => r.fulfill({ contentType: 'application/javascript', body: '' }));
  await page.goto('http://127.0.0.1:' + port + '/?world=1km');
  await page.evaluate(async (quick) => {
    const T = await import('three'),
      { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
    const files = (await (await fetch('/ASSET_MANIFEST.json')).json()).characters;
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    const loader = new GLTFLoader(),
      actors = await Promise.all(
        files.map(async ({ file }) => {
          const { scene, animations } = await loader.loadAsync('/' + file),
            mixer = new T.AnimationMixer(scene);
          mixer.clipAction(animations[0]).play();
          return { scene, mixer, d: animations[0].duration };
        }),
      );
    const scene = new T.Scene();
    const light = new T.DirectionalLight(0xffe8c9, 1.98);
    light.position.set(-3, 5, 4);
    const rim = new T.DirectionalLight(0xffdfb2, 2.2);
    rim.position.set(2, 3, -4);
    scene.add(light, rim, new T.HemisphereLight(0xe7f3ff, 0xe6c29d, 1.38));
    const names = [
      'Plane Kid',
      'Inventor',
      'Skater',
      'Technician',
      'Grocer',
      'Commuter',
      ...files.slice(6).map((a) => a.file.split('_')[1].split('.')[0].replace(/[A-Z]/g, ' $&').trim()),
    ];
    window.draw = (first, view) => {
      const face = view === 'face',
        space = face ? 0.384 : 0.84,
        height = face ? 0.585 : 2.08,
        px = quick ? 300 : 520,
        w = Math.round(space * 6 * px),
        h = Math.round(height * px);
      renderer.setSize(w, h);
      const camera = new T.OrthographicCamera(
        -space * 3,
        space * 3,
        face ? 1.882 : 1.96,
        face ? 1.882 - height : 1.96 - height,
        0.01,
        12,
      );
      camera.position.z = 5;
      const out = document.createElement('canvas');
      out.width = w;
      out.height = h;
      const ctx = out.getContext('2d'),
        gradient = ctx.createLinearGradient(0, 0, 0, h);
      gradient.addColorStop(0, '#e5d0b6');
      gradient.addColorStop(0.71, '#fff6de');
      gradient.addColorStop(1, '#e5d4b9');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 6; k++) {
        const idx = first + k - 1,
          { scene: obj, mixer, d } = actors[idx];
        if (view === 'front' || face) mixer.setTime(d * 0.25);
        else mixer.setTime(d * 0.03);
        obj.rotation.y = { front: -0.12, back: Math.PI + 0.36, side: 1.36, face: 0.1 }[view];
        obj.position.x = space * (k - 2.5);
        scene.add(obj);
        const x = space * px * (k + 0.5);
        if (!face) {
          ctx.save();
          ctx.translate(x, px * 1.956);
          ctx.scale(px * 0.35, px * 0.04);
          const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          g.addColorStop(0, '#4e311952');
          g.addColorStop(1, '#62432200');
          ctx.fillStyle = g;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
        ctx.textAlign = 'center';
        ctx.fillStyle = '#5a402b';
        ctx.font = 'bold ' + Math.round(px * (face ? 0.032 : 0.038)) + 'px system-ui';
        ctx.fillText('C' + String(idx + 1).padStart(2, '0') + (face ? '' : '   ' + names[idx]), x, h - px * 0.032);
      }
      renderer.render(scene, camera);
      ctx.drawImage(renderer.domElement, 0, 0);
      for (const a of actors) scene.remove(a.scene);
      if (renderer.getContext().getError() !== 0) throw Error('WebGL render failed');
      return out.toDataURL('image/png').split(',')[1];
    };
  }, quick);
  for (const start of quick ? [7, 13] : [1, 7, 13])
    for (const view of quick ? ['front', 'back', 'side', 'face'] : ['front', 'back', 'side', 'face']) {
      const data = await page.evaluate(([i, v]) => window.draw(i, v), [start, view]);
      fs.writeFileSync(dir + '/' + start + '-' + view + '.png', Buffer.from(data, 'base64'));
      console.log(start, view);
    }
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    server.kill();
  });
