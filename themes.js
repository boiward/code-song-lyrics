'use strict'

// The saved preference is shared. A director sequence overrides just one view.
const lyricThemes = (() => {
  const styles = [
    ['code','Código','Editor y cursor'],
    ['spiral','Espiral','Giros de 90°'],
    ['compact','Compacta','Espiral sin líneas'],
    ['rock','Rock','Cartel de concierto'],
    ['rap','Rap','Palabra a palabra'],
    ['jazz','Jazz','Luz de club'],
    ...lyricScenes.styles
  ]
  const key = 'lyricode.theme'
  let selected = 'code'
  try {
    const saved = localStorage.getItem(key)
    if(styles.some(([id])=>id===saved)) selected = saved
  } catch { /* Private browsing can disable storage. */ }
  const views = []
  function select(value,remember=true) {
    selected = value
    if(remember) {
      try { localStorage.setItem(key,selected) } catch {}
    }
    views.forEach(view=>view())
  }
  function attach(section,redraw) {
    const shell = section.parentElement
    const toggle = shell.querySelector('.themeToggle')
    let override = null, pick, manualPick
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
      pick = null
      menu.hidden = true
      toggle.setAttribute('aria-expanded','false')
    }
    for(const [id,name,description] of styles) {
      const button = document.createElement('button')
      button.dataset.style = id
      button.innerHTML = '<span>'+name+'</span><small>'+description+'</small>'
      button.onclick = ()=>{
        const action = pick || manualPick || select
        close()
        action(id)
        toggle.focus({preventScroll:true})
      }
      menu.append(button)
    }
    function open(callback) {
      pick = callback
      menu.hidden = false
      toggle.setAttribute('aria-expanded','true')
      const current = menu.querySelector('[aria-pressed=true]')
      current.focus({preventScroll:true})
      menu.scrollTop = current.offsetTop + (current.offsetHeight-menu.clientHeight)/2
    }
    toggle.onclick = ()=>menu.hidden ? open() : close()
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
      const theme = override ?? selected
      if(shell.dataset.theme===theme) return
      shell.dataset.theme = theme
      for(const button of menu.children) {
        const chosen = button.dataset.style===theme
        button.setAttribute('aria-pressed',chosen)
        if(chosen) toggle.title = 'Temas · '+button.firstChild.textContent
      }
      redraw()
    }
    sync()
    views.push(sync)
    return {
      get current(){return override ?? selected},
      direct(id){override=id;sync()},
      onPick(callback){manualPick=callback},
      open,close
    }
  }
  return {attach,select,styles,get current(){return selected}}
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

