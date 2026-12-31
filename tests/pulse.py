"""Exercise the real Web Audio graph with isolated tones and silence."""
import io
import math
import os
import shutil
import wave
from array import array
from playwright.sync_api import expect, sync_playwright


def test_signal():
    data = io.BytesIO()
    rate = 44100
    with wave.open(data, 'wb') as wav:
        wav.setparams((1, 2, rate, 0, 'NONE', ''))
        for frequency in (80, 750, 5500, 0, 80):
            samples = array('h', (int(9000 * math.sin(math.tau * frequency * i / rate))
                                  for i in range(rate * 2)))
            wav.writeframes(samples.tobytes())
    return dict(name='Frecuencias.wav', mimeType='audio/wav', buffer=data.getvalue())


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'), args=['--mute-audio'])
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(os.environ.get('LYRICODE_URL', 'http://127.0.0.1:3000/') + '#studio')
    page.wait_for_selector('.current')
    page.click('#pulse summary')
    expect(page.get_by_role('button', name='Medio', exact=True)).to_have_attribute('aria-pressed', 'true')
    for width, height in [(320, 568), (640, 320), (640, 360), (1200, 760)]:
        page.set_viewport_size(dict(width=width, height=height))
        assert page.evaluate("""()=>{
            const panel = document.querySelector('.pulsePanel')
            const box = panel.getBoundingClientRect()
            const main = document.querySelector('main').getBoundingClientRect()
            return panel.scrollHeight<=panel.clientHeight && document.body.scrollWidth<=innerWidth && box.bottom<=main.bottom &&
                box.left>=main.left && box.right<=main.right
        }""")
    page.keyboard.press('Escape')
    page.click('#play')
    page.wait_for_function('studioPulse.levels.beat>0')
    page.wait_for_function("parseFloat(document.querySelector('main .current .value').style.getPropertyValue('--spark'))>0")
    page.click('#play')
    page.wait_for_function('audio.paused && studioPulse.levels.strike===-1')
    page.click('#upload')
    page.uncheck('#autoLyrics')
    page.set_input_files('#file', test_signal())
    page.fill('#lyrics', '[00:00]<00:00>Hola <00:04>mundo<00:09>')
    page.click('#add .primary')
    page.wait_for_function('tracks[index].local && !$("seek").disabled')
    page.click('#play')
    for i, band in enumerate(('bass', 'mid', 'high')):
        # Allow the previous band to fade after each abrupt change of tone.
        page.wait_for_function('t=>audio.currentTime>t', arg=2*i+.65)
        levels = page.evaluate('studioPulse.levels')
        assert levels[band]>.55, levels
        assert all(levels[other] < .1 for other in ('bass', 'mid', 'high') if other != band), levels
    page.wait_for_function('audio.currentTime>7 && studioPulse.levels.high<.01')
    assert page.evaluate('studioPulse.levels.bass<.01 && studioPulse.levels.mid<.01')
    page.wait_for_function('studioPulse.levels.strike>7.9 && studioPulse.levels.bass>.35')
    page.evaluate("audio.currentTime=1")
    page.wait_for_function('!audio.seeking && audio.currentTime<2 && studioPulse.levels.bass>.4')
    assert page.evaluate('studioPulse.levels.strike<2')
    page.click('#pulse summary')

    def mode(name):
        page.locator('#pulseModes button', has_text=name).click()

    mode('Apagado')
    assert page.evaluate('!audio.paused && studioPulse.levels.bass===0')
    mode('Suave')
    page.wait_for_function('studioPulse.levels.bass>.1 || studioPulse.levels.mid>.1')
    assert page.evaluate('studioPulse.levels.bass<=.38 && studioPulse.levels.mid<=.38')
    mode('Fuerte')
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('#pulseStatus')).to_contain_text('movimiento reducido')
    assert page.evaluate('!audio.paused && studioPulse.levels.mid===0 && studioPulse.levels.beat===0')
    page.emulate_media(reduced_motion='no-preference')
    page.wait_for_function('Math.max(studioPulse.levels.bass,studioPulse.levels.mid,studioPulse.levels.high)>.8')
    page.reload()
    page.click('#pulse summary')
    expect(page.locator('#pulseModes [aria-pressed=true]')).to_have_text('Fuerte')
    page.click('#play')
    page.wait_for_function('studioPulse.levels.mid>.1')
    for theme in ('compact', 'spiral', 'rock', 'rap', 'jazz', 'tinta', 'linea7', 'umbral', 'fotograma', 'code'):
        page.evaluate('theme=>lyricThemes.select(theme)', theme)
        page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))')
        assert page.evaluate('!audio.paused && studioPulse.levels.mid>0')
    page.add_init_script('window.AudioContext=undefined')
    page.reload()
    page.click('#play')
    page.wait_for_function('!audio.paused && audio.currentTime>34.2')
    assert page.evaluate('studioPulse.levels.beat===0')
    assert not errors, errors
    browser.close()
    print('OK: bandas, silencio, golpes, pausa, saltos, intensidad, accesibilidad y temas')
