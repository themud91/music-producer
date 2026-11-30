# Keyboard Studio, analisis del codigo

Documento para preparar un code review. Explica que hace cada parte, por que se decidio asi y que preguntas se pueden esperar.

## 1. Idea general

Un estudio musical en el navegador, tocado con el teclado y el mouse. Todo el sonido se genera por codigo con Web Audio, sin archivos de audio. Es JavaScript vanilla con clases ES6 y modulos ES, sin framework ni build.

Orden de diseno top-down: primero `main.js` (quien llama, capta teclas y clics), despues los modulos que responden (sintetizador, bateria, efectos, grabadora, visuales).

## 2. Grafo de audio

```
voces del synth ┐
bateria         ┴-> bus -> effects (dry + delay + reverb) -> compresor -> master -> analyser -> salida
metronomo -----------------------------------------------------------------------> salida
```

- `engine.js` (`AudioEngine`) crea el contexto y este grafo una sola vez.
- El contexto se crea de forma perezosa (`ensure()`), porque los navegadores exigen un gesto del usuario antes de iniciar audio. `main.js` llama a `ensure()` en el primer `pointerdown` o `keydown`.
- Los reglajes de efectos se guardan en el engine y se aplican al crear el contexto, porque los controles existen antes que el contexto.
- El metronomo sale directo a la salida, sin pasar por el bus: asi no se graba en el `.wav`.
- El compresor evita saturacion cuando suenan acordes y bateria a la vez.

## 3. Sintetizador (`synth.js`, `presets.js`)

- Cada nota crea una "voz": fuentes de sonido, un filtro pasa-bajos y una envolvente ADSR (ganancia). Las fuentes dependen del metodo de sintesis del preset (campo `kind`).
- Un preset es un objeto de datos: metodo, ADSR, filtro, desplazamiento de octava y parametros propios. Agregar un sonido que use un metodo existente no exige tocar codigo. Son 26, agrupados en 5 categorias que forman los `optgroup` de la lista.
- Cinco metodos de sintesis:
  1. **Osciladores** (por defecto): varios osciladores mezclados. Cubre las ondas basicas, organo, campana, cuerdas, bajo, supersaw, laser y sirena. Opciones: `wobble` (vibrato propio, un LFO que modula el `detune`), `sweep` (la altura cae sobre la nota, el laser), `filterSweep` (el filtro se cierra, el acid) y `breath` (soplo de ruido al inicio, la flauta).
  2. **FM**: un oscilador modulador cambia la frecuencia de otro, la portadora. El indice de modulacion empieza alto y baja, lo que da el golpe inicial del piano electrico y el timbre metalico del sinte FM.
  3. **Cuerda pulsada, Karplus-Strong** (`pluck.js`): se llena una linea de retardo corta con ruido y se lee en bucle, reemplazando cada valor por el promedio de dos vecinos. La longitud de la linea fija la altura; como es un numero entero de muestras, se corrige con `playbackRate`. Los buffers se guardan en cache por periodo. Suena a arpa o guitarra sin ningun archivo.
  4. **Formantes** (el coro): dos dientes de sierra pasan por tres filtros pasa-banda en 800, 1200 y 2800 Hz, las frecuencias de la vocal "a".
  5. **Ruido filtrado** (viento, oceano): ruido blanco por un filtro de banda cuyo centro oscila con un LFO lento. El viento sigue la nota; el oceano tiene centro fijo.
- `noise.js` guarda un solo buffer de ruido por contexto, que usan la bateria, los ruidos y el soplo.
- Verificacion: un script graba los 26 sonidos uno tras otro, exporta el `.wav` y mide el nivel de cada tramo. Todos suenan (picos de 0.14 a 0.46) y ninguno satura.
- La envolvente: rampa lineal hasta el pico (attack), luego `setTargetAtTime` hacia el nivel sostenido (decay). Al soltar se cancela lo programado, se fija el valor actual y se baja con `setTargetAtTime` (release).
- Las notas se identifican con un `id`. Asi la misma altura puede sonar desde dos fuentes (teclado y reproduccion de una grabacion) sin que una anule a la otra. `releaseGroup(prefijo)` suelta un grupo de notas.
- Pitch bend: se suma al `detune` de cada oscilador. Vibrato: un LFO global (en el engine) cuya salida, en cents, se conecta al `detune` de cada oscilador; el pad solo cambia su ganancia.

