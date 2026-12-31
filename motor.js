// Motor gráfico: cielo, nubes, mar, terreno, barco, partículas y posproceso.
import { LIB, TECNICAS } from './tecnicas.js';
import { geometrias } from './modelos.js';

const FS_VERT = `varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }`;
export const G = 9.81;

export function crearMotor(THREE, canvas, movil) {
  const V3 = THREE.Vector3, V2 = THREE.Vector2, HF = THREE.HalfFloatType, LIN = THREE.LinearFilter, REP = THREE.RepeatWrapping;
  const R = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  R.outputColorSpace = THREE.LinearSRGBColorSpace; R.autoClear = false;
  const gl = R.getContext();
  gl.getExtension('EXT_color_buffer_float'); gl.getExtension('EXT_color_buffer_half_float');

  const codigo = {}; for (const t of TECNICAS) codigo[t.id] = t.codigo;
  const activo = {}; for (const t of TECNICAS) activo[t.id] = true;

  // ---------- utilidades ----------
  const rt = (w, h, o = {}) => new THREE.WebGLRenderTarget(w, h, { type: HF, depthBuffer: false, minFilter: LIN, magFilter: LIN, ...o });
  const pantalla = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); pantalla.frustumCulled = false;
  const eFS = new THREE.Scene(); eFS.add(pantalla); const cFS = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pase = (frag, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: FS_VERT, fragmentShader: frag, uniforms, depthTest: false, depthWrite: false, ...extra });
  const pintar = (mat, destino) => { pantalla.material = mat; R.setRenderTarget(destino); R.render(eFS, cFS); };
  const u = v => ({ value: v });

  // ---------- ruido 3D para las nubes ----------
  const N = 48, d3 = new Uint8Array(N * N * N * 4);
  {
    const h = (x, y, z, s) => { let n = Math.imul(x * 374761393 + y * 668265263 + z * 1274126177 + s * 97, 1103515245); n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
    const val = (x, y, z, f, s) => {
      x *= f; y *= f; z *= f; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), e = t => t * t * (3 - 2 * t), a = e(x - X), b = e(y - Y), c = e(z - Z);
      const q = (i, j, k) => h((X + i) % f, (Y + j) % f, (Z + k) % f, s), m = (p, r, t) => p + (r - p) * t;
      return m(m(m(q(0, 0, 0), q(1, 0, 0), a), m(q(0, 1, 0), q(1, 1, 0), a), b), m(m(q(0, 0, 1), q(1, 0, 1), a), m(q(0, 1, 1), q(1, 1, 1), a), b), c);
    };
    const wor = (x, y, z, f, s) => {
      x *= f; y *= f; z *= f; const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); let m = 9;
      for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) {
        const a = (X + i + f) % f, b = (Y + j + f) % f, c = (Z + k + f) % f;
        const dx = X + i + h(a, b, c, s) - x, dy = Y + j + h(a, b, c, s + 1) - y, dz = Z + k + h(a, b, c, s + 2) - z; m = Math.min(m, dx * dx + dy * dy + dz * dz);
      }
      return 1 - Math.min(1, Math.sqrt(m));
    };
    let i = 0;
    for (let z = 0; z < N; z++) for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const a = x / N, b = y / N, c = z / N;
      d3[i++] = 255 * (val(a, b, c, 4, 1) * .55 + val(a, b, c, 8, 2) * .3 + val(a, b, c, 16, 3) * .15);
      d3[i++] = 255 * (wor(a, b, c, 4, 4) * .65 + wor(a, b, c, 8, 5) * .35);
      d3[i++] = 255 * (wor(a, b, c, 6, 6) * .5 + wor(a, b, c, 12, 7) * .5);
      d3[i++] = 255;
    }
  }
  const tex3 = new THREE.Data3DTexture(d3, N, N, N); Object.assign(tex3, { format: THREE.RGBAFormat, minFilter: LIN, magFilter: LIN, wrapS: REP, wrapT: REP, wrapR: REP, unpackAlignment: 1, needsUpdate: true });

  // ---------- uniformes compartidos ----------
  const NL = 6, tamCielo = movil ? [1536, 320] : [2048, 448];
  const cielos = [0, 1, 2].map(() => rt(...tamCielo, { wrapS: REP }));
  const env = rt(64, 32, { wrapS: REP }), bru = rt(128, 2, { wrapS: REP });
  const U = {
    tiempo: u(0), uSol: u(new V3(0, .2, -1).normalize()), uSolC: u(new V3(1, 1, 1)), uAmbN: u(new V3()),
    uCA: u(cielos[0].texture), uCB: u(cielos[1].texture), uCM: u(1), uEnv: u(env.texture), uBru: u(bru.texture), uN3: u(tex3), uCob: u(0), uNiebla: u(1),
    uAlt: u(null), uLP: u(Array.from({ length: NL }, () => new THREE.Vector4())), uLC: u(Array.from({ length: NL }, () => new V3())),
    uSM: u(null), uSMat: u(new THREE.Matrix4()), uPBR: u(1), uDetalle: u(1),
  };
  const MUNDO = 1800;
  const CIELO = `
uniform sampler2D uCA,uCB,uEnv,uBru; uniform float uCM,uNiebla; uniform vec3 uSol,uSolC,uAmbN;
vec2 cUV(vec3 d){ return vec2(atan(d.z,d.x)*.1591549+.5, sqrt(clamp(d.y,0.,1.))*.992+.004); }
vec4 cielo(vec3 d){ vec2 c=cUV(d); return mix(texture2D(uCA,c),texture2D(uCB,c),uCM); }
vec3 luzAmb(vec3 n){ vec3 e=texture2D(uEnv,cUV(vec3(n.x,max(n.y,.0),n.z))).rgb; return e*mix(1.,.4,clamp(-n.y,0.,1.))+uAmbN; }
vec3 bruma(vec3 c,vec3 p){ vec3 d=p-cameraPosition; float L=length(d); d/=L; vec3 f=texture2D(uBru,vec2(atan(d.z,d.x)*.1591549+.5,.5)).rgb;
  return mix(f,c,exp(-L*.00022*uNiebla*(1.+uNiebla)*exp(-max(p.y,0.)*.004))); }`;
  const LUCES = `uniform vec4 uLP[${NL}]; uniform vec3 uLC[${NL}];`;
  const SOMBRA = `uniform highp sampler2D uSM; uniform mat4 uSMat;
float sombra(vec3 p,float b){ vec3 q=(uSMat*vec4(p,1.)).xyz*.5+.5; if(any(lessThan(q,vec3(0.)))||any(greaterThan(q,vec3(1.)))) return 1.; float s=0.;
 for(int i=0;i<4;i++){ vec2 o=vec2(float(i%2),float(i/2))-.5; s+=step(q.z-b,texture2D(uSM,q.xy+o*.0011).r); } return s*.25; }`;
  const BRDF = `
float ggx(vec3 N,vec3 V,vec3 L,float r){ vec3 H=normalize(V+L); float a=r*r,a2=a*a,nh=max(dot(N,H),0.),nv=max(dot(N,V),.02),nl=max(dot(N,L),0.);
 float d=nh*nh*(a2-1.)+1.; float k=a*.5; return a2/(3.1416*d*d)*nl/(4.*(nv*(1.-k)+k)*(nl*(1.-k)+k)); }`;

  const ph = (id) => { const t = TECNICAS.find(x => x.id === id); return t.ctx + codigo[id]; };

  // ---------- cielo + nubes en un mapa panorámico ----------
  const matCielo = pase('', { ...U, uOnA: u(1), uOnN: u(1) });
  matCielo.vertexShader = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const fragCielo = () => `${LIB} varying vec2 vUv; uniform vec3 uSol,uSolC,uAmbN; uniform float uOnA,uOnN;
${ph('atm')}
${ph('nub')}
const float B0=1400.,B1=3300.;
float capa(float y,float r){ float R=TIERRA; float b=R*y; return -b+sqrt(b*b+2.*R*r+r*r); }
void main(){
  float a=(vUv.x-.5)*6.2831853, y=clamp((vUv.y-.004)/.992,0.,1.); y*=y; float r=sqrt(1.-y*y); vec3 d=vec3(cos(a)*r,y,sin(a)*r);
  vec3 c=uOnA>.5?atmosfera(d,uSol):mix(vec3(.62,.72,.8),vec3(.12,.3,.6),y)*smoothstep(-.1,.25,uSol.y);
  c+=uAmbN*(1.-.5*y);
  float T=1.;
  if(uOnN>.5){
    float t0=capa(y,B0),t1=min(capa(y,B1),t0+9000.),dt=(t1-t0)/40.; float t=t0+dt*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
    float mu=dot(d,uSol); float fase=mix(.0796*(1.-.36)/pow(1.36-1.2*mu,1.5),.0796*(1.-.09)/pow(1.09+.6*mu,1.5),.4);
    vec3 zen=uOnA>.5?atmosfera(normalize(vec3(.2,1.,.1)),uSol):vec3(.2,.35,.6); vec3 amb=zen*1.6+uAmbN+c*.25;
    vec3 S=vec3(0.); float tm=0.,pw=0.;
    for(int i=0;i<40;i++){
      vec3 p=d*t; float h=(p.y+dot(p.xz,p.xz)/(2.*TIERRA)-B0)/(B1-B0); float n=nube(p,h);
      if(n>.004){ float s=0.; for(int j=1;j<=4;j++){ float q=pow(float(j),1.7)*70.; vec3 pl=p+uSol*q; s+=nube(pl,h+uSol.y*q/(B1-B0)+q*.00002)*q*.5; }
        float k=n*.011; float luz=exp(-s*.011)+.35*exp(-s*.0022); luz*=1.-.65*exp(-n*6.);
        vec3 L=uSolC*luz*fase*3.2+amb*(.45+.55*h); float at=exp(-k*dt); S+=T*(1.-at)*L; tm+=T*(1.-at)*t; pw+=T*(1.-at); T*=at; if(T<.01) break; }
      t+=dt; }
    float lejos=exp(-(pw>0.?tm/pw:0.)/26000.); S=mix(c*(1.-T),S,lejos); T=mix(1.,T,mix(.35,1.,lejos)); if(pw>0.) S*=1.;
    c=c*T+S*step(.0001,1.-T);
  }
  gl_FragColor=vec4(min(c,vec3(60.)),T);
}`;
  const matEnv = pase(`${LIB} varying vec2 vUv; ${CIELO}
void main(){ float a=(vUv.x-.5)*6.2831853,y=clamp((vUv.y-.004)/.992,0.,1.); y*=y; float r=sqrt(1.-y*y); vec3 N=vec3(cos(a)*r,y,sin(a)*r);
 vec3 t=normalize(cross(N,vec3(.01,.3,1.))),b=cross(N,t),s=vec3(0.); for(int i=0;i<64;i++){ float f=(float(i)+.5)/64.,g=float(i)*2.39996; float q=sqrt(f); vec3 d=t*cos(g)*q+b*sin(g)*q+N*sqrt(1.-f);
 s+=d.y>0.?min(cielo(d).rgb,vec3(4.)):vec3(.02,.05,.06)*uSolC*.1; } gl_FragColor=vec4(s/64.,1.); }`, U);
  const matBru = pase(`varying vec2 vUv; uniform sampler2D uCB; void main(){ vec3 s=vec3(0.); float w=0.; for(int i=-6;i<=6;i++) for(int j=0;j<6;j++){ float g=exp(-float(i*i)*.06); s+=g*min(texture2D(uCB,vec2(vUv.x+float(i)*.006,.05+float(j)*.045)).rgb,vec3(6.)); w+=g; } gl_FragColor=vec4(s/w,1.); }`, U);
  let ficha = 0; const FICHAS = movil ? 32 : 24; const orden = [0, 1, 2];
  function ladrillo(i, n) {
    const d = cielos[orden[2]], [w, h] = tamCielo, a = Math.floor(w * i / n), b = Math.floor(w * (i + 1) / n);
    d.scissorTest = true; d.scissor.set(a, 0, b - a, h); pintar(matCielo, d);
  }
  // orden = [anterior, actual, en construcción]
  function giro() { const [a, b, c] = orden; orden[0] = b; orden[1] = c; orden[2] = a; U.uCA.value = cielos[b].texture; U.uCB.value = cielos[c].texture; }
  function cieloCompleto() { ladrillo(0, 1); giro(); U.uCA.value = U.uCB.value; U.uCM.value = 1; pintar(matEnv, env); pintar(matBru, bru); ficha = 0; }
  function cieloPaso() {
    ladrillo(ficha, FICHAS); ficha++;
    if (ficha >= FICHAS) { giro(); ficha = 0; U.uCM.value = 0; pintar(matEnv, env); pintar(matBru, bru); }
    U.uCM.value = Math.min(1, ficha / FICHAS);
  }

  // ---------- lectura de datos calculados en GPU ----------
  const EMP = `vec4 empaca(float v){ float x=floor(clamp((v+1000.)/2000.,0.,1.)*16777215.); return vec4(floor(x/65536.),floor(mod(x/256.,256.)),mod(x,256.),255.)/255.; }`;
  function leer(w, h, frag, un) {
    const d = new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const m = pase(frag, un || {}); pintar(m, d); const b = new Uint8Array(w * h * 4); R.readRenderTargetPixels(d, 0, 0, w, h, b); d.dispose(); m.dispose();
    const r = new Float32Array(w * h); for (let i = 0; i < r.length; i++) r[i] = (b[i * 4] * 65536 + b[i * 4 + 1] * 256 + b[i * 4 + 2]) / 16777215 * 2000 - 1000; return r;
  }

  // ---------- terreno ----------
  const TN = movil ? 256 : 320; let alturas = null; const mundo = new THREE.Scene();
  const altTex = new THREE.DataTexture(new Uint16Array(TN * TN), TN, TN, THREE.RedFormat, HF); altTex.minFilter = altTex.magFilter = LIN; U.uAlt.value = altTex;
  function alturaEn(x, z) {
    const f = (x / MUNDO + .5) * (TN - 1), g = (z / MUNDO + .5) * (TN - 1), i = Math.floor(f), j = Math.floor(g);
    if (i < 0 || j < 0 || i >= TN - 1 || j >= TN - 1) return -40; const a = f - i, b = g - j, H = alturas, k = j * TN + i;
    return (H[k] * (1 - a) + H[k + 1] * a) * (1 - b) + (H[k + TN] * (1 - a) + H[k + TN + 1] * a) * b;
  }

  // ---------- texturas PBR horneadas ----------
  function hornear(cod) {
    const a = rt(512, 512, { type: THREE.UnsignedByteType, wrapS: REP, wrapT: REP, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
    const b = a.clone(); const cab = `${LIB} varying vec2 vUv; ${cod}\n`;
    const m1 = pase(cab + `void main(){ vec3 c;float r,m,h; material(vUv,c,r,m,h); gl_FragColor=vec4(c,h*.5+.5); }`, {});
    const m2 = pase(cab + `float H(vec2 p){ vec3 c;float r,m,h; material(p,c,r,m,h); return h; }
void main(){ vec3 c;float r,m,h; material(vUv,c,r,m,h); float e=1./512.; gl_FragColor=vec4(r,m,clamp(vec2(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)),H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)))*2.+.5,0.,1.)); }`, {});
    pintar(m1, a); pintar(m2, b); m1.dispose(); m2.dispose(); return [a, b];
  }
  const ROCA = `void material(vec2 uv,out vec3 c,out float r,out float m,out float h){ float a=mosaico(uv,5.),b=mosaico(uv+.4,16.); float v=1.-abs(2.*a-1.); h=v*.9+b*.7; c=mix(vec3(.62,.58,.53),vec3(1.05,1.,.93),b)*mix(.6,1.1,v); r=.92-.2*v; m=0.; }`;
  const texR = hornear(ROCA); let texC = hornear(codigo.pbr);

  const PBR_V = `attribute vec3 aCol; attribute vec4 aMat; varying vec3 vO,vNO,vN,vP,vC; varying vec4 vM;
void main(){ mat4 m=modelMatrix;
#ifdef USE_INSTANCING
 m=m*instanceMatrix;
#endif
 vO=position; vNO=normal; vN=mat3(m)*normal; vec4 w=m*vec4(position,1.); vP=w.xyz; vC=aCol; vM=aMat; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const PBR_F = `${LIB} varying vec3 vO,vNO,vN,vP,vC; varying vec4 vM; ${CIELO}${LUCES}${SOMBRA}${BRDF}
uniform sampler2D uTA,uTB; uniform vec3 uEmi,uTinte; uniform float uEsc,uMasc,uPBR,uDetalle,tiempo;
void main(){
  vec3 N=normalize(vN),V=normalize(cameraPosition-vP); if(dot(N,V)<0.&&!gl_FrontFacing) N=-N;
  vec3 w=pow(abs(normalize(vNO)),vec3(4.)); w/=w.x+w.y+w.z; vec3 q=vO*uEsc;
  vec4 ax=texture2D(uTA,q.zy),ay=texture2D(uTA,q.xz),az=texture2D(uTA,q.xy),bx=texture2D(uTB,q.zy),by=texture2D(uTB,q.xz),bz=texture2D(uTB,q.xy);
  vec4 A=ax*w.x+ay*w.y+az*w.z,B=bx*w.x+by*w.y+bz*w.z; float k=vM.x*uPBR;
  vec3 alb=vC*uTinte*mix(vec3(1.),A.rgb,k); float ro=mix(vM.y,B.r*mix(1.,vM.y*2.,.3),k),me=mix(vM.z,max(vM.z,B.g),k);
  vec3 g=vec3(0.,bx.w-.5,bx.z-.5)*w.x+vec3(by.z-.5,0.,by.w-.5)*w.y+vec3(bz.z-.5,bz.w-.5,0.)*w.z;
  #ifdef TERRENO
   vec3 q2=q*.13; float mac=texture2D(uTA,q2.xz).a; vec3 g2=vec3(texture2D(uTB,q2.xz).z-.5,0.,texture2D(uTB,q2.xz).w-.5)*w.y+vec3(0.,texture2D(uTB,q2.zy).w-.5,texture2D(uTB,q2.zy).z-.5)*w.x+vec3(texture2D(uTB,q2.xy).z-.5,texture2D(uTB,q2.xy).w-.5,0.)*w.z; g+=g2*1.6;
   float pend=N.y+(mac-.6)*.35; float n1=fbm(vP.xz*.03); vec3 roca=mix(vec3(.17,.155,.14),vec3(.3,.265,.225),n1)*mix(vec3(1.),A.rgb,uPBR);
   vec3 pasto=mix(vec3(.035,.06,.018),vec3(.1,.105,.03),fbm(vP.xz*.09))*mix(.7,1.2,A.a); vec3 arena=vec3(.46,.38,.27)*mix(.9,1.05,A.a);
   alb=mix(roca,pasto,smoothstep(.68,.84,pend)); float ar=smoothstep(5.,1.8,vP.y+(mac-.5)*4.)*smoothstep(.6,.85,N.y); alb=mix(alb,arena,ar); g*=1.-ar*.8;
   float moj=smoothstep(1.6,.3,vP.y); alb*=mix(1.,.38,moj); ro=mix(.95,.35,moj); me=0.;
  #endif
  g*=vec3(1.); N=normalize(N-g*k*uDetalle*1.4);
  if(uPBR<.5){ alb=vec3(.5); ro=.8; me=0.; }
  ro=clamp(ro,.06,1.);
  vec3 F0=mix(vec3(.04),alb,me),dif=alb*(1.-me); float nv=max(dot(N,V),0.);
  float nl=max(dot(N,uSol),0.); float s=nl>0.?sombra(vP,.0016):0.; s*=mix(.15,1.,cielo(uSol).a);
  vec3 H=normalize(V+uSol); vec3 Fs=F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.);
  vec3 c=uSolC*s*(dif*nl/3.1416+Fs*ggx(N,V,uSol,ro));
  vec3 F=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.); vec3 r=reflect(-V,N);
  vec3 cr=r.y>0.?mix(cielo(r).rgb,luzAmb(r),smoothstep(.1,.6,ro)):luzAmb(vec3(r.x,0.,r.z))*mix(.8,.25,-r.y);
  #ifdef TERRENO
   cr*=.5;
  #endif
  c+=dif*luzAmb(N)+cr*F;
  for(int i=0;i<${NL};i++){ vec3 L=uLP[i].xyz-vP; float d2=dot(L,L)+.6; L=normalize(L); c+=uLC[i]*uLP[i].w/d2*(dif*max(dot(N,L),0.)/3.1416+F0*ggx(N,V,L,max(ro,.2))); }
  #ifdef HOJA
   c+=uSolC*dif*.25*pow(max(dot(-V,uSol),0.),3.);
  #endif
  c+=vM.w>1.5?uEmi*(vM.w-1.):vC*vM.w*9.;
  gl_FragColor=vec4(bruma(c,vP),uMasc);
}`;
  const mats = [];
  function matPBR(tex, esc, o = {}, def = {}) {
    const m = new THREE.ShaderMaterial({ vertexShader: PBR_V, fragmentShader: PBR_F, defines: def, side: o.side ?? THREE.FrontSide,
      uniforms: { ...U, uTA: u(tex[0].texture), uTB: u(tex[1].texture), uEmi: u(new V3()), uTinte: u(o.tinte ?? new V3(1, 1, 1)), uEsc: u(esc), uMasc: u(o.masc ?? 1) } });
    mats.push(m); return m;
  }

  const mTerr = matPBR(texR, .06, {}, { TERRENO: 1 }); const terreno = new THREE.Mesh(new THREE.BufferGeometry(), mTerr); terreno.frustumCulled = false; mundo.add(terreno);
  const mods = geometrias(THREE);
  const mHoja = matPBR(texR, .5, {}, { HOJA: 1 }), arboles = new THREE.InstancedMesh(mods.pino, mHoja, movil ? 700 : 1400); arboles.frustumCulled = false; mundo.add(arboles);
  const mFaro = matPBR(texR, .12); const faro = new THREE.Mesh(mods.faro, mFaro); mundo.add(faro);
  const haces = new THREE.Mesh(mods.haz, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uF: u(0) }, vertexShader: 'varying float vD; varying vec3 vN,vW; void main(){ vD=abs(position.x)/260.; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=mat3(modelMatrix)*normal; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: 'varying float vD; varying vec3 vN,vW; uniform float uF; void main(){ float r=abs(dot(normalize(vN),normalize(cameraPosition-vW))); gl_FragColor=vec4(vec3(1.,.86,.6)*uF*pow(r,2.)*pow(max(1.-vD,0.),2.)*exp(-vD*3.),0.); }' }));
  haces.frustumCulled = false; mundo.add(haces);

  function generarMundo() {
    alturas = leer(TN, TN, `${LIB}${EMP} varying vec2 vUv; ${codigo.geo}
