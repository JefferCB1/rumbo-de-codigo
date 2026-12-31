// Intérprete paso a paso de JavaScript (subconjunto didáctico).
// Acorn convierte el texto en un árbol; aquí se recorre con generadores para poder
// pausar en cada línea, animar el barco y detectar bucles infinitos sin colgar la página.

export class Fallo extends Error { constructor(m, linea) { super(m); this.linea = linea; } }
const CORTE = Symbol('break'), SIGUE = Symbol('continue');
class Retorno { constructor(v) { this.v = v; } }
class Funcion { constructor(n, amb) { this.n = n; this.amb = amb; } }

class Ambito {
  constructor(padre) { this.padre = padre; this.v = new Map(); }
  busca(n) { let a = this; while (a) { if (a.v.has(n)) return a; a = a.padre; } }
  crea(n, valor, fija) { this.v.set(n, { valor, fija }); }
}

const METODOS = {
  arr: 'push pop shift unshift slice splice concat join indexOf includes reverse at fill flat'.split(' '),
  str: 'toUpperCase toLowerCase includes indexOf slice split trim startsWith endsWith repeat padStart padEnd replace charAt at'.split(' '),
  num: ['toFixed', 'toString'],
};
const CON_FUNCION = 'forEach map filter find findIndex some every reduce sort'.split(' ');

const linea = n => n.loc.start.line;
const nombreDe = n => n.type === 'Identifier' ? n.name : n.type === 'MemberExpression' && !n.computed ? n.property.name : 'eso';

function distancia(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
  return d[a.length][b.length];
}
function parecido(n, amb) {
  let mejor = null, md = 3;
  for (let a = amb; a; a = a.padre) for (const k of a.v.keys()) {
    const d = distancia(n.toLowerCase(), k.toLowerCase()); if (d < md) { md = d; mejor = k; }
  }
  return mejor;
}

export function analizar(acorn, codigo) {
  try { return acorn.parse(codigo, { ecmaVersion: 2022, locations: true, allowAwaitOutsideFunction: true }); }
  catch (e) {
    const l = e.loc?.line || 1, m = e.message;
    let t = 'La sintaxis no cuadra aquí. Revisa paréntesis, llaves y comas.';
    if (/Unexpected token/.test(m) && e.pos >= codigo.trimEnd().length) t = 'El código termina antes de tiempo: falta cerrar una llave } o un paréntesis ).';
    else if (/already been declared/.test(m)) t = 'Esa variable ya existe. Para cambiarla, quita let o const.';
    else if (/Unterminated string/.test(m)) t = 'Falta cerrar las comillas del texto.';
    else if (/Assigning to rvalue/.test(m)) t = 'No se puede asignar ahí. ¿Querías comparar con === ?';
    throw new Fallo(t, l);
  }
}

export function* ejecutar(arbol, globales) {
  const raiz = new Ambito(null);
  for (const [k, v] of Object.entries(globales)) raiz.crea(k, v, true);
  const amb = new Ambito(raiz);
  yield* bloque(arbol.body, amb);
}

function* bloque(lista, amb) {
  for (const s of lista) if (s.type === 'FunctionDeclaration') amb.crea(s.id.name, new Funcion(s, amb), false);
  for (const s of lista) { const r = yield* sent(s, amb); if (r !== undefined) return r; }
}

