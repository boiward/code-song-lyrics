'use strict'

// A single selection drives both lyric views. Each retains its own clock.
const lyricThemes = (() => {
  const styles = [
    ['code','Código','Editor y cursor'],
    ['spiral','Espiral','Giros de 90°'],
    ['rock','Rock','Cartel de concierto'],
    ['rap','Rap','Palabra a palabra'],
    ['jazz','Jazz','Luz de club']
  ]
  const key = 'lyricode.theme'
  let selected = 'code'
  try {
    const saved = localStorage.getItem(key)
    if(styles.some(([id])=>id===saved)) selected = saved
  } catch { /* Private browsing can disable storage. */ }
  const views = []
  function select(value) {
    selected = value
    try { localStorage.setItem(key,selected) } catch {}
    views.forEach(view=>view())
  }
  function attach(section,redraw) {
    const shell = section.parentElement
    const toggle = shell.querySelector('.themeToggle')
    const menu = document.createElement('div')
    menu.className = 'themeMenu'
    menu.hidden = true
    menu.id = toggle.id+'Menu'
    menu.setAttribute('role','group')
    menu.setAttribute('aria-label','Temas de la letra')
    toggle.setAttribute('aria-controls',menu.id)
    toggle.setAttribute('aria-expanded','false')
    section.append(menu)
    function close() {
      menu.hidden = true
      toggle.setAttribute('aria-expanded','false')
    }
    for(const [id,name,description] of styles) {
      const button = document.createElement('button')
      button.dataset.style = id
      button.innerHTML = '<span>'+name+'</span><small>'+description+'</small>'
      button.onclick = ()=>{
        close()
        select(id)
        toggle.focus({preventScroll:true})
      }
      menu.append(button)
    }
    toggle.onclick = ()=>{
      if(!menu.hidden) return close()
      menu.hidden = false
      toggle.setAttribute('aria-expanded','true')
      menu.querySelector('[aria-pressed=true]').focus({preventScroll:true})
    }
    document.addEventListener('click',e=>{
      if(!menu.hidden && !toggle.contains(e.target) && !menu.contains(e.target)) close()
    })
    document.addEventListener('keydown',e=>{
      if(!menu.hidden && e.key==='Escape') {
        e.preventDefault()
        close()
        toggle.focus()
      }
    })
    shell.addEventListener('focusout',e=>{
      if(e.relatedTarget && !menu.contains(e.relatedTarget) && !toggle.contains(e.relatedTarget)) close()
    })
    function sync() {
      shell.dataset.theme = selected
      for(const button of menu.children) {
        const chosen = button.dataset.style===selected
        button.setAttribute('aria-pressed',chosen)
        if(chosen) toggle.title = 'Temas · '+button.firstChild.textContent
      }
    }
    sync()
    views.push(()=>{sync();redraw()})
  }
  return {attach,get current(){return selected}}
})()

// The fallback clock weights words by length. Exact LRC starts always win.
function timedVerse([start,text,cues],end) {
  const words = text.trim().split(/\s+/)
  const weights = words.map(word=>Math.sqrt(word.length))
  const seconds = Math.min(8,end-start)/weights.reduce((a,b)=>a+b,0)
  const starts = [start]
  weights.forEach(w=>starts.push(starts.at(-1)+seconds*w))
  if(cues && cues.at(-1)<=end) {
    cues.forEach((t,i)=>starts[i]=t)
    if(cues.length===words.length) starts[words.length] = Math.min(end,cues.at(-1)+.65)
  }
  return {start,end,text,words,starts}
}

function createEditor(code,filename,position,clock) {
  const original = createCodeEditor(code,filename,position,clock)
  const section = code.parentElement
  const surface = document.createElement('div')
  surface.className = 'poster'
  section.append(surface)
  let song, duration, verses, last, paint, size
  function clear() {
    original.clear()
    surface.replaceChildren()
    song = verses = paint = size = null
    last = -1
  }
  function buildCode(track,seconds) {
    clear()
    song = track
    duration = seconds
    if(lyricThemes.current==='code') return original.buildCode(track,seconds)
    filename.textContent = track.title
    const lines = track.lines || track.plain.map((text,i)=>[i*seconds/track.plain.length,text])
    verses = lines.map((line,i)=>timedVerse(line,lines[i+1]?.[0]??seconds))
    if(verses[0].start>0) verses.unshift(timedVerse([0,track.title],verses[0].start))
    renderCode()
  }
  function renderCode(t=clock()) {
    if(!song) return
    if(!verses) return original.renderCode(t)
    const i = Math.max(0,verses.findLastIndex(row=>row.start<=t))
    const w = section.clientWidth, h = section.clientHeight
    if(!w || !h) return
    const theme = lyricThemes.current
    const scale = Number(code.style.getPropertyValue('--zoom')) || 1
    const dimensions = [w,h,scale,reduced.matches].join('/')
    if(i!==last || dimensions!==size) {
      position.textContent = (i+1)+' / '+verses.length
      surface.replaceChildren()
      paint = theme==='spiral'
        ? spiralVerse(surface,verses,i,w,h,scale)
        : posterVerse(surface,verses,i,w,h,scale,theme)
      last = i
      size = dimensions
    }
    const row = verses[i]
    const k = Math.min(row.words.length-1,Math.max(0,row.starts.findLastIndex(start=>t>=start)))
    const fraction = Math.min(1,Math.max(0,(t-row.starts[k])/Math.max(.01,row.starts[k+1]-row.starts[k])))
    paint(t-row.start,k,fraction)
  }
  lyricThemes.attach(section,()=>{if(song) buildCode(song,duration)})
  document.fonts.addEventListener('loadingdone',()=>{if(verses){size=null;renderCode()}})
  return {buildCode,renderCode,clear}
}

