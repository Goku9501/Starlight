// Render fixed simulation intervals so the movie is independent of GPU throughput.
// Run with FFMPEG pointing to an FFmpeg build with mjpeg input and libvpx.
const { chromium } = require('playwright');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const { once } = require('node:events');
const dir = 'audit/upgrade';
fs.mkdirSync(dir, { recursive: true });
const server = spawn(process.execPath, ['server.mjs'], { env: { ...process.env, PORT: '19746' } });
let browser, encoder;
(async () => {
  await once(server.stdout, 'data');
  browser = await chromium.launch({
    args:
      process.platform === 'darwin'
        ? ['--use-gl=angle', '--use-angle=metal']
        : ['--enable-unsafe-swiftshader'],
  });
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
      const car=vehicleSystem.vehicles.find(v=>v.id==='drive_harbor_ev');
      if(frame===0){
        setPlayMode(true);
        const spot=car.root.localToWorld(new THREE.Vector3(3,0,-.6));
        const here=physics.safe(spot.x,spot.z,spot.y);
        if(!here)throw Error('No approach available');
        player.setWorldPose(here.x,here.y,here.z,0);
        camera.position.copy(player.root.position).add(new THREE.Vector3(-2.3,1.68,-3));
        controls.target.copy(player.root.position).y+=1.05;
      }
      if(frame===4||frame===53||frame===87) {
        boarding.request();
        if(!boarding.current)throw Error('Could not board at '+frame);
      }
      if(frame===40&&!vehicleSystem.isDriving())throw Error('Entry failed');
      if(frame===80&&vehicleSystem.isDriving())throw Error('Exit failed');
      if(frame===82){
        const buggy=vehicleSystem.vehicles.find(v=>v.id==='drive_harbor_buggy');
        const spot=buggy.root.localToWorld(new THREE.Vector3(2.4,0,-.26));
        const here=physics.safe(spot.x,spot.z,spot.y);
        if(!here)throw Error('No buggy approach');
        player.setWorldPose(here.x,here.y,here.z,0);
      }
      for(let j=0;j<4;j++){
        updateStreetLife(dt);
        if(boarding.current)boarding.tick(dt);
        else if(vehicleSystem.isDriving()){
          const v=vehicleSystem.getActiveVehicle();
          if(frame>=39&&frame<47||frame>115)keys.add('a');else keys.delete('a');
          vehicleSystem.update(dt,keys,player.root.position,false);
          player.updateDriver(v,dt);
        }else{
          player.update(dt,keys);
          vehicleSystem.update(dt,keys,player.root.position,true);
        }
      }
      if(frame>=82){
        const buggy=vehicleSystem.vehicles.find(v=>v.id==='drive_harbor_buggy');
        if(frame>115&&!vehicleSystem.isDriving())throw Error('Buggy boarding failed');
        const near=THREE.MathUtils.smoothstep(frame,105,120);
        const focus=buggy.root.position;
        controls.target.copy(focus).add(new THREE.Vector3(0,1-.08*near,-.7+.44*near));
        camera.position.copy(focus).add(new THREE.Vector3(-1.4+2.67*near,1.68-.21*near,-4.3+3.76*near));
      }
      if(frame<82){
        const close=THREE.MathUtils.smoothstep(frame,37,45)*(1-THREE.MathUtils.smoothstep(frame,46,53));
        const az=-1.0-.023*frame;
        controls.target.copy(car.root.position).add(new THREE.Vector3(.13,.92,-.82+.57*close));
        camera.position.copy(car.root.position).add(new THREE.Vector3(Math.sin(az)*(4.2-close*1.8),1.63-.27*close,-3.4+.64*close));
      }
      fountain(frame/15);
      camera.lookAt(controls.target);
      lighting.updateShadowFocus(controls.target);
      sea.uniforms.uTime.value=frame/15;
      updateVisibility(camera,visibility);
      renderer.render(scene,camera);
      return renderer.domElement.toDataURL('image/jpeg',.95);
    };`,
    }),
  );
  await page.goto('http://127.0.0.1:19746/?world=1km');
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
      dir + '/boarding.webm',
    ],
    { stdio: ['pipe', 'ignore', 'inherit'] },
  );
  const done = once(encoder, 'close');
  for (let i = 0; i < 132; i++) {
    const data = await page.evaluate((i) => window.capture(i), i);
    const jpg = Buffer.from(data.split(',')[1], 'base64');
    if ([4, 18, 22, 26, 29, 35, 44, 63, 72, 97, 103, 107, 123, 131].includes(i))
      fs.writeFileSync(dir + '/frame-' + i + '.jpg', jpg);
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
    'data:video/webm;base64,' + fs.readFileSync(dir + '/boarding.webm').toString('base64'),
  );
  if (Math.abs(duration - 8.8) > 0.1) throw Error('Incorrect duration ' + duration);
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
