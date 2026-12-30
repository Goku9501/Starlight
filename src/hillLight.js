import * as T from 'three';
const { smoothstep, lerp } = T.MathUtils;

// Distant ridgelines are drawn in the sky only, behind the playable terrain.
// Each band uses its own elevation profile and distance colour.
export const ridgeSky = `
float ridge(float a){
 return .45*sin(a*6.)+.27*sin(a*17.+3.)+.13*sin(a*44.)+.06*sin(a*93.)+.032*sin(a*184.)+.015*sin(a*414.);
}
vec3 headlands(vec3 col,vec3 d,float sunAmt,vec3 mood) {
 float night=mood.z;
 float evening=mood.y;
 float a=atan(d.z,-d.x);
 float inland=smoothstep(-.5,.48,-d.x-d.z);
 float disc=1.-smoothstep(.019,.022,distance(d,uSunDir));
 vec3 glow=mix(vec3(1.,.38,.09),vec3(.3,.52,1.),night);
 col+=glow*(pow(sunAmt,60.)*.48+pow(sunAmt,520.)*1.25);
 col+=mix(vec3(12.,6.,2.),vec3(1.4,1.8,2.2),night)*disc;
 float wisp=ridge(d.x*.72+1.1+d.y*1.3)+ridge(1.8+d.z*.48+d.y*4.);
 float cloud=smoothstep(.65,1.15,wisp)*smoothstep(.04,.24,d.y);
 col=mix(col,uHorizonColor*1.5,cloud*.27*(1.-night));
 if(night>0. && d.y>.05) {
   vec2 p=d.xz/(d.y+.32)*180.;
   float k=fract(sin(dot(floor(p),vec2(12.9898,78.233)))*43758.5453);
   col+=night*step(.996,k)*(1.-smoothstep(.04,.31,length(fract(p)-.5)))*.46;
 }
 vec3 distant=mix(vec3(.29,.47,.57),vec3(.84,.32,.18),evening);
 distant=mix(distant,vec3(.025,.059,.14),night);
 vec3 nearCol=mix(vec3(.13,.25,.30),vec3(.34,.15,.18),evening);
 nearCol=mix(nearCol,vec3(.008,.023,.062),night);
 for(int i=0;i<3;i++){
   float f=float(i);
   float y=inland*(.146-.042*f+.084*ridge(a+f*1.6+.4))-.009;
   float mask=1.-smoothstep(y-.001,y+.0015,d.y);
   vec3 rock=mix(distant,nearCol,f*.45);
   rock+=glow*pow(sunAmt,22.)*(.29-.09*f)*evening*(1.-night);
   col=mix(col,mix(rock,uHorizonColor,.26*(1.-smoothstep(.0,.14,d.y))),mask*inland);
 }
 return col;
}
`;