function posterVerse(stage,verses,i,w,h,zoom,theme) {
  const row = verses[i]
  const jazz = theme==='jazz', rap = theme==='rap'
  const block = document.createElement('div')
  block.className = 'stanza'
  const words = row.words.map((text,k)=>{
    const span = document.createElement('span')
    span.textContent = text
    if(k) block.append(' ')
    block.append(span)
    return span
  })
  stage.append(block)
  const maxWidth = w*(rap?.78:.83)
  const maxHeight = h*(jazz?.46:.70)
  let font = Math.min(w*(jazz?.081:rap?.102:.142),h*(jazz?.21:rap?.24:.33))*zoom
  block.style.width = maxWidth+'px'
  // Fit the whole stanza, including unbroken words, on a narrow phone.
  for(let pass=0;pass<8;pass++) {
    block.style.fontSize = font+'px'
    if(block.scrollWidth<=maxWidth+1 && block.offsetHeight<=maxHeight) break
    font *= Math.min(.91,maxWidth/block.scrollWidth,Math.sqrt(maxHeight/block.offsetHeight))
  }
  if(jazz) {
    for(const delta of [-1,1]) {
      const echo = document.createElement('div')
      echo.className = delta<0 ? 'echo before' : 'echo after'
      echo.textContent = verses[i+delta]?.text || ''
      stage.append(echo)
    }
  }
  const quiet = reduced.matches
  let current = -1
  return (elapsed,k,fraction)=>{
    if(k!==current) {
      words.forEach((word,n)=>{
        word.className=n<k?'sung':n===k?'lit':'waiting'
        word.style.transform = ''
      })
      current = k
    }
    if(quiet) return
    const rise = 1-smooth(elapsed/Math.min(.65,(row.end-row.start)*.25))
    const hit = (1-fraction)**4
    if(jazz) {
      block.style.transform = 'translateY('+(rise*18-3*Math.sin(elapsed))+ 'px)'
      block.style.opacity = 1-rise*.65
      words[k].style.setProperty('--sweep',fraction*110+'%')
    } else if(rap) {
      block.style.transform = 'rotate(-3deg) translateX('+(-rise*5)+'%)'
      words[k].style.transform = 'rotate('+(k%2?4:-3)+'deg) scale('+(1.035+.12*hit)+')'
    } else {
      block.style.transform = 'rotate(-6deg) skew(-7deg) scale('+(1+.065*rise+.018*hit)+')'
    }
  }
}

// Work in a coordinate system where the newest edge always runs east.
// Each earlier pair of edges is shorter, so even very long songs stay bounded.
function spiralVerse(stage,verses,i,w,h,zoom) {
  const world = document.createElement('div')
  world.className = 'spiralWorld'
  stage.append(world)
  const shrink = .69
  const directions = [[1,0],[0,-1],[-1,0],[0,1]]
  let x = 0, y = 0, length = 1000, active, rail
  for(let age=0;age<=Math.min(i,24);age++) {
    if(age) {
      if((i-age)%2===1) length*=shrink
      const [dx,dy] = directions[age%4]
      x-=dx*length
      y-=dy*length
    }
    const edge = document.createElement('div')
    edge.className = 'spiralEdge'
    edge.style.transform = 'translate('+x+'px,'+y+'px) rotate('+(-90*age)+'deg) scale('+length/1000+')'
    edge.dataset.color = (i-age)%4
    edge.style.opacity = age ? Math.max(.08,.92-age*.052) : 1
    const phrase = document.createElement('span')
    if(age) phrase.textContent = verses[i-age].text
    else {
      verses[i].words.forEach((word,k)=>{
        if(k) phrase.append(' ')
        const token = document.createElement('em')
        token.textContent = word
        phrase.append(token)
      })
    }
    edge.append(phrase)
    world.append(edge)
    const fit = Math.min(1,918/phrase.offsetWidth)
    phrase.style.transform = 'translateX(-50%) scale('+fit+')'
    if(!age) { active = phrase; rail = edge }
  }
  const extent = Math.min(w*.77,h*.75)*zoom
  const quiet = reduced.matches
  const row = verses[i]
  const previous = i%2===0 ? shrink : 1
  // The previous camera, expressed in the new edge's coordinate system.
  function center(n) {
    if(n<=0) return -.05
    return Math.min(n%2 ? .5 : shrink*.5,h*.47/extent-.13)
  }
  const tokens = [...active.children]
  const advances = tokens.map(word=>word.offsetLeft/active.offsetWidth)
  advances.push(1)
  let visible = -1
  const pan = Math.max(0,500-440*w/extent)
  return (elapsed,k,fraction)=>{
    const progress = quiet || !i ? 1 : smooth(elapsed/Math.min(.72,(row.end-row.start)*.34))
    const a = (1-progress)*90
    const size = extent/1000*(progress+(1-progress)/previous)
    const written = quiet ? 1 : advances[k]+fraction*(advances[k+1]-advances[k])
    const cx = (500+pan*(2*written-1))*progress+1000*previous*center(i-1)*(1-progress)
    const cy = 1000*center(i)*progress+previous*(500-pan)*(1-progress)
    world.style.transform = 'translate('+w/2+'px,'+h/2+'px) rotate('+a+'deg) scale('+size+') translate('+(-cx)+'px,'+(-cy)+'px)'
    if(visible!==k) {
      tokens.forEach((token,n)=>token.style.opacity=quiet || n<=k ? 1 : 0)
      visible = k
    }
    if(!quiet) tokens[k].style.opacity = .25+.75*smooth(fraction*3)
    rail.style.setProperty('--draw',written)
  }
}
