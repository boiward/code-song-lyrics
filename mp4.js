'use strict'

// Local files only. Reading the container doesn't require a video element.
const localMP4 = (() => {
  class MediaError extends Error {}
  const matches = file=>file.type==='video/mp4' || /\.mp4$/i.test(file.name)

  async function read(file,signal,operation) {
    const media = await import('./vendor/mediabunny/mediabunny.min.mjs')
    signal.throwIfAborted()
    const input = new media.Input({source:new media.BlobSource(file),formats:[media.MP4]})
    const dispose = ()=>input.dispose()
    signal.addEventListener('abort',dispose,{once:true})
    try {
      const track = await input.getPrimaryAudioTrack()
      if(!track) throw new MediaError('Este MP4 no tiene pista de audio.')
      return await operation(media,input,track)
    } finally {
      signal.removeEventListener('abort',dispose)
      if(!input.disposed) input.dispose()
    }
  }

  async function inspect(file,signal) {
    return read(file,signal,async (media,input,track)=>{
      const codec = await track.getCodecParameterString()
      if(!codec || !new Audio().canPlayType('audio/mp4; codecs="'+codec+'"'))
        throw new MediaError('Este navegador no admite la pista de audio del MP4.')
      if(!await new media.EncodedPacketSink(track).getFirstPacket())
        throw new MediaError('La pista de audio del MP4 está vacía.')
      const tags = await input.getMetadataTags().catch(()=>({}))
      return {title:tags.title?.trim(),artist:tags.artist?.trim(),album:tags.album?.trim()}
    }).catch(error=>{
      if(error instanceof MediaError || signal.aborted) throw error
      throw Error('No se pudo leer el MP4. Comprueba el archivo y vuelve a intentarlo.')
    })
  }

  // Remux the primary track. Keep its encoded bytes and timestamps, without
  // decoding the video or re-encoding the sound. Only the output is buffered.
  async function extract(file,signal,onProgress) {
    return read(file,signal,async (media,input,track)=>{
      const codec = await track.getCodec()
      const format = new media.Mp4OutputFormat()
      if(!format.getSupportedCodecs().includes(codec)) throw Error('Códec incompatible')
      const source = new media.EncodedAudioPacketSource(codec)
      const target = new media.BufferTarget()
      const output = new media.Output({format,target})
      output.addAudioTrack(source)
      const meta = {decoderConfig:await track.getDecoderConfig() || undefined}
      const sink = new media.EncodedPacketSink(track)
      await output.start()
      try {
        let lastUpdate = performance.now()
        for await(const packet of sink.packets()) {
          signal.throwIfAborted()
          await source.add(packet,meta)
          if(performance.now()-lastUpdate>80) {
            onProgress(packet.timestamp)
            // Let the dialog paint and process cancellation on large files.
            await new Promise(resolve=>setTimeout(resolve,0))
            lastUpdate = performance.now()
          }
        }
        signal.throwIfAborted()
        source.close()
        await output.finalize()
        const name = file.name.replace(/\.[^.]*$/,'')+'.m4a'
        return new File([target.buffer],name,{type:'audio/mp4'})
      } catch(error) {
        await output.cancel().catch(()=>{})
        throw error
      }
    })
  }
  return {matches,inspect,extract}
})()
