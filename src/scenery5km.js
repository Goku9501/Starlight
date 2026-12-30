// Stream a fixed ring of 10 m tiles. Match the triangle split of terrainChunks'
// 2.5 m surface so roots stay attached even on steep ridges.
import * as THREE from 'three';
import { sampleTerrain5km } from './terrain5km.js';
import { sample5kmRoadDeckHeight } from './roads5km.js';

const bare = new Set(['sea', 'harbor', 'old_town', 'downtown', 'oasis', 'salt_flats']);
const dry = new Set(['quarry', 'beach', 'solar_basin', 'wind_mesa']);
function tuft() {
  const pos = [],
    colors = [];
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4,
      x = Math.sin(a),
      z = Math.cos(a),
      r = 0.043 * i,
      h = 0.27 + 0.15 * Math.cos(i * 5);
    pos.push(
      x * r - z * 0.033,
      -0.04,
      z * r + x * 0.033,
      x * r + z * 0.033,
      -0.04,
      z * r - x * 0.033,
      x * (r + 0.12),
      h,
      z * (r + 0.12),
    );
    colors.push(0.31, 0.36, 0.23, 0.4, 0.43, 0.29, 1, 0.96, 0.78);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}
export function streamMeadow(scene) {
  const time = { value: 0 },
    actor = { value: new THREE.Vector3() },
    radius = { value: 1 };
  const dummy = new THREE.Object3D(),
    color = new THREE.Color(),
    slots = [],
    grid = [];
  function pool(geo, count, grass) {
    const mat = new THREE.MeshLambertMaterial({
      vertexColors: grass,
      side: grass ? THREE.DoubleSide : THREE.FrontSide,
    });
    mat.customProgramCacheKey = () => (grass ? 'blades' : 'scree');
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, { tWind: time, actor, radius });
      shader.vertexShader =
        'uniform float tWind, radius; uniform vec3 actor;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          [
            '#include <begin_vertex>',
            'vec2 offset5 = instanceMatrix[3].xz-actor.xz;',
            'float dist5=length(offset5);',
            'transformed *= (1.-smoothstep(19.,29.,dist5));',
            grass
              ? 'float pressed=1.-smoothstep(radius*.35,radius,dist5); transformed.xz += max(0.,position.y)*(vec2(.19*sin(tWind*2.1+offset5.x*.8+actor.x*.8+instanceMatrix[3].z*.37),.07)+pressed*offset5/max(.01,dist5)); transformed.y*=1.-pressed*.84;'
              : '',
          ].join('\n'),
        );
    };
    const mesh = new THREE.InstancedMesh(geo, mat, 49 * count);
    mesh.name = grass ? '5km wild oats' : '5km scree and low scrub';
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.instanceMatrix.array.fill(0);
    mesh.setColorAt(0, color);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    scene.add(mesh);
    return { mesh, count };
  }
  // Wider, sparse clumps retain a mid-distance silhouette beyond the
  // individual pressure-responsive blades. Same fixed slot count.
  const distant = pool(tuft(), 96, true);
  distant.mesh.name='5km meadow drifts';
  distant.mesh.material.customProgramCacheKey=()=> 'drifts';
  const wind=distant.mesh.material.onBeforeCompile;
  distant.mesh.material.onBeforeCompile=shader=>{
    wind(shader);
    shader.vertexShader=shader.vertexShader.replace('1.-smoothstep(19.,29.,dist5)',
      'smoothstep(13.,27.,dist5)*(1.-smoothstep(60.,96.,dist5))');
  };
  const blades = pool(tuft(), 224, true),
    stones = pool(new THREE.DodecahedronGeometry(1), 8, false);
  function fill(tx, tz, index, detail) {
    let seed = ((tx * 374761393) ^ (tz * 668265263) ^ 12345) >>> 0;
    const rand = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
    let g = 0,
      s = 0;
    for (let j = 0; j < 25; j++)
      grid[j] = sampleTerrain5km(tx * 10 + (j % 5) * 2.5, tz * 10 + Math.floor(j / 5) * 2.5);
    for (let j = 0; j < 24; j++) {
      if (j % 5 === 4 || j >= 20) continue;
      const { biome, y: a } = grid[j];
      if (bare.has(biome) || a < 0.6) continue;
      const sand = dry.has(biome);
      const x0 = tx * 10 + (j % 5) * 2.5,
        z0 = tz * 10 + Math.floor(j / 5) * 2.5;
      const b = grid[j + 1].y,
        c = grid[j + 5].y,
        d = grid[j + 6].y;
      const patch = 0.65 + 0.23 * Math.sin(x0 * 0.34 + Math.sin(z0 * 0.52)) + 0.12 * Math.sin(z0 * 0.6);
      for (let i = 0; i < 14; i++) {
        const stone = i === 0 && s < 8 && rand() < 0.32;
        if (!stone && rand() > patch * detail * (sand ? 0.055 : 1)) continue;
        const u = rand(),
          v = rand(),
          x = x0 + u * 2.5,
          z = z0 + v * 2.5;
        const y = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
        if (y < 0.6 || sample5kmRoadDeckHeight(x + 2500, 2500 - z) !== null) continue;
        const scale = 0.62 + rand() * 0.74;
        dummy.position.set(x, y, z);
        dummy.rotation.y = rand() * 6.28;
        if (stone) {
          const bush = !sand && rand() < 0.36;
          const size = (bush ? 0.38 : 0.13) * scale;
          dummy.scale.set(size, size * (bush ? 1.15 : 0.58), size * 0.8);
          color.set(bush ? '#73823c' : sand ? '#c8a579' : '#928476');
        } else {
          dummy.scale.set(scale, scale * patch * (sand ? 0.53 : 1.24), scale);
          color
            .set(sand ? '#deb266' : patch > 0.72 ? '#a5ac4d' : '#dbb95c')
            .multiplyScalar(0.68 + 0.5 * rand());
        }
        dummy.updateMatrix();
        const { mesh, count } = stone ? stones : blades;
        const at = index * count + (stone ? s++ : g++);
        mesh.setMatrixAt(at, dummy.matrix);
        mesh.setColorAt(at, color);
      }
    }
    for (const pool of [blades, stones]) {
      const { mesh, count } = pool,
        start = count * index;
      mesh.instanceMatrix.array.fill(0, (start + (pool === stones ? s : g)) * 16, (start + count) * 16);
      for (const attr of [mesh.instanceMatrix, mesh.instanceColor]) {
        attr.addUpdateRange(start * attr.itemSize, count * attr.itemSize);
        attr.needsUpdate = true;
      }
    }
    slots[index] = { tx, tz, g, s, detail };
  }
  const farSlots = [];
  function drift(tx,tz,index,detail) {
    const {mesh,count}=distant;
    let seed=(Math.imul(tx,15485863)^Math.imul(tz,32452843))>>>0;
    const rand=()=> (seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296;
    const start=index*count;
    let used=0;
    for(let i=0;i<24*detail && used<count;i++) {
      const x=tx*32+rand()*32,z=tz*32+rand()*32;
      const t=sampleTerrain5km(x,z);
      if(t.y<.6||bare.has(t.biome)||dry.has(t.biome)) continue;
      color.set(rand()>.46?'#adad64':'#d1ac5c');
      for(let j=0;j<4 && used<count;j++) {
        const px=x+rand()*2,pz=z+rand()*2;
        if(sample5kmRoadDeckHeight(px+2500,2500-pz)!==null) continue;
        dummy.position.set(px,sampleTerrain5km(px,pz).y-.065,pz);
        dummy.rotation.y=rand()*6.28;
        dummy.scale.set(3,1.2+rand()*.53,3);
        dummy.updateMatrix();
        mesh.setMatrixAt(start+used,dummy.matrix);
        mesh.setColorAt(start+used++,color);
      }
    }
    mesh.instanceMatrix.array.fill(0,(start+used)*16,(start+count)*16);
    for(const attr of [mesh.instanceMatrix,mesh.instanceColor]) {
      attr.addUpdateRange(start*attr.itemSize,count*attr.itemSize);
      attr.needsUpdate=true;
    }
    farSlots[index]={tx,tz,detail,used};
  }
  const order = Array.from({ length: 49 }, (_, i) => [(i % 7) - 3, Math.floor(i / 7) - 3]).sort(
    ([a, b], [c, d]) => a * a + b * b - c * c - d * d,
  );
  return function update(state, elapsed, detail) {
    distant.mesh.visible = blades.mesh.visible = stones.mesh.visible = false;
    if (!state.active || state.mode === 'boat') return;
    time.value = elapsed;
    actor.value.set(state.x, state.y, state.z);
    radius.value = state.mode === 'foot' ? 0.6 : 2;
    let work = 3, distantWork=1;
    for (const [dx,dz] of order) {
      const tx=Math.floor(state.x/32)+dx, tz=Math.floor(state.z/32)+dz;
      const index=(((tx%7)+7)%7)+7*(((tz%7)+7)%7);
      const slot=farSlots[index];
      if(!slot||tx!==slot.tx||tz!==slot.tz||detail!==slot.detail) {
        if(!distantWork) continue;
        distantWork--;
        drift(tx,tz,index,detail);
      }
      distant.mesh.visible ||= farSlots[index].used>0;
    }
    for (const [dx, dz] of order) {
      const tx = Math.floor(state.x / 10) + dx,
        tz = Math.floor(state.z / 10) + dz;
      const index = (((tx % 7) + 7) % 7) + 7 * (((tz % 7) + 7) % 7);
      const slot = slots[index];
      if (!slot || slot.tx !== tx || slot.tz !== tz || slot.detail !== detail) {
        if (!work) continue;
        work--;
        fill(tx, tz, index, detail);
      }
      blades.mesh.visible ||= slots[index].g > 0;
      stones.mesh.visible ||= slots[index].s > 0;
    }
  };
}

