// Reglas del juego, interfaz y bucle principal.
import { TECNICAS } from './tecnicas.js';
import { MISIONES, ISLAS } from './misiones.js';
import { sellar, textoDe } from './radio.js';
import { analizar, ejecutar, Fallo } from './lenguaje.js';

const $ = i => document.getElementById(i), esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const RAD = Math.PI / 180, lim = (v, a, b) => Math.max(a, Math.min(b, v)), num = v => typeof v === 'number' && isFinite(v);
const movil = matchMedia('(pointer:coarse)').matches || innerWidth < 700, quieto = matchMedia('(prefers-reduced-motion:reduce)').matches;
const NOMBRES = ['Alba', 'Brisa', 'Coral', 'Delta', 'Estela', 'Faro', 'Garza', 'Himalia', 'Isla', 'Júpiter', 'Kraken', 'Luna'];

// ---------- estado guardado ----------
const CLAVE = 'rumbo-de-codigo-1'; let est = { mision: 0, hechas: {}, codigos: {}, modo: 'mis', tec: 'ola', blindadas: {} };
try { Object.assign(est, JSON.parse(localStorage.getItem(CLAVE) || '{}')); } catch {}
if (MISIONES[est.ultima]) est.mision = est.ultima; if (!MISIONES[est.mision]) est.mision = 0;
// Las versiones viejas del juego solo conocen 8 misiones: en «mision» se guarda siempre una que ellas puedan abrir.
const guardar = () => { try { localStorage.setItem(CLAVE, JSON.stringify({ ...est, mision: Math.min(est.mision, 7), ultima: est.mision })); } catch {} };
const caliente = window.claude?.hot; caliente?.snapshot?.(() => est);

let M, T, listo = false; const valores = { sol: 16, mar: 1, uNiebla: 1, uDetalle: 1, uCob: 0, uTam: 1, uBloom: 1, uBlur: 1 };
const b = { x: 0, z: 0, h: 0, v: 0, y: 0, cab: 0, ali: 0, gasto: 0, giroV: 0 };
let boyas = [], rocas = [], mision = MISIONES[0], bateria = 0, rastro = [], estallido = null, tEst = 0, ganado = false;
let prog = null, accion = null, pausa = 0, conteo = 0, rapido = 1, seguidas = 0, tiempo = 0, colorBarco, reloj = null;
let mensajes = [], claveFaro = 0, guardia = null; // radio de la isla 1
let mudo = false, fijo = null, turnoTor = 0;      // tormenta: reglas sin gráficos y mar que se debe repetir
const cam = { yaw: 2.55, pitch: .2, dist: 20, h: 0 };

// ---------- escenario ----------
function limpiar() { for (const o of boyas) { M.quitar(o.m); o.et.remove(); } for (const o of rocas) M.quitar(o.m); if (guardia) { M.quitar(guardia.m); guardia.et.remove(); } boyas = []; rocas = []; guardia = null; }
// Todo lo que cambia al empezar un mar y no necesita gráficos.
function estadoInicial(def) {
  bateria = def.bateria || 0; mensajes = def.mensajes || []; claveFaro = def.clave || 0; guardia = def.guardia ? { ...def.guardia, puesto: { x: def.guardia.x, y: def.guardia.y }, engano: '' } : null;
  Object.assign(b, { x: 0, z: 0, h: 0, v: 0, gasto: 0, giroV: 0 }); rastro = [[0, 0]]; ganado = false; reloj = null;
}
const rotulo = () => { const et = document.createElement('span'); $('etiquetas').append(et); return et; };
function montar(def, sep = 6) {
  limpiar(); const L = def.boyas, cx = L.reduce((s, p) => s + p.x, 0) / (L.length + 1), cy = L.reduce((s, p) => s + p.y, 0) / (L.length + 1);
  boyas = L.map((p, i) => { const dx = p.x - cx, dy = p.y - cy, d = Math.hypot(dx, dy) || 1;
    return { ...p, i, nombre: p.nombre ?? NOMBRES[i % 12], vx: p.x + dx / d * sep, vz: -(p.y + dy / d * sep), luz: 0, on: false, m: M.nuevaBaliza(), et: rotulo() }; });
  rocas = (def.rocas || []).map(r => { const m = M.nuevaRoca(r.r); m.position.set(r.x, -r.r * .25, -r.y); m.rotation.y = r.x * 1.7; return { ...r, m }; });
  estadoInicial(def); cam.h = 0; pintarRadio(false); M.callar();
  if (guardia) Object.assign(guardia, { nombre: 'Guardia', vx: guardia.x, vz: -guardia.y, h: Math.PI / 2, v: 0, m: M.nuevoGuardia(), et: rotulo() });
}
function ambiente(o) { for (const k in o) { valores[k] = o[k]; M.ajustar(k, o[k]); } }
function cargarMision(i) {
  parar(); fijo = null; est.mision = i; mision = MISIONES[i]; guardar(); montar(mision.crea(), i === 3 ? 2 : 6);
  ambiente({ sol: mision.sol, mar: mision.mar, uNiebla: mision.niebla || 1 }); aviso(''); $('logro').hidden = true;
}

// ---------- avisos ----------
let tAv = 0;
function aviso(t, mal, dura = 0) { const a = $('aviso'); a.hidden = !t; a.textContent = t; a.classList.toggle('mal', !!mal); clearTimeout(tAv); if (dura) tAv = setTimeout(() => a.hidden = true, dura); }
function marca(l, mal) { const m = $('marca'); if (!m) return; m.hidden = !l; if (!l) return; m.style.top = 12 + (l - 1) * 24 + 'px'; m.classList.toggle('mal', !!mal);
  const c = $('cuerpo'), r = m.getBoundingClientRect(), q = c.getBoundingClientRect(); if (r.top < q.top || r.bottom > q.bottom) c.scrollTop += r.top - q.top - q.height / 3; }

// ---------- órdenes del barco ----------
const pide = (v, n) => { if (!num(v)) throw new Fallo(`${n}() necesita un número entre los paréntesis.`); return v; };
const dirX = () => Math.sin(b.h), dirZ = () => -Math.cos(b.h);
function* avanzar(m) { pide(m, 'avanzar'); let q = Math.abs(m); const s = Math.sign(m); if (q > 1000) throw new Fallo('El máximo por orden es 1000 metros.');
  yield { accion: dt => { const top = 13, vq = Math.sqrt(2 * 9 * q + 20); const v = Math.min(top, vq, Math.abs(b.v) + 8 * dt + .15); const d = Math.min(q, v * dt); b.x += dirX() * d * s; b.z += dirZ() * d * s; b.v = v * s; q -= d; b.gasto += d; revisar(); return q <= 1e-6; } }; }
