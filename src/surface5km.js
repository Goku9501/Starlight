import * as THREE from 'three';

// Tileable stone aggregate. Use the same height field for pore darkening,
// microsurface roughness and tangent-space normals, all in linear space.
export function surfaceMaps(repeat, seed) {
  const n = 128, height = new Float32Array(n*n);
  const random = () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0) / 4294967296);
  for (const period of [16,8,4,2,1]) {
    const grid = n/period;
    const lattice = Float32Array.from({length:grid*grid},random);
    const at = (x,y) => lattice[x%grid + (y%grid)*grid];
    for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
      const i=Math.floor(x/period), j=Math.floor(y/period);
      const row = b => THREE.MathUtils.lerp(at(i,b),at(i+1,b),x%period/period);
      height[x+y*n] += THREE.MathUtils.lerp(row(j),row(j+1),y%period/period)/5;
    }
  }
  function texture() {
    const t = new THREE.DataTexture(new Uint8Array(n*n*4),n,n);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = t.needsUpdate = true;
    t.repeat.setScalar(repeat);
    return t;
  }
  const packed=texture(), normals=texture();
  const h=(x,y)=>height[(x+n)%n + ((y+n)%n)*n];
  const normal=new THREE.Vector3();
  for(let y=0;y<n;y++) for(let x=0;x<n;x++) {
    const i=4*(x+y*n);
    const pore=THREE.MathUtils.smoothstep(.58-h(x,y),0,.36);
    packed.image.data.set([255-55*pore,204+51*pore,0,255],i);
    normal.set(h(x-1,y)-h(x+1,y),h(x,y-1)-h(x,y+1),1).normalize();
    normals.image.data.set([127.5*(1+normal.x),127.5*(1+normal.y),127.5*(1+normal.z),255],i);
  }
  return {aoMap:packed, roughnessMap:packed, normalMap:normals};
}
