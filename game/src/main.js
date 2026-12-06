// Boot and the one loop: input is read every frame, the world advances in fixed
// 1/60 s steps, and the renderer paints what is there. The game moves between
// four screens: title, play, paused and game over.
//
// ?seed=N fixes the sector. ?shot=start|play|discovery|end (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?autoplay=1 plays the whole mission with
// the autopilot and reports the result on window.__autoplayDone.
import { BEST_KEY, STEP, VIEW, WORLD } from './config.js';
import {
  EVENT_COMPLETE, EVENT_DOCKED, EVENT_FLARE, EVENT_HIT, EVENT_OVER, EVENT_SURVEYED,
  autopilotControl, createWorld, scanNearest, standoffPoint, stepWorld,
} from './world.js';
import {
  ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, ACTION_RESTART, ACTION_SCAN,
  createInput,
} from './input.js';
import { createAudio } from './audio.js';
import {
  SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, createRenderer,
} from './render.js';
import { autoplayMission, stageShot, traceMission } from './shots.js';

/** The longest frame the loop catches up on; a longer stall is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autoplay = params.get('autoplay') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

/** For headless checks: the live state, the screen, and the mission result. */
window.__atlas = { state: world.state, screen: SCREEN_TITLE, seed };

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off: the best chart then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  window.__atlas.screen = scene.screen;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runAutoplay() {
  const result = autoplayMission(world);
  window.__autoplayDone = result;
  window.__atlas.screen = SCREEN_OVER;
  renderer.draw(world.state, SCREEN_OVER, 100);
  window.__shotReady = true;
}

function runTrace() {
  const seconds = Number.parseInt(params.get('trace') ?? '120', 10) || 120;
  window.__traceDone = traceMission(world, seconds);
  window.__shotReady = true;
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    window.__atlas.state = world.state;
    accumulator = 0;
    screen = SCREEN_PLAY;
    audio.unlock();
    announce('Playing. Chart all 11 sites. Watch your fuel.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    const chart = Math.round((world.state.surveyedCount / 11) * 100);
    if (chart > best) {
      best = chart;
      saveBest(best);
    }
    if (world.state.over === 'complete') audio.complete();
    announce(world.state.over === 'complete'
      ? `Sector charted. Score ${world.state.score}.`
      : `Mission over. Charted ${world.state.surveyedCount} of 11 sites.`);
  }

  // Click: a site becomes the target (fly to its standoff point and survey it);
  // anywhere else sets a waypoint the autopilot flies to.
  function handleClick() {
    const click = input.takeClick();
    if (!click || screen !== SCREEN_PLAY) return;
    const cam = world.state.camera;
    const wx = cam.x + (click.x * VIEW.width - VIEW.width / 2);
    const wy = cam.y + (click.y * VIEW.height - VIEW.height / 2);
    let site = null;
    let bestD = 130;
    for (const s of world.state.sector.sites) {
      const d = Math.hypot(wx - s.x, wy - s.y) - s.radius;
      if (d < bestD) {
        bestD = d;
        site = s;
      }
    }
    if (site) {
      world.state.target = site;
      world.state.waypoint = standoffPoint(world.state, site);
      announce(`Course set for ${site.name}.`);
    } else {
      world.state.target = null;
      world.state.waypoint = { x: Math.max(-WORLD.half, Math.min(WORLD.half, wx)), y: Math.max(-WORLD.half, Math.min(WORLD.half, wy)) };
    }
    audio.unlock();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      const muted = audio.toggleMute();
      announce(muted ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_RESTART && (screen === SCREEN_PLAY || screen === SCREEN_PAUSED || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      startGame();
      return;
    }
    if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
    if (actions & ACTION_SCAN && screen === SCREEN_PLAY) {
      if (scanNearest(world.state)) audio.scan();
    }
  }

  function control() {
    // Click-to-fly autopilot runs until the player thrusts by hand.
    const keys = input.direction();
    if (keys.x !== 0 || keys.y !== 0 || keys.brake) {
      world.state.waypoint = null;
      world.state.target = null;
      return keys;
    }
    if (world.state.waypoint) return autopilotControl(world.state);
    return { x: 0, y: 0, boost: false, brake: false };
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      stepWorld(world.state, null, STEP);
      return;
    }
    const events = stepWorld(world.state, control(), STEP);
    if (events & EVENT_SURVEYED) audio.discovery();
    if (events & EVENT_DOCKED) audio.dock();
    if (events & EVENT_HIT) audio.hit();
    if (events & EVENT_FLARE) audio.flare();
    if (events & EVENT_COMPLETE) announce('Sector charted. Mission complete.');
    if (events & EVENT_OVER) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClick();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    audio.setThrust(world.state.ship.thrusting, world.state.ship.boosting);
    window.__atlas.screen = screen;
    renderer.draw(world.state, screen, best);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Starlight Atlas. Press Enter or click to launch.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else if (autoplay) runAutoplay();
else if (params.get('trace')) runTrace();
else runGame();
