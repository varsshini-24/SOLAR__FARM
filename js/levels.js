(function () {
  "use strict";

  const LEVELS = [
    {
      id: "first-light",
      name: "First Light",
      subtitle: "Learn to balance sunny generation and steady demand.",
      cols: 7,
      rows: 5,
      tileSize: 96,
      budget: 500,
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
      initialEquipment: [
        { type: "panel", col: 2, row: 1 },
        { type: "panel", col: 4, row: 1 },
        { type: "battery", col: 2, row: 2, charge: 0.72 },
        { type: "battery", col: 4, row: 2, charge: 0.45 },
      ],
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
