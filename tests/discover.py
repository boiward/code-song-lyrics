"""Deterministic Discover browser checks with an optional live LRCLIB check."""
import shutil
import sys
from playwright.sync_api import sync_playwright

URL = 'http://127.0.0.1:3000/'
api = 'https://lrclib.net/api/v2/search?*'
songs = [
    dict(id=101, trackName='Test', artistName='Test Artist', albumName='A',
         duration=180, hasWordSync=True, hasSyncedLyrics=True),
    dict(id=102, trackName='Test', artistName='Test Artist', albumName='B',
         duration=261, hasSyncedLyrics=True),
    dict(id=103, trackName='<svg onload=alert()>', artistName='Extra', hasPlainLyrics=True)
]


def fixture(route):
    assert 'Lyricode' in route.request.headers['lrclib-client']
    url = route.request.url
    if 'limit' in url:
        route.fulfill(status=429, headers={'Retry-After': '90', 'Access-Control-Expose-Headers':'Retry-After'})
    elif 'offline' in url:
        route.abort()
    else:
        route.fulfill(json=[] if 'empty' in url else songs)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=shutil.which('chromium'))
    page = browser.new_page()
    page.set_default_timeout(7000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(URL)
    page.wait_for_selector('.record')
    assert page.locator('.like').count() == 6
    page.locator('.like').first.click()
    # Wait for IndexedDB to commit before tearing down the page on reload.
    page.evaluate("""() => new Promise((resolve,reject)=>{
        const open = indexedDB.open('lyricode')
        open.onerror = ()=>reject(open.error)
        open.onsuccess = ()=>{
            const db = open.result
            const count = db.transaction('favorites').objectStore('favorites').count()
            count.onerror = ()=>reject(count.error)
            count.onsuccess = ()=>{
                db.close()
                if(count.result===1) resolve()
                else reject(Error('No se guardó el favorito'))
            }
        }
    })""")
    page.reload()
    page.wait_for_selector('.like[aria-pressed=true]')
    page.click('a[href="#favoritos"]')
    page.wait_for_selector('#tabs a[href="#favoritos"][aria-current]')
    assert page.locator('.record').count() == 1
    page.click('.openRecord')
    assert page.inner_text('#titleDetail') == 'Heaven'
    assert '3:00' in page.inner_text('#byline')
    page.click('#likeDetail')
    page.keyboard.press('Escape')
    assert page.is_visible('#empty')
    page.click('#empty button')
    page.wait_for_selector('.record')

    def search(text):
        page.fill('#query', text)
        page.press('#query','Enter')
        page.wait_for_function("document.querySelector('#info').innerText.includes('«'+document.querySelector('#query').value+'»')")

    if '--live' in sys.argv:
        for title in ['Heaven Persona 4', 'Color Your Night', 'Beneath the Mask Lyn']:
            search(title)
            info = page.inner_text('#info')
            assert 'para «'+title+'»' in info, info
            assert 0 < page.locator('.record').count() <= 20
            print(info)
            page.wait_for_timeout(550)

    page.route(api, fixture)
    page.fill('#query','Test')
    page.press('#query','Enter')
    page.wait_for_function("document.querySelector('#info').innerText.includes('3 de 3')")
    assert not page.locator('.metadata svg').count()
    page.select_option('#sync','line')
    assert page.locator('.record').count() == 1
    assert page.inner_text('.record time') == '4:21'
    page.click('#grid')
    page.click('.openRecord')
    page.click('#otherVersions')
    page.wait_for_function("document.querySelector('#query').value === 'Test Test Artist'")
    page.wait_for_selector('.record')
    page.click('#rows')
    for width in [320,390,768,1024,1366]:
        page.set_viewport_size(dict(width=width,height=800))
        assert page.evaluate("document.body.scrollWidth <= innerWidth"),width
    page.goto(URL+'#discover?q=empty')
    page.wait_for_selector('#empty')
    assert 'Sin resultados' in page.inner_text('#empty')
    page.goto(URL+'#discover?q=offline')
    page.wait_for_selector('#empty:has-text("Reintentar")')
    page.goto(URL+'#discover?q=limit')
    page.wait_for_function("document.querySelector('#info').innerText.includes('90 s')")
    page.click('a[href="#discover"]')
    page.wait_for_selector('.record')
    page.locator('.openRecord').first.click()
    page.click('#importDetail')
    page.wait_for_selector('#importer[open]')
    page.keyboard.press('Escape')
    page.wait_for_selector('.current')
    page.click('#back')
    page.wait_for_selector('#hero')
    assert page.evaluate('audio.paused')
    assert not errors, errors
    browser.close()
    print('OK: favoritos, búsqueda, filtros, errores, fichas y acceso a Studio')
