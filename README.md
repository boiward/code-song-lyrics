# Lyricode

Buscador de canciones y reproductor de letras animadas con diez temas visuales. La interfaz y las dos demos instrumentales se sirven como archivos estáticos. No requiere compilación, cuenta ni claves de API.

[Abrir Discover](https://boiward.github.io/code-song-lyrics/) · [Probar las demos en Studio](https://boiward.github.io/code-song-lyrics/#studio)

[Probar el Modo Director](https://boiward.github.io/code-song-lyrics/#studio?demo=director). Pulsa ▶ para ver cómo *Medianoche* pasa de Código a Tinta, Espiral, Compacta y Fotograma. La demo empieza en el segundo 5 y el primer cambio ocurre en el segundo 9.

[Probar Compacta con Medianoche](https://boiward.github.io/code-song-lyrics/#studio?demo=compacta). Pulsa ▶ para ver cómo se alternan palabras cortas y versos completos desde el segundo 36. Esta vista conserva el tema que tenías guardado.

## Probar la web en local

Desde la raíz del repositorio, ejecuta `python3 -m http.server 3000 --bind 127.0.0.1` y abre el puerto 3000 en el navegador.

### Discover y Favoritos

- Busca por título, artista o álbum y pulsa Intro. El navegador envía solo la búsqueda y la identificación del cliente a [LRCLIB v2](https://lrclib.net/docs#api-v2-beta), que devuelve hasta 20 fichas por consulta. La API es experimental y puede limitar las peticiones. No hace falta una cuenta, clave o servidor intermediario.
- Las seis destacadas se incluyen como una selección fija de metadatos. Las ilustraciones son originales de Lyricode y se reutilizan en el catálogo. Cada ficha indica qué sincronización reporta LRCLIB para esa versión. Compara la duración con tu grabación.
- El corazón guarda los metadatos de la versión en IndexedDB para ese navegador y origen. Borrar los datos del sitio elimina la selección. Si IndexedDB no está disponible, los favoritos solo duran la sesión.
- Pulsa **Importar en Studio** en una ficha para vincular tu audio y tu letra a esa versión. La próxima vez que abras la misma ficha en ese navegador, pulsa **Reproducir en Studio**. La búsqueda de Discover consulta solo metadatos. Al elegir el audio, el importador consulta la letra de la ficha seleccionada en LRCLIB.

### Vídeo y letra en Discover

1. Elige la ficha que corresponde a la grabación. Pulsa **YouTube**, pega el enlace de un vídeo propio o autorizado y pulsa **Abrir**. Solo entonces se cargan el reproductor de YouTube en modo de privacidad mejorada, la [API de reproducción](https://developers.google.com/youtube/iframe_api_reference) y la letra de la ficha en LRCLIB.
2. Pulsa ▶ en el vídeo. La animación sigue el tiempo del reproductor, incluidas pausas y saltos. El vídeo permanece visible con sus controles originales. Lyricode no extrae ni guarda el audio.
3. Si el vídeo tiene una introducción distinta, usa **−** para adelantar la letra y **+** para retrasarla en pasos de medio segundo. Pulsa el valor central para restablecerlo. Si la grabación tiene otros cambios, busca una versión más cercana.
4. La sincronización requiere una letra disponible y un vídeo que permita la reproducción integrada. **Ir a YouTube** abre el vídeo sin la animación. Al usar el HTML portátil como archivo local solo se ofrece el enlace externo.

### Studio

Abre **Studio** para usar el reproductor. La primera demo se muestra pausada a los 34 segundos. Pulsa el botón de pista anterior para volver al principio.

- En **Biblioteca** puedes elegir entre *Medianoche* y *Órbita*. Lúmina es el nombre ficticio usado para las demos.
- Con **Importar**, elige un archivo de audio o un vídeo MP4. **Buscar letra automáticamente** está activado por defecto. Se leen el título, el artista y el álbum de las etiquetas ID3 o MP4 compatibles o se deducen del nombre del archivo. Se consultan esos datos en LRCLIB y se compara la duración en tu dispositivo. Si la coincidencia es dudosa, elige entre las versiones sugeridas o busca la ficha en Discover.
- La web solicita el texto de la versión elegida mediante [LRCLIB](https://lrclib.net/docs). Usa las marcas por palabra compatibles, las de línea o, si solo hay texto, reparte el tiempo entre las líneas. Comprueba el resultado antes de guardarlo. La cobertura y los tiempos dependen de la versión.
- Para evitar enviar datos de la canción, desmarca la búsqueda antes de elegir el archivo. Puedes cargar un LRC o TXT, pegar la letra o corregir el resultado. Usa contenido que tengas permiso para utilizar.
- Por defecto, el audio y la letra se guardan en IndexedDB en este navegador. Desmarca **Guardar canción y letra en este navegador** para usarlos solo hasta que recargues o cierres la pestaña.
- Desde **Biblioteca** puedes quitar una canción sin borrar el archivo original. Los archivos importados no se envían a GitHub ni a otros servicios. Si cambias de navegador o de sitio tendrás que importarlos de nuevo. Conserva tus originales porque el navegador puede eliminar los datos guardados.
- La barra espaciadora reproduce o pausa cuando el foco está fuera de los botones. Usa **+** y **−** para cambiar el tamaño de la letra. El porcentaje restablece el zoom.
- Pulsa **F** para ocultar los controles durante una grabación. Para grabar en vertical, usa una ventana de proporción 9:16 o gira el móvil en vertical. Toca el editor o pulsa **Esc** para volver. Si el sistema tiene activada la reducción de movimiento, se muestra cada línea completa y se desactiva el movimiento de cámara.

### Sincronizar una letra existente con IA

**Si la canción ya está en Biblioteca**, abre **Studio → Biblioteca** en el mismo sitio y perfil del navegador donde la guardaste. Pulsa **Sincronizar con IA** debajo del título, elige el idioma y pulsa **Sincronizar**. Lyricode usa el audio y la letra guardados sin pedir el archivo ni consultar de nuevo a LRCLIB. Compara **Original** y **Con IA** antes de pulsar **Guardar tiempos** o **Descartar**. La canción conserva su lugar en la biblioteca y puedes volver a los tiempos originales con el selector. Las canciones de sesión solo conservan los cambios hasta que recargues la página.

**Si vas a importar una canción nueva**, sigue estos pasos.

1. En **Studio → Importar → Buscar o importar**, elige el audio o MP4. Comprueba que la versión de LRCLIB corresponde a tu grabación. También puedes cargar un LRC o TXT o pegar la letra.
2. Pulsa **Sincronizar con IA**, elige el idioma y pulsa **Sincronizar**. Si todos los versos tienen marcas por palabra, Lyricode las usa directamente y omite el análisis.
3. Escucha y alterna entre **Original** y **Con IA**. Pulsa el tiempo de un verso para escucharlo. **Solo dudas** filtra las líneas con coincidencias aproximadas, palabras estimadas o fragmentos sin reconocer.
4. Selecciona **Aplicar tiempos** para añadir marcas sin cambiar la letra. **Descartar** conserva la versión anterior. Puedes **Restaurar original** antes de guardar. Al añadir la canción a la biblioteca, se conservan ambas versiones. En **Biblioteca** puedes alternar entre ellas sin duplicar el archivo de audio. Al recargar se selecciona **Con IA**.

El método híbrido usa el mismo Whisper Tiny de la transcripción local. Compara las palabras en orden, sin distinguir mayúsculas, puntuación ni tildes. Con tiempos de línea, busca dentro de cada verso y conserva las marcas por palabra existentes. Con texto sin tiempos, compara la secuencia completa, por lo que las repeticiones son más difíciles de ubicar. Las palabras que faltan se distribuyen entre las marcas disponibles. Los colores indican cómo se obtuvo cada tiempo, sin garantizar precisión acústica. Si no hay suficientes coincidencias, se conserva el original.

### Generar letra con IA local (beta)

1. Abre **Importar → IA local** antes de elegir el archivo para omitir la búsqueda en LRCLIB. Elige un audio o un MP4 local y selecciona el idioma de la voz. El valor inicial es español.
2. Pulsa **Generar letra**. Puedes cancelar el análisis, cambiar de archivo o cerrar la ventana. El proceso puede tardar varios minutos, especialmente en teléfonos.
3. En el borrador, pulsa un tiempo para escuchar desde ese punto. Corrige los versos o vacía las líneas que quieras eliminar. Los reemplazos conservan los tiempos si mantienes el número de palabras. Si lo cambias, Lyricode las distribuye en el tiempo disponible de ese verso.
4. Pulsa **Usar esta letra** para ver las marcas LRC y después **Añadir a la biblioteca**. La transcripción solo sustituye el texto anterior si la aceptas.

La primera ejecución descarga [Transformers.js 3.8.1](https://www.npmjs.com/package/@huggingface/transformers/v/3.8.1) y WebAssembly desde jsDelivr, y [Whisper Tiny multilingüe cuantizado](https://huggingface.co/Xenova/whisper-tiny/tree/5332fcc35e32a33b86612b9a57a89be7906102b1) desde Hugging Face. Reserva unos 70 MB de descarga y mantén la conexión disponible. El navegador puede reutilizar el modelo guardado en caché. No se necesita una cuenta ni una clave de API.

El reconocimiento usa la CPU del dispositivo en un Web Worker. Lyricode decodifica el audio en memoria, lo pasa a mono a 16 kHz y analiza fragmentos con solapamiento. El archivo y el borrador permanecen en el dispositivo. La exactitud de las palabras y sus tiempos varía con el canto y la mezcla. Revisa especialmente los coros y las partes instrumentales, donde Whisper puede inventar palabras. Las demos son instrumentales.

### Vídeos MP4 locales

Studio reproduce el sonido y muestra únicamente la letra. La compatibilidad depende del navegador y del códec de audio del vídeo. Si el MP4 no tiene una pista de audio, el importador te avisa.

- **Conservar solo el audio (M4A)** está activado por defecto al guardar un MP4. Lyricode copia la pista principal sin recodificarla. La biblioteca muestra el tamaño guardado y el original permanece intacto.
- Desmarca esa opción para guardar el MP4 completo y reproducir su audio directamente. Si la extracción falla, Lyricode te deja elegir antes de guardar el vídeo completo.
- Desmarca **Guardar canción y letra en este navegador** para reproducir el archivo directamente durante la sesión sin guardar una copia.

La lectura y la extracción usan una copia local de [Mediabunny 1.66.8](vendor/mediabunny/NOTICE.txt) bajo [MPL 2.0](vendor/mediabunny/LICENSE). Solo se carga al importar MP4. La extracción requiere memoria para la pista de audio resultante. La versión portátil incluye la misma biblioteca.

### Modo Director

En **Studio**, abre la canción que quieras editar y pulsa **Director** junto a **Temas**. En móvil busca el icono de la claqueta. El editor muestra una línea de tiempo con un color por tema. La línea blanca indica dónde va la canción y el contorno señala el tramo que estás editando.

1. Elige el tema del primer tramo. Para partir de un montaje de cinco estilos, pulsa **Proponer**. Lyricode divide la duración en cinco partes y acerca los cortes al inicio de versos cercanos. Es una propuesta editable basada en tiempos, sin detección automática del estribillo.
2. Mientras escuchas, pulsa **Cambio aquí** y elige uno de los diez temas. El cambio queda en el instante en que abriste la galería, aunque sigas escuchando. Puedes usar la barra de reproducción para colocar un cambio en pausa. Si ya existe uno en ese punto, se actualiza.
3. Pulsa un tramo o elígelo en la lista para ir a su inicio. Arrastra el borde izquierdo o escribe el tiempo en minutos y segundos, por ejemplo `0:45.50`. Puedes cambiar el tema o usar la papelera para eliminar el corte. El primer tramo empieza siempre en cero.
4. **Guardar** conserva la secuencia en este navegador. **Cancelar** descarta la edición actual. Si cambias de pista con el editor abierto, puedes recuperar el borrador al volver a abrir Director en esa canción durante la sesión. Las canciones temporales solo conservan el montaje hasta recargar.

Para volver a un solo tema sin perder el montaje, desactiva el interruptor y guarda. Si eliges un tema manual fuera del editor, se suspende la secuencia durante esa reproducción. Al volver a cargar la canción se recupera la secuencia guardada. El enlace de la demo siempre presenta el ejemplo inicial.

Los cambios funcionan al adelantar, retroceder y repetir. **Pulso** sigue activo según tu preferencia. Los montajes no alteran la sincronización de la letra ni se aplican a YouTube.

### Pulso musical

En **Studio**, reproduce una canción y abre **Pulso**, junto a **Temas**. En pantallas pequeñas busca el icono de cinco barras. Puedes elegir **Apagado**, **Suave**, **Medio** o **Fuerte** durante la reproducción. El nivel inicial es **Medio** y la selección se recuerda en este navegador. Los indicadores muestran la respuesta de los graves, medios y agudos.

El navegador analiza las demos y el audio local en tiempo real con Web Audio. Los cambios de energía disparan efectos breves. Por ejemplo, en **Código** se ilumina el cursor, en **Compacta** se acerca la cámara, en **Tinta** saltan gotas de la pluma y en **Fotograma** entra luz por un borde. El texto y los tiempos originales se mantienen. La intensidad de los efectos no modifica el volumen.

El análisis es local. No usa el micrófono, no necesita IA y no se aplica al reproductor de YouTube. Si activas la reducción de movimiento, el navegador no admite el análisis o eliges **Apagado**, se omiten los efectos de Pulso.

## Temas de la letra

Pulsa **Temas** encima de la letra en Studio o junto al vídeo de YouTube. Puedes cambiar de estilo sin interrumpir la reproducción. La selección se comparte entre ambas vistas y se recuerda en este navegador cuando el almacenamiento local está disponible.

- **Código** escribe cada verso en un editor con resaltado de sintaxis y una cámara que sigue al cursor.
- **Espiral** dibuja una espiral cuadrada palabra a palabra. La cámara gira 90° en cada cambio de verso y los anteriores quedan hacia el centro.
- **Compacta** gira los versos anteriores 90° y mantiene el nuevo en posición de lectura. Los versos cortos conservan sus proporciones y, cuando hay suficiente texto, los anteriores los enmarcan por los lados. Los versos largos ocupan todo el ancho del cuadrado, sin líneas divisorias.
- **Rock** usa letras de cartel, papel rasgado y acentos rojos.
- **Rap** destaca la palabra actual sobre una franja verde lima.
- **Jazz** ilumina el verso en dorado y deja a la vista las líneas anterior y siguiente.
- **Tinta** escribe con pluma sobre papel pautado y subraya la última palabra del renglón. Incluye trazos para el alfabeto latino, las tildes, la ñ, la diéresis, los números y signos frecuentes. Si falta un trazo, la pluma revela la palabra con la tipografía del navegador.
- **Línea 7** lleva una luz de estación en estación por un mapa de metro. Cada parada corresponde a una palabra.
- **Umbral** acerca las palabras a través de arcos iluminados y mantiene el verso completo al pie de la imagen.
- **Fotograma** avanza un fotograma por verso sobre un paisaje nocturno con varias capas en movimiento.

Para comparar las cuatro escenas, añade `#studio?demo=tinta`, `#studio?demo=linea7`, `#studio?demo=umbral` o `#studio?demo=fotograma` a la dirección de Lyricode. La demo abre *Medianoche* en pausa en el segundo 12,9 y conserva tu preferencia guardada.

Los temas usan los tiempos por palabra disponibles o estiman su duración a partir de cada línea. La reducción de movimiento desactiva los giros y los desplazamientos animados. Las cuatro escenas se dibujan localmente con Canvas y las fuentes del repositorio.

Las fuentes latinas Anton, Archivo Black, DM Sans y Playfair Display se distribuyen localmente desde Fontsource bajo la SIL Open Font License 1.1. Cada archivo en `fonts/` incluye su licencia en el archivo de texto correspondiente.

## Sincronización

Cada marca LRC inicia un verso. Guarda la letra en UTF-8 y usa una línea por verso.

```text
[00:00.00] Se apaga la ciudad
[00:04.50] Y en el cristal del tren
[00:09.00] La luna viaja al lado
```

Para sincronizar palabra por palabra, añade una marca `<mm:ss.xx>` antes de cada palabra. La primera debe coincidir con el inicio del verso. La marca final es opcional y permite terminar la escritura antes de una pausa instrumental.

```text
[00:00.00]<00:00.00>Se <00:00.35>apaga <00:01.10>la <00:01.40>ciudad<00:02.20>
```

Sin marcas de tiempo, el reproductor divide la duración entre el número de líneas. No analiza la voz. Para afinar el resultado, ajusta las marcas en un editor de texto y vuelve a importar. La posición del audio determina la escritura y el desplazamiento, incluso después de un salto.

## Biblioteca pública y GitHub Pages

1. Para añadir una pista permanente, copia un MP3 a `music/` y añade un objeto al array de `tracks.js`. Los tiempos de `lines` se expresan en segundos desde el inicio, en orden ascendente. Usa rutas relativas para que funcionen bajo la ruta del repositorio.

   ```js
   {
     title: 'Mi canción',
     artist: 'Mi nombre',
     src: 'music/mi-cancion.mp3',
     lines: [[0, 'Primer verso'], [4.5, 'Segundo verso']]
   }
   ```

2. Publica únicamente archivos de audio y letras que tengas permiso para distribuir. Las pistas del repositorio serán accesibles para los visitantes. Puedes dejar las demos y usar la importación local para archivos privados.
3. GitHub Pages publica la raíz de la rama `main` de este repositorio en cada actualización. Puedes consultar el estado del despliegue en [Actions](https://github.com/boiward/code-song-lyrics/actions).

## Pruebas

Con el servidor local en marcha, Python Playwright y Chromium instalados, ejecuta `python3 tests/discover.py` para comprobar el buscador con respuestas controladas. Añade `--live` para consultar las tres canciones de Persona en LRCLIB. Para Studio, ejecuta `python3 tests/smoke.py`. La prueba usa las demos para verificar el reproductor, los saltos, el zoom, el modo de enfoque y la importación local en dos tamaños de pantalla. Ejecuta `python3 tests/lyrics.py` para probar la búsqueda automática con datos simulados y `python3 tests/player.py` para comprobar la vinculación de fichas, la persistencia, el borrado y la integración de vídeo con una respuesta simulada.

Usa `python3 tests/themes.py` para comprobar el selector, los cambios durante la reproducción, las marcas de tiempo, la geometría de la espiral y el redibujado de las cuatro escenas al retroceder en móvil y escritorio.

Ejecuta `python3 tests/pulse.py` para comprobar el análisis con tonos aislados y silencio, las pausas y los saltos, los niveles de intensidad y la reproducción sin Web Audio. Para probar el HTML portátil, configura `LYRICODE_URL` con su URL local.

Ejecuta `python3 tests/director.py` para probar la edición de tramos, los cambios durante la reproducción, los saltos, la cancelación, el diseño móvil y el guardado de secuencias independientes para demos y archivos locales.

Ejecuta `python3 tests/mp4.py` con FFmpeg disponible en el PATH o en la variable `FFMPEG`. La prueba genera un vídeo sintético con un tono de prueba, verifica la reproducción directa y compara los paquetes AAC originales con los del M4A guardado. Para comprobar la versión portátil, configura `LYRICODE_URL` con la URL local del HTML.

Ejecuta `python3 tests/transcription.py` para probar la decodificación, la cancelación, las marcas por palabra entre fragmentos, la corrección y el guardado. La prueba sustituye el modelo por respuestas controladas para no descargarlo.

Ejecuta `python3 tests/alignment.py` para comprobar la sincronización híbrida con respuestas controladas de LRCLIB y Whisper. Incluye versos repetidos, texto sin tiempos, signos y tildes, ausencia de coincidencias, revisión y conservación de la letra original al recargar. También comprueba la sincronización desde Biblioteca para archivos guardados y de sesión.

## Versión portátil

Ejecuta `python3 tools/portable.py ../Lyricode-Discover.html` desde el repositorio para reunir la web, las ilustraciones y las dos demos en un HTML. La búsqueda en LRCLIB y la descarga de la IA necesitan conexión. El almacenamiento local al abrir archivos directamente depende del navegador.
