(function () {
  "use strict";

  const LEVELS = [
    {
      id: "first-light",
      name: "First Light",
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
        [0, 3],
        [1, 3],
        [2, 3],
        [3, 3],
        [4, 3],
        [5, 3],
        [6, 3],
      ],
      powerStation: [3, 4],
      powerLines: [
        { from: [3, 4], to: [3, 3] },
        { from: [3, 3], to: [2, 2] },
        { from: [3, 3], to: [4, 2] },
        { from: [3, 3], to: [5, 2] },
      ],
      initialEquipment: [],
    },
    {
      id: "cloud-crossing",
      name: "Cloud Crossing",
      subtitle: "Store surplus energy before drifting clouds dim the grid.",
      cols: 7,
      rows: 5,
      tileSize: 96,
    },
    {
      id: "evening-rush",
      name: "Evening Rush",
      subtitle: "Carry stored power through peak dusk demand.",
      cols: 7,
      rows: 5,
      tileSize: 96,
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