// One clock drives the sky, sea, road grading, lamps and headlights.
// Only the visibility range changes with zoom. A mountain road should have
// the same near-field contrast as a street at sea level.
export function createAtmosphere(sun, hemi, fog, sky, sea, direction, visibility = 1) {
  const mood = sky.uMood.value;
  const axisX = new T.Vector3(),
    axisY = new T.Vector3(),
    tint = new T.Color();
  function palette(hour) {
    const evening = Math.max(smoothstep(hour, 15.3, 17.8), 1 - smoothstep(hour, 7, 10));
    const night = Math.max(smoothstep(hour, 18.65, 20.1), 1 - smoothstep(hour, 5.5, 7.1));
    const lamps = Math.max(smoothstep(hour, 18, 19.65), 1 - smoothstep(hour, 6, 7.5));
    mood.set(lamps, evening, night);
    const shade = (out, day, gold, blue) =>
      out.set(day).lerp(tint.set(gold), evening).lerp(tint.set(blue), night);
    shade(sky.uTopColor.value, '#126baf', '#455c97', '#07122e');
    shade(sky.uMidColor.value, '#4494cb', '#d37d75', '#162e63');
    shade(sky.uHorizonColor.value, '#cce4ec', '#ffc48a', '#455890');
    shade(fog.color, '#b0cfe3', '#e9a389', '#263f70');
    shade(sun.color, '#fff1cf', '#ffb469', '#8cb7ff');
    shade(hemi.color, '#add6ff', '#97bbff', '#6797ee');
    shade(hemi.groundColor, '#aca199', '#998396', '#485798');
    sun.intensity = lerp(2.7 + evening * 0.72, 0.48, night);
    hemi.intensity = lerp(1.53, 0.83, night);
    direction
      .lerp(axisX.set(hour < 12 ? 1 : -1, 0.17, 0.18), evening)
      .lerp(axisY.set(-1, 0.34, -0.26), night)
      .normalize();
    axisX.crossVectors(sun.up, direction).normalize();
    axisY.crossVectors(direction, axisX);
    sky.uSunDir.value.copy(direction);
    sea.uSunDir.value.copy(direction);
    sky.uSunColor.value.copy(sun.color);
    sea.uSunColor.value.copy(sun.color);
    sky.uFogColor.value.copy(fog.color);
    sea.uFogColor.value.copy(fog.color);
    shade(sea.uShallowColor.value, '#1bb8b3', '#348b93', '#164067');
    shade(sea.uDeepColor.value, '#0a4d78', '#314e6a', '#071b39');
    return lamps;
  }
  function focus(point, range) {
    const aerial = smoothstep(range, 45, 515);
    const wideAerial = smoothstep(range, 850, 2400);
    const ultraAerial = smoothstep(range, 2400, 5800);
    const vista = smoothstep(point.y, 40, 125) * (1 - aerial);
    fog.near = lerp(lerp(lerp(-25, 400, aerial), 1800, wideAerial), 6500, ultraAerial);
    fog.far = lerp(lerp(lerp(lerp(340, 175, mood.z) * visibility + vista * 260, 1610, aerial), 7800, wideAerial), 18000, ultraAerial);
    sea.uFogNear.value = lerp(lerp(lerp(0, 460, aerial), 1900, wideAerial), 6800, ultraAerial);
    sea.uFogFar.value = lerp(
      lerp(lerp(lerp(370, 210, mood.z) * visibility + vista * 260, 1650, aerial), 8200, wideAerial),
      18500,
      ultraAerial,
    );
    // Snap in the light's orthographic plane to whole shadow texels.
    // Recompute the spacing when the player changes the quality preset.
    const { camera, mapSize } = sun.shadow;
    const texel = (camera.right - camera.left) / mapSize.x;
    const x = axisX.dot(point),
      y = axisY.dot(point);
    sun.target.position
      .copy(point)
      .addScaledVector(axisX, Math.round(x / texel) * texel - x)
      .addScaledVector(axisY, Math.round(y / texel) * texel - y);
    sun.position.copy(sun.target.position).addScaledVector(direction, 280);
  }
  return { palette, focus };
}

// Split-tone ground materials after tone mapping without another render pass.
export function grade(material, mood) {
  const prepare = material.onBeforeCompile;
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => key + '-graded';
  material.onBeforeCompile = function (shader, renderer) {
    prepare.call(this, shader, renderer);
    shader.uniforms.worldMood = mood;
    shader.fragmentShader =
      'uniform vec3 worldMood;\n' +
      shader.fragmentShader.replace(
        '#include <tonemapping_fragment>',
        `
      #include <tonemapping_fragment>
      vec3 c=gl_FragColor.rgb;
      float light=smoothstep(.02,.6,dot(c,vec3(.22,.7,.08)));
      vec3 balance=mix(vec3(.84,.91,1.15),vec3(1.08,1.,.91),light);
      gl_FragColor.rgb=mix(c,c*balance,worldMood.y*(1.-worldMood.z));
    `,
      );
  };
}
