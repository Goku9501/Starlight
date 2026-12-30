// In a fresh browser profile, verify actual submissions to Three's renderer.
// District travel here is separate from the continuous keyboard road test.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const port=19884;
const dir=process.env.CAPTURE_DIR||'/tmp/aurelia-coverage';
fs.mkdirSync(dir,{recursive:true});
(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}});
  let browser;
  try {
    await new Promise((ok,bad)=>{server.stdout.once('data',ok);server.once('exit',bad);});
    browser=await chromium.launch({args:process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[]});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const downloads=new Set(),errors=[];
    page.on('response',r=>{if(r.ok()&&r.url().endsWith('.glb'))downloads.add(r.url().split('/').pop());});
    page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    const shot=name=>page.screenshot({path:dir+'/'+name+'.jpg',quality:92});
    const wait=f=>page.waitForFunction(f,null,{timeout:15000});
    await page.goto('http://127.0.0.1:'+port+'/');
    await wait(()=>window.__world5km);
    await page.click('#ag-btn-new');
    await page.keyboard.press('Escape');
    await page.click('#ag-p-mainmenu');
    await page.click('#ag-btn-new');
    await wait(()=>!window.__world5km.isPaused()&&window.__world5km.inFrame());
    await wait(()=>window.__world5km.stats().places.loaded.includes('P01'));
    await page.waitForTimeout(1000);
    console.log('New game after pause',await page.evaluate(()=>window.__world5km.stats().npcStats));
    await page.keyboard.press('f');
    await wait(()=>window.__world5km.playerState().animState==='board_vehicle');
    await page.waitForTimeout(450);
    await shot('summon');
    await wait(()=>window.__world5km.playerState().animState==='sit_drive');
    await page.keyboard.down('w');
    await page.waitForTimeout(1250);
    await page.keyboard.down('a');
    const off=await page.evaluate(async()=>{
      let n=0;
      for(let i=0;i<120;i++){await new Promise(requestAnimationFrame);if(!window.__world5km.inFrame())n++;}
      return n;
    });
    await page.keyboard.up('a');
    await page.keyboard.up('w');
    console.log('Camera off-screen',off,'/120');
    assert.equal(off,0);
    await page.keyboard.press('r');
    await page.waitForTimeout(200);
    assert.ok(await page.evaluate(()=>window.__world5km.inFrame()));
    for(const [width,height] of [[800,600],[1280,720],[1920,1080]]) {
      await page.setViewportSize({width,height});
      assert.ok(await page.evaluate(()=>{
        const b=document.getElementById('ag-veh-hud').getBoundingClientRect();
        return b.width>0&&b.bottom<=innerHeight&&b.right<=innerWidth&&b.x>=0;
      }));
    }
    await page.setViewportSize({width:1280,height:720});
    const result=await page.evaluate(async()=>{
      const w=window.__world5km;
      const {WORLD_CONFIG}=await import('/src/worldData.js');
      const seen=new Set(),districts=[],fleet=[];
      // Observe actual main-pass submissions in this disposable test page.
      const {InstancedMesh}=await import('three');
      const before=InstancedMesh.prototype.onBeforeRender;
      InstancedMesh.prototype.onBeforeRender=function(...args){
        const name=this.userData.instancedMeta?.name;
        // Exclude the sea mirror. Its oblique near plane changes the
        // projection matrix and it views the world from below sea level.
        const camera=args[2];
        if(name && this.count>0 && camera.isPerspectiveCamera && camera.position.y>0)
          seen.add(name.split('_')[0]);
        return before.apply(this,args);
      };
      async function frames(count) {
        for(let i=0;i<count;i++) await new Promise(requestAnimationFrame);
      }
      for(const d of WORLD_CONFIG.districts) {
        w.enterPlay(d.anchorKm[0]*1000,d.anchorKm[1]*1000,'foot',Math.PI);
        await frames(18);
        const s=w.stats(),p=w.playerState();
        if(!Number.isFinite(p.y)||s.contextLost||!s.calls)throw Error(d.name);
        districts.push({id:d.id,calls:s.calls,npcs:s.npcStats.activeNear,mode:p.mode});
      }
      for(const v of w.fleet.vehicles) {
        if(fleet.includes(v.type))continue;
        const p=v.root.position;
        w.enterPlay(2500+p.x,2500-p.z,'foot');
        await frames(10);
        if(v.loaded&&v.model&&v.root.visible) fleet.push(v.type);
      }
      for(let i=0;i<18;i++) {
        if(!await w.setCharacter(i))throw Error('character '+i);
        await frames(2);
      }

      for(const [id,rows] of w.places.sets) {
        if(seen.has(id))continue;
        const p=rows[0];
        for(const dir of [1,-1]) {
          w.enterPlay(2500+p.x,2500-p.z-dir*22,'foot',dir>0?Math.PI:0);
          await frames(6);
          for(let i=0;i<80&&!seen.has(id);i++)await frames(1);
          if(seen.has(id))break;
        }
      }
      InstancedMesh.prototype.onBeforeRender=before;
      return {districts,fleet,seen:[...seen].sort(),...w.places.stats(),missing:[...w.places.sets.keys()].filter(id=>!seen.has(id))};
    });
    console.log(result);
    // Start beside every parked vehicle in a clean game. F must operate
    // the intended doors and seat, including the three moored launches.
    page.once('dialog',dialog=>dialog.accept());
    await page.reload();
    await wait(()=>window.__world5km);
    await page.click('#ag-btn-new');
    result.transfers=[];
    const ids=await page.evaluate(()=>window.__world5km.fleet.vehicles.map(v=>v.id));
    for(const id of ids){
      console.log('Testing',id);
      await page.evaluate(id=>{
        const w=window.__world5km;
        const v=w.fleet.vehicles.find(v=>v.id===id);
        const p=v.root.position;
        for(const side of [1,-1]){
          const distance=(v.spec.halfW+1.1)*side;
          const x=p.x+Math.cos(v.yaw)*distance,z=p.z-Math.sin(v.yaw)*distance;
          if(v.spec.kind!=='water'&&!w.collision.safe(x,z,p.y+1,null,.45))continue;
          w.enterPlay(2500+x,2500-z,'foot',v.yaw-side*Math.PI/2);
          return;
        }
        throw Error('No space at either door of '+id);
      },id);
      await page.waitForFunction(id=>{
        const w=window.__world5km;
        const v=w.fleet.vehicles.find(v=>v.id===id);
        return v.loaded && v.root.visible && w.playerState().mode==='foot';
      },id);
      await page.keyboard.press('f');
      await wait(()=>window.__world5km.playerState().animState==='board_vehicle');
      await wait(()=>window.__world5km.playerState().animState==='sit_drive');
      const seated=await page.evaluate(()=>window.__world5km.playerState());
      assert.equal(seated.vehicleId,id);
      await page.keyboard.press('f');
      await wait(()=>window.__world5km.playerState().animState==='exit_vehicle');
      await wait(()=>window.__world5km.playerState().mode==='foot');
      result.transfers.push(id);
      console.log('Boarded and exited',id);
    }
    assert.equal(result.transfers.length,16);
    console.log('GLB requests',downloads.size);
    fs.writeFileSync(dir+'/coverage.json',JSON.stringify({...result,downloads:[...downloads],errors},null,2));
    assert.deepEqual(errors,[]);
    assert.equal(result.districts.length,12);
    assert.equal(result.fleet.length,6);
    assert.deepEqual(result.failed,[]);
    assert.deepEqual(result.missing,[]);
    assert.equal(result.seen.length,60);
    assert.equal(downloads.size,84);
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
