'use strict'

;(() => {
  // A small editorial selection works without any network requests.
  // IDs and availability are snapshots from the LRCLIB v2 metadata API.
  const featured = [
    [3036309,'Heaven','Shihoko Hirata','Persona 4 Original Soundtrack',180,'word'],
    [18077589,'Color Your Night','Lotus Juice','Persona 3 Reload Original Soundtrack',227,'word'],
    [3252729,'Beneath the Mask','Lyn','Persona 5 Original Soundtrack',278,'line'],
    [9250944,'Sparkle','RADWIMPS','Your Name.',538,'line'],
    [1037987,'Duvet','Bôa','Duvet',204,'word'],
    [23803178,'Plastic Love','Mariya Takeuchi','Plastic Love',294,'line']
  ].map(([id,title,artist,album,duration,sync],art)=>({id,title,artist,album,duration,sync,art}))

  const labels = {word:'Por palabra',line:'Por línea',plain:'Solo texto',other:'Sin letra'}
  const favorites = new Map()
  const cache = new Map()
  const query = $('query')
  let mode, term, items, current, controller, failure, loading
  let retryAt = 0
  let studioReady = false, pendingTrack = -1
  let layout = 'grid'
  let database
  const normalize = s=>s.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().trim()
  const durationText = song=>song.duration ? time(song.duration) : '—'

  function field(value) {
    return typeof value==='string' ? value.trim() : ''
  }
  function fromApi(row) {
    const title = field(row.trackName)
    const artist = field(row.artistName) || 'Artista desconocido'
    const album = field(row.albumName)
    const n = normalize(title)
    const known = featured.find(song=>normalize(song.title)===n)
    const art = known?.art ?? Array.from(n).reduce((v,c)=>(v*31+c.codePointAt(0))%6,0)
    const sync = row.hasWordSync ? 'word' : row.hasSyncedLyrics ? 'line' :
      row.hasPlainLyrics ? 'plain' : 'other'
    return {id:row.id,title,artist,album,duration:Math.round(row.duration)||0,sync,art}
  }

  // Keep only the chosen edition's metadata, never the audio or lyrics.
  function restore() {
    return new Promise((resolve,reject)=>{
      const req = indexedDB.open('lyricode',1)
      req.onupgradeneeded = ()=>req.result.createObjectStore('favorites',{keyPath:'id'})
      req.onerror = req.onblocked = reject
      req.onsuccess = ()=>{
        database = req.result
        const read = database.transaction('favorites').objectStore('favorites').getAll()
        read.onerror = reject
        read.onsuccess = ()=>{
          read.result.sort((a,b)=>a.saved-b.saved).forEach(song=>favorites.set(song.id,song))
          resolve()
        }
      }
    })
  }
  function changeFavorite(song) {
    const removing = favorites.has(song.id)
    const saved = {...song,saved:Date.now()}
    if(removing) favorites.delete(song.id)
    else favorites.set(song.id,saved)
    const warning = ()=>notice('No se pudo guardar el cambio en este navegador.')
    try {
      const tx = database.transaction('favorites','readwrite')
      tx.onabort = warning
      const store = tx.objectStore('favorites')
      if(removing) store.delete(song.id)
      else store.put(saved)
    } catch { warning() }
    if(mode==='favoritos') render()
    updateLikes()
  }
  function likeState(button,song) {
    const liked = favorites.has(song.id)
    button.setAttribute('aria-pressed',liked)
    button.title = (liked?'Quitar de favoritos · ':'Guardar en favoritos · ')+song.title
    button.setAttribute('aria-label',button.title)
  }
  function updateLikes() {
    $('total').textContent = favorites.size
    $('total').hidden = !favorites.size
    document.querySelectorAll('.like').forEach(btn=>likeState(btn,btn.song))
    if(current) likeState($('likeDetail'),current)
  }

  function art(el,song) {
    el.style.setProperty('--x',(song.art%3)*50+'%')
    el.style.setProperty('--y',song.art>=3?'100%':'0%')
  }
  function badge(song) {
    const tag = document.createElement('span')
    tag.className = 'tag '+song.sync+'Tag'
    tag.textContent = labels[song.sync]
    icon(tag,song.sync)
    return tag
  }
  function videoId(value) {
    let url
    try {url = new URL(value)} catch {return null}
    if(url.protocol!=='https:' || url.username || url.password || url.port) return null
    let id
    if(url.hostname==='youtu.be') id = url.pathname.slice(1)
    else if(['www.youtube.com','youtube.com','m.youtube.com','www.youtube-nocookie.com'].includes(url.hostname)) {
      if(url.pathname==='/watch') id = url.searchParams.get('v')
      else id = url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)\/?$/)?.[1]
    }
    return id && /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null
  }
  function videoPanel(show) {
    $('showVideo').setAttribute('aria-expanded',show)
    $('videoPanel').hidden = !show
    $('embed').replaceChildren()
    $('videoError').textContent = ''
    $('watch').hidden = true
    $('videoLink').reset()
    if(show) $('videoUrl').focus()
  }
  $('showVideo').onclick = ()=>videoPanel($('videoPanel').hidden)
  $('details').onclose = ()=>videoPanel(false)
  $('videoLink').onsubmit = event=>{
    event.preventDefault()
    const id = videoId($('videoUrl').value.trim())
    $('embed').replaceChildren()
    $('watch').hidden = true
    $('videoError').textContent = ''
    if(!id) {
      $('videoError').textContent = 'Introduce un enlace HTTPS de YouTube a un vídeo concreto.'
      return
    }
    $('watch').href = 'https://www.youtube.com/watch?v='+id
    $('watch').hidden = false
    if(location.protocol==='file:') {
      $('videoError').textContent = 'El reproductor integrado requiere un sitio web. Puedes abrir el vídeo en YouTube.'
      return
    }
    const frame = document.createElement('iframe')
    frame.title = 'Vídeo de YouTube'
    frame.referrerPolicy = 'strict-origin-when-cross-origin'
    frame.allowFullscreen = true
    frame.allow = 'encrypted-media; picture-in-picture'
    frame.src = 'https://www.youtube-nocookie.com/embed/'+id
    $('embed').append(frame)
    frame.scrollIntoView({block:'nearest'})
  }

  function refreshSource() {
    if(!current) return
    const isLocal = studioLibrary.linked(current.id)>=0
    const action = $('importDetail')
    action.textContent = isLocal ? 'Reproducir en Studio' : 'Importar en Studio'
    icon(action,isLocal?'play':'upload')
    $('localHint').textContent = isLocal
      ? 'Esta versión está vinculada a tu biblioteca local.'
      : 'Vincula tu audio y tu letra a esta versión para ver la animación.'
  }
  $('importDetail').disabled = true
  studioLibrary.ready.then(()=>{
    refreshSource()
    $('importDetail').disabled = false
  })

  function openSong(song) {
    current = song
    $('titleDetail').textContent = song.title
    $('byline').textContent = [song.artist,song.album,durationText(song)].filter(Boolean).join(' · ')
    $('syncDetail').replaceChildren(badge(song))
    art($('detailArt'),song)
    likeState($('likeDetail'),song)
    refreshSource()
    $('details').showModal()
  }
  function card(song) {
    const el = document.createElement('article')
    el.className = 'record'
    el.innerHTML = '<button class="openRecord"><span class="art"><time></time></span>'+
      '<span class="metadata"><strong></strong><small></small></span><span class="album"></span>'+
      '</button><button class="like"></button>'
    const button = el.firstChild, like = el.lastChild
    art(el.querySelector('.art'),song)
    el.querySelector('strong').textContent = song.title
    el.querySelector('small').textContent = song.artist
    el.querySelector('.album').textContent = song.album
    el.querySelector('time').textContent = durationText(song)
    button.append(badge(song))
    button.title = [song.title,song.artist,song.album].filter(Boolean).join(' · ')
    button.onclick = ()=>openSong(song)
    icon(like,'heart')
    like.song = song
    likeState(like,song)
    like.onclick = ()=>changeFavorite(song)
    return el
  }

  function empty(title,text,action,handler) {
    const box = $('empty')
    box.hidden = false
    box.querySelector('h3').textContent = title
    box.querySelector('p').textContent = text
    const button = box.querySelector('button')
    button.textContent = action
    button.onclick = handler
  }
  function render() {
    if(mode==='studio') return
    const saved = mode==='favoritos'
    const filter = $('sync')
    const all = saved ? [...favorites.values()].reverse() : items
    const visible = all.filter(s=>filter.value==='all' || s.sync===filter.value)
    $('filterName').textContent = filter.selectedOptions[0].text
    $('heading').textContent = saved ? 'Favoritos' : term ? 'Resultados' : 'Destacadas'
    icon($('headingIcon'),saved?'heart':term?'search':'stars')
    $('results').classList.toggle('list',layout==='list')
    $('grid').setAttribute('aria-pressed',layout==='grid')
    $('rows').setAttribute('aria-pressed',layout==='list')
    $('empty').hidden = true
    $('info').textContent = ''
    $('results').replaceChildren(...visible.map(card))
    if(loading){
      $('info').textContent = 'Buscando en LRCLIB…'
      return
    }
    if(failure){
      $('info').textContent = failure
      if(!all.length) {
        empty('Búsqueda no disponible','Comprueba la conexión o vuelve a las destacadas.', 'Reintentar',route)
        return
      }
    }
    if(!all.length && saved){
      empty('Aún no hay favoritos','Pulsa el corazón de una canción para guardarla en este navegador.','Explorar canciones',()=>location.hash='discover')
    } else if(!all.length){
      empty('Sin resultados','Prueba con el título y el artista, o con menos palabras.','Editar búsqueda',()=>query.select())
    } else if(!visible.length){
      empty('No hay canciones con este filtro','Cambia el tipo de sincronización para ver otras versiones.','Quitar filtro',()=>{filter.value='all';render()})
    } else if(term && !failure) {
      $('info').textContent = visible.length+' de '+all.length+' para «'+term+'» · LRCLIB'
    }
  }

  async function search(text,signal) {
    const key = normalize(text)
    if(cache.has(key)) return cache.get(key)
    if(Date.now()<retryAt) throw Error('Espera '+Math.ceil((retryAt-Date.now())/1000)+' s para volver a buscar.')
    const url = new URL('https://lrclib.net/api/v2/search')
    url.searchParams.set('q',text)
    const response = await fetch(url,{signal,credentials:'omit',headers:{
      'Lrclib-Client':'Lyricode v0.3 (https://github.com/boiward/code-song-lyrics)'
    }})
    if(response.status===429) {
      const seconds = Math.max(1,Number(response.headers.get('Retry-After'))||60)
      retryAt = Date.now()+seconds*1000
      throw Error('Límite de LRCLIB alcanzado. Inténtalo en '+seconds+' s.')
    }
    if(!response.ok) throw Error('LRCLIB devolvió un error ('+response.status+').')
    const data = await response.json()
    if(!Array.isArray(data)) throw Error('LRCLIB cambió el formato de respuesta.')
    const songs = data.filter(t=>t && Number.isSafeInteger(t.id) && field(t.trackName)).map(fromApi)
    const rank = s=>Number(normalize(s.title)===key)*4+Number(s.sync==='word')*2+Number(s.sync==='line')
    songs.sort((a,b)=>rank(b)-rank(a))
    if(cache.size>=30) cache.delete(cache.keys().next().value)
    cache.set(key,songs)
    return songs
  }
  async function route() {
    controller?.abort()
    if($('details').open) $('details').close()
    for(const dialog of [$('importer'),$('list')]) {
      if(dialog.open && !location.hash.startsWith('#studio')) dialog.close()
    }
    const [path,params] = location.hash.slice(1).split('?')
    mode = ['studio','favoritos'].includes(path) ? path : 'discover'
    term = mode==='discover' ? (new URLSearchParams(params).get('q')||'').trim().slice(0,120) : ''
    document.title = ({discover:'Discover',favoritos:'Favoritos',studio:'Studio'})[mode]+' · Lyricode'
    document.body.classList.toggle('browsing',mode!=='studio')
    window.scrollTo(0,0)
    if(mode==='studio'){
      if(pendingTrack>=0) {
        studioReady = true
        load(pendingTrack,true)
        pendingTrack = -1
      } else if(!studioReady) {
        studioReady = true
        load(0,false,34.2)
      }
      return
    }
    audio.pause()
    document.body.classList.remove('focus')
    for (const link of $('tabs').children) {
      if(link.hash==='#'+mode) link.setAttribute('aria-current','page')
      else link.removeAttribute('aria-current')
    }
    query.value = term
    items = term ? [] : featured
    $('sync').value = 'all'
    failure = ''
    loading = !!term
    layout = term ? 'list' : 'grid'
    render()
    if(!term) return
    const task = new AbortController()
    controller = task
    const timer = setTimeout(()=>task.abort(),12000)
    try {
      const matches = await search(term,task.signal)
      if(controller!==task || mode!=='discover' || !term) return
      items = matches
    } catch(e) {
      if(controller!==task || mode!=='discover' || !term) return
      const hints = normalize(term).split(/\s+/)
      items = featured.filter(s=>hints.every(word=>normalize([s.title,s.artist,s.album].join(' ')).includes(word)))
      failure = (task.signal.aborted ? 'Tiempo de espera agotado.' :
        e instanceof TypeError ? 'Sin conexión con LRCLIB.' : e.message)
        + (items.length?' Mostrando coincidencias locales.':'')
    } finally {clearTimeout(timer)}
    loading = false
    render()
  }
  function find(text) {
    const hash = '#discover?'+new URLSearchParams({q:text.trim()})
    if(location.hash===hash) route()
    else location.hash = hash
  }
  $('search').onsubmit = event=>{
    event.preventDefault()
    if(query.value.trim()) find(query.value)
    else query.focus()
  }
  query.oninput = ()=>{if(!query.value && term) location.hash='discover'}
  $('hints').querySelectorAll('button').forEach(btn=>btn.onclick=()=>find(btn.textContent))
  $('sync').onchange = render
  $('grid').onclick = ()=>{layout='grid';render()}
  $('rows').onclick = ()=>{layout='list';render()}
  $('likeDetail').onclick = ()=>changeFavorite(current)
  $('otherVersions').onclick = ()=>{
    $('details').close()
    find(current.title+' '+current.artist)
  }
  $('importDetail').onclick = ()=>{
    $('details').close()
    pendingTrack = studioLibrary.linked(current.id)
    location.hash='studio'
    if(pendingTrack<0) studioLibrary.openImporter(current)
  }
  window.addEventListener('hashchange',route)
  route()
  restore().then(()=>{updateLikes();render()}).catch(()=>notice('Favoritos disponibles solo en esta sesión.'))
})()
