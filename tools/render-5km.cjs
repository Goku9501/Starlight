// Inspect the game's real HDR buffer before compositing, in a temporary
// browser profile. A portrait camera only affects this test page.
const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const port=19893;
const out=process.env.CAPTURE_DIR || '/tmp/aurelia-render';
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}});
  let browser;
  try {
    await new Promise((ok,bad)=>{server.stdout.once('data',ok);server.once('exit',bad);});
    browser=await chromium.launch({args:process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[]});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.stack);});
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
    const shot=id=>page.screenshot({path:out+'/'+id+'.jpg',quality:94});
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.__world5km?.stats().visuals.photo);
    await page.evaluate(()=>{
      const w=window.__world5km;
      w.setPhotoMode(true);
      w.enterPlay(2320,920,'foot',0);
      w.setSunHour(16.65);
    });
    await page.waitForFunction(()=>window.__world5km.fleet.fleetGroup.parent.getObjectByName('Player5km_Root').getObjectByName('Head'));
    await page.evaluate(async()=>{
      const T=await import('three'),w=window.__world5km;
      const scene=w.fleet.fleetGroup.parent, root=scene.getObjectByName('Player5km_Root');
      const look=new T.Vector3();
      const main=(camera,target)=>camera.isPerspectiveCamera && target?.depthTexture;
      scene.onBeforeRender=(renderer,s,camera,target)=>{
        if(!main(camera,target))return;
        const head=root.getObjectByName('Head');
        if(!head)return;
        head.getWorldPosition(look);
        look.y+=.085;
        camera.position.set(look.x+.22,look.y+.035,look.z+.84);
        camera.lookAt(look);
        camera.updateMatrixWorld();
      };
      scene.onAfterRender=(renderer,s,camera)=>{
        const target=renderer.getRenderTarget();
        if(!main(camera,target)||!window.measureSkin)return;
        const size=256,buf=new Uint16Array(size*size*4);
        renderer.readRenderTargetPixels(target,(target.width-size)>>1,(target.height-size)>>1,size,size,buf);
        let skin=0,other=0;
        for(let i=3;i<buf.length;i+=4) {
          const a=T.DataUtils.fromHalfFloat(buf[i]);
          if(a<.55)skin++;
          if(a>.99)other++;
        }
        window.result={id:w.playerState().charId,skin,other};
        window.measureSkin=false;
      };
    });
    const reports=[];
    for(let i=0;i<18;i++){
      const sample=await page.evaluate(async index=>{
        const w=window.__world5km;
        await w.setCharacter(index);
        await new Promise(requestAnimationFrame);
        window.measureSkin=true;
        await new Promise(requestAnimationFrame);
        return window.result;
      },i);
      reports.push(sample);
      if([0,6,11,16].includes(i))await shot(sample.id);
    }
    console.log(reports);
    assert.equal(new Set(reports.map(r=>r.id)).size,18);
    assert.ok(reports.every(r=>r.skin>2200 && r.other>15000),'A portrait mask is empty or floods the material');
    await page.evaluate(async()=>{
      const w=window.__world5km,scene=w.fleet.fleetGroup.parent;
      scene.onBeforeRender=scene.onAfterRender=()=>{};
      w.setQuality('ultra');
      w.enterPlay(2700,2190,'car',Math.PI);
      w.setSunHour(21.3);
    });
    await page.waitForFunction(()=>{const v=window.__world5km.stats().visuals;return v.beams && v.fogSteps===24;});
    await page.waitForTimeout(900);
    await shot('lamps');
    await page.keyboard.press('n');
    await page.waitForFunction(()=>!window.__world5km.stats().visuals.beams);
    await page.evaluate(()=>{
      const w=window.__world5km;
      w.setQuality('high');
      w.setSunHour(11);
      w.enterPlay(1450,700,'boat',-Math.PI*.5);
    });
    await page.waitForFunction(()=>{const v=window.__world5km.stats().visuals;return v.photo && v.mirror && v.fogSteps===14;});
    await page.waitForTimeout(1000);
    await shot('coast');
    for(const level of ['medium','low','high']) {
      await page.evaluate(q=>window.__world5km.setQuality(q),level);
      await page.waitForFunction(q=>{
        const v=window.__world5km.stats().visuals;
        return v.post===(q==='high') && v.sky===(q!=='low');
      },level);
    }
    assert.deepEqual(errors,[]);
    fs.writeFileSync(out+'/portraits.json',JSON.stringify(reports,null,2));
    console.log('HDR sky, quality switches, skin coverage, fog, beams and reflections passed');
  } finally {await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
