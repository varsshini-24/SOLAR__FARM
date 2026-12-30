(function () {
  "use strict";

  const LEVELS = [
    {
      id: "first-light",
      name: "First Light",
      subtitle: "Learn to balance sunny generation and steady demand.",
      cols: 12,
      rows: 7,
      tileSize: 64,
    },
    {
      id: "cloud-crossing",
      name: "Cloud Crossing",
      subtitle: "Store surplus energy before drifting clouds dim the grid.",
      cols: 12,
      rows: 7,
      tileSize: 64,
    },
    {
      id: "evening-rush",
      name: "Evening Rush",
      subtitle: "Carry stored power through peak dusk demand.",
      cols: 12,
      rows: 7,
      tileSize: 64,
    },
  ];

  const FREE_BUILD_LEVEL = Object.assign({}, LEVELS[0], {
    id: "free-build",
    name: "Free Build",
    subtitle: "Practice board using First Light terrain.",
    isFreeBuild: true,
  });

  window.SOLAR_FARM_LEVELS = {
    campaign: LEVELS,
    freeBuild: FREE_BUILD_LEVEL,
  };
})();