function* girar(g) { pide(g, 'girar'); let q = Math.abs(g) * RAD; const s = Math.sign(g), fin = b.h + g * RAD;
  yield { accion: dt => { b.v *= .93; const w = Math.min(1.9, Math.sqrt(2 * 4 * q) + .08), d = Math.min(q, w * dt); b.h += d * s; b.giroV = w * s; q -= d; return q <= 1e-6 ? (b.h = fin, b.giroV = 0, true) : false; } }; }
function* esperar(s) { pide(s, 'esperar'); s = lim(s, 0, 30); yield { accion: dt => (s -= dt) <= 0 }; }
function* irA(o, y2) {
  const x = num(o) ? o : o?.x, y = num(o) ? y2 : o?.y; if (!num(x) || !num(y)) throw new Fallo('irA() necesita una baliza de la lista boyas() o dos números: irA(x, y).');
  const dx = x - b.x, dy = y + b.z, d = Math.hypot(dx, dy); if (d < .01) return; let g = Math.atan2(dx, dy) - b.h; g = Math.atan2(Math.sin(g), Math.cos(g)); marcarMensaje(x, y); yield* girar(g / RAD); yield* avanzar(d);
}
function distancia() { let m = 999; const rayo = (x, y, r) => { const dx = x - b.x, dy = y + b.z, a = dx * dirX() - dy * dirZ(), l = Math.abs(dx * -dirZ() + dy * -dirX()); return a > 0 && l < r ? a : null; };
  for (const o of boyas) if (!o.on) { const a = rayo(o.x, o.y, 2.5); if (a !== null && a > 1) m = Math.min(m, a); } for (const o of rocas) { const a = rayo(o.x, o.y, o.r); if (a !== null) m = Math.min(m, a - o.r); } return Math.round(m * 10) / 10; }
const cercana = () => { let k = null, m = 9; for (const o of boyas) { const d = Math.hypot(o.x - b.x, o.y + b.z); if (d < m) { m = d; k = o; } } return k; };
function encender() { const o = cercana(); if (!o) return decir('No hay ninguna baliza cerca'); if (o.no) throw new Fallo(o.porque ? o.porque : o.color ? `Encendiste ${o.nombre}, que es roja. Solo las verdes.` : `${o.nombre} tenía ${o.energia} de energía: no necesitaba carga.`); prender(o); }
function decir(t) { if (mudo) return; const s = typeof t === 'object' && t ? JSON.stringify(t) : String(t); aviso('» ' + s.slice(0, 160)); pausa = .55; }
const vista = o => ({ nombre: o.nombre, x: Math.round(o.x), y: Math.round(o.y), distancia: Math.round(Math.hypot(o.x - b.x, o.y + b.z) * 10) / 10, energia: o.energia ?? 0, color: o.color ?? 'ámbar', _: o.i });
const TONOS = { coral: [1, .25, .12], cian: [.2, .9, 1], verde: [.2, 1, .45], blanco: [1, .95, .85], violeta: [.6, .3, 1] };
const API = () => ({ ...Object.fromEntries((mision.ordenes || []).map(k => [k, RADIO[k]])), avanzar, girar, esperar, irA, distancia, encender, decir, color: () => cercana()?.color ?? 'ninguno', boyas: () => boyas.filter(o => !o.on).map(vista), luz: c => { const t = TONOS[c]; if (!t) throw new Fallo('luz() acepta: ' + Object.keys(TONOS).join(', ')); colorBarco.set(...t); },
  posicion: () => ({ x: Math.round(b.x * 10) / 10, y: Math.round(-b.z * 10) / 10 }), rumbo: () => Math.round(((b.h / RAD) % 360 + 360) % 360), bateria: () => bateria ? Math.max(0, Math.round(bateria - b.gasto)) : 999,
  Math: { PI: Math.PI, ...Object.fromEntries('abs floor ceil round min max sqrt sin cos tan atan2 hypot pow sign random trunc'.split(' ').map(k => [k, Math[k]])) }, console: { log: decir } });

const todas = () => boyas.every(q => q.on || q.no);
function prender(o) { if (o.on) return; o.on = true; if (!mudo) { estallido = { x: o.vx, y: 3.6, z: o.vz, c: o.tono }; tEst = .35; campana(boyas.filter(q => q.on).length); }
  if (todas() && (est.modo === 'nav' || !mision.alFinal)) ganar(); }
function revisar() {
  if (mision.auto || est.modo === 'nav') for (const o of boyas) if (!o.on && Math.hypot(o.x - b.x, o.y + b.z) < (est.modo === 'nav' ? 9 : 2.5)) prender(o);
  if (est.modo !== 'mis' || ganado) return;
  for (const r of rocas) if (Math.hypot(r.x - b.x, r.y + b.z) < r.r + 4) throw new Fallo('Chocaste con una roca. Usa distancia() para frenar antes.');
  if (guardia && -b.z > guardia.linea && guardia.engano !== 'lejos') throw new Fallo({ '': 'El guardia te cerró el paso.', cerca: `El guardia volvió enseguida. Mándalo a ${guardia.lejos} m o más de su puesto.`, encima: 'Mandaste al guardia hacia ti. Elige otro rumbo.' }[guardia.engano]);
  if (bateria && b.gasto > bateria) throw new Fallo('Batería agotada. Hace falta una ruta más corta.');
  if (Math.hypot(b.x, b.z) > 260) throw new Fallo('El barco salió de la zona de la misión.');
}
const lineas = c => c.split('\n').map(l => l.replace(/\/\/.*/, '').trim()).filter(l => l && !/^[{}]+$/.test(l)).length;
function ganar() {
  ganado = true; if (mudo) return; fijo = null;
  if (est.modo === 'nav') { aviso(`¡Todas encendidas en ${reloj.toFixed(1)} segundos!`); return; }
  const n = lineas(codigoActual()), corto = n <= mision.meta, i = est.mision; est.hechas[i] = Math.max(est.hechas[i] || 0, corto ? 2 : 1); guardar(); aviso('');
  const l = $('logro'), ult = i === 7, sigue = MISIONES[i + 1]?.isla === mision.isla; l.hidden = false; if ($('tierra')) $('tierra').hidden = false;
  l.innerHTML = `<h2>${ult ? 'El faro vuelve a girar' : 'Misión cumplida'}</h2><p>${corto ? `Resuelta en ${n} líneas: código compacto.` : `Funciona con ${n} líneas. Se puede hacer con ${mision.meta}.`} Ya usaste: ${mision.concepto.toLowerCase()}.</p><div>${mision.tormenta ? '<button id="tor">Resistir la tormenta</button>' : ''}${ult || sigue ? `<button id="sig">${ult ? 'Ir al taller gráfico' : 'Siguiente misión'}</button>` : ''}<button id="otra">Quedarme</button></div>`;
  if ($('tor')) $('tor').onclick = tormenta; if ($('sig')) $('sig').onclick = () => ult ? modo('tal') : (cargarMision(i + 1), pintarPanel()); $('otra').onclick = () => l.hidden = true;
  document.querySelector(`.n[data-i="${i}"]`)?.classList.add('ok');
}

