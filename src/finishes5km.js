import * as T from 'three';
import { surfaceMaps } from './surface5km.js';

// Object-space sampling survives missing UVs, deformation, draw-range
// changes and instancing. Keep one texture per finish across all districts.
const finishes = new Map();
const applied = new WeakSet();
const settings = {
  masonry: [1.9, .24, .65],
  foliage: [5, .12, .32],
  paint: [5, .065, .19],
  fabric: [9, .135, .38],
  metal: [6, .08, .16],
  timber: [2, .18, .5],
};
function finish(kind) {
  if (finishes.has(kind)) return finishes.get(kind);
  const {normalMap,roughnessMap} = surfaceMaps(1,1103+Object.keys(settings).indexOf(kind)*71);
  const texels=normalMap.image.data, packed=roughnessMap.image.data;
  // XY slope, roughness and cavity. Add ridges along the grain or the weave.
  for(let j=0;j<texels.length;j+=4) {
    const x=(j/4)%128, y=Math.floor(j/512);
    const grain=kind==='timber' ? Math.sin(x*Math.PI/4+Math.sin(y*Math.PI/32)) :
      kind==='fabric' ? Math.cos(x*Math.PI/2)*Math.cos(y*Math.PI/2) : 0;
    texels[j]=T.MathUtils.clamp(texels[j]+grain*36,0,255);
    texels[j+2]=T.MathUtils.clamp(packed[j+1]+grain*16,0,255);
    texels[j+3]=T.MathUtils.clamp(packed[j]+grain*17,0,255);
  }
  roughnessMap.dispose();
  normalMap.name='Aurelia '+kind+' surface';
  finishes.set(kind,normalMap);
  return normalMap;
}

// The matte draw combines face, hair, hands and clothes. These are linear
// RGB samples from the eighteen painted portraits. Use chromaticity plus
// the bind joint, rejecting eyes, accessories and torso/leg garments.
const tones = [
  [227,123,66],[102,34,16],[218,115,66],[193,83,38],[175,74,32],[202,98,51],
  [222,109,63],[173,79,40],[145,63,32],[185,92,51],[122,45,18],[124,43,17],
  [177,77,34],[119,44,17],[131,57,25],[168,71,33],[179,92,53],[122,51,24],
];

