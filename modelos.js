// Modelos generados por código: barco, balizas, faro, pinos y rocas.
// aMat = (textura, rugosidad, metal, emisión). Emisión 2 = usa el color de luz del objeto.
export class Constructor {
  constructor(T) { this.T = T; this.p = []; this.n = []; this.c = []; this.m = []; }
  tri(a, b, c, na, nb, nc, col, mat) { for (const v of [a, b, c]) this.p.push(v.x, v.y, v.z); for (const v of [na, nb, nc]) this.n.push(v.x, v.y, v.z); for (let i = 0; i < 3; i++) { this.c.push(...col); this.m.push(...mat); } }
  pon(g, col, mat, o = {}) {
    const T = this.T; g = g.index ? g.toNonIndexed() : g; const M = new T.Matrix4().compose(new T.Vector3(...(o.p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), new T.Vector3(...(o.s || [1, 1, 1])));
    g.applyMatrix4(M); const P = g.attributes.position.array, N = g.attributes.normal.array;
    for (let i = 0; i < P.length; i++) { this.p.push(P[i]); this.n.push(N[i]); }
    for (let i = 0; i < P.length / 3; i++) { this.c.push(...col); this.m.push(...mat); } return this;
  }
  // Superficie: f(u,v) -> Vector3
  malla(f, nu, nv, col, mat) {
    const T = this.T, V = [], Nn = [], e = 1e-3, A = new T.Vector3(), B = new T.Vector3();
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const a = i / nu, b = j / nv; V.push(f(a, b)); A.copy(f(Math.min(1, a + e), b)).sub(f(Math.max(0, a - e), b)); B.copy(f(a, Math.min(1, b + e))).sub(f(a, Math.max(0, b - e))); Nn.push(new T.Vector3().crossVectors(A, B).normalize()); }
    const w = nv + 1; for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * w + j, b = a + 1, c = a + w, d = c + 1, k = typeof col === 'function' ? col((i + .5) / nu, (j + .5) / nv) : col; this.tri(V[a], V[c], V[b], Nn[a], Nn[c], Nn[b], k, mat); this.tri(V[b], V[c], V[d], Nn[b], Nn[c], Nn[d], k, mat); }
    return this;
  }
  fin() { const T = this.T, g = new T.BufferGeometry(), a = (n, d, k) => g.setAttribute(n, new T.Float32BufferAttribute(d, k)); a('position', this.p, 3); a('normal', this.n, 3); a('aCol', this.c, 3); a('aMat', this.m, 4); g.computeBoundingSphere(); return g; }
}

// Prisma con techo más angosto (cabinas)
function cabina(T, a, b, h, a2, b2, dz = 0) {
  const g = new T.BoxGeometry(1, 1, 1, 1, 1, 1), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const s = p.getY(i) > 0; p.setXYZ(i, Math.sign(p.getX(i)) * (s ? a2 : a) / 2, s ? h : 0, Math.sign(p.getZ(i)) * (s ? b2 : b) / 2 + (s ? dz : 0)); }
  const q = g.toNonIndexed(); q.computeVertexNormals(); return q;
}