void main(){ vec2 p=(floor(vUv*${TN}.)/${TN - 1}.-.5)*${MUNDO}.; float b=max(abs(p.x),abs(p.y)); float h=altura(p); h=mix(h,-40.,smoothstep(780.,890.,b)); gl_FragColor=empaca(clamp(h,-40.,600.)); }`);
    for (let i = 0; i < alturas.length; i++) altTex.image.data[i] = THREE.DataUtils.toHalfFloat(alturas[i]); altTex.needsUpdate = true;
    const pos = new Float32Array(TN * TN * 3), idx = [];
    for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) { const k = j * TN + i; pos[k * 3] = (i / (TN - 1) - .5) * MUNDO; pos[k * 3 + 1] = alturas[k]; pos[k * 3 + 2] = (j / (TN - 1) - .5) * MUNDO; }
    for (let j = 0; j < TN - 1; j++) for (let i = 0; i < TN - 1; i++) { const a = j * TN + i, b = a + 1, c = a + TN, d = c + 1; if (Math.max(alturas[a], alturas[b], alturas[c], alturas[d]) > -5) ((i + j) & 1) ? idx.push(a, c, b, b, c, d) : idx.push(a, c, d, a, d, b); }
    terreno.geometry.dispose(); const g = terreno.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1)); g.computeVertexNormals();
    g.setAttribute('aCol', new THREE.BufferAttribute(new Float32Array(TN * TN * 3).fill(.4), 3)); const am = new Float32Array(TN * TN * 4); for (let i = 0; i < TN * TN; i++) { am[i * 4] = 1; am[i * 4 + 1] = .9; } g.setAttribute('aMat', new THREE.BufferAttribute(am, 4));
    // árboles y faro
    let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(); let n = 0;
    for (let t = 0; t < 40000 && n < arboles.instanceMatrix.count; t++) {
      const x = (rnd() - .5) * 1500, z = (rnd() - .5) * 1500, h = alturaEn(x, z); if (h < 6 || h > 95) continue;
      const p = Math.hypot(alturaEn(x + 4, z) - h, alturaEn(x, z + 4) - h) / 4; if (p > .62) continue;
      const e = 1.5 + rnd() * 1.6; M.compose(new V3(x, h - .5, z), Q.setFromEuler(E.set(0, rnd() * 6.28, 0)), new V3(e, e * (.9 + rnd() * .5), e)); arboles.setMatrixAt(n++, M);
    }
    arboles.count = n; arboles.instanceMatrix.needsUpdate = true;
    let mj = null, mp = -1e9;
    for (let a = -1.15; a < 1.15; a += .03) for (let r = 215; r < 520; r += 8) { const x = Math.sin(a) * r, z = -Math.cos(a) * r, h = alturaEn(x, z); if (h < 3 || h > 45) continue; const pu = h * .5 - r * .1 - Math.abs(a - .3) * 12 - Math.abs(alturaEn(x + 6, z) - h) * 2; if (pu > mp) { mp = pu; mj = [x, h, z]; } }
    faro.visible = haces.visible = !!mj; if (mj) { faro.position.set(mj[0], mj[1] - 1.5, mj[2]); haces.position.set(mj[0], mj[1] + 24.2, mj[2]); }
  }

  // ---------- olas ----------
  const olas = []; const uW = u(Array.from({ length: 10 }, () => new THREE.Vector4())), uQ = u(new Float32Array(10)); let fuerzaMar = 1;
  let crudas = null;
  function leerOlas() { crudas = leer(10, 4, `${LIB}${EMP} varying vec2 vUv; ${codigo.ola}\nvoid main(){ vec4 o=ola(floor(vUv.x*10.)); float f=floor(vUv.y*4.); gl_FragColor=empaca(f<.5?o.x:f<1.5?o.y:f<2.5?o.z:o.w); }`); ajustarOlas(); }
  function ajustarOlas() {
    const f = activo.ola ? fuerzaMar : 0;
    for (let i = 0; i < 10; i++) { const L = Math.max(.6, Math.abs(crudas[i])), A = Math.min(crudas[10 + i], 12) * f, a = crudas[20 + i] * Math.PI / 180, k = 2 * Math.PI / L;
      const q = Math.min(1, Math.max(0, crudas[30 + i])); olas[i] = { dx: Math.sin(a), dz: -Math.cos(a), k, A, w: Math.sqrt(G * k), Q: A > 0 ? q * Math.min(1, 1 / (Math.abs(A) * k * 4)) : 0 };
      uW.value[i].set(olas[i].dx, olas[i].dz, k, A); uQ.value[i] = olas[i].Q; }
  }
  function marEn(x, z, t, o) { // altura real de la superficie en (x, z)
    let px = x, pz = z, y = 0;
    for (let it = 0; it < 3; it++) { let X = 0, Z = 0; y = 0; for (const w of olas) { const f = w.k * (w.dx * px + w.dz * pz) - w.w * t, c = Math.cos(f); X += w.Q * w.A * w.dx * c; Z += w.Q * w.A * w.dz * c; y += w.A * Math.sin(f); } px = x - X; pz = z - Z; }
    return y;
  }

  // ---------- normales finas y estela ----------
  const fino = rt(512, 512, { wrapS: REP, wrapT: REP, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 4 });
  pintar(pase(`${LIB} varying vec2 vUv; float H(vec2 p){ float a=mosaico(p,10.); return a+.22*(1.-abs(2.*mosaico(p+.37,14.)-1.)); }