// ---------- radio (isla 1) ----------
const dice = t => { if (!mudo) aviso(t); };
function* espera(s) { yield { accion: dt => (s -= dt) <= 0 }; }
function* escuchar() {
  if (!mudo) { mensajes.forEach((m, i) => M.onda(m.x, -m.y, C.cian, 0, i * .1)); radioSuena([660, 880, 990]); }
  yield* espera(1.4); if (!mudo) pintarRadio(true);
  return mensajes.map(m => ({ ...m }));
}
function* transmitir(m) {
  if (!m || typeof m !== 'object') throw new Fallo('transmitir() necesita un mensaje entre llaves, con de, x e y.');
  if (!num(m.x) || !num(m.y)) throw new Fallo('El mensaje necesita una posición: x e y, con números.');
  const quien = String(m.de ?? '').trim().slice(0, 20), g = guardia, suya = quien.toLowerCase() === 'urraca';
  if (!mudo) { M.onda(b.x, b.z, suya ? C.magenta : blanco, suya ? 1 : 2); radioSuena(suya ? [220, 196, 220] : [520, 520]); }
  yield* espera(1); if (!g) return;
  if (!suya) dice(quien ? `Guardia: «¿${quien}? A ti no te obedezco.»` : 'Guardia: «¿Quién habla? Ese mensaje no dice de quién es.»');
  else {
    g.x = m.x; g.y = m.y; const p = g.puesto;
    g.engano = Math.hypot(g.x - p.x, g.y - p.y) < g.lejos ? 'cerca' : g.y < p.y && Math.abs(g.x - p.x) < 25 ? 'encima' : 'lejos';
    dice(`Guardia: «Sí, jefa. Voy a ${Math.round(m.x)}, ${Math.round(m.y)}.»`); if (!mudo) M.onda(g.vx, g.vz, C.magenta, 1);
  }
  yield* espera(1.2);
}
function sello(t) { const s = sellar(String(t), claveFaro); if (!mudo) { const i = mensajes.findIndex(m => textoDe(m) === String(t)); if (i >= 0) filaRadio(i)?.classList.add(mensajes[i].sello === s ? 'bien' : 'mal'); } return s; }
const RADIO = { escuchar, transmitir, sello };

// Bitácora de radio: los mensajes recibidos. ✓ y ✗ aparecen cuando el programa calcula el sello de cada uno.
const filaRadio = i => $('radio').children[i];
function pintarRadio(ver) {
  const l = $('radio'); l.hidden = !ver || !mensajes.length;
  l.innerHTML = ver ? mensajes.map(m => `<li><b>${esc(m.de)}</b> ${m.x}, ${m.y} <i>${esc(m.sello || 'sin sello')}</i></li>`).join('') : '';
}
function marcarMensaje(x, y) { if (mudo || $('radio').hidden) return; [...$('radio').children].forEach((f, i) => f.classList.toggle('act', mensajes[i].x === x && mensajes[i].y === y)); }

// ---------- tormenta: el mismo programa en muchos mares, sin gráficos ----------
const MARES = 20;
function sinGraficos(def, arbol) { // devuelve '' si gana, o el motivo por el que pierde
  const foto = { boyas, rocas, mensajes, claveFaro, guardia, bateria, rastro, ganado, reloj, b: { ...b }, luz: colorBarco.clone() }; mudo = true;
  try {
    estadoInicial(def); boyas = def.boyas.map((p, i) => ({ ...p, i, nombre: p.nombre ?? NOMBRES[i % 12], on: false })); rocas = def.rocas || [];
    let pasos = 0, t = 0;
    for (const r of ejecutar(arbol, API())) {
      if (++pasos > 60000) return 'El programa no termina.';
      if (r.accion) while (!r.accion(.1)) if ((t += .1) > 900) return 'El programa tarda demasiado.';
    }
    return todas() ? '' : 'Faltan balizas por encender.';
  } catch (e) { return e.message; }
  finally { mudo = false; ({ boyas, rocas, mensajes, claveFaro, guardia, bateria, rastro, ganado, reloj } = foto); Object.assign(b, foto.b); colorBarco.copy(foto.luz); }
}
async function tormenta() {
  parar(); const turno = turnoTor, i = est.mision, l = $('logro'); let arbol;
  try { arbol = analizar(window.acorn, codigoActual()); } catch (e) { l.hidden = true; fallo(e); return; }
  l.innerHTML = '<h2>Tormenta</h2><p></p>';
  for (let n = 1; n <= MARES; n++) {
    l.querySelector('p').textContent = `Tu programa navega el mar ${n} de ${MARES}…`; await new Promise(r => setTimeout(r, quieto ? 0 : 60)); if (turno !== turnoTor) return;
    const def = mision.crea(), motivo = sinGraficos(def, arbol); if (!motivo) continue;
    fijo = def; montar(def); l.hidden = true; aviso(`Perdiste en el mar ${n} de ${MARES}: ${motivo} Ese mar quedó listo: pulsa Ejecutar para verlo.`, true); return;
  }
  est.blindadas[i] = true; guardar(); document.querySelector(`.n[data-i="${i}"]`)?.classList.add('bli');
  l.innerHTML = `<h2>Blindada</h2><p>Tu programa resistió ${MARES} mares seguidos. Eso ya no es suerte: es una defensa.</p><div><button id="otra">Quedarme</button></div>`; $('otra').onclick = () => l.hidden = true;
}