function* sent(s, amb) {
  if (s.type !== 'BlockStatement' && s.type !== 'FunctionDeclaration' && s.type !== 'EmptyStatement') yield { linea: linea(s) };
  switch (s.type) {
    case 'EmptyStatement': case 'FunctionDeclaration': return;
    case 'ExpressionStatement': yield* ev(s.expression, amb); return;
    case 'VariableDeclaration':
      for (const d of s.declarations) yield* atar(d.id, d.init ? yield* ev(d.init, amb) : undefined, amb, s.kind);
      return;
    case 'BlockStatement': return yield* bloque(s.body, new Ambito(amb));
    case 'IfStatement':
      if (yield* ev(s.test, amb)) return yield* sent(s.consequent, amb);
      if (s.alternate) return yield* sent(s.alternate, amb);
      return;
    case 'ForStatement': {
      const a = new Ambito(amb);
      if (s.init) s.init.type === 'VariableDeclaration' ? yield* sent(s.init, a) : yield* ev(s.init, a);
      while (!s.test || (yield* ev(s.test, a))) {
        const vuelta = new Ambito(a);
        for (const [k, c] of a.v) vuelta.crea(k, c.valor, c.fija);
        const r = yield* sent(s.body, vuelta);
        for (const k of a.v.keys()) a.v.get(k).valor = vuelta.v.get(k).valor;
        if (r === CORTE) break; if (r !== undefined && r !== SIGUE) return r;
        yield { linea: linea(s) };
        if (s.update) yield* ev(s.update, a);
      }
      return;
    }
    case 'ForOfStatement': case 'ForInStatement': {
      let l = yield* ev(s.right, amb);
      if (s.type === 'ForInStatement') l = Object.keys(l);
      if (l == null || !l[Symbol.iterator]) throw new Fallo('for...of necesita una lista para recorrer.', linea(s));
      for (const v of l) {
        const a = new Ambito(amb);
        if (s.left.type === 'VariableDeclaration') yield* atar(s.left.declarations[0].id, v, a, s.left.kind);
        else yield* asignar(s.left, v, amb);
        const r = yield* sent(s.body, a);
        if (r === CORTE) break; if (r !== undefined && r !== SIGUE) return r;
        yield { linea: linea(s) };
      }
      return;
    }
    case 'WhileStatement':
      while (yield* ev(s.test, amb)) {
        const r = yield* sent(s.body, amb);
        if (r === CORTE) break; if (r !== undefined && r !== SIGUE) return r;
        yield { linea: linea(s) };
      }
      return;
    case 'DoWhileStatement':
      do {
        const r = yield* sent(s.body, amb);
        if (r === CORTE) break; if (r !== undefined && r !== SIGUE) return r;
        yield { linea: linea(s) };
      } while (yield* ev(s.test, amb));
      return;
    case 'BreakStatement': return CORTE;
    case 'ContinueStatement': return SIGUE;
    case 'ReturnStatement': return new Retorno(s.argument ? yield* ev(s.argument, amb) : undefined);
    default: throw new Fallo('Esta instrucción todavía no está disponible en el juego.', linea(s));
  }
}

function* atar(p, valor, amb, tipo) {
  if (p.type === 'Identifier') return amb.crea(p.name, valor, tipo === 'const');
  if (p.type === 'AssignmentPattern') return yield* atar(p.left, valor === undefined ? yield* ev(p.right, amb) : valor, amb, tipo);
  if (p.type === 'ObjectPattern') { for (const q of p.properties) yield* atar(q.value, leer(valor, q.key.name, q), amb, tipo); return; }
  if (p.type === 'ArrayPattern') { for (let i = 0; i < p.elements.length; i++) if (p.elements[i]) yield* atar(p.elements[i], valor[i], amb, tipo); return; }
  throw new Fallo('Declara la variable con un nombre simple.', linea(p));
}

function leer(o, k, n) {
  if (o == null) throw new Fallo(`Intentas leer .${String(k)} de algo que no existe (${o}).`, linea(n));
  if (o instanceof Funcion) return undefined;
  if ((Array.isArray(o) || typeof o === 'string') && k === 'length') return o.length;
  if (typeof o === 'object' || typeof o === 'string') return Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined;
}

