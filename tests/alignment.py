"""Hybrid import with a local recording, mock LRCLIB and controlled Whisper output."""
import shutil
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

source = """[00:00.40] ¡Sigue,  corazón!
[00:04.00] Quédate un poco más
[00:09.00] <00:09.00>Tal <00:10.25>vez<00:11.00>
[00:12.00] Sigue corazón
[00:18.00] Sin coincidencias"""

runtime = """
export const env={backends:{onnx:{wasm:{}}}}
export async function pipeline(){
  let block=0
  return async (samples,{language})=>{
    if(language==='fr') await new Promise(()=>{})
    if(language==='it') return {chunks:[{text:'Nada',timestamp:[2,3]}]}
    if(block++) return {chunks:[]}
    return {chunks:[
      ['Intro',.1],['sigue',.85],['corazon',2.5],
      ['Quedate',4.2],['mucho',5],['poco',6],['mal',7],
      ['tal',9.1],['vez',9.7],['Sigue',12.2],['corazom',14]
    ].map(([text,t])=>({text,timestamp:[t,t+.45]}))}
  }
}
"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--mute-audio'])
    context = browser.new_context(viewport={'width': 390, 'height': 844})
    context.set_default_timeout(8000)
    page = context.new_page()
    errors, urls = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))

    def serve(route):
        url = route.request.url
        urls.append(url)
        assert route.request.method == 'GET'
        if url.endswith('/dist/transformers.min.js'):
            route.fulfill(content_type='text/javascript', headers={'Access-Control-Allow-Origin':'*'}, body=runtime)
        elif 'lrclib.net/api/v2/search?' in url:
            route.fulfill(json=[dict(id=96, trackName='Prueba', artistName='Voz', duration=72, hasSyncedLyrics=True)])
        elif url.endswith('/get/96'):
            route.fulfill(json=dict(id=96, syncedLyrics=source))
        else:
            route.abort()

    context.route('https://**/*', serve)
    page.goto('http://127.0.0.1:3000/#studio')
    page.wait_for_selector('.current')
    page.click('#upload')
    demo = dict(name='Voz - Prueba.mp3', mimeType='audio/mpeg', buffer=Path('music/medianoche.mp3').read_bytes())
    page.set_input_files('#file', demo)
    expect(page.locator('#lyrics')).to_have_value(source)
    assert not any('transformers' in u for u in urls)
    page.click('#syncLyrics')
    page.select_option('#aiLanguage','fr')
    page.click('#generateLyrics')
    expect(page.locator('#aiStatus')).to_contain_text('Reconociendo')
    page.click('#stopAI')
    page.select_option('#aiLanguage','it')
    page.click('#generateLyrics')
    expect(page.locator('#error')).to_contain_text('coincidencias')
    page.click('#regularMode')
    assert page.input_value('#lyrics') == source

    def sync():
        page.click('#syncLyrics')
        page.select_option('#aiLanguage','es')
        page.click('#generateLyrics')
        expect(page.locator('#syncReview')).to_be_visible()

    sync()
    expect(page.locator('#aiLines textarea')).to_have_count(0)
    expect(page.locator('#aiLines [data-match=original]')).to_have_count(2)
    expect(page.locator('#aiLines [data-match=estimated]')).to_have_count(2)
    expect(page.locator('#aiLines [data-match=near]')).to_have_count(1)
    expect(page.locator('#aiLines [data-match=review]')).to_have_count(2)
    page.click('#doubts')
    expect(page.locator('#aiLines .syncedLine:visible')).to_have_count(3)
    page.click('#doubts')
    page.locator('#aiLines button').first.click()
    page.wait_for_function("!$('aiAudio').paused")
    page.evaluate("$('aiAudio').pause(); $('aiAudio').currentTime=.6")
    page.click('#beforeSync')
    expect(page.locator('#aiCaption .playing')).to_have_text('¡Sigue,')
    page.click('#afterSync')
    expect(page.locator('#aiCaption .playing')).to_have_count(0)
    page.click('#discardLyrics')
    assert page.input_value('#lyrics') == source
    sync()
    page.click('#useLyrics')
    result = page.evaluate("parseLyrics($('lyrics').value).lines")
    assert [r[1] for r in result] == ['¡Sigue,  corazón!', 'Quédate un poco más', 'Tal vez', 'Sigue corazón', 'Sin coincidencias']
    assert result[0][2][:2] == [.85,2.5]
    assert result[1][2][0] == 4.2 and result[1][2][2] == 6
    assert result[2][2] == [9,10.25,11]
    assert result[3][2][:2] == [12.2,14]
    for i, row in enumerate(result):
        assert row[0] == row[2][0] and row[2] == sorted(set(row[2]))
        assert row[2][-1] <= (result[i+1][0] if i+1<len(result) else 72)
    page.click('#restoreLyrics')
    assert page.input_value('#lyrics') == source
    sync()
    page.click('#useLyrics')
    page.click('#add .primary')
    page.wait_for_function("tracks[index].local")
    page.reload()
    page.evaluate('studioLibrary.ready')
    assert page.evaluate('tracks.at(-1).originalLyrics') == source
    assert page.evaluate('tracks.at(-1).lines') == result
    assert page.evaluate('tracks.at(-1).catalogId') == 96
    page.click('#library')
    page.locator('#tracks .pick').last.click()
    page.wait_for_function("!audio.paused && !$('seek').disabled")
    page.click('#library')
    page.select_option('#tracks select','original')
    assert page.evaluate('tracks[index].playOriginal && !audio.paused')
    page.select_option('#tracks select','ai')
    assert page.evaluate('!tracks[index].playOriginal && !audio.paused')
    page.keyboard.press('Escape')
    page.click('#upload')
    page.uncheck('#autoLyrics')
    page.set_input_files('#file',demo)
    page.fill('#lyrics','[00:01]<00:01>Ya <00:02>está')
    expect(page.locator('#syncLyrics')).to_be_hidden()
    page.fill('#lyrics','Sigue corazón\nTal vez')
    sync()
    page.click('#useLyrics')
    assert page.evaluate("parseLyrics($('lyrics').value).lines.map(r=>r[1])") == ['Sigue corazón','Tal vez']
    page.click('#restoreLyrics')
    assert page.input_value('#lyrics') == 'Sigue corazón\nTal vez'

    # A session-only song can also be aligned without writing it to storage.
    page.uncheck('#remember')
    page.click('#add .primary')
    page.wait_for_function("tracks[index].plain")
    page.click('#library')
    page.click('#tracks .syncTrack')
    expect(page.locator('#file')).to_be_hidden()
    page.click('#generateLyrics')
    page.click('#useLyrics')
    expect(page.locator('#importer')).to_be_hidden()
    assert page.evaluate("tracks[index].originalLyrics") == 'Sigue corazón\nTal vez'
    assert page.evaluate("!tracks[index].plain && tracks[index].lines.every(line=>line[2])")
    page.reload()
    page.evaluate('studioLibrary.ready')
    assert page.evaluate("tracks.filter(t=>t.local).length") == 1

    # Import without AI, then reopen the saved recording after a fresh load.
    page.click('#upload')
    expect(page.locator('#file')).to_be_visible()
    page.set_input_files('#file', demo)
    expect(page.locator('#lyrics')).to_have_value(source)
    page.click('#add .primary')
    page.wait_for_function("tracks[index].local && !tracks[index].originalLyrics")
    key = page.evaluate("tracks[index].key")
    page.click('#directorToggle')
    page.click('#dirSuggest')
    page.click('#dirSave')
    expect(page.locator('#directorPanel')).to_be_hidden()
    sequence = page.evaluate('tracks[index].director')
    assert len(sequence['cuts']) == 5
    # Keep a second tab on the old entry while the first one saves new cues.
    other = context.new_page()
    other.on('pageerror', lambda e: errors.append(str(e)))
    other.goto('http://127.0.0.1:3000/#studio')
    other.click('#library')
    other.click('#tracks .syncTrack')
    other.click('#generateLyrics')
    expect(other.locator('#aiReview')).to_be_visible()
    page.bring_to_front()
    page.reload()
    page.evaluate('studioLibrary.ready')
    urls.clear()
    page.click('#library')
    expect(page.locator('#tracks .syncTrack')).to_have_count(1)
    page.locator('#tracks .pick').last.click()
    page.wait_for_function("!audio.paused && !$('seek').disabled")
    page.evaluate("audio.pause(); audio.currentTime=6")
    page.click('#library')
    page.click('#tracks .syncTrack')
    page.click('#generateLyrics')
    page.click('#discardLyrics')
    expect(page.locator('#list')).to_be_visible()
    assert page.evaluate("!tracks[index].originalLyrics && !tracks[index].lines[0][2]")
    page.click('#tracks .syncTrack')
    page.click('#generateLyrics')
    expect(page.locator('#useLyrics')).to_have_text('Guardar tiempos')
    page.click('#useLyrics')
    expect(page.locator('#importer')).to_be_hidden()
    expect(page.locator('#tracks .syncTrack')).to_have_count(0)
    assert page.evaluate("audio.paused && Math.abs(audio.currentTime-6)<.1")
    assert page.evaluate("tracks[index].lines") == result
    assert not any('lrclib.net' in u for u in urls)
    other.bring_to_front()
    other.click('#useLyrics')
    expect(other.locator('#error')).to_contain_text('otra pestaña')
    assert other.evaluate("!tracks.at(-1).originalLyrics")
    other.close()
    page.bring_to_front()
    page.reload()
    page.evaluate('studioLibrary.ready')
    assert page.evaluate("tracks.filter(t=>t.local).length") == 2
    assert page.evaluate("tracks.at(-1).key") == key
    assert page.evaluate("tracks.at(-1).director") == sequence
    assert page.evaluate("tracks.at(-1).catalogId") == 96
    assert page.evaluate("tracks.at(-1).file.size") == len(demo['buffer'])
    assert page.evaluate("tracks.at(-1).lines") == result
    assert page.evaluate("parseLyrics(tracks.at(-1).originalLyrics)") == page.evaluate("text=>parseLyrics(text)",source)
    assert not errors,errors
    browser.close()
    print('OK: texto, coros, marcas originales, cancelación, revisión, comparación y biblioteca')
