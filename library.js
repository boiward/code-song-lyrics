'use strict'

// Keep files in a separate database so the favorites schema remains unchanged.
const studioLibrary = (() => {
  let db, selection
  const ready = new Promise((resolve,reject)=>{
    const open = indexedDB.open('lyricode-studio',1)
    open.onupgradeneeded = ()=>open.result.createObjectStore('songs',{keyPath:'key',autoIncrement:true})
    open.onerror = open.onblocked = reject
    open.onsuccess = ()=>{
      db = open.result
      const read = db.transaction('songs').objectStore('songs').getAll()
      read.onerror = reject
      read.onsuccess = ()=>{
        for (const {file,...record} of read.result) {
          tracks.push({...record,src:URL.createObjectURL(file),local:true})
        }
        resolve()
      }
    }
  }).catch(()=>{
    db = null
    $('remember').checked = false
    $('remember').disabled = true
    $('remember').parentElement.lastChild.textContent = ' Solo esta sesión · almacenamiento no disponible'
  })

  function change(operation) {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction('songs','readwrite')
      const req = operation(tx.objectStore('songs'))
      tx.oncomplete = ()=>resolve(req.result)
      tx.onabort = ()=>reject(tx.error)
    })
  }

  function linked(id) {
    return tracks.findIndex(track=>track.local && track.catalogId===id)
  }

  // Read just the text frames in the ID3v2.3/2.4 header, never the album art.
  async function identify(file) {
    const name = file.name.replace(/\.[^.]*$/,'')
    const base = name.replace(/^\d{1,3}(?:-\d+)?[.)_ -]+/,'') || name
    const parts = base.split(/\s+[-–—]\s+/)
    const tags = {title:parts.at(-1),artist:parts.length>1 ? parts[0] : '',album:''}
    const data = new Uint8Array(await file.slice(0,1024*1024).arrayBuffer())
    const ascii = i=>String.fromCharCode(...data.slice(i,i+4))
    if(!['ID3\x03','ID3\x04'].includes(ascii(0)) || data[5]&0xc0) return tags
    const fields = {TIT2:'title',TPE1:'artist',TALB:'album'}
    const limit = Math.min(data.length,10+data.slice(6,10).reduce((n,b)=>n*128+b,0))
    for(let i=10;i+10<limit;) {
      const field = fields[ascii(i)]
      const size = data.slice(i+4,i+8).reduce((n,b)=>n*(data[3]===4?128:256)+b,0)
      if(!size || i+10+size>limit) break
      const encoding = ['windows-1252',data[i+11]===254?'utf-16be':'utf-16le','utf-16be','utf-8'][data[i+10]]
      if(field && encoding && size<2048 && !data[i+9]) {
        const value = new TextDecoder(encoding).decode(data.slice(i+11,i+10+size)).split('\0')[0].trim()
        if(value) tags[field] = value
      }
      i+=10+size
    }
    return tags
  }

  let lookup, automatic, matched
  const status = $('lookupStatus'), editions = $('editions')
  function cancelSearch(clear=false) {
    lookup?.abort()
    lookup = null
    if(clear && automatic && $('lyrics').value===automatic) $('lyrics').value = ''
    automatic = matched = null
    editions.hidden = true
    editions.replaceChildren()
    status.textContent = ''
  }
  const equal = (a,b)=>!!a && !!b && a.trim().localeCompare(b.trim(),undefined,{sensitivity:'base'})===0
  async function candidates(file,duration,signal) {
    const tags = await identify(file)
    signal.throwIfAborted()
    const params = {track_name:tags.title}
    if(tags.album) params.album_name = tags.album
    else if(tags.artist) params.artist_name = tags.artist
    let results = await lrclib.search(params,signal)
    if(!results.length && (tags.album || tags.artist))
      results = await lrclib.search({track_name:tags.title},signal)
    const options = results.filter(r=>!r.instrumental && (r.hasSyncedLyrics || r.hasPlainLyrics)).map(r=>{
      const near = Math.abs(r.duration-duration)<=3
      const artist = equal(tags.artist,r.artistName)
      const album = equal(tags.album,r.albumName)
      const exact = equal(tags.title,r.trackName)
      const score = (near?32:0)+(exact?16:0)+(artist?8:0)+(album?4:0)+(r.hasWordSync?2:r.hasSyncedLyrics?1:0)
      return {id:r.id,title:r.trackName,artist:r.artistName,album:r.albumName,duration:r.duration,
        score,confident:near && exact && (artist || album),possible:near && exact}
    }).sort((a,b)=>b.score-a.score)
    signal.throwIfAborted()
    if(!options.length) throw Error('Sin coincidencias. Prueba otra ficha en Discover.')
    const top = options[0]
    if(options.length>1 || !top.confident) {
      editions.add(new Option('Elige una versión…',''))
      for(const item of options) {
        const label = [item.title,item.artist,item.album,time(item.duration)].filter(Boolean).join(' · ')
        editions.add(new Option(label,item.id))
      }
      editions.hidden = false
      editions.options[0].disabled = true
      editions.onchange = ()=>findLyrics(options.find(s=>s.id===Number(editions.value)))
    }
    if(top.confident || (top.possible && !tags.artist && !tags.album && !options[1]?.possible)) {
      editions.value = top.id
      return top
    }
  }

  async function findLyrics(choice) {
    lookup?.abort()
    const file = $('file').files[0]
    if(!file || !$('autoLyrics').checked || ($('lyrics').value && !automatic)) return
    if(automatic) $('lyrics').value = ''
    automatic = matched = null
    const task = lookup = new AbortController()
    const timer = setTimeout(()=>task.abort(),12000)
    status.textContent = 'Buscando letra en LRCLIB…'
    const url = URL.createObjectURL(file)
    try {
      const probe = new Audio()
      await new Promise((resolve,reject)=>{
        probe.onloadedmetadata = resolve
        probe.onerror = ()=>reject(Error('No se pudo leer el audio.'))
        task.signal.onabort = ()=>reject(task.signal.reason)
        probe.src = url
      })
      const song = selection || choice || await candidates(file,probe.duration,task.signal)
      if(lookup!==task) return
      if(!song) {
        status.textContent = 'Elige la versión que coincide con tu grabación de '+time(probe.duration)+'.'
        return
      }
      const result = await lrclib.lyrics(song.id,task.signal)
      if(lookup!==task) return
      if(result.parsed.lines?.at(-1)[0]>=probe.duration)
        throw Error('La letra dura más que el audio. Comprueba la versión o usa otra letra.')
      $('lyrics').value = result.text
      automatic = $('lyrics').value
      matched = song
      status.textContent = [song.title,song.artist,result.type,'LRCLIB'].filter(Boolean).join(' · ')
      if(Math.abs(song.duration-probe.duration)>3) status.textContent+=' · Comprueba la duración.'
    } catch(e) {
      if(lookup===task) status.textContent = (task.signal.aborted ? 'La búsqueda tardó demasiado.' :
        e instanceof TypeError ? 'No se pudo conectar con LRCLIB.' : e.message)+' Puedes añadir la letra manualmente.'
    } finally {
      clearTimeout(timer)
      URL.revokeObjectURL(url)
    }
  }
  $('file').onchange = $('autoLyrics').onchange = ()=>{
    cancelSearch(true)
    findLyrics()
  }
  $('lyrics').oninput = ()=>{
    cancelSearch()
    $('lrc').value = ''
  }

  function openImporter(song=null) {
    selection = song
    $('importContext').textContent = song
      ? [song.title,song.artist,song.album,song.duration && time(song.duration)].filter(Boolean).join(' · ')
      : 'Elige tu audio para buscar una letra sincronizada.'
    $('error').textContent = ''
    $('importer').showModal()
  }
  $('upload').onclick = ()=>openImporter()
  $('importer').onclose = ()=>{
    cancelSearch()
    $('add').reset()
    if(!db) $('remember').checked = false
  }
  $('lrc').onchange = async ()=>{
    const file = $('lrc').files[0]
    if (!file) return
    cancelSearch(true)
    try {
      const text = await file.text()
      if(file===$('lrc').files[0]) $('lyrics').value = text
    } catch { $('error').textContent = 'No se pudo leer el archivo de letra.' }
  }

  $('add').onsubmit = async event=>{
    event.preventDefault()
    const file = $('file').files[0]
    const src = URL.createObjectURL(file)
    const submit = $('add').querySelector('.primary')
    const persist = $('remember').checked
    const song = selection || matched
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
      await ready
      if(!$('importer').open || file!==$('file').files[0]) {
        URL.revokeObjectURL(src)
        return
      }
      const record = {
        title:song?.title || file.name.replace(/\.[^.]*$/,''),
        artist:song?.artist || 'Local',catalogId:song?.id,...lyrics
      }
      if (persist && db) {
        try {
          record.key = await change(store=>store.add({...record,file}))
        } catch {
          throw Error('No se pudo guardar. Libera espacio o desmarca la casilla para usar esta sesión.')
        }
      }
      tracks.push({...record,local:true,src})
      if(song?.duration && Math.abs(song.duration-probe.duration)>3)
        notice('La duración difiere de la ficha. Revisa la versión en Biblioteca.')
    } catch(e) {
      URL.revokeObjectURL(src)
      $('error').textContent = e.message
      return
    } finally { submit.disabled=false }
    $('importer').close()
    load(tracks.length-1)
  }

  function removeControl(track,row) {
    const remove = document.createElement('button')
    remove.className = 'remove'
    icon(remove,'trash','Quitar '+track.title+' de la biblioteca')
    remove.onclick = async ()=>{
      if(!confirm('¿Quitar «'+track.title+'» de Lyricode? Se conserva el archivo original.')) return
      remove.disabled = true
      try {
        if(track.key!=null) await change(store=>store.delete(track.key))
        const position = tracks.indexOf(track)
        tracks.splice(position,1)
        if(position===index) load(0)
        else if(position<index) index--
        URL.revokeObjectURL(track.src)
        renderLibrary()
      } catch {
        remove.disabled = false
        $('libraryError').textContent = 'No se pudo quitar la canción. Vuelve a intentarlo.'
      }
    }
    row.append(remove)
  }

  function renderLibrary() {
    $('libraryError').textContent = ''
    $('tracks').replaceChildren()
    for (const track of tracks) {
      const row = document.createElement('div')
      row.className = 'libraryItem'
      const button = document.createElement('button')
      button.className = 'pick'
      button.innerHTML = '<span class="cover"></span><span class="trackLabel"></span>'
      button.style.setProperty('--hue',tracks.indexOf(track)*78+'deg')
      const info = button.lastChild
      info.textContent = track.title
      const sub = document.createElement('small')
      const origin = !track.local ? 'Demo' : track.key!=null ? 'Guardada' : 'Sesión'
      sub.textContent = track.artist+' · '+origin
      info.append(sub)
      button.setAttribute('aria-pressed',tracks[index]===track)
      button.onclick = ()=>{ $('list').close(); load(tracks.indexOf(track),true) }
      row.append(button)
      if(track.local) removeControl(track,row)
      $('tracks').append(row)
    }
  }
  $('library').onclick = $('track').onclick = async ()=>{
    await ready
    renderLibrary()
    $('list').showModal()
  }

  return {ready,linked,openImporter}
})()