function* asignar(t, v, amb) {
  if (t.type === 'Identifier') {
    const a = amb.busca(t.name);
    if (!a) throw new Fallo(`La variable ${t.name} no existe. Créala con let ${t.name} = ...`, linea(t));
    const c = a.v.get(t.name);
    if (c.fija) throw new Fallo(`${t.name} es constante. Usa let si necesitas cambiarla.`, linea(t));
    return c.valor = v;
  }
  if (t.type === 'MemberExpression') {
    const o = yield* ev(t.object, amb), k = t.computed ? yield* ev(t.property, amb) : t.property.name;
    if (o == null || typeof o !== 'object' || k === '__proto__') throw new Fallo('No se puede guardar un valor ahí.', linea(t));
    return o[k] = v;
  }
  throw new Fallo('No se puede guardar un valor ahí.', linea(t));
}

const BIN = {
  '+': (a, b) => a + b, '-': (a, b) => a - b, '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b, '**': (a, b) => a ** b,
  '<': (a, b) => a < b, '>': (a, b) => a > b, '<=': (a, b) => a <= b, '>=': (a, b) => a >= b,
  '==': (a, b) => a == b, '!=': (a, b) => a != b, '===': (a, b) => a === b, '!==': (a, b) => a !== b,
};

function* lista(ns, amb) {
  const r = [];
  for (const n of ns) n.type === 'SpreadElement' ? r.push(...yield* ev(n.argument, amb)) : r.push(yield* ev(n, amb));
  return r;
}

function* ev(n, amb) {
  switch (n.type) {
    case 'Literal': return n.value;
    case 'AwaitExpression': return yield* ev(n.argument, amb);
    case 'TemplateLiteral': {
      let s = n.quasis[0].value.cooked;
      for (let i = 0; i < n.expressions.length; i++) s += String(yield* ev(n.expressions[i], amb)) + n.quasis[i + 1].value.cooked;
      return s;
    }
    case 'Identifier': {
      if (n.name === 'undefined') return undefined;
      const a = amb.busca(n.name);
      if (!a) { const p = parecido(n.name, amb); throw new Fallo(`No conozco ${n.name}.` + (p ? ` ¿Querías escribir ${p}?` : ' Si es un texto, ponlo entre comillas.'), linea(n)); }
      return a.v.get(n.name).valor;
    }
    case 'ArrayExpression': return yield* lista(n.elements, amb);
    case 'ObjectExpression': {
      const o = {};
      for (const p of n.properties) {
        if (p.type === 'SpreadElement') Object.assign(o, yield* ev(p.argument, amb));
        else o[p.computed ? yield* ev(p.key, amb) : p.key.name ?? p.key.value] = yield* ev(p.value, amb);
      }
      return o;
    }
    case 'FunctionExpression': case 'ArrowFunctionExpression': return new Funcion(n, amb);
    case 'UnaryExpression': {
      if (n.operator === 'typeof') return typeof (yield* ev(n.argument, amb));
      const v = yield* ev(n.argument, amb);
      return n.operator === '-' ? -v : n.operator === '+' ? +v : n.operator === '!' ? !v : undefined;
    }
    case 'BinaryExpression': {
      const a = yield* ev(n.left, amb), b = yield* ev(n.right, amb), f = BIN[n.operator];
      if (!f) throw new Fallo(`El operador ${n.operator} no está disponible.`, linea(n));
      if (a instanceof Funcion || b instanceof Funcion || typeof a === 'function' || typeof b === 'function') throw new Fallo('Para usar el resultado de una función, llámala con paréntesis: distancia()', linea(n));
      return f(a, b);
    }
    case 'LogicalExpression': {
      const a = yield* ev(n.left, amb);
      if (n.operator === '&&') return a && (yield* ev(n.right, amb));
      if (n.operator === '||') return a || (yield* ev(n.right, amb));
      return a ?? (yield* ev(n.right, amb));
    }
    case 'ConditionalExpression': return (yield* ev(n.test, amb)) ? yield* ev(n.consequent, amb) : yield* ev(n.alternate, amb);
    case 'AssignmentExpression': {
      let v = yield* ev(n.right, amb);
      if (n.operator !== '=') { const f = BIN[n.operator.slice(0, -1)]; if (!f) throw new Fallo('Ese operador no está disponible.', linea(n)); v = f(yield* ev(n.left, amb), v); }
      return yield* asignar(n.left, v, amb);
    }
    case 'UpdateExpression': {
      const v = yield* ev(n.argument, amb), w = n.operator === '++' ? v + 1 : v - 1;
      yield* asignar(n.argument, w, amb); return n.prefix ? w : v;
    }
    case 'ChainExpression': return yield* ev(n.expression, amb);
    case 'MemberExpression': {
      const o = yield* ev(n.object, amb);
      if (n.optional && o == null) return undefined;
      return leer(o, n.computed ? yield* ev(n.property, amb) : n.property.name, n);
    }
    case 'CallExpression': return yield* llamada(n, amb);
    default: throw new Fallo('Esta expresión todavía no está disponible en el juego.', linea(n));
  }
}

