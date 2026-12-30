// Phase 10: Proper Game Interface — Cinematic Main Menu, Minimal Reference-Inspired HUD,
// Pause Menu, Objectives, Garage & Equipment Drawer, Settings (Graphics + Audio) & World Map.
// Hides all developer viewer panels in normal gameplay (accessible via ?dev=1).

import { WORLD_5KM, WORLD_CONFIG, worldToMap5km } from './worldData.js';
import { CHARACTER_ROSTER } from './assets5km.js';

const COMPASS_TICKS = [
  { deg: 0, label: 'N' },
  { deg: 45, label: 'NE' },
  { deg: 90, label: 'E' },
  { deg: 135, label: 'SE' },
  { deg: 180, label: 'S' },
  { deg: 225, label: 'SW' },
  { deg: 270, label: 'W' },
  { deg: 315, label: 'NW' },
];

export function create5kmGameUI({
  isDevMode = false,
  missions,
  fleet,
  player,
  audio,
  getSunHour,
  setSunHour,
  getQuality,
  setQuality,
  getAutoRes,
  setAutoRes,
  getRecording,
  setRecording,
  onRecover,
  onStartNewGame,
  onContinueGame,
  onSaveGame,
  onReturnToMenu,
  onPauseChanged,
  onOpenMap,
}) {
  // Hide developer-viewer chrome in normal gameplay (keep available under ?dev=1)
  if (!isDevMode) {
    document.body.classList.add('game-mode');
  }

  // Create root UI layer
  const uiRoot = document.createElement('div');
  uiRoot.id = 'aurelia-game-ui';
  uiRoot.innerHTML = /* html */ `
    <!-- Cinematic Main Menu -->
    <div id="ag-main-menu" class="ag-overlay">
      <div class="ag-menu-card">
        <div class="ag-eyebrow">OPEN-WORLD MEDITERRANEAN ADVENTURE</div>
        <h1 class="ag-title">AURELIA</h1>
        <p class="ag-tagline">Explore 5 km × 5 km of sunlit coasts, autumn forests, mountain passes &amp; twelve living districts.</p>
        <div class="ag-menu-buttons">
          <button id="ag-btn-continue" class="ag-btn ag-btn-primary hidden">Continue Journey</button>
          <button id="ag-btn-new" class="ag-btn ag-btn-primary">New Game</button>
          <button id="ag-btn-menu-settings" class="ag-btn">Settings</button>
          <button id="ag-btn-menu-controls" class="ag-btn">Controls</button>
          <button id="ag-btn-menu-credits" class="ag-btn">Credits</button>
        </div>
        <div id="ag-save-meta" class="ag-save-meta"></div>
      </div>
    </div>

    <!-- Minimal Gameplay HUD (Reference-Video Inspired) -->
    <div id="ag-hud" class="ag-hud hidden">
      <!-- Top-Center Razor-Thin Compass Ribbon -->
      <div class="ag-compass-wrap" aria-label="Compass">
        <div class="ag-compass-track" id="ag-compass-track"></div>
        <div class="ag-compass-center"></div>
        <div class="ag-compass-marker hidden" id="ag-compass-marker">
          <span class="ag-marker-dot"></span>
          <span id="ag-marker-dist"></span>
        </div>
      </div>

      <!-- Top-Left Whisper Objective & District -->
      <div class="ag-objective-whisper" id="ag-objective-box">
        <div class="ag-district-line">
          <span id="ag-district-name">Harbor &amp; Docks</span>
          <span class="ag-sep">·</span>
          <span id="ag-clock-text">10:30</span>
          <span class="ag-sep">·</span>
          <span id="ag-credits-text">150 CR</span>
        </div>
        <div class="ag-obj-title" id="ag-obj-title">Harbor Morning</div>
        <div class="ag-obj-sub" id="ag-obj-sub">Walk along the Harbor Quay and talk to Matteo.</div>
      </div>

      <!-- Top-Right Subtle Menu Hint -->
      <div class="ag-top-actions">
        <button id="ag-btn-open-map" class="ag-pill-btn" title="World Map (M)">Map [M]</button>
        <button id="ag-btn-open-garage" class="ag-pill-btn" title="Garage &amp; Equipment (G)">Garage [G]</button>
        <button id="ag-btn-open-pause" class="ag-pill-btn" title="Pause Menu (Esc)">Menu [Esc]</button>
      </div>

      <!-- Bottom-Center Contextual Interaction Prompt & Toast -->
      <div id="ag-toast" class="ag-toast hidden"></div>
      <div id="ag-interact" class="ag-interact hidden"></div>

      <!-- Bottom-Left Off-Road Inclinometers (Visible while driving) -->
      <div id="ag-inclinometers" class="ag-inclinometers hidden">
        <div class="ag-dial" title="Pitch">
          <div class="ag-dial-horizon" id="ag-pitch-bar"></div>
          <span class="ag-dial-val" id="ag-pitch-val">0°</span>
          <span class="ag-dial-lbl">PITCH</span>
        </div>
        <div class="ag-dial" title="Roll">
          <div class="ag-dial-horizon" id="ag-roll-bar"></div>
          <span class="ag-dial-val" id="ag-roll-val">0°</span>
          <span class="ag-dial-lbl">ROLL</span>
        </div>
      </div>

      <!-- Bottom-Right Compact Vehicle Status Pill (Visible while driving/boating) -->
      <div id="ag-veh-hud" class="ag-veh-hud hidden">
        <div class="ag-veh-top">
          <span id="ag-veh-name" class="ag-veh-name">Harbor Expedition 4x4</span>
          <span id="ag-veh-surf" class="ag-veh-surf">ASPHALT</span>
        </div>
        <div class="ag-veh-row">
          <span class="ag-speed-num" id="ag-speed-num">0</span>
          <span class="ag-speed-unit">km/h</span>
          <span class="ag-gear-pill" id="ag-gear-pill">G1</span>
          <span class="ag-flag" id="ag-flag-range" title="Toggle High/Low Range (L)">H</span>
          <span class="ag-flag" id="ag-flag-awd" title="Toggle 4WD (4)">4WD</span>
          <span class="ag-flag" id="ag-flag-diff" title="Toggle Diff-Lock (K)">DIFF</span>
          <span class="ag-flag" id="ag-flag-winch" title="Portable Winch (T)">WINCH</span>
          <span class="ag-flag" id="ag-flag-lights" title="Headlights (N)">LIGHTS</span>
        </div>
        <div class="ag-veh-bars">
          <div class="ag-bar-wrap"><span id="ag-hp-value">HP 100%</span><div class="ag-bar"><i id="ag-bar-hp" style="width:100%"></i></div></div>
          <div class="ag-bar-wrap"><span>FUEL</span><div class="ag-bar"><i id="ag-bar-fuel" style="width:100%"></i></div></div>
        </div>
      </div>

      <!-- Bottom-Left On-Foot Compact Character Badge -->
      <div id="ag-foot-hud" class="ag-foot-hud hidden">
        <span id="ag-char-badge">Aria · Trail Explorer</span>
        <span class="ag-sep">·</span>
        <span id="ag-anim-badge">Idle</span>
        <span class="ag-sep">·</span>
        <span class="ag-hint-mini">[ / ] Switch Hero · F Board · E Interact · V Greet</span>
      </div>
    </div>

    <!-- Pause / Objectives / Garage / Settings / Controls / Credits Modal -->
    <div id="ag-modal" class="ag-overlay hidden">
      <div class="ag-modal-shell">
        <nav class="ag-modal-nav" id="ag-modal-nav">
          <div class="ag-modal-brand">AURELIA</div>
          <button class="ag-nav-btn active" data-tab="pause">Resume &amp; Save</button>
          <button class="ag-nav-btn" data-tab="objectives">Objectives</button>
          <button class="ag-nav-btn" data-tab="garage">Garage &amp; Crew</button>
          <button class="ag-nav-btn" data-tab="settings">Settings</button>
          <button class="ag-nav-btn" data-tab="controls">Controls</button>
          <button class="ag-nav-btn" data-tab="credits">Credits</button>
          <button class="ag-nav-btn ag-nav-map" id="ag-nav-map">World Map [M]</button>
        </nav>
        <section class="ag-modal-body" id="ag-modal-body"></section>
      </div>
    </div>
  `;
  document.body.appendChild(uiRoot);

  const mainMenuEl = document.getElementById('ag-main-menu');
  const btnContinue = document.getElementById('ag-btn-continue');
  const btnNew = document.getElementById('ag-btn-new');
  const saveMetaEl = document.getElementById('ag-save-meta');
  const hudEl = document.getElementById('ag-hud');
  const modalEl = document.getElementById('ag-modal');
  const modalBody = document.getElementById('ag-modal-body');
  const toastEl = document.getElementById('ag-toast');
  const interactEl = document.getElementById('ag-interact');

  const compassTrack = document.getElementById('ag-compass-track');
  const compassMarker = document.getElementById('ag-compass-marker');
  const markerDistEl = document.getElementById('ag-marker-dist');
  const districtNameEl = document.getElementById('ag-district-name');
  const clockTextEl = document.getElementById('ag-clock-text');
  const creditsTextEl = document.getElementById('ag-credits-text');
  const objTitleEl = document.getElementById('ag-obj-title');
  const objSubEl = document.getElementById('ag-obj-sub');

  const inclinoEl = document.getElementById('ag-inclinometers');
  const pitchBar = document.getElementById('ag-pitch-bar');
  const rollBar = document.getElementById('ag-roll-bar');
  const pitchVal = document.getElementById('ag-pitch-val');
  const rollVal = document.getElementById('ag-roll-val');

  const vehHudEl = document.getElementById('ag-veh-hud');
  const vehNameEl = document.getElementById('ag-veh-name');
  const vehSurfEl = document.getElementById('ag-veh-surf');
  const speedNumEl = document.getElementById('ag-speed-num');
  const gearPillEl = document.getElementById('ag-gear-pill');
  const flagRange = document.getElementById('ag-flag-range');
  const flagAwd = document.getElementById('ag-flag-awd');
  const flagDiff = document.getElementById('ag-flag-diff');
  const flagWinch = document.getElementById('ag-flag-winch');
  const flagLights = document.getElementById('ag-flag-lights');
  const hpValue = document.getElementById('ag-hp-value');
  const barHp = document.getElementById('ag-bar-hp');
  const barFuel = document.getElementById('ag-bar-fuel');

  const footHudEl = document.getElementById('ag-foot-hud');
  const charBadgeEl = document.getElementById('ag-char-badge');
  const animBadgeEl = document.getElementById('ag-anim-badge');

  let lastVehicle='',lastHp=100;
  let inMenu = !isDevMode;
  let paused = false;
  let activeTab = 'pause';
  let toastTimer = null;
  let openedFromMainMenu = false;

  function blurActive() {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  }

  function showToast(msg, ms = 3200) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add('hidden'), ms);
  }

  function refreshMainMenuSave() {
    const save = missions.loadSave();
    if (save) {
      btnContinue.classList.remove('hidden');
      const done = save.progress?.completedMissions?.length || 0;
      const disc = save.progress?.discoveredDistricts?.length || 1;
      saveMetaEl.textContent = `Saved Progress: ${done}/${missions.missions.length} Missions · ${disc}/12 Districts Discovered`;
    } else {
      btnContinue.classList.add('hidden');
      saveMetaEl.textContent = '';
    }
  }
  refreshMainMenuSave();

  function setInMenu(on) {
    inMenu = !!on;
    mainMenuEl.classList.toggle('hidden', !inMenu);
    hudEl.classList.toggle('hidden', inMenu);
    if (inMenu) {
      refreshMainMenuSave();
      closeModal();
    }
    blurActive();
  }

  function openModal(tab = 'pause', fromMenu = false) {
    openedFromMainMenu = fromMenu;
    activeTab = tab;
    paused = !fromMenu;
    modalEl.classList.remove('hidden');
    if (fromMenu) mainMenuEl.classList.add('hidden');
    renderModalTab(tab);
    onPauseChanged?.(paused);
    blurActive();
  }

  function closeModal() {
    modalEl.classList.add('hidden');
    paused = false;
    if (openedFromMainMenu && inMenu) {
      mainMenuEl.classList.remove('hidden');
    }
    openedFromMainMenu = false;
    onPauseChanged?.(false);
    blurActive();
  }

  function renderModalTab(tab) {
    activeTab = tab;
    for (const btn of modalEl.querySelectorAll('.ag-nav-btn[data-tab]')) {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    }

    if (tab === 'pause') {
      const done = missions.progress.completedMissions.length;
      const disc = missions.progress.discoveredDistricts.length;
      modalBody.innerHTML = /* html */ `
        <h2>Paused</h2>
        <p class="ag-muted">Simulation paused cleanly. Progress: <strong>${done}/${missions.missions.length}</strong> missions · <strong>${disc}/12</strong> districts · <strong>${missions.progress.credits} CR</strong>.</p>
        <div class="ag-stack">
          <button id="ag-p-resume" class="ag-btn ag-btn-primary">${openedFromMainMenu ? 'Back to Title' : 'Resume Game'}</button>
          ${!openedFromMainMenu ? '<button id="ag-p-save" class="ag-btn">Save Game</button>' : ''}
          ${!openedFromMainMenu && fleet.isDriving() ? '<button id="ag-p-recover" class="ag-btn">Recover &amp; Restore HP</button>' : ''}
          ${!openedFromMainMenu ? '<button id="ag-p-mainmenu" class="ag-btn ag-btn-ghost">Return to Main Menu</button>' : ''}
        </div>
      `;
      document.getElementById('ag-p-resume').onclick = () => closeModal();
      const saveBtn = document.getElementById('ag-p-save');
      if (saveBtn) {
        saveBtn.onclick = () => {
          showToast(onSaveGame?.() ? 'Game saved.' : 'Save failed. Check browser storage.');
        };
      }
      const recBtn = document.getElementById('ag-p-recover');
      if (recBtn) {
        recBtn.onclick = () => {
          onRecover();
          closeModal();
        };
      }
      const mmBtn = document.getElementById('ag-p-mainmenu');
      if (mmBtn) {
        mmBtn.onclick = () => {
          if (!onSaveGame?.()) { showToast('Save failed. Check browser storage.'); return; }
          onReturnToMenu?.();
          setInMenu(true);
        };
      }
    } else if (tab === 'objectives') {
      const activeId = missions.progress.activeMissionId;
      const cards = missions.missions
        .map((m) => {
          const isDone = missions.progress.completedMissions.includes(m.id);
          const isAct = m.id === activeId;
          return `<div class="ag-card ${isDone?'done':isAct?'active':''}">
            <div class="ag-card-head"><strong>${m.title}</strong>
            <span class="ag-badge">${isDone?'COMPLETED':isAct?'ACTIVE':'LOCKED'}</span></div>
            <p>${m.summary}</p><p>${m.rewardCredits} CR</p>
            ${isAct?'<button class="ag-btn-sm" data-track-mission>Track objective</button>':''}
          </div>`;
        }).join('');
      modalBody.innerHTML = `<h2>Objectives &amp; Exploration</h2><div class="ag-scroll-list">${cards}</div>`;
      modalBody.querySelector('[data-track-mission]')?.addEventListener('click',()=>{
        missions.setWaypointEN(null,null);
        showToast('Objective on compass.');
      });
    } else if (tab === 'garage') {
      const current = fleet.getActiveVehicle();
      const itemsHtml = [...missions.garageItems].sort((a,b)=>Number(b.category==='action')-Number(a.category==='action'))
        .map((it) => {
          const owned = missions.progress.ownedUpgrades.includes(it.id);
          const equipped =
            (it.category === 'tires' && fleet.upgrades.tires === it.value) ||
            (it.category === 'suspension' && fleet.upgrades.suspension === it.value) ||
            (it.category === 'auxLights' && !!fleet.upgrades.auxLights);
          const unavailable = it.category === 'action' && !fleet.isDriving();
          const label = unavailable ? 'Board a vehicle' : it.category === 'action' ? 'Service · '+it.cost+' CR' : equipped ? 'EQUIPPED' : owned ? 'Equip' : `Buy · ${it.cost} CR`;
          return `
            <div class="ag-card ${equipped ? 'active' : ''}">
              <div class="ag-card-head"><strong>${it.name}</strong><span class="ag-badge">${it.cost} CR</span></div>
              <p>${it.desc}</p>
              <button class="ag-btn-sm" data-garage-item="${it.id}" ${equipped || unavailable ? 'disabled' : ''}>${label}</button>
            </div>
          `;
        })
        .join('');
      const charsHtml = CHARACTER_ROSTER.map(
        (c, idx) =>
          `<button class="ag-chip-btn ${c.id === player.state.charId ? 'active' : ''}" data-pick-char="${idx}">${c.id} · ${c.name.split('·')[0].trim()}</button>`,
      ).join('');
      modalBody.innerHTML = /* html */ `
        <h2>Garage &amp; Crew · <span class="ag-gold">${missions.progress.credits} CR</span></h2>
        <div class="ag-scroll-list">
          <p id="ag-service" role="status" class="ag-muted">${current ? current.name+' · HP '+Math.round(current.condition)+'% · Fuel '+Math.round(current.fuel)+'%' : 'Board a vehicle to service it.'}</p>
          <h3>Service &amp; equipment</h3>
          ${itemsHtml}
          <h3 style="margin-top:16px">Playable Character (18 Rigged Heroes)</h3>
          <div class="ag-char-grid">${charsHtml}</div>
        </div>
      `;
      for (const b of modalBody.querySelectorAll('[data-garage-item]')) {
        b.onclick = () => {
          const res = missions.buyOrEquipGarageItem(b.dataset.garageItem, fleet);
          if (res.ok) {
            player.syncVehicle();
            onSaveGame?.();
          }
          renderModalTab('garage');
          const status = document.getElementById('ag-service');
          status.textContent = res.message + ' ' + status.textContent;
        };
      }
      for (const b of modalBody.querySelectorAll('[data-pick-char]')) {
        b.onclick = async () => {
          const activated = await player.setCharacterByIndex(Number(b.dataset.pickChar));
          if (!activated || !b.isConnected || activeTab !== 'garage') return;
          showToast('Character switched.');
          renderModalTab('garage');
        };
      }
    } else if (tab === 'settings') {
      const levels = audio.getLevels();
      const q = getQuality();
      const autoR = getAutoRes();
      const hr = getSunHour();
      modalBody.innerHTML = /* html */ `
        <h2>Settings</h2>
        <div class="ag-form">
          <label>Graphics Quality
            <select id="ag-set-quality">
              <option value="low" ${q === 'low' ? 'selected' : ''}>Low</option>
              <option value="medium" ${q === 'medium' ? 'selected' : ''}>Medium</option>
              <option value="high" ${q === 'high' ? 'selected' : ''}>High</option>
              <option value="ultra" ${q === 'ultra' ? 'selected' : ''}>Ultra</option>
            </select>
          </label>
          <label>Automatic Dynamic Resolution <input type="checkbox" id="ag-set-autores" ${autoR ? 'checked' : ''} /></label>
          <label>Recording mode (720p budget, lighter shadows, no post effects) <input type="checkbox" id="ag-set-recording" ${getRecording() ? 'checked' : ''} /></label>
          <label>Time of Day (<span id="ag-set-tod-val">${hr.toFixed(1)}h</span>)
            <input type="range" id="ag-set-tod" min="5.5" max="22.5" step="0.1" value="${hr}" />
          </label>
          <div class="ag-btn-row">
            <button class="ag-chip-btn" data-set-hour="6.8">Sunrise</button>
            <button class="ag-chip-btn" data-set-hour="10.5">Morning</button>
            <button class="ag-chip-btn" data-set-hour="17.8">Golden Hour</button>
            <button class="ag-chip-btn" data-set-hour="21.0">Night</button>
          </div>
          <hr class="ag-hr" />
          <label>Effects Volume <input type="range" data-bus="effects" min="0" max="100" value="${Math.round(levels.effects * 100)}" /></label>
          <label>Vehicles Volume <input type="range" data-bus="vehicles" min="0" max="100" value="${Math.round(levels.vehicles * 100)}" /></label>
          <label>Ambience Volume <input type="range" data-bus="ambience" min="0" max="100" value="${Math.round(levels.ambience * 100)}" /></label>
          <label>Voices Volume <input type="range" data-bus="voices" min="0" max="100" value="${Math.round(levels.voices * 100)}" /></label>
        </div>
      `;
      document.getElementById('ag-set-quality').onchange = (e) => {
        setQuality(e.target.value);
        showToast(`Graphics quality: ${e.target.value.toUpperCase()}`);
      };
      document.getElementById('ag-set-autores').onchange = (e) => setAutoRes(e.target.checked);
      document.getElementById('ag-set-recording').onchange = (e) => setRecording(e.target.checked);
      const todIn = document.getElementById('ag-set-tod');
      const todLbl = document.getElementById('ag-set-tod-val');
      todIn.oninput = () => {
        const v = Number(todIn.value);
        todLbl.textContent = `${v.toFixed(1)}h`;
        setSunHour(v);
      };
      for (const b of modalBody.querySelectorAll('[data-set-hour]')) {
        b.onclick = () => {
          const v = Number(b.dataset.setHour);
          todIn.value = String(v);
          todLbl.textContent = `${v.toFixed(1)}h`;
          setSunHour(v);
        };
      }
      audio.bindSliders();
    } else if (tab === 'controls') {
      modalBody.innerHTML = /* html */ `
        <h2>Controls</h2>
        <div class="ag-controls-grid">
          <div><strong>W / A / S / D or Arrows</strong><span>Move / Drive / Sail</span></div>
          <div><strong>Switching apps</strong><span>Release W before pressing Command or Ctrl to avoid closing the tab.</span></div>
          <div><strong>Alt / Shift</strong><span>Slow Walk / Run &amp; Boost</span></div>
          <div><strong>Q</strong><span>Strafe / Walk Backward</span></div>
          <div><strong>Space</strong><span>Jump (On Foot) / Brake (Vehicle)</span></div>
          <div><strong>F</strong><span>Board / Exit Vehicle or Boat</span></div>
          <div><strong>E</strong><span>Talk to Resident / Interact</span></div>
          <div><strong>V</strong><span>Wave / Greet Nearby Resident</span></div>
          <div><strong>L / 4 / K</strong><span>Low Range / 4WD / Diff-Lock</span></div>
          <div><strong>T / X</strong><span>Portable Winch / Handbrake Drift</span></div>
          <div><strong>N / J / R</strong><span>Headlights / Horn / Recover + restore HP</span></div>
          <div><strong>C</strong><span>Auto-Walk / Vehicle Cruise</span></div>
          <div><strong>[ / ]</strong><span>Switch Playable Hero (C01–C18)</span></div>
          <div><strong>M / G / Esc</strong><span>World Map / Garage / Pause Menu</span></div>
          <div><strong>Mouse Drag</strong><span>Orbit Camera (Auto-Returns)</span></div>
        </div>
      `;
    } else if (tab === 'credits') {
      modalBody.innerHTML = /* html */ `
        <h2>Aurelia</h2>
        <p class="ag-muted">An original sunlit Mediterranean open-world exploration &amp; off-road adventure built in Three.js.</p>
        <ul class="ag-credits-list">
          <li><strong>World:</strong> 5 km × 5 km chunked terrain, 12 districts, 40.87 km spline roads, 7 bridges, Teal Tram, 3 ferry routes, 4 mountain lookout towers.</li>
          <li><strong>Characters:</strong> 18 rigged GLB residents with biomechanical Foot IK &amp; personality-driven locomotion.</li>
          <li><strong>Vehicles:</strong> 16-vehicle GLB fleet (13 land + 3 boats) with 120 Hz dynamics, H/L range, 4WD, Diff-Lock, Winch &amp; night headlights.</li>
        </ul>
      `;
    }
  }

  // Bind Main Menu & Modal navigation buttons
  btnNew.onclick = () => {
    setInMenu(false);
    onStartNewGame?.();
    showToast('Welcome to Aurelia! Walk to Matteo on the Harbor Quay.');
  };
  btnContinue.onclick = () => {
    setInMenu(false);
    onContinueGame?.();
  };
  document.getElementById('ag-btn-menu-settings').onclick = () => openModal('settings', true);
  document.getElementById('ag-btn-menu-controls').onclick = () => openModal('controls', true);
  document.getElementById('ag-btn-menu-credits').onclick = () => openModal('credits', true);

  document.getElementById('ag-btn-open-map').onclick = () => { blurActive(); onOpenMap?.(); };
  document.getElementById('ag-btn-open-garage').onclick = () => openModal('garage', false);
  document.getElementById('ag-btn-open-pause').onclick = () => openModal('pause', false);
  document.getElementById('ag-nav-map').onclick = () => {
    closeModal();
    onOpenMap?.();
  };
  for (const btn of modalEl.querySelectorAll('.ag-nav-btn[data-tab]')) {
    btn.onclick = () => renderModalTab(btn.dataset.tab);
  }

  // Build compass tick elements once
  const tickEls = COMPASS_TICKS.map((t) => {
    const el = document.createElement('span');
    el.className = t.label.length === 1 ? 'ag-tick major' : 'ag-tick';
    el.textContent = t.label;
    compassTrack.appendChild(el);
    return { ...t, el };
  });

  // Replacing an unchanged text node invalidates HUD layout in Firefox.
  function label(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function updateHud({ cameraYawRad, playerState, districtName, sunHour, interactPrompt }) {
    if (inMenu || !hudEl) return;

    // 1. Update Compass Ribbon (0 deg = North = -Z)
    const headingDeg = (((-cameraYawRad * 180) / Math.PI) % 360 + 360) % 360;
    for (const t of tickEls) {
      let diff = ((t.deg - headingDeg + 540) % 360) - 180;
      if (Math.abs(diff) <= 85) {
        t.el.style.display = '';
        t.el.style.left = `${50 + (diff / 85) * 46}%`;
      } else {
        t.el.style.display = 'none';
      }
    }

    // Active mission / custom waypoint marker on compass
    const marker = missions.getActiveMarkerWorld();
    if (marker) {
      const dx = marker.x - playerState.x;
      const dz = marker.z - playerState.z;
      const distM = Math.round(Math.hypot(dx, dz));
      // Bearing: North = -Z (0 deg), East = +X (90 deg)
      const bearingDeg = (((Math.atan2(dx, -dz) * 180) / Math.PI) % 360 + 360) % 360;
      const diff = ((bearingDeg - headingDeg + 540) % 360) - 180;
      const clamped = Math.max(-61, Math.min(61, diff));
      compassMarker.classList.remove('hidden');
      compassMarker.style.left = `${50 + (clamped / 85) * 46}%`;
      const distance=distM>=1000?(distM/1000).toFixed(1)+' km':distM+' m';
      label(markerDistEl, (diff< -61?'◀ ':'')+distance+(diff>61?' ▶':''));
    } else {
      compassMarker.classList.add('hidden');
    }

    // 2. Top-left District, Clock, Credits & Objective Whisper
    label(districtNameEl, districtName);
    const hh = Math.floor(sunHour) % 24;
    const mm = Math.floor((sunHour - Math.floor(sunHour)) * 60);
    label(clockTextEl, `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`);
    label(creditsTextEl, `${missions.progress.credits} CR`);
    const activeM = missions.getActiveMission();
    if (activeM) {
      label(objTitleEl, activeM.title);
      const toNpc=activeM.targetNpcId && playerState.mode!=='foot';
      const objective=activeM.vehicleId && playerState.vehicleId===activeM.vehicleId && playerState.mode==='car'
        ? 'Deliver the supplies to Old Town Terrace.'
        : toNpc && marker && Math.hypot(marker.x-playerState.x,marker.z-playerState.z)<9
        ? 'Stop and press F to get out, then E to talk.'
        : toNpc ? 'Follow the gold marker back to '+(activeM.targetNpcId==='C05'?'Matteo at the quay':'your contact')+'.' : activeM.summary;
      label(objSubEl, marker?.kind==='waypoint' ? 'Following your map pin. Track objective in Objectives to return.' : objective);
    } else {
      label(objTitleEl, 'Free Exploration');
      label(objSubEl, `${missions.progress.discoveredDistricts.length}/12 Districts Discovered · Shift-click Map to set waypoint`);
    }

    // 3. Contextual interaction prompt
    const active = fleet.getActiveVehicle();
    if (active?.motion.free?.asleep) interactPrompt='[R] Recover vehicle';
    else if (active && playerState.condition<=0) interactPrompt='[R] Recover and restore HP';
    else if (!interactPrompt && active && playerState.fuel<=2) interactPrompt='[G] Refuel in the garage';
    else if (!interactPrompt && active && playerState.condition<65) interactPrompt='[R] Recover and restore HP';
    if (active && active.id===lastVehicle && lastHp-playerState.condition>=3)
      showToast('Impact · '+playerState.condition+'% condition · R to repair',2200);
    lastVehicle=active?.id;
    lastHp=playerState.condition;
    if (interactPrompt) {
      label(interactEl, interactPrompt);
      interactEl.classList.remove('hidden');
    } else {
      interactEl.classList.add('hidden');
    }

    // 4. Driving / Boating vs On-Foot HUD clusters
    const isVeh = playerState.mode === 'car' || playerState.mode === 'boat';
    vehHudEl.classList.toggle('hidden', !isVeh);
    inclinoEl.classList.toggle('hidden', playerState.mode !== 'car');
    footHudEl.classList.toggle('hidden', isVeh);

    if (isVeh) {
      label(vehNameEl, playerState.vehicleName || (playerState.mode === 'boat' ? 'Coastal Launch' : 'Expedition 4x4'));
      label(vehSurfEl, (playerState.surface || 'asphalt').toUpperCase());
      label(speedNumEl, String(Math.round(Math.abs(playerState.speed) * 3.6)));
      label(gearPillEl, playerState.speed < -0.3 ? 'R' : playerState.mode === 'boat' ? 'D' : `G${playerState.gear || 1}`);
      const boat=playerState.mode==='boat';
      flagRange.classList.toggle('hidden',boat);
      flagAwd.classList.toggle('hidden',boat);
      flagDiff.classList.toggle('hidden',boat);
      flagWinch.classList.toggle('hidden',boat);
      label(flagRange, playerState.lowRange ? 'LOW · L' : 'H');
      flagRange.classList.toggle('on', !!playerState.lowRange);
      flagAwd.classList.toggle('on', !!playerState.awd);
      flagDiff.classList.toggle('on', !!playerState.diffLock);
      flagWinch.classList.toggle('on', fleet.getWinchActive());
      flagLights.classList.toggle('on', fleet.getHeadlightsOn());
      label(hpValue, 'HP '+playerState.condition+'%');
      barHp.style.background=playerState.condition<35?'#ff8766':playerState.condition<70?'#ffcc71':'';
      barHp.style.width = `${Math.max(0, Math.min(100, playerState.condition))}%`;
      barFuel.style.width = `${Math.max(0, Math.min(100, playerState.fuel))}%`;

      if (playerState.mode === 'car') {
        pitchBar.style.transform = `rotate(${-playerState.pitchDeg}deg)`;
        rollBar.style.transform = `rotate(${playerState.rollDeg}deg)`;
        label(pitchVal, `${playerState.pitchDeg}°`);
        label(rollVal, `${playerState.rollDeg}°`);
      }
    } else {
      label(charBadgeEl, playerState.charName || 'Aria · Trail Explorer');
      label(animBadgeEl, (playerState.animState || 'idle').replace(/_/g, ' '));
    }
  }

  return {
    showToast,
    setInMenu,
    isInMenu: () => inMenu,
    isPaused: () => paused,
    openModal,
    closeModal,
    isModalOpen: () => !modalEl.classList.contains('hidden'),
    togglePause: () => (paused ? closeModal() : openModal('pause', false)),
    openGarage: () => openModal('garage', false),
    updateHud,
  };
}
