"""Run with Python Playwright and Chromium from the project root."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1366, "height": 768})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto("http://127.0.0.1:3000/#studio")
    page.wait_for_selector(".current")
    page.click("#play")
    page.wait_for_function("audio.currentTime > 34.5 && !audio.paused", timeout=5000)
    page.click("#play")
    assert page.evaluate("audio.paused")

    def seek(second):
        slider = page.locator("#seek")
        if slider.is_visible():
            slider.fill(str(second))
        else:
            page.evaluate("t => { audio.currentTime = t }", second)
        page.wait_for_function("!audio.seeking")

    seek(39)
    assert "Dos luces" in page.inner_text(".current")
    seek(4)
    assert "Se apaga la ciudad" in page.inner_text(".current")
    assert "Dos luces" not in page.inner_text("#code")
    page.click("#larger")
    assert page.inner_text("#zoom") == "110%"
    page.click("#focusMode")
    assert not page.is_visible(".player")
    page.keyboard.press("Escape")
    assert page.is_visible(".player")
    page.click("#next")
    page.wait_for_function("!audio.paused && audio.duration < 61")
    assert page.inner_text("#song") == "Órbita"
    page.click("#play")
    page.set_viewport_size({"width": 390, "height": 844})
    page.click("#library")
    page.locator("#tracks .pick").first.click()
    page.wait_for_function("audio.duration > 70 && !audio.paused")
    page.click("#play")
    page.keyboard.press("f")
    assert not page.is_visible(".player")
    seek(18.9)
    assert page.inner_text(".current .fn").startswith("Qué")
    before = page.locator("#code").evaluate("el => el.style.transform")
    seek(21.8)
    assert page.inner_text(".current .value") == "Quédate(un poco más);"
    assert page.locator("#code").evaluate("el => el.style.transform") != before
    assert page.locator(".current .value").bounding_box()["x"] < 100
    seek(18.9)
    assert page.locator("#code").evaluate("el => el.style.transform") == before
    page.emulate_media(reduced_motion="reduce")
    page.wait_for_function("document.querySelector('.current .value').textContent.includes('más')")
    assert "scale" not in page.locator("#code").evaluate("el => el.style.transform")
    page.emulate_media(reduced_motion="no-preference")
    page.mouse.click(120,730)
    assert page.is_visible(".player")
    page.click("#upload")
    page.uncheck("#autoLyrics")
    page.set_input_files("#file", Path("music/orbita.mp3"))
    page.fill("#lyrics", "[01:40.00] Fuera de tiempo")
    page.click("#add .primary")
    page.wait_for_selector("#error:not(:empty)")
    page.set_input_files("#lrc", {
        "name": "letra.lrc", "mimeType": "text/plain",
        "buffer": b"[00:02.00] Hola\n[00:06.00] <img>\n[00:10.00] Fin"
    })
    page.wait_for_function("document.querySelector('#lyrics').value.includes('Hola')")
    page.click("#add .primary")
    page.wait_for_function("document.querySelector('#artist').textContent === 'Local' && !document.querySelector('#seek').disabled")
    page.evaluate("""() => {
      const {lines} = parseLyrics('[00:01.00]<00:01.00>Uno <00:02.00>dos<00:02.50>')
      buildCode({title:'Prueba',lines})
      renderCode(1.95)
    }""")
    assert "dos" not in page.inner_text(".current")
    page.evaluate("renderCode(2.6)")
    assert "Uno dos" in page.inner_text(".current")
    page.evaluate("buildCode(tracks[index])")
    seek(5.8)
    assert "Hola" in page.inner_text(".current")
    seek(9.9)
    assert "<img>" in page.inner_text(".current")
    assert not page.query_selector("#code img")
    page.click("#upload")
    page.uncheck("#autoLyrics")
    page.set_input_files("#file", Path("music/medianoche.mp3"))
    page.fill("#lyrics", "Primera\nSegunda")
    page.click("#add .primary")
    page.wait_for_function("audio.duration > 70 && !document.querySelector('#seek').disabled")
    seek(45)
    assert "Segunda" in page.inner_text(".current")
    page.click("#library")
    assert page.locator("#tracks .pick").count() == 4
    page.locator("#tracks .pick").first.click()
    page.wait_for_function("!audio.paused && audio.currentTime > 0")
    assert page.inner_text("#song") == "Medianoche"
    assert page.evaluate("document.body.scrollWidth <= innerWidth")
    assert not errors, errors
    browser.close()
    print("OK: reproducción, salto, zoom, enfoque, biblioteca, importación LRC y TXT")
