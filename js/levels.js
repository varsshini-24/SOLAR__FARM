(function () {
  "use strict";

  const LEVELS = [
    {
      id: "first-light",
      name: "First Light",
      farmTitle: "Sunny Meadow",
      subtitle: "Tutorial: place two sunny panels, link one battery, and ride out the 12 → 28 → 14 kW demand wave.",
      hint: "Tutorial: Place 2 sunny panels, connect 1 battery beside a panel/line/station, then press Start.",
      cols: 7,
      rows: 5,
      tileSize: 96,
      duration: 45,
      budget: 350,
      baseDemand: 12,
      demandSchedule: [
        { fromSec: 0, toSec: 15, demandKw: 12 },
        { fromSec: 15, toSec: 30, demandKw: 28 },
        { fromSec: 30, toSec: 45, demandKw: 14 },
      ],
      shadeTiles: [
        [0, 0],
        [1, 0],
        [0, 1],
        [1, 1],
      ],
      trees: [
        [0, 0],
        [6, 0],
        [6, 4],
      ],
      rocks: [
        [1, 0],
        [5, 4],
      ],
      road: [
        [3, 2],
        [3, 3],
      ],
      powerStation: [3, 4],
      powerLines: [
        { from: [3, 4], to: [3, 3] },
        { from: [3, 4], to: [2, 4] },
        { from: [3, 4], to: [4, 4] },
      ],
      previewEquipment: [
        { type: "panel", col: 2, row: 1 },
        { type: "panel", col: 4, row: 1 },
        { type: "battery", col: 2, row: 4, charge: 0.75 },
      ],
      initialEquipment: [],
    },
    {
      id: "cloud-crossing",
      name: "Cloud Crossing",
      farmTitle: "Cloud Fields",
      subtitle: "Store surplus energy before drifting clouds dim the grid.",
      hint: "Spread panels across rows so cloud bands never cover your whole farm at once.",
      requiresLevelId: "first-light",
      cols: 7,
      rows: 5,
      tileSize: 96,
      duration: 55,
      budget: 700,
      baseDemand: 18,
      demandSchedule: [
        { fromSec: 0, toSec: 18, demandKw: 18 },
        { fromSec: 18, toSec: 36, demandKw: 34 },
        { fromSec: 36, toSec: 55, demandKw: 20 },
      ],
      cloudSchedule: [
        { warnSec: 8, fromSec: 12, toSec: 22, row: 1, height: 1, direction: 1, width: 3 },
        { warnSec: 24, fromSec: 28, toSec: 38, row: 2, height: 1, direction: -1, width: 3 },
        { warnSec: 40, fromSec: 44, toSec: 52, row: 0, height: 2, direction: 1, width: 2 },
      ],
      shadeTiles: [
        [0, 0],
        [0, 4],
      ],
      trees: [
        [0, 0],
        [0, 4],
      ],
      rocks: [
        [1, 0],
        [1, 4],
      ],
      road: [
        [6, 0],
        [6, 1],
        [6, 2],
        [6, 3],
      ],
      powerStation: [5, 4],
      powerLines: [
        { from: [5, 4], to: [5, 3] },
        { from: [5, 4], to: [4, 4] },
      ],
      previewEquipment: [
        { type: "panel", col: 2, row: 1 },
        { type: "panel", col: 4, row: 1 },
        { type: "panel", col: 2, row: 3 },
        { type: "panel", col: 4, row: 3 },
        { type: "battery", col: 4, row: 4, charge: 0.7 },
      ],
      initialEquipment: [],
    },
    {
      id: "evening-rush",
      name: "Evening Rush",
      farmTitle: "Sunset Farm",
      subtitle: "Carry stored power through fading sunlight and two peak demand surges.",
      hint: "Charge batteries during the bright opening surplus to survive both evening demand peaks.",
      requiresLevelId: "cloud-crossing",
      cols: 7,
      rows: 5,
      tileSize: 96,
      duration: 60,
      budget: 850,
      baseDemand: 14,
      demandSchedule: [
        { fromSec: 0, toSec: 18, demandKw: 14 },
        { fromSec: 18, toSec: 30, demandKw: 36 },
        { fromSec: 30, toSec: 42, demandKw: 20 },
        { fromSec: 42, toSec: 54, demandKw: 34 },
        { fromSec: 54, toSec: 60, demandKw: 16 },
      ],
      sunlightSchedule: [
        { fromSec: 0, toSec: 20, factor: 1.0 },
        { fromSec: 20, toSec: 38, factor: 0.72 },
        { fromSec: 38, toSec: 52, factor: 0.42 },
        { fromSec: 52, toSec: 60, factor: 0.2 },
      ],
      shadeTiles: [
        [0, 0],
        [6, 0],
      ],
      trees: [
        [0, 0],
        [6, 0],
        [6, 4],
      ],
      rocks: [
        [0, 4],
      ],
      road: [
        [5, 1],
        [5, 2],
        [5, 3],
        [4, 3],
      ],
      powerStation: [1, 4],
      powerLines: [
        { from: [1, 4], to: [1, 3] },
        { from: [1, 4], to: [2, 4] },
        { from: [2, 4], to: [3, 4] },
      ],
      previewEquipment: [
        { type: "panel", col: 2, row: 1 },
        { type: "panel", col: 3, row: 1 },
        { type: "panel", col: 4, row: 1 },
        { type: "battery", col: 2, row: 4, charge: 0.92 },
        { type: "battery", col: 3, row: 4, charge: 0.88 },
      ],
      initialEquipment: [],
    },
  ];

  const FREE_BUILD_LEVEL = Object.assign({}, LEVELS[0], {
    id: "free-build",
    name: "Free Build",
    subtitle: "Practice board using First Light terrain.",
    budget: Infinity,
    isFreeBuild: true,
  });

  window.SOLAR_FARM_LEVELS = {
    campaign: LEVELS,
    freeBuild: FREE_BUILD_LEVEL,
  };
})();
