'use strict'

// The reference owns every displayed character. Whisper supplies time anchors
// only. Work in whole milliseconds until the final enhanced LRC is parsed.
const lyricAlignment = (() => {
  const ms = seconds=>Math.round(seconds*1000)
  const key = text=>text.normalize('NFKD').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')

  function prepare(text) {
    const {lines,plain} = parseLyrics(text)
    const rows = (lines || plain.map(line=>[null,line])).map(([start,text,cues])=>({
      text,start:start===null ? null : ms(start),cues:cues?.map(ms),
      words:text.split(/\s+/).map(text=>({text,key:key(text)}))
    }))
    return {rows,timed:!!lines,complete:rows.every(row=>row.cues)}
  }

  // Permit one insertion, deletion or substitution in longer words. Short
  // words are too ambiguous for fuzzy matching, especially in a chorus.
  function similar(a,b) {
    if(Math.min(a.length,b.length)<5 || Math.abs(a.length-b.length)>1) return false
    let i=0
    while(i<a.length && a[i]===b[i]) i++
    return a.slice(i+Number(a.length>=b.length))===b.slice(i+Number(b.length>=a.length))
  }

  // Weighted sequence alignment, with free skips on either side. Each
  // observation is consumed at most once, even if a phrase repeats.
  function match(words,heard) {
    const width = heard.length+1
    if(width*words.length>12000000)
      throw Error('La letra es demasiado larga para compararla de una vez. Usa una versión con tiempos por verso.')
    const moves = new Uint8Array(width*words.length)
    let prev = new Int32Array(width), next = new Int32Array(width)
    for(let i=0;i<words.length;i++) {
      const a = words[i].key
      for(let j=1;j<width;j++) {
        const b = heard[j-1].key
        let best = prev[j], move = 0
        if(next[j-1]>=best) { best=next[j-1]; move=1 }
        const weight = a && a===b ? 6+Math.min(a.length,6) : similar(a,b) ? 5 : 0
        if(weight && prev[j-1]+weight>best) {
          best=prev[j-1]+weight
          move=a===b ? 2 : 3
        }
        // Whisper sometimes splits a single word, e.g. "despacio".
        if(j>1 && a && b && heard[j-2].key && a===heard[j-2].key+b &&
          heard[j-1].start-heard[j-2].end<350 && prev[j-2]+11>best) {
          best=prev[j-2]+11
          move=4
        }
        moves[i*width+j]=move
        next[j]=best
      }
      const swap=prev
      prev=next
      next=swap
    }
    let j=heard.length
    for(let i=words.length-1;i>=0 && j>0;) {
      const move=moves[i*width+j]
      if(move===0) { i--; continue }
      if(move===1) { j--; continue }
      const end=heard[j-1].end
      j-=move===4 ? 2 : 1
      Object.assign(words[i--],{start:heard[j].start,end,kind:move===2?'direct':'near'})
    }
  }

  function estimate(words,from,to,left,right,kind) {
    const weights=words.slice(from,to).map(w=>Math.sqrt(w.text.length))
    const sum=weights.reduce((n,w)=>n+w,0)
    let elapsed=0
    const free=right-left-weights.length
    for(let j=from;j<to;j++) {
      const start=left+j-from+Math.round(free*elapsed/sum)
      elapsed+=weights[j-from]
      const end=left+j-from+1+Math.round(free*elapsed/sum)
      Object.assign(words[j],{start,end,kind})
    }
  }

  function alignSpan(words,heard,left,right) {
    if(right-left<words.length) throw Error('Hay versos simultáneos o sin espacio. Revisa sus tiempos antes de sincronizar.')
    match(words,heard)
    const anchors=[]
    for(const [i,word] of words.entries()) {
      if(!word.kind) continue
      // Reserve at least one millisecond per token on both sides.
      const prev=anchors.at(-1)
      const earliest=prev==null ? left+i : words[prev].start+i-prev
      if(word.start>=earliest && word.start<=right-(words.length-i)) anchors.push(i)
    }
    if(!anchors.length || (anchors.length===1 && words.length>3 && words[anchors[0]].key.length<4)) {
      estimate(words,0,words.length,left,Math.min(right,left+Math.max(8000,words.length)),'review')
      return false
    }
    let from=0
    for(const index of [...anchors,words.length]) {
      if(index>from) {
        const count=index-from, prev=words[from-1], next=words[index]
        const edge=next?.start??right
        const min=prev ? prev.start+1 : left
        const span=count===1 ? 420 : 340
        const start=prev ? Math.min(edge-count,Math.max(min,Math.min(prev.end,prev.start+span))) :
          Math.max(left,edge-count*span)
        const end=next ? edge : Math.min(right,start+count*span)
        estimate(words,from,index,start,end,count>2?'review':'estimated')
      }
      from=index+1
    }
    for(const [i,word] of words.entries()) word.end=Math.min(word.end,words[i+1]?.start??right)
    return true
  }

  function align(source,recognized,duration) {
    const {rows,timed} = source
    const limit=Math.floor(duration*1000)
    for(const row of rows) row.words=row.words.map(({text,key})=>({text,key}))
    const heard=recognized.map(w=>({...w,key:key(w.text)})).filter(w=>w.key)
    let matched=false
    if(timed) {
      let cursor=0
      for(const [i,row] of rows.entries()) {
        const end=rows[i+1]?.start??limit
        const {words,start,cues}=row
        if(cues) {
          if(cues.at(-1)>end || cues.some((v,j)=>j && v<=cues[j-1]))
            throw Error('Hay marcas por palabra que se solapan. Revisa el archivo original.')
          words.forEach((word,j)=>Object.assign(word,{start:cues[j],end:cues[j+1]??Math.min(end,cues[j]+650),kind:'original'}))
          continue
        }
        while(cursor<heard.length && heard[cursor].start<start) cursor++
        const first=cursor
        while(cursor<heard.length && heard[cursor].start<end) cursor++
        if(alignSpan(words,heard.slice(first,cursor),start,end)) matched=true
      }
    } else {
      const words=rows.flatMap(row=>row.words)
      matched=alignSpan(words,heard,0,limit)
      // Isolated coincidences are not sufficient to locate an entire song.
      if(words.filter(w=>w.kind==='direct' || w.kind==='near').length<Math.ceil(words.length*.15)) matched=false
    }
    if(!matched) throw Error('No hay suficientes coincidencias. Comprueba el idioma y la versión de la canción. Se conserva la letra original.')
    for(const {words} of rows) {
      if(!words.some(w=>w.kind==='direct' || w.kind==='original' || w.kind==='near'))
        words.forEach(w=>w.kind='review')
    }
    return rows.map(row=>row.words)
  }

  function formatLine(start,text,cues) {
    const stamp=transcription.stamp
    let j=0
    const body=cues ? text.replace(/\S+/g,token=>'<'+stamp(cues[j++])+'>'+token) : text
    const end=cues?.length>j ? '<'+stamp(cues[j])+'>' : ''
    return '['+stamp(start)+']'+body+end
  }

  // Older library entries store parsed verses, without the source LRC/TXT.
  function savedText({lines,plain}) {
    if(!lines) return plain.join('\n')
    return lines.map(([start,text,cues])=>formatLine(ms(start),text,cues?.map(ms))).join('\n')
  }

  function toLRC({rows}) {
    return rows.map(({text,words,cues})=>{
      const times=words.map(word=>word.start)
      if(cues?.length!==words.length) times.push(words.at(-1).end)
      return formatLine(times[0],text,times)
    }).join('\n')
  }
  return {prepare,align,toLRC,savedText}
})()
