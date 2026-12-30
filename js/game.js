(function () {
  "use strict";

  const canvas = document.getElementById("game-canvas");
  if (!canvas) {
    return;
  }

  const ctx = canvas.getContext("2d");
  ctx.imageSmoothingEnabled = false;

  const TILE_SIZE = 64;
  const COLS = Math.floor(canvas.width / TILE_SIZE);
  const ROWS = Math.floor(canvas.height / TILE_SIZE);

  function drawPlaceholderGrid() {
    for (let row = 0; row < ROWS; row++) {
      for (let col = 0; col < COLS; col++) {
        const isAlt = (row + col) % 2 === 0;
        ctx.fillStyle = isAlt ? "#82ad68" : "#77a25f";
        ctx.fillRect(col * TILE_SIZE, row * TILE_SIZE, TILE_SIZE, TILE_SIZE);

        ctx.strokeStyle = "rgba(31, 58, 46, 0.22)";
        ctx.lineWidth = 1;
        ctx.strokeRect(col * TILE_SIZE + 0.5, row * TILE_SIZE + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
      }
    }

    // Minimal centered label confirming canvas setup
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

  function init() {
    drawPlaceholderGrid();

    const statusText = document.getElementById("status-text");
    if (statusText && window.SOLAR_FARM_LEVELS) {
      statusText.textContent = `Ready — ${window.SOLAR_FARM_LEVELS.campaign.length} campaign levels loaded`;
    }
  }

  init();
})();
