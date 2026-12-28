'use strict'
const $ = id => document.getElementById(id)
const audio = document.querySelector('audio')
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const icons = {
  compass:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM16.5 7.5l-2.8 6.2-6.2 2.8 2.8-6.2z',
  heart:'M12 21 3.6 12.7C-2.2 6.6 6.1-.6 12 5.7 17.9-.6 26.2 6.6 20.4 12.7Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5.4 5.4',
  forward:'M4 12h16m-7-7 7 7-7 7',
  back:'M20 12H4m7-7-7 7 7 7',
  terminal:'M6 7l-5 5 5 5m12-10 5 5-5 5M14 4l-4 16',
  trend:'M2 18l7-7 4 4 9-10m-6 0h6v6',
  stars:'M10 3c.9 6.5 2.5 8 8 9-5.5 1-7.1 2.5-8 9-1-6.5-2.5-8-8-9 5.5-1 7-2.5 8-9ZM19 1v6m-3-3h6m-2 12v5m-2.5-2.5h5',
  sliders:'M3 7h4m4 0h10M3 17h10m4 0h4M7 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0m6 10a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  down:'m6 9 6 6 6-6',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  rows:'M3 5h1m4 0h13M3 12h1m4 0h13M3 19h1m4 0h13',
  word:'M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4',
  line:'M3 6h14M3 12h18M3 18h10',
  plain:'M4 5h16m-8 0v14m-4 0h8',
  other:'M10 18V5l10-2v13M10 18a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0m10-2a3.5 2.5 0 1 1-7 0 3.5 2.5 0 1 1 7 0',
  library: 'M4 4v16M9 4v16M14 5l5-1 3 15-5 1z',
  upload: 'M12 16V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  expand: 'M3 9V4h5m8 0h5v5M3 15v5h5m8 0h5v-5',
  focus: 'M8 3H3v5m18 0V3h-5M3 16v5h5m8 0h5v-5M9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  minus: 'M5 12h14', plus:'M5 12h14M12 5v14', close:'M6 6l12 12M6 18 18 6',
  branch:'M5 4v12m0 0a2.5 2.5 0 1 0 .1 0M16 7a2.5 2.5 0 1 0-.1 0M5 16c1-6 11 0 11-9',
  check:'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0m6-3 6 6m0-6-6 6',
  warning:'M12 3 2 20h20zM12 9v4m0 3v.1',
  braces:'M9 3Q6 3 6 6v3q0 3-3 3 3 0 3 3v3q0 3 3 3m6-18q3 0 3 3v3q0 3 3 3-3 0-3 3v3q0 3-3 3',
  shuffle:'M3 6h2c7 0 6 12 13 12h3m-3-3 3 3-3 3M3 18h2q3 0 5-4M14 9q2-3 4-3h3m-3-3 3 3-3 3',
  repeat:'M17 2l4 4-4 4m4-4H7a4 4 0 0 0-4 4v2m4 10-4-4 4-4m-4 4h14a4 4 0 0 0 4-4v-2',
  play:'M7 4q0-1 1.2-.4L21 11.4q1 .6 0 1.2L8.2 20.4Q7 21 7 20z',
  pause:'M6 4h4v16H6zM14 4h4v16h-4z',
  next:'M4 5l11 7-11 7zM17 5h2v14h-2z',
  prev:'M20 5 9 12l11 7zM5 5h2v14H5z',
  volume:'M3 9h4l5-4v14l-5-4H3zM16 8q3 4 0 8m3-11q6 7 0 14',
  muted:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6'
}
function icon(el, name, title) {
  el.querySelector('svg')?.remove()
  el.insertAdjacentHTML('afterbegin','<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>')
  if (title) el.title = title
  if (el.title) el.setAttribute('aria-label', el.title)
}
document.querySelectorAll('[data-icon]').forEach(el => icon(el,el.dataset.icon))
$('library').setAttribute('aria-label','Biblioteca')

let index = 0, zoom = 100, shuffle = false, frame, noticeTimer
let rows = [], active = -1, typed = -1
const time = seconds => Math.floor(seconds/60)+':'+String(Math.floor(seconds%60)).padStart(2,'0')
function notice(message) {
  clearTimeout(noticeTimer)
  $('notice').textContent = message
  $('notice').hidden = false
  noticeTimer = setTimeout(() => $('notice').hidden=true, 4000)
}

