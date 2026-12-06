// All sound is synthesized with WebAudio — no audio files, nothing fetched.
// A quiet drone under everything, a hum while thrusting, and short voices for
// scan pings, discoveries, docks, hits and the flare alarm.
export function createAudio() {
  let ctx = null;
  let master = null;
  let thrustGain = null;
  let droneNodes = null;
  let muted = false;
  let thrustOn = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // Thrust: looped noise through a low-pass, gain follows the throttle.
      const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 320;
      thrustGain = ctx.createGain();
      thrustGain.gain.value = 0;
      noise.connect(filter);
      filter.connect(thrustGain);
      thrustGain.connect(master);
      noise.start();
      // Ambient drone: two detuned sines, barely there.
      droneNodes = [];
      for (const freq of [55, 55.7, 110.3]) {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.value = freq;
        const g = ctx.createGain();
        g.gain.value = 0.018;
        osc.connect(g);
        g.connect(master);
        osc.start();
        droneNodes.push(osc);
      }
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function tone(freq, dur, type, vol, when = 0, slideTo = null) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    },
    setThrust(on, boost) {
      thrustOn = on;
      if (!ctx || !thrustGain) return;
      const target = muted || !on ? 0 : boost ? 0.16 : 0.09;
      thrustGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
    },
    scan() {
      tone(1180, 0.5, 'sine', 0.16, 0, 620);
      tone(1560, 0.35, 'sine', 0.08, 0.08, 900);
    },
    discovery() {
      tone(523, 0.35, 'triangle', 0.2);
      tone(659, 0.35, 'triangle', 0.2, 0.09);
      tone(784, 0.5, 'triangle', 0.22, 0.18);
      tone(1046, 0.6, 'sine', 0.12, 0.27);
    },
    dock() {
      tone(392, 0.3, 'triangle', 0.16);
      tone(523, 0.45, 'triangle', 0.16, 0.1);
    },
    hit() {
      tone(140, 0.25, 'sawtooth', 0.2, 0, 60);
      tone(90, 0.3, 'square', 0.1, 0, 45);
    },
    flare() {
      tone(220, 0.7, 'sawtooth', 0.1, 0, 440);
      tone(220, 0.7, 'sawtooth', 0.1, 0.8, 440);
    },
    complete() {
      [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.6, 'triangle', 0.18, i * 0.12));
    },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.setTargetAtTime(muted ? 0 : 0.5, ctx.currentTime, 0.05);
      if (muted && thrustGain) thrustGain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
      return muted;
    },
    isMuted() {
      return muted;
    },
    isThrusting() {
      return thrustOn;
    },
  };
}