function createEditor(code,filename,position,clock,pulse=silentPulse) {
  const original = createCodeEditor(code,filename,position,clock,pulse)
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
    if(themes.current==='code') return original.buildCode(track,seconds)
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
    const theme = themes.current
    const scale = Number(code.style.getPropertyValue('--zoom')) || 1
    const dimensions = [w,h,scale,reduced.matches].join('/')
    const scene = lyricScenes.has(theme)
    if(i!==last) position.textContent = (i+1)+' / '+verses.length
    // Canvas scenes keep their geometry across lines and share the editor clock.
    if(dimensions!==size || (!scene && i!==last)) {
      surface.replaceChildren()
      surface.style.removeProperty('--spot')
      surface.style.removeProperty('--lights')
      if(scene) paint = lyricScenes.create(surface,theme,song.title,verses,w,h,scale,reduced.matches)
      else if(theme==='spiral') paint = spiralVerse(surface,verses,i,w,h,scale)
      else if(theme==='compact') paint = compactVerse(surface,verses,i,w,h,scale)
      else paint = posterVerse(surface,verses,i,w,h,scale,theme)
      size = dimensions
    }
    last = i
    const row = verses[i]
    const k = Math.min(row.words.length-1,Math.max(0,row.starts.findLastIndex(start=>t>=start)))
    const fraction = Math.min(1,Math.max(0,(t-row.starts[k])/Math.max(.01,row.starts[k+1]-row.starts[k])))
    paint(t-row.start,k,fraction,i,reduced.matches ? silentPulse : pulse)
  }
  const themes = lyricThemes.attach(section,()=>{if(song) buildCode(song,duration)})
  document.fonts.addEventListener('loadingdone',()=>{if(verses){size=null;renderCode()}})
  return {buildCode,renderCode,clear,themes}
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
  return (elapsed,k,fraction,line,pulse)=>{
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
      stage.style.setProperty('--spot',pulse.mid)
      block.style.transform = 'translateY('+(rise*18-3*Math.sin(elapsed))+ 'px)'
      block.style.opacity = 1-rise*.65
      words[k].style.setProperty('--sweep',fraction*110+'%')
    } else if(rap) {
      block.style.transform = 'rotate(-3deg) translateX('+(-rise*5)+'%)'
      words[k].style.transform = 'rotate('+(k%2?4:-3)+'deg) scale('+(1.035+.12*hit+.085*pulse.beat)+')'
      words[k].style.setProperty('--bass',pulse.bass)
    } else {
      stage.style.setProperty('--lights',.65*pulse.beat+.35*pulse.high)
      block.style.transform = 'rotate(-6deg) skew(-7deg) scale('+(1+.065*rise+.018*hit+.028*pulse.beat)+')'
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
  return (elapsed,k,fraction,line,pulse)=>{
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
    rail.style.setProperty('--signal',Math.min(1,pulse.beat+.45*pulse.mid))
  }
}

// After the quarter turn, verses an odd number of steps back run vertically.
// Use long ones as columns, keeping short ones near the centre.
function compactInset(layers,n) {
  const boxes = []
  const aspect = layers[n].aspect
  const h = Math.min(390,350/Math.sqrt(aspect))
  const w = Math.max(220,(h-12)*aspect+14)
  const left = [], right = []
  for(let age=1;age<=Math.min(9,n-1);age+=2) {
    const side = age%4===1 ? left : right
    const j = n-age
    if(side.length<2 && !layers[j].short) side.push(j)
  }
  // A short history may not have two long columns yet.
  if(!left.length) left.push(n-1)
  if(!right.length && n>=4) right.push(n-3)
  const x = right.length ? (1000-w)/2 : 1000-w
  boxes[n] = {x,y:0,w,h}
  let l=0, r=1000, t=h, b=1000
  for(let j=n-1;j>=0;j--) {
    if(left.includes(j)) {
      const width = x/left.length
      boxes[j] = {x:l,y:0,w:width,h:b}
      l+=width
    } else if(right.includes(j)) {
      const width = (1000-x-w)/right.length
      r-=width
      boxes[j] = {x:r,y:0,w:width,h:b}
    } else if((n-j===2 || n-j===6) && !layers[j].short && j>0) {
      const height = Math.min((b-t)*.24,(r-l)/layers[j].aspect)
      b-=height
      boxes[j] = {x:l,y:b,w:r-l,h:height}
    }
  }
  // Pack the remaining verses in their original order below the new one.
  for(let j=n-1;j>=0;j--) {
    if(boxes[j]) continue
    const side = (n-j)%4
    const vertical = side%2
    const across = vertical ? b-t : r-l
    const depth = vertical ? r-l : b-t
    const size = !j ? depth : Math.min(depth*.47,Math.max(depth*.12,across/layers[j].aspect))
    if(side===0) { boxes[j]={x:l,y:t,w:r-l,h:size}; t+=size }
    if(side===1) { boxes[j]={x:l,y:t,w:size,h:b-t}; l+=size }
    if(side===2) { b-=size; boxes[j]={x:l,y:b,w:r-l,h:size} }
    if(side===3) { r-=size; boxes[j]={x:r,y:t,w:size,h:b-t} }
  }
  return boxes
}

