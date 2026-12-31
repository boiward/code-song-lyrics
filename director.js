'use strict'

// A cut starts at an absolute audio time, independent of lyric corrections.
const director = (() => {
  const view = studioEditor.themes
  const panel = $('directorPanel'), toggle = $('directorToggle')
  const segments = $('dirSegments'), hint = $('dirHint')
  const picker = $('dirTheme'), start = $('dirTime')
  const drafts = new WeakMap()
  const names = new Map()
  for(const [id,name] of lyricThemes.styles) {
    names.set(id,name)
    picker.add(new Option(name,id))
  }
  const example = ['code','tinta','spiral','compact','fotograma']
  const demoKey = song=>'lyricode.director.'+song.title
  let song, duration, saved, draft, bypass, selected, lastTheme, dragging
  function valid(plan) {
    return typeof plan?.enabled==='boolean' && Array.isArray(plan.cuts) && plan.cuts.length &&
      plan.cuts.every((cut,i,cuts)=>names.has(cut?.theme) && Number.isFinite(cut.at) &&
        cut.at<duration && (i ? cut.at>cuts[i-1].at : cut.at===0))
  }
  const stamp = t=>{
    const cs = Math.round(t*100)
    return time(cs/100)+'.'+String(cs%100).padStart(2,'0')
  }
  const active = plan=>plan.cuts.findLastIndex(cut=>cut.at<=audio.currentTime)
  function sync() {
    if(!song) return
    const plan = draft || (!bypass && saved)
    const index = plan ? active(plan) : -1
    const theme = plan?.enabled ? plan.cuts[index]?.theme : null
    if(theme!==lastTheme) {
      lastTheme = theme
      view.direct(theme)
      toggle.classList.toggle('directing',!!theme)
      toggle.title = theme ? 'Modo Director · '+names.get(theme) : 'Modo Director'
    }
    if(!draft) return
    $('dirHead').style.left = audio.currentTime/duration*100+'%'
    $('dirClock').textContent = stamp(audio.currentTime)
    const current = segments.children[index]
    if(current && !current.classList.contains('playing')) {
      segments.querySelector('.playing')?.classList.remove('playing')
      current.classList.add('playing')
    }
  }
  function load(track,demo) {
    if(!Number.isFinite(audio.duration) || audio.duration<=0) return
    song = track
    duration = audio.duration
    if(!song.local) {
      try { song.director = JSON.parse(localStorage.getItem(demoKey(song))) } catch {}
    }
    saved = valid(song.director) ? song.director : null
    bypass = !!demo
    if(demo==='director') {
      saved = {enabled:true,cuts:example.map((theme,i)=>({theme,at:[0,9,22.5,36,54][i]}))}
      bypass = false
    }
    toggle.disabled = false
    sync()
  }
  function unload() {
    if(draft) {
      drafts.set(song,draft)
      notice('Borrador de Director disponible al volver a esta canción.')
    }
    view.close()
    panel.hidden = true
    toggle.disabled = true
    toggle.setAttribute('aria-expanded','false')
    toggle.classList.remove('directing')
    toggle.title = 'Modo Director'
    song = draft = saved = dragging = null
    lastTheme = null
    studioEditor.clear()
    view.direct(null)
  }

  function layout() {
    draft.cuts.forEach(({at},i)=>{
      const button = segments.children[i]
      const end = draft.cuts[i+1]?.at ?? duration
      button.style.left = at/duration*100+'%'
      button.style.width = (end-at)/duration*100+'%'
      button.title = names.get(draft.cuts[i].theme)+' · '+stamp(at)+' – '+stamp(end)
      button.setAttribute('aria-label',button.title)
      button.setAttribute('aria-pressed',i===selected)
    })
    start.value = stamp(draft.cuts[selected].at)
  }
  function feedback(message) {
    hint.textContent = message
    if(!hint.getClientRects().length) notice(message)
  }
  function render(message='') {
    const {cuts,enabled} = draft
    $('dirEnabled').setAttribute('aria-checked',enabled)
    $('dirEnabled').textContent = enabled ? 'Activo' : 'Inactivo'
    $('dirAdd').disabled = $('dirSuggest').disabled = !enabled
    $('dirIndex').replaceChildren()
    segments.replaceChildren()
    cuts.forEach(({theme,at},i)=>{
      const button = document.createElement('button')
      button.dataset.cut = theme
      const label = document.createElement('span')
      label.textContent = names.get(theme)
      label.dataset.number = i+1
      if(i) {
        const handle = document.createElement('span')
        handle.className = 'dirHandle'
        handle.onpointerdown = e=>beginDrag(e,i)
        button.append(handle)
      }
      button.append(label)
      button.onclick = ()=>jump(i)
      segments.append(button)
      $('dirIndex').add(new Option((i+1)+' · '+names.get(theme)+' · '+stamp(at),i))
    })
    $('dirIndex').value = selected
    start.disabled = $('dirRemove').disabled = !selected
    picker.value = cuts[selected].theme
    hint.textContent = message || (!enabled ? 'Se usará el tema manual.' :
      cuts.length===1 ? 'Reproduce y marca el primer cambio.' : 'Pulsa un tramo o arrastra su borde izquierdo.')
    layout()
    sync()
  }
  function jump(i) {
    selected = i
    audio.currentTime = draft.cuts[i].at
    render()
    update()
  }
  function bounds(i) {
    const cuts = draft.cuts
    return [cuts[i-1].at+.01,(cuts[i+1]?.at ?? duration)-.01]
  }
  function beginDrag(e,i) {
    if(e.button!==0 || dragging) return
    e.preventDefault()
    segments.setPointerCapture(e.pointerId)
    dragging = {id:e.pointerId,i,original:draft.cuts[i].at,x:e.clientX}
    selected = i
  }
  segments.onpointermove = e=>{
    if(!dragging || e.pointerId!==dragging.id) return
    const {i,original,x} = dragging
    const [min,max] = bounds(i)
    const at = original+(e.clientX-x)*duration/segments.clientWidth
    draft.cuts[i].at = +Math.max(min,Math.min(max,at)).toFixed(2)
    layout()
    sync()
  }
  segments.onlostpointercapture = e=>{
    if(!dragging || dragging.id!==e.pointerId) return
    const i = dragging.i
    dragging = null
    jump(i)
  }
  $('dirIndex').onchange = ()=>jump(Number($('dirIndex').value))
  start.onchange = ()=>{
    const match = start.value.trim().match(/^(?:(\d+):)?(\d+(?:[.,]\d{1,2})?)$/)
    const seconds = match && Number(match[2].replace(',','.'))
    const at = match && Number(match[1]||0)*60+seconds
    const [min,max] = bounds(selected)
    if(!match || (match[1] && seconds>=60) || at<min-1e-6 || at>max+1e-6) {
      start.value = stamp(draft.cuts[selected].at)
      feedback('Usa un tiempo entre '+stamp(min)+' y '+stamp(max)+'.')
      return
    }
    draft.cuts[selected].at = +at.toFixed(2)
    jump(selected)
  }
  start.onkeydown = e=>{if(e.key==='Enter') start.blur()}
  picker.onchange = ()=>{
    draft.cuts[selected].theme = picker.value
    jump(selected)
  }
  $('dirRemove').onclick = ()=>{
    draft.cuts.splice(selected,1)
    selected--
    render()
  }
  $('dirEnabled').onclick = ()=>{
    draft.enabled = !draft.enabled
    render()
  }
  $('dirAdd').onclick = e=>{
    // Capture before opening the gallery, even if playback continues.
    e.stopPropagation()
    const at = Math.floor(audio.currentTime*100)/100
    if(at>duration-.01) {
      feedback('Elige un punto antes del final.')
      return
    }
    view.open(theme=>{
      const cuts = draft.cuts
      const i = cuts.findLastIndex(cut=>cut.at<=at)
      selected = cuts[i].at===at ? i : i+1
      if(selected===i) cuts[i].theme = theme
      else cuts.splice(selected,0,{at,theme})
      render('Cambio en '+stamp(at)+' · '+names.get(theme))
    })
  }
  $('dirSuggest').onclick = ()=>{
    if(draft.cuts.length>1 && !confirm('¿Sustituir los tramos del borrador por una propuesta?')) return
    const lyrics = song.playOriginal ? parseLyrics(song.originalLyrics) : song
    const lines = lyrics.lines?.map(line=>line[0]) || lyrics.plain.map((_,i)=>i*duration/lyrics.plain.length)
    const cuts = [{at:0,theme:example[0]}]
    for(let i=1;i<example.length;i++) {
      const target = i*duration/example.length
      const near = lines.reduce((a,b)=>Math.abs(b-target)<Math.abs(a-target)?b:a)
      const at = +(Math.abs(near-target)<duration*.09 ? near : target).toFixed(2)
      if(at-cuts.at(-1).at>=.1 && at<duration-.1) cuts.push({at,theme:example[i]})
    }
    draft.cuts = cuts
    selected = active(draft)
    render('Propuesta editable · '+cuts.length+' tramos')
  }

  function open() {
    const pending = drafts.get(song)
    draft = pending || (saved ? {enabled:saved.enabled,cuts:saved.cuts.map(cut=>({...cut}))} :
      {enabled:true,cuts:[{at:0,theme:lyricThemes.current}]})
    drafts.delete(song)
    selected = active(draft)
    panel.hidden = false
    toggle.setAttribute('aria-expanded','true')
    render(pending ? 'Borrador recuperado.' : '')
  }
  function close() {
    view.close()
    draft = dragging = null
    panel.hidden = true
    toggle.setAttribute('aria-expanded','false')
    sync()
    toggle.focus({preventScroll:true})
  }
  toggle.onclick = ()=>draft ? close() : open()
  $('dirCancel').onclick = close
  $('dirSave').onclick = async ()=>{
    const track = song, plan = draft
    if(!valid(plan)) return
    panel.inert = toggle.disabled = true
    try {
      if(!track.local) localStorage.setItem(demoKey(track),JSON.stringify(plan))
      await studioLibrary.saveDirector(track,plan)
      drafts.delete(track)
      if(song!==track) return
      saved = plan
      bypass = false
      close()
      notice(track.local && track.key==null ? 'Secuencia aplicada para esta sesión.' : 'Secuencia guardada en este navegador.')
    } catch {
      if(song===track) feedback('No se pudo guardar. Comprueba el almacenamiento o recarga si cambió en otra pestaña.')
    } finally {
      panel.inert = false
      toggle.disabled = !song
    }
  }
  view.onPick(id=>{
    if(draft) {
      draft.cuts[selected].theme = id
      jump(selected)
    } else {
      if(saved?.enabled && !bypass) {
        bypass = true
        sync()
        notice('Tema manual. Abre Director para recuperar la secuencia.')
      }
      lyricThemes.select(id)
    }
  })
  return {load,unload,sync,get editing(){return !!draft}}
})()
