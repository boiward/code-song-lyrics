'use strict'

// Stringified into its own worker so the single-file edition works on file://.
// Only the local PCM and a language code cross the worker boundary.
function whisperWorker() {
  self.onmessage = async ({data:{samples,language}})=>{
    let stage = 'load'
    try {
      const {pipeline,env} = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js')
      env.allowLocalModels = false
      env.backends.onnx.wasm.numThreads = 1
      const downloads = new Map()
      let reported = -1
      const model = await pipeline('automatic-speech-recognition','Xenova/whisper-tiny',{
        revision:'5332fcc35e32a33b86612b9a57a89be7906102b1',
        dtype:'q8',
        progress_callback(event) {
          if(event.status!=='progress' || !event.loaded) return
          downloads.set(event.file,event.loaded)
          const mb = Math.floor([...downloads.values()].reduce((a,b)=>a+b,0)/1000000)
          if(mb>reported) {
            reported = mb
            self.postMessage({stage,mb})
          }
        }
      })
      stage = 'listen'
      // Keep context on both sides of a boundary without accepting the same
      // word twice. Use absolute sample offsets to avoid accumulating drift.
      const rate = 16000, step = 24*rate, margin = 3*rate
      const words = []
      for(let start=0;start<samples.length;start+=step) {
        const from = Math.max(0,start-margin)
        const last = samples.length<=start+step+margin
        const until = last ? samples.length : start+step
        const clip = samples.subarray(from,Math.min(until+margin,samples.length))
        self.postMessage({stage,done:start/rate,total:samples.length/rate})
        if(clip.some(v=>Math.abs(v)>.002)) {
          const result = await model(clip,{
            language,task:'transcribe',return_timestamps:'word',max_new_tokens:224
          })
          for(const {text,timestamp:[a,b]} of result.chunks) {
            if(!Number.isFinite(a)) continue
            const at = a*rate+from
            if(at<start || at>=until) continue
            words.push({text,start:at/rate,end:Number.isFinite(b)?b+from/rate:null})
          }
        }
        if(last) break
      }
      self.postMessage({stage:'done',words})
    } catch {
      self.postMessage({stage:'error',reason:stage})
    }
  }
}

