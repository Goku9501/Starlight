import * as T from 'three';
import { atmosphereShader, densityTexture, resolveEffects } from './volume5km.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { getRawTerrainHeight5km } from './terrain5km.js';

// Mirror the view across the sea plane. Replace the near plane so underwater
// terrain cannot occlude the quay. Reuse the last projection between updates.
function createMirror(renderer, scene, sea) {
  const target = new T.WebGLRenderTarget(384,216,{type:T.HalfFloatType,samples:2});
  const reflected = new T.PerspectiveCamera();
  const forward = new T.Vector3(), up = new T.Vector3();
  const plane = new T.Plane(), c = new T.Vector4(), q = new T.Vector4();
  const u = sea.uniforms;
  let last = -Infinity, passes=0;
  let primed=false;
  function wet(x,z,level,distance) {
    return getRawTerrainHeight5km(x+distance*forward.x,z+distance*forward.z) < level+.3;
  }
  function update(camera,time,enabled,boat) {
    const {x,y,z} = camera.position, level = sea.mesh.position.y;
    camera.getWorldDirection(forward);
    // Allocate and clear the mirror buffer while loading. Match the main
    // HDR sample count to reuse the same Metal render pipeline at the coast.
    if(enabled && !primed) {
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.setRenderTarget(null);
      primed=true;
    }
    if (!enabled || y <= level || y-level>42 || !(boat || wet(x,z,level,0) || wet(x,z,level,34) || wet(x,z,level,105) || wet(x,z,level,210))) {
      u.uMirrorAmount.value=0;
      last=-Infinity;
      return;
    }
    if(time-last < 1/24) return;
    reflected.copy(camera,false);
    reflected.position.y = 2*level-y;
    up.set(0,1,0).applyQuaternion(camera.quaternion);
    reflected.up.set(up.x,-up.y,up.z);
    forward.y *= -1;
    reflected.lookAt(forward.add(reflected.position));
    reflected.updateMatrixWorld();
    plane.setComponents(0,1,0,-level+.04).applyMatrix4(reflected.matrixWorldInverse);
    c.set(plane.normal.x,plane.normal.y,plane.normal.z,plane.constant);
    const p = reflected.projectionMatrix.elements;
    q.set((Math.sign(c.x)+p[8])/p[0],(Math.sign(c.y)+p[9])/p[5],-1,(1+p[10])/p[14]);
    if(c.dot(q) <= .001) { u.uMirrorAmount.value=0; return; }
    c.multiplyScalar(2/c.dot(q));
    p[2]=c.x; p[6]=c.y; p[10]=c.z+1; p[14]=c.w;
    reflected.projectionMatrixInverse.copy(reflected.projectionMatrix).invert();
    u.uMirrorVP.value.multiplyMatrices(reflected.projectionMatrix,reflected.matrixWorldInverse);
    const shadows=renderer.shadowMap, auto=shadows.autoUpdate, dirty=shadows.needsUpdate;
    const visible=sea.mesh.visible;
    try {
      sea.mesh.visible=false;
      shadows.autoUpdate=shadows.needsUpdate=false;
      renderer.setRenderTarget(target);
      renderer.render(scene,reflected);
      u.uMirror.value=target.texture;
      u.uMirrorAmount.value=1;
      last=time;
      passes++;
    } finally {
      shadows.autoUpdate=auto;
      shadows.needsUpdate=dirty;
      sea.mesh.visible=visible;
      renderer.setRenderTarget(null);
    }
  }
  return {update, invalidate(){last=-Infinity; primed=false;}, count:()=>passes};
}