// Keep the exact starting and ending rectangles for the current turn.
// Rebuilding from the verse index also covers seeking backwards.
function compactLayout(layers) {
  let boxes = [{x:0,y:0,w:1000,h:1000}], before = []
  // A new inset repacks the history, so earlier layouts are irrelevant.
  const start = layers.findLastIndex((layer,n)=>n<layers.length-1 && n>=2 && layer.short)
  if(start>=2) boxes = compactInset(layers,start)
  for(let n=Math.max(1,start+1);n<layers.length;n++) {
    before = boxes.map(({x,y,w,h})=>({x:y,y:1000-x-w,w:h,h:w}))
    if(layers[n].short && n>=2) {
      boxes = compactInset(layers,n)
    } else {
      const h = layers[n].short ? 350 : layers[n].height
      const scale = 1-h/1000
      boxes = before.map(box=>({x:box.x,y:h+box.y*scale,w:box.w,h:box.h*scale}))
      boxes.push({x:0,y:0,w:1000,h})
    }
  }
  return {before,boxes}
}

// When columns change places, temporarily shrink the approaching verses.
// Use the original centres for all pairs so the result is order independent.
function compactClearance(rects) {
  for(let i=0;i<rects.length;i++) {
    const a = rects[i]
    for(let j=0;j<i;j++) {
      const b = rects[j]
      const dx = 2*Math.abs(a.cx-b.cx)/(a.w+b.w)
      const dy = 2*Math.abs(a.cy-b.cy)/(a.h+b.h)
      const scale = Math.max(dx,dy)
      a.scale = Math.min(a.scale,scale)
      b.scale = Math.min(b.scale,scale)
    }
  }
}