const transcription = (() => {
  async function decode(file,signal) {
    // MP4s may contain a large video stream. Decode only the main audio track.
    const source = localMP4.matches(file) ? await localMP4.extract(file,signal,()=>{}) : file
    signal.throwIfAborted()
    const bytes = await source.arrayBuffer()
    signal.throwIfAborted()
    const context = new OfflineAudioContext(1,1,16000)
    const buffer = await context.decodeAudioData(bytes)
    signal.throwIfAborted()
    if(buffer.numberOfChannels===1) return buffer.getChannelData(0)
    const mono = new Float32Array(buffer.length)
    for(let n=0;n<buffer.numberOfChannels;n++) {
      const data = buffer.getChannelData(n)
      for(let j=0;j<data.length;j++) mono[j]+=data[j]/buffer.numberOfChannels
    }
    return mono
  }

  async function generate(file,language,signal,progress) {
    progress('Preparando el audio…')
    const samples = await decode(file,signal).catch(()=>{
      throw Error('No se pudo preparar la pista para Whisper. Prueba con un MP3 o WAV.')
    })
    signal.throwIfAborted()
    progress('Cargando Whisper Tiny… La primera descarga puede tardar.')
    const url = URL.createObjectURL(new Blob(['('+whisperWorker.toString()+')()'],{type:'text/javascript'}))
    let worker, timer
    const error = 'No se pudo cargar Whisper. Comprueba la conexión y vuelve a intentarlo.'
    let cancel
    try {
      // A classic blob worker can also start from file:// in Chromium.
      // The pinned runtime is loaded with import() inside it.
      worker = new Worker(url)
      return await new Promise((resolve,reject)=>{
        cancel = ()=>reject(signal.reason)
        signal.addEventListener('abort',cancel,{once:true})
        function watchdog() {
          clearTimeout(timer)
          timer = setTimeout(()=>reject(Error('Whisper dejó de responder. Prueba con un fragmento más corto.')),180000)
        }
        watchdog()
        worker.onerror = ()=>reject(Error(error))
        worker.onmessage = ({data})=>{
          watchdog()
          if(data.stage==='load') progress('Cargando el modelo · '+data.mb+' MB leídos…')
          if(data.stage==='listen') progress('Reconociendo voz · '+time(data.done)+' de '+time(data.total),100*data.done/data.total)
          if(data.stage==='done') resolve(data.words)
          if(data.stage==='error') reject(Error(data.reason==='load'?error:'Whisper no pudo transcribir el audio. Prueba con un fragmento más corto.'))
        }
        worker.postMessage({samples,language},[samples.buffer])
      })
    } finally {
      clearTimeout(timer)
      signal.removeEventListener('abort',cancel)
      worker?.terminate()
      URL.revokeObjectURL(url)
    }
  }

  // Normalize recognition output to integer milliseconds. Separate phrases
  // at pauses, punctuation or a readable line length, never at chunk edges.
  function phrases(chunks,duration) {
    const limit = Math.floor(duration*1000)
    const words = []
    for(const chunk of chunks) {
      const tokens = chunk.text.trim().split(/\s+/).filter(Boolean)
      if(!tokens.length || !Number.isFinite(chunk.start)) continue
      const start = Math.max(0,Math.round(chunk.start*1000))
      const end = Math.min(limit,Math.round((chunk.end??(chunk.start+.35))*1000))
      for(const [j,text] of tokens.entries()) {
        const at = start+Math.round(j*Math.max(0,end-start)/tokens.length)
        if(at>=limit) continue
        const prev = words.at(-1)
        if(prev && /^[.,!?…;:]+$/.test(text)) {
          prev.text+=text
          continue
        }
        if(prev && at<=prev.start && text===prev.text) continue
        const stamp = Math.max(at,(prev?.start??-1)+1)
        if(stamp<limit) words.push({text,start:stamp,end:Math.max(stamp+1,end)})
      }
    }
    const rows = []
    let line = []
    words.forEach((word,j)=>{
      const next = words[j+1]
      word.end = Math.min(word.end,next?.start??limit)
      line.push(word)
      const endsHere = !next || next.start-word.end>=620 || /[.!?…]$/.test(word.text)
      const full = line.length>=8 || (next && next.start-line[0].start>5300)
      const endsSoon = next && (/[.!?…]$/.test(next.text) || !words[j+2] || words[j+2].start-next.end>=620)
      if(endsHere || (full && !endsSoon) || (line.length>=4 && /[,;:]$/.test(word.text))) {
        rows.push(line)
        line = []
      }
    })
    return rows
  }

  function stamp(ms) {
    const pad = n=>String(n).padStart(2,'0')
    return pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60)+'.'+String(ms%1000).padStart(3,'0')
  }
  // Use precisely the same timings in the audition and the saved LRC.
  function edited(row,text) {
    if(!text.trim()) return []
    const tokens = text.trim().split(/\s+/)
    const start = row[0].start, end = row.at(-1).end
    return tokens.map((text,j)=>({
      text,start:tokens.length===row.length ? row[j].start : start+Math.floor((end-start)*j/tokens.length)
    }))
  }
  function toLRC(rows,texts) {
    const result = []
    for(const [i,row] of rows.entries()) {
      const tokens = edited(row,texts[i])
      if(!tokens.length) continue
      const start = row[0].start, end = row.at(-1).end
      if(end-start<tokens.length) throw Error('Hay demasiadas palabras en el verso '+(i+1)+'.')
      const body = tokens.map(word=>'<'+stamp(word.start)+'>'+word.text).join(' ')
      result.push('['+stamp(start)+']'+body+'<'+stamp(end)+'>')
    }
    if(!result.length) throw Error('Deja al menos un verso para continuar.')
    return result.join('\n')
  }
  return {generate,phrases,edited,toLRC,stamp}
})()
