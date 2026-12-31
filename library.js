'use strict'

// Keep files in a separate database so the favorites schema remains unchanged.
const studioLibrary = (() => {
  let db, selection, editing
  function addTrack(record) {
    tracks.push({...record,src:URL.createObjectURL(record.file),local:true})
  }
  const ready = new Promise((resolve,reject)=>{
    const open = indexedDB.open('lyricode-studio',1)
    open.onupgradeneeded = ()=>open.result.createObjectStore('songs',{keyPath:'key',autoIncrement:true})
    open.onerror = open.onblocked = reject
    open.onsuccess = ()=>{
      db = open.result
      const read = db.transaction('songs').objectStore('songs').getAll()
      read.onerror = reject
      read.onsuccess = ()=>{
        read.result.forEach(addTrack)
        resolve()
      }
    }
  }).catch(()=>{
    db = null
    $('remember').checked = false
    $('remember').disabled = true
    $('remember').parentElement.lastChild.textContent = ' Solo esta sesión · almacenamiento no disponible'
    storageOptions()
  })

  function change(operation,signal) {
    return new Promise((resolve,reject)=>{
      const tx = db.transaction('songs','readwrite')
      const req = operation(tx.objectStore('songs'))
      const cancel = ()=>{
        try { tx.abort() } catch { /* Already committed. */ }
      }
      signal?.addEventListener('abort',cancel,{once:true})
      tx.oncomplete = tx.onabort = event=>{
        signal?.removeEventListener('abort',cancel)
        if(event.type==='complete') resolve(req.result)
        else reject(tx.error)
      }
    })
  }

  function linked(id) {
    return tracks.findIndex(track=>track.local && track.catalogId===id)
  }

  // Prefer MP4 metadata or ID3v2.3/2.4 text frames over the filename.
  async function identify(file,mp4Tags) {
    const name = file.name.replace(/\.[^.]*$/,'')
    const base = name.replace(/^\d{1,3}(?:-\d+)?[.)_ -]+/,'') || name
    const parts = base.split(/\s+[-–—]\s+/)
    const tags = {title:parts.at(-1),artist:parts.length>1 ? parts[0] : '',album:''}
    if(mp4Tags) {
      for(const field of Object.keys(tags)) if(mp4Tags[field]) tags[field] = mp4Tags[field]
      return tags
    }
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

  function durationOf(file,signal) {
    return new Promise((resolve,reject)=>{
      signal.throwIfAborted()
      const probe = new Audio()
      const url = URL.createObjectURL(file)
      const fail = ()=>finish(Error('No se pudo reproducir este archivo en tu navegador.'))
      const timeout = setTimeout(fail,15000)
      function finish(error) {
        clearTimeout(timeout)
        signal.removeEventListener('abort',fail)
        probe.onloadedmetadata = probe.onerror = null
        const duration = probe.duration
        probe.removeAttribute('src')
        probe.load()
        URL.revokeObjectURL(url)
        if(error) reject(error)
        else if(!Number.isFinite(duration) || duration<=0) reject(Error('No se pudo leer la duración.'))
        else resolve(duration)
      }
      probe.preload = 'metadata'
      probe.onloadedmetadata = ()=>finish()
      probe.onerror = fail
      signal.addEventListener('abort',fail,{once:true})
      probe.src = url
    })
  }

  let mediaTask, selectedMedia
  const mediaStatus = $('mediaStatus')
  const fileSize = bytes=>bytes<1000000 ? Math.ceil(bytes/1000)+' kB' :
    (bytes/1000000).toLocaleString('es',{maximumFractionDigits:1})+' MB'
  function storageOptions() {
    const file = $('file').files[0]
    $('mp4Storage').hidden = !file || !localMP4.matches(file) || !$('remember').checked
    if($('mp4Storage').hidden) return
    $('storageHint').textContent = $('audioOnly').checked
      ? 'Se guardará la pista principal sin volver a comprimirla. Tu vídeo original se conserva.'
      : 'Se guardará el MP4 completo ('+fileSize(file.size)+'). Solo escucharás el audio.'
  }
  $('remember').onchange = $('audioOnly').onchange = storageOptions
  async function inspectFile(file,signal) {
    const video = localMP4.matches(file)
    mediaStatus.textContent = video ? 'Comprobando la pista de audio…' : ''
    try {
      const tags = video ? await localMP4.inspect(file,signal) : null
      const duration = await durationOf(file,signal)
      signal.throwIfAborted()
      if(video) mediaStatus.textContent = 'MP4 · '+time(duration)+' · '+fileSize(file.size)+' · Solo se reproducirá el audio.'
      return {duration,tags}
    } catch(e) {
      if(!signal.aborted) {
        mediaStatus.textContent = ''
        $('error').textContent = e.message
      }
      return null
    }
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
    syncOptions()
  }
  const equal = (a,b)=>!!a && !!b && a.trim().localeCompare(b.trim(),undefined,{sensitivity:'base'})===0
  async function candidates(file,probe,signal) {
    const {duration} = probe
    const tags = await identify(file,probe.tags)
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
    if(!file || !$('aiPanel').hidden || !$('autoLyrics').checked || ($('lyrics').value && !automatic)) return
    originalLyrics = null
    if(automatic) $('lyrics').value = ''
    automatic = matched = null
    syncOptions()
    const task = lookup = new AbortController()
    const timer = setTimeout(()=>task.abort(),12000)
    status.textContent = 'Buscando letra en LRCLIB…'
    try {
      const probe = await selectedMedia
      if(lookup!==task) return
      if(!probe) { status.textContent = ''; return }
      const song = selection || choice || await candidates(file,probe,task.signal)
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
      syncOptions()
      status.textContent = [song.title,song.artist,result.type,'LRCLIB'].filter(Boolean).join(' · ')
      if(Math.abs(song.duration-probe.duration)>3) status.textContent+=' · Comprueba la duración.'
    } catch(e) {
      if(lookup===task) status.textContent = (task.signal.aborted ? 'La búsqueda tardó demasiado.' :
        e instanceof TypeError ? 'No se pudo conectar con LRCLIB.' : e.message)+' Puedes añadir la letra manualmente.'
    } finally {
      clearTimeout(timer)
    }
  }
  let recognition, reviewURL, draft, generated, reviewFrame, reference, originalLyrics
  const panel = $('aiPanel'), meter = $('aiMeter'), preview = $('aiAudio')
  const submitSong = $('add').querySelector('.primary')
  const originalIntro = $('aiIntro').textContent
  function syncOptions() {
    const text = $('lyrics').value
    const available = !!$('file').files[0] && !!text.trim()
    $('syncOptions').hidden = !available
    $('timingHelp').hidden = available
    if(!available) return
    let complete = false
    try { complete = lyricAlignment.prepare(text).complete } catch { /* Validate on click. */ }
    $('restoreLyrics').hidden = !originalLyrics
    $('syncLyrics').hidden = complete || !!originalLyrics
    $('syncHint').textContent = originalLyrics ? 'Tiempos de IA aplicados. Conservamos la letra original.' :
      complete ? 'La letra ya tiene tiempos por palabra.' : 'Añade tiempos por palabra sin cambiar el texto.'
  }
  function startSync(text,track=null) {
    try {
      const source = lyricAlignment.prepare(text)
      if(source.complete) return
      clearDraft()
      reference = {...source,text,status:status.textContent}
      $('error').textContent = ''
      if(track) {
        editing = track
        mediaTask = new AbortController()
        selectedMedia = inspectFile(track.file,mediaTask.signal)
      }
      mode(true)
      if(track) openImporter(track)
      $('aiLanguage').focus()
    } catch(e) { $(track?'libraryError':'error').textContent = e.message }
  }
  $('syncLyrics').onclick = ()=>startSync($('lyrics').value)
  $('restoreLyrics').onclick = ()=>{
    $('lyrics').value = originalLyrics
    if(automatic) automatic = originalLyrics
    generated = originalLyrics = null
    status.textContent = 'Se restauró la letra original'+(matched?' de LRCLIB.':'.')
    syncOptions()
  }
  function exitSync() {
    if(!reference) return
    status.textContent = reference.status
    editions.hidden = !editions.options.length
    reference = null
    clearDraft()
  }
  const currentFile = ()=>editing?.file || $('file').files[0]
  function recognitionControls(busy) {
    $('aiLanguage').disabled = busy
    $('generateLyrics').disabled = !currentFile() || busy
    $('generateLyrics').hidden = busy
    $('aiIntro').hidden = panel.querySelector('.aiControls').hidden = !!draft
    $('syncIntro').hidden = !reference || !!draft
    $('generateLyrics').textContent = reference ? 'Sincronizar' : 'Generar letra'
    $('stopAI').hidden = !busy
    meter.hidden = !busy
    if(!busy) meter.removeAttribute('value')
  }
  function stopRecognition() {
    recognition?.abort()
    recognition = null
    recognitionControls(false)
  }
  function clearDraft() {
    draft = null
    stopRecognition()
    cancelAnimationFrame(reviewFrame)
    preview.onseeked = preview.onpause = preview.onplay = null
    $('beforeSync').onclick = $('afterSync').onclick = null
    $('syncCompare').hidden = true
    $('aiCaption').replaceChildren()
    if(reviewURL) {
      preview.pause()
      preview.removeAttribute('src')
      preview.load()
      URL.revokeObjectURL(reviewURL)
      reviewURL = null
    }
    $('aiStatus').textContent = ''
    $('syncStats').replaceChildren()
    $('doubts').setAttribute('aria-pressed','false')
    $('aiLines').replaceChildren()
    $('aiReview').hidden = true
  }
  function mode(ai) {
    panel.hidden = !ai
    $('lookupOptions').hidden = $('manualLyrics').hidden = $('saveSong').hidden = submitSong.hidden = ai
    $('lyrics').required = !ai
    $('regularMode').setAttribute('aria-pressed',!ai)
    $('aiMode').setAttribute('aria-pressed',ai)
    if(ai) {
      lookup?.abort()
      lookup = null
      status.textContent = ''
      editions.hidden = true
      $('aiIntro').textContent = reference ?
        'Whisper Tiny analiza el audio en tu dispositivo. La primera descarga ronda los 70 MB.' : originalIntro
      if(reference) $('syncIntro').textContent =
        (matched?'LRCLIB · ':'')+reference.rows.length+' versos · '+
        (reference.timed?'Usaremos los tiempos de cada verso y conservaremos las marcas por palabra existentes.':
          'Buscaremos las palabras en orden a lo largo de la grabación.')+' El texto no cambia.'
      recognitionControls(false)
    } else {
      if(recognition) {
        stopRecognition()
        $('aiStatus').textContent = ''
      }
      preview.pause()
    }
  }
  $('aiMode').onclick = ()=>{ if(panel.hidden) mode(true) }
  $('regularMode').onclick = ()=>{
    if(panel.hidden) return
    exitSync()
    mode(false)
    if(!$('lyrics').value) {
      cancelSearch()
      findLyrics()
    }
  }
  $('stopAI').onclick = ()=>{
    stopRecognition()
    $('aiStatus').textContent = reference ? 'Sincronización cancelada.' : 'Transcripción cancelada.'
  }
  $('discardLyrics').onclick = ()=>{
    if(editing) return $('importer').close()
    if(reference) {
      exitSync()
      mode(false)
    } else clearDraft()
    $('error').textContent = ''
  }

  const labels = {original:'Originales',direct:'Coincidencias',near:'Aproximadas',estimated:'Estimadas',review:'Por revisar'}
  const uncertain = word=>!['direct','original'].includes(word.kind)
  $('doubts').onclick = ()=>{
    const only = $('doubts').getAttribute('aria-pressed')!=='true'
    $('doubts').setAttribute('aria-pressed',only)
    for(const line of $('aiLines').children) line.hidden = only && line.dataset.doubt!=='true'
    $('aiLines').scrollTop = 0
  }
  function syncSummary(rows) {
    const counts = {}
    for(const word of rows.flat()) counts[word.kind]=(counts[word.kind]||0)+1
    for(const [kind,label] of Object.entries(labels)) {
      if(!counts[kind]) continue
      const badge = document.createElement('span')
      badge.dataset.match = kind
      badge.textContent = label+' '+counts[kind]
      if($('syncStats').childElementCount) $('syncStats').append(' · ')
      $('syncStats').append(badge)
    }
    $('doubts').hidden = !rows.some(row=>row.some(uncertain))
    $('aiStatus').textContent = 'Compara los tiempos mientras escuchas.'+
      ($('doubts').hidden?'':' Revisa las palabras subrayadas.')
  }

  // Use the same baseline as Studio for a fair comparison, including its
  // fallback when the reference has no word cues or no timestamps at all.
  function baseline(source,duration) {
    const lines = parseLyrics(source.text).lines ||
      source.rows.map((row,i)=>[i*duration/source.rows.length,row.text])
    return lines.map((line,i)=>{
      const {words,starts} = timedVerse(line,lines[i+1]?.[0]??duration)
      return words.map((text,j)=>({text,start:starts[j]*1000,end:starts[j+1]*1000}))
    })
  }
  function review(file,rows,duration) {
    draft = rows
    reviewURL = URL.createObjectURL(file)
    preview.src = reviewURL
    const list = $('aiLines')
    const caption = $('aiCaption')
    let current, tokens = [], lit, lastText
    let displayed = rows
    function highlight() {
      cancelAnimationFrame(reviewFrame)
      if(draft!==rows) return
      const ms = preview.currentTime*1000
      const active = Math.max(0,displayed.findLastIndex(row=>row[0].start<=ms))
      const next = list.children[active]
      const text = reference ? reference.rows[active].text : next?.lastChild.value
      if(next!==current || text!==lastText) {
        current?.classList.remove('playing')
        current = next
        current?.classList.add('playing')
        lastText = text
        tokens = reference ? displayed[active] : transcription.edited(rows[active],text)
        caption.replaceChildren()
        for(const token of tokens) {
          const span = document.createElement('span')
          span.textContent = token.text
          caption.append(span,' ')
        }
      }
      const now = tokens.length && ms<displayed[active].at(-1).end ?
        caption.children[tokens.findLastIndex(token=>token.start<=ms)] : null
      if(lit!==now) {
        lit?.classList.remove('playing')
        lit = now
        lit?.classList.add('playing')
      }
      if(!preview.paused) reviewFrame = requestAnimationFrame(highlight)
    }
    preview.onplay = ()=>{audio.pause(); highlight()}
    preview.onseeked = preview.onpause = highlight
    rows.forEach((row,i)=>{
      const line = document.createElement('div')
      const seek = document.createElement('button')
      seek.type = 'button'
      seek.textContent = transcription.stamp(row[0].start).split('.')[0]
      seek.setAttribute('aria-label','Escuchar verso '+(i+1)+' desde '+seek.textContent)
      seek.onclick = async ()=>{
        preview.currentTime = displayed[i][0].start/1000
        try { await preview.play() }
        catch(e) { if(e.name!=='AbortError') $('error').textContent = 'No se pudo escuchar la vista previa.' }
      }
      if(reference) {
        line.className = 'syncedLine'
        line.dataset.doubt = row.some(uncertain)
        const description = document.createElement('small')
        description.textContent = row.some(uncertain) ? 'Revisar' : row[0].kind==='original' ? 'Original' : 'IA'
        seek.append(description)
        const words = document.createElement('span')
        words.className = 'syncedWords'
        for(const word of row) {
          const span = document.createElement('span')
          span.textContent = word.text
          span.dataset.match = word.kind
          span.title = labels[word.kind]+' · '+transcription.stamp(word.start)
          if(words.childElementCount) words.append(' ')
          words.append(span)
        }
        line.append(seek,words)
        list.append(line)
        return
      }
      const input = document.createElement('textarea')
      input.rows = 2
      input.oninput = highlight
      input.setAttribute('aria-label','Verso '+(i+1))
      input.value = row.map(word=>word.text).join(' ')
      line.append(seek,input)
      list.append(line)
    })
    $('editHelp').hidden = !!reference
    $('syncReview').hidden = !reference
    if(reference) {
      syncSummary(rows)
      const original = baseline(reference,duration)
      $('syncCompare').hidden = false
      function compare(before) {
        displayed = before ? original : rows
        $('beforeSync').setAttribute('aria-pressed',before)
        $('afterSync').setAttribute('aria-pressed',!before)
        for(const [i,row] of displayed.entries()) {
          const seek = list.children[i].firstChild
          const label = time(row[0].start/1000)
          seek.firstChild.textContent = label
          seek.setAttribute('aria-label','Escuchar verso '+(i+1)+' desde '+label)
        }
        lastText = null
        highlight()
      }
      $('beforeSync').onclick = ()=>compare(true)
      $('afterSync').onclick = ()=>compare(false)
      compare(false)
    }
    else $('aiStatus').textContent = 'Borrador · '+rows.length+' versos · '+rows.flat().length+' palabras. Revisa los posibles errores de la voz cantada.'
    $('useLyrics').textContent = editing?.key!=null ? 'Guardar tiempos' : reference ? 'Aplicar tiempos' :
      $('lyrics').value ? 'Reemplazar letra con este borrador' : 'Usar esta letra'
    $('aiReview').hidden = false
    highlight()
  }
  $('generateLyrics').onclick = async ()=>{
    const file = currentFile()
    if(!file || recognition || panel.hidden) return
    clearDraft()
    const task = recognition = new AbortController()
    recognitionControls(true)
    $('aiStatus').textContent = 'Comprobando el archivo…'
    try {
      const probe = await selectedMedia
      if(recognition!==task) return
      if(!probe) {
        $('aiStatus').textContent = ''
        return
      }
      $('error').textContent = ''
      const words = await transcription.generate(file,$('aiLanguage').value,task.signal,(label,percent)=>{
        if(recognition!==task) return
        $('aiStatus').textContent = label
        if(percent!=null) meter.value = percent
      })
      if(recognition!==task || !$('importer').open) return
      let rows = transcription.phrases(words,probe.duration)
      if(!rows.length) throw Error('No se detectaron palabras. Comprueba el idioma o añade la letra manualmente.')
      if(reference) rows = lyricAlignment.align(reference,rows.flat(),probe.duration)
      review(file,rows,probe.duration)
    } catch(e) {
      if(recognition===task) {
        $('aiStatus').textContent = ''
        $('error').textContent = e.message
      }
    } finally {
      if(recognition===task) {
        recognition = null
        recognitionControls(false)
      }
    }
  }
  $('useLyrics').onclick = async ()=>{
    if(!draft || $('useLyrics').disabled) return
    try {
      const texts = [...$('aiLines').querySelectorAll('textarea')].map(input=>input.value)
      const text = reference ? lyricAlignment.toLRC(reference) : transcription.toLRC(draft,texts)
      const parsed = parseLyrics(text)
      if(!parsed.lines?.every(line=>line[2])) throw Error('Revisa el texto y quita las marcas de tiempo que hayas escrito.')
      if(reference) {
        if(parsed.lines.length!==reference.rows.length || parsed.lines.some((line,i)=>line[1]!==reference.rows[i].text))
          throw Error('No se puede aplicar la sincronización sin cambiar la letra. Se conserva el original.')
        if(editing) {
          await saveTimings(editing,parsed.lines,reference.text,mediaTask.signal)
          return
        }
        originalLyrics = reference.text
        $('lyrics').value = text
        if(automatic) automatic = text
        else generated = text
        exitSync()
        mode(false)
        syncOptions()
        $('error').textContent = ''
        status.textContent = (matched?'LRCLIB + ':'')+'Whisper Tiny · Tiempos por palabra'
        return
      }
      originalLyrics = null
      cancelSearch()
      $('autoLyrics').checked = false
      $('lrc').value = ''
      $('lyrics').value = generated = text
      $('error').textContent = ''
      clearDraft()
      mode(false)
      syncOptions()
      status.textContent = 'Whisper Tiny · Letra sincronizada por palabra. Ya puedes añadirla a la biblioteca.'
    } catch(e) { $('error').textContent = e.message }
  }
  $('file').onchange = ()=>{
    if(reference) { exitSync(); mode(false) }
    originalLyrics = null
    clearDraft()
    if(generated) $('lyrics').value = ''
    generated = null
    mediaTask?.abort()
    mediaTask = new AbortController()
    const file = $('file').files[0]
    $('error').textContent = mediaStatus.textContent = ''
    storageOptions()
    selectedMedia = file && inspectFile(file,mediaTask.signal)
    cancelSearch(true)
    findLyrics()
  }
  $('autoLyrics').onchange = ()=>{
    if(automatic) originalLyrics = null
    cancelSearch(true)
    findLyrics()
  }
  $('lyrics').oninput = ()=>{
    generated = null
    cancelSearch()
    $('lrc').value = ''
  }

  function openImporter(song=null) {
    selection = song
    $('importTitle').textContent = editing ? 'Sincronizar con IA' : 'Importar canción'
    $('mediaPicker').hidden = $('lyricModes').hidden = !!editing
    $('file').required = !editing
    $('importContext').textContent = song
      ? [song.title,song.artist,song.album,song.duration && time(song.duration)].filter(Boolean).join(' · ')
      : ''
    $('error').textContent = ''
    $('importer').showModal()
  }
  $('upload').onclick = ()=>openImporter()
  $('importer').onclose = ()=>{
    editing = selection = null
    reference = originalLyrics = null
    clearDraft()
    mode(false)
    generated = null
    cancelSearch()
    mediaTask?.abort()
    selectedMedia = null
    mediaStatus.textContent = ''
    $('add').reset()
    syncOptions()
    if(!db) $('remember').checked = false
    storageOptions()
  }
  $('lrc').onchange = async ()=>{
    const file = $('lrc').files[0]
    if (!file) return
    generated = originalLyrics = null
    cancelSearch(true)
    try {
      const text = await file.text()
      if(file===$('lrc').files[0]) {
        $('lyrics').value = text
        syncOptions()
      }
    } catch { $('error').textContent = 'No se pudo leer el archivo de letra.' }
  }

  $('add').onsubmit = async event=>{
    event.preventDefault()
    const file = $('file').files[0]
    const submit = $('add').querySelector('.primary')
    if(!file || submit.disabled || !panel.hidden) return
    const signal = mediaTask.signal
    const persist = $('remember').checked
    const extract = persist && localMP4.matches(file) && $('audioOnly').checked
    const song = selection || matched
    const label = submit.textContent
    const controls = [...$('add').elements].filter(control=>!control.disabled)
    controls.forEach(control=>control.disabled=true)
    let stored = file
    try {
      const lyrics = parseLyrics($('lyrics').value)
      const probe = await selectedMedia
      if(!probe) return
      $('error').textContent = ''
      if(!Number.isFinite(probe.duration) || lyrics.lines?.at(-1)[0]>=probe.duration)
        throw Error('Comprueba la duración y los tiempos de la letra.')
      await ready
      if(signal.aborted || !$('importer').open) return
      if(extract && db) {
        submit.textContent = 'Extrayendo audio…'
        try {
          stored = await localMP4.extract(file,signal,t=>{
            submit.textContent = 'Extrayendo audio… '+Math.min(99,Math.max(0,Math.round(t*100/probe.duration)))+' %'
          })
          const duration = await durationOf(stored,signal)
          if(lyrics.lines?.at(-1)[0]>=duration) throw Error()
        } catch {
          throw Error('No se pudo guardar solo el audio. Desmarca «Conservar solo el audio» para usar el MP4 completo o desactiva el guardado.')
        }
      }
      if(signal.aborted || !$('importer').open) return
      const record = {
        title:song?.title || probe.tags?.title || file.name.replace(/\.[^.]*$/,''),
        artist:song?.artist || probe.tags?.artist || 'Local',catalogId:song?.id,...lyrics
      }
      if(originalLyrics) record.originalLyrics = originalLyrics
      if(probe.tags) record.mediaInfo = (stored===file ? 'MP4' : 'M4A')+' · '+fileSize(stored.size)
      if (persist && db) {
        try {
          record.key = await change(store=>store.add({...record,file:stored}),signal)
        } catch {
          throw Error('No se pudo guardar. Libera espacio o desmarca la casilla para usar esta sesión.')
        }
      }
      addTrack({...record,file:stored})
      if(song?.duration && Math.abs(song.duration-probe.duration)>3)
        notice('La duración difiere de la ficha. Revisa la versión en Biblioteca.')
      else if(stored!==file)
        notice('Solo audio · '+fileSize(file.size)+' → '+fileSize(stored.size))
    } catch(e) {
      if(!signal.aborted) $('error').textContent = e.message
      return
    } finally {
      controls.forEach(control=>control.disabled=false)
      if(db===null) $('remember').disabled = true
      submit.textContent = label
    }
    $('importer').close()
    load(tracks.length-1)
  }

  async function saveTimings(track,lines,text,signal) {
    function apply(record) {
      record.originalLyrics ??= text
      record.lines = lines
      delete record.plain
    }
    $('useLyrics').disabled = $('discardLyrics').disabled = true
    $('error').textContent = ''
    let stale = false
    try {
      if(track.key!=null) {
        // Read and update the same entry atomically. Another tab may have
        // deleted or synchronized the song while Whisper was running.
        await change(store=>{
          const read = store.get(track.key)
          read.onsuccess = ()=>{
            const record = read.result
            if(!record || lyricAlignment.savedText(record)!==text) {
              stale = true
              store.transaction.abort()
              return
            }
            apply(record)
            store.put(record)
          }
          return read
        },signal)
      }
    } catch {
      if(!signal.aborted) $('error').textContent = stale ?
        'La canción cambió o se eliminó en otra pestaña. Recarga la página para actualizar la biblioteca.' :
        'No se pudieron guardar los tiempos. Comprueba el espacio disponible y vuelve a intentarlo.'
      return
    } finally {
      $('useLyrics').disabled = $('discardLyrics').disabled = false
    }
    apply(track)
    track.playOriginal = false
    if(tracks[index]===track && Number.isFinite(audio.duration)) buildCode(track)
    if(!signal.aborted) $('importer').close()
    renderLibrary(track)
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

  function renderLibrary(updated) {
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
      const complete = track.local && track.lines?.every(line=>line[2])
      const timingLabel = complete && !track.originalLyrics ? 'Por palabra' : ''
      const montage = track.director?.enabled ? 'Director' : ''
      sub.textContent = [track.artist,origin,track.mediaInfo,timingLabel,montage].filter(Boolean).join(' · ')
      info.append(sub)
      button.setAttribute('aria-pressed',tracks[index]===track)
      button.onclick = ()=>{ $('list').close(); load(tracks.indexOf(track),true) }
      row.append(button)
      if(track.local) removeControl(track,row)
      if(track.local && !complete) {
        const sync = document.createElement('button')
        sync.className = 'syncTrack'
        sync.textContent = '✦ Sincronizar con IA'
        sync.setAttribute('aria-label','Sincronizar con IA · '+track.title)
        sync.onclick = ()=>startSync(lyricAlignment.savedText(track),track)
        row.append(sync)
      }
      if(track.originalLyrics) {
        // Compare the two versions without modifying the saved recording.
        const timing = document.createElement('select')
        timing.setAttribute('aria-label','Tiempos de '+track.title)
        timing.add(new Option('Con IA','ai'))
        timing.add(new Option('Original','original'))
        timing.value = track.playOriginal ? 'original' : 'ai'
        timing.onchange = ()=>{
          track.playOriginal = timing.value==='original'
          if(tracks[index]===track && Number.isFinite(audio.duration)) buildCode(track)
        }
        row.append(timing)
      }
      $('tracks').append(row)
      if(track===updated) row.querySelector('select').focus()
    }
  }
  $('library').onclick = $('track').onclick = async ()=>{
    await ready
    renderLibrary()
    $('list').showModal()
  }

  // Update only the sequence so a simultaneous lyric edit stays intact.
  async function saveDirector(track,plan) {
    if(track.key!=null) {
      await change(store=>{
        const read = store.get(track.key)
        read.onsuccess = ()=>{
          const record = read.result
          if(!record || JSON.stringify(record.director)!==JSON.stringify(track.director)) {
            store.transaction.abort()
            return
          }
          record.director = plan
          store.put(record)
        }
        return read
      })
    }
    track.director = plan
  }
  return {ready,linked,openImporter,saveDirector}
})()
