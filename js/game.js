(function () {
  "use strict";

  const STORAGE_KEY = "g0295_solar_farm_save_v1";

  const DEFAULT_SAVE = {
    completedLevels: [],
    bestScores: {},
    unlockedFreeBuild: true,
    soundEnabled: true,
  };

  const UI_FONT = "'Trebuchet MS', Arial, sans-serif";

  const EQUIPMENT_COSTS = {
    panel: 100,
    battery: 150,
  };

  const SOLAR_BASE_KW = 10;
  const SHADE_MULTIPLIER = 0.45;
  const CLOUD_MULTIPLIER = 0.5;
  const BATTERY_CAPACITY_KWH = 20;
  const DEFAULT_SHIFT_SECONDS = 90;
  const DEFAULT_DEMAND_KW = 16;

  let saveData = Object.assign({}, DEFAULT_SAVE);
  let activeLevel = null;
  let placedEquipment = [];
  let selectedTool = "panel";
  let budgetRemaining = 0;
  let hoverTile = null;
  let lastRejection = "";
  let pendingMove = null;
  let undoStack = [];
  let sunlightFactor = 1;
  let activeClouds = [];
  let shiftRunning = false;
  let shiftPaused = false;
  let shiftEnded = false;
  let shiftResult = null;
  let cursorTile = null;
  let timeRemaining = DEFAULT_SHIFT_SECONDS;
  let score = 0;
  let blackoutRisk = 0;
  let demandKw = DEFAULT_DEMAND_KW;
  let shiftIntervalId = null;
  let demandMetSeconds = 0;
  let peakDemandKw = 0;
  let supplyHistory = [];
  let demandHistory = [];

  const canvas = document.getElementById("game-canvas");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (ctx) {
    ctx.imageSmoothingEnabled = false;
  }

  function sanitizeSaveData(raw) {
    const clean = Object.assign({}, DEFAULT_SAVE);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return clean;
    }

    const validIds = new Set(
      window.SOLAR_FARM_LEVELS ? window.SOLAR_FARM_LEVELS.campaign.map((l) => l.id) : []
    );

    if (Array.isArray(raw.completedLevels)) {
      clean.completedLevels = Array.from(
        new Set(raw.completedLevels.filter((id) => typeof id === "string" && (validIds.size === 0 || validIds.has(id))))
      );
    }

    if (raw.bestScores && typeof raw.bestScores === "object" && !Array.isArray(raw.bestScores)) {
      clean.bestScores = {};
      Object.keys(raw.bestScores).forEach((id) => {
        const val = raw.bestScores[id];
        if ((validIds.size === 0 || validIds.has(id)) && typeof val === "number" && Number.isFinite(val) && val >= 0) {
          clean.bestScores[id] = Math.round(val);
        }
      });
    }

    if (typeof raw.lastLevelId === "string" && (validIds.size === 0 || validIds.has(raw.lastLevelId))) {
      clean.lastLevelId = raw.lastLevelId;
    }

    if (typeof raw.soundEnabled === "boolean") {
      clean.soundEnabled = raw.soundEnabled;
    }

    if (typeof raw.unlockedFreeBuild === "boolean") {
      clean.unlockedFreeBuild = raw.unlockedFreeBuild;
    }

    return clean;
  }

  function loadSavedData() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return Object.assign({}, DEFAULT_SAVE);
      }
      const parsed = JSON.parse(raw);
      return sanitizeSaveData(parsed);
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

    // Rising golden-yellow pixel disc
    const sunX = 48;
    const sunY = Math.round(46 - p * 18);
    sctx.fillStyle = "#d9921e";
    sctx.fillRect(sunX - 10, sunY - 6, 20, 12);
    sctx.fillRect(sunX - 6, sunY - 10, 12, 20);
    sctx.fillStyle = "#f2c138";
    sctx.fillRect(sunX - 8, sunY - 6, 16, 12);
    sctx.fillRect(sunX - 6, sunY - 8, 12, 16);
    sctx.fillStyle = "#ffe67a";
    sctx.fillRect(sunX - 4, sunY - 4, 8, 8);

    // Short mustard-orange pixel rays
    if (p > 0.25) {
      sctx.fillStyle = "#d98218";
      sctx.fillRect(sunX - 1, sunY - 15, 2, 3);
      sctx.fillRect(sunX - 1, sunY + 12, 2, 3);
      sctx.fillRect(sunX - 15, sunY - 1, 3, 2);
      sctx.fillRect(sunX + 12, sunY - 1, 3, 2);
      sctx.fillRect(sunX - 11, sunY - 11, 2, 2);
      sctx.fillRect(sunX + 9, sunY - 11, 2, 2);
      sctx.fillRect(sunX - 11, sunY + 9, 2, 2);
      sctx.fillRect(sunX + 9, sunY + 9, 2, 2);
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

  function getTileSet(list) {
    const set = new Set();
    if (Array.isArray(list)) {
      list.forEach(([c, r]) => set.add(`${c},${r}`));
    }
    return set;
  }

  function drawPixelTree(targetCtx, x, y, s) {
    // Ground shadow
    targetCtx.fillStyle = "rgba(31, 58, 46, 0.25)";
    targetCtx.fillRect(x + Math.round(s * 0.22), y + Math.round(s * 0.78), Math.round(s * 0.56), Math.round(s * 0.12));
    // Short brown trunk
    targetCtx.fillStyle = "#5c3b20";
    targetCtx.fillRect(x + Math.round(s * 0.42), y + Math.round(s * 0.6), Math.round(s * 0.16), Math.round(s * 0.22));
    targetCtx.fillStyle = "#7a5230";
    targetCtx.fillRect(x + Math.round(s * 0.44), y + Math.round(s * 0.6), Math.round(s * 0.06), Math.round(s * 0.2));
    // Stepped green canopy with darker shading
    targetCtx.fillStyle = "#1d4227";
    targetCtx.fillRect(x + Math.round(s * 0.18), y + Math.round(s * 0.38), Math.round(s * 0.64), Math.round(s * 0.24));
    targetCtx.fillRect(x + Math.round(s * 0.24), y + Math.round(s * 0.24), Math.round(s * 0.52), Math.round(s * 0.16));
    targetCtx.fillRect(x + Math.round(s * 0.34), y + Math.round(s * 0.14), Math.round(s * 0.32), Math.round(s * 0.12));
    // Mid-green highlight tiers
    targetCtx.fillStyle = "#2f6a3b";
    targetCtx.fillRect(x + Math.round(s * 0.22), y + Math.round(s * 0.36), Math.round(s * 0.5), Math.round(s * 0.18));
    targetCtx.fillRect(x + Math.round(s * 0.28), y + Math.round(s * 0.22), Math.round(s * 0.4), Math.round(s * 0.16));
    // Bright top highlight
    targetCtx.fillStyle = "#4c9652";
    targetCtx.fillRect(x + Math.round(s * 0.36), y + Math.round(s * 0.16), Math.round(s * 0.22), Math.round(s * 0.1));
    targetCtx.fillRect(x + Math.round(s * 0.3), y + Math.round(s * 0.28), Math.round(s * 0.14), Math.round(s * 0.1));
  }

  function drawPixelRock(targetCtx, x, y, s) {
    targetCtx.fillStyle = "rgba(31, 58, 46, 0.22)";
    targetCtx.fillRect(x + s * 0.2, y + s * 0.72, s * 0.62, s * 0.12);
    targetCtx.fillStyle = "#525852";
    targetCtx.fillRect(x + s * 0.22, y + s * 0.44, s * 0.56, s * 0.3);
    targetCtx.fillStyle = "#7a827a";
    targetCtx.fillRect(x + s * 0.26, y + s * 0.36, s * 0.46, s * 0.24);
    targetCtx.fillStyle = "#a2aaa2";
    targetCtx.fillRect(x + s * 0.32, y + s * 0.4, s * 0.22, s * 0.1);
  }

  function drawRoadTile(targetCtx, x, y, s) {
    targetCtx.fillStyle = "#d2be96";
    targetCtx.fillRect(x, y, s, s);
    targetCtx.fillStyle = "#b59f76";
    targetCtx.fillRect(x, y, s, 4);
    targetCtx.fillRect(x, y + s - 4, s, 4);
    // Dashed center markings
    targetCtx.fillStyle = "#f2e7cc";
    targetCtx.fillRect(x + s * 0.16, y + s * 0.47, s * 0.28, 4);
    targetCtx.fillRect(x + s * 0.58, y + s * 0.47, s * 0.28, 4);
  }

  function drawPowerStation(targetCtx, x, y, s) {
    // Base pad
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(x + s * 0.08, y + s * 0.12, s * 0.84, s * 0.76);
    targetCtx.fillStyle = "#fbf5e6";
    targetCtx.fillRect(x + s * 0.12, y + s * 0.16, s * 0.76, s * 0.68);
    // Mustard roof band
    targetCtx.fillStyle = "#e2b13c";
    targetCtx.fillRect(x + s * 0.16, y + s * 0.2, s * 0.68, s * 0.26);
    // Blue lightning emblem
    targetCtx.fillStyle = "#2d74a8";
    targetCtx.fillRect(x + s * 0.44, y + s * 0.22, s * 0.12, s * 0.1);
    targetCtx.fillRect(x + s * 0.4, y + s * 0.3, s * 0.16, s * 0.06);
    targetCtx.fillRect(x + s * 0.46, y + s * 0.34, s * 0.1, s * 0.08);
    // Door / substation bay
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(x + s * 0.36, y + s * 0.54, s * 0.28, s * 0.3);
    targetCtx.fillStyle = "#6bb2d9";
    targetCtx.fillRect(x + s * 0.18, y + s * 0.54, s * 0.12, s * 0.16);
    targetCtx.fillRect(x + s * 0.7, y + s * 0.54, s * 0.12, s * 0.16);
  }

  function drawSolarPanel(targetCtx, x, y, s) {
    // Ground shadow
    targetCtx.fillStyle = "rgba(31, 58, 46, 0.25)";
    targetCtx.fillRect(x + s * 0.14, y + s * 0.76, s * 0.76, s * 0.12);
    // Frame
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(x + s * 0.1, y + s * 0.18, s * 0.8, s * 0.62);
    targetCtx.fillStyle = "#d9d4c7";
    targetCtx.fillRect(x + s * 0.14, y + s * 0.22, s * 0.72, s * 0.54);

    // Six blue cells (3 columns x 2 rows)
    const innerX = x + s * 0.18;
    const innerY = y + s * 0.26;
    const cellW = Math.floor((s * 0.64 - 8) / 3);
    const cellH = Math.floor((s * 0.46 - 4) / 2);
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const cx = innerX + c * (cellW + 4);
        const cy = innerY + r * (cellH + 4);
        targetCtx.fillStyle = "#2d74a8";
        targetCtx.fillRect(cx, cy, cellW, cellH);
        targetCtx.fillStyle = "#6bb2d9";
        targetCtx.fillRect(cx + 2, cy + 2, Math.max(2, cellW - 6), 4);
      }
    }
  }

  function drawBattery(targetCtx, x, y, s, charge) {
    const level = Math.max(0, Math.min(1, typeof charge === "number" ? charge : 0.65));
    // Ground shadow
    targetCtx.fillStyle = "rgba(31, 58, 46, 0.25)";
    targetCtx.fillRect(x + s * 0.24, y + s * 0.78, s * 0.56, s * 0.1);
    // Terminal cap
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(x + s * 0.38, y + s * 0.14, s * 0.24, s * 0.08);
    // Gray body
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(x + s * 0.2, y + s * 0.2, s * 0.6, s * 0.62);
    targetCtx.fillStyle = "#9aa09c";
    targetCtx.fillRect(x + s * 0.24, y + s * 0.24, s * 0.52, s * 0.54);
    targetCtx.fillStyle = "#c0c5c2";
    targetCtx.fillRect(x + s * 0.26, y + s * 0.26, s * 0.14, s * 0.5);
    // Green charge bar slot
    const barX = x + s * 0.34;
    const barY = y + s * 0.32;
    const barW = s * 0.32;
    const barH = s * 0.38;
    targetCtx.fillStyle = "#26332c";
    targetCtx.fillRect(barX, barY, barW, barH);
    const fillH = Math.round((barH - 4) * level);
    targetCtx.fillStyle = "#3b8a57";
    targetCtx.fillRect(barX + 2, barY + barH - 2 - fillH, barW - 4, fillH);
    targetCtx.fillStyle = "#76c893";
    if (fillH > 4) {
      targetCtx.fillRect(barX + 2, barY + barH - 2 - fillH, barW - 4, 4);
    }
  }

  function isTileUnderCloud(col, row) {
    if (!Array.isArray(activeClouds) || activeClouds.length === 0) {
      return false;
    }
    return activeClouds.some((cloud) => {
      const cx = cloud.col;
      const cy = cloud.row;
      const w = cloud.width || 2;
      const h = cloud.height || 1;
      return col >= cx && col < cx + w && row >= cy && row < cy + h;
    });
  }

  function calculatePanelOutput(col, row, level) {
    if (!level) {
      return 0;
    }
    const shadeSet = getTileSet(level.shadeTiles);
    let factor = typeof sunlightFactor === "number" ? sunlightFactor : 1;
    if (shadeSet.has(`${col},${row}`)) {
      factor *= SHADE_MULTIPLIER;
    }
    if (isTileUnderCloud(col, row)) {
      factor *= CLOUD_MULTIPLIER;
    }
    return Math.round(SOLAR_BASE_KW * factor * 10) / 10;
  }

  function calculateTotalSolarOutput(level) {
    if (!level) {
      return 0;
    }
    let total = 0;
    placedEquipment.forEach((item) => {
      if (item.type === "panel") {
        total += calculatePanelOutput(item.col, item.row, level);
      }
    });
    return Math.round(total * 10) / 10;
  }

  function drawPanelOutputLabel(targetCtx, x, y, s, kw) {
    const label = `${kw.toFixed(1)} kW`;
    const boxW = Math.max(48, label.length * 7 + 8);
    const boxH = 16;
    const bx = x + Math.round((s - boxW) / 2);
    const by = y + s - boxH - 4;
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(bx, by, boxW, boxH);
    targetCtx.fillStyle = "#f9dc78";
    targetCtx.font = "bold 10px 'Trebuchet MS', Arial, sans-serif";
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillText(label, bx + boxW / 2, by + boxH / 2 + 0.5);
  }

  function getPowerLineTileSet(level) {
    const set = new Set();
    if (!level || !Array.isArray(level.powerLines)) {
      return set;
    }
    level.powerLines.forEach(({ from, to }) => {
      if (from) {
        set.add(`${from[0]},${from[1]}`);
      }
      if (to) {
        set.add(`${to[0]},${to[1]}`);
      }
    });
    return set;
  }

  function isBatteryLinked(col, row, level) {
    if (!level) {
      return false;
    }
    const lineSet = getPowerLineTileSet(level);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    return dirs.some(([dc, dr]) => {
      const nc = col + dc;
      const nr = row + dr;
      if (level.powerStation && level.powerStation[0] === nc && level.powerStation[1] === nr) {
        return true;
      }
      if (lineSet.has(`${nc},${nr}`)) {
        return true;
      }
      return placedEquipment.some((item) => item.type === "panel" && item.col === nc && item.row === nr);
    });
  }

  function getBatteryKwh(item) {
    const charge = Math.max(0, Math.min(1, typeof item.charge === "number" ? item.charge : 0.5));
    return Math.round(charge * BATTERY_CAPACITY_KWH * 10) / 10;
  }

  function getTotalStoredKwh(level) {
    let total = 0;
    placedEquipment.forEach((item) => {
      if (item.type === "battery" && isBatteryLinked(item.col, item.row, level)) {
        total += getBatteryKwh(item);
      }
    });
    return Math.round(total * 10) / 10;
  }

  function updateBatteries(netPowerKw, dtHours, level) {
    if (!level || dtHours <= 0) {
      return 0;
    }
    const linked = placedEquipment.filter(
      (item) => item.type === "battery" && isBatteryLinked(item.col, item.row, level)
    );
    if (linked.length === 0) {
      return 0;
    }

    const energyDelta = netPowerKw * dtHours;
    const perBattery = energyDelta / linked.length;
    let applied = 0;

    linked.forEach((item) => {
      const currentKwh = Math.max(0, Math.min(BATTERY_CAPACITY_KWH, (item.charge || 0) * BATTERY_CAPACITY_KWH));
      const nextKwh = Math.max(0, Math.min(BATTERY_CAPACITY_KWH, currentKwh + perBattery));
      applied += nextKwh - currentKwh;
      item.charge = nextKwh / BATTERY_CAPACITY_KWH;
    });

    updateBatteryStorageUI();
    return Math.round(applied * 100) / 100;
  }

  function drawBatteryBadges(targetCtx, x, y, s, kwh, linked) {
    if (linked) {
      const lw = 34;
      const lh = 13;
      const lx = x + Math.round((s - lw) / 2);
      const ly = y + 3;
      targetCtx.fillStyle = "#3b8a57";
      targetCtx.fillRect(lx, ly, lw, lh);
      targetCtx.strokeStyle = "#1f3a2e";
      targetCtx.lineWidth = 1.5;
      targetCtx.strokeRect(lx, ly, lw, lh);
      targetCtx.fillStyle = "#fbf5e6";
      targetCtx.font = "bold 9px 'Trebuchet MS', Arial, sans-serif";
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillText("LINK", lx + lw / 2, ly + lh / 2 + 0.5);
    }

    const label = `${kwh.toFixed(1)} kWh`;
    const bw = Math.max(52, label.length * 6.5 + 8);
    const bh = 15;
    const bx = x + Math.round((s - bw) / 2);
    const by = y + s - bh - 3;
    targetCtx.fillStyle = "#1f3a2e";
    targetCtx.fillRect(bx, by, bw, bh);
    targetCtx.fillStyle = "#76c893";
    targetCtx.font = "bold 9.5px 'Trebuchet MS', Arial, sans-serif";
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
  }

  function updateBatteryStorageUI() {
    const el = document.getElementById("battery-storage-display");
    if (!el) {
      return;
    }
    const total = activeLevel ? getTotalStoredKwh(activeLevel) : 0;
    el.textContent = `${total.toFixed(1)} kWh`;
  }

  function formatTime(seconds) {
    if (!Number.isFinite(seconds)) {
      return "∞";
    }
    const s = Math.max(0, Math.ceil(seconds));
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
  }

  function updateShiftHUD() {
    const levelNameEl = document.getElementById("hud-level-name");
    const timerEl = document.getElementById("hud-timer");
    const sunlightEl = document.getElementById("hud-sunlight");
    const supplyEl = document.getElementById("hud-supply");
    const demandEl = document.getElementById("hud-demand");
    const scoreEl = document.getElementById("hud-score");
    const riskEl = document.getElementById("hud-risk");
    const riskBarEl = document.getElementById("hud-risk-bar");
    const batteryTextEl = document.getElementById("hud-battery-text");
    const batteryBarEl = document.getElementById("hud-battery-bar");
    const shortageEl = document.getElementById("hud-shortage");
    const startBtn = document.getElementById("btn-start-shift");

    const supplyKw = activeLevel ? calculateTotalSolarOutput(activeLevel) : 0;
    const storedKwh = activeLevel ? getTotalStoredKwh(activeLevel) : 0;
    const linkedCount = activeLevel
      ? placedEquipment.filter((i) => i.type === "battery" && isBatteryLinked(i.col, i.row, activeLevel)).length
      : 0;
    const capacityKwh = linkedCount * BATTERY_CAPACITY_KWH;
    const batteryPct = capacityKwh > 0 ? Math.min(100, (storedKwh / capacityKwh) * 100) : 0;
    const isShortage = supplyKw < demandKw && storedKwh <= 0.1;

    if (levelNameEl && activeLevel) {
      levelNameEl.textContent = activeLevel.name;
    }
    if (timerEl) {
      timerEl.textContent = formatTime(timeRemaining);
    }
    if (sunlightEl) {
      sunlightEl.textContent = `${Math.round(sunlightFactor * 100)}%`;
    }
    if (supplyEl) {
      supplyEl.textContent = supplyKw.toFixed(1);
    }
    if (demandEl) {
      demandEl.textContent = demandKw.toFixed(1);
    }
    if (scoreEl) {
      scoreEl.textContent = String(Math.round(score));
    }
    if (riskEl) {
      riskEl.textContent = `${Math.round(blackoutRisk)}%`;
    }
    if (riskBarEl) {
      riskBarEl.style.width = `${Math.min(100, Math.max(0, blackoutRisk))}%`;
    }
    if (batteryTextEl) {
      batteryTextEl.textContent = `${storedKwh.toFixed(1)} kWh`;
    }
    if (batteryBarEl) {
      batteryBarEl.style.width = `${batteryPct}%`;
    }
    if (shortageEl) {
      shortageEl.hidden = !isShortage;
    }
    if (activeLevel && activeLevel.isFreeBuild) {
      timeRemaining = Infinity;
      blackoutRisk = 0;
      if (timerEl) timerEl.textContent = "∞";
      if (riskEl) riskEl.textContent = "Off";
      if (riskBarEl) riskBarEl.style.width = "0%";
      if (shortageEl) shortageEl.hidden = true;
      const restartBtn = document.getElementById("btn-restart-shift");
      const menuBtn = document.getElementById("btn-back-menu");
      if (restartBtn) restartBtn.textContent = "Reset Board";
      if (menuBtn) menuBtn.textContent = "Back to Menu";
    } else {
      const restartBtn = document.getElementById("btn-restart-shift");
      const menuBtn = document.getElementById("btn-back-menu");
      if (restartBtn) restartBtn.textContent = "Restart";
      if (menuBtn) menuBtn.textContent = "Menu";
    }
    if (startBtn) {
      startBtn.disabled = shiftRunning || shiftEnded || Boolean(activeLevel && activeLevel.isFreeBuild);
      startBtn.textContent = activeLevel && activeLevel.isFreeBuild ? "Practice" : shiftRunning ? "Running" : "Start";
    }
    const toolbarStartBtn = document.getElementById("toolbar-start-shift");
    if (toolbarStartBtn) {
      toolbarStartBtn.disabled = shiftRunning || shiftEnded || Boolean(activeLevel && activeLevel.isFreeBuild);
      toolbarStartBtn.textContent = activeLevel && activeLevel.isFreeBuild ? "Practice" : shiftRunning ? "Running" : "Start";
    }
    updateScheduleMarker();
  }

  function renderSchedule(level) {
    const segsEl = document.getElementById("schedule-segments");
    const summaryEl = document.getElementById("schedule-summary");
    if (!segsEl || !level) {
      return;
    }
    const totalDuration = typeof level.duration === "number" ? level.duration : DEFAULT_SHIFT_SECONDS;
    const schedule =
      Array.isArray(level.demandSchedule) && level.demandSchedule.length > 0
        ? level.demandSchedule
        : [{ fromSec: 0, toSec: totalDuration, demandKw: level.baseDemand || DEFAULT_DEMAND_KW }];

    segsEl.innerHTML = "";
    const maxDemand = Math.max(1, ...schedule.map((s) => s.demandKw));
    schedule.forEach((seg) => {
      const span = Math.max(1, seg.toSec - seg.fromSec);
      const div = document.createElement("div");
      div.className = "schedule-seg";
      div.style.width = `${(span / totalDuration) * 100}%`;
      const ratio = seg.demandKw / maxDemand;
      div.style.backgroundColor = ratio > 0.8 ? "#f0a99f" : ratio > 0.55 ? "#f5d78c" : "#b8dca8";
      div.textContent = `${seg.demandKw} kW`;
      segsEl.appendChild(div);
    });

    if (summaryEl) {
      summaryEl.textContent = schedule.map((s) => `${s.demandKw} kW`).join(" → ");
    }
    updateScheduleMarker();
  }

  function updateScheduleMarker() {
    const markerEl = document.getElementById("schedule-marker");
    if (!markerEl || !activeLevel) {
      return;
    }
    const totalDuration = typeof activeLevel.duration === "number" ? activeLevel.duration : DEFAULT_SHIFT_SECONDS;
    const elapsed = Math.max(0, Math.min(totalDuration, totalDuration - timeRemaining));
    markerEl.style.left = `${(elapsed / Math.max(1, totalDuration)) * 100}%`;
  }

  function stopShiftLoop() {
    if (shiftIntervalId !== null) {
      window.clearInterval(shiftIntervalId);
      shiftIntervalId = null;
    }
    shiftRunning = false;
  }

  function getScheduledDemand(level, elapsedSeconds) {
    if (!level) {
      return DEFAULT_DEMAND_KW;
    }
    if (Array.isArray(level.demandSchedule) && level.demandSchedule.length > 0) {
      const seg = level.demandSchedule.find(
        (s) => elapsedSeconds >= s.fromSec && elapsedSeconds < s.toSec
      );
      if (seg) {
        return seg.demandKw;
      }
      return level.demandSchedule[level.demandSchedule.length - 1].demandKw;
    }
    return typeof level.baseDemand === "number" ? level.baseDemand : DEFAULT_DEMAND_KW;
  }

  function getScheduledSunlight(level, elapsedSeconds) {
    if (!level) {
      return 1;
    }
    if (Array.isArray(level.sunlightSchedule) && level.sunlightSchedule.length > 0) {
      const seg = level.sunlightSchedule.find(
        (s) => elapsedSeconds >= s.fromSec && elapsedSeconds < s.toSec
      );
      if (seg) {
        return seg.factor;
      }
      return level.sunlightSchedule[level.sunlightSchedule.length - 1].factor;
    }
    return 1;
  }

  function setPaused(paused) {
    if (!activeLevel || shiftEnded) {
      return;
    }
    shiftPaused = Boolean(paused);
    const overlay = document.getElementById("pause-overlay");
    if (overlay) {
      overlay.hidden = !shiftPaused;
    }
    updateStatusUI(shiftPaused ? "Paused." : shiftRunning ? "Shift running — meet electricity demand!" : `${activeLevel.name} — Press Start to begin shift`);
    drawFarmBoard(activeLevel);
  }

  function drawResultChart() {
    const chart = document.getElementById("result-chart");
    if (!chart) return;
    const cctx = chart.getContext("2d");
    const w = chart.width;
    const h = chart.height;
    cctx.fillStyle = "#fbf5e6";
    cctx.fillRect(0, 0, w, h);

    const maxVal = Math.max(10, ...supplyHistory, ...demandHistory);
    const pad = 10;
    const plotW = w - pad * 2;
    const plotH = h - pad * 2;

    const plotLine = (data, color) => {
      if (data.length < 2) return;
      cctx.strokeStyle = color;
      cctx.lineWidth = 2.5;
      cctx.beginPath();
      data.forEach((val, i) => {
        const x = pad + (i / (data.length - 1)) * plotW;
        const y = h - pad - (val / maxVal) * plotH;
        if (i === 0) cctx.moveTo(x, y);
        else cctx.lineTo(x, y);
      });
      cctx.stroke();
    };

    cctx.strokeStyle = "rgba(31, 58, 46, 0.16)";
    cctx.lineWidth = 1;
    cctx.beginPath();
    cctx.moveTo(pad, h / 2);
    cctx.lineTo(w - pad, h / 2);
    cctx.stroke();

    plotLine(demandHistory, "#c43c30");
    plotLine(supplyHistory, "#3b8a57");

    cctx.font = "bold 9px 'Trebuchet MS', Arial, sans-serif";
    cctx.fillStyle = "#3b8a57";
    cctx.fillText("Supply", pad + 2, pad + 6);
    cctx.fillStyle = "#c43c30";
    cctx.fillText("Demand", pad + 52, pad + 6);
  }

  function showResultOverlay(outcome) {
    const overlay = document.getElementById("result-overlay");
    if (!overlay || !activeLevel) return;

    const isWin = outcome === "win";
    const badgeEl = document.getElementById("result-badge");
    const nameEl = document.getElementById("result-level-name");
    const msgEl = document.getElementById("result-message");
    const scoreEl = document.getElementById("result-score");
    const metEl = document.getElementById("result-met");
    const peakEl = document.getElementById("result-peak");
    const nextBtn = document.getElementById("btn-result-next");
    const replayBtn = document.getElementById("btn-result-replay");

    if (badgeEl) badgeEl.textContent = isWin ? "Shift Complete!" : "Blackout!";
    if (nameEl) nameEl.textContent = activeLevel.name;
    if (scoreEl) scoreEl.textContent = String(Math.round(score));
    if (metEl) metEl.textContent = `${Math.round(demandMetSeconds)}s`;
    if (peakEl) peakEl.textContent = `${peakDemandKw.toFixed(1)} kW`;
    if (replayBtn) replayBtn.textContent = isWin ? "Replay" : "Retry";

    if (msgEl) {
      if (isWin) {
        msgEl.hidden = true;
      } else {
        const solarKw = calculateTotalSolarOutput(activeLevel);
        const gap = Math.max(0, demandKw - solarKw).toFixed(1);
        msgEl.hidden = false;
        msgEl.textContent = `Shortfall of ${gap} kW at peak demand. Add sunny panels or link a battery before pressing Start.`;
      }
    }

    if (nextBtn) {
      const campaign = window.SOLAR_FARM_LEVELS ? window.SOLAR_FARM_LEVELS.campaign : [];
      const idx = campaign.findIndex((l) => l.id === activeLevel.id);
      const nextLevel = idx >= 0 && idx + 1 < campaign.length ? campaign[idx + 1] : null;
      if (isWin && nextLevel) {
        nextBtn.hidden = false;
        nextBtn.textContent = "Next Level";
        nextBtn.onclick = () => openGameplay(nextLevel, true);
      } else if (isWin && activeLevel.id === "evening-rush") {
        nextBtn.hidden = false;
        nextBtn.textContent = "Campaign Complete";
        nextBtn.onclick = showCampaignComplete;
      } else {
        nextBtn.hidden = true;
        nextBtn.onclick = null;
      }
    }

    drawResultChart();
    overlay.hidden = false;
  }

  function hideResultOverlay() {
    const overlay = document.getElementById("result-overlay");
    if (overlay) overlay.hidden = true;
  }

  function retrySameLayout() {
    if (!activeLevel) return;
    const savedLayout = placedEquipment.map((i) => Object.assign({}, i));
    const savedBudget = budgetRemaining;
    openGameplay(activeLevel, false);
    placedEquipment = savedLayout;
    budgetRemaining = savedBudget;
    updateBudgetUI();
    updateSolarOutputUI();
    updateBatteryStorageUI();
    updateShiftHUD();
    drawFarmBoard(activeLevel);
  }

  function tickShift(dtSeconds) {
    if (!activeLevel || !shiftRunning || shiftPaused || shiftEnded) {
      return;
    }

    const totalDuration = typeof activeLevel.duration === "number" ? activeLevel.duration : DEFAULT_SHIFT_SECONDS;
    const elapsedSeconds = Math.max(0, totalDuration - timeRemaining);
    demandKw = getScheduledDemand(activeLevel, elapsedSeconds);
    sunlightFactor = getScheduledSunlight(activeLevel, elapsedSeconds);

    // Moving cloud bands + pre-sweep warnings
    if (Array.isArray(activeLevel.cloudSchedule) && activeLevel.cloudSchedule.length > 0) {
      const nextClouds = [];
      let warningMsg = "";
      const cols = activeLevel.cols || 7;
      activeLevel.cloudSchedule.forEach((band) => {
        if (elapsedSeconds >= band.fromSec && elapsedSeconds <= band.toSec) {
          const span = Math.max(1, band.toSec - band.fromSec);
          const progress = (elapsedSeconds - band.fromSec) / span;
          const travel = cols + band.width;
          const col =
            band.direction < 0
              ? cols - progress * travel
              : -band.width + progress * travel;
          nextClouds.push({
            col,
            row: band.row,
            width: band.width,
            height: band.height || 1,
          });
        } else if (elapsedSeconds >= band.warnSec && elapsedSeconds < band.fromSec) {
          warningMsg = `Cloud band approaching row ${band.row + 1}!`;
        }
      });
      activeClouds = nextClouds;
      if (warningMsg) {
        updateStatusUI(warningMsg);
      }
    } else {
      activeClouds = [];
    }

    const solarKw = calculateTotalSolarOutput(activeLevel);
    const netKw = solarKw - demandKw;
    const dtHours = dtSeconds / 12;

    let demandMet = netKw >= 0;
    if (netKw >= 0) {
      updateBatteries(netKw, dtHours, activeLevel);
    } else {
      const drawn = updateBatteries(netKw, dtHours, activeLevel);
      const coveredKwh = Math.max(0, -drawn);
      const neededKwh = Math.abs(netKw) * dtHours;
      demandMet = coveredKwh >= neededKwh - 0.01;
    }

    if (activeLevel.isFreeBuild) {
      blackoutRisk = 0;
      updateShiftHUD();
      updateSolarOutputUI();
      updateBatteryStorageUI();
      drawFarmBoard(activeLevel);
      return;
    }

    if (demandMet) {
      demandMetSeconds += dtSeconds;
      score += 10 * dtSeconds;
      blackoutRisk = Math.max(0, blackoutRisk - 1.5 * dtSeconds);
    } else {
      blackoutRisk = Math.min(100, blackoutRisk + 8 * dtSeconds);
    }
    if (demandKw > peakDemandKw) {
      peakDemandKw = demandKw;
    }
    supplyHistory.push(solarKw);
    demandHistory.push(demandKw);

    timeRemaining = Math.max(0, timeRemaining - dtSeconds);

    if (blackoutRisk >= 100) {
      blackoutRisk = 100;
      shiftEnded = true;
      shiftResult = "loss";
      stopShiftLoop();
      playSfx("loss");
      updateStatusUI("Blackout! Risk reached 100%.");
      showResultOverlay("loss");
    } else if (timeRemaining <= 0) {
      timeRemaining = 0;
      shiftEnded = true;
      shiftResult = "win";
      stopShiftLoop();
      playSfx("win");
      const finalScore = Math.round(score);
      if (!activeLevel.isFreeBuild) {
        if (!saveData.completedLevels.includes(activeLevel.id)) {
          saveData.completedLevels.push(activeLevel.id);
        }
        const prevBest = saveData.bestScores[activeLevel.id];
        if (typeof prevBest !== "number" || finalScore > prevBest) {
          saveData.bestScores[activeLevel.id] = finalScore;
        }
        saveData.lastLevelId = activeLevel.id;
        saveProgress();
      }
      updateStatusUI(`Shift complete! Final score: ${finalScore}`);
      showResultOverlay("win");
    }

    updateShiftHUD();
    updateSolarOutputUI();
    updateBatteryStorageUI();
    drawFarmBoard(activeLevel);
  }

  function startShift() {
    if (!activeLevel || activeLevel.isFreeBuild || shiftRunning || shiftEnded) {
      return;
    }
    shiftRunning = true;
    updateStatusUI("Shift running — meet electricity demand!");
    updateShiftHUD();
    shiftIntervalId = window.setInterval(() => tickShift(0.5), 500);
  }

  function restartShift() {
    if (!activeLevel) {
      return;
    }
    openGameplay(activeLevel);
  }

  function updateSolarOutputUI() {
    const solarEl = document.getElementById("solar-output-display");
    if (!solarEl) {
      return;
    }
    const total = activeLevel ? calculateTotalSolarOutput(activeLevel) : 0;
    solarEl.textContent = `${total.toFixed(1)} kW`;
  }

  function drawPowerLines(targetCtx, lines, tileSize, offsetX, offsetY) {
    if (!Array.isArray(lines)) {
      return;
    }
    targetCtx.save();
    targetCtx.strokeStyle = "#1f3a2e";
    targetCtx.lineWidth = 8;
    targetCtx.lineCap = "square";
    lines.forEach(({ from, to }) => {
      targetCtx.beginPath();
      targetCtx.moveTo(offsetX + (from[0] + 0.5) * tileSize, offsetY + (from[1] + 0.5) * tileSize);
      targetCtx.lineTo(offsetX + (to[0] + 0.5) * tileSize, offsetY + (to[1] + 0.5) * tileSize);
      targetCtx.stroke();
    });

    targetCtx.strokeStyle = "#4fa4d8";
    targetCtx.lineWidth = 4;
    lines.forEach(({ from, to }) => {
      targetCtx.beginPath();
      targetCtx.moveTo(offsetX + (from[0] + 0.5) * tileSize, offsetY + (from[1] + 0.5) * tileSize);
      targetCtx.lineTo(offsetX + (to[0] + 0.5) * tileSize, offsetY + (to[1] + 0.5) * tileSize);
      targetCtx.stroke();
    });
    targetCtx.restore();
  }

  function getBoardMetrics(level) {
    const cols = (level && level.cols) || 7;
    const rows = (level && level.rows) || 5;
    const tileSize = Math.floor(Math.min(canvas.width / cols, canvas.height / rows));
    const boardW = cols * tileSize;
    const boardH = rows * tileSize;
    const offsetX = Math.floor((canvas.width - boardW) / 2);
    const offsetY = Math.floor((canvas.height - boardH) / 2);
    return { cols, rows, tileSize, boardW, boardH, offsetX, offsetY };
  }

  function clientToTile(clientX, clientY, level) {
    if (!canvas || !level) {
      return null;
    }
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (clientX - rect.left) * scaleX;
    const cy = (clientY - rect.top) * scaleY;
    const { cols, rows, tileSize, offsetX, offsetY } = getBoardMetrics(level);
    const col = Math.floor((cx - offsetX) / tileSize);
    const row = Math.floor((cy - offsetY) / tileSize);
    if (col < 0 || col >= cols || row < 0 || row >= rows) {
      return { col, row, outOfBounds: true };
    }
    return { col, row, outOfBounds: false };
  }

  function validatePlacement(col, row, tool, level) {
    if (!level) {
      return { ok: false, reason: "No level" };
    }
    const cols = level.cols || 7;
    const rows = level.rows || 5;
    if (col < 0 || col >= cols || row < 0 || row >= rows) {
      return { ok: false, reason: "Out of bounds" };
    }

    const key = `${col},${row}`;
    const treeSet = getTileSet(level.trees);
    const rockSet = getTileSet(level.rocks);
    const roadSet = getTileSet(level.road);

    if (treeSet.has(key)) {
      return { ok: false, reason: "Blocked: Tree" };
    }
    if (rockSet.has(key)) {
      return { ok: false, reason: "Blocked: Rock" };
    }
    if (roadSet.has(key)) {
      return { ok: false, reason: "Blocked: Road" };
    }
    if (level.powerStation && level.powerStation[0] === col && level.powerStation[1] === row) {
      return { ok: false, reason: "Blocked: Station" };
    }
    if (placedEquipment.some((item) => item.col === col && item.row === row)) {
      return { ok: false, reason: "Tile occupied" };
    }

    const cost = EQUIPMENT_COSTS[tool] || 0;
    if (!level.isFreeBuild && budgetRemaining < cost) {
      return { ok: false, reason: "Over budget" };
    }

    return { ok: true, reason: "" };
  }

  function drawPlacementPreview(targetCtx, col, row, tool, metrics, check) {
    const { tileSize, offsetX, offsetY } = metrics;
    const x = offsetX + col * tileSize;
    const y = offsetY + row * tileSize;

    targetCtx.save();
    targetCtx.globalAlpha = 0.72;
    if (tool === "panel") {
      drawSolarPanel(targetCtx, x, y, tileSize);
    } else if (tool === "battery") {
      drawBattery(targetCtx, x, y, tileSize, 0.5);
    }
    targetCtx.globalAlpha = 1;

    targetCtx.fillStyle = check.ok ? "rgba(59, 138, 87, 0.28)" : "rgba(196, 60, 48, 0.34)";
    targetCtx.fillRect(x, y, tileSize, tileSize);
    targetCtx.strokeStyle = check.ok ? "#2f7046" : "#a83226";
    targetCtx.lineWidth = 4;
    targetCtx.strokeRect(x + 2, y + 2, tileSize - 4, tileSize - 4);

    // Check or cross badge
    const bx = x + tileSize - 26;
    const by = y + 6;
    targetCtx.fillStyle = check.ok ? "#3b8a57" : "#c43c30";
    targetCtx.fillRect(bx, by, 20, 20);
    targetCtx.strokeStyle = "#1f3a2e";
    targetCtx.lineWidth = 2;
    targetCtx.strokeRect(bx, by, 20, 20);

    targetCtx.fillStyle = "#fbf5e6";
    targetCtx.font = "bold 14px 'Trebuchet MS', Arial, sans-serif";
    targetCtx.textAlign = "center";
    targetCtx.textBaseline = "middle";
    targetCtx.fillText(check.ok ? "✓" : "✕", bx + 10, by + 11);

    if (!check.ok && check.reason) {
      const labelW = Math.max(88, check.reason.length * 7.5 + 14);
      const lx = Math.max(4, Math.min(canvas.width - labelW - 4, x + (tileSize - labelW) / 2));
      const ly = y > 28 ? y - 24 : y + tileSize + 4;
      targetCtx.fillStyle = "#1f3a2e";
      targetCtx.fillRect(lx, ly, labelW, 20);
      targetCtx.fillStyle = "#fbf5e6";
      targetCtx.font = "bold 11px 'Trebuchet MS', Arial, sans-serif";
      targetCtx.fillText(check.reason, lx + labelW / 2, ly + 10);
    }
    targetCtx.restore();
  }

  function updateBudgetUI() {
    const budgetEl = document.getElementById("budget-display");
    const countPanelEl = document.getElementById("count-panel");
    const countBatteryEl = document.getElementById("count-battery");
    if (!activeLevel) {
      return;
    }
    if (budgetEl) {
      budgetEl.textContent = activeLevel.isFreeBuild ? "∞ Free" : `$${budgetRemaining}`;
    }
    if (countPanelEl) {
      countPanelEl.textContent = activeLevel.isFreeBuild
        ? "∞"
        : String(Math.floor(budgetRemaining / EQUIPMENT_COSTS.panel));
    }
    if (countBatteryEl) {
      countBatteryEl.textContent = activeLevel.isFreeBuild
        ? "∞"
        : String(Math.floor(budgetRemaining / EQUIPMENT_COSTS.battery));
    }
  }

  function updateStatusUI(message) {
    const statusText = document.getElementById("status-text");
    if (statusText) {
      statusText.textContent = message;
    }
  }

  function updateToolButtons() {
    const tools = ["panel", "battery", "move", "remove", "inspect"];
    tools.forEach((tool) => {
      const btn = document.getElementById(`tool-${tool}`);
      if (btn) {
        const active = selectedTool === tool;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", String(active));
      }
    });
  }

  function drawFarmBoard(level) {
    if (!canvas || !ctx || !level) {
      return;
    }

    const metrics = getBoardMetrics(level);
    const { cols, rows, tileSize, offsetX, offsetY } = metrics;

    // Background border fill
    ctx.fillStyle = "#5c8549";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const shadeSet = getTileSet(level.shadeTiles);
    const roadSet = getTileSet(level.road);
    const treeSet = getTileSet(level.trees);
    const rockSet = getTileSet(level.rocks);

    // 1. Terrain tiles
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = offsetX + c * tileSize;
        const y = offsetY + r * tileSize;
        const key = `${c},${r}`;

        if (roadSet.has(key)) {
          drawRoadTile(ctx, x, y, tileSize);
        } else if (shadeSet.has(key)) {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#4c6b45" : "#44613e";
          ctx.fillRect(x, y, tileSize, tileSize);
        } else {
          ctx.fillStyle = (r + c) % 2 === 0 ? "#88b86a" : "#7cab5f";
          ctx.fillRect(x, y, tileSize, tileSize);
          // Sunny grass pixel tufts
          ctx.fillStyle = "#9ec97e";
          ctx.fillRect(x + 12, y + 18, 4, 4);
          ctx.fillRect(x + tileSize - 20, y + tileSize - 24, 4, 4);
        }

        ctx.strokeStyle = "rgba(31, 58, 46, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1);
      }
    }

    // 2. Blue power lines
    drawPowerLines(ctx, level.powerLines, tileSize, offsetX, offsetY);

    // 3. Trees & rocks
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = offsetX + c * tileSize;
        const y = offsetY + r * tileSize;
        const key = `${c},${r}`;
        if (treeSet.has(key)) {
          drawPixelTree(ctx, x, y, tileSize);
        }
        if (rockSet.has(key)) {
          drawPixelRock(ctx, x, y, tileSize);
        }
      }
    }

    // 4. Power station near bottom center
    if (level.powerStation) {
      const [sc, sr] = level.powerStation;
      drawPowerStation(ctx, offsetX + sc * tileSize, offsetY + sr * tileSize, tileSize);
    }

    // 5. Placed solar panels and batteries
    placedEquipment.forEach((item) => {
      const x = offsetX + item.col * tileSize;
      const y = offsetY + item.row * tileSize;
      if (item.type === "panel") {
        drawSolarPanel(ctx, x, y, tileSize);
        const kw = calculatePanelOutput(item.col, item.row, level);
        drawPanelOutputLabel(ctx, x, y, tileSize, kw);
      } else if (item.type === "battery") {
        drawBattery(ctx, x, y, tileSize, item.charge);
        const linked = isBatteryLinked(item.col, item.row, level);
        const kwh = getBatteryKwh(item);
        drawBatteryBadges(ctx, x, y, tileSize, kwh, linked);
      }
    });

    // 5b. Moving cloud cover overlay (if any)
    if (Array.isArray(activeClouds) && activeClouds.length > 0) {
      ctx.save();
      ctx.fillStyle = "rgba(40, 62, 74, 0.32)";
      activeClouds.forEach((cloud) => {
        const cx = offsetX + cloud.col * tileSize;
        const cy = offsetY + cloud.row * tileSize;
        const cw = (cloud.width || 2) * tileSize;
        const ch = (cloud.height || 1) * tileSize;
        ctx.fillRect(cx, cy, cw, ch);
      });
      ctx.restore();
    }

    // 6. Placement preview
    if (hoverTile && !hoverTile.outOfBounds) {
      const check = validatePlacement(hoverTile.col, hoverTile.row, selectedTool, level);
      drawPlacementPreview(ctx, hoverTile.col, hoverTile.row, selectedTool, metrics, check);
    }

    // 7. Keyboard cursor
    if (cursorTile) {
      const cx = offsetX + cursorTile.col * tileSize;
      const cy = offsetY + cursorTile.row * tileSize;
      ctx.save();
      ctx.strokeStyle = "#e2b13c";
      ctx.lineWidth = 4;
      ctx.strokeRect(cx + 3, cy + 3, tileSize - 6, tileSize - 6);
      ctx.restore();
    }
  }

  function pushUndoSnapshot() {
    undoStack.push({
      equipment: placedEquipment.map((item) => Object.assign({}, item)),
      budget: budgetRemaining,
    });
    updateUndoButton();
  }

  function updateUndoButton() {
    const undoBtn = document.getElementById("btn-undo");
    if (undoBtn) {
      undoBtn.disabled = undoStack.length === 0 || shiftRunning;
    }
  }

  function undoLastAction() {
    if (shiftRunning || undoStack.length === 0 || !activeLevel) {
      return;
    }
    const snap = undoStack.pop();
    placedEquipment = snap.equipment.map((item) => Object.assign({}, item));
    budgetRemaining = snap.budget;
    pendingMove = null;
    updateUndoButton();
    updateBudgetUI();
    updateSolarOutputUI();
    updateBatteryStorageUI();
    updateShiftHUD();
    updateStatusUI("Undid last action.");
    drawFarmBoard(activeLevel);
  }

  function cancelPendingMove() {
    if (pendingMove === null) {
      return;
    }
    pendingMove = null;
    updateStatusUI("Move canceled.");
    if (activeLevel) {
      drawFarmBoard(activeLevel);
    }
  }

  function handlePlaceAt(clientX, clientY) {
    if (!activeLevel || shiftPaused) {
      return;
    }
    const tile = clientToTile(clientX, clientY, activeLevel);
    if (!tile || tile.outOfBounds) {
      lastRejection = "Out of bounds";
      updateStatusUI(lastRejection);
      return;
    }

    if (selectedTool === "inspect") {
      const shadeSet = getTileSet(activeLevel.shadeTiles);
      let tileSun = sunlightFactor;
      if (shadeSet.has(`${tile.col},${tile.row}`)) tileSun *= SHADE_MULTIPLIER;
      if (isTileUnderCloud(tile.col, tile.row)) tileSun *= CLOUD_MULTIPLIER;
      const sunPct = Math.round(tileSun * 100);
      const unit = placedEquipment.find((i) => i.col === tile.col && i.row === tile.row);
      if (!unit) {
        updateStatusUI(`Tile (${tile.col}, ${tile.row}): ${sunPct}% sunlight`);
      } else if (unit.type === "panel") {
        const kw = calculatePanelOutput(unit.col, unit.row, activeLevel);
        updateStatusUI(`Panel (${tile.col}, ${tile.row}): ${kw.toFixed(1)} kW · ${sunPct}% sun`);
      } else {
        const linked = isBatteryLinked(unit.col, unit.row, activeLevel);
        const kwh = getBatteryKwh(unit);
        updateStatusUI(`Battery (${tile.col}, ${tile.row}): ${kwh.toFixed(1)} kWh · ${linked ? "LINK" : "Unlinked"} · ${sunPct}% sun`);
      }
      return;
    }

    if (selectedTool === "remove") {
      const idx = placedEquipment.findIndex((i) => i.col === tile.col && i.row === tile.row);
      if (idx === -1) {
        updateStatusUI("No unit to remove here.");
        return;
      }
      pushUndoSnapshot();
      const [removed] = placedEquipment.splice(idx, 1);
      if (!activeLevel.isFreeBuild) {
        budgetRemaining += EQUIPMENT_COSTS[removed.type] || 0;
      }
      updateBudgetUI();
      updateSolarOutputUI();
      updateBatteryStorageUI();
      updateShiftHUD();
      updateStatusUI(`Removed ${removed.type === "panel" ? "Panel" : "Battery"}.`);
      drawFarmBoard(activeLevel);
      return;
    }

    if (selectedTool === "move") {
      if (pendingMove === null) {
        const idx = placedEquipment.findIndex((i) => i.col === tile.col && i.row === tile.row);
        if (idx === -1) {
          updateStatusUI("Select a unit to move.");
          return;
        }
        pendingMove = idx;
        updateStatusUI("Click a destination tile (Esc or same tile to cancel).");
        drawFarmBoard(activeLevel);
        return;
      }

      const unit = placedEquipment[pendingMove];
      if (!unit) {
        pendingMove = null;
        return;
      }
      if (unit.col === tile.col && unit.row === tile.row) {
        cancelPendingMove();
        return;
      }
      const check = validatePlacement(tile.col, tile.row, unit.type, activeLevel);
      if (!check.ok && check.reason !== "Over budget") {
        updateStatusUI(check.reason);
        return;
      }
      pushUndoSnapshot();
      unit.col = tile.col;
      unit.row = tile.row;
      pendingMove = null;
      updateSolarOutputUI();
      updateBatteryStorageUI();
      updateShiftHUD();
      updateStatusUI(`Moved unit to (${tile.col}, ${tile.row}).`);
      drawFarmBoard(activeLevel);
      return;
    }

    const check = validatePlacement(tile.col, tile.row, selectedTool, activeLevel);
    if (!check.ok) {
      lastRejection = check.reason;
      hoverTile = tile;
      playSfx("blocked");
      updateStatusUI(check.reason);
      drawFarmBoard(activeLevel);
      return;
    }

    pushUndoSnapshot();
    const cost = EQUIPMENT_COSTS[selectedTool] || 0;
    if (!activeLevel.isFreeBuild) {
      budgetRemaining -= cost;
    }
    placedEquipment.push({
      type: selectedTool,
      col: tile.col,
      row: tile.row,
      charge: selectedTool === "battery" ? 0.5 : undefined,
    });
    lastRejection = "";
    playSfx("place");
    updateBudgetUI();
    updateSolarOutputUI();
    updateBatteryStorageUI();
    updateShiftHUD();
    updateStatusUI(`Placed ${selectedTool === "panel" ? "Solar Panel" : "Battery"} at (${tile.col}, ${tile.row})`);
    drawFarmBoard(activeLevel);
  }

  function bindGameplayEvents() {
    const startBtn = document.getElementById("btn-start-shift");
    const toolbarStartBtn = document.getElementById("toolbar-start-shift");
    const restartBtn = document.getElementById("btn-restart-shift");
    const pauseBtn = document.getElementById("btn-pause");
    const resumeBtn = document.getElementById("btn-resume");
    const pauseRestartBtn = document.getElementById("btn-pause-restart");
    const pauseMenuBtn = document.getElementById("btn-pause-menu");
    const undoBtn = document.getElementById("btn-undo");

    const resultSameBtn = document.getElementById("btn-result-same");
    const resultReplayBtn = document.getElementById("btn-result-replay");
    const resultMenuBtn = document.getElementById("btn-result-menu");
    if (resultSameBtn) resultSameBtn.addEventListener("click", retrySameLayout);
    if (resultReplayBtn) resultReplayBtn.addEventListener("click", restartShift);
    if (resultMenuBtn) resultMenuBtn.addEventListener("click", showMainMenu);

    if (pauseBtn) {
      pauseBtn.addEventListener("click", () => setPaused(!shiftPaused));
    }
    if (resumeBtn) {
      resumeBtn.addEventListener("click", () => setPaused(false));
    }
    if (pauseRestartBtn) {
      pauseRestartBtn.addEventListener("click", () => {
        setPaused(false);
        restartShift();
      });
    }
    if (pauseMenuBtn) {
      pauseMenuBtn.addEventListener("click", () => {
        setPaused(false);
        showMainMenu();
      });
    }

    if (undoBtn) {
      undoBtn.addEventListener("click", undoLastAction);
    }

    document.addEventListener("keydown", (event) => {
      const gameplayScreen = document.getElementById("gameplay-screen");
      if (!gameplayScreen || gameplayScreen.hidden || !activeLevel) {
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        if (pendingMove !== null) {
          cancelPendingMove();
        } else {
          setPaused(!shiftPaused);
        }
        return;
      }

      if (shiftPaused) {
        return;
      }

      const cols = activeLevel.cols || 7;
      const rows = activeLevel.rows || 5;
      if (!cursorTile) {
        cursorTile = { col: 0, row: 0 };
      }

      if (event.key === "ArrowUp") {
        event.preventDefault();
        cursorTile.row = Math.max(0, cursorTile.row - 1);
        hoverTile = { col: cursorTile.col, row: cursorTile.row, outOfBounds: false };
        drawFarmBoard(activeLevel);
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        cursorTile.row = Math.min(rows - 1, cursorTile.row + 1);
        hoverTile = { col: cursorTile.col, row: cursorTile.row, outOfBounds: false };
        drawFarmBoard(activeLevel);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        cursorTile.col = Math.max(0, cursorTile.col - 1);
        hoverTile = { col: cursorTile.col, row: cursorTile.row, outOfBounds: false };
        drawFarmBoard(activeLevel);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        cursorTile.col = Math.min(cols - 1, cursorTile.col + 1);
        hoverTile = { col: cursorTile.col, row: cursorTile.row, outOfBounds: false };
        drawFarmBoard(activeLevel);
      } else if (event.key === "Enter" || event.key === " ") {
        if (canvas) {
          event.preventDefault();
          const rect = canvas.getBoundingClientRect();
          const { tileSize, offsetX, offsetY } = getBoardMetrics(activeLevel);
          const scaleX = rect.width / canvas.width;
          const scaleY = rect.height / canvas.height;
          const cx = rect.left + (offsetX + (cursorTile.col + 0.5) * tileSize) * scaleX;
          const cy = rect.top + (offsetY + (cursorTile.row + 0.5) * tileSize) * scaleY;
          handlePlaceAt(cx, cy);
        }
      }
    });

    if (startBtn) {
      startBtn.addEventListener("click", startShift);
    }

    if (toolbarStartBtn) {
      toolbarStartBtn.addEventListener("click", startShift);
    }

    if (restartBtn) {
      restartBtn.addEventListener("click", restartShift);
    }

    ["panel", "battery", "move", "remove", "inspect"].forEach((tool) => {
      const btn = document.getElementById(`tool-${tool}`);
      if (btn) {
        btn.addEventListener("click", () => {
          if (selectedTool === "move" && tool !== "move" && pendingMove !== null) {
            pendingMove = null;
          }
          selectedTool = tool;
          updateToolButtons();
          if (activeLevel) {
            updateStatusUI(`Tool: ${tool.charAt(0).toUpperCase() + tool.slice(1)}`);
            drawFarmBoard(activeLevel);
          }
        });
      }
    });

    if (!canvas) {
      return;
    }

    canvas.addEventListener("mousemove", (event) => {
      if (!activeLevel) {
        return;
      }
      hoverTile = clientToTile(event.clientX, event.clientY, activeLevel);
      if (hoverTile && !hoverTile.outOfBounds) {
        const check = validatePlacement(hoverTile.col, hoverTile.row, selectedTool, activeLevel);
        if (!check.ok && check.reason) {
          updateStatusUI(check.reason);
        } else if (!lastRejection) {
          updateStatusUI(`${activeLevel.name} — Ready to place`);
        }
      }
      drawFarmBoard(activeLevel);
    });

    canvas.addEventListener("mouseleave", () => {
      hoverTile = null;
      if (activeLevel) {
        drawFarmBoard(activeLevel);
      }
    });

    canvas.addEventListener("click", (event) => {
      handlePlaceAt(event.clientX, event.clientY);
    });

    canvas.addEventListener(
      "touchstart",
      (event) => {
        if (!activeLevel || !event.touches.length) {
          return;
        }
        event.preventDefault();
        const touch = event.touches[0];
        hoverTile = clientToTile(touch.clientX, touch.clientY, activeLevel);
        handlePlaceAt(touch.clientX, touch.clientY);
      },
      { passive: false }
    );
  }

  let introTimerId = null;

  function hideLevelIntro() {
    if (introTimerId !== null) {
      window.clearInterval(introTimerId);
      introTimerId = null;
    }
    const overlay = document.getElementById("level-intro-overlay");
    if (overlay) {
      overlay.hidden = true;
    }
  }

  function showLevelIntro(level) {
    hideLevelIntro();
    const overlay = document.getElementById("level-intro-overlay");
    const numEl = document.getElementById("intro-level-num");
    const nameEl = document.getElementById("intro-level-name");
    const tipEl = document.getElementById("intro-level-tip");
    const fillEl = document.getElementById("intro-progress-fill");

    if (!overlay || !level) {
      return;
    }

    const idx = window.SOLAR_FARM_LEVELS
      ? window.SOLAR_FARM_LEVELS.campaign.findIndex((l) => l.id === level.id)
      : -1;
    if (numEl) {
      numEl.textContent = level.isFreeBuild ? "Practice" : `Level ${idx >= 0 ? idx + 1 : 1}`;
    }
    if (nameEl) {
      nameEl.textContent = level.name;
    }
    if (tipEl) {
      tipEl.textContent = level.hint || level.subtitle || "Place panels and batteries to meet demand.";
    }
    if (fillEl) {
      fillEl.style.width = "0%";
    }

    overlay.hidden = false;
    let pct = 0;
    introTimerId = window.setInterval(() => {
      pct += 10;
      if (fillEl) {
        fillEl.style.width = `${Math.min(100, pct)}%`;
      }
      if (pct >= 100) {
        hideLevelIntro();
      }
    }, 140);
  }

  function openGameplay(level, withIntro) {
    stopShiftLoop();
    hideLevelIntro();
    hideResultOverlay();
    demandMetSeconds = 0;
    peakDemandKw = 0;
    supplyHistory = [];
    demandHistory = [];
    activeLevel = level;
    placedEquipment = Array.isArray(level.initialEquipment)
      ? level.initialEquipment.map((item) => Object.assign({}, item))
      : [];
    budgetRemaining = level.isFreeBuild ? Infinity : typeof level.budget === "number" ? level.budget : 500;
    hoverTile = null;
    lastRejection = "";
    pendingMove = null;
    undoStack = [];
    shiftEnded = false;
    shiftResult = null;
    timeRemaining = typeof level.duration === "number" ? level.duration : DEFAULT_SHIFT_SECONDS;
    score = 0;
    blackoutRisk = 0;
    demandKw = typeof level.baseDemand === "number" ? level.baseDemand : DEFAULT_DEMAND_KW;

    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const levelSelectScreen = document.getElementById("level-select-screen");
    if (mainMenu) {
      mainMenu.hidden = true;
      mainMenu.classList.remove("screen-active");
    }
    if (levelSelectScreen) {
      levelSelectScreen.hidden = true;
      levelSelectScreen.classList.remove("screen-active");
    }
    if (gameplayScreen) {
      gameplayScreen.hidden = false;
      gameplayScreen.classList.add("screen-active");
    }

    const hintEl = document.getElementById("hud-hint");
    if (hintEl) {
      hintEl.textContent =
        level.hint || "Hint: Place panels on sunny grass and link batteries beside panels, lines, or the station.";
    }

    updateToolButtons();
    updateBudgetUI();
    updateSolarOutputUI();
    updateBatteryStorageUI();
    updateShiftHUD();
    renderSchedule(level);
    updateStatusUI(`${level.name} — Press Start to begin shift`);
    drawFarmBoard(level);
    if (withIntro) {
      showLevelIntro(level);
    }
  }

  function drawPlaceholderGrid() {
    if (window.SOLAR_FARM_LEVELS && window.SOLAR_FARM_LEVELS.campaign[0]) {
      drawFarmBoard(window.SOLAR_FARM_LEVELS.campaign[0]);
    }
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

  function drawFarmPreview(level) {
    const previewCanvas = document.getElementById("preview-canvas");
    if (!previewCanvas) {
      return;
    }
    const targetLevel =
      level || (window.SOLAR_FARM_LEVELS && window.SOLAR_FARM_LEVELS.campaign[0]);
    if (!targetLevel) {
      return;
    }

    const headerEl = document.querySelector(".preview-header");
    if (headerEl) {
      headerEl.textContent = targetLevel.farmTitle || targetLevel.name || "Farm Preview";
    }

    const pctx = previewCanvas.getContext("2d");
    pctx.imageSmoothingEnabled = false;

    const cols = targetLevel.cols || 7;
    const rows = targetLevel.rows || 5;
    const tileSize = Math.floor(Math.min(previewCanvas.width / cols, previewCanvas.height / rows));
    const offsetX = Math.floor((previewCanvas.width - cols * tileSize) / 2);
    const offsetY = Math.floor((previewCanvas.height - rows * tileSize) / 2);

    pctx.fillStyle = "#5c8549";
    pctx.fillRect(0, 0, previewCanvas.width, previewCanvas.height);

    const shadeSet = getTileSet(targetLevel.shadeTiles);
    const roadSet = getTileSet(targetLevel.road);
    const treeSet = getTileSet(targetLevel.trees);
    const rockSet = getTileSet(targetLevel.rocks);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = offsetX + c * tileSize;
        const y = offsetY + r * tileSize;
        const key = `${c},${r}`;
        if (roadSet.has(key)) {
          drawRoadTile(pctx, x, y, tileSize);
        } else if (shadeSet.has(key)) {
          pctx.fillStyle = (r + c) % 2 === 0 ? "#4c6b45" : "#44613e";
          pctx.fillRect(x, y, tileSize, tileSize);
        } else {
          pctx.fillStyle = (r + c) % 2 === 0 ? "#88b86a" : "#7cab5f";
          pctx.fillRect(x, y, tileSize, tileSize);
          pctx.fillStyle = "#9ec97e";
          pctx.fillRect(x + 4, y + 6, 3, 3);
          pctx.fillRect(x + tileSize - 8, y + tileSize - 8, 3, 3);
        }
        pctx.strokeStyle = "rgba(31, 58, 46, 0.22)";
        pctx.lineWidth = 1;
        pctx.strokeRect(x + 0.5, y + 0.5, tileSize - 1, tileSize - 1);
      }
    }

    drawPowerLines(pctx, targetLevel.powerLines, tileSize, offsetX, offsetY);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = offsetX + c * tileSize;
        const y = offsetY + r * tileSize;
        const key = `${c},${r}`;
        if (treeSet.has(key)) drawPixelTree(pctx, x, y, tileSize);
        if (rockSet.has(key)) drawPixelRock(pctx, x, y, tileSize);
      }
    }

    if (targetLevel.powerStation) {
      const [sc, sr] = targetLevel.powerStation;
      drawPowerStation(pctx, offsetX + sc * tileSize, offsetY + sr * tileSize, tileSize);
    }

    const previewItems = Array.isArray(targetLevel.previewEquipment)
      ? targetLevel.previewEquipment
      : [];
    previewItems.forEach((item) => {
      const x = offsetX + item.col * tileSize;
      const y = offsetY + item.row * tileSize;
      if (item.type === "panel") {
        drawSolarPanel(pctx, x, y, tileSize);
      } else if (item.type === "battery") {
        drawBattery(pctx, x, y, tileSize, item.charge);
      }
    });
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
        if (window.SOLAR_FARM_LEVELS) {
          openGameplay(window.SOLAR_FARM_LEVELS.campaign[0], true);
        }
      });
    }

    if (btnContinue) {
      btnContinue.addEventListener("click", () => {
        if (!window.SOLAR_FARM_LEVELS) {
          return;
        }
        const campaign = window.SOLAR_FARM_LEVELS.campaign;
        const target =
          campaign.find((l) => l.id === saveData.lastLevelId) ||
          campaign.find((l) => !saveData.completedLevels.includes(l.id)) ||
          campaign[0];
        openGameplay(target, true);
      });
    }

    const btnCampaignMenu = document.getElementById("btn-campaign-menu");
    if (btnCampaignMenu) {
      btnCampaignMenu.addEventListener("click", showMainMenu);
    }

    if (btnLevelSelect) {
      btnLevelSelect.addEventListener("click", showLevelSelect);
    }

    const btnLevelSelectBack = document.getElementById("btn-level-select-back");
    if (btnLevelSelectBack) {
      btnLevelSelectBack.addEventListener("click", showMainMenu);
    }

    if (btnFreeBuild) {
      btnFreeBuild.addEventListener("click", () => {
        if (window.SOLAR_FARM_LEVELS) {
          openGameplay(window.SOLAR_FARM_LEVELS.freeBuild);
        }
      });
    }

    if (btnHowToPlay) {
      btnHowToPlay.addEventListener("click", showHowToPlay);
    }

    const btnHowToPlayBack = document.getElementById("btn-how-to-play-back");
    if (btnHowToPlayBack) {
      btnHowToPlayBack.addEventListener("click", showMainMenu);
    }

    if (btnBackMenu) {
      btnBackMenu.addEventListener("click", showMainMenu);
    }
  }

  function getLevelStatus(level) {
    if (!level) {
      return "Locked";
    }
    if (Array.isArray(saveData.completedLevels) && saveData.completedLevels.includes(level.id)) {
      return "Cleared";
    }
    if (
      level.requiresLevelId &&
      (!Array.isArray(saveData.completedLevels) || !saveData.completedLevels.includes(level.requiresLevelId))
    ) {
      return "Locked";
    }
    return "Available";
  }

  function renderLevelSelectPreview(canvasEl, level) {
    if (!canvasEl || !level) {
      return;
    }
    const pctx = canvasEl.getContext("2d");
    pctx.imageSmoothingEnabled = false;
    const cols = level.cols || 7;
    const rows = level.rows || 5;
    const s = Math.floor(Math.min(canvasEl.width / cols, canvasEl.height / rows));
    const ox = Math.floor((canvasEl.width - cols * s) / 2);
    const oy = Math.floor((canvasEl.height - rows * s) / 2);

    pctx.fillStyle = "#5c8549";
    pctx.fillRect(0, 0, canvasEl.width, canvasEl.height);

    const shadeSet = getTileSet(level.shadeTiles);
    const roadSet = getTileSet(level.road);
    const treeSet = getTileSet(level.trees);
    const rockSet = getTileSet(level.rocks);

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = ox + c * s;
        const y = oy + r * s;
        const key = `${c},${r}`;
        if (roadSet.has(key)) {
          pctx.fillStyle = "#d2be96";
        } else if (shadeSet.has(key)) {
          pctx.fillStyle = "#4c6b45";
        } else {
          pctx.fillStyle = (r + c) % 2 === 0 ? "#88b86a" : "#7cab5f";
        }
        pctx.fillRect(x, y, s, s);

        if (treeSet.has(key)) {
          pctx.fillStyle = "#2f6a3b";
          pctx.fillRect(x + 4, y + 3, s - 8, s - 6);
        }
        if (rockSet.has(key)) {
          pctx.fillStyle = "#7a827a";
          pctx.fillRect(x + 5, y + 5, s - 10, s - 8);
        }
      }
    }

    if (level.powerStation) {
      const [sc, sr] = level.powerStation;
      pctx.fillStyle = "#e2b13c";
      pctx.fillRect(ox + sc * s + 2, oy + sr * s + 2, s - 4, s - 4);
      pctx.strokeStyle = "#1f3a2e";
      pctx.lineWidth = 2;
      pctx.strokeRect(ox + sc * s + 2, oy + sr * s + 2, s - 4, s - 4);
    }
  }

  function showLevelSelect() {
    stopShiftLoop();
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const levelSelectScreen = document.getElementById("level-select-screen");
    const gridEl = document.getElementById("level-cards-grid");

    if (loadingScreen) loadingScreen.hidden = true;
    if (mainMenu) mainMenu.hidden = true;
    if (gameplayScreen) gameplayScreen.hidden = true;
    if (levelSelectScreen) levelSelectScreen.hidden = false;

    if (!gridEl || !window.SOLAR_FARM_LEVELS) {
      return;
    }

    gridEl.innerHTML = "";
    window.SOLAR_FARM_LEVELS.campaign.forEach((level) => {
      const status = getLevelStatus(level);
      const isLocked = status === "Locked";
      const bestScore =
        saveData.bestScores && typeof saveData.bestScores[level.id] === "number"
          ? saveData.bestScores[level.id]
          : null;

      const card = document.createElement("article");
      card.className = `level-card${isLocked ? " locked" : ""}`;

      const preview = document.createElement("canvas");
      preview.className = "level-card-canvas";
      preview.width = 168;
      preview.height = 120;
      renderLevelSelectPreview(preview, level);

      const head = document.createElement("div");
      head.className = "level-card-head";
      const title = document.createElement("h2");
      title.className = "level-card-title";
      title.textContent = level.name;
      const badge = document.createElement("span");
      badge.className = `level-status-badge badge-${status.toLowerCase()}`;
      badge.textContent = status;
      head.appendChild(title);
      head.appendChild(badge);

      const desc = document.createElement("p");
      desc.className = "level-card-desc";
      desc.textContent = level.subtitle || "";

      const scoreEl = document.createElement("div");
      scoreEl.className = "level-card-score";
      scoreEl.textContent = bestScore !== null ? `Best Score: ${bestScore}` : "Best Score: —";

      const actionBtn = document.createElement("button");
      actionBtn.className = isLocked ? "btn btn-secondary" : "btn btn-primary";
      actionBtn.type = "button";
      actionBtn.disabled = isLocked;
      actionBtn.textContent = isLocked ? "Locked" : status === "Cleared" ? "Replay" : "Play";
      if (!isLocked) {
        actionBtn.addEventListener("click", () => openGameplay(level, true));
      }

      card.appendChild(preview);
      card.appendChild(head);
      card.appendChild(desc);
      card.appendChild(scoreEl);
      card.appendChild(actionBtn);
      gridEl.appendChild(card);
    });
  }

  function showCampaignComplete() {
    stopShiftLoop();
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const levelSelectScreen = document.getElementById("level-select-screen");
    const howToPlayScreen = document.getElementById("how-to-play-screen");
    const campaignScreen = document.getElementById("campaign-complete-screen");
    const gridEl = document.getElementById("campaign-summary-grid");

    if (loadingScreen) loadingScreen.hidden = true;
    if (mainMenu) mainMenu.hidden = true;
    if (gameplayScreen) gameplayScreen.hidden = true;
    if (levelSelectScreen) levelSelectScreen.hidden = true;
    if (howToPlayScreen) howToPlayScreen.hidden = true;
    if (campaignScreen) campaignScreen.hidden = false;

    if (!gridEl || !window.SOLAR_FARM_LEVELS) return;
    gridEl.innerHTML = "";
    window.SOLAR_FARM_LEVELS.campaign.forEach((level) => {
      const best =
        saveData.bestScores && typeof saveData.bestScores[level.id] === "number"
          ? saveData.bestScores[level.id]
          : 0;
      const card = document.createElement("article");
      card.className = "level-card";

      const title = document.createElement("h2");
      title.className = "level-card-title";
      title.textContent = level.name;

      const scoreEl = document.createElement("div");
      scoreEl.className = "level-card-score";
      scoreEl.textContent = `Best Score: ${best}`;

      const replayBtn = document.createElement("button");
      replayBtn.className = "btn btn-primary";
      replayBtn.type = "button";
      replayBtn.textContent = "Replay";
      replayBtn.addEventListener("click", () => openGameplay(level, true));

      card.appendChild(title);
      card.appendChild(scoreEl);
      card.appendChild(replayBtn);
      gridEl.appendChild(card);
    });
  }

  function showHowToPlay() {
    stopShiftLoop();
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const levelSelectScreen = document.getElementById("level-select-screen");
    const howToPlayScreen = document.getElementById("how-to-play-screen");

    if (loadingScreen) loadingScreen.hidden = true;
    if (mainMenu) mainMenu.hidden = true;
    if (gameplayScreen) gameplayScreen.hidden = true;
    if (levelSelectScreen) levelSelectScreen.hidden = true;
    if (howToPlayScreen) howToPlayScreen.hidden = false;
  }

  let audioCtx = null;

  function playSfx(type) {
    if (saveData.soundEnabled === false) {
      return;
    }
    try {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtor) return;
      if (!audioCtx) {
        audioCtx = new AudioCtor();
      }
      if (audioCtx.state === "suspended") {
        audioCtx.resume().catch(() => {});
      }
      const now = audioCtx.currentTime;
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);

      if (type === "place") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(520, now);
        osc.frequency.exponentialRampToValueAtTime(760, now + 0.08);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
        osc.start(now);
        osc.stop(now + 0.1);
      } else if (type === "blocked") {
        osc.type = "square";
        osc.frequency.setValueAtTime(190, now);
        osc.frequency.linearRampToValueAtTime(130, now + 0.1);
        gain.gain.setValueAtTime(0.05, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
        osc.start(now);
        osc.stop(now + 0.12);
      } else if (type === "win") {
        osc.type = "triangle";
        osc.frequency.setValueAtTime(440, now);
        osc.frequency.setValueAtTime(554, now + 0.09);
        osc.frequency.setValueAtTime(659, now + 0.18);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
        osc.start(now);
        osc.stop(now + 0.35);
      } else if (type === "loss") {
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(240, now);
        osc.frequency.linearRampToValueAtTime(110, now + 0.28);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
        osc.start(now);
        osc.stop(now + 0.31);
      }
    } catch (_err) {
      // Ignore audio errors when blocked by browser autoplay policy
    }
  }

  function showMainMenu() {
    stopShiftLoop();
    const loadingScreen = document.getElementById("loading-screen");
    const mainMenu = document.getElementById("main-menu");
    const gameplayScreen = document.getElementById("gameplay-screen");
    const levelSelectScreen = document.getElementById("level-select-screen");
    const howToPlayScreen = document.getElementById("how-to-play-screen");
    const campaignScreen = document.getElementById("campaign-complete-screen");
    const btnContinue = document.getElementById("btn-continue");

    if (campaignScreen) {
      campaignScreen.hidden = true;
      campaignScreen.classList.remove("screen-active");
    }

    if (howToPlayScreen) {
      howToPlayScreen.hidden = true;
      howToPlayScreen.classList.remove("screen-active");
    }

    if (loadingScreen) {
      loadingScreen.hidden = true;
      loadingScreen.classList.remove("screen-active");
    }
    if (gameplayScreen) {
      gameplayScreen.hidden = true;
      gameplayScreen.classList.remove("screen-active");
    }
    if (levelSelectScreen) {
      levelSelectScreen.hidden = true;
      levelSelectScreen.classList.remove("screen-active");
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
      { progress: 25, label: "Loading farm…", action: () => { } },
      { progress: 55, label: "Loading farm…", action: () => { saveData = loadSavedData(); } },
      { progress: 85, label: "Loading farm…", action: () => { drawPlaceholderGrid(); } },
      { progress: 100, label: "Loading farm…", action: () => { } },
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
    calculatePanelOutput: (col, row, level) => calculatePanelOutput(col, row, level || activeLevel),
    calculateTotalSolarOutput: (level) => calculateTotalSolarOutput(level || activeLevel),
    isBatteryLinked: (col, row, level) => isBatteryLinked(col, row, level || activeLevel),
    getTotalStoredKwh: (level) => getTotalStoredKwh(level || activeLevel),
    updateBatteries: (netPowerKw, dtHours, level) => updateBatteries(netPowerKw, dtHours, level || activeLevel),
    getShiftState: () => ({ shiftRunning, shiftEnded, shiftResult, timeRemaining, score, blackoutRisk, demandKw }),
    startShift,
    restartShift,
  };

  bindMainMenuEvents();
  bindGameplayEvents();
  runLoadingSequence();
})();
