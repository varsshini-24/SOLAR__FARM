(function () {
  "use strict";

  const STORAGE_KEY = "g0295_solar_farm_save_v1";

  const DEFAULT_SAVE = {
    completedLevels: [],
    bestScores: {},
    unlockedFreeBuild: true,
    soundEnabled: true,
  };

  let saveData = Object.assign({}, DEFAULT_SAVE);

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }

  function loadSavedData() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return Object.assign({}, DEFAULT_SAVE);
      }
      const parsed = JSON.parse(raw);
      return Object.assign({}, DEFAULT_SAVE, parsed);
    } catch (_err) {
      return Object.assign({}, DEFAULT_SAVE);
    }
  }

  function drawPixelSunrise(progress) {
    const sunriseCanvas = document.getElementById("sunrise-canvas");
    if (!sunriseCanvas) {
      return;
    }
    const sctx = sunriseCanvas.getContext("2d");
    sctx.imageSmoothingEnabled = false;

    const w = sunriseCanvas.width;
    const h = sunriseCanvas.height;
    const p = Math.max(0, Math.min(1, progress));

    // Sky bands warming as sun rises
    sctx.fillStyle = p < 0.5 ? "#8ec3d6" : "#a8d8e6";
    sctx.fillRect(0, 0, w, 16);
    sctx.fillStyle = p < 0.5 ? "#b9dde0" : "#f5dfa0";
    sctx.fillRect(0, 16, w, 16);
    sctx.fillStyle = p < 0.5 ? "#f2d399" : "#f7c768";
    sctx.fillRect(0, 32, w, 12);

    // Rising pixel sun
    const sunX = 48;
    const sunY = Math.round(46 - p * 18);
    sctx.fillStyle = "#e2b13c";
    sctx.fillRect(sunX - 10, sunY - 10, 20, 20);
    sctx.fillStyle = "#f9dc78";
    sctx.fillRect(sunX - 8, sunY - 8, 16, 16);
    sctx.fillStyle = "#fff1b8";
    sctx.fillRect(sunX - 4, sunY - 4, 8, 8);

    // Pixel rays
    if (p > 0.35) {
      sctx.fillStyle = "#f9dc78";
      sctx.fillRect(sunX - 1, sunY - 15, 2, 3);
      sctx.fillRect(sunX - 16, sunY - 1, 3, 2);
      sctx.fillRect(sunX + 13, sunY - 1, 3, 2);
    }

    // Hills / ground
    sctx.fillStyle = "#4d7c4a";
    sctx.fillRect(0, 44, w, 20);
    sctx.fillStyle = "#6e9e5b";
    sctx.fillRect(0, 44, 34, 4);
    sctx.fillRect(58, 42, 38, 6);
    sctx.fillStyle = "#7ea866";
    sctx.fillRect(0, 48, w, 16);

    // Tiny pixel solar panel silhouette
    sctx.fillStyle = "#1f3a2e";
    sctx.fillRect(16, 48, 14, 8);
    sctx.fillStyle = "#3f7ca6";
    sctx.fillRect(18, 50, 10, 4);
    sctx.fillStyle = "#6bb2d9";
    sctx.fillRect(19, 50, 4, 2);

    sctx.fillStyle = "#1f3a2e";
    sctx.fillRect(66, 48, 14, 8);
    sctx.fillStyle = "#3f7ca6";
    sctx.fillRect(68, 50, 10, 4);
    sctx.fillStyle = "#6bb2d9";
    sctx.fillRect(69, 50, 4, 2);
  }

  function drawPlaceholderGrid() {
    if (!canvas || !ctx) {
      return;
    }

    const tileSize = 64;
    const cols = Math.floor(canvas.width / tileSize);
    const rows = Math.floor(canvas.height / tileSize);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const isAlt = (row + col) % 2 === 0;
        ctx.fillStyle = isAlt ? "#82ad68" : "#77a25f";
        ctx.fillRect(col * tileSize, row * tileSize, tileSize, tileSize);

        ctx.strokeStyle = "rgba(31, 58, 46, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(col * tileSize + 0.5, row * tileSize + 0.5, tileSize - 1, tileSize - 1);
      }
    }

    const boxW = 320;
    const boxH = 88;
    const boxX = (canvas.width - boxW) / 2;
    const boxY = (canvas.height - boxH) / 2;

    ctx.fillStyle = "#1f3a2e";
    ctx.fillRect(boxX + 5, boxY + 5, boxW, boxH);

    ctx.fillStyle = "#fbf5e6";
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = "#1f3a2e";
    ctx.lineWidth = 3;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.fillStyle = "#1b2c23";
    ctx.font = "bold 20px 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.fillText("G0295 SOLAR FARM", canvas.width / 2, boxY + 38);

    ctx.fillStyle = "#4b6154";
    ctx.font = "bold 13px 'Courier New', monospace";
    const levelCount = window.SOLAR_FARM_LEVELS ? window.SOLAR_FARM_LEVELS.campaign.length : 0;
    ctx.fillText(`Canvas ready · ${levelCount} campaign levels`, canvas.width / 2, boxY + 64);
  }

  function saveProgress() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(saveData));
    } catch (_err) {
      // Ignore storage quota or privacy-mode errors
    }
  }

  function hasSavedProgress() {
    return (
      (Array.isArray(saveData.completedLevels) && saveData.completedLevels.length > 0) ||
      Boolean(saveData.lastLevelId)
    );
  }

  function drawFarmPreview() {
    const previewCanvas = document.getElementById("preview-canvas");
    if (!previewCanvas) {
      return;
    }
    const pctx = previewCanvas.getContext("2d");
    pctx.imageSmoothingEnabled = false;

    const tile = 32;
    const cols = previewCanvas.width / tile;
    const rows = previewCanvas.height / tile;

    // Grass base
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        pctx.fillStyle = (r + c) % 2 === 0 ? "#82ad68" : "#77a25f";
        pctx.fillRect(c * tile, r * tile, tile, tile);
      }
    }

    // Horizontal road
    for (let c = 0; c < cols; c++) {
      pctx.fillStyle = "#b8aa8e";
      pctx.fillRect(c * tile, 2 * tile, tile, tile);
      pctx.fillStyle = "#9c8f73";
      pctx.fillRect(c * tile, 2 * tile + 2, tile, 2);
      pctx.fillRect(c * tile, 2 * tile + 28, tile, 2);
      if (c % 2 === 0) {
        pctx.fillStyle = "#e8dfc8";
        pctx.fillRect(c * tile + 8, 2 * tile + 15, 16, 2);
      }
    }

    // Trees
    const trees = [
      [0, 0],
      [7, 0],
      [0, 5],
      [7, 5],
    ];
    trees.forEach(([c, r]) => {
      const x = c * tile;
      const y = r * tile;
      pctx.fillStyle = "#5c4028";
      pctx.fillRect(x + 13, y + 20, 6, 8);
      pctx.fillStyle = "#2f5f3a";
      pctx.fillRect(x + 6, y + 6, 20, 16);
      pctx.fillStyle = "#417a49";
      pctx.fillRect(x + 8, y + 4, 16, 12);
    });

    // Rock
    pctx.fillStyle = "#6c706b";
    pctx.fillRect(6 * tile + 8, 4 * tile + 12, 16, 12);
    pctx.fillStyle = "#8e938d";
    pctx.fillRect(6 * tile + 10, 4 * tile + 10, 12, 8);

    // Solar Panels
    const panels = [
      [2, 1],
      [3, 1],
      [2, 3],
      [3, 3],
    ];
    panels.forEach(([c, r]) => {
      const x = c * tile;
      const y = r * tile;
      pctx.fillStyle = "#1f3a2e";
      pctx.fillRect(x + 4, y + 6, 24, 20);
      pctx.fillStyle = "#3f7ca6";
      pctx.fillRect(x + 6, y + 8, 20, 16);
      pctx.fillStyle = "#6bb2d9";
      pctx.fillRect(x + 6, y + 8, 9, 7);
      pctx.fillStyle = "#1f3a2e";
      pctx.fillRect(x + 15, y + 8, 2, 16);
      pctx.fillRect(x + 6, y + 15, 20, 2);
    });

    // Batteries
    const batteries = [
      [4, 3],
      [5, 3],
    ];
    batteries.forEach(([c, r]) => {
      const x = c * tile;
      const y = r * tile;
      pctx.fillStyle = "#1f3a2e";
      pctx.fillRect(x + 7, y + 6, 18, 22);
      pctx.fillRect(x + 12, y + 3, 8, 3);
      pctx.fillStyle = "#3b8a57";
      pctx.fillRect(x + 9, y + 9, 14, 16);
      pctx.fillStyle = "#76c893";
      pctx.fillRect(x + 11, y + 11, 10, 5);
    });

    // Power Station
    const sx = 5 * tile;
    const sy = 1 * tile;
    pctx.fillStyle = "#1f3a2e";
    pctx.fillRect(sx + 2, sy + 4, 28, 24);
    pctx.fillStyle = "#fbf5e6";
    pctx.fillRect(sx + 4, sy + 6, 24, 20);
    pctx.fillStyle = "#e2b13c";
    pctx.fillRect(sx + 6, sy + 8, 20, 8);
    pctx.fillStyle = "#1f3a2e";
    pctx.fillRect(sx + 12, sy + 18, 8, 8);
  }

  function updateSoundButton() {
    const btn = document.getElementById("btn-sound-toggle");
    if (!btn) {
      return;
    }
    const enabled = saveData.soundEnabled !== false;
    btn.setAttribute("aria-pressed", String(enabled));
    btn.textContent = enabled ? "Sound: On" : "Sound: Off";
  }

  function setMenuStatus(message) {
    const el = document.getElementById("menu-status");
    if (el) {
      el.textContent = message;
    }
  }

  function bindMainMenuEvents() {
    const btnContinue = document.getElementById("btn-continue");
    const btnPlay = document.getElementById("btn-play");
    const btnLevelSelect = document.getElementById("btn-level-select");
    const btnFreeBuild = document.getElementById("btn-free-build");
    const btnHowToPlay = document.getElementById("btn-how-to-play");
    const btnSound = document.getElementById("btn-sound-toggle");
    const btnBackMenu = document.getElementById("btn-back-menu");

    if (btnSound) {
      btnSound.addEventListener("click", () => {
        saveData.soundEnabled = saveData.soundEnabled === false;
        saveProgress();
        updateSoundButton();
        setMenuStatus(saveData.soundEnabled ? "Sound enabled." : "Sound muted.");
      });
    }

    if (btnPlay) {
      btnPlay.addEventListener("click", () => {
        setMenuStatus("Starting campaign...");
      });
    }

    if (btnContinue) {
      btnContinue.addEventListener("click", () => {
        setMenuStatus("Resuming saved progress...");
      });
    }

    if (btnLevelSelect) {
      btnLevelSelect.addEventListener("click", () => {
        setMenuStatus("Level Select coming next.");
      });
    }

    if (btnFreeBuild) {
      btnFreeBuild.addEventListener("click", () => {
        setMenuStatus("Free Build uses First Light.");
      });
    }

    if (btnHowToPlay) {
      btnHowToPlay.addEventListener("click", () => {
        setMenuStatus("Place panels for sun power and batteries for backup.");
      });
    }

    if (btnBackMenu) {
      btnBackMenu.addEventListener("click", showMainMenu);
    }
  }

  function showMainMenu() {
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const btnContinue = document.getElementById("btn-continue");

    if (loadingScreen) {
      loadingScreen.hidden = true;
      loadingScreen.classList.remove("screen-active");
    }
    if (gameplayScreen) {
      gameplayScreen.hidden = true;
      gameplayScreen.classList.remove("screen-active");
    }
    if (mainMenu) {
      mainMenu.hidden = false;
      mainMenu.classList.add("screen-active");
    }

    if (btnContinue) {
      btnContinue.hidden = !hasSavedProgress();
    }

    updateSoundButton();
    drawFarmPreview();
    drawPlaceholderGrid();

    const statusText = document.getElementById("status-text");
    if (statusText && window.SOLAR_FARM_LEVELS) {
      const completed = saveData.completedLevels.length;
      const total = window.SOLAR_FARM_LEVELS.campaign.length;
      statusText.textContent = `Ready — ${completed}/${total} levels completed`;
    }
  }

  function runLoadingSequence() {
    const labelEl = document.getElementById("loading-label");
    const fillEl = document.getElementById("loading-fill");
    const percentEl = document.getElementById("loading-percent");
    const barEl = document.querySelector(".battery-bar");

    const steps = [
      { progress: 25, label: "Loading farm…", action: () => {} },
      { progress: 55, label: "Loading farm…", action: () => { saveData = loadSavedData(); } },
      { progress: 85, label: "Loading farm…", action: () => { drawPlaceholderGrid(); } },
      { progress: 100, label: "Loading farm…", action: () => {} },
    ];

    let index = 0;

    function updateBar(pct, label) {
      if (fillEl) {
        fillEl.style.width = `${pct}%`;
      }
      if (percentEl) {
        percentEl.textContent = `${pct}%`;
      }
      if (barEl) {
        barEl.setAttribute("aria-valuenow", String(pct));
      }
      if (labelEl && label) {
        labelEl.textContent = label;
      }
      drawPixelSunrise(pct / 100);
    }

    updateBar(0, "Loading farm…");

    function nextStep() {
      if (index >= steps.length) {
        window.setTimeout(showMainMenu, 220);
        return;
      }
      const step = steps[index];
      index += 1;
      step.action();
      updateBar(step.progress, step.label);
      window.setTimeout(nextStep, 200);
    }

    window.setTimeout(nextStep, 160);
  }

  window.SOLAR_FARM_STATE = {
    getSaveData: () => saveData,
    storageKey: STORAGE_KEY,
  };

  bindMainMenuEvents();
  runLoadingSequence();
})();