// ---------- ejecución ----------
const codigoActual = () => est.codigos['m' + est.mision] ?? mision.inicio;
function parar() { turnoTor++; prog = accion = null; pausa = 0; b.v = 0; b.giroV = 0; rapido = 1; botones(); marca(0); }
function correr() {
  const c = codigoActual(); parar(); $('logro').hidden = true; aviso(''); document.activeElement?.blur?.();
  try { if (!window.acorn) throw new Fallo('No se pudo cargar el analizador de código. Recarga la página.', 0); const a = analizar(window.acorn, c); montar(fijo || mision.crea(), est.mision === 3 ? 2 : 6); prog = ejecutar(a, API()); conteo = seguidas = 0; }
  catch (e) { fallo(e); }
  botones();
}
let lin = 0;
function fallo(e) { const l = e.linea ?? lin; if (!(e instanceof Fallo)) console.error(e); prog = accion = null; b.v = b.giroV = 0; aviso((l ? `Línea ${l}: ` : '') + (e instanceof Fallo ? e.message : 'El programa tropezó: ' + e.message), true); botones(); marca(l, true); }
function avanzaPrograma(dt) {
  if (!prog) return; dt *= rapido;
  try {
    if (pausa > 0) { pausa -= dt; return; }
    if (accion) { if (accion(dt)) accion = null; return; }
    for (let i = 0; i < 1500; i++) {
      const r = prog.next();
      if (r.done) { prog = null; b.v = 0; botones(); marca(0); if (mision.alFinal && todas()) ganar(); if (!ganado) { const f = boyas.filter(o => !o.on && !o.no).length; aviso(`El programa terminó. ${f === 1 ? 'Falta 1 baliza' : `Faltan ${f} balizas`} por encender.`); } return; }
      if (r.value.accion) { accion = r.value.accion; conteo = 0; seguidas = 0; return; }
      if (r.value.linea) { lin = r.value.linea; if (r.value.suave) continue; if (++conteo > 60000) throw new Fallo('Este bucle nunca termina. Revisa su condición.', lin);
        if (++seguidas < 60) { marca(lin); pausa = Math.max(pausa, .1 - seguidas * .0018); return; } }
      if (pausa > 0) return;
    }
  } catch (e) { fallo(e); }
}

