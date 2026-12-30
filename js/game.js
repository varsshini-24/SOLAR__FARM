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

  function showMainMenu() {
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");

    if (loadingScreen) {
      loadingScreen.hidden = true;
      loadingScreen.classList.remove("screen-active");
    }
    if (mainMenu) {
      mainMenu.hidden = false;
      mainMenu.classList.add("screen-active");
    }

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

  runLoadingSequence();
})();
