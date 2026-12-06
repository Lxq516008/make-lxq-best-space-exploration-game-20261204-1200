// Everything the eye sees: the sector painted on canvas, the ship, the HUD with
// its resource figures and discovery log, the minimap, and the title, pause and
// ending screens. All art is drawn in code; the game loads no image at all.
import { SHIP, SITE, STAR, VIEW, WORLD } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const FONT = "'Segoe UI', 'Helvetica Neue', Arial, sans-serif";
const MONO = "'SF Mono', 'Cascadia Code', Consolas, monospace";

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    scale = Math.min(w / VIEW.width, h / VIEW.height) * dpr;
    offsetX = (canvas.width - VIEW.width * scale) / 2;
    offsetY = (canvas.height - VIEW.height * scale) / 2;
  }
  resize();
  window.addEventListener('resize', resize);

  function toScreen(x, y, cam) {
    return [
      offsetX + (x - cam.x + VIEW.width / 2) * scale,
      offsetY + (y - cam.y + VIEW.height / 2) * scale,
    ];
  }

  function drawBackground(state) {
    const { width, height } = canvas;
    const g = ctx.createLinearGradient(0, 0, 0, height);
    g.addColorStop(0, '#0a0e24');
    g.addColorStop(0.55, '#070a18');
    g.addColorStop(1, '#04050d');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, width, height);
    const cam = state.camera;
    const t = state.time;

    // Nebula clouds, soft and slow.
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const n of state.sector.nebulae) {
      const [sx, sy] = toScreen(n.x, n.y, cam);
      const r = n.radius * scale;
      if (sx < -r || sx > width + r || sy < -r || sy > height + r) continue;
      const ng = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
      ng.addColorStop(0, `${n.color}42`);
      ng.addColorStop(1, `${n.color}00`);
      ctx.fillStyle = ng;
      ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    }
    ctx.restore();

    // Parallax star layers.
    for (const layer of state.sector.stars) {
      for (const s of layer.points) {
        const px = s.x * layer.parallax + cam.x * (1 - layer.parallax);
        const py = s.y * layer.parallax + cam.y * (1 - layer.parallax);
        const [sx, sy] = toScreen(px, py, { x: cam.x, y: cam.y });
        if (sx < 0 || sx > width || sy < 0 || sy > height) continue;
        const tw = 0.55 + 0.45 * Math.sin(t * 1.3 + s.tw);
        ctx.globalAlpha = tw * (0.5 + layer.parallax * 0.5);
        ctx.fillStyle = '#dfe8ff';
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(0.6, s.r * scale), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStar(state) {
    const cam = state.camera;
    const [sx, sy] = toScreen(0, 0, cam);
    const r = STAR.radius * scale;
    if (sx < -r * 4 || sx > canvas.width + r * 4 || sy < -r * 4 || sy > canvas.height + r * 4) return;
    const flicker = 1 + Math.sin(state.time * 2.1) * 0.03;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = ctx.createRadialGradient(sx, sy, r * 0.4, sx, sy, r * 3.1 * flicker);
    glow.addColorStop(0, 'rgba(255, 196, 90, 0.5)');
    glow.addColorStop(0.4, 'rgba(255, 140, 60, 0.16)');
    glow.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sx - r * 3.2, sy - r * 3.2, r * 6.4, r * 6.4);
    ctx.restore();
    const body = ctx.createRadialGradient(sx - r * 0.25, sy - r * 0.25, r * 0.1, sx, sy, r);
    body.addColorStop(0, '#fff3c8');
    body.addColorStop(0.55, '#ffc85e');
    body.addColorStop(1, '#e86a1e');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    // Flare danger ring while a flare burns or warns.
    if (state.flare.phase !== 'calm') {
      const fr = STAR.flareRadius * scale;
      ctx.save();
      ctx.globalAlpha = state.flare.phase === 'warn' ? 0.25 + 0.15 * Math.sin(state.time * 6) : 0.45;
      ctx.strokeStyle = '#ff5a3c';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(sx, sy, fr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPlanet(state, p) {
    const cam = state.camera;
    const [sx, sy] = toScreen(p.x, p.y, cam);
    const r = p.radius * scale;
    if (sx < -r * 2 || sx > canvas.width + r * 2 || sy < -r * 2 || sy > canvas.height + r * 2) return;
    ctx.save();
    // Atmosphere rim.
    const air = ctx.createRadialGradient(sx, sy, r * 0.85, sx, sy, r * 1.22);
    air.addColorStop(0, `${p.air}00`);
    air.addColorStop(0.75, `${p.air}44`);
    air.addColorStop(1, `${p.air}00`);
    ctx.fillStyle = air;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 1.22, 0, Math.PI * 2);
    ctx.fill();
    // Rings for the gas giant, drawn behind the body.
    if (p.ring) {
      ctx.strokeStyle = 'rgba(232, 201, 143, 0.55)';
      ctx.lineWidth = Math.max(1, 3 * scale);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.9, r * 0.5, -0.35, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(232, 201, 143, 0.3)';
      ctx.lineWidth = Math.max(1, 7 * scale);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.65, r * 0.44, -0.35, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Body: sea, then land patches, then bands or craters.
    const body = ctx.createRadialGradient(sx - r * 0.35, sy - r * 0.35, r * 0.1, sx, sy, r);
    body.addColorStop(0, p.sea);
    body.addColorStop(1, p.land);
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.clip();
    if (p.kind === 'gas') {
      for (let i = 0; i < p.bands.length; i += 1) {
        ctx.globalAlpha = 0.35;
        ctx.fillStyle = i % 2 ? '#f2d8a0' : '#a8763e';
        const by = sy - r + (i / p.bands.length) * r * 2;
        ctx.fillRect(sx - r, by, r * 2, r * 0.32);
      }
      ctx.globalAlpha = 1;
    } else {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = p.land;
      for (const c of p.craters) {
        ctx.beginPath();
        ctx.arc(sx + c.x * scale, sy + c.y * scale, Math.max(1, c.r * scale), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    // Night side: the terminator from the star's direction.
    const sunAngle = Math.atan2(-p.y, -p.x);
    const night = ctx.createLinearGradient(
      sx + Math.cos(sunAngle) * r, sy + Math.sin(sunAngle) * r,
      sx - Math.cos(sunAngle) * r, sy - Math.sin(sunAngle) * r,
    );
    night.addColorStop(0, 'rgba(2, 4, 12, 0)');
    night.addColorStop(0.62, 'rgba(2, 4, 12, 0.12)');
    night.addColorStop(1, 'rgba(2, 4, 12, 0.62)');
    ctx.fillStyle = night;
    ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
    ctx.restore();
    if (p.ring) {
      ctx.strokeStyle = 'rgba(232, 201, 143, 0.5)';
      ctx.lineWidth = Math.max(1, 2 * scale);
      ctx.beginPath();
      ctx.ellipse(sx, sy, r * 1.9, r * 0.5, -0.35, Math.PI * 0.15, Math.PI * 0.85);
      ctx.stroke();
    }
    // Surveyed mark: a chart tick in the label block under the planet's name.
    drawSiteLabel(state, p, sx, sy, r);
  }

  function drawAnomaly(state, a) {
    const cam = state.camera;
    const [sx, sy] = toScreen(a.x, a.y, cam);
    const r = a.radius * scale;
    if (sx < -120 || sx > canvas.width + 120 || sy < -120 || sy > canvas.height + 120) return;
    const pulse = 0.5 + 0.5 * Math.sin(state.time * 2 + a.x);
    ctx.save();
    if (a.type === 'signal') {
      for (let i = 0; i < 3; i += 1) {
        const rr = r * (1.2 + ((state.time * 0.5 + i / 3) % 1) * 2.2);
        ctx.globalAlpha = 0.5 * (1 - ((state.time * 0.5 + i / 3) % 1));
        ctx.strokeStyle = '#c98fff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    } else if (a.type === 'bloom') {
      ctx.globalCompositeOperation = 'lighter';
      const bg = ctx.createRadialGradient(sx, sy, 0, sx, sy, r * 2.4);
      bg.addColorStop(0, 'rgba(255, 140, 200, 0.5)');
      bg.addColorStop(0.5, 'rgba(150, 90, 220, 0.22)');
      bg.addColorStop(1, 'rgba(150, 90, 220, 0)');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(sx, sy, r * 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    } else {
      // Derelict: a dark hull with one blinking light.
      ctx.translate(sx, sy);
      ctx.rotate(0.5 + Math.sin(state.time * 0.1) * 0.05);
      ctx.fillStyle = '#3a3f4a';
      ctx.beginPath();
      ctx.moveTo(-r * 1.1, 0);
      ctx.lineTo(r * 0.9, -r * 0.35);
      ctx.lineTo(r * 1.2, 0);
      ctx.lineTo(r * 0.9, r * 0.35);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = pulse > 0.7 ? '#ff5a5a' : '#5a2020';
      ctx.beginPath();
      ctx.arc(r * 0.5, 0, 3 * scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.save();
    }
    ctx.fillStyle = '#e8d8ff';
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(2, 4 * scale), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    drawSiteLabel(state, a, sx, sy, r);
  }

  function drawStation(state, s) {
    const cam = state.camera;
    const [sx, sy] = toScreen(s.x, s.y, cam);
    const r = s.radius * scale;
    if (sx < -r * 2 || sx > canvas.width + r * 2 || sy < -r * 2 || sy > canvas.height + r * 2) return;
    const rot = state.time * 0.25;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.strokeStyle = '#9fb4d8';
    ctx.lineWidth = Math.max(1.5, 3 * scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.stroke();
    ctx.rotate(rot);
    for (let i = 0; i < 4; i += 1) {
      const a = (i / 4) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
      ctx.stroke();
      ctx.fillStyle = '#ffd27f';
      ctx.beginPath();
      ctx.arc(Math.cos(a) * r, Math.sin(a) * r, 2.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    drawSiteLabel(state, s, sx, sy, r);
  }

  function drawSiteLabel(state, site, sx, sy, r) {
    const cam = state.camera;
    const ship = state.ship;
    const d = Math.hypot(ship.x - site.x, ship.y - site.y) - site.radius;
    ctx.font = `${Math.round(13 * scale)}px ${FONT}`;
    ctx.textAlign = 'center';
    const labelY = sy + r + 20 * scale;
    ctx.fillStyle = site.surveyed ? '#8fd4ff' : '#dfe8ff';
    ctx.fillText(site.name.toUpperCase(), sx, labelY);
    if (site.kind !== 'station' && site.surveyed) {
      ctx.fillStyle = '#8fd4ff';
      ctx.font = `bold ${Math.round(12 * scale)}px ${FONT}`;
      ctx.fillText('✓ CHARTED', sx, labelY + 16 * scale);
    } else if (site.kind !== 'station' && site.scanned && !site.surveyed) {
      ctx.fillStyle = '#ffd27f';
      ctx.font = `${Math.round(12 * scale)}px ${MONO}`;
      ctx.fillText(site.ore > 0 ? `ORE ${site.ore} · DATA ${site.data}` : `DATA ${site.data}`, sx, labelY + 16 * scale);
    }
    if (site.kind !== 'station' && !site.scanned && d < 900) {
      ctx.fillStyle = 'rgba(223, 232, 255, 0.55)';
      ctx.font = `${Math.round(12 * scale)}px ${FONT}`;
      ctx.fillText('unscanned — press E in range', sx, labelY + 16 * scale);
    }
    if (state.ship.surveyTarget === site) {
      const w = 90 * scale;
      const y = sy - r - 26 * scale;
      ctx.fillStyle = 'rgba(10, 16, 32, 0.7)';
      roundRect(ctx, sx - w / 2, y - 9 * scale, w, 12 * scale, 6 * scale);
      ctx.fill();
      ctx.fillStyle = '#8fd4ff';
      roundRect(ctx, sx - w / 2 + 2, y - 7 * scale, (w - 4) * clamp(site.survey, 0, 1), 8 * scale, 4 * scale);
      ctx.fill();
      ctx.fillStyle = '#dfe8ff';
      ctx.font = `${Math.round(11 * scale)}px ${FONT}`;
      ctx.fillText('SURVEYING…', sx, y - 14 * scale);
    }
  }

  function drawShip(state) {
    const cam = state.camera;
    const ship = state.ship;
    const [sx, sy] = toScreen(ship.x, ship.y, cam);
    ctx.save();
    ctx.translate(sx, sy);
    if (state.shake > 0) {
      ctx.translate((Math.random() - 0.5) * state.shake * 8, (Math.random() - 0.5) * state.shake * 8);
    }
    ctx.rotate(ship.angle);
    const s = scale;
    // Engine flame while thrusting.
    if (ship.thrusting) {
      const fl = (14 + Math.random() * 10) * s;
      const fg = ctx.createLinearGradient(-14 * s, 0, -14 * s - fl, 0);
      fg.addColorStop(0, 'rgba(255, 200, 90, 0.95)');
      fg.addColorStop(1, 'rgba(255, 120, 40, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(-13 * s, -4 * s);
      ctx.lineTo(-13 * s - fl, 0);
      ctx.lineTo(-13 * s, 4 * s);
      ctx.closePath();
      ctx.fill();
    }
    // Hull: a survey dart, pale against the dark.
    const hg = ctx.createLinearGradient(0, -8 * s, 0, 8 * s);
    hg.addColorStop(0, '#e8eef8');
    hg.addColorStop(0.5, '#9fb4d8');
    hg.addColorStop(1, '#5a6a8a');
    ctx.fillStyle = hg;
    ctx.beginPath();
    ctx.moveTo(18 * s, 0);
    ctx.lineTo(-10 * s, -9 * s);
    ctx.lineTo(-14 * s, -4 * s);
    ctx.lineTo(-14 * s, 4 * s);
    ctx.lineTo(-10 * s, 9 * s);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#2a3550';
    ctx.lineWidth = 1;
    ctx.stroke();
    // Cockpit and survey dish.
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.arc(6 * s, 0, 3.2 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7fd4ff';
    ctx.lineWidth = 1.2 * s;
    ctx.beginPath();
    ctx.arc(-4 * s, 0, 5 * s, -0.9, 0.9);
    ctx.stroke();
    ctx.restore();
    // Shield shimmer for a moment after a hit.
    if (ship.hitCooldown > 0) {
      ctx.save();
      ctx.globalAlpha = clamp(ship.hitCooldown / 1.2, 0, 1) * 0.6;
      ctx.strokeStyle = '#8fd4ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sx, sy, 26 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Scan pulse.
    if (state.scan) {
      const age = state.scan.age / 1.1;
      const [tx, ty] = toScreen(state.scan.x, state.scan.y, cam);
      ctx.save();
      ctx.globalAlpha = 1 - age;
      ctx.strokeStyle = '#8fd4ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, (state.scan.radius + age * 260) * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    // Autopilot line to the waypoint or target.
    const goal = state.waypoint;
    if (goal) {
      const [gx, gy] = toScreen(goal.x, goal.y, cam);
      ctx.save();
      ctx.strokeStyle = 'rgba(143, 212, 255, 0.5)';
      ctx.setLineDash([6 * scale, 6 * scale]);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(gx, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.strokeStyle = '#8fd4ff';
      ctx.beginPath();
      ctx.arc(gx, gy, 8 * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawParticles(state) {
    const cam = state.camera;
    for (const p of state.particles) {
      const [sx, sy] = toScreen(p.x, p.y, cam);
      ctx.globalAlpha = clamp(p.life / p.max, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(sx, sy, Math.max(0.8, p.r * scale), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function bar(x, y, w, h, frac, color, bg = 'rgba(255,255,255,0.12)') {
    ctx.fillStyle = bg;
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fill();
    ctx.fillStyle = color;
    roundRect(ctx, x, y, w * clamp(frac, 0, 1), h, h / 2);
    ctx.fill();
  }

  function drawHud(state, screen) {
    const ship = state.ship;
    const W = VIEW.width;
    const H = VIEW.height;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(offsetX / scale, offsetY / scale);
    // Top bar.
    ctx.fillStyle = 'rgba(6, 10, 24, 0.94)';
    ctx.fillRect(0, 0, W, 46);
    ctx.fillStyle = '#8fa8d8';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('STARLIGHT ATLAS', 16, 20);
    ctx.fillStyle = '#5a6a8a';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('SECTOR “THE PALE REACH”', 16, 36);
    // Fuel and hull gauges.
    ctx.fillStyle = '#dfe8ff';
    ctx.font = `bold 12px ${MONO}`;
    ctx.textAlign = 'left';
    ctx.fillText('FUEL', 250, 19);
    bar(292, 10, 130, 10, ship.fuel / 100, ship.fuel < 25 ? '#ff6a4a' : '#ffb347');
    ctx.fillText(`${Math.round(ship.fuel)}%`, 428, 19);
    ctx.fillText('HULL', 250, 38);
    bar(292, 29, 130, 10, ship.hull / 100, ship.hull < 35 ? '#ff6a4a' : '#7fd4a8');
    ctx.fillText(`${Math.round(ship.hull)}%`, 428, 38);
    // Resource figures.
    const res = [
      ['ORE', ship.ore, '#ffd27f'],
      ['DATA', ship.data, '#8fd4ff'],
      ['CREDITS', Math.round(ship.credits), '#d8b4ff'],
      ['CHART', `${Math.round((state.surveyedCount / 11) * 100)}%`, '#8fd4a8'],
    ];
    let rx = 500;
    for (const [label, value, color] of res) {
      ctx.fillStyle = '#8fa8d8';
      ctx.font = `11px ${FONT}`;
      ctx.fillText(label, rx, 19);
      ctx.fillStyle = color;
      ctx.font = `bold 16px ${MONO}`;
      ctx.fillText(String(value), rx, 37);
      rx += label === 'CREDITS' ? 110 : 90;
    }
    // Mission clock.
    ctx.textAlign = 'right';
    ctx.fillStyle = '#dfe8ff';
    ctx.font = `bold 15px ${MONO}`;
    ctx.fillText(`SOL ${state.sol}`, W - 16, 20);
    const mm = Math.floor(state.time / 60);
    const ss = Math.floor(state.time % 60);
    ctx.fillStyle = '#8fa8d8';
    ctx.font = `12px ${MONO}`;
    ctx.fillText(`${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`, W - 16, 36);
    // Flare warning.
    if (state.flare.phase === 'warn') {
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ff6a4a';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('⚠ SOLAR FLARE INCOMING — CLEAR THE STAR ⚠', W / 2, 66);
    }
    // Discovery log, right side.
    const logX = W - 316;
    const logY = 58;
    ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
    roundRect(ctx, logX, logY, 300, 196, 10);
    ctx.fill();
    ctx.fillStyle = '#8fa8d8';
    ctx.font = `bold 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('DISCOVERY LOG', logX + 12, logY + 18);
    ctx.font = `12px ${FONT}`;
    let ly = logY + 38;
    for (const entry of state.log) {
      const color = entry.kind === 'warn' ? '#ff9a7a' : entry.kind === 'find' ? '#8fd4ff' : entry.kind === 'ore' ? '#ffd27f' : entry.kind === 'dock' ? '#d8b4ff' : '#c8d4e8';
      ctx.fillStyle = color;
      const line = `SOL ${entry.sol} — ${entry.text}`;
      ctx.fillText(line.length > 44 ? `${line.slice(0, 43)}…` : line, logX + 12, ly);
      ly += 19;
    }
    if (state.log.length === 0) {
      ctx.fillStyle = '#5a6a8a';
      ctx.fillText('Nothing found yet. Fly out and scan.', logX + 12, ly);
    }
    // Objective line under the log.
    ctx.fillStyle = '#8fa8d8';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(`CHART ${state.surveyedCount} / 11 SITES — ${11 - state.surveyedCount} TO GO`, logX + 12, logY + 186);
    drawMinimap(state);
    // Hints, bottom centre.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(223, 232, 255, 0.75)';
    ctx.font = `12px ${FONT}`;
    const hint = state.ship.docked
      ? 'Docked — thrust to depart · ore sold · tanks filled'
      : 'WASD / arrows thrust · SHIFT boost · SPACE brake · E scan · CLICK set course · P pause · M sound';
    ctx.fillText(hint, W / 2, H - 12);
    // Discovery banner.
    if (state.banner && state.bannerTime > 0) {
      const a = clamp(state.bannerTime, 0, 1);
      ctx.globalAlpha = Math.min(1, a * 2);
      ctx.fillStyle = 'rgba(10, 22, 44, 0.95)';
      roundRect(ctx, W / 2 - 220, 76, 440, 64, 12);
      ctx.fill();
      ctx.strokeStyle = '#8fd4ff';
      ctx.lineWidth = 1.5;
      roundRect(ctx, W / 2 - 220, 76, 440, 64, 12);
      ctx.stroke();
      ctx.fillStyle = '#d6ecff';
      ctx.font = `bold 18px ${FONT}`;
      ctx.fillText(state.banner.title, W / 2, 102);
      ctx.fillStyle = '#e8f2ff';
      ctx.font = `13px ${FONT}`;
      ctx.fillText(state.banner.sub, W / 2, 124);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawMinimap(state) {
    const W = VIEW.width;
    const H = VIEW.height;
    const size = 132;
    const x0 = 16;
    const y0 = H - size - 34;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(offsetX / scale, offsetY / scale);
    ctx.fillStyle = 'rgba(6, 10, 24, 0.88)';
    roundRect(ctx, x0 - 6, y0 - 6, size + 12, size + 12, 10);
    ctx.fill();
    const k = size / WORLD.size;
    const mx = (wx) => x0 + (wx + WORLD.half) * k;
    const my = (wy) => y0 + (wy + WORLD.half) * k;
    ctx.fillStyle = '#ffc85e';
    ctx.beginPath();
    ctx.arc(mx(0), my(0), 4, 0, Math.PI * 2);
    ctx.fill();
    for (const site of state.sector.sites) {
      ctx.fillStyle = site.kind === 'station' ? '#d8b4ff' : site.surveyed ? '#8fd4ff' : site.kind === 'anomaly' ? '#c98fff' : '#ffd27f';
      ctx.beginPath();
      ctx.arc(mx(site.x), my(site.y), site.kind === 'station' ? 3.5 : 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffffff';
    ctx.save();
    ctx.translate(mx(state.ship.x), my(state.ship.y));
    ctx.rotate(state.ship.angle);
    ctx.beginPath();
    ctx.moveTo(6, 0);
    ctx.lineTo(-4, -4);
    ctx.lineTo(-4, 4);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#8fa8d8';
    ctx.font = `10px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('SECTOR MAP', x0, y0 + size + 18);
    ctx.restore();
  }

  function overlayPanel(title, lines, accent) {
    const W = VIEW.width;
    const H = VIEW.height;
    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(offsetX / scale, offsetY / scale);
    ctx.fillStyle = 'rgba(4, 6, 16, 0.62)';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(8, 12, 28, 0.97)';
    roundRect(ctx, W / 2 - 300, H / 2 - 190, 600, 380, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.5;
    roundRect(ctx, W / 2 - 300, H / 2 - 190, 600, 380, 16);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = accent;
    ctx.font = `bold 36px ${FONT}`;
    ctx.fillText(title, W / 2, H / 2 - 128);
    let y = H / 2 - 84;
    ctx.fillStyle = '#dfe8ff';
    ctx.font = `15px ${FONT}`;
    for (const line of lines) {
      ctx.fillText(line, W / 2, y);
      y += 26;
    }
    ctx.restore();
  }

  function drawTitle(state, best) {
    overlayPanel('STARLIGHT ATLAS', [
      'You are the survey ship Kestrel, charting the unmapped sector',
      '“The Pale Reach”. Scan planets, hold still to survey them,',
      'mind your fuel — and clear the star when a flare comes.',
      '',
      'Chart all 11 sites to complete the mission.',
      best > 0 ? `Best chart so far: ${best}%` : 'No sector charted yet — the Reach is waiting.',
      '',
      'CLICK or press ENTER to launch',
    ], '#8fd4ff');
  }

  function drawPaused() {
    overlayPanel('PAUSED', [
      'The Kestrel holds position. The Reach waits.',
      '',
      'P or ENTER to resume · R to restart the sector',
    ], '#ffd27f');
  }

  function drawOver(state, best) {
    const ship = state.ship;
    if (state.over === 'complete') {
      overlayPanel('SECTOR CHARTED', [
        `All 11 sites surveyed in SOL ${state.sol} — ${Math.floor(state.time / 60)}:${String(Math.floor(state.time % 60)).padStart(2, '0')}`,
        `Data ${ship.data} · Ore ${ship.ore} · Credits ${Math.round(ship.credits)}`,
        `MISSION SCORE: ${state.score}`,
        best > 0 ? `Best chart: ${best}%` : '',
        '',
        'ENTER to fly the sector again',
      ], '#8fd4a8');
    } else if (state.over === 'adrift') {
      overlayPanel('ADRIFT', [
        'Fuel spent, engines cold. The Kestrel drifts in the dark,',
        'its charts half-finished — a rescue tug is on its way.',
        `Charted ${state.surveyedCount} of 11 sites · Data ${ship.data}`,
        '',
        'ENTER to try the sector again',
      ], '#ff6a4a');
    } else {
      overlayPanel('HULL LOST', [
        'The Kestrel broke apart — too many hard knocks in the belts',
        'and the flare. The survey drones carry the charts home.',
        `Charted ${state.surveyedCount} of 11 sites · Data ${ship.data}`,
        '',
        'ENTER to try the sector again',
      ], '#ff6a4a');
    }
  }

  function draw(state, screen, best) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    drawBackground(state);
    drawStar(state);
    for (const rock of state.sector.rocks) {
      const [sx, sy] = toScreen(rock.x, rock.y, state.camera);
      const r = rock.radius * scale;
      if (sx < -r || sx > canvas.width + r || sy < -r || sy > canvas.height + r) continue;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rock.rot);
      ctx.fillStyle = rock.ore > 0 ? '#8a7a68' : '#5a5148';
      ctx.beginPath();
      ctx.moveTo(-r, -r * 0.4);
      ctx.lineTo(-r * 0.3, -r);
      ctx.lineTo(r * 0.7, -r * 0.5);
      ctx.lineTo(r, r * 0.4);
      ctx.lineTo(r * 0.2, r);
      ctx.lineTo(-r * 0.7, r * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    for (const p of state.sector.planets) drawPlanet(state, p);
    for (const a of state.sector.anomalies) drawAnomaly(state, a);
    for (const s of state.sector.stations) drawStation(state, s);
    drawShip(state);
    drawParticles(state);
    if (screen !== SCREEN_TITLE) drawHud(state, screen);
    if (screen === SCREEN_TITLE) drawTitle(state, best);
    else if (screen === SCREEN_PAUSED) drawPaused();
    else if (screen === SCREEN_OVER) drawOver(state, best);
  }

  return { draw, resize };
}
