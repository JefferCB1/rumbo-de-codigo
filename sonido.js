// Sonido del juego, hecho por código: no usa archivos de audio.
// Los tonos tienen energía entre 250 y 3000 Hz para que se oigan en los parlantes de un portátil o un celular.

export function crearSonido(c) {
  const sal = c.createGain(), lim = c.createDynamicsCompressor();
  sal.gain.value = .9; lim.threshold.value = -12; lim.ratio.value = 10; sal.connect(lim).connect(c.destination);
  const nivel = (v, a = sal) => { const g = c.createGain(); g.gain.value = v; g.connect(a); return g; };
  const filtro = (tipo, f, q, a) => { const n = c.createBiquadFilter(); n.type = tipo; n.frequency.value = f; n.Q.value = q; n.connect(a); return n; };
  const osc = (tipo, f, a) => { const o = c.createOscillator(); o.type = tipo; o.frequency.value = f; o.connect(a); return o; };

  // ---------- ruido rosa de 6 s que se repite sin corte ----------
  const n = c.sampleRate * 6, x = c.sampleRate >> 1, ruido = c.createBuffer(2, n, c.sampleRate);
  for (let k = 0; k < 2; k++) {
    const r = new Float32Array(n + x), d = ruido.getChannelData(k); let p = 0, q = 0, s = 0;
    for (let i = 0; i < r.length; i++) { const w = Math.random() * 2 - 1; p = .99765 * p + w * .099046; q = .963 * q + w * .2965164; s = .57 * s + w * 1.0526913; r[i] = (p + q + s + w * .1848) * .11; }
    for (let i = 0; i < n; i++) d[i] = i < x ? r[i] * Math.sqrt(i / x) + r[n + i] * Math.sqrt(1 - i / x) : r[i];
  }
  const soplo = a => { const s = c.createBufferSource(); s.buffer = ruido; s.loop = true; s.connect(a); return s; };

  // ---------- mar: fondo grave y olas que van y vienen ----------
  const olas = nivel(.3), mar = soplo(filtro('lowpass', 450, .5, nivel(.38))); mar.connect(filtro('bandpass', 1000, .45, olas));
  const vaiven = [[.11, .1], [.067, .07]].map(([f, v]) => osc('sine', f, nivel(v, olas.gain))); mar.start(); vaiven.forEach(o => o.start());

  // ---------- motor: un zumbido eléctrico que sube con la velocidad ----------
  const motor = nivel(0), m1 = osc('sawtooth', 90, filtro('lowpass', 900, .8, motor)), m2 = osc('triangle', 181, motor); m1.start(); m2.start();

  // ---------- tonos ----------
  function nota(f, t, dur, vol, { tipo = 'sine', hasta = f, a = sal } = {}) {
    const g = c.createGain(), o = osc(tipo, f, g); g.connect(a); o.frequency.setValueAtTime(f, t); if (hasta !== f) o.frequency.exponentialRampToValueAtTime(hasta, t + dur);
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + dur); o.start(t); o.stop(t + dur + .02);
  }
  function estatica(t, dur, vol) { const g = c.createGain(), s = soplo(filtro('bandpass', 2300, .9, g)); g.connect(sal); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.start(t, Math.random() * 5); s.stop(t + dur); }

  return {
    c,
    mover(vel, fuerza) { // cada cuadro: velocidad del barco en m/s y fuerza del mar
      const v = Math.min(Math.abs(vel), 30) / 13, t = c.currentTime;
      motor.gain.setTargetAtTime(Math.min(.05, v * .038), t, .18); m1.frequency.setTargetAtTime(90 + v * 55, t, .2); m2.frequency.setTargetAtTime(181 + v * 110, t, .2);
      olas.gain.setTargetAtTime(.15 + fuerza * .1 + Math.min(1.5, v) * .1, t, .4);
    },
    campana(i) { const t = c.currentTime, f = 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][i % 8] / 12); [1, 2.01, 2.76, 3.9].forEach((k, j) => nota(f * k, t, 1.9 / (j + 1), .26 / (j + 1))); },
    radio(quien) {
      const t = c.currentTime + .04; estatica(c.currentTime, .16, .3);
      if (quien === 'urraca') for (let i = 0; i < 3; i++) for (const d of [1, 1.06]) nota(1150 * d, t + i * .15, .12, .24, { tipo: 'sawtooth', hasta: 560 * d }); // graznido
      else (quien === 'faro' ? [660, 880, 990] : [520, 520]).forEach((f, i) => nota(f, t + i * .13, .2, .4, { tipo: 'triangle' }));
      estatica(t + .46, .1, .2);
    },
    error() { const t = c.currentTime; nota(311, t, .25, .45, { tipo: 'triangle' }); nota(233, t + .18, .55, .5, { tipo: 'triangle' }); },
    victoria(grande) { const t = c.currentTime + .45; (grande ? [392, 494, 587, 784, 988, 1175] : [392, 494, 587, 784]).forEach((f, i, l) => { const fin = i === l.length - 1; nota(f, t + i * .12, fin ? 1.4 : .3, .17, { tipo: 'triangle' }); if (fin) nota(f / 2, t + i * .12, 1.6, .15); }); },
  };
}
