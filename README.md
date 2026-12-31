# Rumbo de código

Juego 3D para aprender a programar. JavaScript + GLSL, sin paso de compilación. Link para jugar en linea https://jeffercb1.github.io/rumbo-de-codigo/

## Ejecutarlo

Los módulos de JavaScript no cargan abriendo `index.html` con doble clic: hace falta un servidor local.

    python3 -m http.server 8080

o bien

    npx serve .

Con Python, abre http://localhost:8080. Con `npx serve`, usa la dirección que muestra en la terminal.

Necesita internet: Three.js 0.170.0, Acorn 8.14.0 y las fuentes se cargan desde CDN.

## Ponerlo en tu servidor

Con Docker y Nginx:

    docker run -d -p 8080:80 -v "$PWD":/usr/share/nginx/html:ro nginx:alpine

## Archivos

| Archivo | Qué contiene |
|---|---|
| `index.html` | Estructura y estilos de la interfaz |
| `juego.js` | Reglas, órdenes del barco, editor, cámara y bucle principal |
| `motor.js` | Render: cielo, mar, terreno, sombras, partículas y posproceso |
| `modelos.js` | Geometría procedural de barco, balizas, faro, pinos y rocas |
| `tecnicas.js` | Las 8 funciones GLSL que se editan en el taller |
| `misiones.js` | Las misiones por isla: textos, pistas, soluciones y mapas |
| `radio.js` | Sello de los mensajes de radio de la isla 1 |
| `sonido.js` | Mar, motor, radio y campanas, generados por código |
| `lenguaje.js` | Intérprete de JavaScript paso a paso |

## Cambios frecuentes

- **Agregar una misión:** añade un objeto al final de `MISIONES` en `misiones.js`. El progreso se guarda por posición, así que no cambies el orden.
- **Agregar una orden del barco:** añádela en `API()` dentro de `juego.js`.