// The districts bake position and palette into batched geometry. Shade these
// in world metres, retaining their existing vertex colours and draw batches.
export function shadeDistricts(roads, districts, lighting) {
  for (const group of [roads, ...districts.map((d) => d.group)]) {
    group.traverse((mesh) => {
      if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.material.isMeshStandardMaterial) return;
      const name = mesh.name;
      const stone =
        /SeawallAndBreakwaters|TerracesAndStairs|PlazaAndWalkways|StreetsAndBridges|Roads5km_Paving/.test(
          name,
        );
      const asphalt = /Roads5km_/.test(name);
      const lantern = /PromenadeProps|PlazaAndWalkways/.test(name);
      const facade = /Architecture|_Towers$|TowerAndVillage|VillagesAndMill|Workshops|DomesAndCampus/.test(
        name,
      );
      if (!(stone || asphalt || lantern || facade)) return;
      const mat = mesh.material;
      mat.customProgramCacheKey = () => [stone, asphalt, lantern, facade].join('-');
      mat.onBeforeCompile = (shader) => {
        shader.uniforms.skyMood = lighting.mood;
        shader.vertexShader =
          'varying vec3 streetPos;\n' +
          shader.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\nstreetPos=(modelMatrix*vec4(position,1.)).xyz;',
          );
        shader.fragmentShader = [
          'varying vec3 streetPos; uniform vec3 skyMood;',
          'float blockHash(vec2 p){vec3 q=fract(p.xyx*vec3(.1031,.103,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z);}',
          shader.fragmentShader.replace(
            '#include <emissivemap_fragment>',
            [
              '#include <emissivemap_fragment>',
              'vec3 paint=diffuseColor.rgb; vec2 paving=streetPos.xz; float distM=length(vViewPosition);',
              stone
                ? `
           vec2 cell=paving*vec2(.78,1.52);
           cell.x+=mod(floor(cell.y),2.)*.5;
           vec2 edge=abs(fract(cell)-.5);
           float joint=smoothstep(.466,.498,max(edge.x,edge.y));
           float bond=blockHash(floor(cell));
           diffuseColor.rgb*=mix(1.,.92+.15*bond-.32*joint,1.-smoothstep(14.,48.,distM));
           float line=abs(fract((paving.y+.4)/9.)-.5);
           diffuseColor.rgb*=mix(1.,.74,1.-smoothstep(.012,.016,line));
         `
                : '',
              asphalt
                ? `
           float fleck=blockHash(floor(paving*22.))-.5;
           diffuseColor.rgb*=1.+fleck*.19*(1.-smoothstep(5.,23.,distM))+.05*(blockHash(floor(paving*2.))-.5)*(1.-smoothstep(26.,55.,distM));
         `
                : '',
              lantern
                ? 'if(paint.r>.7 && paint.g>.39 && paint.b<.19) totalEmissiveRadiance+=skyMood.x*vec3(2.,1.21,.48);'
                : '',
              facade
                ? `
           if(paint.b>paint.r*1.45 && paint.g>paint.r && paint.b>.046){
             vec2 windowUV=vec2((streetPos.x+streetPos.z)*.37,streetPos.y*.28);
             vec2 rim=abs(fract(windowUV)-.5);
             float pane=1.-smoothstep(.409,.48,max(rim.x,rim.y));
             float apartment=blockHash(floor(windowUV));
             diffuseColor.rgb*=.56+.46*pane;
             totalEmissiveRadiance+=skyMood.x*vec3(1.,.57,.26)*pane*step(.58,apartment)*(.38+apartment*.53);
           }
         `
                : '',
            ].join('\n'),
          ),
        ].join('\n');
      };
    });
  }
}
