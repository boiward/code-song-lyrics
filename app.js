'use strict'
const $ = id => document.getElementById(id)
const audio = document.querySelector('audio')
const canvas = document.querySelector('canvas')
const ctx = canvas.getContext('2d')
const icons = {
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
    for (const [,m,s] of stamps) timed.push([Number(m)*60+Number(s),words])
  }
  if (timed.length && plain.length) throw Error('Faltan marcas de tiempo en algunas líneas.')
  if (timed.length) return {lines:timed.sort((a,b)=>a[0]-b[0])}
  if (plain.length) return {plain}
  throw Error('Añade al menos un verso.')
}

// Each row contains styled fragments. User text only enters the DOM as text.
function buildCode(track) {
  const name = track.title.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase()
    .replace(/[^a-z0-9]+/g,'_').replace(/^\d/,'_$&') || 'song'
  $('filename').textContent = name+'.js'
  const lines = track.lines || track.plain.map((line,i)=>[audio.duration*i/track.plain.length,line])
  rows = []
  $('code').replaceChildren()
  function add(tokens,start=-1,end=0) {
    const el = document.createElement('div')
    el.className = 'line'
    el.innerHTML = '<span class="num"></span><div class="value"></div>'
    el.firstChild.textContent = rows.length+1
    let length = 0
    const parts = tokens.map(([color,text])=>{
      const span = document.createElement('span')
      span.className = color
      el.lastChild.append(span)
      const chars = Array.from(text)
      length += chars.length
      if (start<0) span.textContent = text
      return {span,chars}
    })
    $('code').append(el)
    rows.push({el,parts,length,start,end})
  }
  add([['comment','// '+track.title+' — '+track.artist]])
  add([])
  add([['key','async function '],['fn',name],['brace','() {']])
  const verbs = ['sing','echo','whisper','sing']
  lines.forEach(([start,words],i)=>{
    if(i && i%4===0) add([])
    const tokens = i%4===0
      ? [['key','  const '],['var','verse'+(1+i/4)],['',' = '],['str',JSON.stringify(words)],['',';']]
      : [['key','  await '],['fn',verbs[i%4]],['brace','('],['str',JSON.stringify(words)],['brace',')'],['',';']]
    add(tokens,start,lines[i+1]?.[0]??audio.duration)
  })
  add([['brace','}']],audio.duration-.12,audio.duration)
  active = typed = -1
  renderCode()
}

function centerLine() {
  const code = $('code'), line = rows[active]?.el
  if(!line) return
  const height = code.parentElement.clientHeight
  const shift = Math.max(0,line.offsetTop+line.offsetHeight-height*.78)
  code.style.transform = 'translateY(-'+Math.round(shift)+'px)'
}
function write(row,count) {
  for (const {span,chars} of row.parts) {
    const next = chars.slice(0,Math.max(0,count)).join('')
    if (span.textContent !== next) span.textContent = next
    count -= chars.length
  }
}
function renderCode() {
  if(!rows.length) return
  const t = audio.currentTime
  let n = rows.findLastIndex(row=>row.start>=0 && t>=row.start)
  if(n<0) n=2
  const row = rows[n]
  const progress = row.start<0 || matchMedia('(prefers-reduced-motion: reduce)').matches
    ? 1 : Math.min(1,(t-row.start)/Math.max(.01,Math.min(5,(row.end-row.start)*.84)))
  // Type the syntax quickly so the listener sees the lyric near the cue.
  const quote = row.parts.findIndex(part=>part.span.className==='str')
  let count = Math.floor(progress*row.length)
  if (quote>=0 && progress<1) {
    const prefix = row.parts.slice(0,quote).reduce((sum,part)=>sum+part.chars.length,1)
    count = Math.floor(progress<.1 ? prefix*progress*10 :
      prefix+(row.length-prefix)*(progress-.1)/.9)
  }
  if(active===n && typed===count) return
  if(active!==n) {
    rows.forEach((other,i)=>{
      other.el.hidden = i>n
      other.el.classList.toggle('current',i===n)
      if(i<n && other.start>=0 && i>=active) write(other,other.length)
    })
    active=n
  }
  write(row,count)
  typed=count
  $('location').textContent = 'Ln '+(n+1)+', Col '+(count+1)
  centerLine()
}
function resize(amount) {
  zoom = Math.max(60,Math.min(200,amount))
  $('zoom').textContent = zoom+'%'
  $('code').style.setProperty('--zoom',zoom/100)
  $('smaller').disabled = zoom===60
  $('larger').disabled = zoom===200
  centerLine()
}
$('smaller').onclick = ()=>resize(zoom-10)
$('larger').onclick = ()=>resize(zoom+10)
$('zoom').onclick = ()=>resize(100)
function focusMode() {
  const focused = document.body.classList.toggle('focus')
  $('focusMode').title = focused ? 'Salir del enfoque' : 'Modo enfoque (F)'
  centerLine()
}
$('focusMode').onclick = focusMode
$('scene').onclick = $('code').onclick = ()=>{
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
new ResizeObserver(centerLine).observe($('scene'))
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
  if(document.querySelector('dialog[open]') || e.ctrlKey || e.metaKey || e.altKey) return
  if(e.key==='Escape' && document.body.classList.contains('focus')) focusMode()
  if(e.key.toLowerCase()==='f') focusMode()
  if(e.code==='Space' && !e.target.matches('button')) {
    e.preventDefault()
    $('play').click()
  }
})
// A paused preview shows how the verse looks partway through the demo.
load(0,false,16.6)
