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

  function openImporter(song=null) {
    selection = song
    $('importContext').textContent = song
      ? [song.title,song.artist,song.album,song.duration && time(song.duration)].filter(Boolean).join(' · ')
      : 'Elige un audio y añade su letra en LRC o texto.'
    $('error').textContent = ''
    $('importer').showModal()
  }
  $('upload').onclick = ()=>openImporter()
  $('importer').onclose = ()=>{
    $('add').reset()
    if(!db) $('remember').checked = false
  }
  $('lrc').onchange = async ()=>{
    const file = $('lrc').files[0]
    if (!file) return
    try {
      const text = await file.text()
      if(file===$('lrc').files[0]) $('lyrics').value = text
    } catch { $('error').textContent = 'No se pudo leer el archivo de letra.' }
  }

  $('add').onsubmit = async event=>{
    event.preventDefault()
    const file = $('file').files[0]
    const src = URL.createObjectURL(file)
    const submit = $('add').querySelector('button')
    const persist = $('remember').checked
    const song = selection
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
