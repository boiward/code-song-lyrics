// Tiempo de inicio en segundos y texto de cada verso.
const tracks = [
  {
    title: 'Medianoche', artist: 'Lúmina', src: 'music/medianoche.mp3',
    lines: [
      [0, 'Se apaga la ciudad'],
      [4.5, 'Y en el cristal del tren'],
      [9, 'La luna viaja al lado'],
      [13.5, 'Como tú lo hacías ayer'],
      [18, 'Quédate un poco más'],
      [22.5, 'En la luz del andén'],
      [27, 'Que la noche es larga'],
      [31.5, 'Y no quiero volver'],
      [36, 'Dos luces en el agua'],
      [40.5, 'Dibujan otro abril'],
      [45, 'Si cierro bien los ojos'],
      [49.5, 'Aún te veo sonreír'],
      [54, 'Quédate un poco más'],
      [58.5, 'En la luz del andén'],
      [63, 'Que la noche es larga'],
      [67.5, 'Y no quiero volver']
    ]
  },
  {
    title: 'Órbita', artist: 'Lúmina', src: 'music/orbita.mp3',
    lines: [
      [0, 'En otro rincón del cielo'],
      [5, 'Se perdió nuestra señal'],
      [10, 'Tu voz atraviesa el hielo'],
      [15, 'De una radio de metal'],
      [20, 'Gira despacio'],
      [25, 'Hazme un espacio'],
      [30, 'Entre Saturno y el mar'],
      [35, 'Mi nave de papel'],
      [40, 'No sabe aterrizar'],
      [45, 'Gira despacio'],
      [50, 'Hazme un espacio'],
      [55, 'Y vuelvo a despegar']
    ]
  }
]

// Same recording and words as Medianoche, with shorter phrases for the
// Compacta preview. The library keeps the original line breaks.
const compactDemoLines = [
  ...tracks[0].lines.slice(0,8),
  [36,'Dos'], [37.5,'luces'], [39,'en el agua'],
  ...tracks[0].lines.slice(9,11),
  [49.5,'Aún'], [51,'te veo'], [52.5,'sonreír'],
  [54,'Quédate'], [56.25,'un poco más'],
  ...tracks[0].lines.slice(13)
]