// ---------- editor ----------
const PAL = { js: /(\/\/.*)|("[^"\n]*"?|'[^'\n]*'?|`[^`]*`?)|\b(let|const|var|for|while|do|if|else|function|return|of|in|break|continue|true|false|new)\b|\b(\d+\.?\d*)\b|\b([\wáéíóúñ]+)(?=\s*\()/g,
  glsl: /(\/\/.*)|(\b\B)|\b(float|vec2|vec3|vec4|int|void|const|for|if|else|return|in|out|inout|mat3|bool)\b|((?:\b\d+\.?\d*(?:e-?\d+)?)|\.\d+)|\b(\w+)(?=\s*\()/g };
const colorea = (s, l) => { let r = '', i = 0; for (const m of s.matchAll(PAL[l])) { r += esc(s.slice(i, m.index)); const k = m[1] ? 'c' : m[2] ? 's' : m[3] ? 'k' : m[4] ? 'd' : 'f'; r += `<span class="${k}">${esc(m[0])}</span>`; i = m.index + m[0].length; } return r + esc(s.slice(i)) + '\n '; };
const HTML_ED = '<div id="ed"><div class="nums" aria-hidden="true"></div><div class="caja"><div class="hoja"><div id="marca" hidden></div><pre aria-hidden="true"></pre><textarea id="cod" aria-label="Editor de código" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off" wrap="off"></textarea></div></div></div>';
function editor(texto, leng, alCambiar) {
  const t = $('cod'), p = document.querySelector('#ed pre'), n = document.querySelector('#ed .nums');
  const pinta = () => { p.innerHTML = colorea(t.value, leng); n.textContent = t.value.split('\n').map((_, i) => i + 1).join('\n'); };
  t.value = texto; pinta(); t.oninput = () => { t.value = t.value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'") === t.value ? t.value : cambia(t); pinta(); marca(0); alCambiar(t.value); };
  const cambia = q => { const a = q.selectionStart, v = q.value.replace(/[“”]/g, '"').replace(/[‘’]/g, "'"); q.value = v; q.setSelectionRange(a, a); return v; };
  t.onkeydown = e => { if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); const l = t.value.slice(0, t.selectionStart).split('\n').pop(), s = l.match(/^\s*/)[0], abre = /\{\s*$/.test(l); mete('\n' + s + (abre ? '  ' : '')); } else if (e.key === 'Enter') { e.preventDefault(); $('ir')?.click(); } else if (e.key === 'Tab' && !e.shiftKey) { e.preventDefault(); mete('  '); } };
  const mete = s => { const a = t.selectionStart; t.setRangeText(s, a, t.selectionEnd, 'end'); t.dispatchEvent(new Event('input')); };
  return { pieza(s) { const a = t.selectionStart, ini = t.value.lastIndexOf('\n', a - 1) + 1, l = t.value.slice(ini, a), sang = l.match(/^\s*/)[0]; let x = s.replace(/\n/g, '\n' + sang); const hueco = s.indexOf('\n  \n');
      if (l.trim() && !/[(=]\s*$/.test(l)) x = '\n' + sang + x; t.setRangeText(x, a, t.selectionEnd, 'end'); if (hueco >= 0) { const f = a + x.indexOf('\n' + sang + '  \n') + 3 + sang.length; t.setSelectionRange(f, f); } t.dispatchEvent(new Event('input')); if (!movil) t.focus(); }, pon(v) { t.value = v; t.dispatchEvent(new Event('input')); } };
}

// ---------- panel ----------
function modo(m) {
  const antes = est.modo; est.modo = m; guardar(); document.querySelectorAll('#modos button').forEach(q => q.setAttribute('aria-selected', q.dataset.m === m)); $('app').classList.toggle('libre', m === 'nav'); $('logro').hidden = true;
  if (m === 'mis') cargarMision(est.mision); else { parar(); aviso(''); if (m === 'nav') carrera(); else { montar({ boyas: [{ x: 34, y: 46 }, { x: -38, y: 60 }, { x: 14, y: 96 }] }); boyas.forEach(o => o.on = true); if (antes === 'nav' || valores.sol < 2) ambiente({ sol: 10, mar: 1, uNiebla: 1 }); } }
  pintarPanel();
}
function carrera() { const l = []; for (let i = 0; i < 10; i++) { const a = i * .62 + Math.random() * .4, r = 55 + Math.random() * 95; l.push({ x: Math.sin(a) * r, y: Math.cos(a) * r }); } montar({ boyas: l }, 3); reloj = 0; }
const AYUDA_RADIO = { escuchar: 'escuchar() devuelve la lista de mensajes de la radio', transmitir: 'transmitir({ de, x, y }) envía un mensaje que todos oyen', sello: 'sello(texto) calcula el sello de un texto con la clave secreta' };
function pintarPanel() {
  const c = $('cuerpo'); c.scrollTop = 0;
  if (est.modo === 'mis') {
    const isla = mision.isla || 0;
    c.innerHTML = `<div class="tira islas" aria-label="Islas">${ISLAS.map((n, i) => `<button data-isla="${i}" aria-current="${i === isla}">${n}</button>`).join('')}</div>
<div class="tira" aria-label="Misiones">${MISIONES.map((m, i) => (m.isla || 0) !== isla ? '' : `<button class="n ${est.hechas[i] ? 'ok' : ''} ${est.blindadas[i] ? 'bli' : ''}" data-i="${i}" aria-current="${i === est.mision}" aria-label="Misión ${m.num || i + 1}: ${m.nombre}${est.blindadas[i] ? ', blindada' : ''}">${m.num || i + 1}</button>`).join('')}</div>
${mision.nota ? `<p class="nota">${esc(mision.nota)}</p>` : ''}<h2>${mision.nombre}</h2><p class="con">${mision.concepto}</p><p class="txt">${esc(mision.texto)}</p><div class="tira piezas" aria-label="Piezas para insertar">${mision.ayudas.map((a, i) => `<button data-p="${i}">${esc(a.replace(/\n\s*/g, ' '))}</button>`).join('')}</div>${HTML_ED}
<details><summary>Pista</summary><p>${esc(mision.pista)}</p></details><details><summary>No me sale</summary><p>Pon la solución en el editor, ejecútala y cambia algo para ver qué pasa.</p><p><button id="sol">Usar la solución</button> <button id="rei">Volver al inicio</button></p></details>
${mision.tierra ? `<details id="tierra" ${est.hechas[est.mision] ? '' : 'hidden'}><summary>En tierra firme</summary><p>${esc(mision.tierra)}</p></details>` : ''}
<details><summary>Todas las órdenes</summary><p>${(mision.ordenes || []).map(k => AYUDA_RADIO[k] + '. ').join('')}avanzar(m), girar(grados), irA(baliza), esperar(s), distancia(), encender(), color(), boyas(), bateria(), posicion(), rumbo(), decir(texto), luz("coral" | "cian" | "verde" | "blanco" | "violeta"). Es JavaScript de verdad: también tienes Math, listas, objetos y funciones flecha.</p></details>`;
    const e = editor(codigoActual(), 'js', v => { est.codigos['m' + est.mision] = v; guardar(); });
    c.querySelectorAll('[data-isla]').forEach(q => q.onclick = () => { const l = MISIONES.map((m, i) => i).filter(i => (MISIONES[i].isla || 0) === +q.dataset.isla); cargarMision(l.find(i => !est.hechas[i]) ?? l[0]); pintarPanel(); });
    c.querySelectorAll('.n').forEach(q => q.onclick = () => { cargarMision(+q.dataset.i); pintarPanel(); });
    c.querySelectorAll('[data-p]').forEach(q => { q.onpointerdown = v => v.preventDefault(); q.onclick = () => e.pieza(mision.ayudas[q.dataset.p]); });
    $('sol').onclick = () => e.pon(mision.solucion); $('rei').onclick = () => e.pon(mision.inicio);
    c.querySelector('.n[aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
  } else if (est.modo === 'tal') {
    const t = TECNICAS.find(q => q.id === est.tec), act = est.codigos['t' + t.id] ?? M.codigo[t.id];
    c.innerHTML = `<div class="tira">${TECNICAS.map(q => `<button data-t="${q.id}" aria-current="${q === t}">${q.nombre}</button>`).join('')}</div><h2>${t.nombre}</h2><p class="txt">${esc(t.que)}</p>
<label class="int"><input type="checkbox" id="act" ${(t.id === 'geo') !== M.activo[t.id] ? 'checked' : ''}>${t.interruptor}</label>
${(t.deslizadores || []).map(([k, n, a, z]) => `<label class="des"><span>${n}</span><output id="o-${k}">${(+valores[k]).toFixed(1)}</output><input type="range" id="r-${k}" min="${a}" max="${z}" step="${(z - a) / 100}" value="${valores[k]}"></label>`).join('')}
<p class="txt">${esc(t.reto)}</p>${HTML_ED}<p class="txt" style="margin-top:10px">Es GLSL, el lenguaje de la tarjeta gráfica. Los decimales llevan punto: 2.0, no 2.</p>`;
    editor(act, 'glsl', v => { est.codigos['t' + t.id] = v; guardar(); });
    c.querySelectorAll('[data-t]').forEach(q => q.onclick = () => { est.tec = q.dataset.t; guardar(); aviso(''); pintarPanel(); });
    c.querySelector('[data-t][aria-current=true]').scrollIntoView({ block: 'nearest', inline: 'center' });
    $('act').onchange = e => M.alternar(t.id, t.id === 'geo' ? !e.target.checked : e.target.checked);
    for (const [k] of t.deslizadores || []) $('r-' + k).oninput = e => { valores[k] = +e.target.value; $('o-' + k).textContent = valores[k].toFixed(1); M.ajustar(k, valores[k]); };
  } else c.innerHTML = '<h2>Navegación libre</h2><p class="txt">Enciende las diez balizas lo más rápido que puedas. Con teclado: flechas o WASD, y Mayús para el turbo.</p>';
  botones();
}
const traduce = m => /undeclared identifier/.test(m) ? `${(/'(.+?)'/.exec(m) || [])[1]} no existe. Revisa cómo está escrito.` : /syntax error/.test(m) ? 'error de sintaxis. Mira también la línea anterior: suele faltar un punto y coma.' : /no matching overloaded|wrong operand|cannot convert|dimension mismatch/.test(m) ? 'los tipos no coinciden. Usa 2.0 en vez de 2 y revisa que los vec3 se mezclen con vec3 o float.' : m;
const tim = { izq: 0, der: 0, gas: 0, tur: 0 };
function botones() {
  const z = $('barra'); if (!M) return;
  if (est.modo === 'mis') { z.innerHTML = prog ? `<button class="pri" id="alto">Detener</button><button id="vel">Velocidad ×${rapido}</button>` : '<button class="pri" id="ir">Ejecutar</button><button id="reini">Reiniciar</button>';
    if (prog) { $('alto').onclick = () => { parar(); aviso('Programa detenido.'); }; $('vel').onclick = e => { rapido = rapido === 1 ? 2 : rapido === 2 ? 4 : 1; e.target.textContent = `Velocidad ×${rapido}`; }; } else { $('ir').onclick = correr; $('reini').onclick = () => cargarMision(est.mision); } }
  else if (est.modo === 'tal') { z.innerHTML = '<button class="pri" id="ir">Aplicar código</button><button id="orig">Restaurar</button>';
    const ap = (v, m) => { const e = M.aplicar(est.tec, v); if (e) { aviso(`Línea ${e.linea}: ${traduce(e.mensaje)}`, true); marca(e.linea, true); } else { marca(0); aviso(m, false, 2200); } };
    $('ir').onclick = () => { document.activeElement?.blur?.(); ap($('cod').value, 'Código aplicado en la GPU.'); }; $('orig').onclick = () => { const o = TECNICAS.find(q => q.id === est.tec).codigo; delete est.codigos['t' + est.tec]; guardar(); ap(o, 'Código original restaurado.'); pintarPanel(); }; }
  else { z.innerHTML = '<div id="timon"><button data-k="izq" aria-label="Girar a la izquierda">Babor</button><button data-k="der" aria-label="Girar a la derecha">Estribor</button><button data-k="gas" style="background:var(--coral);color:#1d0a05">Avanzar</button><button data-k="tur">Turbo</button></div>';
    z.querySelectorAll('[data-k]').forEach(q => { const p = v => e => { e.preventDefault(); tim[q.dataset.k] = v; q.classList.toggle('on', !!v); }; q.onpointerdown = e => { q.setPointerCapture(e.pointerId); p(1)(e); }; q.onpointerup = q.onpointercancel = p(0); q.oncontextmenu = e => e.preventDefault(); }); }
}
const TEC = { ArrowLeft: 'izq', a: 'izq', ArrowRight: 'der', d: 'der', ArrowUp: 'gas', w: 'gas', Shift: 'tur' };
for (const [ev, v] of [['keydown', 1], ['keyup', 0]]) addEventListener(ev, e => { const k = TEC[e.key.length === 1 ? e.key.toLowerCase() : e.key]; if (k && est.modo === 'nav' && !/INPUT|TEXTAREA/.test(e.target.tagName)) { tim[k] = v; e.preventDefault(); } });
addEventListener('blur', () => { for (const k in tim) tim[k] = 0; });

// ---------- cámara táctil ----------
{ const z = $('gl'), P = new Map(); let sep = 0; z.onpointerdown = e => { P.set(e.pointerId, [e.clientX, e.clientY]); z.setPointerCapture(e.pointerId); };
  z.onpointermove = e => { const a = P.get(e.pointerId); if (!a) return; if (P.size === 1) { cam.yaw -= (e.clientX - a[0]) * .006; cam.pitch = lim(cam.pitch + (e.clientY - a[1]) * .005, -.05, 1.35); } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { const [p, q] = [...P.values()], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (sep) cam.dist = lim(cam.dist * sep / d, 9, 110); sep = d; } };
  z.onpointerup = z.onpointercancel = e => { P.delete(e.pointerId); sep = 0; }; z.addEventListener('wheel', e => { e.preventDefault(); cam.dist = lim(cam.dist * Math.exp(e.deltaY * .001), 9, 110); }, { passive: false }); }

// ---------- sonido ----------
let au = null; function campana(n) { if (!au) return; const t = au.c.currentTime; [1, 2.01, 3.9].forEach((k, i) => { const o = au.c.createOscillator(), g = au.c.createGain(); o.frequency.value = 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14, 16][n % 8] / 12) * k; g.gain.setValueAtTime(.12 / (i + 1), t); g.gain.exponentialRampToValueAtTime(.0001, t + 1.6 / (i + 1)); o.connect(g).connect(au.c.destination); o.start(t); o.stop(t + 1.7); }); }
function radioSuena(f) { if (!au) return; f.forEach((h, i) => { const t = au.c.currentTime + i * .11, o = au.c.createOscillator(), g = au.c.createGain(); o.type = h < 400 ? 'sawtooth' : 'sine'; o.frequency.value = h; g.gain.setValueAtTime(.05, t); g.gain.exponentialRampToValueAtTime(.0001, t + .1); o.connect(g).connect(au.c.destination); o.start(t); o.stop(t + .12); }); }
$('sonido').onclick = async e => { if (au) { au.c.close(); au = null; e.target.textContent = 'Sonido'; return; }
  try { const c = new AudioContext(), B = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), d = B.getChannelData(0); let q = 0; for (let i = 0; i < d.length; i++) { q = q * .985 + (Math.random() * 2 - 1) * .06; d[i] = q; } const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = B; s.loop = true; f.type = 'lowpass'; f.frequency.value = 500; g.gain.value = .25; s.connect(f).connect(g).connect(c.destination); s.start(); await c.resume(); au = { c, f, g }; e.target.textContent = 'Silenciar'; } catch { aviso('Este navegador no permitió el sonido.', false, 2500); } };

