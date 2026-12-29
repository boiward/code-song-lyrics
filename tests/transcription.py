"""Exercise real audio decoding and the worker with a deterministic model stub."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright, expect

runtime = """
export const env = {backends:{onnx:{wasm:{}}}}
export async function pipeline(task,name,options) {
  options.progress_callback({status:'progress',file:'test',loaded:1200000})
  let chunk=0
  return async (audio, settings)=>{
    if(settings.return_timestamps!=='word' || audio.length>30*16000) throw Error()
    if(settings.language==='fr') await new Promise(()=>{})
    if(settings.language==='it') throw Error()
    if(settings.language==='de') return {chunks:[]}
    return {chunks:[
      {text:' Fuera',timestamp:chunk?[1,2]:[24,25]},
      {text:' Una',timestamp:[3,3.4]},
      {text:' prueba.',timestamp:[3.4,4]},
      {text:' Parte '+(++chunk),timestamp:[5,6]}
    ]}
  }
}
"""

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"), args=["--mute-audio"])
    page = browser.new_page(viewport={"width": 390, "height": 844})
    page.set_default_timeout(8000)
    errors, requests = [], []
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def serve(route):
        request = route.request
        requests.append(request.url)
        if request.method == "GET" and request.url.endswith("/dist/transformers.min.js"):
            route.fulfill(content_type="text/javascript", headers={"Access-Control-Allow-Origin": "*"}, body=runtime)
        else:
            route.abort()

    page.route("https://**/*", serve)
    page.goto("http://127.0.0.1:3000/#studio")
    page.wait_for_selector(".current")
    page.click("#upload")
    page.click("#aiMode")
    expect(page.locator("#generateLyrics")).to_be_disabled()
    page.set_input_files("#file", Path("music/medianoche.mp3"))
    assert not requests

    def start(language):
        page.select_option("#aiLanguage", language)
        page.click("#generateLyrics")

    start("fr")
    expect(page.locator("#aiStatus")).to_contain_text("Reconociendo")
    page.click("#stopAI")
    expect(page.locator("#aiStatus")).to_contain_text("cancelada")
    start("it")
    expect(page.locator("#error")).to_contain_text("transcribir")
    start("de")
    expect(page.locator("#error")).to_contain_text("No se detectaron")
    start("es")
    lines = page.locator("#aiLines textarea")
    expect(lines).to_have_count(6)
    expect(lines.first).to_have_value("Una prueba.")
    page.locator("#aiLines button").nth(2).click()
    page.wait_for_function("!$('aiAudio').paused && $('aiAudio').currentTime>=24")
    page.evaluate("$('aiAudio').pause(); $('aiAudio').currentTime=24.6")
    expect(page.locator("#aiCaption .playing")).to_have_text("prueba.")
    lines.first.fill("Otra frase.")
    lines.nth(1).fill("Una frase extra")
    lines.last.fill("")
    page.click("#useLyrics")
    assert page.evaluate("$('aiAudio').paused && !$('aiAudio').hasAttribute('src')")
    assert page.evaluate("""()=>{
      const {lines}=parseLyrics($('lyrics').value)
      return lines.length===5 && lines[0][2].join(',')==='3,3.4,4' &&
        lines[1][2].length===4 && lines[2][0]===24 && lines[4][0]===48 &&
        lines.every(line=>line[2] && !line[1].includes('Fuera'))
    }""")
    page.click("#add .primary")
    page.wait_for_function("tracks[index].local && !$('seek').disabled")
    assert page.evaluate("tracks[index].lines[0][1]==='Otra frase.'")
    page.reload()
    page.click("#library")
    expect(page.locator("#tracks .pick").last).to_contain_text("Guardada")
    page.keyboard.press("Escape")
    page.click("#upload")
    page.click("#aiMode")
    page.set_input_files("#file", Path("music/orbita.mp3"))
    start("fr")
    expect(page.locator("#aiStatus")).to_contain_text("Reconociendo")
    page.set_input_files("#file", Path("music/medianoche.mp3"))
    expect(page.locator("#generateLyrics")).to_be_enabled()
    start("fr")
    expect(page.locator("#aiStatus")).to_contain_text("Reconociendo")
    page.keyboard.press("Escape")
    page.click("#upload")
    expect(page.locator("#aiPanel")).to_be_hidden()
    expect(page.locator("#autoLyrics")).to_be_checked()
    assert not page.input_value("#lyrics")
    assert requests and all(url.endswith("/dist/transformers.min.js") for url in requests)
    assert not errors, errors
    browser.close()
    print("OK: IA local, cancelación, errores, tiempos, revisión y persistencia")