void main(){ float e=1./512.; gl_FragColor=vec4(H(vUv),(H(vUv+vec2(e,0.))-H(vUv-vec2(e,0.)))*24.,(H(vUv+vec2(0.,e))-H(vUv-vec2(0.,e)))*24.,mosaico(vUv+.7,22.)); }`, {}), fino);
  const EST = 128; let estA = rt(256, 256), estB = rt(256, 256); const estO = new V2();
  const mEst = pase(`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uD,uO; uniform vec4 uB; uniform float uV,dt; uniform float tiempo;
void main(){ vec2 q=vUv+uD; float e=1./256.; float a=texture2D(uT,q).r; float m=(texture2D(uT,q+vec2(e,0.)).r+texture2D(uT,q-vec2(e,0.)).r+texture2D(uT,q+vec2(0.,e)).r+texture2D(uT,q-vec2(0.,e)).r)*.25;
 if(any(lessThan(q,vec2(0.)))||any(greaterThan(q,vec2(1.)))) a=m=0.; a=mix(a,m,min(1.,dt*2.2))*exp(-dt*.22);
 vec2 p=(vUv-.5)*${EST}.+uO-uB.xy; vec2 f=uB.zw,s=vec2(-f.y,f.x); vec2 l=vec2(dot(p,s),dot(p,f));
 float v=clamp(uV/10.,0.,2.); float g=smoothstep(1.7,.2,abs(l.x))*smoothstep(2.4,.6,abs(l.y+5.)); float pr=smoothstep(1.,.1,abs(abs(l.x)-.9-(2.-l.y)*.22))*smoothstep(3.6,2.,abs(l.y-1.));
 a=max(a,v*(g*1.1+pr*.7)); gl_FragColor=vec4(a,0.,0.,1.); }`, { uT: u(null), uD: u(new V2()), uO: u(estO), uB: u(new THREE.Vector4()), uV: u(0), dt: u(.016), tiempo: U.tiempo });

  // ---------- mar ----------
  const geoMar = new THREE.BufferGeometry();
  {
    const A = movil ? 176 : 288, B = movil ? 170 : 260, R0 = 7000, K = 7.2, p = [], ix = [];
    for (let j = 0; j <= B; j++) { const r = R0 * (Math.exp(K * j / B) - 1) / (Math.exp(K) - 1); for (let i = 0; i < A; i++) { const a = (i + (j & 1) * .5) / A * 2 * Math.PI; p.push(Math.cos(a) * r, 0, Math.sin(a) * r); } }
    for (let j = 0; j < B; j++) for (let i = 0; i < A; i++) { const a = j * A + i, b = j * A + (i + 1) % A, c = a + A, d = b + A; ix.push(a, b, c, b, d, c); }
    geoMar.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); geoMar.setIndex(ix);
  }
  const mMar = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...U, uW, uQ, uC: u(new V2()), uFino: u(fino.texture), uEst: u(null), uEO: u(estO), uMar: u(1) },
    vertexShader: `uniform vec4 uW[10]; uniform float uQ[10]; uniform vec2 uC; uniform float tiempo; uniform sampler2D uAlt; varying vec2 vQ; varying vec3 vP; varying float vF; ${CIELO} varying float vS;
