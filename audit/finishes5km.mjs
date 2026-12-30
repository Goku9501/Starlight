import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as T from 'three';
import {RGBELoader} from 'three/addons/loaders/RGBELoader.js';
import {applyFinishes} from '../src/finishes5km.js';
import {densityTexture} from '../src/volume5km.js';

// Validate the bundled asset, including the source projection assumed by
// the sun remap. A missing file or an HTML error page must fail this test.
const file=readFileSync('EnvironmentAssets/Sky/kloofendal_48d_partly_cloudy_puresky_2k.hdr');
const photo=new RGBELoader().setDataType(T.FloatType).parse(file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength));
assert.deepEqual([photo.width,photo.height],[2048,1024]);
assert.ok(photo.data[(239*2048+1218)*4+1]>1000);

const field=densityTexture();
assert.equal(field.wrapR,T.RepeatWrapping);
assert.equal(field.image.data.length,32**3);
assert.deepEqual(field.image.data,densityTexture().image.data);

const group=new T.Group(), geo=new T.BoxGeometry();
const base=new T.MeshStandardMaterial(), glass=new T.MeshStandardMaterial({transparent:true});
const material=new T.MeshStandardMaterial({roughnessMap:new T.Texture()});
const first=new T.Mesh(geo,base);
group.add(first,new T.InstancedMesh(geo,base,2),new T.Mesh(geo,glass),new T.Mesh(geo,material));
const original=geo.attributes.position.array.slice();
base.onBeforeCompile=shader=>{shader.uniforms.preserved={value:true};};
const beforeGlass=glass.onBeforeCompile,beforeAuthored=material.onBeforeCompile;
applyFinishes(group);
const patched=base.onBeforeCompile;
applyFinishes(group);
assert.equal(base.onBeforeCompile,patched);
assert.equal(glass.onBeforeCompile,beforeGlass);
assert.equal(material.onBeforeCompile,beforeAuthored);
assert.deepEqual(geo.attributes.position.array,original);
const shader={...T.ShaderLib.standard,uniforms:{}};
base.onBeforeCompile(shader);
assert.ok(shader.uniforms.preserved.value);
assert.match(shader.fragmentShader,/roughnessFactor=clamp/);
const rgba=shader.uniforms.finishMap.value.image.data;
for(let i=0;i<4;i++) {
  const values=new Set();
  for(let j=i;j<rgba.length;j+=4) values.add(rgba[j]);
  assert.ok(values.size>10,'Missing surface variation in channel '+i);
}
console.log('Photographic sky, density volume and material layering passed');
