// The sector and everything that happens in it: the star, the planets, the
// stations and the anomalies worth reaching, the ship and its fuel, hull and
// cargo, and the log of what was found. One fixed step advances it all.
import {
  CAMERA, ECONOMY, HAZARD, SHIP, SITE, SOL_SECONDS, STAR, STEP, SURVEY_TARGETS, WORLD,
} from './config.js';
import { createRandom } from './random.js';

export const EVENT_SURVEYED = 1;
export const EVENT_DOCKED = 2;
export const EVENT_SCAN = 4;
export const EVENT_HIT = 8;
export const EVENT_FLARE = 16;
export const EVENT_OVER = 32;
export const EVENT_COMPLETE = 64;
export const EVENT_SCOOP = 128;

const PLANET_TYPES = [
  { kind: 'terran', name: 'Thessa', ore: [14, 26], data: [34, 52], sea: '#3f8f6f', land: '#7fae62', air: '#7fc4e8', radius: [46, 58] },
  { kind: 'desert', name: 'Kargol', ore: [22, 38], data: [22, 36], sea: '#c98f4e', land: '#a8763e', air: '#e8b478', radius: [42, 54] },
  { kind: 'ice', name: 'Mirell', ore: [10, 20], data: [30, 46], sea: '#bcd8e8', land: '#dceef5', air: '#9fd0e8', radius: [38, 50] },
  { kind: 'gas', name: 'Ostara', ore: [8, 16], data: [40, 58], sea: '#d8a35f', land: '#b98a4e', air: '#e8c98f', radius: [62, 74], ring: true },
  { kind: 'volcanic', name: 'Vey', ore: [28, 40], data: [26, 40], sea: '#4a2e22', land: '#8a3b22', air: '#e86a3c', radius: [40, 52] },
  { kind: 'ocean', name: 'Halcyon', ore: [6, 14], data: [44, 62], sea: '#2a6a9f', land: '#3f8f6f', air: '#8fd0e8', radius: [48, 60] },
  { kind: 'barren', name: 'Brume', ore: [18, 30], data: [18, 30], sea: '#8a7a68', land: '#6e6258', air: '#c8b8a8', radius: [36, 48] },
  { kind: 'jungle', name: 'Ixion', ore: [12, 22], data: [38, 56], sea: '#2e6a3f', land: '#4a8a3f', air: '#a8d88f', radius: [44, 56] },
];

const ANOMALIES = [
  { kind: 'derelict', name: 'Derelict KSV Meridian', data: [70, 90], blurb: 'a silent colony ship, holds open, crew gone' },
  { kind: 'signal', name: 'The Cantor Signal', data: [80, 100], blurb: 'a repeating prime-number song from deep space' },
  { kind: 'bloom', name: 'Bloom of Auralis', data: [60, 80], blurb: 'a nebula flower, blooming once a century' },
];

const STATIONS = [
  { name: 'Haven Ring', x: 420, y: 300 },
  { name: 'Farlight Depot', x: -2350, y: -1750 },
];

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