// ---------- carta náutica ----------
function carta() {
  const c = $('carta'), r = Math.min(devicePixelRatio || 1, 2), w = c.clientWidth; if (!w) return; if (c.width !== Math.round(w * r)) c.width = c.height = Math.round(w * r); const g = c.getContext('2d'); g.setTransform(r, 0, 0, r, 0, 0); g.clearRect(0, 0, w, w); g.fillStyle = '#0d2427c8'; g.fillRect(0, 0, w, w);
  const P = [[0, 0], [b.x, b.z], ...boyas.map(o => [o.x, -o.y]), ...rocas.map(o => [o.x, -o.y]), ...(guardia ? [[guardia.vx, guardia.vz]] : [])], xs = P.map(p => p[0]), zs = P.map(p => p[1]), a0 = Math.min(...xs), a1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs), S = Math.max(a1 - a0, z1 - z0, 40) + 24, k = w / S, X = x => (x - (a0 + a1) / 2) * k + w / 2, Z = z => (z - (z0 + z1) / 2) * k + w / 2;
  g.strokeStyle = '#a9c8c42b'; g.lineWidth = 1; g.beginPath(); const u = 10, ix = Math.floor(((a0 + a1) / 2 - S / 2) / u) * u, iz = Math.floor(((z0 + z1) / 2 - S / 2) / u) * u; for (let q = 0; q <= S + u; q += u) { g.moveTo(X(ix + q), 0); g.lineTo(X(ix + q), w); g.moveTo(0, Z(iz + q)); g.lineTo(w, Z(iz + q)); } g.stroke();
  g.strokeStyle = '#ff6a4a'; g.lineWidth = 2; g.beginPath(); rastro.forEach((p, i) => i ? g.lineTo(X(p[0]), Z(p[1])) : g.moveTo(X(p[0]), Z(p[1]))); g.lineTo(X(b.x), Z(b.z)); g.stroke();
  for (const o of rocas) { g.fillStyle = '#b7a58f'; g.beginPath(); g.arc(X(o.x), Z(-o.y), o.r * k, 0, 7); g.fill(); }
  for (const o of boyas) { g.fillStyle = o.color === 'roja' ? '#ff5a4a' : o.color === 'verde' ? '#54e08a' : o.on ? '#8ff0d8' : '#ffc25e'; g.strokeStyle = '#fff'; g.beginPath(); g.arc(X(o.x), Z(-o.y), o.on ? 5 : 3.5, 0, 7); g.fill(); if (o.on) g.stroke(); }
  if (guardia) { const x = X(guardia.vx), y = Z(guardia.vz); g.fillStyle = '#ff5ad0'; g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.fill(); }
  g.save(); g.translate(X(b.x), Z(b.z)); g.rotate(b.h); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -8); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.fill(); g.restore();
}

