import * as T from 'three';

// Sample a periodic density field with hardware trilinear interpolation.
// It moves in world space, so turning the camera cannot drag the mist.
export function densityTexture() {
  const n=32, values=new Uint8Array(n*n*n);
  let seed=1941;
  for(let i=0;i<values.length;i++) {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    values[i]=seed>>>24;
  }
  const map=new T.Data3DTexture(values,n,n,n);
  map.format=T.RedFormat;
  map.minFilter=map.magFilter=T.LinearFilter;
  map.wrapS=map.wrapT=map.wrapR=T.RepeatWrapping;
  map.needsUpdate=true;
  return map;
}

export const atmosphereShader=`
  #include <packing>
  varying vec2 coord;
  uniform sampler2D depthMap,sunShadow;
  uniform highp sampler3D mist;
  uniform vec3 eye,sunlight,lightDir,haze;
  uniform mat4 unproject,lightVP,beamView;
  uniform vec4 lamps;
  uniform float mistTime,night;
  uniform int samples;
  float cone(vec3 p,float side) {
    vec3 d=p-vec3(lamps.x*side,.95,lamps.y);
    float radius=max(.001,d.z*.68);
    float coverage=length(d.xy-vec2(0.,-.044)*d.z)/radius;
    return smoothstep(0.,1.2,d.z)*(1.-smoothstep(.19,1.,coverage))*
      (1.-smoothstep(.25,1.,d.z/lamps.z))/(1.+dot(d,d)*.046);
  }
  void main() {
    float depth=texture2D(depthMap,coord).r;
    vec4 surface=unproject*vec4(vec3(coord,depth)*2.-1.,1.);
    vec3 delta=surface.xyz/max(.000001,surface.w)-eye;
    float dist=max(.0001,length(delta));
    vec3 ray=delta/dist;
    float path=min(dist,165.);
    // Henyey-Greenstein phase, g=.58. The phase is normalized to
    // isotropic radiance rather than using a screen-space sun halo.
    float phase=.6636/pow(max(.1764,1.3364-1.16*dot(ray,lightDir)),1.5);
    float jitter=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
    vec3 scatter=vec3(0.);
    float remain=1.,previous=0.;
    for(int i=0;i<24;i++){
      if(i>=samples) break;
      float t=(float(i)+1.)/float(samples);
      float end=path*t*t;
      float ds=end-previous;
      vec3 point=eye+ray*(previous+ds*(.22+.56*jitter));
      previous=end;
      vec3 p=point*vec3(.0011,.0025,.0011)+vec3(mistTime*.0006,0.,mistTime*.00021);
      float cloud=texture(mist,p).r*.74+texture(mist,p*3.1).r*.26;
      float local=mix(.32,1.62,smoothstep(.19,.81,cloud))*exp(-max(0.,point.y)*.028);
      float through=exp(-local*ds*mix(.00062,.00112,night));
      vec3 sc=(lightVP*vec4(point,1.)).xyz;
      float visible=1.;
      if(all(greaterThan(sc,vec3(0.))) && all(lessThan(sc,vec3(1.)))) {
        float blocker=unpackRGBAToDepth(texture2D(sunShadow,sc.xy));
        float edge=min(min(sc.x,1.-sc.x),min(sc.y,1.-sc.y));
        visible=mix(1.,smoothstep(-.0006,.0006,blocker-sc.z),smoothstep(0.,.055,edge));
      }
      vec3 light=haze*.68+sunlight*(.12+.23*phase)*visible;
      if(lamps.w>0.) {
        vec3 q=(beamView*vec4(point,1.)).xyz;
        light+=vec3(1.,.78,.51)*lamps.w*(cone(q,-1.)+cone(q,1.));
      }
      scatter+=remain*(1.-through)*light;
      remain*=through;
    }
    gl_FragColor=vec4(scatter,remain);
  }
`;

// Edge-aware upsampling. Never pull bright distant haze through a face
// or the silhouette of a passing vehicle.
export const resolveEffects=`
  uniform sampler2D volume;
  uniform vec2 volumeSize;
  vec4 fogAt(float z) {
    vec2 p=coord*volumeSize-.5, f=fract(p);
    vec4 sum=vec4(0.);
    float weights=0.;
    for(int j=0;j<2;j++) for(int i=0;i<2;i++) {
      vec2 k=vec2(float(i),float(j));
      vec2 uv=(floor(p)+k+.5)/volumeSize;
      vec2 w=mix(1.-f,f,k);
      float dz=abs(min(z,165.)-min(depthAt(uv),165.));
      float weight=w.x*w.y/(1.+dz*dz*.6);
      sum+=weight*texture2D(volume,uv);
      weights+=weight;
    }
    return mix(vec4(0.,0.,0.,1.),sum/max(.0001,weights),smoothstep(0.,.18,weights));
  }
  // Diffuse light travels farther in the red channel. The matte skin
  // shader stores its coverage in the HDR buffer's otherwise unused alpha.
  vec3 diffuseSkin(vec4 center,float z) {
    float coverage=clamp(1.-center.a,0.,1.);
    if(coverage<.04 || z>10.) return center.rgb;
    vec3 sum=center.rgb, weights=vec3(1.);
    float radius=clamp(.008/(pixel.y*z),.65,8.);
    for(int i=0;i<12;i++) {
      float phi=float(i)*2.399963;
      float r=(float(i)+.5)/12.;
      vec2 uv=coord+vec2(cos(phi),sin(phi))*r*pixel*radius;
      vec4 sampleColor=texture2D(frame,uv);
      float mask=(1.-sampleColor.a)*(1.-smoothstep(.004,.024,abs(z-depthAt(uv))));
      vec3 weight=exp(-vec3(2.2,6.8,13.)*r*r)*mask;
      weights+=weight;
      sum+=weight*sampleColor.rgb;
    }
    return mix(center.rgb,sum/weights,.72*coverage);
  }
`;
