import { landings } from './littoral.js';
import { ROAD_NETWORK, RIVER } from './routes.js';
import { getTerrainHeight, SALT_PANS, WORLD_SIZE } from './terrain.js';
import { createMapViewport } from './worldData.js';

export function drawMaps(design, presets, { worldSize = WORLD_SIZE } = {}) {
  const halfWorld = worldSize * 0.5;
  const map = document.createElement('canvas');
  map.width = map.height = 1000;
  const ctx = map.getContext('2d');
  for (let n = 0; n < 1000; n += 2)
    for (let x = 0; x < 1000; x += 2) {
      const h = getTerrainHeight(x - 500, 500 - n);
      const shade = Math.round((getTerrainHeight(x - 502, 498 - n) - h) * 8);
      const palette = (a, b, f) => a.map((c, i) => Math.round(c + (b[i] - c) * Math.min(1, Math.max(0, f))));
      const field = palette([222, 199, 149], [151, 173, 114], (n - 475) / 220);
      const basin = Math.hypot((x - 764) / 90, (n - 638) / 123);
      const pit = Math.hypot((x - 148) / 138, (n - 496) / 122);
      let land = palette(field, [181, 154, 117], (h - 45) / 23);
      land = palette(land, [206, 128, 87], (1 - pit) * 4);
      land = palette(land, [239, 219, 199], (1 - basin) * 6);
      ctx.fillStyle = h <= 0 ? '#258c9b' : 'rgb(' + land.map((v) => v + shade).join(',') + ')';
      ctx.fillRect(x, 998 - n, 2, 2);
    }
  function line(points, color, width) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    points.forEach(([x, y]) => ctx.lineTo(x, 1000 - y));
    ctx.stroke();
  }
  line(
    RIVER.filter((p) => p[1] > 168),
    '#329aaf',
    12,
  );
  for (const [x, n, width, depth, rotation] of SALT_PANS) {
    ctx.save();
    ctx.translate(x, 1000 - n);
    ctx.rotate(-rotation);
    ctx.fillStyle = '#d7b0bd';
    ctx.strokeStyle = '#ac7876';
    ctx.lineWidth = 2;
    ctx.fillRect(-width / 2, -depth / 2, width, depth);
    ctx.strokeRect(-width / 2, -depth / 2, width, depth);
    ctx.restore();
  }
  for (const r of ROAD_NETWORK) {
    line(r.pts, '#866948', r.width + 3);
    line(r.pts, '#f8e7bc', r.width);
  }
  line(
    [
      [154, 106],
      [298, 196],
    ],
    '#a55433',
    6,
  );
  line(design.tramMapPts, '#107579', 7);
  for (const [file, items] of design.instancesByFile) {
    for (const p of items) {
      const tree = file.includes('/TR');
      if (!tree && !/\/(H|K0[1-4]|B)/.test(file)) continue;
      ctx.fillStyle = tree ? '#537540' : '#b85837';
      ctx.fillRect(p.mx - 3, 997 - p.my, tree ? 4 : 8, tree ? 4 : 8);
    }
  }
  ctx.strokeStyle = '#258c9b';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(544, 652, 36.5, 0, 7);
  ctx.stroke();
  // Keep foot crossings visible on top of the canal and shoreline.
  function path(points) {
    line(points, '#876749', 6);
    line(points, '#ffefca', 3.5);
  }
  for (const side of [-1, 1])
    path([
      [544 + side * 14, 348],
      [544 + side * 49, 348],
    ]);
  for (const x of [448, 498])
    path([
      [x, 175],
      [x, 159],
    ]);
  path([
    [158, 87],
    [179, 87],
  ]);
  for (const x of [424, 520])
    path([
      [x, 186],
      [x, 236],
    ]);
  for (const n of [196, 216, 236])
    path([
      [382, n],
      [562, n],
    ]);
  path([
    [531, 456],
    [531, 484],
  ]);
  path([
    [544, 548],
    [544, 580],
    [588, 580],
    [596, 584],
  ]);
  ctx.fillStyle = '#258c9b';
  ctx.beginPath();
  ctx.arc(544, 468, 8.5, 0, Math.PI * 2);
  ctx.fill();
  for (const site of design.windTurbineSites) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(site.x + 496, site.z + 496, 8, 8);
  }
  ctx.save();
  ctx.setLineDash([6, 5]);
  line(
    [
      [448, 169],
      [455, 136],
      [463, 82],
      [335, 53],
      [196, 57],
      [174, 87],
    ],
    '#fff1b4',
    2,
  );
  ctx.restore();
  for (const l of landings) {
    ctx.fillStyle = '#ffdb74';
    ctx.fillRect(l.x - 3, 997 - l.n, 6, 6);
  }
  const local = document.createElement('canvas');
  local.width = local.height = 1000;
  local.getContext('2d').drawImage(map, 0, 0);
  ctx.font = 'bold 18px system-ui';
  ctx.lineWidth = 4;
  ctx.lineJoin = 'round';
  for (const p of presets.slice(1)) {
    const [x, y] = p.mapTarget;
    ctx.fillStyle = '#132f36';
    ctx.strokeStyle = '#fff3d6';
    ctx.beginPath();
    ctx.arc(x, 1000 - y, 6, 0, 7);
    ctx.fill();
    ctx.stroke();
    const tx = x > 700 ? x - ctx.measureText(p.label).width - 12 : x + 12;
    // Leave both market bridges and the eastern stair street visible.
    const ty = 1006 - y - (p.id === 'oasis' || p.id === 'oldtown' ? 20 : 0);
    ctx.strokeText(p.label, tx, ty);
    ctx.fillText(p.label, tx, ty);
  }
  ctx.fillStyle = 'white';
  ctx.fillRect(740, 961, 200, 6);
  ctx.fillText('200 m', 802, 950);
  ctx.fillText('↑ N', 30, 46);
  for (const canvas of document.querySelectorAll('[data-world-map]')) {
    canvas.width = canvas.height = 1000;
    canvas.getContext('2d').drawImage(map, 0, 0);
  }
  // In play, magnify the local road network. Store the inverse transform
  // for map clicks and support wheel zoom + click-drag pan on the full travel map.
  const mini = document.querySelector('#minimap-wrap canvas');
  const modalCanvas = document.querySelector('#modal-map-wrap canvas');
  const zoomLabel = document.querySelector('#map-zoom-label');
  const header = document.querySelector('.minimap-header span');
  const draw = mini.getContext('2d');
  const modalDraw = modalCanvas?.getContext('2d');
  const modalView = createMapViewport(worldSize, { minZoom: 1, maxZoom: 8 });
  const scaleToCanvas = 1000 / worldSize;
  let extent = worldSize,
    left = 0,
    top = 0,
    radarZoomScale = 1;
  let marker;

  function renderModal() {
    if (!modalDraw) return;
    const st = modalView.state();
    modalDraw.fillStyle = '#258c9b';
    modalDraw.fillRect(0, 0, 1000, 1000);
    modalDraw.drawImage(
      map,
      st.left * scaleToCanvas,
      st.top * scaleToCanvas,
      st.span * scaleToCanvas,
      st.span * scaleToCanvas,
      0,
      0,
      1000,
      1000,
    );
    if (marker) {
      const [u, v] = modalView.mapToUv(marker[0], marker[1]);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) {
        modalDraw.fillStyle = '#ffec65';
        modalDraw.strokeStyle = '#132f36';
        modalDraw.lineWidth = 4;
        modalDraw.beginPath();
        modalDraw.arc(u * 1000, v * 1000, 12, 0, Math.PI * 2);
        modalDraw.fill();
        modalDraw.stroke();
      }
    }
    if (zoomLabel) zoomLabel.textContent = `${st.zoom.toFixed(1)}× · ${Math.round(st.span)} m`;
  }
  renderModal();

  function update(hero, driving, vehicles, actors) {
    if (!hero && extent === worldSize) return;
    const baseExtent = !hero ? worldSize : driving ? 240 : 126;
    extent = !hero ? worldSize : Math.max(80, Math.min(worldSize, Math.round(baseExtent * radarZoomScale)));
    left = hero ? hero.mx - extent / 2 : 0;
    top = hero ? worldSize - hero.my - extent / 2 : 0;
    header.textContent = hero
      ? 'N ↑   ·   ' + extent + ' m'
      : (worldSize >= 5000 ? '5km' : '1km') + ' Sector Radar';
    draw.fillStyle = '#258c9b';
    draw.fillRect(0, 0, 1000, 1000);
    draw.drawImage(
      hero ? local : map,
      left * scaleToCanvas,
      top * scaleToCanvas,
      extent * scaleToCanvas,
      extent * scaleToCanvas,
      0,
      0,
      1000,
      1000,
    );
    if (!hero) return;
    const dot = (obj, color, r) => {
      const x = ((obj.position.x + halfWorld - left) * 1000) / extent,
        y = ((obj.position.z + halfWorld - top) * 1000) / extent;
      if (x < 0 || y < 0 || x > 1000 || y > 1000) return;
      draw.fillStyle = color;
      draw.strokeStyle = '#213f40';
      draw.lineWidth = 8;
      draw.beginPath();
      draw.arc(x, y, r, 0, 2 * Math.PI);
      draw.fill();
      draw.stroke();
    };
    for (const v of vehicles) if (v.id !== hero.id) dot(v.root, '#ffab42', 22);
    if (marker) {
      const dx = marker[0] - hero.mx,
        dz = hero.my - marker[1];
      const d = Math.hypot(dx, dz);
      if (d < 3) marker = null;
      else {
        const f = Math.min(1, (0.44 * extent) / d);
        dot({ position: { x: hero.mx - halfWorld + dx * f, z: halfWorld - hero.my + dz * f } }, '#ffec65', 39);
        header.textContent = 'N ↑  ·  ◆ ' + Math.round(d) + ' m';
      }
    }
    for (const w of actors) dot(w.obj, w.isCharacter ? '#fff7e5' : '#1a5e68', w.isCharacter ? 11 : 18);
  }
  return {
    update,
    mark(x, n) {
      marker = [x, n];
      renderModal();
    },
    point: (u, v) => [left + u * extent, worldSize - top - v * extent],
    modalPoint: (u, v) => modalView.uvToMap(u, v),
    zoomModal(factor, u = 0.5, v = 0.5) {
      modalView.zoomAt(factor, u, v);
      renderModal();
      return modalView.state();
    },
    panModal(du, dv) {
      modalView.panByUv(du, dv);
      renderModal();
      return modalView.state();
    },
    resetModal() {
      modalView.reset();
      renderModal();
      return modalView.state();
    },
    zoomRadar(factor) {
      radarZoomScale = Math.max(0.5, Math.min(4, radarZoomScale * factor));
      return radarZoomScale;
    },
    modalState: () => modalView.state(),
  };
}