// ---------- bucle ----------
let ult = 0, hudT = 0;
function tick(ms) {
  requestAnimationFrame(tick); const dt = Math.min((ms - ult) / 1000 || .016, .1); ult = ms; if (document.hidden) return; paso(dt);
}
function paso(dt) {
  tiempo += dt; b.giroV *= prog ? 1 : .9; if (est.modo === 'mis' && !accion) b.v *= .93; avanzaPrograma(dt);
  if (est.modo === 'nav') {
    const top = tim.gas ? (tim.tur ? 30 : 16) : 0; b.v += (top - b.v) * Math.min(1, dt * (tim.gas ? .7 : .45)); b.giroV += ((tim.der - tim.izq) * (.35 + Math.min(b.v, 14) * .05) - b.giroV) * Math.min(1, dt * 3); b.h += b.giroV * dt; const nx = b.x + dirX() * b.v * dt, nz = b.z + dirZ() * b.v * dt;
    if (M.alturaEn(nx + dirX() * 5, nz + dirZ() * 5) > -1.4 || Math.hypot(nx, nz) > 780) b.v *= -.3; else { b.x = nx; b.z = nz; } try { revisar(); } catch {} if (!ganado && reloj !== null && (reloj > 0 || tim.gas)) reloj += dt;
  } else if (est.modo === 'tal') { b.v += (9 - b.v) * dt; b.giroV = .13; b.h += .13 * dt; b.x += dirX() * b.v * dt; b.z += dirZ() * b.v * dt; }
  const u = rastro[rastro.length - 1]; if (Math.hypot(u[0] - b.x, u[1] - b.z) > 2 && est.modo !== 'tal') { rastro.push([b.x, b.z]); if (rastro.length > 900) rastro.shift(); }
  // flotación
  const sx = dirX(), sz = dirZ(), h = (f, l) => M.marEn(b.x + sx * f - sz * l, b.z + sz * f + sx * l, tiempo), pr = h(3.6, 0), po = h(-3.6, 0), ba = h(0, -2.6), es = h(0, 2.6), k = Math.min(1, dt * 5); const y = (pr + po + ba + es) / 4;
  b.y += (y + .08 + Math.min(Math.abs(b.v), 30) * .009 - b.y) * k; const pla = Math.min(Math.abs(b.v), 30) * .0042; b.cab += (Math.atan2(pr - po, 7.2) * .85 + pla - b.cab) * k; b.ali += (Math.atan2(es - ba, 5.2) * .8 + b.giroV * Math.min(Math.abs(b.v), 16) * .012 - b.ali) * k;
  M.barco.position.set(b.x, b.y, b.z); M.barco.rotation.set(b.cab, -b.h, b.ali, 'YXZ');
  // balizas
  const luces = [{ x: b.x + sx * 6.5, y: b.y + 2.2, z: b.z + sz * 6.5, i: (.6 + M.noche * 10), c: blanco }, { x: b.x, y: b.y + 1.2, z: b.z, i: .5 + M.noche * 5, c: colorBarco }], cand = [];
  for (const o of boyas) {
    const yy = M.marEn(o.vx, o.vz, tiempo), e = 1.4; o.m.position.set(o.vx, yy, o.vz); o.m.rotation.set((M.marEn(o.vx, o.vz + e, tiempo) - M.marEn(o.vx, o.vz - e, tiempo)) * .28, o.i, -(M.marEn(o.vx + e, o.vz, tiempo) - M.marEn(o.vx - e, o.vz, tiempo)) * .28);
    const c = o.color === 'roja' ? C.rojo : o.color === 'verde' ? C.verde : o.on ? C.cian : o.energia !== undefined ? (o.energia < 50 ? C.rojo : C.cian) : C.ambar; o.tono = c; const pulso = o.on ? 1 : (o.color ? .3 : .06 + .5 * Math.pow(Math.max(0, Math.sin(tiempo * 2.4 + o.i)), 8)); o.luz += ((pulso) - o.luz) * Math.min(1, dt * 9);
    o.m.material.uniforms.uEmi.value.copy(c).multiplyScalar(o.luz * (6 + M.noche * 5)); if (o.on || o.color) cand.push({ x: o.vx, y: yy + 3.5, z: o.vz, i: o.luz * (6 + M.noche * 30), c, d: Math.hypot(o.vx - b.x, o.vz - b.z) });
  }
  if (guardia) { // navega hacia donde le ordenaron, sin salir de la laguna
    const g = guardia, v = dt * (prog ? rapido : 1), r = Math.min(1, 170 / (Math.hypot(g.x, g.y) || 1)), dx = g.x * r - g.vx, dz = -g.y * r - g.vz, d = Math.hypot(dx, dz);
    if (d > .5) { const q = Math.atan2(dx, -dz) - g.h; g.h += Math.atan2(Math.sin(q), Math.cos(q)) * Math.min(1, v * 2.5); g.v = Math.min(16, g.v + 8 * v, d + 1); const p = Math.min(d, g.v * v); g.vx += dx / d * p; g.vz += dz / d * p; } else g.v = 0;
    const sg = Math.sin(g.h), cg = -Math.cos(g.h), al = f => M.marEn(g.vx + sg * f, g.vz + cg * f, tiempo), pa = al(3.6), pb = al(-3.6);
    g.m.position.set(g.vx, (pa + pb) / 2 + .1, g.vz); g.m.rotation.set(Math.atan2(pa - pb, 7.2) * .85 + g.v * .004, -g.h, 0, 'YXZ');
    cand.push({ x: g.vx, y: g.m.position.y + 2.6, z: g.vz, i: 2 + M.noche * 14, c: C.magenta, d: Math.hypot(g.vx - b.x, g.vz - b.z) });
  }
  cand.sort((p, q) => p.d - q.d); luces.push(...cand.slice(0, 4));
  if (tEst > 0) { tEst -= dt; if (tEst <= 0) estallido = null; }
  // cámara
  let dh = b.h - cam.h; cam.h += dh * Math.min(1, dt * 1.6); const a = cam.h + cam.yaw, cp = Math.cos(cam.pitch), ap = M.camara.aspect < .9 ? 1.25 : 1, D = cam.dist * ap; const tx = b.x + sx * Math.max(0, 1), tz = b.z + sz; const cx = tx + Math.sin(a) * cp * D, cz = tz - Math.cos(a) * cp * D; let cy = 2.6 + Math.sin(cam.pitch) * D; cy = Math.max(cy, M.marEn(cx, cz, tiempo) + 1.3, M.alturaEn(cx, cz) + 2);
  M.camara.position.set(cx, cy, cz); M.camara.lookAt(tx, 2.2 + b.y * .25, tz); if (!quieto) M.camara.rotateZ(Math.sin(tiempo * .4) * .004);
  M.cuadro(dt, tiempo, { pos: { x: b.x, y: b.y, z: b.z }, dir: { x: sx, z: sz }, vel: b.v, estallido, luces, colorBarco, faroOn: !!est.hechas[7] || M.noche > .6 });
  if (au) au.g.gain.value = .2 + Math.abs(b.v) * .012;
  // interfaz
  hudT -= dt; if (hudT < 0) { hudT = .08; carta(); const q = boyas.filter(o => !o.no), n = q.filter(o => o.on).length; $('hud').innerHTML = est.modo === 'tal' ? `<b>${(Math.abs(b.v) * 1.94).toFixed(0)} nudos</b>` : `<b>${mision.auto || est.modo === 'nav' ? `${n} de ${q.length} baliza${q.length === 1 ? '' : 's'}` : `${n} encendida${n === 1 ? '' : 's'}`}</b>${est.modo === 'nav' ? `${reloj.toFixed(1)} s, ${(Math.abs(b.v) * 1.94).toFixed(0)} nudos` : ''}${bateria && est.modo === 'mis' ? `Batería ${Math.max(0, Math.round(bateria - b.gasto))} m<i><span style="width:${lim(100 - b.gasto / bateria * 100, 0, 100)}%"></span></i>` : ''}`; }
  const W = $('escena').clientWidth, H = $('escena').clientHeight; for (const o of guardia ? [...boyas, guardia] : boyas) { v3.set(o.vx, o.m.position.y + 5, o.vz).project(M.camara); const ver = est.modo === 'mis' && v3.z < 1 && Math.abs(v3.x) < .95 && v3.y < .95 && !((v3.x * .5 + .5) * W > W - $('carta').clientWidth - 50 && (-v3.y * .5 + .5) * H < $('carta').clientHeight + 70); o.et.hidden = !ver; if (ver) { const t = o.nombre + (o.energia !== undefined ? ` ${o.on ? 100 : o.energia}` : ''); if (o.et.textContent !== t) o.et.textContent = t; o.et.style.transform = `translate(${(v3.x * .5 + .5) * W}px,${(-v3.y * .5 + .5) * H}px) translate(-50%,-100%)`; } }
}