/** Build the sector for a seed: planets on spread rings, stations, anomalies, belts, nebulae. */
export function buildSector(random) {
  const planets = PLANET_TYPES.map((type, i) => {
    const ring = 760 + i * 265 + random.range(-60, 60);
    const angle = (i / PLANET_TYPES.length) * Math.PI * 2 + random.range(-0.28, 0.28);
    const radius = random.range(type.radius[0], type.radius[1]);
    const craters = [];
    const craterCount = type.kind === 'gas' ? 0 : random.int(5, 11);
    for (let c = 0; c < craterCount; c += 1) {
      const a = random.angle();
      const r = random.range(0, radius * 0.62);
      craters.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, r: random.range(2.5, radius * 0.16) });
    }
    const bands = type.kind === 'gas' ? Array.from({ length: 6 }, () => random.range(0.25, 0.9)) : [];
    return {
      id: `planet-${i}`,
      kind: 'planet',
      type: type.kind,
      name: type.name,
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring,
      radius,
      ore: random.int(type.ore[0], type.ore[1]),
      data: random.int(type.data[0], type.data[1]),
      sea: type.sea,
      land: type.land,
      air: type.air,
      ring: Boolean(type.ring),
      craters,
      bands,
      scanned: false,
      surveyed: false,
      survey: 0,
    };
  });

  const anomalies = ANOMALIES.map((a, i) => {
    const angle = random.angle();
    const ring = random.range(1900, 2750);
    return {
      id: `anomaly-${i}`,
      kind: 'anomaly',
      type: a.kind,
      name: a.name,
      blurb: a.blurb,
      x: Math.cos(angle) * ring,
      y: Math.sin(angle) * ring,
      radius: 30,
      ore: 0,
      data: random.int(a.data[0], a.data[1]),
      scanned: false,
      surveyed: false,
      survey: 0,
    };
  });

  const stations = STATIONS.map((s, i) => ({
    id: `station-${i}`,
    kind: 'station',
    type: 'station',
    name: s.name,
    x: s.x,
    y: s.y,
    radius: 52,
    ore: 0,
    data: 0,
    scanned: true,
    surveyed: true,
    survey: 1,
  }));

  // Two asteroid belts: broken rings of rock between the inner and outer planets.
  const rocks = [];
  for (let b = 0; b < 2; b += 1) {
    const beltRadius = b === 0 ? 1500 : 2450;
    const count = b === 0 ? 55 : 65;
    for (let i = 0; i < count; i += 1) {
      const a = random.angle();
      const r = beltRadius + random.range(-130, 130);
      rocks.push({
        x: Math.cos(a) * r,
        y: Math.sin(a) * r,
        radius: random.range(5, 13),
        ore: random.int(1, 3),
        spin: random.range(-0.6, 0.6),
        rot: random.angle(),
      });
    }
  }

  // Nebula clouds: soft colour fields the renderer paints behind everything.
  const nebulae = Array.from({ length: 6 }, () => ({
    x: random.range(-2600, 2600),
    y: random.range(-2600, 2600),
    radius: random.range(500, 900),
    color: random.pick(['#274b8f', '#5f2f7a', '#8f5a2a', '#2a6a6a', '#7a2f4d']),
  }));

  // Three parallax star layers, fixed in world space.
  const stars = [0.25, 0.5, 0.85].map((parallax, layer) => {
    const count = 260 - layer * 55;
    return {
      parallax,
      points: Array.from({ length: count }, () => ({
        x: random.range(-WORLD.half, WORLD.half),
        y: random.range(-WORLD.half, WORLD.half),
        r: random.range(0.6, 1.7 - layer * 0.3),
        tw: random.range(0, Math.PI * 2),
      })),
    };
  });

  return {
    planets, anomalies, stations, rocks, nebulae, stars,
    sites: [...planets, ...anomalies, ...stations],
    targets: [...planets, ...anomalies],
  };
}

/** A fresh run: ship at Haven Ring, full tanks, an empty log. */
export function createWorld(seed) {
  // The sector is rebuilt from the same seed on every reset, so a staged
  // screenshot or a restart always plays the same sector.
  const random = createRandom(seed);
  const sector = buildSector(random);
  const state = {
    time: 0,
    sol: 1,
    ship: {
      x: STATIONS[0].x + 130, y: STATIONS[0].y + 60,
      vx: 0, vy: 0, angle: -Math.PI / 2,
      fuel: ECONOMY.startFuel, hull: SHIP.hullMax,
      ore: 0, data: 0, credits: ECONOMY.startCredits,
      thrusting: false, boosting: false, braking: false,
      docked: null, departGrace: 0, hitCooldown: 0, scanCooldown: 0, surveyTarget: null,
    },
    sector,
    log: [],
    banner: null,
    bannerTime: 0,
    scan: null,
    flare: { phase: 'calm', timer: STAR.flareEvery, warn: false },
    particles: [],
    shake: 0,
    surveyedCount: 0,
    score: 0,
    over: null,
    complete: false,
    camera: { x: STATIONS[0].x + 130, y: STATIONS[0].y + 60 },
    waypoint: null,
    target: null,
  };
  return {
    state,
    reset() {
      const fresh = createWorld(seed);
      Object.assign(state, fresh.state);
    },
  };
}

