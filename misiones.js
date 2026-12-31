import { sellar, textoDe, mezclar } from './radio.js';

// Coordenadas del juego: x = este, y = norte, en metros. El barco sale de (0, 0) mirando al norte.
const ent = (a, b) => a + Math.floor(Math.random() * (b - a + 1));
const uno = l => l[ent(0, l.length - 1)];
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

function dispersas(n, r, sep) {
  const l = [];
  while (l.length < n) {
    const a = Math.random() * 6.283, d = 25 + Math.random() * (r - 25), p = { x: Math.round(Math.sin(a) * d), y: Math.round(Math.cos(a) * d) };
    if (l.every(q => dist(p, q) > sep)) l.push(p);
  }
  return l;
}
export function rutaCercana(l) {
  let p = { x: 0, y: 0 }, t = 0; const q = [...l];
  while (q.length) { q.sort((a, b) => dist(a, p) - dist(b, p)); t += dist(q[0], p); p = q.shift(); }
  return t;
}
const rutaEnOrden = l => l.reduce(([t, p], b) => [t + dist(p, b), b], [0, { x: 0, y: 0 }])[0];

// Las 8 primeras misiones son de la isla 0. Las nuevas van siempre al final: el progreso se guarda por posición.
export const ISLAS = ['Isla del faro', 'La radio del pirata'];

// Mar de la misión 2B: 4 balizas auténticas y 4 trampas de la Urraca.
function marConTrampas() {
  const clave = ent(1, 1e9), p = dispersas(8, 110, 26), n = mezclar(['Alba', 'Brisa', 'Coral', 'Delta', 'Estela', 'Garza', 'Himalia', 'Isla']);
  const buenas = p.slice(0, 4).map((q, i) => ({ ...q, nombre: n[i] }));
  const mensaje = o => { const m = { de: o.nombre, x: o.x, y: o.y }; return { ...m, sello: sellar(textoDe(m), clave) }; };
  const reales = buenas.map(mensaje);
  const falsas = [
    { nombre: n[4], sello: '', porque: 'Ese mensaje no tenía sello. «Caíste sin que me esforzara.» — La Urraca' },
    { nombre: n[5], sello: sellar(Math.random(), ent(1, 1e9)), porque: 'Baliza falsa. «Tenía sello, sí. Lo inventé yo.» — La Urraca' },
    ...[0, 1].map(i => ({ nombre: n[i], sello: reales[i].sello, porque: `Baliza falsa. «El sello era de ${n[i]}, pero la posición la puse yo.» — La Urraca` })),
  ].map((f, i) => ({ ...p[4 + i], ...f }));
  const mentiras = falsas.map(f => ({ ...mensaje(f), sello: f.sello, bueno: mensaje(f).sello }));
  if (mentiras.some(m => m.sello === m.bueno)) return marConTrampas(); // el sello corto puede coincidir por azar
  return { clave, mensajes: mezclar([...reales, ...mentiras.map(({ bueno, ...m }) => m)]),
    boyas: mezclar([...buenas, ...falsas.map(({ sello, ...f }) => ({ ...f, no: true }))]) };
}

