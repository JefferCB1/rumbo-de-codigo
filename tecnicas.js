// Las 8 técnicas gráficas. Cada una expone una función GLSL real que el jugador puede editar.
// ctx = lo que la función puede usar; prueba = llamada que comprueba la firma al compilar.

export const LIB = `
float azar(float n){ return fract(sin(n*127.1+3.3)*43758.5453); }
float azar2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float ruido(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(azar2(i),azar2(i+vec2(1,0)),f.x),mix(azar2(i+vec2(0,1)),azar2(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*ruido(p); p=mat2(1.6,1.2,-1.2,1.6)*p+7.; a*=.5; } return s; }
float ruidoT(vec2 uv,float n){ vec2 p=uv*n,i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  vec2 a=mod(i,n),b=mod(i+1.,n); return mix(mix(azar2(a+n),azar2(vec2(b.x,a.y)+n),f.x),mix(azar2(vec2(a.x,b.y)+n),azar2(b+n),f.x),f.y); }
float mosaico(vec2 uv,float n){ float s=0.,a=.5; for(int i=0;i<5;i++){ s+=a*ruidoT(uv,n); n*=2.; a*=.5; } return s; }
`;

export const TECNICAS = [
{ id:'geo', nombre:'Geometría procedural', interruptor:'Ver la malla',
  que:'Las islas no son modelos: una función recibe un punto del mapa y devuelve su altura. La malla se genera llamándola unas 90 000 veces.',
  reto:'Reto: cambia 175.0 por 90.0 para subir las montañas a la mitad, o 0.0042 por 0.009 para tener muchas islas pequeñas.',
  ctx:'', prueba:'float x=altura(vec2(0.));',
  codigo:`// p = posición en metros. Devuelve la altura del terreno.
float altura(vec2 p) {
  float lejos   = smoothstep(190.0, 420.0, length(p)); // laguna central
  float islas   = fbm(p * 0.0042 + 11.3);
  float crestas = 1.0 - abs(2.0 * fbm(p * 0.013) - 1.0);

  float base = (islas - 0.52) * 175.0;
  float h = base + max(base, 0.0) * crestas * 2.2;
  return mix(-40.0, h, lejos);
}` },
{ id:'pbr', nombre:'Texturas PBR', interruptor:'Activar texturas',
  que:'Physically Based Rendering: cada punto del casco tiene color, rugosidad, metal y relieve. La luz hace el resto.',
  reto:'Reto: baja rugosidad a 0.08 y sube metal a 1.0 para tener un barco de cromo.',
  deslizadores:[['uDetalle','Relieve',0,3,1]],
  ctx:'', prueba:'vec3 c;float a,b,d;material(vec2(0.),c,a,b,d);',
  codigo:`// Pintura marina gastada. Se hornea en una textura de 512 x 512.
void material(vec2 uv, out vec3 color, out float rugosidad,
              out float metal, out float relieve) {
  float grano    = mosaico(uv, 24.0);
  float manchas  = mosaico(uv + 0.3, 4.0);
  float desgaste = smoothstep(0.69, 0.78, manchas + grano * 0.18);

  color     = mix(vec3(0.82 + grano * 0.3), vec3(0.45, 0.30, 0.21), desgaste);
  rugosidad = mix(0.28 + grano * 0.25, 0.85, desgaste);
  metal     = 0.0;
  relieve   = grano * 0.35 - desgaste * 0.5;
}` },
{ id:'atm', nombre:'Dispersión atmosférica', interruptor:'Activar atmósfera',
  que:'El cielo es azul y el ocaso rojo porque el aire dispersa más la luz azul. Aquí se simula sumando esa dispersión a lo largo de cada rayo.',
  reto:'Reto: cambia RAYLEIGH a vec3(33.1, 13.5, 5.8) e inventa otro planeta. Mueve el sol para ver su atardecer.',
  deslizadores:[['sol','Altura del sol',-4,60,9],['uNiebla','Bruma',0,4,1]],
  ctx:`float salida(vec3 o,vec3 d,float r){float b=dot(o,d);float q=b*b-dot(o,o)+r*r;return -b+sqrt(max(q,0.));}
const float TIERRA=6360e3; const float CIELO=6420e3;
vec2 aireHastaSol(vec3 p,vec3 s){float b=dot(p,s);
 float L=salida(p,s,CIELO);vec2 r=vec2(0.);float a=0.;for(int i=1;i<=6;i++){float t=L*pow(float(i)/6.,2.);float h=max(length(p+s*(a+t)*.5)-TIERRA,0.);r+=exp(-h/vec2(8000.,1200.))*(t-a);a=t;}
 if(b<0.){float ha=length(p-s*b)-TIERRA;r=mix(r,vec2(4e6),smoothstep(-2000.,-26000.,ha));}return r;}
`, prueba:'vec3 c=atmosfera(vec3(0,1,0),vec3(0,1,0));',
  codigo:`// dir = hacia dónde miras, sol = dirección del sol.
vec3 atmosfera(vec3 dir, vec3 sol) {
  const vec3  RAYLEIGH = vec3(5.8, 13.5, 33.1) * 1e-6; // aire
  const float MIE      = 9.0e-6;                       // polvo y sal
  vec3 ojo = vec3(0.0, TIERRA + 20.0, 0.0);
  float mu = dot(dir, sol), g = 0.78;
  float faseR = 0.0597 * (1.0 + mu * mu);
  float faseM = 0.1193 * (1.0 - g*g) * (1.0 + mu*mu)
              / ((2.0 + g*g) * pow(1.0 + g*g - 2.0*g*mu, 1.5));

  float largo = salida(ojo, dir, CIELO), antes = 0.0;
  vec2 aire = vec2(0.0);
  vec3 luzR = vec3(0.0), luzM = vec3(0.0);
  for (int i = 1; i <= 14; i++) {
    float t = largo * pow(float(i) / 14.0, 2.0);
    vec3  p = ojo + dir * (antes + t) * 0.5;
    float h = max(length(p) - TIERRA, 0.0);
    vec2  d = exp(-h / vec2(8000.0, 1200.0)) * (t - antes);
    aire += d;
    vec2 total = aire + aireHastaSol(p, sol);
    vec3 queda = exp(-RAYLEIGH * total.x - MIE * total.y);
    luzR += d.x * queda;
    luzM += d.y * queda;
    antes = t;
  }
  return 20.0 * (luzR * RAYLEIGH * faseR + luzM * MIE * faseM);
}` },
{ id:'ola', nombre:'Olas de Gerstner', interruptor:'Activar olas',
  que:'Una ola de Gerstner mueve cada punto en círculo, no solo arriba y abajo: por eso las crestas se afilan. El mar suma 10 de estas olas.',
  reto:'Reto: cambia 0.011 por 0.022 y tendrás tormenta. El barco flota sobre las mismas olas que programas.',
  deslizadores:[['mar','Fuerza del mar',0,2.2,1]],
  ctx:'', prueba:'vec4 o=ola(0.);',
  codigo:`// Describe la ola número i (de 0 a 9).
// x = longitud (m)   y = amplitud (m)
// z = dirección (°)  w = filo de la cresta (0 a 1)
vec4 ola(float i) {
  float largo     = 46.0 * pow(0.68, i);
  float amplitud  = largo * 0.011;
  float direccion = azar(i) * 130.0 - 65.0;
  float filo      = 0.75;
  return vec4(largo, amplitud, direccion, filo);
}` },
{ id:'nub', nombre:'Nubes volumétricas', interruptor:'Activar nubes',
  que:'No son imágenes: cada rayo avanza por el aire en 40 pasos, pregunta cuánta nube hay y calcula cuánta luz del sol le llega.',
  reto:'Reto: haz que cobertura valga 0.65 para un cielo cerrado, o 0.25 para nubes sueltas.',
  deslizadores:[['uCob','Más o menos nubes',-.3,.3,0]],
  ctx:`uniform highp sampler3D uN3; uniform float uCob; uniform float tiempo;
vec4 ruido3(vec3 p){return texture(uN3,p);}
`, prueba:'float d=nube(vec3(0.),.5);',
  codigo:`// p = punto del cielo en metros, h = 0 en la base y 1 en la cima.
float nube(vec3 p, float h) {
  p.x += tiempo * 12.0;                         // viento
  float cobertura = 0.42 + uCob;

  float grande = ruido3(p * 0.000075).r;        // grupos de nubes
  float forma  = ruido3(p * 0.00026).g;         // burbujas
  float borde  = ruido3(p * 0.0011).b;          // deshilachado

  float perfil = smoothstep(0.0, 0.12, h) * smoothstep(1.0, 0.35, h);
  float d = grande * 0.55 + forma * 0.6 - (1.0 - cobertura);
  d = d * perfil - borde * 0.16 * (1.0 - d);
  return clamp(d * 3.0, 0.0, 1.0);
}` },
{ id:'par', nombre:'Partículas en GPU', interruptor:'Activar partículas',
  que:'Las gotas y chispas viven en texturas: un píxel es una partícula. La GPU las mueve todas a la vez, sin que el procesador se entere.',
  reto:'Reto: cambia 9.8 por -3.0 y la espuma flotará hacia arriba.',
  deslizadores:[['uTam','Tamaño',.3,3,1]],
  ctx:'uniform float tiempo;\n', prueba:'vec3 a=vec3(0.),b=vec3(0.);mover(a,b,0.,1.,.01);',
  codigo:`// tipo: 0 = gota de agua, 1 = chispa de luz. dt = segundos por cuadro.
void mover(inout vec3 pos, inout vec3 vel,
           float tipo, float vida, float dt) {
  float gravedad = mix(9.8, 0.3, tipo);
  float freno    = mix(0.5, 1.4, tipo);

  vel.y -= gravedad * dt;
  vel   *= 1.0 - freno * dt;
  vel   += tipo * dt * 2.0 * vec3(sin(pos.z + tiempo), 0.4,
                                  cos(pos.x + tiempo));
  pos   += vel * dt;
}` },
{ id:'blo', nombre:'Bloom emisivo', interruptor:'Activar bloom',
  que:'Las luces brillan más que el blanco de la pantalla. Se extrae ese exceso, se difumina en 5 tamaños y se suma: el ojo lo lee como resplandor.',
  reto:'Reto: cambia 1.6 por 0.3 y todo el mar resplandecerá. Baja el sol en Atmósfera para ver mejor las luces.',
  deslizadores:[['uBloom','Intensidad',0,3,1]],
  ctx:'', prueba:'vec3 c=resplandor(vec3(1.));',
  codigo:`// Decide qué parte de un color HDR resplandece.
vec3 resplandor(vec3 color) {
  float brillo = max(color.r, max(color.g, color.b));
  float cuanto = smoothstep(1.6, 5.0, brillo);
  return color * cuanto;
}` },
{ id:'mov', nombre:'Desenfoque de movimiento', interruptor:'Activar desenfoque',
  que:'Se compara dónde está cada píxel ahora y dónde estaba en el cuadro anterior. Con esa velocidad se promedian varias muestras en línea.',
  reto:'Reto: sube la intensidad a 3 y gira la cámara rápido. Después prueba con solo 3 muestras y verás las copias.',
  deslizadores:[['uBlur','Intensidad',0,4,1]],
  ctx:'uniform sampler2D escena;\n', prueba:'vec3 c=desenfoque(vec2(0.),vec2(0.));',
  codigo:`// velocidad = cuánto se movió este píxel desde el cuadro anterior.
// escena.a vale 0 en el barco, para que él siga nítido.
vec3 desenfoque(vec2 uv, vec2 velocidad) {
  const int MUESTRAS = 9;
  vec3 suma = vec3(0.0);
  float peso = 0.0;
  for (int i = 0; i < MUESTRAS; i++) {
    float t = float(i) / float(MUESTRAS - 1) - 0.5;
    vec4 c = texture(escena, uv + velocidad * t);
    float w = c.a + 0.001;
    suma += c.rgb * w;
    peso += w;
  }
  return suma / peso;
}` },
];