const vertexShader = `
  varying vec2 coord;
  void main(){ coord=uv; gl_Position=vec4(position.xy,0.,1.); }
`;
const brightShader = `
  varying vec2 coord;
  uniform sampler2D frame;
  uniform vec2 pixel;
  vec3 extractLight(vec2 uv) {
    vec3 v=texture2D(frame,uv).rgb;
    return min(vec3(5.),v)*smoothstep(.86,1.9,max(v.r,max(v.g,v.b)));
  }
  void main(){
    vec2 a=pixel, b=vec2(a.x,-a.y);
    gl_FragColor=vec4(.25*(extractLight(coord+a)+extractLight(coord-a)+
      extractLight(coord+b)+extractLight(coord-b)),1.);
  }
`;
const compositeShader = `
  #include <packing>
  varying vec2 coord;
  uniform sampler2D frame, bright, depthMap, sunShadow;
  uniform vec2 pixel, clipRange;
  uniform vec3 eye, sunlight, lightDir, haze;
  uniform mat4 unproject, previous, lightVP;
  uniform float motion, night;
  float depthAt(vec2 uv) {
    return -perspectiveDepthToViewZ(texture2D(depthMap,uv).r,clipRange.x,clipRange.y);
  }
  float cavity(vec2 offset,float z) {
    float dz=z-depthAt(coord+offset);
    return smoothstep(.015,.12,dz)*(1.-smoothstep(.16,.8,dz));
  }
  ${resolveEffects}
  void main(){
    float d=texture2D(depthMap,coord).r;
    vec4 pos=unproject*vec4(vec3(coord,d)*2.-1.,1.);
    pos/=max(pos.w,.000001);
    float z=-perspectiveDepthToViewZ(d,clipRange.x,clipRange.y);
    vec3 rgb=diffuseSkin(texture2D(frame,coord),z);
    if(d<1.) {
      if(z<48.) {
        vec2 r=pixel*clamp(45./z,1.5,8.);
        float ao=cavity(vec2(r.x,0.),z)+cavity(vec2(-r.x,0.),z)+
          cavity(vec2(0.,r.y),z)+cavity(vec2(0.,-r.y),z);
        rgb*=1.-.095*ao*(1.-smoothstep(28.,48.,z));
      }
      if(motion>0.) {
        vec4 last=previous*pos;
        vec2 velocity=coord-(.5+.5*last.xy/max(.001,last.w));
        // Keep the chase subject legible. Reject jumps and cuts.
        float shift=length(velocity);
        float weight=motion*smoothstep(.09,.36,length(coord-vec2(.5,.4)))*
          (1.-smoothstep(.04,.11,shift));
        vec2 streak=velocity*min(.45,.009/max(.001,shift))*weight;
        rgb=(rgb*2.+texture2D(frame,coord-streak*.5).rgb+texture2D(frame,coord-streak).rgb)*.25;
      }
    }
    vec4 fog=fogAt(z);
    rgb=rgb*fog.a+fog.rgb;
    vec3 halo=vec3(0.);
    for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++) {
      halo+=texture2D(bright,coord+vec2(float(x),float(y))*pixel*5.).rgb*
        float((2-abs(x))*(2-abs(y)));
    }
    rgb+=halo*mix(.006,.014,night);
    float luma=dot(rgb,vec3(.2126,.7152,.0722));
    rgb=mix(vec3(luma),rgb,1.04);
    rgb*=mix(vec3(.977,1.,1.04),vec3(1.035,1.,.968),smoothstep(.12,.8,luma)*(1.-night));
    gl_FragColor=vec4(max(rgb,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

// The sky is captured in linear HDR, independently of buildings and the sea.
// Three filters this cube for the roughness of each standard material.
export function createOptics(renderer,scene,camera,sky,sea,lighting) {
  const dome = new T.Scene();
  dome.add(sky.mesh.clone());
  const cube = new T.WebGLCubeRenderTarget(64,{type:T.HalfFloatType});
  const probe = new T.CubeCamera(.5,16000,cube);
  const mirror = createMirror(renderer,scene,sea);
  const hdr = new T.WebGLRenderTarget(1,1,{
    type:T.HalfFloatType, depthTexture:new T.DepthTexture(1,1,T.UnsignedIntType), samples:2
  });
  const glow = new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  const volume=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false});
  let headlights;
  const screen = new T.OrthographicCamera(-1,1,1,-1,0,1);
  const {sun,sunDir,fog} = lighting;
  const uniforms = {
    volume:{value:volume.texture}, volumeSize:{value:new T.Vector2()},
    mist:{value:densityTexture()}, mistTime:{value:0}, samples:{value:14},
    beamView:{value:new T.Matrix4()}, lamps:{value:new T.Vector4(0,0,1,0)},
    frame:{value:hdr.texture}, bright:{value:glow.texture}, depthMap:{value:hdr.depthTexture},
    sunShadow:{value:null}, lightVP:{value:sun.shadow.matrix}, lightDir:{value:sunDir},
    clipRange:{value:new T.Vector2()}, eye:{value:camera.position}, pixel:{value:new T.Vector2()},
    sunlight:{value:new T.Color()}, haze:{value:fog.color}, motion:{value:0}, night:{value:0},
    unproject:{value:new T.Matrix4()}, previous:{value:new T.Matrix4()}
  };
  const material = fragmentShader => new T.ShaderMaterial({
    uniforms, vertexShader,fragmentShader,depthTest:false,depthWrite:false
  });
  const fogPass=material(atmosphereShader), extract=material(brightShader), composite=material(compositeShader);
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),extract);
  quad.frustumCulled=false;
  renderer.info.autoReset=false;
  let hour, history=false, post=false, captures=0;
  new RGBELoader().load('./EnvironmentAssets/Sky/kloofendal_48d_partly_cloudy_puresky_2k.hdr', photo=>{
    photo.wrapS=T.RepeatWrapping;
    sky.uniforms.uSkyPhoto.value=photo;
    sky.uniforms.uPhotoBlend.value=1;
    invalidate();
  },undefined,()=>console.warn('HDR sky unavailable. Using the procedural sky.'));
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  function invalidate() {
    history=false;
    hour=undefined;
    mirror.invalidate();
  }
  function render(quality,recording,sunHour,time,dt,player) {
    renderer.info.reset();
    const supported = renderer.extensions.has('EXT_color_buffer_float');
    const environment = supported && quality!=='low';
    const enabled = environment && !recording && (quality==='high' || quality==='ultra');
    if(environment && hour!==sunHour) {
      probe.update(renderer,dome);
      captures++;
      hour=sunHour;
      mirror.invalidate();
    }
    scene.environment=environment ? cube.texture : null;
    scene.environmentIntensity=.28;
    if(post && !enabled) {
      hdr.dispose();
      glow.dispose();
      volume.dispose();
      history=false;
    }
    post=enabled;
    camera.updateMatrixWorld();
    mirror.update(camera,time,enabled,player.mode==='boat');
    if(!enabled) {
      renderer.render(scene,camera);
      return;
    }
    const {width,height} = renderer.domElement;
    if(hdr.width!==width || hdr.height!==height) {
      history=false;
      hdr.setSize(width,height);
      volume.setSize(Math.max(1,width>>1),Math.max(1,height>>1));
      uniforms.volumeSize.value.set(volume.width,volume.height);
      glow.setSize(Math.max(1,width>>2),Math.max(1,height>>2));
    }
    renderer.setRenderTarget(hdr);
    renderer.render(scene,camera);
    uniforms.pixel.value.set(1/width,1/height);
    uniforms.clipRange.value.set(camera.near,camera.far);
    uniforms.sunShadow.value=sun.shadow.map?.texture ?? null;
    uniforms.sunlight.value.copy(sun.color).multiplyScalar(sun.intensity*.45);
    uniforms.night.value=lighting.mood.value.z;
    uniforms.unproject.value.multiplyMatrices(camera.matrixWorld,camera.projectionMatrixInverse);
    uniforms.motion.value=history && dt>0 && dt<.06 && player.active && !reducedMotion.matches ?
      T.MathUtils.smoothstep(Math.abs(player.speed),12,32) : 0;
    headlights ??= scene.getObjectByName('Vehicle5km_Headlights');
    const lamp=headlights?.children[0];
    if(lamp?.intensity>0) {
      uniforms.beamView.value.copy(headlights.matrixWorld).invert();
      uniforms.lamps.value.set(lamp.position.x,lamp.position.z,lamp.distance,lamp.intensity*.065);
    } else uniforms.lamps.value.w=0;
    uniforms.mistTime.value=time;
    uniforms.samples.value=quality==='ultra'?24:14;
    quad.material=fogPass;
    renderer.setRenderTarget(volume);
    renderer.render(quad,screen);
    quad.material=extract;
    renderer.setRenderTarget(glow);
    renderer.render(quad,screen);
    quad.material=composite;
    renderer.setRenderTarget(null);
    renderer.render(quad,screen);
    uniforms.previous.value.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    history=true;
  }
  // Compile streamed meshes against the active destination. Compiling for
  // the canvas produces a different color-space and tone-mapping program.
  function compile(group) {
    const prior=renderer.getRenderTarget();
    try {
      if(post) renderer.setRenderTarget(hdr);
      renderer.compile(group,camera,scene);
    } finally {
      renderer.setRenderTarget(prior);
    }
  }
  return {render,invalidate,compile,stats:()=>({
    post, fogSteps:post ? uniforms.samples.value : 0, beams:post && uniforms.lamps.value.w>0,
    photo:!!sky.uniforms.uSkyPhoto.value, sky:!!scene.environment, captures, reflections:mirror.count(),
    mirror:sea.uniforms.uMirrorAmount.value>0, motion:post ? uniforms.motion.value : 0
  })};
}
