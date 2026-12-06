// Tuning for Starlight Atlas: one place holds every number the rules play by,
// so a balance pass touches this file and nothing else.
export const STEP = 1 / 60;
export const BEST_KEY = 'starlight-atlas-best-chart';

// The sector: a square of space, the star at its centre.
export const WORLD = { size: 6400, half: 3200 };
export const STAR = { radius: 230, flareRadius: 560, flareEvery: 75, flareWarn: 8, flareLength: 10 };

// The survey ship Kestrel.
export const SHIP = {
  radius: 14,
  accel: 210,
  boostMul: 1.65,
  maxSpeed: 305,
  drag: 0.09,
  brakeDrag: 1.6,
  turnSmoothing: 10,
  fuelMax: 100,
  thrustBurn: 1.45,
  boostBurn: 2.9,
  hullMax: 100,
};

// How a site is read, scanned and surveyed.
export const SITE = {
  scanRange: 720,
  scanCooldown: 2.5,
  scanFuel: 1,
  surveyRange: 78,
  surveySpeed: 55,
  surveySeconds: 4,
  dockRange: 46,
  dockSpeed: 55,
};

// The economy: ore sells, fuel and repairs cost credits.
export const ECONOMY = {
  orePrice: 2,
  fuelPrice: 1,
  repairPrice: 0.5,
  startCredits: 40,
  startFuel: 100,
};

// Damage and the clock.
export const HAZARD = { asteroidHit: 7, flareDrain: 6, rockScoopSpeed: 90, rockScoopRange: 48 };
export const SOL_SECONDS = 60;
export const SURVEY_TARGETS = 11;

// Scoring at mission complete.
export const SCORE = { perData: 10, perOre: 3, perCredit: 2, perSecondLeft: 2, parSeconds: 900 };

// The camera: how far ahead of the ship it looks, and how fast it catches up.
export const CAMERA = { lookahead: 26, smoothing: 4.5 };

// Viewport the game lays itself out for; the canvas scales to the window.
export const VIEW = { width: 1280, height: 720 };