## 4. Teoria musical (`theory.js`) y mapeo de teclas (`piano.js`)

- El piano tiene 3 octavas, 37 teclas con `offset` de 0 a 36 sin huecos. Ese offset es tambien el rango de la tecla. La lista de teclas se genera a partir de un patron de octava (`BLACK_STEPS`) y una tabla `KEY_MAP` que asigna la tecla fisica y su etiqueta.
- Distribucion del teclado, la estandar de los programas de musica: fila inferior (Z X C V B N M, negras S D G H J) para los offsets 0 a 11, y fila superior (Q a ], negras en los numeros) para los offsets 12 a 31. Los offsets 32 a 36 solo se tocan con el mouse; sus codigos son `Mouse32`, etc.
- Por eso la bateria paso a las flechas y el cambio de octava a coma y punto: las letras y los numeros ya son notas.
- Cualquier nota calculada por encima de MIDI 108 se baja una octava (`MAX_MIDI`), porque con escalas y acordes se podia pasar de lo audible.
- Sin gama: nota = Do de la octava + offset.
- Con gama: nota = Do + tonica + `scaleSemitones(pasos, offset)`. Cada tecla toca el grado siguiente de la gama, asi cualquier tecla suena bien.
- Con acorde: cada tecla suena todas las notas de la lista de intervalos.
- Las teclas se leen con `event.code` (posicion fisica), no `event.key`, para que no dependan del idioma del teclado.
- Se guarda el arreglo de notas tocadas por tecla (`playingByCode`), asi al soltar se sueltan exactamente las notas que se iniciaron aunque hayan cambiado la octava o el acorde mientras tanto.

## 5. Ritmo (`transport.js`, `drums.js`, `sequencer.js`, `metronome.js`)

- `setInterval` solo no es lo bastante regular para ritmo. `Transport` usa un planificador con anticipo (lookahead): cada 25 ms programa los pasos que caen en los proximos 100 ms usando el tiempo preciso del contexto de audio (`context.currentTime`).
- Metronomo, secuenciador y arpegiador son oyentes del mismo transporte, por eso siempre van sincronizados y comparten el tempo.
- La unidad del transporte es el tick, 1/12 de negra. 12 es el minimo comun multiplo de 4 (semicorcheas) y 3 (tresillos), asi todos los ritmos caen exactamente sobre un tick y no hay redondeos. Una negra son 12 ticks, una semicorchea 3 y un tresillo de corchea 4. Cada oyente recibe `{ tick, time, duration }`. El secuenciador solo actua cada 3 ticks y convierte el tick en paso con `tick / 3`.

## 5b. Arpegiador (`arpeggiator.js`)

- Guarda las teclas mantenidas (`Map` de tecla a notas, en orden de pulsacion) y, en cada tick que cae sobre la velocidad elegida, programa la nota siguiente del patron.
- Patrones: sube, baja, sube y baja, aleatorio y "como se toco". Para sube y baja no se repiten las notas de los extremos, o sonarian dos veces seguidas. El rango de octavas repite las notas una o dos octavas mas arriba, con la misma regla de plegado por encima de MIDI 108.
- Las notas se programan con tiempo exacto, no con `setTimeout`. Para eso `Synth.noteOn(midi, id, when)` y `Synth.noteOff(id, when)` aceptan un instante del reloj de audio. El resultado se midio con un espia sobre los osciladores: a 120 BPM los intervalos son 0.250, 0.125 y 0.167 s para corcheas, semicorcheas y tresillos, sin desvios.
- Soltar una nota en el futuro tiene un detalle: la envolvente no se puede leer en un instante futuro. Por eso se usa `cancelAndHoldAtTime`, que fija el valor que tendra la envolvente en ese instante y despues lanza el release. Si el navegador no lo ofrece (Firefox), se recurre a una aproximacion.
- `noteOff` con instante futuro saca la voz de la lista enseguida, aunque siga sonando hasta ese instante. Por eso el pitch bend no afecta a las notas ya programadas del arpegio.
- El swing retrasa una nota de cada dos hasta media separacion (con 100 %, intervalos de 0.375 y 0.125 s).
- Con el arpegiador activo, una tecla no suena sola: sus notas pasan al patron. Antes de cambiar de modo se sueltan todas las teclas, para no dejar notas pegadas.
- Los sonidos de ataque lento (pad, cuerdas) salen muy suaves en un arpegio, porque cada nota dura menos que su ataque. Se corrige con Note length o con Attack.
- Cada nota del arpegio avisa a la interfaz (`onNote`), que dispara la neurona y registra la nota en el grabador a la hora en que suena.
- La bateria es sintesis: bombo (seno con caida de frecuencia), caja (ruido filtrado mas un tono), hi-hat (ruido filtrado con caida corta o larga). El ruido blanco se crea una vez y se reutiliza.
- El resaltado visual del paso se programa con `setTimeout` segun el tiempo de audio programado.