export const MISIONES = [
{ nombre: 'Primeras órdenes', concepto: 'Secuencia', sol: 16, mar: .7, auto: true, meta: 3,
  texto: 'Un programa es una lista de órdenes que se cumplen de arriba abajo. Enciende las dos balizas: la primera está a 40 m al frente; la segunda, 30 m a la derecha de la primera.',
  ayudas: ['avanzar(40)', 'girar(90)'],
  pista: 'girar(90) gira a la derecha. Después de girar, avanza 30.',
  inicio: '// Pulsa Ejecutar y mira qué falta\navanzar(40)\n',
  solucion: 'avanzar(40)\ngirar(90)\navanzar(30)\n',
  crea: () => ({ boyas: [{ x: 0, y: 40 }, { x: 30, y: 40 }] }) },
{ nombre: 'La medida cambia', concepto: 'Variables', sol: 30, mar: .8, auto: true, meta: 8,
  texto: 'Las balizas forman una escalera de tramos iguales, pero la medida cambia en cada intento. Mídela una vez con distancia(), guárdala en una variable y reutilízala.',
  ayudas: ['let tramo = distancia()', 'avanzar(tramo)', 'girar(90)', 'girar(-90)'],
  pista: 'El recorrido es: frente, derecha, frente, derecha. Para volver a mirar al norte usa girar(-90).',
  inicio: 'let tramo = distancia()\ndecir(tramo)\n\navanzar(tramo)\ngirar(90)\n',
  solucion: 'let tramo = distancia()\navanzar(tramo)\ngirar(90)\navanzar(tramo)\ngirar(-90)\navanzar(tramo)\ngirar(90)\navanzar(tramo)\n',
  crea: () => { const t = uno([25, 30, 35, 40]); return { boyas: [{ x: 0, y: t }, { x: t, y: t }, { x: t, y: 2 * t }, { x: 2 * t, y: 2 * t }] }; } },
{ nombre: 'Vuelta al hexágono', concepto: 'Bucle for', sol: 24, mar: 1, auto: true, meta: 4,
  texto: 'Seis balizas forman un hexágono de 30 m por lado. En lugar de escribir doce órdenes, repite dos órdenes seis veces.',
  ayudas: ['for (let i = 0; i < 6; i++) {\n  \n}', 'avanzar(30)', 'girar(60)'],
  pista: 'Lo que va entre las llaves { } se repite. En cada vuelta: avanzar(30) y girar(60).',
  inicio: 'for (let i = 0; i < 2; i++) {\n  avanzar(30)\n}\n',
  solucion: 'for (let i = 0; i < 6; i++) {\n  avanzar(30)\n  girar(60)\n}\n',
  crea: () => { const l = []; let x = 0, y = 0; for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3; x += 30 * Math.sin(a); y += 30 * Math.cos(a); l.push({ x, y }); } return { boyas: l }; } },
{ nombre: 'Solo las verdes', concepto: 'Condicional if', sol: 12, mar: 1, meta: 6,
  texto: 'Hay seis balizas en fila, cada 20 m. Enciende las verdes con encender() y deja las rojas en paz. Los colores cambian en cada intento, así que el programa debe decidir.',
  ayudas: ['if (color() === "verde") {\n  \n}', 'encender()', 'avanzar(20)', 'for (let i = 0; i < 6; i++) {\n  \n}'],
  pista: 'Dentro del bucle: avanza 20, pregunta por el color y enciende solo si es "verde". Comparar se escribe con ===.',
  inicio: 'avanzar(20)\ndecir(color())\n\nif (color() === "verde") {\n  encender()\n}\n',
  solucion: 'for (let i = 0; i < 6; i++) {\n  avanzar(20)\n  if (color() === "verde") {\n    encender()\n  }\n}\n',
  crea: () => { let c; do c = Array.from({ length: 6 }, () => uno(['verde', 'roja'])); while (c.filter(q => q === 'verde').length % 6 < 2 || c.filter(q => q === 'verde').length > 4);
    return { boyas: c.map((color, i) => ({ x: 5, y: 20 + i * 20, color, no: color === 'roja' })) }; } },
{ nombre: 'Rocas en la bruma', concepto: 'Bucle while', sol: 7, mar: .9, niebla: 2.6, auto: true, meta: 7,
  texto: 'Tres rocas cierran el paso y nadie sabe a qué distancia están. Avanza de a 5 m mientras distancia() sea mayor que 15 y gira a la derecha en cada roca. Tras la tercera, la baliza queda 40 m al frente.',
  ayudas: ['while (distancia() > 15) {\n  avanzar(5)\n}', 'girar(90)', 'avanzar(40)', 'for (let i = 0; i < 3; i++) {\n  \n}'],
  pista: 'Un bucle dentro de otro: el for cuenta las tres rocas y el while se acerca a cada una.',
  inicio: 'while (distancia() > 15) {\n  avanzar(5)\n}\ngirar(90)\n',
  solucion: 'for (let i = 0; i < 3; i++) {\n  while (distancia() > 15) {\n    avanzar(5)\n  }\n  girar(90)\n}\navanzar(40)\n',
  crea: () => { const a = uno([75, 85, 95]), b = uno([70, 75, 80]), c = uno([50, 55, 60]), r = 8;
    const y1 = a - 15, x2 = b - 15, y3 = y1 - (c - 15);
    return { boyas: [{ x: x2 - 40, y: y3 }], rocas: [{ x: 0, y: a + r, r }, { x: b + r, y: y1, r }, { x: x2, y: y1 - c - r, r }] }; } },
{ nombre: 'Tres triángulos', concepto: 'Funciones', sol: 4, mar: 1.1, auto: true, meta: 11,
  texto: 'La misma figura aparece tres veces, cada 45 m hacia el norte: un triángulo de 30 m por lado. Enséñale al barco una orden nueva, triangulo(), y úsala.',
  ayudas: ['function triangulo() {\n  \n}', 'triangulo()', 'avanzar(30)', 'girar(120)', 'avanzar(45)', 'for (let i = 0; i < 3; i++) {\n  \n}'],
  pista: 'Un triángulo son tres veces avanzar(30) y girar(120). Al terminar quedas donde empezaste, mirando al norte.',
  inicio: 'function triangulo() {\n  avanzar(30)\n  girar(120)\n}\n\ntriangulo()\navanzar(45)\n',
  solucion: 'function triangulo() {\n  for (let i = 0; i < 3; i++) {\n    avanzar(30)\n    girar(120)\n  }\n}\n\nfor (let i = 0; i < 3; i++) {\n  triangulo()\n  avanzar(45)\n}\n',
  crea: () => { const l = []; for (let i = 0; i < 3; i++) l.push({ x: 0, y: i * 45 + 30 }, { x: 25.98, y: i * 45 + 15 }); return { boyas: l }; } },
{ nombre: 'Baterías bajas', concepto: 'Listas y objetos', sol: 1.5, mar: 1, meta: 6,
  texto: 'boyas() te da una lista. Cada baliza es un objeto con nombre, energia y distancia. Visita con irA() solo las que tengan energía menor que 50 y enciéndelas.',
  ayudas: ['for (const b of boyas()) {\n  \n}', 'if (b.energia < 50) {\n  \n}', 'irA(b)', 'encender()', 'decir(b.nombre)'],
  pista: 'Recorre la lista con for...of. Dentro, pregunta por b.energia antes de hacer irA(b).',
  inicio: 'for (const b of boyas()) {\n  decir(`${b.nombre}: ${b.energia}`)\n}\n',
  solucion: 'for (const b of boyas()) {\n  if (b.energia < 50) {\n    irA(b)\n    encender()\n  }\n}\n',
  crea: () => { const l = dispersas(8, 95, 26), bajas = new Set([0, 1, 2, 3].map(i => i * 2 + ent(0, 1)));
    return { boyas: l.map((p, i) => { const e = bajas.has(i) ? ent(5, 45) : ent(55, 98); return { ...p, energia: e, no: e >= 50 }; }) }; } },
{ nombre: 'La última carga', concepto: 'Algoritmos', sol: -1.5, mar: 1.2, auto: true, meta: 9,
  texto: 'Es de noche y la batería no alcanza para visitar las balizas en cualquier orden. Escribe un algoritmo: mientras queden balizas apagadas, ve siempre a la más cercana. boyas() solo devuelve las apagadas.',
  ayudas: ['while (boyas().length > 0) {\n  \n}', 'let cerca = boyas()[0]', 'for (const b of boyas()) {\n  \n}', 'if (b.distancia < cerca.distancia) {\n  cerca = b\n}', 'irA(cerca)'],
  pista: 'Para hallar la más cercana: supón que es la primera, recorre las demás y cámbiala cada vez que encuentres una con menor distancia.',
  inicio: '// Este orden gasta demasiada batería\nfor (const b of boyas()) {\n  irA(b)\n}\n',
  solucion: 'while (boyas().length > 0) {\n  let cerca = boyas()[0]\n  for (const b of boyas()) {\n    if (b.distancia < cerca.distancia) {\n      cerca = b\n    }\n  }\n  irA(cerca)\n}\n',
  crea: () => { let l; do l = dispersas(8, 110, 28); while (rutaEnOrden(l) < rutaCercana(l) * 1.35); return { boyas: l, bateria: Math.ceil(rutaCercana(l) * 1.08) }; } },
