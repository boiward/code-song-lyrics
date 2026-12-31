"""Exercise local MP4 import with a test pattern and a single test tone."""
import base64
import os
from pathlib import Path
import shutil
import subprocess
import tempfile
from urllib.parse import parse_qs, urlparse

from playwright.sync_api import expect, sync_playwright

ffmpeg = os.environ.get("FFMPEG", "ffmpeg")


def run(*args):
    return subprocess.check_output([ffmpeg, "-loglevel", "error", *args])


def packets(path):
    return run("-i", path, "-map", "0:a:0", "-c", "copy", "-f", "adts", "-")


with tempfile.TemporaryDirectory() as tmp, sync_playwright() as playwright:
    clip = Path(tmp) / "prueba.MP4"
    silent = Path(tmp) / "sin-audio.mp4"
    run("-f", "lavfi", "-i", "testsrc2=size=640x360:rate=24",
        "-f", "lavfi", "-i", "sine=frequency=440:sample_rate=44100",
        "-t", "10", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac",
        "-metadata", "title=Horizonte", "-metadata", "artist=Prueba", clip)
    run("-i", clip, "-an", "-c:v", "copy", silent)

    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--mute-audio"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(8000)
    errors, requests = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def lookup(route):
        assert route.request.method == "GET"
        requests.append(route.request.url)
        if "search?" in route.request.url:
            route.fulfill(json=[dict(id=7, trackName="Horizonte", artistName="Prueba",
                                     duration=10, hasSyncedLyrics=True)])
        else:
            route.fulfill(json=dict(id=7, syncedLyrics="[00:00.00] Inicio\n[00:04.00] Siguiente"))

    page.route("https://**/*", lookup)
    page.goto(os.environ.get("LYRICODE_URL", "http://127.0.0.1:3000/") + "#studio")
    page.wait_for_selector(".current")
    page.click("#studioThemes")
    page.click('main [data-style="compact"]')
    page.click("#upload")
    assert "video/mp4" in page.get_attribute("#file", "accept")
    page.set_input_files("#file", silent)
    expect(page.locator("#error")).to_contain_text("no tiene pista de audio")
    assert not requests
    page.set_input_files("#file", clip)
    expect(page.locator("#lookupStatus")).to_contain_text("Por línea")
    assert parse_qs(urlparse(requests[0]).query) == {"track_name":["Horizonte"], "artist_name":["Prueba"]}
    expect(page.locator("#audioOnly")).to_be_checked()
    page.click("#add .primary")
    expect(page.locator("#song")).to_have_text("Horizonte")
    page.wait_for_function("tracks[index].peaks?.some(v=>v>.25)")
    assert not page.locator("video").count()
    page.click("#play")
    page.wait_for_function("!audio.paused && audio.currentTime>.15")
    page.wait_for_function("studioPulse.levels.mid>.45")
    page.evaluate("audio.currentTime=5")
    expect(page.locator("main .compactSquare .now")).to_have_text("SIGUIENTE")

    page.reload()
    page.click("#library")
    songs = page.locator("#tracks .pick")
    expect(songs.last).to_contain_text("M4A")
    songs.last.click()
    page.wait_for_function("!audio.paused && Math.abs(audio.duration-10)<.1")
    uri = page.evaluate("""async()=>{
        const file=await fetch(tracks[index].src).then(r=>r.blob())
        const reader=new FileReader()
        return new Promise(resolve=>{
            reader.onload=()=>resolve(reader.result)
            reader.readAsDataURL(file)
        })
    }""")
    assert uri.startswith("data:audio/mp4;base64,")
    audio = Path(tmp) / "audio.m4a"
    audio.write_bytes(base64.b64decode(uri.split(",")[1]))
    assert audio.stat().st_size < clip.stat().st_size
    assert packets(clip) == packets(audio)
    assert run("-i", audio, "-map", "0:v?", "-map", "0:a", "-c", "copy",
               "-f", "streamhash", "-").count(b"SHA256") == 1

    # A failed extraction must never silently persist the full video.
    page.click("#upload")
    page.uncheck("#autoLyrics")
    page.set_input_files("#file", clip)
    page.fill("#lyrics", "Prueba de error")
    page.evaluate("()=>{localMP4.extract=async()=>{throw Error('test')}}")
    page.click("#add .primary")
    expect(page.locator("#error")).to_contain_text("No se pudo guardar solo el audio")
    expect(page.locator("#audioOnly")).to_be_enabled()
    page.keyboard.press("Escape")
    page.reload()
    page.click("#library")
    expect(songs).to_have_count(3)
    page.keyboard.press("Escape")

    for save in (True, False):
        page.click("#upload")
        page.uncheck("#autoLyrics")
        page.set_input_files("#file", clip)
        if save:
            page.uncheck("#audioOnly")
        else:
            page.uncheck("#remember")
            expect(page.locator("#mp4Storage")).to_be_hidden()
        page.fill("#lyrics", "Prueba directa")
        page.click("#add .primary")
        page.wait_for_function("tracks[index].mediaInfo?.startsWith('MP4') && !$('seek').disabled")
        assert page.evaluate("fetch(audio.src).then(r=>r.blob()).then(b=>b.size)") == clip.stat().st_size
        page.click("#play")
        page.wait_for_function("!audio.paused && audio.currentTime>.1")
        page.wait_for_function("studioPulse.levels.mid>.45")
        page.reload()
        page.click("#library")
        expect(songs).to_have_count(4)
        expect(songs.last).to_contain_text("MP4")
        page.keyboard.press("Escape")

    assert len(requests) == 2
    assert not errors, errors
    print("OK: MP4 directo, sesión, letras, vídeo sin audio y M4A sin recodificar",
          clip.stat().st_size, "->", audio.stat().st_size)
    browser.close()