## 6. Grabadora (`recorder.js`, `recorder-worklet.js`)

Hace dos cosas distintas:

1. **Eventos** (nota on, nota off, golpe de bateria, con su tiempo). Sirven para reproducir y hacer bucle: se reenvian al sintetizador con `setTimeout`. Al final del ciclo, si `loop` esta activo, se programa otro ciclo.
2. **PCM**: el sonido real captado en el master. Sirve para exportar `.wav`.

Para el PCM se usa un `AudioWorklet`, no `ScriptProcessorNode`, que esta obsoleto. El worklet agrupa bloques de 128 muestras en bloques de 4096 y los envia al hilo principal. El WAV se arma a mano: cabecera RIFF de 44 bytes, 16 bits, estereo.

El grabador no lee el `master` directamente sino un nodo intermedio, `recordBus`, que recibe siempre la salida del master. Si el usuario activa "Include microphone", `engine.setMicRecording(true)` conecta tambien la fuente del microfono a `recordBus`. El microfono llega al archivo `.wav` solo por esa via, nunca hacia los parlantes, asi que se graba sin eco. Al apagar el microfono se desmarca la opcion. La reproduccion de una toma vuelve a sintetizar los eventos, por lo que la voz o la guitarra existen unicamente en el `.wav` exportado. El nivel del microfono se graba tal cual, sin limitador: con un microfono muy fuerte puede saturar, y el usuario lo ajusta en el sistema.

El nodo de captura se conecta a la salida a traves de una ganancia en 0, porque algunos navegadores no ejecutan un nodo que no llega a la salida.

## 7. Visuales