const skinVertex = `
  #if defined(USE_SKINNING) && defined(AURELIA_SKIN)
    vec3 c=color.rgb;
    float joint=skinIndex.x;
    bool head=joint==2.;
    bool bare=head || joint==10. || joint==11. || joint==13. || joint==14. ||
      ((joint==4. || joint==7.) && position.y<.56);
    vec2 chroma=c.gb/max(.02,c.r);
    float similarity=1.-smoothstep(.055,.155,length(chroma-skinTint.gb/skinTint.r));
    skinMask=bare ? similarity*smoothstep(.28,.72,c.r/skinTint.r) : 0.;
    skinThin=head ? smoothstep(.075,.122,abs(position.x)) : .38;
  #endif
`;
const surfaceFragment = `
  vec3 w=abs(finishAxis);
  w*=w; w*=w;
  w/=max(.001,w.x+w.y+w.z);
  vec3 p=finishPosition*finishParams.x;
  vec4 relief=texture2D(finishMap,p.zy)*w.x+texture2D(finishMap,p.xz)*w.y+
    texture2D(finishMap,p.xy)*w.z;
  float materialWeight=(1.-skinMask)*(1.-smoothstep(28.,96.,length(vViewPosition)));
  float cavity=mix(1.,relief.a,materialWeight*finishParams.z);
  roughnessFactor=clamp(roughnessFactor*(1.+materialWeight*(relief.b-.84)),.075,1.);
  roughnessFactor=mix(roughnessFactor,.56,skinMask);
  diffuseColor.rgb*=mix(1.,.90+.12*relief.b,materialWeight)*cavity;
  // Unit tangent frame from local surface coordinates, independent of UV0.
  vec2 uv=p.zy*w.x+p.xz*w.y+p.xy*w.z;
  vec3 dx=dFdx(-vViewPosition),dy=dFdy(-vViewPosition);
  vec3 a=cross(dy,normal),b=cross(normal,dx);
  vec2 slope=(relief.xy*2.-1.)*finishParams.y*materialWeight;
  vec3 du=a*dFdx(uv.x)+b*dFdy(uv.x);
  vec3 dv=a*dFdx(uv.y)+b*dFdy(uv.y);
  float scale=inversesqrt(max(1.e-14,max(dot(du,du),dot(dv,dv))));
  normal=normalize(normal+scale*(du*slope.x+dv*slope.y));
`;
function coat(mat,kind,skin) {
  if(applied.has(mat) || !mat.isMeshStandardMaterial || mat.transparent ||
    mat.normalMap || mat.roughnessMap || mat.transmission>0) return;
  applied.add(mat);
  const previous=mat.onBeforeCompile, key=mat.customProgramCacheKey();
  const map=finish(kind), params=new T.Vector3(...settings[kind]);
  mat.customProgramCacheKey=()=>key+'-island-finish-'+!!skin;
  mat.onBeforeCompile=function(shader,renderer) {
    previous.call(this,shader,renderer);
    const common='varying vec3 finishPosition,finishAxis; varying float skinMask,skinThin;\n';
    shader.uniforms.finishMap={value:map};
    shader.uniforms.finishParams={value:params};
    if(skin) shader.uniforms.skinTint={value:skin};
    shader.vertexShader=common+(skin?'#define AURELIA_SKIN\nuniform vec3 skinTint;\n':'')+
      shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        finishPosition=position;
        finishAxis=normal;
        skinMask=0.;
        skinThin=0.;
        ${skinVertex}
      `);
    shader.fragmentShader=common+'uniform sampler2D finishMap; uniform vec3 finishParams;\n'+
      shader.fragmentShader.replace('#include <normal_fragment_maps>',
        '#include <normal_fragment_maps>\n'+surfaceFragment)
      .replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        reflectedLight.indirectDiffuse*=cavity;
        reflectedLight.indirectSpecular*=cavity;
      `);
    if(skin) shader.fragmentShader=shader.fragmentShader
      .replace('#include <lights_fragment_end>',`
        #include <lights_fragment_end>
        #if NUM_DIR_LIGHTS > 0
          vec3 L=directionalLights[0].direction;
          float through=max(0.,dot(-normal,L))*pow(max(0.,dot(-normalize(vViewPosition),L)),2.);
          vec3 transmit=exp(-vec3(1.6,4.2,6.2)*(1.-.72*skinThin));
          reflectedLight.directDiffuse+=diffuseColor.rgb*directionalLights[0].color*
            transmit*through*.29*skinMask;
        #endif
      `)
      .replace('#include <opaque_fragment>',`
        #include <opaque_fragment>
        #ifndef TONE_MAPPING
          gl_FragColor.a=1.-skinMask;
        #endif
      `);
  };
}

export function applyFinishes(root,role='masonry') {
  const index=/^C(\d\d)$/.exec(role);
  const skin=index ? new T.Vector3(...tones[Number(index[1])-1]).multiplyScalar(1/255) : null;
  root.traverse(o=>{
    if(!o.isMesh || !o.geometry.attributes.normal) return;
    const mat=o.material;
    if(!mat?.isMeshStandardMaterial || applied.has(mat)) return;
    const name=o.name+' '+mat.name;
    const portrait=skin && o.isSkinnedMesh && mat.vertexColors && /_mat_0|Cloth and skin/.test(name);
    const kind=portrait ? 'fabric' : mat.metalness>.32 ? 'metal' :
      /wood|timber|plank|pier|crate|barrel/i.test(name) ? 'timber' :
      /leaf|leaves|foliage|plants|tree|grass|shrub/i.test(name) ? 'foliage' :
      /seat|leather|cloth|fabric|rubber|tyre/i.test(name) ? 'fabric' :
      index ? 'metal' : role;
    coat(mat,kind,portrait ? skin : null);
  });
}