function parseLyrics(text) {
  const timed = [], plain = []
  for (const line of text.trim().split(/\r?\n/)) {
    const pattern = /\[(\d+):([0-5]\d(?:\.\d+)?)\]/g
    const words = line.replace(pattern,'').trim()
    if (!words || /^\[(ar|ti|al|by|offset|length|re|ve):/i.test(words)) continue
    const stamps = [...line.matchAll(pattern)]
    if (!stamps.length) plain.push(words)
    // Enhanced LRC supports absolute word cues and an optional end cue.
    const marker = /<(\d+):([0-5]\d(?:\.\d+)?)>/g
    const cues = [...words.matchAll(marker)].map(([,m,s])=>Number(m)*60+Number(s))
    const clean = words.replace(marker,'').trim()
    if (!clean) continue
    for (const [,m,s] of stamps) {
      const start = Number(m)*60+Number(s)
      const count = clean.split(/\s+/).length
      const usable = stamps.length===1 && (cues.length===count || cues.length===count+1)
        && cues[0]===start && cues.every((t,i)=>!i || t>cues[i-1])
      timed.push([start,clean,usable ? cues : null])
    }
  }
  if (timed.length && plain.length) throw Error('Faltan marcas de tiempo en algunas líneas.')
  if (timed.length) return {lines:timed.sort((a,b)=>a[0]-b[0])}
  if (plain.length) return {plain}
  throw Error('Añade al menos un verso.')
}

// The words are the tokens. Keep the lyric's order and vary the punctuation.
function stylize(text, i) {
  const words = text.trim().split(/\s+/)
  const first = words[0], rest = words.slice(1).join(' ')
  if (!rest) return [['fn',first],['punct',';']]
  const last = words.at(-1)
  const head = words.slice(0,-1).join(' ')
  switch (i%8) {
    case 0: return [['key',first+' '],['',words.slice(1,-1).join(' ') + (words.length>2?' ':'')],['fn',last],['punct',' {']]
    case 1: return [['fn',first],['punct','('],['',rest],['punct',');']]
    case 2: return [['comment','// '+text]]
    case 3: return [['',first],['punct','.'],['fn',words[1]],['punct','('],['',words.slice(2).join(' ')],['punct',');']]
    case 4: return [['fn',first],['punct','('],['',rest],['punct',');']]
    case 5: return [['',head],['key',' => '],['fn',last],['punct',';']]
    case 6: return [['comment','// '+text]]
    case 7: return [['',head],['key',' && '],['fn',last],['punct',';']]
  }
}

const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : null
const letters = text => segmenter
  ? Array.from(segmenter.segment(text), part => part.segment)
  : Array.from(text)

// Locate the original words inside the decorative punctuation, then map
// character weights to seconds between consecutive vocal attacks.
function wordStops(stops, text, words, cues, end) {
  if (!cues || cues.at(-1)>end) return null
  const offsets = []
  let pos = 0
  for (const word of words.split(/\s+/)) {
    const at = text.indexOf(word,pos)
    if (at<0) return null
    offsets.push(letters(text.slice(0,at)).length)
    pos = at+word.length
  }
  offsets[0] = 0
  offsets.push(stops.length-1)
  const times = [0]
  for (let i=0;i<offsets.length-1;i++) {
    const from = offsets[i], to = offsets[i+1]
    const span = (cues[i+1] ?? Math.min(end,cues[i]+.65))-cues[i]
    for (let j=from+1;j<=to;j++) {
      const weight = (stops[j]-stops[from])/(stops[to]-stops[from])
      times.push(cues[i]-cues[0]+span*weight)
    }
  }
  return times
}

function buildCode(track) {
  const name = track.title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'_') || 'song'
  $('filename').textContent = name+'.js'
  const lines = track.lines || track.plain.map((line,i)=>[audio.duration*i/track.plain.length,line])
  rows = []
  $('code').replaceChildren()
  function add(tokens,start,end,indent=false,words,cues) {
    const el = document.createElement('div')
    el.className = indent ? 'line indent' : 'line'
    el.innerHTML = '<span class="num"></span><div class="value"></div>'
    el.firstChild.textContent = String(rows.length+1).padStart(2,'0')
    const stops = [0]
    const parts = tokens.map(([color,text])=>{
      const span = document.createElement('span')
      span.className = color
      el.lastChild.append(span)
      const chars = letters(text)
      // Longer gaps after words give the cursor a natural typing rhythm.
      for (const char of chars) {
        const weight = /\s/.test(char) ? 1.95 : /[();.{}]/.test(char) ? .48 : 1
        stops.push(stops.at(-1)+weight)
      }
      return {span,chars}
    })
    $('code').append(el)
    const times = wordStops(stops,tokens.map(token=>token[1]).join(''),words,cues,end)
    rows.push({el,parts,stops:times || stops,length:stops.length-1,start,end,exact:!!times})
  }
  if(lines[0][0]>0) add([['comment','// '+track.title]],0,lines[0][0])
  lines.forEach(([start,words,cues],i)=>{
    if(i%8===4) add([['punct','}']],start,start)
    add(stylize(words,i),start,lines[i+1]?.[0]??audio.duration,i%8>0 && i%8<4,words,cues)
  })
  active = typed = -1
  renderCode()
}