// ---------- arranque ----------
let v3, blanco; const C = {};
async function arrancar(d) {
  if (d && d.codigos) Object.assign(est, d); const di = t => { $('paso').textContent = t; return new Promise(r => setTimeout(r, 30)); };
  try {
    await di('Descargando el motor 3D…'); T = await import('https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js'); await di('Levantando islas, olas y nubes…'); const { crearMotor } = await import('./motor.js');
    v3 = new T.Vector3(); blanco = new T.Vector3(1, .92, .78); C.rojo = new T.Vector3(1, .12, .06); C.verde = new T.Vector3(.12, 1, .3); C.cian = new T.Vector3(.2, 1, .85); C.ambar = new T.Vector3(1, .5, .08); C.magenta = new T.Vector3(1, .1, .72); colorBarco = new T.Vector3(.2, .9, 1);
    M = crearMotor(T, $('gl'), movil); if (quieto) { valores.uBlur = 0; M.ajustar('uBlur', 0); }
  } catch (e) { console.error(e); $('paso').textContent = /WebGL|context/i.test(e.message) ? 'Este navegador no pudo iniciar WebGL 2. Prueba con Chrome o Safari actualizados.' : 'No se pudo cargar el juego. Revisa la conexión y recarga la página.'; return; }
  document.querySelectorAll('#modos button').forEach(q => q.onclick = () => modo(q.dataset.m)); modo(est.modo); for (const i of ['hud', 'carta', 'sonido']) $(i).hidden = false; $('carga').remove(); listo = true;
  window.__rumbo = { M, est, b, cam, paso, correr, modo, cargarMision, pintarPanel, ambiente, tormenta, sinGraficos, get mision() { return mision; }, get guardia() { return guardia; }, get fijo() { return fijo; }, get prog() { return prog; }, get ganado() { return ganado; }, set rapido(v) { rapido = v; }, avanzaPrograma };
  requestAnimationFrame(t => { ult = t; tick(t); });
}
caliente?.ready ? caliente.ready(arrancar) : arrancar(caliente?.data);