export function* llamar(f, args, n) {
  if (typeof f === 'function') {
    const r = f(...args);
    return r && typeof r.next === 'function' ? yield* r : r;
  }
  if (!(f instanceof Funcion)) throw new Fallo(`${nombreDe(n)} no es una función.`, linea(n));
  const a = new Ambito(f.amb);
  a.prof = (n.__p = (n.__p || 0) + 1);
  if (a.prof > 400) { n.__p = 0; throw new Fallo('La función se llama a sí misma sin parar.', linea(n)); }
  for (let i = 0; i < f.n.params.length; i++) {
    if (f.n.params[i].type === 'RestElement') yield* atar(f.n.params[i].argument, args.slice(i), a, 'let');
    else yield* atar(f.n.params[i], args[i], a, 'let');
  }
  let v;
  if (f.n.expression) v = yield* ev(f.n.body, a);
  else { const r = yield* bloque(f.n.body.body, a); if (r instanceof Retorno) v = r.v; }
  n.__p--;
  return v;
}

function* llamada(n, amb) {
  const c = n.callee;
  if (c.type === 'MemberExpression') {
    const o = yield* ev(c.object, amb), k = c.computed ? yield* ev(c.property, amb) : c.property.name;
    if (o == null) throw new Fallo(`Intentas usar .${k}() sobre algo que no existe.`, linea(n));
    const args = yield* lista(n.arguments, amb);
    if (Array.isArray(o) && CON_FUNCION.includes(k)) return yield* conFuncion(o, k, args, c);
    const tipo = Array.isArray(o) ? 'arr' : typeof o === 'string' ? 'str' : typeof o === 'number' ? 'num' : null;
    if (tipo) { if (METODOS[tipo].includes(k)) return o[k](...args); throw new Fallo(`.${k}() no existe para este valor.`, linea(n)); }
    return yield* llamar(leer(o, k, n), args, c);
  }
  const f = yield* ev(c, amb), args = yield* lista(n.arguments, amb);
  yield { linea: linea(n), suave: true };
  return yield* llamar(f, args, c);
}

function* conFuncion(l, k, [f, ini], n) {
  const g = (...a) => llamar(f, a, n);
  if (k === 'sort') {
    const r = l;
    for (let i = 1; i < r.length; i++) for (let j = i; j > 0; j--) {
      const c = f ? yield* g(r[j - 1], r[j]) : (String(r[j - 1]) > String(r[j]) ? 1 : -1);
      if (c > 0) [r[j - 1], r[j]] = [r[j], r[j - 1]]; else break;
    }
    return r;
  }
  if (k === 'reduce') {
    let i = 0, a = ini; if (a === undefined) { a = l[0]; i = 1; }
    for (; i < l.length; i++) a = yield* g(a, l[i], i); return a;
  }
  const r = [];
  for (let i = 0; i < l.length; i++) {
    const v = yield* g(l[i], i, l);
    if (k === 'map') r.push(v); else if (k === 'filter') v && r.push(l[i]);
    else if (k === 'find' && v) return l[i]; else if (k === 'findIndex' && v) return i;
    else if (k === 'some' && v) return true; else if (k === 'every' && !v) return false;
  }
  return { map: r, filter: r, findIndex: -1, some: false, every: true }[k];
}