function write(row,count) {
  for (const {span,chars} of row.parts) {
    const next = chars.slice(0,Math.max(0,count)).join('')
    if (span.textContent !== next) span.textContent = next
    count -= chars.length
  }
}

function smooth(v) {
  const t = Math.max(0,Math.min(1,v))
  return t*t*(3-2*t)
}

// Derive the whole camera pose from song time, even on a seek or a paused resize.
function aim(row,t,fraction) {
  const code = $('code'), stage = code.parentElement
  const w = stage.clientWidth, h = stage.clientHeight
  const line = row.el, value = line.lastChild
  if (reduced.matches) {
    code.style.transform = 'translateY('+Math.round(h*.6-line.offsetTop-line.offsetHeight/2)+'px)'
    return
  }
  const scale = 1.04 + .085*Math.sin(t*1.13) + .04*Math.sin(t*.46)
  const step = line.offsetHeight
  const prev = rows[active-1]
  const distance = prev?.start===row.start ? 2 : 1
  const enter = active ? smooth((t-row.start)/Math.min(.48,(row.end-row.start)*.25)) : 1
  const y = h*(.58+.045*Math.sin(t*.69)) - scale*(line.offsetTop+step*(.5-distance*(1-enter)))
  // Anticipate the next glyph continuously instead of jumping one column at a time.
  const cursor = (value.offsetLeft+value.offsetWidth+step*.36*fraction)*scale
  const margin = w*((w<h ? .18 : .12)+.026*Math.cos(t*.73))
  const overflow = cursor+margin-w*.73
  const pan = (overflow+Math.hypot(overflow,w*.115))/2
  const reset = active===rows.length-1 ? 0 : smooth(1-(row.end-t)/Math.min(.6,(row.end-row.start)*.14))
  const x = margin-pan*(1-reset)
  code.style.transform = 'translate3d('+x+'px,'+y+'px,0) scale('+scale+')'
  value.style.setProperty('--pulse',.88+.12*Math.cos(t*8))
  value.style.setProperty('--fade',1-reset)
}