export function geometrias(T) {
  const V = (x, y, z) => new T.Vector3(x, y, z), cil = (a, b, h, n = 16) => new T.CylinderGeometry(a, b, h, n), caja = (x, y, z) => new T.BoxGeometry(x, y, z);
  const CORAL = [.78, .10, .045], BLANCO = [.80, .81, .79], NEGRO = [.018, .022, .026], GRIS = [.20, .22, .24], CUB = [.30, .33, .34], VID = [.012, .018, .022];
  const PINT = [1, .35, 0, 0], VIDRIO = [0, .07, 0, 0], MET = [.35, .32, .9, 0], GOMA = [.4, .8, 0, 0], LUZ = [0, .5, 0, 2.6];

  // ---- barco ----
  const B = new Constructor(T);
  const casco = (lx, L, X, Y) => {
    const manga = s => lx * Math.pow(Math.max(0, 1 - Math.pow(s, 3.1)), .72) * (.86 + .14 * Math.min(1, s * 4)), borda = s => .78 + .62 * s * s, quilla = s => -.72 + 1.0 * Math.pow(s, 7);
    const pt = (s, v, l) => { const y = quilla(s) + (borda(s) - quilla(s)) * Math.pow(v, 1.25), x = manga(s) * Math.pow(Math.sin(v * Math.PI / 2), .62) * (1 + .1 * v * s); return V(X + l * x, Y + y * L / 9.4, L / 2 - s * L - v * v * .75 * s * s * s * L / 9.4); };
    const col = (s, v) => v < .5 ? CORAL : v < .56 ? NEGRO : BLANCO;
    B.malla((s, v) => pt(s, v, 1), 34, 18, col, PINT); B.malla((v, s) => pt(s, v, -1), 18, 34, (v, s) => col(s, v), PINT);
    B.malla((s, v) => { const a = pt(s, .985, -1), b = pt(s, .985, 1); return a.lerp(b, v).add(V(0, -.05, 0)); }, 30, 4, CUB, [.8, .75, 0, 0]);
    B.malla((v, l) => pt(0, v, l * 2 - 1 >= 0 ? 1 : -1).multiply(V(1, 1, 1)).lerp(V(X, pt(0, v, 1).y, L / 2), 1 - Math.abs(l * 2 - 1)), 10, 8, BLANCO, PINT);
    for (const l of [-1, 1]) { const c = new T.CatmullRomCurve3(Array.from({ length: 26 }, (_, i) => pt(i / 25 * .985, .93, l).add(V(l * .025, 0, 0)))); B.pon(new T.TubeGeometry(c, 70, .032, 6), [1, 1, 1], LUZ); }
    return borda;
  };
  casco(1.25, 9.4, 0, 0);
  for (const l of [-1, 1]) {
    casco(.36, 5.4, l * 2.75, -.12);
    for (const z of [-.9, 1.4]) B.pon(new T.CapsuleGeometry(.13, 2.0, 4, 10), BLANCO, PINT, { p: [l * 1.75, .66, z], r: [0, 0, Math.PI / 2 - l * .16], s: [1, 1, 1.7] });
    B.pon(caja(.62, .035, 3.0), [.02, .035, .09], [0, .16, .3, 0], { p: [l * 1.95, .93, .25], r: [0, 0, -l * .1] });
    for (let i = -3; i < 4; i++) B.pon(caja(.60, .008, .02), [.5, .52, .55], MET, { p: [l * 1.95, .953, .25 + i * .42], r: [0, 0, -l * .1] });
  }
  B.pon(cabina(T, 1.75, 4.3, .55, 1.6, 3.9, .1), BLANCO, PINT, { p: [0, .78, .35] });
  B.pon(cabina(T, 1.55, 3.5, .52, 1.2, 2.3, .28), VID, VIDRIO, { p: [0, 1.33, .4] });
  B.pon(cabina(T, 1.34, 2.55, .12, 1.18, 2.35, 0), BLANCO, PINT, { p: [0, 1.84, .68] });
  for (const l of [-1, 1]) B.pon(caja(.05, .5, .06), BLANCO, PINT, { p: [l * .69, 1.6, .35], r: [0, 0, l * .33] });
  B.pon(cabina(T, .5, .9, 1.15, .16, .4, .35), BLANCO, PINT, { p: [0, 1.93, 1.0] });
  B.pon(cil(.03, .045, 1.5), GRIS, MET, { p: [0, 3.7, 1.35] }); B.pon(caja(1.5, .05, .1), GRIS, MET, { p: [0, 3.35, 1.35] });
  for (const l of [-1, 1]) { B.pon(new T.SphereGeometry(.15, 14, 10), BLANCO, PINT, { p: [l * .62, 3.5, 1.35] }); B.pon(cil(.008, .012, 1.3, 5), NEGRO, MET, { p: [l * .74, 4.0, 1.35] }); }
  B.pon(new T.SphereGeometry(.09, 12, 8), [1, 1, 1], LUZ, { p: [0, 4.48, 1.35] });
  B.pon(new T.SphereGeometry(.07, 10, 8), [1, .05, .03], [0, .5, 0, .9], { p: [-1.1, 1.18, -1.6] }); B.pon(new T.SphereGeometry(.07, 10, 8), [.03, 1, .15], [0, .5, 0, .9], { p: [1.1, 1.18, -1.6] });
  B.pon(caja(.9, .06, .05), [1, .9, .72], [0, .5, 0, 1.1], { p: [0, 1.96, -.52] });
  for (const l of [-1, 1]) { B.pon(cil(.2, .24, .7, 14), NEGRO, GOMA, { p: [l * .55, .55, 4.75] }); B.pon(cabina(T, .42, .6, .3, .3, .4), GRIS, PINT, { p: [l * .55, .86, 4.72] }); }
  B.pon(new T.TorusGeometry(.32, .08, 8, 20), CORAL, GOMA, { p: [0, 1.18, 2.62] }); B.pon(caja(.8, .34, .6), [.55, .56, .54], PINT, { p: [0, 1.0, 3.35] });
  for (const l of [-1, 1]) { for (let i = 0; i < 6; i++) B.pon(cil(.014, .014, .42, 6), [.7, .7, .7], MET, { p: [l * (1.16 - Math.max(0, i - 3) * .15), 1.08 + i * .035, 2.6 - i * 1.15] }); }
  const barco = B.fin();
  const radar = new Constructor(T).pon(caja(1.15, .11, .13), BLANCO, PINT).pon(cil(.07, .09, .16), GRIS, MET, { p: [0, -.12, 0] }).fin(), posRadar = V(0, 3.2, .95);

  // ---- baliza ----
  const A = new Constructor(T); const AM = [.82, .42, .03];
  A.pon(new T.LatheGeometry([[0, -1.1], [.9, -.9], [1.35, -.2], [1.38, .25], [1.2, .48], [.55, .6], [0, .6]].map(q => new T.Vector2(...q)), 28), AM, PINT);
  A.pon(new T.TorusGeometry(1.36, .09, 8, 30), NEGRO, GOMA, { p: [0, .05, 0], r: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + .78, g = cil(.045, .06, 2.7, 8); g.rotateX(-.2); g.rotateY(Math.PI / 2 - a); A.pon(g, AM, PINT, { p: [Math.cos(a) * .52, 1.85, Math.sin(a) * .52] }); }
  for (const [y, r] of [[1.3, .62], [2.2, .44]]) A.pon(new T.TorusGeometry(r, .035, 6, 24), AM, PINT, { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
  A.pon(cil(.36, .4, .14, 20), NEGRO, MET, { p: [0, 3.15, 0] }); A.pon(new T.CapsuleGeometry(.24, .26, 6, 16), [1, 1, 1], [0, .4, 0, 2.6], { p: [0, 3.52, 0] }); A.pon(cil(.05, .3, .12, 16), NEGRO, MET, { p: [0, 3.92, 0] });
  const baliza = A.fin();

  // ---- faro ----
  const F = new Constructor(T), CAL = [.78, .76, .70];
  F.malla((v, a) => { const y = v * 21, r = 3.1 - 1.25 * Math.pow(v, .8); return V(Math.cos(a * 6.2832) * r, y, Math.sin(a * 6.2832) * r); }, 10, 36, v => Math.floor(v * 5) % 2 ? CORAL : CAL, [.7, .6, 0, 0]);
  F.pon(cil(3.7, 4.1, 1.6, 30), [.35, .33, .30], [1, .9, 0, 0], { p: [0, .5, 0] }); F.pon(cil(2.7, 2.2, .5, 28), CAL, [.5, .6, 0, 0], { p: [0, 21.2, 0] });
  for (let i = 0; i < 18; i++) F.pon(cil(.04, .04, 1.1, 5), NEGRO, MET, { p: [Math.cos(i * .349) * 2.55, 22, Math.sin(i * .349) * 2.55] }); F.pon(new T.TorusGeometry(2.55, .05, 6, 36), NEGRO, MET, { p: [0, 22.5, 0], r: [Math.PI / 2, 0, 0] });
  F.pon(cil(1.35, 1.35, 3, 12), VID, [0, .08, .2, 0], { p: [0, 23.0, 0] }); F.pon(cil(1.42, 1.42, 1.5, 24), [1, 1, 1], [0, .4, 0, 2], { p: [0, 23.7, 0] });
  for (let i = 0; i < 8; i++) F.pon(caja(.09, 3, .09), NEGRO, MET, { p: [Math.cos(i * .785) * 1.45, 23, Math.sin(i * .785) * 1.45] }); F.pon(new T.ConeGeometry(1.8, 1.5, 24), CORAL, PINT, { p: [0, 25.2, 0] }); F.pon(new T.SphereGeometry(.24, 12, 8), GRIS, MET, { p: [0, 26.1, 0] });
  F.pon(caja(7, 3.4, 5), CAL, [.7, .8, 0, 0], { p: [6.2, 1.7, 0] }); { const g = new T.CylinderGeometry(3.6, 3.6, 7.6, 3, 1); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 6 + Math.PI / 3 * 0); F.pon(g, [.32, .09, .05], [1, .9, 0, 0], { p: [6.2, 4.3, 0], s: [1, .55, 1] }); }
  for (const x of [4.6, 6.2, 7.8]) F.pon(caja(.8, 1.1, .1), [1, .62, .25], [0, .5, 0, .35], { p: [x, 1.9, 2.5] });
  const faro = F.fin();
  const c1 = new T.ConeGeometry(17, 260, 28, 1, true); c1.translate(0, -130, 0); c1.rotateZ(Math.PI / 2); const c2 = c1.clone().rotateY(Math.PI);
  const h = new Constructor(T).pon(c1, [1, 1, 1], [0, 0, 0, 0]).pon(c2, [1, 1, 1], [0, 0, 0, 0]).fin();

  // ---- pino ----
  let s = 3; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const P = new Constructor(T);
  P.pon(cil(.09, .2, 2, 6), [.10, .065, .04], [.6, .95, 0, 0], { p: [0, .8, 0] });
  for (let k = 0; k < 6; k++) { const n = 9, r = 1.55 * (1 - k / 6.6), y = 1.0 + k * .78; for (let i = 0; i < n; i++) { const a = (i + rnd() * .5) / n * 6.283, w = 6.283 / n * .75, q = r * (.75 + rnd() * .4), top = V(0, y + 1.15, 0), a1 = V(Math.cos(a - w) * q, y - .12 - rnd() * .15, Math.sin(a - w) * q), a2 = V(Math.cos(a + w) * q * .95, y - .1 - rnd() * .15, Math.sin(a + w) * q * .95), nn = V(Math.cos(a), .75, Math.sin(a)).normalize(), g = .75 + rnd() * .5; P.tri(top, a2, a1, V(0, 1, 0), nn, nn, [.022 * g, .046 * g, .016 * g], [.5, .95, 0, 0]); } }
  const pino = P.fin();

  // ---- roca ----
  const g = new T.IcosahedronGeometry(1, 14), p = g.attributes.position, v = V();
  const nr = (x, y, z) => Math.sin(x * 2.3 + y * 1.7) * Math.cos(z * 2.9 - x) * .5 + Math.abs(Math.sin(x * 5.1 - z * 3.7 + y * 4.2)) * .35 + Math.sin(y * 9 + x * 7) * Math.sin(z * 8) * .16;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = 1.0 + nr(v.x, v.y, v.z) * .26; p.setXYZ(i, v.x * k * .98, v.y * k * 1.05 - .05, v.z * k * .98); }
  g.computeVertexNormals();
  { const mp = new Map(), n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map(q => q.toFixed(3)).join(); let q = mp.get(k); if (!q) mp.set(k, q = V()); q.x += n.getX(i); q.y += n.getY(i); q.z += n.getZ(i); g.userData[i] = k; } for (let i = 0; i < p.count; i++) { const q = mp.get(g.userData[i]).clone().normalize(); n.setXYZ(i, q.x, q.y, q.z); } g.userData = {}; }
  const roca = new Constructor(T).pon(g, [.22, .195, .17], [1, .9, 0, 0]).fin();
  return { barco, radar, posRadar, baliza, faro, haz: h, pino, roca };
}
