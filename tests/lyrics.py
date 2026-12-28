"""Exercise automatic import with synthetic lyrics and local demo audio."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page(viewport={'width': 390, 'height': 844})
    page.set_default_timeout(5000)
    errors, requests, delayed = [], [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:3000/#studio')
    page.wait_for_selector('.current')
    duration = page.evaluate('audio.duration')

    def serve(route):
        url = route.request.url
        requests.append(url)
        assert route.request.method == 'GET'
        if 'search?' in url:
            route.fulfill(json=[dict(id=i, trackName='Prueba', artistName='Artista '+str(i),
                                     duration=duration, hasSyncedLyrics=True) for i in (1, 2)])
        elif url.endswith('/1'):
            delayed.append(route)
        elif url.endswith('/2'):
            route.fulfill(json=dict(id=2, plainLyrics='Primera línea\nOtra línea'))
        elif url.endswith('/3036309'):
            route.fulfill(json=dict(id=3036309, syncedLyrics='[00:01.00] Una luz\n[00:09.00] Fin',
                                    hasWordSync=True, lyricsfile='''lines:
- text: Una luz
  start_ms: 1000
  end_ms: 4000
  words:
  - text: Una
    start_ms: 1000
  - text: luz
    start_ms: 2700'''))
        else:
            route.fulfill(status=404)

    page.route('https://lrclib.net/**', serve)
    demo = dict(name='2-17. Prueba.mp3', mimeType='audio/mpeg', buffer=Path('music/medianoche.mp3').read_bytes())
    page.click('#upload')
    page.set_input_files('#file', demo)
    expect(page.locator('#editions')).to_be_visible()
    assert requests[0].endswith('track_name=Prueba')
    assert not page.input_value('#lyrics')
    page.select_option('#editions', '2')
    expect(page.locator('#lookupStatus')).to_contain_text('Texto sin tiempos')
    assert 'Otra línea' in page.input_value('#lyrics')
    with page.expect_request('**/get/1'):
        page.select_option('#editions', '1')
    page.fill('#lyrics', 'Texto propio')
    delayed.pop().fulfill(json=dict(id=1, plainLyrics='Respuesta tardía'))
    page.wait_for_timeout(100)
    assert page.input_value('#lyrics') == 'Texto propio'
    page.keyboard.press('Escape')

    page.click('#back')
    records = page.locator('.openRecord')
    records.first.click()
    page.click('#importDetail')
    page.set_input_files('#file', demo)
    expect(page.locator('#lookupStatus')).to_contain_text('Por palabra')
    assert '<0:02.700>' in page.input_value('#lyrics')
    page.click('#add .primary')
    expect(page.locator('#song')).to_have_text('Heaven')
    page.wait_for_function("!$('seek').disabled")
    page.evaluate('audio.currentTime=2.6')
    expect(page.locator('.current')).not_to_contain_text('luz')
    page.click('#back')
    records.nth(1).click()
    page.click('#importDetail')
    page.set_input_files('#file', demo)
    expect(page.locator('#lookupStatus')).to_contain_text('404')
    page.fill('#lyrics', 'Manual')
    page.click('#add .primary')
    expect(page.locator('#song')).to_have_text('Color Your Night')
    assert not errors, errors
    browser.close()
    print('OK: versiones, texto, edición manual, marcas por palabra y recuperación tras un error')
