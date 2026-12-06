// The screenshot scenes behind ?shot=start|play|discovery|end. Each one plays the
// real rules forward from a fresh sector, steered by the same autopilot a player
// gets from click-to-fly, so every frame is what a short game really looks like
// and the same seed always gives the same frame.
import { STEP } from './config.js';
import {
  EVENT_COMPLETE, EVENT_OVER, EVENT_SURVEYED, autopilotControl, nextGoal,
  scanNearest, standoffPoint, stepWorld,
} from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const SAMPLE = STEP;

/** One autopilot step toward the current goal, scanning when a site is in range. */
function autoStep(state) {
  const goal = nextGoal(state);
  if (!goal) return 0;
  state.waypoint = goal.kind === 'station'
    ? { x: goal.x, y: goal.y }
    : standoffPoint(state, goal);
  const control = autopilotControl(state);
  const events = stepWorld(state, control, SAMPLE);
  if (goal.kind !== 'station' && !goal.scanned) scanNearest(state);
  return events;
}

/** Set `world` to the named scene and return the screen to draw over it. */
export function stageShot(name, world) {
  const state = world.state;
  world.reset();
  if (name === 'play') {
    // Fly out and scan: 24 seconds toward the nearest planet, ending mid-thrust.
    for (let t = 0; t < 24; t += SAMPLE) {
      const goal = nextGoal(state);
      if (!goal) break;
      state.waypoint = standoffPoint(state, goal);
      const events = stepWorld(state, autopilotControl(state), SAMPLE);
      if (goal.kind !== 'station' && !goal.scanned) scanNearest(state);
      if (events & EVENT_OVER) break;
    }
    // A fresh scan at the end, so the ring is visible in the frame.
    scanNearest(state);
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'discovery') {
    // Fly to the nearest planet and survey it to the moment it lands.
    for (let t = 0; t < 180; t += SAMPLE) {
      const events = autoStep(state);
      if (events & EVENT_SURVEYED) break;
      if (events & EVENT_OVER) break;
    }
    return { screen: SCREEN_PLAY, best: 0 };
  }
  if (name === 'end') {
    // The whole mission: survey every site, refuelling on the way.
    for (let t = 0; t < 900; t += SAMPLE) {
      const events = autoStep(state);
      if (events & EVENT_COMPLETE) break;
      if (events & EVENT_OVER) break;
    }
    return { screen: state.over ? SCREEN_OVER : SCREEN_PLAY, best: 100 };
  }
  // start: a few seconds of the live sector behind the title.
  for (let t = 0; t < 5; t += SAMPLE) stepWorld(state, null, SAMPLE);
  return { screen: SCREEN_TITLE, best: 0 };
}

/** Headless full-mission check: play the whole game and report how it went. */
export function autoplayMission(world) {
  const state = world.state;
  world.reset();
  let events = 0;
  let steps = 0;
  for (let t = 0; t < 900; t += SAMPLE) {
    events = autoStep(state);
    steps += 1;
    if (events & (EVENT_COMPLETE | EVENT_OVER)) break;
  }
  return {
    complete: state.over === 'complete',
    over: state.over,
    seconds: Math.round(state.time),
    surveyed: state.surveyedCount,
    fuel: Math.round(state.ship.fuel),
    hull: Math.round(state.ship.hull),
    ore: state.ship.ore,
    data: state.ship.data,
    credits: Math.round(state.ship.credits),
    score: state.score,
    steps,
    log: state.log.map((e) => e.text),
  };
}

/** Trace the mission in 5 s slices: where the ship is, what it wants, how fast. */
export function traceMission(world, seconds = 120) {
  const state = world.state;
  world.reset();
  const trace = [];
  let steps = 0;
  for (let t = 0; t < seconds; t += SAMPLE) {
    const events = autoStep(state);
    steps += 1;
    if (steps % 300 === 0 || events & (EVENT_COMPLETE | EVENT_OVER)) {
      const goal = nextGoal(state);
      trace.push({
        t: Math.round(state.time),
        x: Math.round(state.ship.x),
        y: Math.round(state.ship.y),
        speed: Math.round(Math.hypot(state.ship.vx, state.ship.vy)),
        fuel: Math.round(state.ship.fuel),
        hull: Math.round(state.ship.hull),
        goal: goal ? goal.name : null,
        wp: state.waypoint ? `${Math.round(state.waypoint.x)},${Math.round(state.waypoint.y)}` : null,
        surveyed: state.surveyedCount,
        docked: Boolean(state.ship.docked),
        over: state.over,
      });
    }
    if (events & (EVENT_COMPLETE | EVENT_OVER)) break;
  }
  return trace;
}
