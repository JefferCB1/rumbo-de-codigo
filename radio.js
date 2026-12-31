// La radio de la isla 1. Cualquiera puede hablar por ella: el sello demuestra quién escribió un mensaje.
// Este sello tiene 4 caracteres para que se lea en pantalla. Sirve para jugar, no para proteger nada real:
// en un programa de verdad se usa HMAC-SHA256.

export function sellar(texto, clave) {
  let h = 2166136261 ^ clave;
  for (const c of `${texto}|${clave}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13;
  return ((h >>> 0) & 0xffff).toString(16).toUpperCase().padStart(4, '0');
}

// Lo que queda protegido por el sello: quién habla y qué posición da.
export const textoDe = m => `${m.de} ${m.x} ${m.y}`;

export function mezclar(l) {
  const r = [...l];
  for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; }
  return r;
}
