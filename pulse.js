'use strict'

// Only Studio has access to the decoded recording. Other editors use silence.
const silentPulse = Object.freeze({bass:0,mid:0,high:0,beat:0,strike:-1})

function createPulse(audio,reduced,redraw) {
  const menu = document.getElementById('pulse')
  const toggle = menu.querySelector('summary')
  const modes = [...menu.querySelectorAll('button')]
  const status = document.getElementById('pulseStatus')
  const meters = [...menu.querySelectorAll('.pulseBands b')]
  const bars = [...document.getElementById('pulseIcon').children]
  const key = 'lyricode.pulse'
  const gains = [0,.38,.7,1]
  let mode = 2
  try {
    const saved = localStorage.getItem(key)
    if(saved!==null && gains[Number(saved)]!==undefined) mode = Number(saved)
  } catch {}
  const levels = {...silentPulse}
  const bands = [
    {name:'bass',from:35,to:160},
    {name:'mid',from:160,to:2200},
    {name:'high',from:2200,to:10500}
  ]
  let context, source, analyser, bins, previous, linked = false
  let unavailable = !window.AudioContext
  const enabled = ()=>mode>0 && !reduced.matches && !unavailable

  function display() {
    const {bass,mid,high} = levels
    bars[0].style.scale = bars[4].style.scale = '1 '+(.25+.75*high)
    bars[1].style.scale = bars[3].style.scale = '1 '+(.52+.48*mid)
    bars[2].style.scale = '1 '+(.73+.27*bass)
    if(menu.open) meters.forEach((meter,i)=>meter.style.scale = levels[bands[i].name]+' 1')
  }
  function reset() {
    previous = null
    Object.assign(levels,silentPulse)
    for(const band of bands) {
      band.peak = .025
      band.average = band.last = 0
    }
    display()
  }
  function describe() {
    menu.classList.toggle('enabled',enabled())
    modes.forEach((button,i)=>button.setAttribute('aria-pressed',i===mode))
    status.textContent = reduced.matches ? 'Pausado por la preferencia de movimiento reducido.' :
      unavailable ? 'El análisis de audio no está disponible en este navegador.' :
      !mode ? 'Se mantienen las animaciones originales.' :
      audio.paused ? 'Pulsa reproducir para ver el efecto.' :
      'El tema reacciona al audio en tiempo real.'
  }

  // Route the signal straight to the speakers. The analyser is a parallel
  // branch, attached only while needed. Never switch to a suspended context.
  function connect() {
    if(!enabled() || context.state!=='running' || linked) return
    if(!source) {
      analyser = context.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0
      bins = new Float32Array(analyser.frequencyBinCount)
      const bin = analyser.fftSize/context.sampleRate
      for(const band of bands) {
        band.start = Math.max(1,Math.round(band.from*bin))
        band.end = Math.min(bins.length,Math.round(band.to*bin))
      }
      source = context.createMediaElementSource(audio)
      source.connect(context.destination)
    }
    source.connect(analyser)
    linked = true
  }
  async function start() {
    try {
      if(!context && enabled()) context = new AudioContext()
      if(!context) return
      if(context.state!=='running') await context.resume()
      if(!audio.paused) connect()
    } catch {
      unavailable = true
      describe()
    }
  }
  function configure() {
    reset()
    if(!enabled() && linked) {
      source.disconnect(analyser)
      linked = false
    }
    if(!audio.paused) start()
    describe()
    redraw()
  }
  function sample() {
    if(!linked || audio.paused || audio.seeking || context.state!=='running') return
    const t = audio.currentTime
    if(previous===t) return
    if(previous!==null && (t<previous || t-previous>.25)) reset()
    const dt = previous===null ? .016 : t-previous
    analyser.getFloatFrequencyData(bins)
    let hit = 0
    for(const band of bands) {
      // FFT values are in dB. Track a slowly falling reference per band
      // so quiet masters and bright mixes can use the same visual range.
      let power = 0
      for(let j=band.start;j<band.end;j++) power += 10**(bins[j]/10)
      const amplitude = Math.sqrt(power)
      band.peak = Math.max(.004,amplitude,band.peak*Math.exp(-dt/2.5))
      const value = Math.sqrt(Math.max(0,amplitude-.0006)/band.peak)
      const rise = Math.min(value-band.average,(value-band.last)*2)
      hit = Math.max(hit,rise*(band.name==='bass' ? 1 : .72))
      band.last = value
      band.average += (value-band.average)*(1-Math.exp(-dt/.24))
      const target = gains[mode]*value
      const tau = target>levels[band.name] ? .032 : .145
      levels[band.name] += (target-levels[band.name])*(1-Math.exp(-dt/tau))
      if(levels[band.name]<.001) levels[band.name] = 0
    }
    levels.beat *= Math.exp(-dt/.14)
    if(previous!==null && hit>.19 && t-levels.strike>.19) {
      levels.strike = t
      levels.beat = gains[mode]*Math.min(1,hit*2.5)
    }
    if(levels.beat<.001) levels.beat = 0
    previous = t
    display()
  }
  modes.forEach((button,i)=>button.onclick = ()=>{
    mode = i
    try { localStorage.setItem(key,String(mode)) } catch {}
    configure()
  })
  menu.ontoggle = display
  document.addEventListener('click',e=>{
    if(menu.open && !menu.contains(e.target)) menu.open = false
  })
  menu.onfocusout = e=>{
    if(e.relatedTarget && !menu.contains(e.relatedTarget)) menu.open = false
  }
  document.addEventListener('keydown',e=>{
    if(menu.open && e.key==='Escape') {
      menu.open = false
      toggle.focus()
    }
  })
  audio.addEventListener('play',()=>{ start(); describe() })
  audio.addEventListener('pause',()=>{ reset(); describe() })
  audio.addEventListener('seeking',reset)
  audio.addEventListener('emptied',reset)
  reduced.addEventListener('change',configure)
  reset()
  describe()
  return {levels,start,sample}
}