function renderCode(t=audio.currentTime) {
  if(!rows.length) return
  const n = Math.max(0,rows.findLastIndex(row=>t>=row.start))
  const row = rows[n]
  const duration = Math.max(.01,row.end-row.start)
  const phase = Math.max(0,(t-row.start)/duration)
  const progress = reduced.matches ? 1 : Math.min(1,phase/Math.min(.80,6/duration))
  const target = row.exact && !reduced.matches
    ? Math.max(0,t-row.start) : progress*row.stops.at(-1)
  const count = row.stops.findLastIndex(stop=>stop<=target)
  const fraction = count===row.length ? 0 :
    (target-row.stops[count])/(row.stops[count+1]-row.stops[count])
  if(active!==n) {
    rows.forEach((other,i)=>{
      other.el.hidden = i>n || i<n-32
      other.el.classList.toggle('current',i===n)
      if(i<n && !other.el.hidden) {
        write(other,other.length)
        other.el.style.opacity = Math.max(.12,.76-(n-i)*.078)
      } else other.el.style.opacity = ''
    })
  }
  if(active!==n || typed!==count) {
    write(row,count)
    active = n
    typed = count
    $('location').textContent = 'Ln '+(n+1)+', Col '+(count+1)
  }
  aim(row,t,fraction)
}
reduced.addEventListener('change',()=>renderCode())
function resize(amount) {
  zoom = Math.max(60,Math.min(200,amount))
  $('zoom').textContent = zoom+'%'
  $('code').style.setProperty('--zoom',zoom/100)
  $('smaller').disabled = zoom===60
  $('larger').disabled = zoom===200
  renderCode()
}
$('smaller').onclick = ()=>resize(zoom-10)
$('larger').onclick = ()=>resize(zoom+10)
$('zoom').onclick = ()=>resize(100)
function focusMode() {
  const focused = document.body.classList.toggle('focus')
  $('focusMode').title = focused ? 'Salir del enfoque' : 'Modo enfoque (F)'
  $('focusMode').blur()
  renderCode()
}
$('focusMode').onclick = focusMode
$('scene').parentElement.onclick = ()=>{
  if(document.body.classList.contains('focus')) focusMode()
}
$('expand').onclick = async ()=>{
  try {
    if(document.fullscreenElement) await document.exitFullscreen()
    else await document.documentElement.requestFullscreen()
  } catch { focusMode() }
}

