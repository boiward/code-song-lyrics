'use strict'

// Each editor has its own canvas. Geometry lives for one track and viewport,
// while the player supplies the lyric time and the current audio levels.
const lyricScenes = (() => {
  const styles = [
    ['tinta', 'Tinta', 'Pluma y papel'],
    ['linea7', 'Línea 7', 'Mapa de metro'],
    ['umbral', 'Umbral', 'Túnel de luz'],
    ['fotograma', 'Fotograma', 'Cine de noche']
  ]
  const has = id => styles.some(([key]) => key === id)
  const pi = Math.PI,
    tau = 2 * pi
  const clamp = x => Math.max(0, Math.min(1, x))
  const mix = (a, b, u) => a + (b - a) * u
  const rand = i => {
    const n = Math.sin(i * 123.456 + 9) * 43758.5453
    return n - Math.floor(n)
  }
  const pad = n => String(n).padStart(2, '0')

  function grain() {
    const cn = document.createElement('canvas')
    cn.width = cn.height = 192
    const ctx = cn.getContext('2d')
    const d = ctx.createImageData(192, 192)
    for(let j = 0; j < d.data.length; j += 4) {
      d.data[j] = d.data[j + 1] = d.data[j + 2] = rand(j) > .5 ? 255 : 0
      d.data[j + 3] = Math.floor(26 * rand(j + 1))
    }
    ctx.putImageData(d, 0, 0)
    return cn
  }
  let noise

  // Single-stroke letter skeletons. The nib follows arc length, including
  // the small lifts needed to add a crossbar, dot or accent.
  const alphabet = {
    a: [35, 'M30 -33 C21 -50 0 -28 3 -9 C5 9 24 -4 30 -34 Q25 -1 32 -1 Q36 -1 40 -9'],
    b: [33, 'M0 -7 C20 -37 23 -82 12 -73 Q3 -68 4 -11 C5 8 28 -2 29 -27 C30 -46 11 -36 9 -19 Q18 -6 38 -13'],
    c: [30, 'M24 -28 Q28 -43 16 -37 C-1 -31 -2 -1 10 0 Q21 4 35 -11'],
    d: [37, 'M29 -31 C15 -51 1 -20 4 -6 Q14 14 29 -32 Q44 -86 32 -72 Q24 -65 29 -8 Q31 8 42 -10'],
    e: [30, 'M0 -14 C32 -20 29 -45 15 -36 C-4 -23 2 21 35 -11'],
    g: [36, 'M30 -31 C15 -53 -5 -11 8 -2 Q17 4 30 -31 C34 17 30 39 16 34 C4 28 22 13 43 -9'],
    h: [35, 'M0 -6 C28 -64 16 -83 9 -68 C4 -54 4 -12 4 0 C12 -36 31 -53 29 -22 Q25 11 41 -10'],
    i: [17, 'M0 -12 Q9 -30 9 -35 Q4 14 23 -10', 'M10 -52 L11 -55'],
    j: [19, 'M0 -12 L14 -37 C12 3 20 39 3 34 C-12 28 12 10 25 -9', 'M15 -53 L16 -56'],
    l: [19, 'M0 -9 C25 -53 19 -90 8 -67 C1 -52 0 27 25 -10'],
    m: [51, 'M0 -11 Q8 -24 6 -37 L5 -2 C18 -53 27 -47 24 -3 C33 -49 49 -47 45 -22 Q43 13 57 -10'],
    n: [34, 'M0 -11 Q7 -25 6 -37 L5 -2 C19 -48 32 -47 28 -22 Q25 12 40 -10'],
    o: [35, 'M28 -32 C14 -50 -3 -19 6 -5 C13 8 31 -4 30 -27 Q28 -44 19 -35 Q14 -18 40 -17'],
    p: [36, 'M0 -12 L10 -36 L8 31 M9 -8 C13 -47 38 -47 30 -19 Q21 8 12 -5 Q22 7 42 -10'],
    r: [27, 'M0 -11 Q15 -39 7 -43 Q-2 -34 19 -32 C15 -17 11 13 32 -10'],
    s: [28, 'M0 -9 Q25 -39 16 -41 C8 -39 40 0 12 0 Q3 0 5 -7 Q20 2 33 -9'],
    t: [23, 'M0 -12 Q11 -25 13 -62 Q3 26 29 -10', 'M-2 -36 L26 -39'],
    u: [36, 'M0 -10 L8 -35 Q0 8 14 0 Q26 -7 30 -35 Q24 14 42 -10'],
    v: [34, 'M0 -8 Q15 -56 9 -30 Q4 17 23 -7 C37 -31 26 -45 24 -31 Q23 -17 40 -18'],
    y: [37, 'M0 -12 L8 -35 C1 13 23 10 29 -33 Q32 49 11 31 Q4 21 43 -10'],
    z: [32, 'M0 -21 Q9 -44 26 -33 L6 -3 Q37 -21 25 20 C13 51 -8 30 38 -8'],
    L: [53, 'M0 -37 C22 -30 51 -78 29 -75 C12 -72 28 -9 6 -2 C-15 5 16 -18 29 -7 Q44 3 57 -10'],
    C: [55, 'M42 -43 C65 -79 22 -88 8 -48 C-14 13 35 15 58 -12'],
    Q: [65, 'M38 -67 C2 -70 -4 0 22 0 C56 0 66 -93 26 -70', 'M16 -24 Q44 11 71 5'],
    E: [47, 'M40 -54 C47 -90 0 -67 12 -44 Q16 -38 27 -39 C-9 -41 -8 30 52 -12'],
    S: [47, 'M39 -54 C54 -83 8 -79 10 -55 C12 -41 50 -30 35 -10 C20 11 -8 2 4 -15 Q18 -24 48 -11'],
    Y: [52, 'M0 -45 C14 -96 17 -79 14 -43 C12 -4 39 -37 44 -66 C43 -16 45 45 19 30 Q6 19 57 -11'],
    f: [29, 'M0 -12 C25 -27 35 -87 16 -71 Q6 -63 9 26 C13 49 28 12 9 0 L35 -12', 'M-3 -36 L27 -38'],
    k: [35, 'M0 -9 Q30 -90 12 -72 Q4 -67 5 0 C13 -35 32 -50 30 -32 Q29 -20 11 -18 Q25 13 41 -11'],
    q: [36, 'M29 -31 C20 -52 -3 -20 5 -6 Q15 15 31 -35 L29 30 Q30 -6 40 -12'],
    w: [52, 'M0 -12 L8 -34 Q0 28 25 -33 Q20 24 40 -12 Q52 -42 42 -34 Q36 -24 56 -16'],
    x: [34, 'M0 -30 Q8 -49 17 -18 Q24 12 39 -9', 'M31 -37 L3 0'],
    A: [58, 'M0 -10 Q9 11 22 -30 Q48 -109 44 -47 Q37 20 62 -10', 'M7 -24 L52 -28'],
    B: [54, 'M0 -51 Q35 -103 19 -33 L10 0', 'M9 -52 C60 -104 65 -43 25 -39 C72 -43 47 14 11 -3 Q3 -7 13 -12'],
    D: [60, 'M1 -49 Q36 -103 15 -1', 'M3 -61 C80 -113 73 11 11 -2 Q-1 -4 10 -11'],
    F: [49, 'M22 -65 Q20 9 6 1 Q-5 -4 11 -14', 'M0 -53 Q3 -80 51 -68', 'M6 -32 L39 -36'],
    G: [61, 'M49 -50 C68 -93 13 -74 6 -30 C-1 11 33 6 43 -27 L40 12 C35 51 -6 29 66 -11', 'M27 -26 L58 -31'],
    H: [61, 'M0 -48 C26 -96 24 -68 8 0', 'M5 -29 L51 -39', 'M36 -54 Q64 -100 49 -43 Q39 19 65 -10'],
    I: [33, 'M3 -54 Q36 -101 20 -35 C5 22 -11 -6 10 -12 Q16 -6 37 -12'],
    J: [39, 'M3 -53 Q43 -98 28 -35 Q18 43 2 23 Q-8 12 44 -12'],
    K: [57, 'M0 -52 Q34 -105 10 0', 'M56 -70 Q41 -45 16 -31 Q39 17 60 -10'],
    M: [79, 'M0 -43 Q29 -109 12 0 Q57 -130 38 -1 Q77 -118 66 -42 Q57 15 81 -10'],
    N: [63, 'M0 -44 Q28 -111 9 -1 L19 -65 Q29 -34 40 0 Q53 -94 63 -65'],
    O: [60, 'M40 -62 C7 -87 -12 9 23 0 C60 -7 68 -96 24 -66 Q4 -49 28 -39'],
    P: [55, 'M0 -49 Q34 -106 11 0', 'M7 -58 C60 -108 70 -26 20 -31'],
    R: [60, 'M0 -49 Q34 -106 11 0', 'M7 -58 C60 -108 68 -25 20 -31 Q47 16 64 -11'],
    T: [53, 'M2 -52 Q1 -78 56 -68', 'M29 -69 Q13 19 39 -10'],
    U: [62, 'M0 -53 C43 -114 -2 -13 16 -3 Q37 8 52 -68 Q36 22 67 -11'],
    V: [56, 'M0 -50 Q15 -102 18 -48 L21 0 Q69 -88 45 -65 Q33 -51 61 -48'],
    W: [82, 'M0 -49 Q27 -107 14 -1 Q54 -116 40 -1 Q86 -79 68 -69 Q56 -54 84 -49'],
    X: [59, 'M0 -56 Q17 -93 28 -36 Q42 21 62 -12', 'M54 -71 L4 0'],
    Z: [56, 'M0 -55 Q9 -74 51 -67 L6 -2 Q15 -10 47 -2 Q58 0 61 -10', 'M11 -33 L45 -37'],
    '0': [42, 'M26 -55 C6 -71 -7 6 16 -1 C42 -6 45 -70 17 -56'],
    '1': [30, 'M0 -40 L20 -57 L13 -2 M1 -1 L27 -2'],
    '2': [41, 'M2 -39 C11 -82 61 -41 2 -1 Q16 -8 38 -1'],
    '3': [41, 'M4 -46 C22 -73 56 -42 15 -30 C54 -31 26 18 1 -6'],
    '4': [43, 'M23 -58 L0 -16 L39 -18 M33 -47 L26 0'],
    '5': [41, 'M38 -57 L11 -56 L5 -30 C50 -56 37 19 0 -6'],
    '6': [42, 'M36 -56 C12 -63 -13 6 17 0 C40 -4 39 -48 5 -19'],
    '7': [40, 'M0 -53 L38 -56 Q18 -34 10 0 M5 -26 L34 -28'],
    '8': [43, 'M20 -30 C70 -62 -3 -71 13 -39 C19 -27 48 -15 26 -3 Q-15 9 20 -30'],
    '9': [43, 'M35 -48 C15 -79 -11 -9 20 -25 Q32 -30 34 -48 Q34 -6 6 1'],
    '.': [15, 'M5 -4 L5 -2'],
    ',': [16, 'M8 -5 Q9 2 1 8'],
    "'": [13, 'M9 -63 L5 -48'],
    '!': [20, 'M11 -62 L7 -17 M5 -4 L5 -1'],
    '¡': [20, 'M8 -37 L8 -34 M7 -21 L5 23'],
    '?': [34, 'M1 -44 C2 -73 56 -59 20 -31 Q11 -25 11 -16 M9 -4 L9 -1'],
    '¿': [34, 'M21 -36 L21 -33 M19 -22 Q19 -16 10 -7 C-21 19 24 39 32 10'],
    '-': [28, 'M2 -19 L24 -21'],
    ':': [16, 'M8 -26 L8 -24 M6 -4 L6 -2']
  }

  const marks = {
    '\u0301': 'M-4 0 l12 -14',
    '\u0300': 'M4 0 l-12 -14',
    '\u0303': 'M-13 -3 q6 -9 13 -3 t13 -3',
    '\u0308': 'M-8 -4 v-2 M8 -4 v-2',
    '\u0302': 'M-10 0 l10 -11 l10 11',
    '\u0327': 'M0 0 q12 8 -6 14'
  }
  const paths = new Map()

  function strokeData(d) {
    if(!paths.has(d)) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'path')
      svg.setAttribute('d', d)
      paths.set(d, {
        path: new Path2D(d),
        svg,
        len: svg.getTotalLength()
      })
    }
    return paths.get(d)
  }

  function create(stage, theme, title, verses, w, h, scale, quiet) {
    const canvas = document.createElement('canvas')
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3200000 / (w * h)))
    canvas.width = Math.max(1, Math.round(w * ratio))
    canvas.height = Math.max(1, Math.round(h * ratio))
    canvas.setAttribute('role', 'img')
    stage.append(canvas)
    const c = canvas.getContext('2d', {
      alpha: false
    })
    const W = 1000,
      H = W * h / w,
      small = w < 500
    const ease = smooth
    const counts = []
    let total = 0
    for(const row of verses) {
      counts.push(total)
      total += row.words.length
    }
    c.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0)
    c.lineJoin = c.lineCap = 'round'
    const paperGrain = c.createPattern(noise ??= grain(), 'repeat')

    function texture(op) {
      c.save()
      c.globalAlpha = op
      fill(paperGrain)
      c.restore()
    }
    // Absolute time, line elapsed, line index, word index and word progress.
    let t, p, i, k, q, verse, pulse
    const draw = {
      tinta,
      linea7: metro,
      umbral,
      fotograma: film
    }[theme]

    function paint(elapsed, word, fraction, line, levels) {
      pulse = levels
      if(quiet && i === line && k === word) return
      const row = verses[line]
      if(i !== line) {
        canvas.setAttribute('aria-label', row.text)
        verse = row.words
      }
      if(i !== line || word !== k) canvas.dataset.word = verse[word]
      i = line
      k = word
      q = quiet ? 0 : fraction
      p = quiet ? 0 : elapsed
      t = quiet ? 0 : row.start + elapsed
      c.save()
      draw()
      c.restore()
    }

    function fill(color, x = 0, y = 0, w = W, h = H) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }

    function stroke(path, color, l = 1) {
      c.strokeStyle = color
      c.lineWidth = l
      c.stroke(typeof path === 'string' ? new Path2D(path) : path)
    }

    function shape(path, color) {
      c.fillStyle = color
      c.fill(typeof path === 'string' ? new Path2D(path) : path)
    }

    function dot(x, y, r, color) {
      c.beginPath()
      c.arc(x, y, r, 0, tau)
      c.fillStyle = color
      c.fill()
    }

    function txt(s, x, y, size, color, font = 'dm', align = 'center', limit) {
      if(font === 'dm') c.font = '700 ' + size + 'px DM,Arial'
      else if(font === 'serif') c.font = 'italic 600 ' + size + 'px Playfair,Georgia'
      else if(font === 'mono') c.font = size + 'px Consolas,monospace'
      else c.font = size + 'px Anton,Impact,sans-serif'
      c.textAlign = align
      c.textBaseline = 'middle'
      c.fillStyle = color
      if(limit === undefined) c.fillText(s, x, y)
      else c.fillText(s, x, y, limit)
    }

    function grad(x, y, a, b, ...colors) {
      let g = c.createLinearGradient(x, y, a, b)
      colors.forEach((v, j) => g.addColorStop(j / (colors.length - 1), v))
      return g
    }

    function glow(x, y, r, color) {
      const g = c.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, color)
      g.addColorStop(1, 'transparent')
      fill(g, x - r, y - r, 2 * r, 2 * r)
    }

    // Wrap subtitles at word boundaries. Measure once per line, including the
    // available height, then reuse the positions for the moving highlight.
    const layouts = new Map()

    function subtitle(idx, x, y, width, height, size, filmStyle, part = true) {
      const row = verses[idx]
      if(!layouts.has(idx)) {
        c.font = filmStyle ? 'italic 600 100px Playfair,Georgia' : '700 100px DM,Arial'
        const gap = c.measureText(' ').width
        const widths = row.words.map(word => c.measureText(word).width)
        let factor = Math.min(size / 100, height / 124)
        for(const advance of widths) factor = Math.min(factor, width / Math.max(1, advance))
        let lines
        for(;;) {
          lines = [{
            width: 0,
            words: []
          }]
          for(let j = 0; j < widths.length; j++) {
            let line = lines.at(-1)
            if(line.words.length && (line.width + gap + widths[j]) * factor > width) {
              line = {
                width: 0,
                words: []
              }
              lines.push(line)
            }
            if(line.words.length) line.width += gap
            line.words.push({
              j,
              x: line.width
            })
            line.width += widths[j]
          }
          if(lines.length * 124 * factor <= height) break
          factor *= .91
        }
        const positions = []
        lines.forEach((line, n) => {
          for(const word of line.words) positions.push({
            j: word.j,
            x: word.x - line.width / 2,
            y: 124 * (n - (lines.length - 1) / 2)
          })
        })
        layouts.set(idx, {
          positions,
          factor
        })
      }
      const {
        positions,
        factor
      } = layouts.get(idx)
      c.save()
      c.translate(x, y)
      c.scale(factor, factor)
      c.shadowColor = '#060417'
      c.shadowBlur = 10
      for(const pos of positions) {
        const j = pos.j
        const a = quiet || !part ? 1 : ease((t - row.starts[j] + .17) / .47)
        const color = filmStyle ? (part && j === k ? '#ffe483' : '#fff1de') :
          (j === k ? '#ff995e' : j < k ? '#fbeadd' : '#e4bdc4')
        c.globalAlpha = filmStyle ? .6 + .4 * a : 1
        txt(row.words[j], pos.x, pos.y + (filmStyle ? 12 * (1 - a) : 0), 100, color, filmStyle ? 'serif' : 'dm', 'left')
      }
      c.restore()
    }

    // Preserve shaping for scripts without a hand-drawn alphabet. Reveal the
    // complete browser-shaped word under the nib, including joined characters.
    const notebook = new Map()
    const pen = '#183d70'
    const penFont = '64px Georgia,serif'
    const penScale = Math.min(1.18 * scale, H / 240)
    const paperWidth = 850 / penScale

    function penWord(text) {
      const strokes = []
      let width = 0,
        length = 0

      function add(d, x, y = 0) {
        const data = strokeData(d)
        strokes.push({
          data,
          x,
          y,
          start: length
        })
        length += data.len + 6
      }
      for(const ch of letters(text)) {
        const [key, mark, extra] = Array.from(ch.normalize('NFD'))
        const glyph = alphabet[key]
        if(!glyph || extra || (mark && !marks[mark])) {
          c.font = penFont
          const width = Math.max(1, c.measureText(text).width)
          return {
            text,
            width
          }
        }
        const [advance, ...parts] = glyph
        if(mark && key === 'i') parts.pop()
        for(const d of parts) add(d, width)
        if(mark) add(marks[mark], width + advance * .52, mark === '\u0327' ? 3 : key === key.toUpperCase() ? -82 : -49)
        width += advance
      }
      return {
        strokes,
        width,
        length
      }
    }

    function pageFor(n) {
      if(!notebook.has(n)) {
        const words = verses[n].words.map(penWord)
        const rows = [[]]
        // Allow a little compression before wrapping the last word to a new line.
        const extent = words.reduce((sum, word) => sum + word.width + 29, -29)
        const fit = extent > paperWidth && extent < paperWidth * 1.12 ? paperWidth / extent : 1
        let x = 0
        for(const word of words) {
          word.fit = Math.min(fit, paperWidth / Math.max(1, word.width))
          if(x && x + word.width * word.fit > paperWidth + .01) {
            rows.push([])
            x = 0
          }
          word.x = x
          word.row = rows.length - 1
          rows.at(-1).push(word)
          word.end = x + word.width * word.fit
          x = word.end + 29 * fit
        }
        notebook.set(n, {
          rows,
          words
        })
      }
      return notebook.get(n)
    }

    function trace(word, progress, follow=false) {
      c.save()
      c.translate(word.x, 0)
      c.scale(word.fit, word.fit)
      let x = 0,
        y = 0
      if(word.text) {
        x = word.width * progress
        y = -16
        c.beginPath()
        c.rect(-3, -94, x + 5, 130)
        c.clip()
        c.font = penFont
        c.fillStyle = pen
        c.textAlign = 'left'
        c.textBaseline = 'alphabetic'
        c.fillText(word.text, 0, 0)
      } else {
        for(const part of word.strokes) {
          const {data} = part
          const amount = progress * word.length - part.start
          c.save()
          c.translate(part.x, part.y)
          if(amount < data.len) c.setLineDash([Math.max(.001, amount), data.len])
          stroke(data.path, pen, 3.1)
          c.restore()
          if(follow && (amount <= data.len + 6 || part === word.strokes.at(-1))) {
            const tip = data.svg.getPointAtLength(Math.min(amount, data.len))
            x = part.x + tip.x
            y = part.y + tip.y
            break
          }
        }
      }
      c.restore()
      return {
        x: word.x + x * word.fit,
        y: y * word.fit
      }
    }

    function nib(x, y, a) {
      c.save()
      c.translate(x, y)
      c.rotate(a)
      c.scale(.85, .85)
      c.shadowColor = '#37230f66'
      c.shadowBlur = 13
      c.shadowOffsetX = 10
      c.shadowOffsetY = 9
      shape('M0 0 Q-10 33 -28 60 L-19 107 H19 L28 60 Q10 33 0 0', grad(-28, 0, 28, 0, '#75452b', '#f7cd74', '#ffefab', '#b68142', '#643a21'))
      c.shadowColor = 'transparent'
      stroke('M0 0 V42 M-13 80 L-20 61 L-6 41 M13 80 L20 61 L6 41', '#57351c', 1.65)
      dot(0, 43, 4, '#452712')
      stroke('M-10 67 L0 57 L10 67 L0 77 Z', '#8f552e', 2.5)
      fill(grad(-32, 0, 32, 0, '#10191c', '#424c4c', '#151f23', '#070f14'), -33, 88, 66, 340)
      fill(grad(-34, 0, 34, 0, '#86532b', '#ffdc8b', '#bd8546', '#7c5428'), -35, 91, 70, 9)
      fill('#eee4cb56', -17, 106, 2, 300)
      c.restore()
    }

    // Keep drops on the paper where the nib was when the transient landed.
    let splash
    function inkDrops(x,y,row) {
      if(pulse.strike<0 || pulse.beat===0) {
        splash = null
        return
      }
      if(splash?.time!==pulse.strike) {
        splash = {x,y,row,time:pulse.strike,strength:pulse.beat}
      }
      const age = t-splash.time
      if(splash.row!==row || age<0 || age>.55) return
      c.save()
      c.translate(splash.x,splash.y)
      c.globalAlpha = splash.strength*.85*(1-ease((age-.18)/.37))
      const spread = 1-(1-clamp(age/.24))**3
      for(let n=0;n<10;n++) {
        const seed = n*3+Math.floor(splash.time*1000)
        const angle = -pi*(.05+.9*rand(seed))
        const distance = (11+52*rand(seed+1))*spread
        dot(Math.cos(angle)*distance,Math.sin(angle)*distance+age*14,1.2+rand(seed+2)*3.1,pen)
      }
      c.restore()
    }

    function tinta() {
      const page = pageFor(i)
      const active = quiet ? page.words.at(-1) : page.words[k]
      const line = active.row
      const current = page.rows[line]
      const lastWord = current.at(-1) === active
      const history = [current]
      const pitch = 119
      const base = quiet ? Math.min(penScale, H * .79 / (pitch * page.rows.length)) : penScale
      const visible = Math.ceil(H / (pitch * base)) + 2
      for(let n = i; n >= 0 && history.length < visible; n--) {
        const rows = pageFor(n).rows
        for(let r = n === i ? line - 1 : rows.length - 1; r >= 0 && history.length < visible; r--) history.push(rows[r])
      }
      const returning = history.length > 1 && active === current[0] && !quiet
      // Cap the return stroke so a long first word never stalls the nib.
      const duration = verses[i].starts[k+1] - verses[i].starts[k]
      const liftTime = returning ? Math.min(.27,.24/Math.max(.01,duration)) : 0
      const back = returning ? ease(q / liftTime) : 1
      const progress = quiet ? 1 : clamp((q-liftTime)/(1-liftTime))
      const write = clamp(progress / (lastWord ? .64 : .94))
      const under = lastWord ? ease((progress - .71) / .24) : 0
      const transition = returning ? ease(q / (liftTime*1.92)) : 1
      const focus = mix(active.x, active.end, q)
      const prev = history[1]?.at(-1).end ?? 0
      const drift = quiet ? 0 : mix(prev, focus, transition) * .032
      fill(grad(0, 0, W, H, '#eedfbc', '#fff8e6', '#e9d6b5'))
      c.save()
      c.translate(500, quiet ? H * .5 + line * pitch * base / 2 + 22 * base : H * .56)
      c.rotate(quiet ? 0 : -.043 + .006 * Math.sin(t))
      const camera = base * (1 + .018 * Math.sin(t * 1.4))
      c.scale(camera, camera)
      c.translate(-paperWidth / 2 - drift, (1 - transition) * pitch)
      for(let a = -visible; a <= visible; a++) fill('#67889268', -W / base, a * pitch + 4, 3 * W / base, 1.1)
      fill('#c5484c66', -28, -2 * H / base, 1.6, 4 * H / base)
      fill('#c5484c42', -33, -2 * H / base, 1.1, 4 * H / base)
      let point
      history.forEach((row, age) => {
        c.save()
        c.translate(0, -age * pitch)
        c.transform(1, 0, -.19, 1, 0, 0)
        c.globalAlpha = age === 0 || (quiet && age <= line) ? 1 : Math.max(.17, .68 - (age - 1) * .2)
        for(const word of row) {
          if(word === active) {
            point = trace(word, write, true)
            break
          }
          trace(word, 1)
        }
        const last = row.at(-1)
        const portion = age ? 1 : under
        if(portion > 0) {
          const path = new Path2D()
          for(let a = 0; a <= 40; a++) {
            const u = portion * a / 40
            path.lineTo(mix(last.x - 10, last.end + 37, u), 22 - 10 * Math.sin(u * pi))
          }
          stroke(path, pen, 2.6)
        }
        c.restore()
      })
      if(!quiet) {
        const lift = lastWord ? ease((progress - .64) / .07) : 0
        const x = mix(point.x, mix(active.x - 10, active.end + 37, under), lift)
        const y = mix(point.y, 22 - 10 * Math.sin(under * pi), lift)
        const tipX = mix(prev + 33, x - .19 * y, back)
        const tipY = mix(22 - pitch, y, back) - 36 * Math.sin(back * pi)
        inkDrops(tipX,tipY,current)
        nib(tipX,tipY,-.76 + .085 * Math.cos(t * 3.9))
      }
      c.restore()
      texture(.56)
    }

    // Lay out the entire route once. Only draw the stations around the train.
    const stations = []
    const metroFont = Math.min(small ? 70 : 57, H * .16)
    const zoom = Math.min(scale, Math.max(.75, H / 350))

    function prepareRoute() {
      c.font = '700 ' + metroFont + 'px DM,Arial'
      const levels = [0, 0, -1, -1, -1, -1, 0, 0, 0, 1, 1, 1, 0, 0, 0, -1, -1, 0, 0, 0]
      verses.forEach((line, n) => line.words.forEach((s, j) => {
        const prev = stations.at(-1)
        const width = Math.min(c.measureText(s).width, 690 / zoom)
        const x = prev ? prev.x + (prev.width + width) / 2 + (j ? 72 : 185) : 0
        const y = levels[stations.length % levels.length] * Math.min(H * .15 / zoom, small ? 108 : 76)
        stations.push({
          x,
          y,
          s,
          width,
          n,
          j
        })
      }))
    }

    function metro() {
      if(!stations.length) prepareRoute()
      const gold = '#ffcb57',
        ink = '#081923',
        cur = counts[i] + k
      const pt = m => stations[Math.max(0, Math.min(total - 1, m))]

      function pos(m, u) {
        const a = pt(m),
          b = pt(m + 1)
        return {
          x: mix(a.x, b.x, u),
          y: mix(a.y, b.y, ease((u - .08) / .84))
        }
      }
      const travel = k === verse.length - 1 ? Math.min(q, clamp(1 - (verses[i].end - t) / 1.2)) : q
      const f = pos(cur, .25 * travel + .75 * ease(travel))
      // Keep each long word in view until the train approaches the next stop.
      const camera = pos(cur, ease((travel - .24) / .76))
      const focalX = camera.x - 54 / zoom,
        focalY = camera.y * .72
      const z = zoom * (1 + .033 * Math.sin(t * 1.28) - .04 * Math.sin(q * pi))
      fill('#0a1c25')
      c.save()
      c.translate(500, H * (quiet ? .44 : .52))
      c.scale(z, z)
      c.translate(-focalX, -focalY)
      const left = focalX - 780 / z,
        right = focalX + 780 / z
      // Street blocks and a branching river, all in map coordinates.
      for(let grid = 0; grid < 2; grid++) {
        c.save()
        c.translate(focalX, 0)
        c.rotate(grid ? -.36 : .49)
        const offset = focalX * (grid ? .93 : .89)
        for(let a = Math.floor((offset - (W + H) * .65 / z) / 102); a < (offset + (W + H) * .65 / z) / 102; a++) {
          for(let b = -Math.ceil((W + H) / 140 / z); b <= (W + H) / 140 / z; b++) {
            const X = a * 102 - offset,
              Y = b * 87
            if(grid === 0) fill(rand(a * 17 + b) > .82 ? '#102b31' : '#10262f', X, Y, 96, 81)
            else if(rand(a * 41 + b) > .43) fill('#10242d40', X, Y, 92, 78)
          }
        }
        c.restore()
      }
      const river = new Path2D()
      for(let a = left; a <= right + 10; a += 8) river.lineTo(a, -202 + 110 * Math.sin(a * .005) + 37 * Math.sin(a * .011))
      stroke(river, '#143846', 57)
      stroke(river, '#0b2c3d', 49)
      for(let a = Math.floor(left / 920); a <= right / 920; a++) {
        const X = a * 920 + 405
        c.save()
        c.translate(X, 0)
        const branch = 'M-350 -600 L-350 -320 Q-350 -300 -330 -280 L-30 20 Q0 50 0 80 L0 480'
        stroke(branch, '#081b26', 25)
        stroke(branch, '#297977', 12)
        for(let [u, v] of [[-280, -230], [-190, -140], [-66, -16], [0, 132], [0, 272]]) {
          dot(u, v, 11, '#153138')
          dot(u, v, 7, '#35978b')
          dot(u, v, 4, '#09232d')
        }
        stroke('M260 -560 L260 -202 Q260 -170 285 -145 L420 -10 Q450 20 450 50 L450 120 Q450 159 485 159 H850', '#613a57', 12)
        for(let [u, v] of [[260, -230], [330, -100], [450, 84], [594, 159]]) {
          dot(u, v, 10, '#753e5e')
          dot(u, v, 5, ink)
        }
        c.restore()
      }
      const route = new Path2D(),
        done = new Path2D()
      const start = Math.max(cur - 14, 0),
        end = Math.min(total - 1, cur + 14)
      route.moveTo(pt(start).x, pt(start).y)
      done.moveTo(pt(start).x, pt(start).y)
      for(let m = start; m < end; m++) {
        for(let r = 1; r <= 28; r++) {
          const v = pos(m, r / 28)
          route.lineTo(v.x, v.y)
          if(v.x <= f.x) done.lineTo(v.x, v.y)
        }
      }
      done.lineTo(f.x, f.y)
      stroke(route, '#071a24', 33)
      stroke(route, '#647780', 13)
      c.save()
      c.shadowColor = gold
      c.shadowBlur = 12
      stroke(done, gold, 13)
      c.restore()
      for(let m = start; m <= end; m++) {
        const {
          x,
          y,
          s,
          n,
          j,
          width
        } = stations[m]
        if(x + width / 2 < left || x - width / 2 > right) continue
        const on = m === cur,
          active = n === i,
          sz = on ? 18 : 12
        dot(x, y, sz + 6, ink)
        dot(x, y, sz, m <= cur ? gold : '#8da1a6')
        dot(x, y, sz - 6, ink)
        if(m <= cur) dot(x, y, on ? 7 : 3, '#fffbe4')
        const above = m % 2 === 0,
          sign = above ? -1 : 1
        const ty = y + sign * (metroFont * .60 + Math.min(38, H * .09))
        c.save()
        c.globalAlpha = active ? 1 : .54
        c.shadowColor = '#031018'
        c.shadowBlur = 12
        c.translate(x, ty)
        const hit = on ? 1 + .12 * Math.sin(q * pi) : 1
        c.scale(hit, hit)
        txt(s, 0, 0, metroFont, on ? gold : m < cur ? '#fbf8e8' : '#bdcdcf', 'dm', 'center', width)
        c.restore()
        if(j === 0 && H > 370) {
          txt(pad(n + 1), x, y - sign * 47, small ? 28 : 20, '#b5c6c6', 'mono')
        }
      }
      if(pulse.beat>0) {
        c.save()
        c.globalAlpha = pulse.beat
        c.beginPath()
        c.arc(f.x,f.y,18+Math.min(78,(t-pulse.strike)*176),0,tau)
        c.strokeStyle = gold
        c.lineWidth = 4
        c.stroke()
        c.restore()
      }
      glow(f.x, f.y, 68 + 60*pulse.mid, gold + '88')
      dot(f.x, f.y, 16, gold)
      dot(f.x, f.y, 10, '#fffddd')
      c.restore()
      const band = Math.min(112, H * .23)
      fill(grad(0, 0, 0, band, '#06141df5', '#06141d00'), 0, 0, W, band)
      fill(grad(0, H, 0, H - band, '#06141d', '#06141df2', '#06141d00'), 0, H - band, W, band)
      fill(grad(0, 0, 75, 0, '#06141deb', '#06141d00'), 0, 0, 75, H)
      fill(grad(W, 0, W - 75, 0, '#06141deb', '#06141d00'), W - 75, 0, 75, H)
      const label = Math.min(small ? 34 : 23, band * .35)
      const titleY = band * .48
      dot(55, titleY, label * 1.08, gold)
      txt('7', 55, titleY, label * 1.36, ink)
      txt(title, 105, titleY, label + 5, '#e7f1ea', 'dm', 'left', 560)
      txt(pad(cur + 1) + ' / ' + pad(total), W - 37, titleY, label, '#dae6e3', 'mono', 'right', 265)
      if(quiet) {
        subtitle(i, 500, H * .87, 925, H * .21, small ? 48 : 36, false)
      } else {
        const y = H - band * .4,
          progress = total === 1 ? .5 : clamp((cur + travel) / (total - 1))
        fill('#45616a', 46, y - 1.5, 908, 3)
        fill(gold, 46, y - 1.5, 908 * progress, 3)
        const ticks = Math.min(54, total)
        for(let a = 0; a < ticks; a++) {
          const at = ticks === 1 ? .5 : a / (ticks - 1)
          dot(46 + 908 * at, y, 5, at <= progress ? gold : '#587780')
        }
        dot(46 + 908 * progress, y, 9, gold)
      }
      texture(.22)
    }

    function umbral() {
      const ember = '#ff995e',
        depth = quiet ? 0 : counts[i] + k + q
      const u = depth % 1,
        cy = H * .48,
        ground = H * .73
      const bend = 55 * Math.sin(depth * .6)
      fill(grad(0, 0, 0, H, '#0f0616', '#381329', '#220d22', '#080510'))
      glow(500 + bend, cy, 390 + 78*pulse.bass, ember + 'ac')
      glow(500 + bend, cy + 29, 198, '#ffb063ae')
      c.save()
      c.beginPath()
      c.rect(0, 0, W, ground)
      c.clip()
      const portal = new Path2D('M-333 20 L-333 ' + (-(H * .27 + 20)) + ' a333 333 0 0 1 666 0 L333 20')
      for(let j = 15; j >= 0; j--) {
        const z = j - u + 1.16
        const s = 1.37 / z
        const X = 500 + bend * (1 - s),
          Y = cy + (ground - cy) * s
        c.save()
        c.translate(X, Y)
        c.scale(s, s)
        stroke(portal, '#40132d77', 72)
        stroke(portal, '#230e22', 54)
        stroke(portal, '#bf4147', 14)
        const wave = pulse.beat * Math.max(0,1-Math.abs(j-(t-pulse.strike)*18)/1.8)
        stroke(portal, ember, 5 + 8*wave)
        stroke(portal, '#fff7c7', 2 + 3*wave)
        c.translate(0, -14)
        stroke(portal, '#ec667d77', 1.7)
        c.restore()
      }
      c.restore()
      fill(grad(0, ground, 0, H, '#441627', '#230d21', '#080815'), 0, ground, W, H - ground)
      for(let j = 13; j >= 0; j--) {
        const s = 1.37 / (j - u + 1.16)
        const X = 500 + bend * (1 - s)
        for(let dir of [-1, 1]) {
          const x = X + 333 * s * dir
          const a = new Path2D()
          a.moveTo(x - 13 * s, ground)
          a.lineTo(x + 13 * s, ground)
          a.lineTo(x + dir * 230 + 54 * s, H)
          a.lineTo(x + dir * 230 - 54 * s, H)
          shape(a, grad(0, ground, 0, H, ember + 'bd', ember + '20', ember + '00'))
        }
      }
      for(let j = 0; j < 140; j++) {
        let f = rand(j * 6 + 1)
        const y = ground + f * f * (H - ground),
          x = rand(j + 43) * W
        fill(j % 4 ? '#12031369' : '#f9ab7c4d', x, y, 4 + 44 * rand(j + 3), 1.5)
      }
      for(let j = 0; j < 148; j++) {
        const d = (rand(j + 112) * 4 + 4 - depth * .094 % 4) % 4 + .2
        const x = 500 + (rand(j + 200) - .5) * 1450 / d,
          y = cy + (rand(j + 505) - .5) * 1180 / d
        dot(x, y, Math.min(3, 2 / d), '#ffcc96ae')
      }

      function heading(word, opacity, growth, reflection) {
        if(opacity <= .003) return
        c.save()
        c.globalAlpha = opacity
        c.font = '245px Anton,Impact,sans-serif'
        const amount = Math.min(scale, H * .48 / 245, 775 / Math.max(1, c.measureText(word).width)) * growth
        c.translate(500 + bend * .28, reflection ? 2 * ground - cy : cy)
        c.scale(amount, amount * (reflection ? -.84 : 1))
        c.shadowColor = '#2f0919'
        c.shadowBlur = 19
        txt(word, 0, 0, 245, reflection ? '#ec9976' : '#fff2cd', 'anton')
        c.restore()
      }
      const next = verse[k + 1] ?? verses[i + 1]?.words[0]
      // Hold on the last word through instrumental gaps and at the song end.
      const motion = next && !quiet ? (k === verse.length - 1 ?
        Math.min(q, clamp(1 - (verses[i].end - t) / .48)) : q) : 0
      const amount = .84 + .23 * q + .76 * Math.pow(motion, 7)
      const alpha = 1 - ease((motion - .8) / .2)
      const word = verse[k].toUpperCase()
      heading(word, alpha * .21, amount, true)
      heading(word, alpha * (quiet ? 1 : .68 + .32 * ease(q / .13)), amount, false)
      if(next && motion > .76) {
        const coming = ease((motion - .76) / .24)
        heading(next.toUpperCase(), .68 * coming, .17 + .67 * coming, false)
      }
      fill(grad(0, H * .75, 0, H, '#08071500', '#0b0514e5', '#080412'), 0, H * .75, W, H * .25)
      subtitle(i, 500, H * .885, 910, H * .195, (small ? 48 : 34) * Math.sqrt(scale), false)
      texture(.43)
    }

    // Artwork for a strip of film. Buildings, water and foreground poles
    // scroll at different depths; the whole strip advances on a line break.
    function scene(idx, x, y, w, h, part) {
      const n = (idx + 4) % 4
      const tones = [
      ['#11153b', '#61407c', '#fe8375', '#ffcb8e'],
      ['#071e35', '#195771', '#5fb4af', '#f8deb5'],
      ['#180f3c', '#782857', '#ee4d44', '#ffb760'],
      ['#0f1643', '#30448a', '#8a8bdb', '#f9babe']
    ][n]
      const drift = t * 29,
        hor = h * .615
      c.save()
      c.translate(x, y)
      c.beginPath()
      c.rect(0, 0, w, h)
      c.clip()
      fill(grad(0, 0, 0, hor, ...tones), 0, 0, w, h)
      const moonX = w * [.73, .26, .61, .35][n] - 29 * Math.sin(t * .32),
        moonY = h * .305 + 9 * Math.cos(t * .5)
      for(let m = 0; m < 105; m++) dot(rand(m + 44) * w, rand(m + 8) * hor * .71, rand(m + 87) * 1.55, '#fff3d487')
      glow(moonX, moonY, hor * .6, '#ffdfaca6')
      dot(moonX, moonY, Math.min(h * .126, w * .153), '#ffebbe')
      for(let j = 0; j < 95; j++) {
        const xx = (rand(j + 11) * 1500 - drift * .17 % 1500 + 1700) % 1500 - 220,
          yy = hor * (.22 + rand(j + 26) * .74)
        fill(j % 3 ? '#f4b5ae35' : '#2c194618', xx, yy, 30 + rand(j * 4) * 145, 1 + rand(j + 3) * 4)
      }
      // Distant ridgelines.
      for(let b = 0; b < 3; b++) {
        const path = new Path2D()
        path.moveTo(0, hor + 1)
        for(let a = 0; a <= w + 4; a += 4) {
          const X = a + drift * (.1 + b * .05) + n * 60
          path.lineTo(a, hor - 17 - (2 - b) * 19 + Math.sin(.011 * X + b * 2) * 21 + Math.sin(.037 * X) * 7 + rand(Math.floor(X / 7)) * 5)
        }
        path.lineTo(w, hor + 2)
        shape(path, ['#50325577', '#37244692', '#231c3e'][b])
      }
      fill(grad(0, hor, 0, h, tones[2], '#462745', '#110f27'), 0, hor, w, h - hor)
      for(let a = 0; a < 470; a++) {
        const f = rand(a + 123),
          ax = rand(a + 68) * w
        fill(Math.abs(ax - moonX) < (12 + f * 108) * rand(a + 28) ? '#ffe196bb' : '#13173966', ax, hor + f * (h - hor), 7 + 28 * rand(a), 1 + f * 2)
      }
      for(let layer = 0; layer < 2; layer++) {
        const unit = layer ? 45 : 23,
          d = drift * (layer ? .45 : .26),
          base = hor + layer * 12
        for(let m = Math.floor(d / unit) - 1; m < (w + d) / unit + 1; m++) {
          const X = m * unit - d,
            hh = (.13 + rand(19 * m + layer * 7 + n * 7) * .87) * (Math.min(h * .23, layer ? 88 : 107))
          const ink = layer ? '#101124' : '#231c3d'
          fill(ink, X, base - hh, unit + 1, hh + 2)
          if(m % 7 === 0) {
            fill(ink, X + 7, base - hh - 23, 2, 24)
            dot(X + 8, base - hh - 23, 1.7, '#ff855f')
          }
          for(let r = 1; r < hh / 9; r++)
            for(let z = 1; z < unit / 7; z++)
              if(rand(m * 145 + r * 4 + z * 7 + layer) > .66)
                fill(r % 3 === 0 ? '#a798bd' : '#ffc785', X + z * 7, base - r * 9, 3, 3)
        }
      }
      for(let a = -1; a < 3; a++) {
        let X = 880 * a - (drift * 1.8 % 880) + 745
        fill('#100e20', X, -10, 12, h + 12)
        fill('#100e20', X - 32, 49, 78, 7)
        for(let j = 0; j < 3; j++) stroke('M' + X + ' ' + (18 + j * 25) + ' q440 ' + (134 - j * 23) + ' 880 0', '#100e20', j ? 2 : 3.2)
      }
      if(pulse.mid+pulse.beat>0) {
        c.save()
        c.globalCompositeOperation = 'screen'
        c.globalAlpha = .20*pulse.mid+.32*pulse.beat
        glow(w*.94,h*.19,w*.74,'#ff7337')
        fill('#ffd4a329',0,0,w,h)
        c.restore()
      }
      fill(grad(0, h * .52, 0, h, '#05051400', '#0c0921a8', '#07081aea'), 0, h * .52, w, h * .48)
      fill('#070b19', 0, h - 12, w, 13)
      for(let j = 0; j < 24; j++) fill('#070b19', j * 67 - (drift * 2.3 % 67), h - 40, 5, 45)
      fill('#070b19', 0, h - 42, w, 6)
      subtitle(idx, w / 2, h * .774, w - 82, h * .34, (small ? 82 : 69) * scale, true, part)
      const leak = quiet ? 0 : clamp(1 - p / .75)
      if(part && leak > 0) glow(w * .1, h * .2, w * .85, 'rgba(255,106,38,' + leak * .52 + ')')
      c.restore()
    }

    function film() {
      fill('#151112')
      const step = H - Math.min(34, H * .06)
      const shift = quiet || !i ? 0 : 1 - ease(p / Math.min(.37, Math.max(.01, (verses[i].end - verses[i].start) * .3)))
      const offset = step * shift
      for(let a = shift > 0 ? -1 : 0; a <= 0; a++) {
        const Y = (H - step) / 2 + a * step + offset
        scene(i + a, 55, Y + 4, 890, step - 8, a === 0)
      }
      for(const x of [0, 945]) {
        fill('#171113', x, 0, 55, H)
        for(let a = -2; a < H / 59 + 1; a++) {
          const y = a * 59 + ((offset - step * i) % 59 + 59) % 59
          c.beginPath()
          c.roundRect(x + 13, y, 28, 36, 5)
          c.fillStyle = '#e4d5b5'
          c.fill()
        }
      }
      c.save()
      c.translate(77, 45 + offset)
      c.rotate(pi / 2)
      txt('LC   35    ' + pad(i + 1) + ' A', 0, 0, 17, '#ffb853', 'mono', 'left')
      c.restore()
      texture(.87)
      for(let j = 0; j < 9; j++) {
        const f = rand(j + Math.floor(t * 8))
        fill('#fff1da99', rand(9 * j + Math.floor(t * 10)) * W, f * H, 1.5, 1 + f * 2)
      }
    }

    return paint
  }
  return {
    styles,
    has,
    create
  }
})()
