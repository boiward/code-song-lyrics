"""Check the player options without contacting YouTube or sending local files."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(5000)
    errors, external = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def intercept(route):
        external.append(route.request.url)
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
    assert external == ["https://www.youtube-nocookie.com/embed/AbCde1234_-"]
    assert min(frame.bounding_box()[k] for k in ("height", "width")) >= 200
    page.keyboard.press("Escape")
    expect(frame).to_have_count(0)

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
    assert len(external) == 1
    assert not errors, errors
    browser.close()
    print("OK: vídeo simulado, vínculo con Studio, persistencia, eliminación y sesión temporal")