function addLog(state, text, kind = 'info') {
  state.log.unshift({ sol: state.sol, time: state.time, text, kind });
  if (state.log.length > 8) state.log.length = 8;
}

function showBanner(state, title, sub) {
  state.banner = { title, sub };
  state.bannerTime = 3.2;
}

function burst(state, x, y, count, color, speed = 90) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    state.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.7 + Math.random() * 0.5, max: 1.2, color, r: 1.5 + Math.random() * 2 });
  }
}

function nearestSite(state, x, y, maxDist, kinds) {
  let best = null;
  let bestD = maxDist;
  for (const site of state.sector.sites) {
    if (kinds && !kinds.includes(site.kind)) continue;
    const d = dist(x, y, site.x, site.y) - site.radius;
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}

/**
 * One fixed step. `control` is {x, y, boost, brake} in -1..1, or null for drift.
 * Returns the events that happened, as a bitmask.
 */
export function stepWorld(state, control, dt = STEP) {
  if (state.over) return 0;
  const ship = state.ship;
  let events = 0;
  state.time += dt;
  state.sol = 1 + Math.floor(state.time / SOL_SECONDS);
  if (state.bannerTime > 0) state.bannerTime -= dt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 2.2);
  if (ship.scanCooldown > 0) ship.scanCooldown -= dt;

  // --- solar flare cycle: calm, warning, then the burn ---
  const flare = state.flare;
  flare.timer -= dt;
  if (flare.phase === 'calm' && flare.timer <= STAR.flareWarn) {
    flare.phase = 'warn';
    flare.warn = true;
    addLog(state, 'SOLAR FLARE — clear the star', 'warn');
  } else if (flare.phase === 'warn' && flare.timer <= 0) {
    flare.phase = 'burn';
    flare.timer = STAR.flareLength;
    events |= EVENT_FLARE;
  } else if (flare.phase === 'burn') {
    if (flare.timer <= 0) {
      flare.phase = 'calm';
      flare.timer = STAR.flareEvery;
      flare.warn = false;
    } else if (dist(ship.x, ship.y, 0, 0) < STAR.flareRadius) {
      ship.hull -= HAZARD.flareDrain * dt;
      if (Math.random() < dt * 6) burst(state, ship.x, ship.y, 1, '#ffb347', 40);
    }
  }

  // --- thrust, drift, fuel ---
  const docked = ship.docked;
  let tx = 0;
  let ty = 0;
  // A firm thrust departs a dock: docking never traps the ship. The departure
  // buys a short grace so the slow ship is not docked again at once.
  if (docked && control && Math.hypot(control.x, control.y) > 0.4) {
    ship.docked = null;
    ship.departGrace = 1.5;
  }
  if (ship.departGrace > 0) ship.departGrace -= dt;
  if (control && !ship.docked) {
    tx = control.x;
    ty = control.y;
  }
  const thrusting = (tx !== 0 || ty !== 0) && ship.fuel > 0;
  ship.thrusting = thrusting;
  ship.boosting = Boolean(control && control.boost) && thrusting;
  ship.braking = Boolean(control && control.brake);
  if (thrusting) {
    const mag = Math.hypot(tx, ty) || 1;
    const accel = SHIP.accel * (ship.boosting ? SHIP.boostMul : 1);
    ship.vx += (tx / mag) * accel * dt;
    ship.vy += (ty / mag) * accel * dt;
    ship.fuel -= (ship.boosting ? SHIP.boostBurn : SHIP.thrustBurn) * dt;
    if (ship.fuel < 0) ship.fuel = 0;
    ship.angle = Math.atan2(ty, tx);
    if (Math.random() < dt * 40) {
      state.particles.push({
        x: ship.x - Math.cos(ship.angle) * 16, y: ship.y - Math.sin(ship.angle) * 16,
        vx: -Math.cos(ship.angle) * 60 + (Math.random() - 0.5) * 30,
        vy: -Math.sin(ship.angle) * 60 + (Math.random() - 0.5) * 30,
        life: 0.5, max: 0.5, color: ship.boosting ? '#7fd4ff' : '#ffb347', r: 2,
      });
    }
  }
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    ship.vx = (ship.vx / speed) * SHIP.maxSpeed;
    ship.vy = (ship.vy / speed) * SHIP.maxSpeed;
  }
  const drag = ship.braking ? SHIP.brakeDrag : SHIP.drag;
  ship.vx *= Math.max(0, 1 - drag * dt);
  ship.vy *= Math.max(0, 1 - drag * dt);
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(-WORLD.half, Math.min(WORLD.half, ship.x));
  ship.y = Math.max(-WORLD.half, Math.min(WORLD.half, ship.y));

  // --- scan pulse fades ---
  if (state.scan) {
    state.scan.age += dt;
    if (state.scan.age > 1.1) state.scan = null;
  }

  // --- asteroids: scoop ore slow, bounce hard, with a short shield after a hit ---
  const nowSpeed = Math.hypot(ship.vx, ship.vy);
  if (ship.hitCooldown > 0) ship.hitCooldown -= dt;
  for (const rock of state.sector.rocks) {
    rock.rot += rock.spin * dt;
    const d = dist(ship.x, ship.y, rock.x, rock.y);
    if (d < rock.radius + SHIP.radius) {
      if (rock.ore > 0 && nowSpeed < HAZARD.rockScoopSpeed) {
        ship.ore += rock.ore;
        addLog(state, `Scooped ${rock.ore} ore from a drifting rock`, 'ore');
        rock.ore = 0;
        events |= EVENT_SCOOP;
      } else if (nowSpeed >= HAZARD.rockScoopSpeed && ship.hitCooldown <= 0) {
        ship.hull -= HAZARD.asteroidHit;
        ship.hitCooldown = 1.2;
        state.shake = 0.7;
        burst(state, ship.x, ship.y, 14, '#c8b8a8', 130);
        addLog(state, `Asteroid hit — minus ${HAZARD.asteroidHit} hull`, 'warn');
        events |= EVENT_HIT;
        // Bounce off, so a hit never sticks the ship to the rock.
        const nx = (ship.x - rock.x) / (d || 1);
        const ny = (ship.y - rock.y) / (d || 1);
        ship.vx = nx * 130;
        ship.vy = ny * 130;
        ship.x = rock.x + nx * (rock.radius + SHIP.radius + 2);
        ship.y = rock.y + ny * (rock.radius + SHIP.radius + 2);
      }
    }
  }

  // --- planets: keep out of the rock, survey when slow and close ---
  for (const site of state.sector.targets) {
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (d < site.radius + SHIP.radius) {
      const nx = (ship.x - site.x) / (d || 1);
      const ny = (ship.y - site.y) / (d || 1);
      ship.x = site.x + nx * (site.radius + SHIP.radius + 1);
      ship.y = site.y + ny * (site.radius + SHIP.radius + 1);
      const into = ship.vx * nx + ship.vy * ny;
      if (into < 0) {
        ship.vx -= into * nx * 1.6;
        ship.vy -= into * ny * 1.6;
      }
    }
  }

  // --- survey: hold still beside an unsurveyed site ---
  const near = nearestSite(state, ship.x, ship.y, SITE.surveyRange, ['planet', 'anomaly']);
  const curSpeed = Math.hypot(ship.vx, ship.vy);
  if (near && !near.surveyed && curSpeed < SITE.surveySpeed && !docked) {
    if (ship.surveyTarget !== near) ship.surveyTarget = near;
    near.survey += dt / SITE.surveySeconds;
    if (near.survey >= 1) {
      near.surveyed = true;
      near.survey = 1;
      ship.surveyTarget = null;
      state.surveyedCount += 1;
      ship.data += near.data;
      ship.ore += near.ore;
      const gain = near.ore > 0 ? `+${near.data} data, +${near.ore} ore` : `+${near.data} data`;
      addLog(state, `Surveyed ${near.name} — ${gain}`, 'find');
      showBanner(state, `DISCOVERY — ${near.name.toUpperCase()}`, near.kind === 'anomaly' ? near.blurb : `${near.data} data logged · ${near.ore} ore recovered`);
      burst(state, near.x, near.y, 26, '#8fd4ff', 160);
      events |= EVENT_SURVEYED;
      if (state.surveyedCount >= SURVEY_TARGETS) {
        state.complete = true;
        const secondsLeft = Math.max(0, 900 - state.time);
        state.score = Math.round(ship.data * 10 + ship.ore * 3 + ship.credits * 2 + secondsLeft * 2);
        events |= EVENT_COMPLETE | EVENT_OVER;
        state.over = 'complete';
      }
    }
  } else {
    ship.surveyTarget = null;
  }

  // --- stations: dock slow, refuel and repair on credits, sell ore ---
  const station = nearestSite(state, ship.x, ship.y, SITE.dockRange, ['station']);
  if (station && curSpeed < SITE.dockSpeed && ship.departGrace <= 0) {
    if (!ship.docked) {
      ship.docked = station;
      const sold = ship.ore;
      const earned = sold * ECONOMY.orePrice;
      ship.credits += earned;
      ship.ore = 0;
      // Repairs before fuel: a broke ship that spends everything on tanks
      // leaves the dock unable to survive the next belt.
      const hullNeed = SHIP.hullMax - ship.hull;
      const hullBought = Math.min(hullNeed, Math.floor(ship.credits / ECONOMY.repairPrice));
      ship.hull += hullBought;
      ship.credits -= hullBought * ECONOMY.repairPrice;
      const fuelNeed = SHIP.fuelMax - ship.fuel;
      const fuelBought = Math.min(fuelNeed, Math.floor(ship.credits / ECONOMY.fuelPrice));
      ship.fuel += fuelBought;
      ship.credits -= fuelBought * ECONOMY.fuelPrice;
      ship.credits = Math.round(ship.credits * 10) / 10;
      addLog(state, `Docked at ${station.name} — sold ${sold} ore`, 'dock');
      showBanner(state, `DOCKED — ${station.name.toUpperCase()}`, `ore sold · tanks ${Math.round(ship.fuel)}% · hull ${Math.round(ship.hull)}%`);
      events |= EVENT_DOCKED;
    }
    ship.vx *= Math.max(0, 1 - 3 * dt);
    ship.vy *= Math.max(0, 1 - 3 * dt);
  } else if (ship.docked && (curSpeed > 90 || !station)) {
    ship.docked = null;
  }

  // --- out of fuel, adrift; hull gone ---
  if (ship.fuel <= 0 && curSpeed < 12 && !ship.docked && !state.complete) {
    state.over = 'adrift';
    events |= EVENT_OVER;
  }
  if (ship.hull <= 0) {
    ship.hull = 0;
    state.over = 'hull';
    events |= EVENT_OVER;
  }

  // --- particles fade; camera follows with a look ahead ---
  for (let i = state.particles.length - 1; i >= 0; i -= 1) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
    if (p.life <= 0) state.particles.splice(i, 1);
  }
  const lookX = ship.x + ship.vx * CAMERA.lookahead * 0.06;
  const lookY = ship.y + ship.vy * CAMERA.lookahead * 0.06;
  const k = Math.min(1, CAMERA.smoothing * dt);
  state.camera.x += (lookX - state.camera.x) * k;
  state.camera.y += (lookY - state.camera.y) * k;

  return events;
}