function compactVerse(stage,verses,i,w,h,zoom) {
  function svg(parent,name) {
    const node = document.createElementNS('http://www.w3.org/2000/svg',name)
    parent.append(node)
    return node
  }
  const square = svg(stage,'svg')
  square.classList.add('compactSquare')
  square.setAttribute('viewBox','0 0 1000 1000')
  // Keep the active band in view even when the user zooms into the square.
  const side = Math.min(w*.97,Math.min(w,h)*.89*zoom)
  if(side>h) square.style.transform = 'translateY('+((side-h)/2+6)+'px)'
  square.style.width = square.style.height = side+'px'
  const past = svg(square,'g')
  past.classList.add('past')
  const metrics = document.createElement('canvas').getContext('2d')
  metrics.font = '100px Anton, Impact, sans-serif'
  const tokens = []
  const oldest = Math.max(0,i-40)

  // Measure the ink, including accents, instead of spacing by line height.
  // The opening verse fills the center, using several balanced rows.
  function band(parent,n) {
    const group = svg(parent,'g')
    group.dataset.color = n%4
    const words = verses[n].words.map(word=>word.toUpperCase())
    const full = metrics.measureText(words.join(' '))
    const width = Math.max(1,full.width)
    const aspect = Math.max(1,full.actualBoundingBoxLeft+full.actualBoundingBoxRight) /
      Math.max(1,full.actualBoundingBoxAscent+full.actualBoundingBoxDescent)
    const short = aspect<3.85
    const count = short ? 1 : Math.min(words.length,n===oldest ? Math.max(1,Math.round(Math.sqrt(width/95))) :
      Math.min(3,Math.ceil(width/1350)))
    const height = n===oldest ? 1000 : Math.max(98,Math.min(220,96000/width))*count
    const step = height/count
    let start = 0
    for(let row=0;row<count;row++) {
      const end = Math.round(words.length*(row+1)/count)
      const part = words.slice(start,end)
      const ink = count===1 ? full : metrics.measureText(part.join(' '))
      const text = svg(group,'text')
      const sx = 986/Math.max(1,ink.actualBoundingBoxLeft+ink.actualBoundingBoxRight)
      const sy = (step-12)/Math.max(1,ink.actualBoundingBoxAscent+ink.actualBoundingBoxDescent)
      const x = 7+ink.actualBoundingBoxLeft*sx
      const y = step*row+6+ink.actualBoundingBoxAscent*sy
      text.setAttribute('transform','translate('+x+' '+y+') scale('+sx+' '+sy+')')
      if(n===i) {
        part.forEach((word,j)=>{
          const token = svg(text,'tspan')
          token.textContent = (j?' ':'')+word
          tokens.push(token)
        })
      } else text.textContent = part.join(' ')
      start = end
    }
    return {group,height,aspect,short}
  }

  const active = band(square,i)
  const layers = [active]
  for(let n=i-1;n>=oldest;n--) {
    const layer = band(past,n)
    layer.group.style.opacity = Math.max(.22,1-(i-n)*.046)
    layers.unshift(layer)
  }
  const {before,boxes} = compactLayout(layers)
  const slot = boxes.at(-1)
  const inset = slot.w<1000
  // Each band is drawn in its own horizontal coordinates, even if its
  // final rectangle is vertical. Keep short words at their natural ratio.
  function place(layer,age,cx,cy,width,height) {
    const turn = age%2
    const across = turn ? height : width
    const down = turn ? width : height
    let sx = across/1000, sy = down/layer.height
    if(layer.short) {
      const ratio = layer.aspect*(layer.height-12)/986
      sx = Math.min(sx,sy*ratio)
      sy = sx/ratio
    }
    layer.group.setAttribute('transform',
      'translate('+cx+' '+cy+') rotate('+(-90*age)+') scale('+sx+' '+sy+') translate(-500 '+(-layer.height/2)+')')
  }
  // Interpolate in the rotating frame so that the letters turn only once.
  function positionPast(progress) {
    const rects = before.map((a,j)=>{
      const b = boxes[j]
      const mix = key=>a[key]+(b[key]-a[key])*progress
      const w = mix('w'), h = mix('h')
      return {cx:mix('x')+w/2,cy:mix('y')+h/2,w,h,scale:1}
    })
    if(inset && progress>0 && progress<1) compactClearance(rects)
    rects.forEach(({cx,cy,w,h,scale},j)=>{
      // Undo the quarter turn here, since the parent animates it.
      place(layers[j],before.length-j-1,1000-cy,cx,h*scale,w*scale)
    })
  }
  if(!inset) place(active,0,500,slot.h/2,1000,slot.h)
  const quiet = reduced.matches
  const duration = Math.max(.01,verses[i].end-verses[i].start)
  let current = -1, lastTurn = -1
  return (elapsed,k,fraction,line,pulse)=>{
    square.style.scale = 1+(.007*pulse.bass+.016*pulse.beat)
    const turn = quiet || !i ? 1 : smooth(elapsed/Math.min(.62,duration*.32))
    if(turn!==lastTurn) {
      lastTurn = turn
      const shrink = 1-.24*Math.sin(Math.PI*turn)
      past.setAttribute('transform','translate(500 500) scale('+shrink+') rotate('+(-90*turn)+') translate(-500 -500)')
      positionPast(turn)
      if(inset) {
        // Follow the opening as it rotates, fitting the upright text
        // inside both projected dimensions of the moving rectangle.
        const a = (1-turn)*Math.PI/2, sin = Math.sin(a), cos = Math.cos(a)
        const dx = slot.x+slot.w/2-500, dy = slot.h*turn/2-500
        const cx = 500+shrink*(dx*cos-dy*sin)
        const cy = 500+shrink*(dx*sin+dy*cos)
        const scale = shrink*Math.min(slot.w/(slot.w*cos+slot.h*sin),slot.h*turn/(slot.h*cos+slot.w*sin))
        place(active,0,cx,cy,slot.w*scale,slot.h*scale)
      }
      active.group.style.opacity = inset ? turn : .2+.8*turn
    }
    if(k!==current) {
      tokens.forEach((token,n)=>{
        token.classList.toggle('now',n===k)
        token.style.opacity = quiet || n<=k ? 1 : 0
      })
      current = k
    }
    if(!quiet) tokens[k].style.opacity = .35+.65*smooth(fraction*4)
  }
}
