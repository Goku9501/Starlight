// End-to-end road test. After a single spawn, only keyboard events move
// the buggy. Distance is integrated from live XZ positions, never the odometer.
const {chromium, firefox}=require('playwright');
const {spawn}=require('node:child_process');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const port=Number(process.env.TRIP_PORT||19882);
const out=process.env.CAPTURE_DIR||'/tmp/aurelia-trip';
fs.mkdirSync(out,{recursive:true});
(async()=>{
  const server=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:String(port)}});
  let browser;
  try {
    await new Promise((ok,bad)=>{server.stdout.once('data',ok); server.once('exit',bad);});
    const ff=process.env.BROWSER==='firefox';
    browser=await (ff?firefox:chromium).launch({headless:true,args:!ff&&process.platform==='darwin'?['--use-gl=angle','--use-angle=metal']:[]});
    const page=await browser.newPage({viewport:{width:1280,height:720}});
    const errors=[];
    page.on('pageerror',e=>{errors.push(e.stack);console.error(e.stack);});
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text()); if(m.text().startsWith('Trip'))console.log(m.text());});
    await page.goto('http://127.0.0.1:'+port+'/');
    await page.waitForFunction(()=>window.__world5km);
    await page.evaluate(async()=>{
      const w=window.__world5km;
      const road=(await import('/src/roads5km.js')).init5kmRoadNetwork().roads.find(r=>r.id==='ochre_coastal_highway');
      window.route=road.samples.map(s=>({x:s.E-2500,z:2500-s.N}));
      const a=window.route[5],b=window.route[6];
      w.enterPlay(2500+a.x,2500-a.z,'car',Math.atan2(b.x-a.x,b.z-a.z));
      w.setSunHour(17.55);
    });
    await page.waitForFunction(()=>window.__world5km.fleet.getActiveVehicle()?.loaded);
    await page.waitForTimeout(2500);
    // Keep the synchronous screenshot outside the timing run by default.
    if (process.env.DEPARTURE_SHOT==='1') await page.screenshot({path:out+'/departure.jpg'});
    const stats=await page.evaluate(async()=>{
      const w=window.__world5km, road=window.route;
      let prior=w.playerState(),distance=0,nearest=5,last=0,next=0,stuck=0,off=0,air=0,maxError=0;
      const intervals=[],samples=[],slow=[],keys={};
      let movingAt=null,firstInputMs;
      function key(k,on) {
        if(keys[k]===on)return;
        keys[k]=on;
        window.dispatchEvent(new KeyboardEvent(on?'keydown':'keyup',{key:k,code:'Key'+k.toUpperCase()}));
      }
      const start=performance.now();
      while(distance<5000) {
        const t=await new Promise(requestAnimationFrame);
        const p=w.playerState(),ds=Math.hypot(p.x-prior.x,p.z-prior.z);
        if(last) intervals.push(t-last);
        if(last && t-last>1000/30) slow.push({m:distance,ms:t-last});
        stuck=p.speed<.25?stuck+(last?t-last:0):0;
        if(ds>4||!Number.isFinite(ds)||p.mode!=='car'||stuck>5000||t-start>460000) throw Error('Interrupted at '+distance+' '+JSON.stringify(p));
        if (movingAt===null && ds>0) movingAt=intervals.length;
        distance+=ds;last=t;prior=p;
        const range=q=>Math.hypot(q.x-p.x,q.z-p.z);
        while(nearest+1<road.length && range(road[nearest+1])<range(road[nearest])) nearest++;
        const a=road[nearest-1], b=road[nearest+1];
        const cross=Math.abs((p.x-a.x)*(b.z-a.z)-(p.z-a.z)*(b.x-a.x))/Math.hypot(b.x-a.x,b.z-a.z);
        maxError=Math.max(maxError,cross);
        const aim=road[Math.min(road.length-1,nearest+Math.max(2,Math.round(p.speed*.105)))];
        const delta=Math.atan2(aim.x-p.x,aim.z-p.z)-p.yaw;
        const e=Math.atan2(Math.sin(delta),Math.cos(delta))-.17*p.yawRate;
        const firstInput = firstInputMs === undefined;
        const keyStart = firstInput ? performance.now() : 0;
        key('w',true);key('a',e>.009);key('d',e<-.009);
        if(firstInput) firstInputMs=performance.now()-keyStart;
        if(p.airborne)air++;
        if(!w.inFrame()) off++;
        if(distance>=next) {
          const s=w.stats();
          samples.push({m:Math.floor(distance),speed:p.speed,visuals:s.visuals,pixels:s.pixels,calls:s.calls,triangles:s.triangles,index:nearest,hp:p.condition,near:s.trafficStats.detailedVehicles,off,air,maxError});
          console.log('Trip '+JSON.stringify(samples.at(-1)));next+=250;
        }
      }
      key('w',false);key('a',false);key('d',false);
      const movingWorst=Math.max(...intervals.slice(movingAt));
      const firstFrame=intervals[0];
      intervals.sort((a,b)=>a-b);
      const seconds=(last-start)/1000;
      return {distance,seconds,firstInputMs,firstFrameMs:firstFrame,audio:w.audio.running,movingAt,movingWorst,frames:intervals.length,fps:intervals.length/seconds,p95:intervals[Math.floor(intervals.length*.95)],worst:intervals.at(-1),over33:slow.length,slow,off,air,maxError,samples};
    });
    console.log(stats);
    await page.screenshot({path:out+'/arrival.jpg'});
    fs.writeFileSync(out+'/trip.json',JSON.stringify(stats,null,2));
    assert.deepEqual(errors,[]);
    assert.ok(stats.distance>=5000);
    assert.equal(stats.off,0);
    assert.ok(stats.samples.every(s=>s.hp===100));
    assert.ok(stats.maxError<2);
    if(process.env.STRICT==='1') {
      assert.ok(stats.fps>=59.5,'Average FPS '+stats.fps);
      assert.equal(stats.over33,0,'Frames over 33.33 ms '+JSON.stringify(stats.slow));
    }
  }finally{await browser?.close();server.kill();}
})().catch(e=>{console.error(e);process.exitCode=1;});
