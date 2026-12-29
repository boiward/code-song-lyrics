"""Check the player options without contacting YouTube or sending local files."""
import shutil
from pathlib import Path
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(5000)
    errors, external = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def intercept(route):
        external.append(route.request.url)
        if route.request.url == "https://www.youtube.com/iframe_api":
            route.fulfill(content_type="text/javascript", body="""
                window.videoTime = 0
                window.YT = { Player: class {
                  constructor(frame, options) {
                    window.mockError = options.events.onError
                    setTimeout(()=>options.events.onReady({target:this}),10)
                  }
                  getCurrentTime() { return window.videoTime }
                  getDuration() { return 180 }
                  destroy() { window.destroyed = true }
                }}
                window.onYouTubeIframeAPIReady()
            """)
        elif route.request.url == "https://lrclib.net/api/get/3036309":
            route.fulfill(json={"id":3036309, "syncedLyrics":
                "[00:00.00] En la estación\n[00:05.00] Viaja la ciudad\n[00:10.00] Despierta el sol\n"
                "[00:15.00] En el horizonte\n[00:20.00] Tú"})
        else:
            route.fulfill(content_type="text/html; charset=utf-8", body="<p>Vídeo de prueba</p>")

    page.route("https://**/*", intercept)
    page.goto("http://127.0.0.1:3000/")
    featured = page.locator(".openRecord").first
    featured.click()
    page.click("#showVideo")
    page.fill("#videoUrl", "https://youtube.com.example.org/watch?v=AbCde1234_-")
    page.click("#videoLink button")
    expect(page.locator("#videoError")).not_to_be_empty()
    assert not external
    page.fill("#videoUrl", "https://youtu.be/AbCde1234_-?si=ignored")
    page.click("#videoLink button")
    frame = page.locator("#embed iframe")
    expect(page.frame_locator("#embed iframe").locator("p")).to_have_text("Vídeo de prueba")
    src = urlparse(frame.get_attribute("src"))
    assert src.netloc == "www.youtube-nocookie.com" and src.path == "/embed/AbCde1234_-"
    assert parse_qs(src.query) == {"enablejsapi":["1"], "playsinline":["1"], "origin":["http://127.0.0.1:3000"]}
    expect(page.locator("#videoStatus")).to_contain_text("Pulsa")
    expect(page.locator("#syncType")).to_contain_text("Por línea")
    line = page.locator("#videoCode .current")
    page.evaluate("videoTime = 9.8")
    expect(line).to_contain_text("Viaja")
    paused = line.inner_text()
    page.wait_for_timeout(100)
    assert line.inner_text() == paused
    page.evaluate("videoTime = 4.8")
    expect(line).to_contain_text("estación")
    page.click("#earlier")
    expect(page.locator("#videoPosition")).to_contain_text("Ln 2")
    page.click("#offset")
    expect(page.locator("#videoPosition")).to_contain_text("Ln 1")
    for width, height in [(320,568),(390,844),(844,390),(1366,768)]:
        page.set_viewport_size(dict(width=width,height=height))
        box = frame.bounding_box()
        assert box["width"] >= 200 and box["height"] >= 200
        area = page.locator("#videoCode").locator("..").bounding_box()
        assert area["height"] > 80
        assert box["x"]+box["width"] <= area["x"] or box["y"]+box["height"] <= area["y"]
        assert page.locator("#cinema").evaluate("el=>el.scrollWidth<=el.clientWidth")
    page.set_viewport_size(dict(width=390,height=844))
    page.click("#videoThemes")
    page.click('#videoThemesMenu [data-style="spiral"]')
    expect(page.locator("#cinema .spiralEdge")).to_have_count(1)
    page.evaluate("videoTime = 9.6")
    expect(page.locator("#cinema .spiralEdge")).to_have_count(2)
    page.click("#videoThemes")
    page.click('#videoThemesMenu [data-style="compact"]')
    expect(page.locator("#cinema .compactSquare .past > g")).to_have_count(1)
    expect(page.locator("#cinema .compactSquare .now")).to_contain_text("CIUDAD")
    page.evaluate("videoTime = 21")
    short = page.locator("#cinema .compactSquare .now")
    expect(short).to_have_text("TÚ")
    assert short.evaluate("el=>Math.abs(el.getScreenCTM().a/el.getScreenCTM().d-1)<.01")
    page.evaluate("videoTime = 9.6")
    expect(short).to_have_text("CIUDAD")
    page.click("#videoThemes")
    page.click('#videoThemesMenu [data-style="jazz"]')
    expect(page.locator("#cinema .stanza")).to_contain_text("Viaja")
    expect(frame).to_be_visible()
    for theme in ("tinta", "linea7", "umbral", "fotograma"):
        page.click("#videoThemes")
        page.click(f'#videoThemesMenu [data-style="{theme}"]')
        scene = page.locator("#cinema .poster canvas")
        expect(scene).to_have_attribute("data-word", "ciudad")
        page.click("#earlier")
        expect(scene).to_have_attribute("aria-label", "Despierta el sol")
        page.click("#offset")
        expect(scene).to_have_attribute("aria-label", "Viaja la ciudad")
        expect(frame).to_be_visible()
    page.click("#videoThemes")
    page.click('#videoThemesMenu [data-style="code"]')
    page.evaluate("window.mockError()")
    expect(page.locator("#videoStatus")).to_contain_text("No se pudo")
    assert min(frame.bounding_box()[k] for k in ("height", "width")) >= 200
    page.keyboard.press("Escape")
    expect(frame).to_have_count(0)
    assert page.evaluate("window.destroyed")

    featured.click()
    page.click("#importDetail")
    expect(page.locator("#importContext")).to_contain_text("Heaven")
    expect(page.locator("#remember")).to_be_checked()
    page.uncheck("#autoLyrics")
    page.set_input_files("#file", Path("music/medianoche.mp3"))
    page.fill("#lyrics", "[00:00.00] Mi prueba\n[00:06.00] Segundo verso")
    page.click("#add .primary")
    expect(page.locator("#song")).to_have_text("Heaven")
    page.reload()
    page.click("#library")
    songs = page.locator("#tracks .pick")
    expect(songs).to_have_count(3)
    expect(songs.last).to_contain_text("Guardada")
    page.keyboard.press("Escape")
    page.click("#back")
    featured.click()
    expect(page.locator("#importDetail")).to_have_text("Reproducir en Studio")
    page.click("#importDetail")
    expect(page.locator("#song")).to_have_text("Heaven")
    page.wait_for_function("!audio.paused && audio.currentTime > 0")
    page.evaluate("audio.currentTime = 5.9")
    expect(page.locator(".current")).to_contain_text("Mi prueba")
    page.click("#library")
    page.on("dialog", lambda dialog: dialog.accept())
    page.click("#tracks .remove")
    expect(songs).to_have_count(2)
    page.keyboard.press("Escape")

    page.click("#upload")
    page.uncheck("#remember")
    page.uncheck("#autoLyrics")
    page.set_input_files("#file", Path("music/orbita.mp3"))
    page.fill("#lyrics", "Prueba temporal")
    page.click("#add .primary")
    page.click("#library")
    expect(songs.last).to_contain_text("Sesión")
    page.reload()
    page.click("#library")
    expect(songs).to_have_count(2)
    assert len(external) == 3
    assert not errors, errors
    browser.close()
    print("OK: vídeo simulado, vínculo con Studio, persistencia, eliminación y sesión temporal")
