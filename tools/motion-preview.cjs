// Render fixed simulation intervals so the movie is independent of GPU throughput.
// Run with FFMPEG pointing to an FFmpeg build with mjpeg input and libvpx.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { once } = require('node:events');
const dir = 'audit/motion';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19738' } });
let browser, encoder;
(async () => {
  await once(server.stdout, 'data');
  browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on('pageerror', (e) => console.error(e));
  await page.route('**/src/main.js', (route) =>
    route.fulfill({
      contentType: 'application/javascript',
      body:
        fs.readFileSync('src/main.js', 'utf8').replace('requestAnimationFrame(animate);', '') +
        `
    window.capture=(frame)=>{
      const dt=1/60;
      if(frame===0){
        setPlayMode(true);
        keys.add('w');
      }
      if(frame===25)keys.add('shift');
      if(frame===47)player.triggerJump();
      if(frame===65){
        keys.clear();keys.add('w');
        const car=vehicleSystem.vehicles.find(v=>v.type==='V02');
        car.root.position.set(151,9.04,279.6);
        car.yaw=Math.atan2(1,.13);
        vehicleSystem.enterVehicle(car);
        updatePlayUI();
        keys.add('w');car.speed=10;
        player.root.visible=false;
      }
      if(frame===72)keys.add('d');
      if(frame===75)keys.delete('d');
      for(let j=0;j<4;j++){
        const car=vehicleSystem.getActiveVehicle();
        updateStreetLife(dt);
        if(!car){
          camera.position.copy(player.root.position);
          camera.position.z+=4;
          camera.lookAt(player.root.position);
          player.update(dt,keys);
        }else{
          vehicleSystem.update(dt,keys,player.root.position,false);
          player.updateDriver(car,dt);
        }
      }
      if(frame<65){
        const angle = (1.1+frame*.012);
        const pos=player.root.position;
        controls.target.set(pos.x,pos.y+1.0,pos.z);
        camera.position.set(pos.x+3.24*Math.sin(angle),pos.y+1.38,pos.z+3.24*Math.cos(angle));
      } else {
        if (frame===101 && vehicleSystem.getDrivingInfo().mx<684) throw Error('Car stuck at bridge');
        constrainFollowCamera();
      }
      camera.lookAt(controls.target);
      lighting.updateShadowFocus(controls.target);
      sea.uniforms.uTime.value=frame/15;
      updateVisibility(camera,visibility);
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL('image/jpeg',.95);
    };`,
    }),
  );
  await page.goto('http://127.0.0.1:19738/?world=1km');
  await page.waitForSelector('#loader.fade-out', { state: 'attached', timeout: 90000 });
  encoder = spawn(
    process.env.FFMPEG || 'ffmpeg',
    [
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-framerate',
      '15',
      '-vcodec',
      'mjpeg',
      '-i',
      'pipe:0',
      '-c:v',
      'libvpx',
      '-pix_fmt',
      'yuv420p',
      '-b:v',
      '2500k',
      dir + '/movement.webm',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(encoder, 'close');
  for (let i = 0; i < 102; i++) {
    const data = await page.evaluate((i) => window.capture(i), i);
    const jpg = Buffer.from(data.split(',')[1], 'base64');
    if ([8, 29, 44, 51, 69, 86, 101].includes(i)) fs.writeFileSync(dir + '/frame-' + i + '.jpg', jpg);
    if (i % 15 === 0) console.log('Frame', i);
    if (!encoder.stdin.write(jpg)) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  if ((await done)[0] !== 0) throw Error('Encoding failed');
  const duration = await page.evaluate(
    async (src) => {
      const v = document.createElement('video');
      const ready = new Promise((ok, fail) => {
        v.onloadeddata = () => ok(v.duration);
        v.onerror = () => fail(Error('Video decode failed'));
      });
      v.src = src;
      return ready;
    },
    'data:video/webm;base64,' + fs.readFileSync(dir + '/movement.webm').toString('base64'),
  );
  if (Math.abs(duration - 6.8) > 0.1) throw Error('Incorrect duration ' + duration);
  console.log('Playable WebM', duration);
})()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await browser?.close();
    encoder?.kill();
    server.kill();
  });