// ---------- Isla 1: La radio del pirata (prototipo: solo la misión 2) ----------
{ isla: 1, num: '2A', nombre: 'Hazte pasar por ella', concepto: 'Suplantación', sol: 9, mar: .8, auto: true, meta: 6, ordenes: ['transmitir'],
  nota: 'Las balizas se apagan solas y por la radio se oye una voz desconocida: la Urraca. Aquí atacas para aprender a defender. Este mar es de mentira; hacerlo en sistemas ajenos sin permiso es delito.',
  texto: 'Un barco guardia de la Urraca cierra el paso, a 60 m al frente. Obedece cualquier mensaje que diga venir de ella y nunca lo comprueba. Mándalo lejos y enciende la baliza, a 100 m.',
  ayudas: ['transmitir({\n  de: "Barco",\n  x: 80,\n  y: 60\n})', 'avanzar(100)'],
  pista: 'El campo de es solo un texto. ¿Quién lo escribe? Tú. Y el guardia solo le hace caso a la Urraca.',
  inicio: 'transmitir({\n  de: "Barco",\n  x: 80,\n  y: 60\n})\navanzar(100)\n',
  solucion: 'transmitir({\n  de: "Urraca",\n  x: 80,\n  y: 60\n})\navanzar(100)\n',
  tierra: 'Los barcos reales anuncian su posición con un sistema llamado AIS, que no comprueba quién habla. Por eso pueden aparecer barcos falsos en los mapas. Con el remitente de un correo o de un SMS pasa algo parecido.',
  crea: () => ({ boyas: [{ x: 0, y: 100, nombre: 'Coral' }], guardia: { x: 0, y: 60, linea: 44, lejos: 50 } }) },
{ isla: 1, num: '2B', nombre: 'El sello del Faro', concepto: 'Autenticación de mensajes', sol: 5, mar: .9, niebla: 1.9, meta: 5, ordenes: ['escuchar', 'sello'], alFinal: true, tormenta: true,
  texto: 'Ocho balizas piden ayuda, pero cuatro son trampas de la Urraca. Las auténticas ponen un sello calculado con una clave secreta. Calcula tú el sello de cada mensaje con sello() y ve solo si coincide.',
  ayudas: ['for (const m of escuchar()) {\n  \n}', 'const texto = `${m.de} ${m.x} ${m.y}`', 'sello(texto)', 'if (m.sello === "") {\n  \n}', 'irA(m.x, m.y)', 'encender()', 'decir(m)'],
  pista: 'Cada mensaje trae de, x, y y sello. El sello se calcula sobre los tres primeros, separados por espacios. No basta con que haya un sello: tiene que ser igual al que calculas tú.',
  inicio: '// Este barco le cree a todo el mundo\nfor (const m of escuchar()) {\n  irA(m.x, m.y)\n  encender()\n}\n',
  solucion: 'for (const m of escuchar()) {\n  const texto = `${m.de} ${m.x} ${m.y}`\n  if (sello(texto) === m.sello) {\n    irA(m.x, m.y)\n    encender()\n  }\n}\n',
  tierra: 'En programación esto se llama HMAC y protege, por ejemplo, los avisos que una pasarela de pagos le envía a una tienda. El sello del juego tiene cuatro caracteres para que quepa en pantalla; uno real es mucho más largo.',
  crea: marConTrampas },
];
