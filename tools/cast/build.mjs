import fs from 'node:fs';
import { Studio, exportResident } from './mesh.mjs';
import { rigFor, body } from './body.mjs';
import { portrait } from './portrait.mjs';
import { wardrobe } from './wardrobe.mjs';
import { generatePlanned1kmWorld } from '../../src/worldDesigner.js';
const manifest = JSON.parse(fs.readFileSync('ASSET_MANIFEST.json'));
const cast = generatePlanned1kmWorld().characterRoutes;
// Reference head and shoes, stature, shoulder breadth, jaw width, face length,
// stride in mm, skin, hair, outer fabric, trim, trousers.
const designs = [
  [6, 4, 0.96, 0.94, 0.98, 1, 542, 'ffba91', 'b34120', '258986', '81d6b6', '635940'],
  [5, 4, 1.025, 1.08, 1.055, 1.02, 534, 'd99970', '51382a', 'da9137', 'ae855a', 'c18233'],
  [5, 5, 1.023, 1.115, 1.065, 1.025, 505, 'c98a64', 'afa292', '396769', '283d53', '435064'],
  [5, 6, 1.01, 0.989, 0.94, 1.02, 558, 'e7a981', '38241d', 'e9d7ae', '338582', 'ddcaa5'],
  [5, 5, 0.99, 1.066, 1.088, 0.99, 493, 'c07a4f', '33221d', 'f7dfb6', 'd3b68d', '866447'],
  [3, 3, 0.94, 0.981, 0.979, 0.982, 578, 'ba7249', '39201b', 'f1af28', '197876', '39302b'],
  [5, 4, 1.018, 1.022, 0.986, 1.024, 554, 'dc9768', '473026', 'f6deb2', 'af8861', '947344'],
  [4, 4, 0.964, 0.974, 1.04, 0.989, 514, 'b67349', '46271d', '4c8d83', '84ad8f', '716444'],
  [5, 5, 1.04, 1.06, 1.018, 1.051, 527, 'c6885c', '625345', 'f4e5c7', '245051', '29424a'],
  [5, 5, 0.945, 1.02, 1, 0.97, 408, 'd79266', 'd2c5ae', 'ebd0a5', 'cfab7c', '73523c'],
  [4, 5, 0.887, 1.006, 1.07, 1.012, 393, 'dea580', 'e6dac7', 'ce9f68', 'a85736', '8e634e'],
  [5, 5, 0.984, 1.047, 1, 1.04, 462, 'bf815b', 'e2d6be', 'd4bb90', '588486', '5d625e'],
];
for (const [idx, row] of designs.entries()) {
  const i = idx + 7;
  if (process.argv.length > 2 && !process.argv.slice(2).includes(String(i))) continue;
  const [head, shoe, scale, wide, jaw, face, step, skin, hair, shirt, trim, trouser] = row;
  const a = {
    i,
    head,
    shoe,
    scale,
    wide,
    jaw,
    face,
    step,
    skin,
    hair,
    shirt,
    trim,
    trouser,
    old: i >= 16 || i === 9,
  };
  const s = new Studio(),
    rig = rigFor(a, cast[i - 1].speed);
  body(s, a, rig);
  portrait(s, a);
  wardrobe(s, a, rig);
  const entry = manifest.characters[i - 1];
  exportResident(s, entry, rig, scale);
  console.log(entry.file, entry.triangles, entry.dimensions_m);
}
const all = [...manifest.environment, ...manifest.characters];
const sum = (key) => all.reduce((acc, a) => acc + a[key], 0);
Object.assign(manifest.summary, {
  total_active_3d_mib: +(sum('size_bytes') / 1048576).toFixed(2),
  total_materials: sum('materials'),
  total_draw_calls: sum('primitives'),
});
manifest.summary.art_notes[1] =
  'C07–C18 use the reference family of C01–C06 with fitted clothing, tools, portraits and a 15-joint walk rig. Distance meshes are generated in the viewer.';
fs.writeFileSync('ASSET_MANIFEST.json', JSON.stringify(manifest, null, 2) + '\n');
