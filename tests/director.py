"""Run Director against Studio, its demo and an isolated local library."""
import io
import os
import shutil
import wave
from playwright.sync_api import sync_playwright, expect

url = os.environ.get('LYRICODE_URL', 'http://127.0.0.1:3000/') + '#studio'


def recording():
    data = io.BytesIO()
    with wave.open(data, 'wb') as wav:
        wav.setparams((1, 2, 16000, 0, 'NONE', ''))
        wav.writeframes(bytes(2 * 16000 * 12))
    return dict(name='Prueba.wav', mimeType='audio/wav', buffer=data.getvalue())


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--mute-audio'])
    page = browser.new_page(viewport={'width': 1200, 'height': 740})
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    main = page.locator('main')
    cuts = page.locator('#dirSegments button')

    def seek(t):
        page.evaluate('t=>audio.currentTime=t', t)
        page.wait_for_function('!audio.seeking')

    def theme(name):
        expect(main).to_have_attribute('data-theme', name)

    def add(name):
        page.click('#dirAdd')
        page.click('#studioThemesMenu [data-style='+name+']')

    page.goto(url+'?demo=director')
    page.wait_for_selector('main .current')
    page.click('#directorToggle')
    expect(cuts).to_have_count(5)
    for w,h in [(320,568),(390,844),(530,740),(640,320),(810,600),(1200,740)]:
        page.set_viewport_size(dict(width=w,height=h))
        assert page.evaluate("""()=>{
            const panel=$('directorPanel')
            return panel.scrollWidth<=panel.clientWidth && document.body.scrollWidth<=innerWidth &&
                $('scene').clientHeight>50 && panel.scrollHeight<=panel.clientHeight
        }"""), (w,h)
    for t,name in [(55,'fotograma'),(36,'compact'),(30,'spiral'),(9,'tinta'),(2,'code')]:
        seek(t)
        theme(name)
    page.click('#dirCancel')
    seek(8.75)
    page.click('#play')
    theme('tinta')
    assert page.evaluate('!audio.paused && !localStorage.getItem("lyricode.theme")')
    page.click('#play')
    page.goto(url)
    page.reload()
    page.wait_for_selector('main .current')
    page.click('#studioThemes')
    page.click('#studioThemesMenu [data-style=jazz]')
    page.click('#directorToggle')
    expect(cuts).to_have_count(1)
    page.click('#dirSuggest')
    expect(cuts).to_have_count(5)
    page.click('#dirCancel')
    theme('jazz')
    page.click('#directorToggle')
    seek(15)
    add('rock')
    theme('rock')
    expect(page.locator('#dirTime')).to_have_value('0:15.00')
    page.fill('#dirTime','1:30')
    page.keyboard.press('Enter')
    expect(page.locator('#dirTime')).to_have_value('0:15.00')
    page.fill('#dirTime','0:16.25')
    page.keyboard.press('Enter')
    assert page.evaluate('Math.abs(audio.currentTime-16.25)<.01')
    handle = page.locator('.dirHandle').bounding_box()
    x,y = handle['x']+7,handle['y']+10
    page.mouse.move(x,y)
    page.mouse.down()
    page.mouse.move(x+45,y,steps=4)
    page.mouse.up()
    assert 17 < page.evaluate('audio.currentTime') < 22
    page.select_option('#dirTheme','umbral')
    theme('umbral')
    seek(33)
    page.click('#play')
    page.click('#dirAdd')
    mark = page.evaluate('audio.currentTime')
    page.wait_for_function('t=>audio.currentTime>t+.55',arg=mark)
    page.click('#studioThemesMenu [data-style=rap]')
    theme('rap')
    assert page.evaluate('!audio.paused')
    page.click('#play')
    page.click('#dirSave')
    expect(page.locator('#directorPanel')).to_be_hidden()
    assert page.evaluate('Math.abs(tracks[0].director.cuts[2].at-'+str(mark)+')<.4')
    assert page.evaluate("localStorage.getItem('lyricode.theme')") == 'jazz'
    page.reload()
    theme('rap')
    seek(25)
    theme('umbral')
    page.click('#next')
    theme('jazz')
    page.wait_for_function('!audio.paused && tracks[index]===tracks[1]')
    page.click('#play')
    page.click('#prev')
    page.wait_for_function('tracks[index]===tracks[0] && !audio.paused')
    page.click('#play')
    seek(26)
    theme('umbral')
    page.click('#directorToggle')
    page.click('#dirRemove')
    expect(cuts).to_have_count(2)
    page.click('#dirCancel')
    theme('umbral')
    page.click('#directorToggle')
    page.click('#dirEnabled')
    theme('jazz')
    page.click('#dirSave')
    page.reload()
    theme('jazz')
    page.click('#directorToggle')
    expect(cuts).to_have_count(3)
    page.click('#dirCancel')
    page.click('#upload')
    page.uncheck('#autoLyrics')
    demo = recording()
    page.set_input_files('#file',demo)
    page.fill('#lyrics','[00:00] Uno\n[00:04] Dos\n[00:08] Tres')
    page.click('#add .primary')
    page.wait_for_function('tracks[index].local && !$("directorToggle").disabled')
    page.click('#directorToggle')
    seek(4)
    add('compact')
    page.click('#dirSave')
    expect(page.locator('#directorPanel')).to_be_hidden()
    page.reload()
    page.click('#library')
    page.locator('#tracks .pick').last.click()
    page.wait_for_function('tracks[index].local && !audio.paused')
    page.click('#play')
    seek(5)
    theme('compact')
    assert page.evaluate('tracks.filter(t=>t.local).length') == 1
    assert page.evaluate('tracks[index].file.size') == len(demo['buffer'])
    assert page.evaluate('tracks[index].lines.map(l=>l[1])') == ['Uno','Dos','Tres']
    page.click('#studioThemes')
    page.click('#studioThemesMenu [data-style=code]')
    theme('code')
    page.click('#directorToggle')
    theme('compact')
    page.click('#dirCancel')
    theme('code')
    assert not errors, errors
    browser.close()
    print('OK: edición, cortes, reloj, guardado, cancelación y temas por canción')
