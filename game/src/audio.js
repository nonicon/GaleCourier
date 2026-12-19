// Procedural audio: engine growl, wind rush and mission chimes, all synthesised
// with WebAudio so the game ships no sound files. Starts on first user gesture.

export function createAudio() {
  let ctx = null;
  let engineOsc = null, engineGain = null, windGain = null, windFilter = null;

  function start() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();

    // Engine: two detuned saws through a low-pass, pitch follows throttle.
    engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    engineOsc = ctx.createOscillator();
    engineOsc.type = "sawtooth";
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = "square";
    sub.frequency.value = 31;
    const subGain = ctx.createGain();
    subGain.gain.value = 0.5;
    engineOsc.connect(engineFilter);
    sub.connect(subGain).connect(engineFilter);
    engineFilter.connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    sub.start();

    // Wind: filtered noise, loudness follows airspeed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0.0;
    noise.connect(windFilter).connect(windGain).connect(ctx.destination);
    noise.start();
  }

  function update(plane, flying) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const power = flying ? plane.throttle : 0;
    engineOsc.frequency.setTargetAtTime(52 + power * 88, t, 0.08);
    engineGain.gain.setTargetAtTime(flying ? 0.028 + power * 0.05 : 0, t, 0.1);
    windGain.gain.setTargetAtTime(Math.min(0.11, plane.speed / 900), t, 0.15);
    windFilter.frequency.setTargetAtTime(420 + plane.speed * 9, t, 0.15);
  }

  function chime(notes) {
    if (!ctx) return;
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = freq;
      const t = ctx.currentTime + i * 0.11;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.12, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.45);
    });
  }

  return {
    start,
    update,
    ringChime: () => chime([880, 1318]),
    completeChime: () => chime([659, 880, 1174, 1568]),
    warnChime: () => chime([220, 196]),
  };
}