void main(){ vec2 q=position.xz+uC; float L=length(position.xz); vec3 p=vec3(q.x,0.,q.y); float prof=-texture2D(uAlt,q/${MUNDO}.+.5).r; if(any(greaterThan(abs(q),vec2(${MUNDO / 2}.)))) prof=40.; float at=clamp(prof/9.,.12,1.); vF=at;
 for(int i=0;i<10;i++){ vec4 w=uW[i]; float f=w.z*dot(w.xy,q)-sqrt(9.81*w.z)*tiempo; float A=w.w*at*exp(-L*w.z*.0035); p.xz+=uQ[i]*A*w.xy*cos(f); p.y+=A*sin(f); }
 vQ=q; vP=p; vS=mix(.12,1.,cielo(uSol).a); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `${LIB} uniform vec4 uW[10]; uniform float uQ[10]; uniform float tiempo,uMar; uniform sampler2D uAlt,uFino,uEst; uniform vec2 uEO; varying vec2 vQ; varying vec3 vP; varying float vF,vS; ${CIELO}${LUCES}${SOMBRA}${BRDF}
void main(){
  vec3 D=cameraPosition-vP; float L=length(D); vec3 V=D/L; vec3 n=vec3(0.,1.,0.); float cres=0.;
  for(int i=0;i<10;i++){ vec4 w=uW[i]; float f=w.z*dot(w.xy,vQ)-sqrt(9.81*w.z)*tiempo; float A=w.w*vF*exp(-L*w.z*.0025),s=sin(f); n.xz-=w.xy*w.z*A*cos(f); n.y-=uQ[i]*w.z*A*s; cres+=uQ[i]*w.z*A*s; }
  vec2 d1=texture2D(uFino,vQ*.043+vec2(.011,.017)*tiempo).yz,d2=texture2D(uFino,vQ.yx*.117-vec2(.023,.013)*tiempo).zy,d3=texture2D(uFino,vQ*.0091-vec2(.002,.003)*tiempo).yz;
  float cerca=exp(-L*.006); n.xz+=((d1*.11+d2*.085)*mix(.25,1.,cerca)+d3*.10)*uMar; vec3 N=normalize(n); if(dot(N,V)<0.02) N=normalize(N+V*(.03-dot(N,V)));
  float ro=mix(.26,.07,exp(-L*.004));
  float prof=-texture2D(uAlt,vQ/${MUNDO}.+.5).r; if(any(greaterThan(abs(vQ),vec2(${MUNDO / 2}.)))) prof=40.;
  vec3 amb=luzAmb(vec3(0.,1.,0.)); vec3 sol=uSolC*vS*max(uSol.y+.05,0.); float so=L<90.?sombra(vP,.004):1.;
  vec3 ilu=sol*.35*mix(.5,1.,so)+amb; float pr=max(prof+vP.y*.5,0.);
  vec3 hondo=vec3(.004,.022,.030),bajo=vec3(.035,.17,.155); vec3 agua=mix(bajo,hondo,1.-exp(-pr*.16)); agua=mix(vec3(.2,.19,.13),agua,1.-exp(-pr*.9));
  float cr=max(vP.y+.35,0.)*uMar; agua+=vec3(.012,.075,.062)*cr*(.35+1.8*pow(max(dot(-V,uSol),0.),4.))*max(0.,1.-N.y*.55);
  vec3 c=agua*ilu;
  float F=.02+.98*pow(1.-max(dot(N,V),0.),5.); F*=mix(1.,.72,smoothstep(200.,3000.,L));
  vec3 r=reflect(-V,N); r.y=abs(r.y)+.012; c=mix(c,mix(cielo(normalize(r)).rgb,luzAmb(r),ro*.9),F);
  vec3 H=normalize(V+uSol); c+=uSolC*vS*so*(.02+.98*pow(1.-max(dot(V,H),0.),5.))*min(ggx(N,V,uSol,ro),40.);
  for(int i=0;i<${NL};i++){ vec3 l=uLP[i].xyz-vP; float q2=dot(l,l)+1.5; l=normalize(l); vec3 h=normalize(V+l); float f=.03+.97*pow(1.-max(dot(V,h),0.),5.); c+=uLC[i]*uLP[i].w*(f*min(ggx(N,V,l,max(ro,.16)),30.)/sqrt(q2)*.25+agua*2.*max(dot(N,l),0.)/q2); }
  float tx=texture2D(uFino,vQ*.09+d1*.02).r*.6+texture2D(uFino,vQ*.31).w*.55;
  float es=smoothstep(.34,.75,cres+tx*.28-.12)*.75*uMar;
  float orilla=smoothstep(2.2,.2,pr+sin(tiempo*.9+tx*9.+prof*2.4)*.55); es=max(es,orilla*smoothstep(.32,.7,tx+orilla*.25)*step(-3.,prof));
  vec2 eu=(vQ-uEO)/${EST}.+.5; float e=texture2D(uEst,eu).r*step(max(abs(eu.x-.5),abs(eu.y-.5)),.495); float tt=clamp((tx-.42)/.36,0.,1.); es=max(es,smoothstep(.95-e*.72,1.45-e*.72,tt+.22)*min(1.,e*2.));
  vec3 esp=vec3(.82,.86,.88)*(uSolC*vS*so*max(dot(normalize(N+vec3(0.,.6,0.)),uSol),0.)/3.1416+amb); for(int i=0;i<${NL};i++){ vec3 l=uLP[i].xyz-vP; esp+=uLC[i]*uLP[i].w/(dot(l,l)+1.5)*.25; }
  c=mix(c,esp,clamp(es*mix(.4,1.,exp(-L*.004)),0.,.95));
  gl_FragColor=vec4(bruma(c,vP),1.);
}` });
  const mar = new THREE.Mesh(geoMar, mMar); mar.frustumCulled = false; mundo.add(mar);

  // ---------- cúpula ----------
  const mCup = new THREE.ShaderMaterial({ depthWrite: false, uniforms: { ...U, uIV: u(new THREE.Matrix4()) },
    vertexShader: 'uniform mat4 uIV; varying vec3 vD; void main(){ vec4 p=uIV*vec4(position.xy,1.,1.); vD=p.xyz/p.w-cameraPosition; gl_Position=vec4(position.xy,1.,1.); }',
    fragmentShader: `${LIB}${CIELO} varying vec3 vD; void main(){ vec3 d=normalize(vD); vec3 q1=normalize(cross(d,vec3(.01,1.,.02)))*.0026,q2=cross(q1,d); vec4 c=(cielo(normalize(d+q1))+cielo(normalize(d-q1))+cielo(normalize(d+q2))+cielo(normalize(d-q2)))*.25; float m=dot(d,uSol);
 float disco=smoothstep(.99994,.99998,m); c.rgb+=uSolC*disco*30.*c.a*step(0.,d.y);
 vec3 q=floor(d*260.); float e=azar2(q.xy+q.z*17.3); vec3 f=fract(d*260.)-.5; float osc=smoothstep(.09,.01,dot(c.rgb,vec3(.33))); c.rgb+=step(.9965,e)*smoothstep(.4,.05,length(f))*osc*c.a*.35*smoothstep(0.,.25,d.y)*(e-.996)*300.;
 gl_FragColor=vec4(c.rgb,1.); }` });
  const cupula = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mCup); cupula.frustumCulled = false; cupula.renderOrder = 5; mundo.add(cupula);

  // ---------- barco, balizas y rocas ----------
  const mBarco = matPBR(texC, .33, { masc: 0, side: THREE.DoubleSide }); const barco = new THREE.Mesh(mods.barco, mBarco); barco.frustumCulled = false; mundo.add(barco);
  const radar = new THREE.Mesh(mods.radar, mBarco); radar.position.copy(mods.posRadar); barco.add(radar);
  const mRoca = matPBR(texR, .55); const mBalizaBase = () => { const m = matPBR(texC, .4); return m; };
  for (const o of [barco, radar, faro]) o.layers.enable(1);

  // ---------- ondas de radio: aros que se abren sobre el agua ----------
  // estilo 0 = aro simple (balizas), 1 = punteado (Urraca), 2 = doble (tu barco): no dependen solo del color.
  const gOnda = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), VIDA = 2.6;
  const ondas = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(gOnda, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uC: u(new V3()), uA: u(0), uR: u(1), uE: u(0) }, vertexShader: 'varying vec2 vQ; void main(){ vQ=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vQ; uniform vec3 uC; uniform float uA,uR,uE; float aro(float d){ return exp(-d*d*3.); } void main(){ float r=length(vQ)*uR,f=uR*.94; float a=aro(r-f); if(uE>1.5) a+=aro(r-f+3.); else if(uE>.5) a*=step(.4,fract(atan(vQ.y,vQ.x)*3.8197)); gl_FragColor=vec4(uC*a*uA,0.); }' })); m.visible = false; m.frustumCulled = false; m.renderOrder = 8; m.t = VIDA; mundo.add(m); return m; });
  function onda(x, z, c, estilo = 0, retraso = 0) { const m = ondas.reduce((p, q) => q.t > p.t ? q : p); m.t = -retraso; m.position.set(x, 1.5, z); m.material.uniforms.uC.value.copy(c); m.material.uniforms.uE.value = estilo; }
  function moverOndas(dt) { for (const m of ondas) { if (m.t < VIDA) m.t += dt; const k = m.t / VIDA; m.visible = k > 0 && k < 1; if (!m.visible) continue; const r = 3 + 52 * Math.sqrt(k); m.scale.setScalar(r); m.material.uniforms.uR.value = r; m.material.uniforms.uA.value = 2.6 * (1 - k) * (1 - k); } }

  // ---------- sombras ----------
  const sm = new THREE.WebGLRenderTarget(1024, 1024, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }); sm.depthTexture = new THREE.DepthTexture(1024, 1024, THREE.UnsignedIntType); U.uSM.value = sm.depthTexture;
  const cSol = new THREE.OrthographicCamera(-26, 26, 26, -26, 1, 260); cSol.layers.set(1); const mSom = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  function sombras(c) {
    const d = U.uSol.value; cSol.position.copy(c).addScaledVector(d.y < .03 ? new V3(d.x, .03, d.z) : d, 130); cSol.up.set(0, 1, 0); cSol.lookAt(c); cSol.updateMatrixWorld();
    U.uSMat.value.multiplyMatrices(cSol.projectionMatrix, cSol.matrixWorldInverse); U.uSM.value = null;
    mundo.overrideMaterial = mSom; R.setRenderTarget(sm); R.clear(); R.render(mundo, cSol); mundo.overrideMaterial = null; U.uSM.value = sm.depthTexture;
  }

  // ---------- partículas en GPU ----------
  const PN = movil ? 96 : 144; const nPar = () => new THREE.WebGLRenderTarget(PN, PN, { count: 2, type: HF, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  let pA = nPar(), pB = nPar();
  const uP = { ...U, tP: u(null), tV: u(null), uMov: u(new V3()), dt: u(.016), uDir: u(new V3(0, 0, -1)), uVel: u(0), uY: u(0), uEst: u(new THREE.Vector4()), uIni: u(1) };
  const mPar = pase('', uP, { glslVersion: THREE.GLSL3 });
  mPar.vertexShader = 'out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
  const fragPar = () => `${LIB} in vec2 vUv; layout(location=0) out vec4 oP; layout(location=1) out vec4 oV; uniform sampler2D tP,tV; uniform vec3 uMov,uDir; uniform float dt,uVel,uY,uIni; uniform vec4 uEst;
${ph('par')}
void main(){ vec4 P=texture(tP,vUv),W=texture(tV,vUv); float id=azar2(gl_FragCoord.xy); float tipo=step(.7,id); P.xyz-=uMov; P.w-=dt; vec3 p=P.xyz,v=W.xyz; float s=azar(id*91.7+fract(tiempo)*7.13),s2=azar(id*37.1+fract(tiempo*.7)*3.7),s3=azar(id*11.3+fract(tiempo*1.3)*5.1);
 if(uIni>.5||P.w<=0.){ vec3 lado=vec3(-uDir.z,0.,uDir.x);
  if(tipo<.5){ float q=clamp((uVel-3.)/14.,0.,1.); if(s<q*.35&&uIni<.5){ float l=s2>.5?1.:-1.; bool pr=s3<.72; p=(pr?uDir*(4.2-s2*2.2)+lado*l*(.35+s3*.6):-uDir*(4.6+s3)+lado*(s2-.5)*2.2)+vec3(0.,uY-.1,0.); v=uDir*uVel*(pr?.72:.35)+lado*l*(1.2+3.8*s3)*(pr?1.:.4)+vec3(0.,(1.6+4.2*s2)*(.45+q),0.); P.w=W.w=.5+s3*1.1; } else { p=vec3(0.,-90.,0.); v=vec3(0.); P.w=W.w=.02+s*.08; } }
  else if(uEst.w>0.&&s<.6){ float a=s2*6.283,z=s3*2.-1.; vec3 e=vec3(cos(a)*sqrt(1.-z*z),z,sin(a)*sqrt(1.-z*z)); p=uEst.xyz+e*.3; v=e*(3.+s*9.)+vec3(0.,4.,0.); P.w=W.w=1.+s2*1.8; }
  else { float a=s*6.283,r=6.+sqrt(s2)*48.; p=vec3(cos(a)*r,uY+.2+s3*5.,sin(a)*r); v=vec3(0.); P.w=W.w=2.+s3*5.; }
 }
 mover(p,v,tipo,P.w,dt); if(any(isnan(p))||any(isnan(v))) { p=vec3(0.,-90.,0.); v=vec3(0.); }
 oP=vec4(p,P.w); oV=vec4(v,W.w); }`;
  const gPun = new THREE.BufferGeometry(); { const a = new Float32Array(PN * PN * 3); for (let i = 0; i < PN * PN; i++) { a[i * 3] = (i % PN + .5) / PN; a[i * 3 + 1] = (Math.floor(i / PN) + .5) / PN; } gPun.setAttribute('position', new THREE.BufferAttribute(a, 3)); }
  const mPun = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { ...U, tP: u(null), tV: u(null), uO: u(new V3()), uH: u(400), uTam: u(1), uChispa: u(new V3(.4, 1, .8)), uNoche: u(0) },
    vertexShader: `${LIB} uniform sampler2D tP,tV; uniform vec3 uO; uniform float uH,uTam; varying float vT,vA; void main(){ vec4 P=texture2D(tP,position.xy),W=texture2D(tV,position.xy); float id=azar2(position.xy*${PN}.); vT=step(.7,id); float e=clamp(P.w/max(W.w,.01),0.,1.);
 vA=vT>.5?sin(e*3.1416)*mix(1.,3.,smoothstep(1.,4.,length(W.xyz))):e*.55; vec4 q=viewMatrix*vec4(P.xyz+uO,1.); gl_Position=projectionMatrix*q; float s=(vT>.5?.055:mix(.17,.04,e*fract(id*77.)))*uTam; gl_PointSize=clamp(s*uH/-q.z,1.2,46.); if(P.y<-50.) gl_Position=vec4(2.,2.,2.,1.); }`,
    fragmentShader: `${CIELO} varying float vT,vA; uniform vec3 uChispa; uniform float uNoche; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=smoothstep(1.,.2,r)*vA; if(vT>.5) gl_FragColor=vec4(uChispa*a*mix(.25,1.6,uNoche)*exp(-r*r*2.),0.); else { vec3 c=uSolC*.22+luzAmb(vec3(0.,1.,0.)); a*=.5; gl_FragColor=vec4(c*a,a); } }` });
  const puntos = new THREE.Points(gPun, mPun); puntos.frustumCulled = false; puntos.renderOrder = 9; mundo.add(puntos);

  // ---------- posproceso ----------
  let hdr, med, blo = [], W = 0, H = 0, ancho = 1, alto = 1, dpr = 1; const TOPE = Math.min(window.devicePixelRatio || 1, movil ? 1.6 : 1.75); let escala = movil ? .8 : 1;
  const mMov = pase('', { escena: u(null), uZ: u(null), uIVP: u(new THREE.Matrix4()), uPV: u(new THREE.Matrix4()), uBlur: u(1), uOn: u(1), uExp: u(1) });
  const fragMov = () => `varying vec2 vUv; ${ph('mov')}
uniform highp sampler2D uZ; uniform mat4 uIVP,uPV; uniform float uBlur,uOn,uExp;
void main(){ vec4 e=texture2D(escena,vUv); vec3 c=e.rgb; if(uOn>.5&&e.a>.5){ float z=texture2D(uZ,vUv).r; vec4 w=uIVP*vec4(vUv*2.-1.,z*2.-1.,1.); w/=w.w; vec4 p=uPV*w; vec2 v=(vUv-(p.xy/p.w*.5+.5))*uBlur*.45; float l=length(v); v*=min(1.,.06/max(l,1e-5)); if(l>.0006) c=desenfoque(vUv,v); }
 c=min(c*uExp,vec3(80.)); gl_FragColor=vec4(any(isnan(c))?vec3(0.):c,1.); }`;
  const mUmb = pase('', { uT: u(null), uPx: u(new V2()) }); const fragUmb = () => `varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; ${codigo.blo}
void main(){ vec3 c=vec3(0.); for(int i=0;i<4;i++){ vec3 s=min(texture2D(uT,vUv+uPx*(vec2(float(i%2),float(i/2))-.5)).rgb,vec3(24.)); c+=resplandor(s); } gl_FragColor=vec4(c*.25,1.); }`;
  const mBaj = pase(`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++) c+=texture2D(uT,vUv+uPx*(vec2(float(i%2),float(i/2))*2.-1.)).rgb; gl_FragColor=vec4(c/8.,1.); }`, { uT: u(null), uPx: u(new V2()) });
  const mSub = pase(`varying vec2 vUv; uniform sampler2D uT; uniform vec2 uPx; void main(){ vec3 c=texture2D(uT,vUv).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(float(i%2),float(i/2))*2.-1.; c+=texture2D(uT,vUv+uPx*d).rgb+texture2D(uT,vUv+uPx*vec2(d.x+d.y,d.x-d.y)*.7).rgb*.0; c+=texture2D(uT,vUv+uPx*vec2(float(i==0)-float(i==1),float(i==2)-float(i==3))).rgb*2.; } gl_FragColor=vec4(c/16.,1.); }`, { uT: u(null), uPx: u(new V2()) }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor });
  const mFin = pase(`${LIB} varying vec2 vUv; uniform sampler2D uT,uB; uniform float uBloom,uOn,tiempo;
vec3 aces(vec3 v){ v=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*v; vec3 a=v*(v+.0245786)-.000090537,b=v*(.983729*v+.4329510)+.238081; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*(a/b),0.,1.); }
void main(){ vec3 c=texture2D(uT,vUv).rgb; if(uOn>.5) c+=texture2D(uB,vUv).rgb*uBloom*.16; vec2 q=vUv-.5; c*=1.-dot(q,q)*.55; c=aces(c*1.5); c=pow(c,vec3(1./2.2)); c+=(azar2(gl_FragCoord.xy+fract(tiempo)*91.)-.5)*.014; gl_FragColor=vec4(c,1.); }`, { uT: u(null), uB: u(null), uBloom: u(1), uOn: u(1), tiempo: U.tiempo });

  const camara = new THREE.PerspectiveCamera(52, 1, .4, 9000);
  function medir() {
    ancho = canvas.clientWidth || 1; alto = canvas.clientHeight || 1; dpr = TOPE * escala; const w = Math.max(2, Math.round(ancho * dpr)), h = Math.max(2, Math.round(alto * dpr));
    if (w === W && h === H) return; W = w; H = h; R.setSize(w, h, false);
    hdr?.depthTexture.dispose(); hdr?.dispose(); med?.dispose(); blo.forEach(b => b.dispose());
    hdr = rt(w, h, { depthBuffer: true, samples: 4 }); hdr.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType);
    med = rt(w, h); blo = []; let a = w, b = h; for (let i = 0; i < 5; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); blo.push(rt(a, b)); }
    camara.aspect = w / h; camara.fov = w / h < 1.1 ? 60 : 50; camara.updateProjectionMatrix();
  }

  // ---------- sol ----------
  let elev = 12, azim = .32, noche = 0, expBase = 1, adapta = 1; const aux = new V3();
  function ponerSol(g) {
    elev = g; const e = g * Math.PI / 180; U.uSol.value.set(Math.sin(azim) * Math.cos(e), Math.sin(e), -Math.cos(azim) * Math.cos(e));
    const ge = Math.max(g, -1.5), m = 1 / (Math.sin(Math.max(ge, 0) * Math.PI / 180) + .15 * Math.pow(Math.max(ge, 0) + 3.885, -1.253)), I = 20 * Math.min(1, Math.max(0, (g + 1.2) / 2.2));
    U.uSolC.value.set(Math.exp(-(.046 + .012) * m), Math.exp(-(.108 + .012) * m), Math.exp(-(.265 + .012) * m)).multiplyScalar(I);
    noche = 1 - Math.min(1, Math.max(0, (g + 2) / 9)); U.uAmbN.value.set(.004, .009, .018).multiplyScalar(.3 + noche);
    mPun.uniforms.uNoche.value = noche;
    const t = Math.min(1, Math.max(0, (g + 4) / 24)); expBase = Math.exp(Math.log(3.6) * (1 - t) + Math.log(.36) * t) * (1 + .45 * Math.min(1, Math.max(0, (g - 14) / 20)));
  }

  // ---------- compilación del código del jugador ----------
  function revisar(id, cod) {
    const t = TECNICAS.find(x => x.id === id), s = gl.createShader(gl.FRAGMENT_SHADER);
    gl.shaderSource(s, `#version 300 es\nprecision highp float; precision highp int; precision highp sampler3D;\n${LIB}\n${t.ctx}\n#line 1\n${cod}\nout vec4 _o; void main(){ ${t.prueba} _o=vec4(1.); }`); gl.compileShader(s);
    const ok = gl.getShaderParameter(s, gl.COMPILE_STATUS), log = gl.getShaderInfoLog(s) || ''; gl.deleteShader(s); if (ok) return null;
    const m = /ERROR:\s*\d+:(\d+):\s*(.*)/.exec(log), n = cod.split('\n').length; const l = m ? Math.min(+m[1], n) : 1; return { linea: l, mensaje: m ? m[2] : log.slice(0, 160) || 'No compila.' };
  }
  function rehacer(id) {
    if (id === 'geo') generarMundo();
    if (id === 'pbr') { const v = texC; texC = hornear(codigo.pbr); for (const m of mats) if (m.uniforms.uTA.value === v[0].texture) { m.uniforms.uTA.value = texC[0].texture; m.uniforms.uTB.value = texC[1].texture; } v[0].dispose(); v[1].dispose(); }
    if (id === 'atm' || id === 'nub') { matCielo.fragmentShader = fragCielo(); matCielo.needsUpdate = true; cieloCompleto(); }
    if (id === 'ola') leerOlas();
    if (id === 'par') { mPar.fragmentShader = fragPar(); mPar.needsUpdate = true; }
    if (id === 'blo') { mUmb.fragmentShader = fragUmb(); mUmb.needsUpdate = true; }
    if (id === 'mov') { mMov.fragmentShader = fragMov(); mMov.needsUpdate = true; }
  }
  function aplicar(id, cod) { const e = revisar(id, cod); if (e) return e; codigo[id] = cod; rehacer(id); return null; }
  function alternar(id, v) {
    activo[id] = v;
    if (id === 'geo') { mTerr.wireframe = mBarco.wireframe = mMar.wireframe = !v; }
    if (id === 'pbr') U.uPBR.value = v ? 1 : 0;
    if (id === 'atm') { matCielo.uniforms.uOnA.value = v ? 1 : 0; cieloCompleto(); }
    if (id === 'nub') { matCielo.uniforms.uOnN.value = v ? 1 : 0; cieloCompleto(); }
    if (id === 'ola') { ajustarOlas(); mMar.uniforms.uMar.value = v ? 1 : 0; }
    if (id === 'par') puntos.visible = v;
    if (id === 'blo') mFin.uniforms.uOn.value = v ? 1 : 0;
    if (id === 'mov') mMov.uniforms.uOn.value = v ? 1 : 0;
  }
  let pendCielo = false;
  function ajustar(k, v) {
    if (k === 'sol') { ponerSol(v); pendCielo = true; } else if (k === 'mar') { fuerzaMar = v; ajustarOlas(); }
    else if (k === 'uCob') { U.uCob.value = v; pendCielo = true; } else if (k === 'uTam') mPun.uniforms.uTam.value = v;
    else if (k === 'uBloom') mFin.uniforms.uBloom.value = v; else if (k === 'uBlur') mMov.uniforms.uBlur.value = v; else U[k].value = v;
  }

  // ---------- cuadro ----------
  const antes = new THREE.Matrix4(), ahora = new THREE.Matrix4(), ref = new V3(), refA = new V3(); let primero = true; let suma = 0, cuenta = 0;
  function cuadro(dt, t, e) { // e: {pos, dir:{x,z}, vel, estallido, luces, faroOn}
    medir(); U.tiempo.value = t; const dts = Math.max(dt, .001);
    if (pendCielo) { pendCielo = false; cieloCompleto(); } else cieloPaso();
    ref.set(e.pos.x, 0, e.pos.z);
    const ls = e.luces; for (let i = 0; i < NL; i++) { const l = ls[i]; if (l) { U.uLP.value[i].set(l.x, l.y, l.z, l.i); U.uLC.value[i].copy(l.c); } else U.uLP.value[i].w = 0; }
    // estela
    const px = EST / 256, nx = Math.round(e.pos.x / px) * px, nz = Math.round(e.pos.z / px) * px, ue = mEst.uniforms;
    ue.uD.value.set((nx - estO.x) / EST, (nz - estO.y) / EST); estO.set(nx, nz); ue.uT.value = estA.texture; ue.uB.value.set(e.pos.x, e.pos.z, e.dir.x, e.dir.z); ue.uV.value = Math.abs(e.vel); ue.dt.value = dts; pintar(mEst, estB); [estA, estB] = [estB, estA]; mMar.uniforms.uEst.value = estA.texture;
    // partículas
    if (puntos.visible) { uP.tP.value = pA.textures[0]; uP.tV.value = pA.textures[1]; uP.uMov.value.copy(ref).sub(refA); uP.dt.value = Math.min(dts, .05); uP.uDir.value.set(e.dir.x, 0, e.dir.z); uP.uVel.value = Math.abs(e.vel); uP.uY.value = e.pos.y; uP.uIni.value = primero ? 1 : 0;
      if (e.estallido) uP.uEst.value.set(e.estallido.x - ref.x, e.estallido.y, e.estallido.z - ref.z, 1); else uP.uEst.value.w = 0; if (e.estallido?.c) mPun.uniforms.uChispa.value.copy(e.estallido.c).multiplyScalar(.2);
      pintar(mPar, pB); [pA, pB] = [pB, pA]; mPun.uniforms.tP.value = pA.textures[0]; mPun.uniforms.tV.value = pA.textures[1]; mPun.uniforms.uO.value.copy(ref); }
    refA.copy(ref); moverOndas(dt);
    radar.rotation.y = t * 1.6; mMar.uniforms.uC.value.set(e.pos.x, e.pos.z);
    const fF = (e.faroOn ? 1 : .0) * (.12 + noche); haces.rotation.y = t * .5; haces.material.uniforms.uF.value = fF * 1.6; mFaro.uniforms.uEmi.value.set(1, .8, .5).multiplyScalar(e.faroOn ? 14 : 1.2);
    mBarco.uniforms.uEmi.value.copy(e.colorBarco).multiplyScalar(2.2 + noche * 3);
    mundo.updateMatrixWorld(); sombras(barco.position);
    camara.updateMatrixWorld(); ahora.multiplyMatrices(camara.projectionMatrix, camara.matrixWorldInverse); mCup.uniforms.uIV.value.copy(ahora).invert();
    R.setRenderTarget(hdr); R.clear(); R.render(mundo, camara);
    const mu = mMov.uniforms, mira = Math.max(0, camara.getWorldDirection(aux).dot(U.uSol.value)); adapta += ((1 / (1 + 1.1 * mira ** 4 * (1 - noche))) - adapta) * Math.min(1, primero ? 1 : dts * 2); mu.uExp.value = expBase * adapta; mu.escena.value = hdr.texture; mu.uZ.value = hdr.depthTexture; mu.uIVP.value.copy(mCup.uniforms.uIV.value); mu.uPV.value.copy(primero ? ahora : antes); pintar(mMov, med); antes.copy(ahora);
    if (activo.blo) {
      mUmb.uniforms.uT.value = med.texture; mUmb.uniforms.uPx.value.set(1 / W, 1 / H); pintar(mUmb, blo[0]);
      for (let i = 1; i < 5; i++) { mBaj.uniforms.uT.value = blo[i - 1].texture; mBaj.uniforms.uPx.value.set(1 / blo[i - 1].width, 1 / blo[i - 1].height); pintar(mBaj, blo[i]); }
      for (let i = 4; i > 0; i--) { mSub.uniforms.uT.value = blo[i].texture; mSub.uniforms.uPx.value.set(1 / blo[i].width, 1 / blo[i].height); pintar(mSub, blo[i - 1]); }
      mFin.uniforms.uB.value = blo[0].texture;
    }
    mFin.uniforms.uT.value = med.texture; pintar(mFin, null); primero = false;
    // resolución adaptable
    if (dt < .25) { suma += dt; cuenta++; }
    if (cuenta >= 45) { const m = suma / cuenta; suma = cuenta = 0; if (m > .026 && escala > .42) escala = Math.max(.42, escala * .86); else if (m < .0172 && escala < 1) escala = Math.min(1, escala * 1.05); }
  }

  ponerSol(12); rehacer('atm'); rehacer('geo'); rehacer('ola'); rehacer('par'); rehacer('blo'); rehacer('mov');
  return { THREE, R, camara, mundo, barco, codigo, activo, aplicar, alternar, ajustar, cuadro, marEn, alturaEn, medir, get elev() { return elev; }, get noche() { return noche; }, get escala() { return escala; },
    nuevaBaliza() { const m = new THREE.Mesh(mods.baliza, mBalizaBase()); m.layers.enable(1); mundo.add(m); return m; },
    nuevaRoca(r) { const m = new THREE.Mesh(mods.roca, mRoca); m.scale.setScalar(r); m.layers.enable(1); mundo.add(m); return m; },
    nuevoGuardia() { const mat = matPBR(texC, .33, { side: THREE.DoubleSide, tinte: new V3(.13, .1, .17) }), m = new THREE.Mesh(mods.barco, mat), r = new THREE.Mesh(mods.radar, mat); r.position.copy(mods.posRadar); m.add(r); mat.uniforms.uEmi.value.set(5, .5, 3.6); m.layers.enable(1); mundo.add(m); return m; },
    onda, callar() { for (const m of ondas) m.t = VIDA; },
    quitar(m) { mundo.remove(m); const i = mats.indexOf(m.material); if (i >= 0 && m.material !== mRoca) { mats.splice(i, 1); m.material.dispose(); } } };
}