// Decode short tracks once and keep only the amplitude envelope.
async function waveform(track) {
  if(track.peaks) return
  try {
    const response = await fetch(track.src)
    if(!response.ok || Number(response.headers.get('Content-Length'))>24000000) return
    const context = new OfflineAudioContext(1,1,22050)
    const buffer = await context.decodeAudioData(await response.arrayBuffer())
    const data = buffer.getChannelData(0)
    const peaks = Array.from({length:900},(_,i)=>{
      let peak = 0
      for(let j=Math.floor(i*data.length/900);j<(i+1)*data.length/900;j+=4)
        peak=Math.max(peak,Math.abs(data[j]))
      return peak
    })
    const max = Math.max(.01,...peaks)
    track.peaks = peaks.map(v=>v/max)
    draw()
  } catch { /* The seek bar also works without decoded audio. */ }
}
function draw() {
  const {width:w,height:h} = canvas
  const peaks = tracks[index].peaks
  const ratio = audio.currentTime/(audio.duration||1)
  ctx.clearRect(0,0,w,h)
  const bars = Math.floor(w/(4*devicePixelRatio))
  for(let i=0;i<bars;i++) {
    const amp = peaks?.[Math.floor(i*peaks.length/bars)]??.17
    const height = Math.max(2,amp*h)
    ctx.fillStyle = i/bars<ratio?'#b896ff':'#514e66'
    ctx.fillRect(Math.round(i*w/bars),(h-height)/2,2.4*devicePixelRatio,height)
  }
}
new ResizeObserver(()=>{
  canvas.width = canvas.clientWidth*devicePixelRatio
  canvas.height = canvas.clientHeight*devicePixelRatio
  draw()
}).observe(canvas)
new ResizeObserver(()=>renderCode()).observe($('scene'))
function update() {
  $('seek').value = audio.currentTime
  $('elapsed').textContent = time(audio.currentTime)
  renderCode()
  draw()
}
function tick() {
  update()
  if(!audio.paused) frame = requestAnimationFrame(tick)
}
async function play() {
  try { await audio.play() }
  catch(e) { if(e.name!=='AbortError') notice('No se pudo reproducir el audio.') }
}
let request = 0
async function load(i,autoplay=false,position=0) {
  const id = ++request
  audio.pause()
  index = (i+tracks.length)%tracks.length
  const track = tracks[index]
  // A local blob allows seeking even on hosts without HTTP byte ranges.
  if (!track.src.startsWith('blob:') && location.protocol!=='file:') {
    try {
      const response = await fetch(track.src)
      if(response.ok) track.src = URL.createObjectURL(await response.blob())
    } catch { /* Fall back to native playback. */ }
  }
  if(id!==request) return
  rows = []
  $('code').replaceChildren()
  $('song').textContent = track.title
  $('artist').textContent = track.artist
  $('track').style.setProperty('--hue',index*78+'deg')
  $('duration').textContent = '0:00'
  $('seek').disabled = true
  audio.onloadedmetadata = ()=>{
    $('seek').max = audio.duration
    $('seek').disabled = false
    $('duration').textContent = time(audio.duration)
    if(position && !autoplay && audio.paused) audio.currentTime=position
    buildCode(track)
    update()
    if(audio.duration<600) waveform(track)
  }
  audio.src = track.src
  update()
  if(autoplay) play()
}
audio.onplay = ()=>{
  icon($('play'),'pause','Pausar')
  cancelAnimationFrame(frame)
  tick()
}
audio.onpause = ()=>{
  icon($('play'),'play','Reproducir')
  cancelAnimationFrame(frame)
  update()
}
audio.onseeked = update
audio.onerror = ()=>notice('Audio no disponible. Comprueba el formato o la ruta.')
$('play').onclick = ()=>audio.paused?play():audio.pause()
function next() {
  load(index+1+(shuffle?Math.floor(Math.random()*(tracks.length-1)):0),true)
}
audio.onended = next
$('next').onclick = next
$('prev').onclick = ()=>{
  if(audio.currentTime>3) { audio.currentTime = 0; update() }
  else load(index-1,true)
}
$('shuffle').onclick = ()=> $('shuffle').setAttribute('aria-pressed',shuffle=!shuffle)
$('repeat').onclick = ()=> $('repeat').setAttribute('aria-pressed',audio.loop=!audio.loop)
$('seek').oninput = ()=>{ audio.currentTime = Number($('seek').value); update() }
$('mute').onclick = ()=>{ audio.muted=!audio.muted }
$('volume').oninput = ()=>{ audio.volume = Number($('volume').value); audio.muted=false }
audio.onvolumechange = ()=>{
  const muted = audio.muted || !audio.volume
  icon($('mute'),muted?'muted':'volume',muted?'Activar sonido':'Silenciar')
  $('volume').value = muted?0:audio.volume
}
audio.volume = .75
$('library').onclick = $('track').onclick = ()=>{
  $('tracks').replaceChildren()
  tracks.forEach((track,i)=>{
    const button = document.createElement('button')
    button.innerHTML = '<span class="cover"></span>'
    button.style.setProperty('--hue',i*78+'deg')
    button.append(track.title+' — '+track.artist)
    button.setAttribute('aria-pressed',i===index)
    button.onclick = ()=>{ $('list').close(); load(i,true) }
    $('tracks').append(button)
  })
  $('list').showModal()
}
$('upload').onclick = ()=>$('importer').showModal()
$('lrc').onchange = async ()=>{
  const file = $('lrc').files[0]
  if(file) $('lyrics').value = await file.text()
}
$('add').onsubmit = async event=>{
  event.preventDefault()
  const file = $('file').files[0]
  const src = URL.createObjectURL(file)
  const submit = $('add').querySelector('button')
  submit.disabled = true
  try {
    const lyrics = parseLyrics($('lyrics').value)
    const probe = new Audio()
    await new Promise((resolve,reject)=>{
      probe.onloadedmetadata = resolve
      probe.onerror = ()=>reject(Error('El navegador no reconoce este audio. Prueba con un MP3.'))
      probe.src = src
    })
    if(!Number.isFinite(probe.duration) || lyrics.lines?.at(-1)[0]>=probe.duration)
      throw Error('Comprueba la duración y los tiempos de la letra.')
    tracks.push({title:file.name.replace(/\.[^.]*$/,''),artist:'Local',src,...lyrics})
  } catch(e) {
    URL.revokeObjectURL(src)
    $('error').textContent = e.message
    return
  } finally { submit.disabled=false }
  $('error').textContent = ''
  $('importer').close()
  $('add').reset()
  load(tracks.length-1)
}
document.addEventListener('keydown',e=>{
  if(document.body.classList.contains('browsing') || document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return
  if(e.key==='Escape' && document.body.classList.contains('focus')) focusMode()
  if(e.key.toLowerCase()==='f') focusMode()
  if(e.code==='Space' && (document.body.classList.contains('focus') || !e.target.matches('button'))) {
    e.preventDefault()
    $('play').click()
  }
})
