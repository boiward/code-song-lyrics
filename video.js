'use strict'

const videoStudio = (() => {
  const dialog = $('cinema')
  let api, session
  const editor = createEditor($('videoCode'),$('videoFilename'),$('videoPosition'),
    ()=>Math.max(0,session.time-session.delay))

  // Load the official API only after the visitor opens a YouTube URL.
  function youtube() {
    if(window.YT?.Player) return Promise.resolve(window.YT)
    if(!api) api = new Promise((resolve,reject)=>{
      const script = document.createElement('script')
      script.src = 'https://www.youtube.com/iframe_api'
      const timer = setTimeout(fail,12000)
      function fail() {
        clearTimeout(timer)
        script.remove()
        api = null
        reject(Error('YouTube no está disponible.'))
      }
      window.onYouTubeIframeAPIReady = ()=>{
        clearTimeout(timer)
        resolve(window.YT)
      }
      script.onerror = fail
      document.head.append(script)
    })
    return api
  }

  function adjust(step) {
    session.delay = step ? Math.min(120,Math.max(-120,session.delay+step)) : 0
    $('offset').textContent = (session.delay>0?'+':'')+session.delay.toFixed(1)+' s'
    editor.renderCode()
  }
  $('earlier').onclick = ()=>adjust(-.5)
  $('later').onclick = ()=>adjust(.5)
  $('offset').onclick = ()=>adjust(0)
  new ResizeObserver(()=>{if(session) editor.renderCode()}).observe($('videoCode').parentElement)
  reduced.addEventListener('change',()=>{if(session) editor.renderCode()})

  function draw(s) {
    if(session!==s || !dialog.open || !s.ready) return
    const t = s.player.getCurrentTime()
    if(Number.isFinite(t) && t!==s.time) {
      s.time = t
      editor.renderCode()
    }
    const duration = s.player.getDuration()
    if(duration>0 && Math.abs(duration-s.song.duration)>3 && s.song.duration && !s.warned) {
      s.warned = true
      $('videoStatus').textContent = 'La duración difiere de la ficha. Ajusta la letra con − y +.'
    }
    if(s.lyrics && duration>0 && !s.built) build(s,duration)
  }
  function build(s,duration) {
    s.built = true
    $('lyricMessage').hidden = true
    editor.buildCode({title:s.song.title,...s.lyrics.parsed},duration)
    $('syncType').textContent = s.lyrics.type+' · LRCLIB'
    const first = s.lyrics.parsed.lines?.[0][0]
    if(first>3) $('syncType').textContent += ' · Inicio '+time(first)
  }
  async function loadText(s) {
    const timer = setTimeout(()=>s.task.abort(),12000)
    try {
      s.lyrics = await lrclib.lyrics(s.song.id,s.task.signal)
      if(s!==session) return
      const duration = s.song.duration || (s.ready && s.player.getDuration())
      if(duration) build(s,duration)
      else $('lyricMessage').textContent = 'Pulsa ▶ para iniciar la animación.'
    } catch(e) {
      if(s!==session) return
      $('lyricMessage').textContent = (e instanceof TypeError || s.task.signal.aborted
        ? 'No se pudo conectar con LRCLIB.' : e.message)+' Prueba otra versión en Discover.'
    } finally { clearTimeout(timer) }
  }

  function close() {
    const s = session
    if(!s) return
    session = null
    s.task.abort()
    clearTimeout(s.timeout)
    cancelAnimationFrame(s.frame)
    s.player?.destroy?.()
    $('embed').replaceChildren()
    editor.clear()
  }
  dialog.onclose = close
  window.addEventListener('pagehide',()=>{if(dialog.open) dialog.close(); close()})

  async function open(song,id) {
    const s = session = {song,time:0,delay:0,task:new AbortController()}
    $('cinemaTitle').textContent = song.title+' · '+song.artist
    $('externalVideo').href = 'https://www.youtube.com/watch?v='+id
    $('syncType').textContent = ''
    $('lyricMessage').hidden = false
    $('lyricMessage').textContent = 'Buscando la letra en LRCLIB…'
    $('videoStatus').textContent = 'Cargando YouTube…'
    adjust(0)
    dialog.showModal()
    const frame = document.createElement('iframe')
    frame.id = 'youtubePlayer'
    frame.title = 'Vídeo de YouTube'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allowFullscreen = true
    frame.allow = 'encrypted-media; picture-in-picture'
    const host = 'https://www.youtube-nocookie.com'
    frame.src = host+'/embed/'+id+'?'+new URLSearchParams({enablejsapi:1,playsinline:1,origin:location.origin})
    $('embed').append(frame)
    loadText(s)

    function error() {
      if(session!==s) return
      s.ready = false
      $('videoStatus').textContent = 'No se pudo conectar con el reproductor. Prueba otro enlace o ábrelo en YouTube.'
    }
    function tick() {
      if(session!==s || !s.ready) return
      draw(s)
      s.frame = requestAnimationFrame(tick)
    }
    try {
      const YT = await youtube()
      if(session!==s) return
      s.timeout = setTimeout(error,15000)
      s.player = new YT.Player(frame,{host,events:{
        onReady(event) {
          if(session!==s) return
          clearTimeout(s.timeout)
          s.player = event.target
          s.ready = true
          $('videoStatus').textContent = 'Pulsa ▶ en el vídeo. Ajusta la letra con − y +.'
          tick()
        },
        onError:error
      }})
    } catch { error() }
  }
  return {open}
})()