/** Scan the nearest unsurveyed site in range: reveals its yield, logs it, costs a little fuel. */
export function scanNearest(state) {
  const ship = state.ship;
  if (ship.scanCooldown > 0 || ship.fuel <= 0) return false;
  let site = null;
  let bestD = SITE.scanRange;
  for (const s of state.sector.targets) {
    if (s.surveyed) continue;
    const d = dist(ship.x, ship.y, s.x, s.y) - s.radius;
    if (d < bestD) {
      bestD = d;
      site = s;
    }
  }
  if (!site) return false;
  ship.scanCooldown = SITE.scanCooldown;
  ship.fuel = Math.max(0, ship.fuel - SITE.scanFuel);
  site.scanned = true;
  state.scan = { x: site.x, y: site.y, radius: site.radius, age: 0 };
  const yieldText = site.ore > 0 ? `ore ${site.ore} · data ${site.data}` : `data ${site.data}`;
  addLog(state, `Scan: ${site.name} — ${yieldText}`, 'scan');
  return true;
}

/** Waypoint autopilot: thrust toward a point, brake to arrive, steer clear of the star. */
export function autopilotControl(state) {
  const ship = state.ship;
  const goal = state.waypoint;
  if (!goal) return null;
  const dx = goal.x - ship.x;
  const dy = goal.y - ship.y;
  const d = Math.hypot(dx, dy);
  const speed = Math.hypot(ship.vx, ship.vy);
  if (d < 22) {
    if (speed < 15) return { x: 0, y: 0, boost: false, brake: false };
    return { x: -ship.vx / speed, y: -ship.vy / speed, boost: false, brake: true };
  }
  // Give the star a wide berth on the way to a goal outside its glow. Goals
  // inside the glow (Haven Ring sits there) are approached straight in, or the
  // ship could never dock: the avoidance must never out-pull the goal.
  let gx = dx / d;
  let gy = dy / d;
  const starD = Math.hypot(ship.x, ship.y);
  const goalStarD = Math.hypot(goal.x, goal.y);
  const headingIn = gx * (ship.x / (starD || 1)) + gy * (ship.y / (starD || 1));
  if (starD < STAR.flareRadius + 260 && goalStarD > STAR.flareRadius + 150 && headingIn < 0.3) {
    const ox = ship.x / (starD || 1);
    const oy = ship.y / (starD || 1);
    gx = gx * 0.7 + ox * 0.6;
    gy = gy * 0.7 + oy * 0.6;
    const m = Math.hypot(gx, gy) || 1;
    gx /= m;
    gy /= m;
  }
  // Steer around nearby rocks instead of ploughing through the belts, but only
  // while moving: near a site the ship is manoeuvring, not dodging.
  if (speed > 40) {
    for (const rock of state.sector.rocks) {
      const rx = ship.x - rock.x;
      const ry = ship.y - rock.y;
      const rd = Math.hypot(rx, ry);
      if (rd < 180 && rd > 1) {
        const push = (1 - rd / 180) * 1.1;
        gx += (rx / rd) * push;
        gy += (ry / rd) * push;
      }
    }
  }
  const gm = Math.hypot(gx, gy) || 1;
  gx /= gm;
  gy /= gm;
  // Slow down on approach so the ship arrives instead of orbiting past.
  const want = Math.min(SHIP.maxSpeed, 90 + d * 0.16);
  const vx = gx * want - ship.vx;
  const vy = gy * want - ship.vy;
  const vm = Math.hypot(vx, vy) || 1;
  return { x: vx / vm, y: vy / vm, boost: d > 900 && ship.fuel > 40, brake: false };
}

/** A standoff point beside a site: close enough to survey, clear of its rock. */
export function standoffPoint(state, site) {
  const ship = state.ship;
  const dx = site.x - ship.x;
  const dy = site.y - ship.y;
  const d = Math.hypot(dx, dy) || 1;
  const stand = site.radius + 32;
  return { x: site.x - (dx / d) * stand, y: site.y - (dy / d) * stand };
}

/** The next unsurveyed site, nearest first; stations when the ship needs one. */
export function nextGoal(state) {
  const ship = state.ship;
  // Docked, the station has nothing more to offer until the ship leaves with
  // fresh ore: never name the station the ship is already docked at, or the
  // autopilot idles there forever with zero thrust.
  const needStation = !ship.docked && (ship.fuel < 45 || ship.hull < 55);
  if (needStation) {
    let best = null;
    let bestD = Infinity;
    for (const s of state.sector.stations) {
      const d = dist(ship.x, ship.y, s.x, s.y);
      if (d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }
  let best = null;
  let bestD = Infinity;
  for (const site of state.sector.targets) {
    if (site.surveyed) continue;
    const d = dist(ship.x, ship.y, site.x, site.y);
    if (d < bestD) {
      bestD = d;
      best = site;
    }
  }
  return best;
}
