'use strict'

// Share the provider's cooldown across Discover, imports and playback.
const lrclib = (() => {
  let retryAt = 0
  async function request(path,signal) {
    if(Date.now()<retryAt) throw Error('Espera '+Math.ceil((retryAt-Date.now())/1000)+' s para volver a buscar.')
    const response = await fetch('https://lrclib.net/api/'+path,{signal,credentials:'omit',headers:{
      'Lrclib-Client':'Lyricode v0.4 (https://github.com/boiward/code-song-lyrics)'
    }})
    if(response.status===429) {
      const seconds = Math.max(1,Number(response.headers.get('Retry-After'))||60)
      retryAt = Date.now()+seconds*1000
      throw Error('Límite de LRCLIB alcanzado. Inténtalo en '+seconds+' s.')
    }
    if(!response.ok) throw Error('LRCLIB devolvió un error ('+response.status+').')
    return response.json()
  }

  async function search(params,signal) {
    const data = await request('v2/search?'+new URLSearchParams(params),signal)
    if(!Array.isArray(data)) throw Error('LRCLIB cambió el formato de respuesta.')
    return data.filter(row=>row && Number.isSafeInteger(row.id) && typeof row.trackName==='string')
  }

  // Read only the numeric timing fields of LRCLIB's Lyricsfile. Keep the
  // standard LRC verbatim when the format or word segmentation differs.
  function enhance(lrc,source) {
    const cues = new Map()
    for(const block of source.split(/^- text:/m).slice(1)) {
      const start = Number(block.match(/^  start_ms: (\d+)/m)?.[1])
      const end = Number(block.match(/^  end_ms: (\d+)/m)?.[1])
      const words = [...block.matchAll(/^    start_ms: (\d+)/gm)].map(m=>Number(m[1]))
      if(words.length && words[0]===start && words.every((t,i)=>!i || t>words[i-1]))
        cues.set(start,{words,end})
    }
    function stamp(ms) {
      return Math.floor(ms/60000)+':'+(ms%60000/1000).toFixed(3).padStart(6,'0')
    }
    return lrc.split(/\r?\n/).map(line=>{
      const match = line.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*([^\[<]+)$/)
      if(!match) return line
      const t = Number(match[1])*60000+Number(match[2])*1000
      const matches = [...cues.keys()].filter(ms=>Math.abs(ms-t)<400)
      if(matches.length!==1) return line
      const {words,end} = cues.get(matches[0])
      const tokens = match[3].trim().split(/\s+/)
      if(tokens.length!==words.length) return line
      return '['+stamp(words[0])+']'+tokens.map((w,i)=>'<'+stamp(words[i])+'>'+w).join(' ')
        +(end>words.at(-1) ? '<'+stamp(end)+'>' : '')
    }).join('\n')
  }

  async function lyrics(id,signal) {
    if(!Number.isSafeInteger(id)) throw Error('Ficha no válida.')
    const row = await request('get/'+id,signal)
    if(row.id!==id || row.instrumental) throw Error('Esta versión no tiene letra.')
    let text = row.syncedLyrics?.trim() || row.plainLyrics?.trim()
    if(!text) throw Error('No hay letra para esta versión.')
    if(row.hasWordSync && row.lyricsfile && row.syncedLyrics) text = enhance(text,row.lyricsfile)
    const parsed = parseLyrics(text)
    const type = !parsed.lines ? 'Texto sin tiempos' :
      parsed.lines.some(line=>line[2]) ? 'Por palabra' : 'Por línea'
    return {text,parsed,type}
  }
  return {search,lyrics}
})()