- `visualizer.js`: barras de frecuencia y curva de onda con un `AnalyserNode`, dibujadas en canvas 2D.
- `sparks.js`: particulas doradas que suben desde la tecla, en un canvas superpuesto con `pointer-events: none`. El bucle de animacion se detiene cuando no quedan particulas.
- El 3D se divide en un escenario comun y escenas intercambiables. Cada escena expone la misma interfaz: `group`, `pulse(midi)`, `burst(fuerza)` y `update(energia, dt)`. Agregar una escena nueva no exige tocar el escenario.
- `stage3d.js` (`Stage3D`): crea el renderer y la camara, mide la energia del sonido con el `AnalyserNode` (graves y nivel general, con subida rapida y bajada lenta) y se la pasa a la escena activa. Tambien maneja el mouse: arrastrar gira con inercia, la rueda hace zoom y el doble clic recentra. Los graves inflan ligeramente todo el conjunto.
- `neural.js`: red de 150 neuronas en una esfera, cada una conectada a sus 3 vecinas mas cercanas. Cada nota activa una neurona (segun su altura) y el impulso viaja a las vecinas hasta 3 saltos. Cada salto genera un "viajero", un punto con cola de 5 puntos mas palidos que recorre la conexion en 140 ms (estela). Un golpe de bateria enciende varias neuronas al azar segun su fuerza. El tamano de los puntos y la rotacion crecen con el volumen real. Los colores se actualizan por vertice. Es un homenaje a Fly Connectome Visualizer, pero con datos generados.
- `galaxy.js`: 5000 particulas en 3 brazos espirales, con velocidad orbital mas lenta hacia afuera. Cada particula tiene un desplazamiento radial (`kick`) que decae como un resorte. Una nota empuja las particulas de un sector angular segun su altura; un golpe de bateria empuja a todas. El brillo sigue al volumen.
- `sprites.js`: textura redonda con borde suave, creada una vez y compartida, para que los puntos sean discos luminosos y no cuadrados. Las escenas usan mezcla aditiva donde se superponen puntos.
- `Drums` tiene un callback `onHit`, asi los golpes del teclado y los del secuenciador hacen reaccionar los visuales sin que la bateria conozca el 3D.
- **Microfono**: `engine.startMic()` pide acceso con `getUserMedia`, con la cancelacion de eco, la supresion de ruido y el control automatico de ganancia desactivados, porque aplanan la musica. La fuente va a un `AnalyserNode` propio (`micAnalyser`) que NO se conecta a la salida: si pasara por el analizador de salida, que si llega a los parlantes, el usuario se oiria en eco y habria acople. `visualAnalyser` devuelve el del microfono si esta activo y el de salida si no, asi el visualizador 2D y el escenario 3D no saben de donde viene el sonido.
- Un microfono capta mucho mas bajo que la salida, por eso hay un control de sensibilidad que reemplaza los factores fijos de amplificacion.
- Con el microfono, `Stage3D` detecta ataques: el volumen sube mas de 40 % mas 0.05 sobre el anterior, con 120 ms de enfriamiento. En cada ataque busca el bin mas fuerte entre unos 80 Hz y 4 kHz, lo convierte a nota MIDI (`69 + 12 log2(hz / 440)`) y activa esa neurona o sector. Es una estimacion simple del tono dominante, no un detector de afinacion.
- Privacidad: el audio se analiza en el navegador y nunca se graba, se guarda ni se envia. El navegador muestra su propia ventana de permiso, y si se rechaza el sitio lo indica sin romperse. `getUserMedia` solo funciona en `localhost` o HTTPS, lo que GitHub Pages cumple.
- Los visuales solo corren cuando su pestana esta visible, para no gastar CPU y GPU.
- Three.js esta en `vendor/` en vez de un CDN: el sitio no depende de terceros.
- Si WebGL no esta disponible, `Neurons3D` se desactiva sin romper el resto.

## 8. Decisiones y justificacion

| Decision | Motivo |
|---|---|
| Sintesis por codigo, sin muestras | Sin derechos de autor, sin descargas, 100% propio |
| Contexto de audio perezoso | Politica de autoplay de los navegadores |
| Presets como datos | Anadir sonidos sin tocar la logica |
| Planificador con anticipo | Ritmo estable, `setInterval` solo deriva |
| AudioWorklet y no ScriptProcessor | El segundo esta obsoleto y corre en el hilo principal |
| Teclas por `event.code` | Independiente de la distribucion del teclado |
| Solo ingles | Decision del autor |
| Sin build | Simplicidad y despliegue directo en GitHub Pages |
| Three.js local | Sin dependencia de CDN |

## 9. Preguntas probables y respuestas

- **Por que no usar samples de piano?** Para no depender de licencias ni de archivos pesados. Se podrian agregar despues.
- **Por que dos tipos de grabacion?** Los eventos permiten rehacer y hacer bucle con el sonido actual; el PCM guarda lo que realmente se escucho.
- **Que pasa si cambian el sonido durante la reproduccion?** La reproduccion usa el sonido actual, porque guarda notas y no audio.
- **Como evitan notas pegadas?** Se sueltan todas al perder el foco de la ventana (`blur`), y las de reproduccion al detenerla.
- **Que limitaciones tiene?** La latencia depende del navegador y el equipo. El reverb usa una respuesta generada, no una sala real. No hay soporte MIDI.

## 10. Mejoras posibles

- Muestras con licencia libre para un piano realista.
- Teclado MIDI (Web MIDI API).
- Guardar y compartir creaciones con un backend.
- Pruebas automaticas de `theory.js` y del codificador WAV.
