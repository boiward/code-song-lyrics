"""Verify theme changes, independent cues and quarter turns on the local demo."""
import shutil
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=shutil.which("chromium"))
    page = browser.new_page(viewport={"width": 1280, "height": 768})
    page.set_default_timeout(5000)
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto("http://127.0.0.1:3000/#studio")
    page.wait_for_selector(".current")
    clock = page.evaluate("audio.currentTime")

    def choose(theme):
        page.click("#studioThemes")
        page.click(f'#studioThemesMenu [data-style="{theme}"]')
        expect(page.locator("main")).to_have_attribute("data-theme", theme)
        page.evaluate("document.fonts.ready")

    for theme in ("rock", "rap", "jazz"):
        choose(theme)
        expect(page.locator("main .stanza")).to_have_text("Y no quiero volver", ignore_case=True)
        expect(page.locator("main .lit")).to_be_visible()
        assert not page.is_visible("#code")
        assert page.evaluate("audio.currentTime") == clock

    choose("spiral")
    page.reload()
    page.wait_for_selector("main .spiralEdge span")
    expect(page.locator("main .spiralEdge")).to_have_count(8)
    page.evaluate("document.fonts.ready")
    for width, height in [(1280, 720), (390, 844), (320, 568)]:
        page.set_viewport_size(dict(width=width, height=height))
        page.evaluate("renderCode(35.95)")
        assert page.locator("main .poster").evaluate("""stage => {
          const box = stage.getBoundingClientRect()
          return [...stage.querySelectorAll('.spiralEdge span')].every(edge=>{
            const r=edge.getBoundingClientRect()
            return r.left>=box.left && r.right<=box.right && r.top>=box.top && r.bottom<=box.bottom
          })
        }""")
        assert page.evaluate("document.body.scrollWidth<=innerWidth")

    def pose(t):
        return page.evaluate("""t=>{
          renderCode(t)
          return document.querySelector('main .spiralWorld').style.transform
        }""", t)

    assert "rotate(90deg)" in pose(36)
    mid = pose(36.36)
    assert mid != pose(37)
    assert "rotate(0deg)" in pose(37)
    assert pose(36.36) == mid
    page.emulate_media(reduced_motion="reduce")
    assert "rotate(0deg)" in pose(36.36)
    page.emulate_media(reduced_motion="no-preference")
    choose("compact")
    expect(page.locator("main .compactSquare")).to_be_visible()
    assert not page.locator("main .spiralEdge").count()

    def stack(t):
        return page.evaluate("""t=>{
          renderCode(t)
          return document.querySelector('main .compactSquare .past').getAttribute('transform')
        }""", t)

    assert "rotate(0)" in stack(36)
    turning = stack(36.31)
    assert "rotate(-90)" in stack(37)
    assert "rotate(-90)" not in turning and stack(36.31) == turning
    page.emulate_media(reduced_motion="reduce")
    assert "rotate(-90)" in stack(36.31)
    page.emulate_media(reduced_motion="no-preference")
    # ResizeObserver redraws from the audio clock, including while paused.
    page.evaluate("audio.currentTime = 39.95")
    page.wait_for_function("!audio.seeking")
    for width, height in [(320, 568), (1280, 720)]:
        page.set_viewport_size(dict(width=width, height=height))
        stack(39.95)
        expect(page.locator("main .compactSquare .past > g")).to_have_count(8)
        assert page.locator("main .compactSquare").evaluate("""svg=>{
          const square = svg.getBoundingClientRect()
          const old = svg.querySelector('.past').getBoundingClientRect()
          const latest = svg.lastElementChild.getBoundingClientRect()
          return latest.top >= square.top - square.height*.05 &&
            Math.abs(latest.bottom-old.top)<square.height*.05 &&
            old.bottom <= square.bottom+square.height*.05
        }""")
    page.evaluate("""() => {
        const lines = tracks[0].lines.slice(0,8).concat([
          [36,'Tú'], [38,'Hoy'], [40,'Sin ti',[40,41,41.8]], [42,'Quédate'],
          [44,'Dos luces en el agua']
        ])
        buildCode({title:'Encaje',lines})
    }""")
    for width, height in [(320,568), (1280,720)]:
        page.set_viewport_size(dict(width=width,height=height))
        for t in (37,39,41.5,43,37):
            assert page.evaluate("""t=>{
              renderCode(t)
              const svg = document.querySelector('main .compactSquare')
              const square = svg.getBoundingClientRect()
              const active = svg.lastElementChild.querySelector('text')
              const box = active.getBoundingClientRect()
              const m = active.getScreenCTM()
              const past = [...svg.querySelectorAll('.past > g')].map(g=>g.getBoundingClientRect())
              return Math.abs(m.a/m.d-1)<.01 && box.width<square.width*.75 &&
                Math.abs(box.left+box.right-square.left-square.right)<square.width*.05 &&
                past.some(r=>r.left+r.width/2<box.left && r.top<box.bottom) &&
                past.some(r=>r.right-r.width/2>box.right && r.top<box.bottom)
            }""", t), (width,t)
    stack(40.9)
    expect(page.locator('main .compactSquare .now')).to_have_text('SIN')
    stack(41.1)
    expect(page.locator('main .compactSquare .now')).to_have_text('TI')
    stack(45)
    assert page.locator('main .compactSquare').evaluate("""svg=>
      svg.lastElementChild.getBoundingClientRect().width > svg.getBoundingClientRect().width*.9
    """)
    page.evaluate("""() => {
        buildCode({title:'Prueba',lines:[[0,'Uno dos tres',[0,1,3,4]]]})
        renderCode(2.5)
    }""")
    expect(page.locator('main .compactSquare .now')).to_have_text('DOS')
    choose("rap")
    page.evaluate("""() => {
        buildCode({title:'Prueba',lines:[[0,'Uno dos tres',[0,1,3,4]]]})
        renderCode(2.5)
    }""")
    expect(page.locator('main .lit')).to_have_text("dos", ignore_case=True)
    page.evaluate("renderCode(.9)")
    expect(page.locator('main .lit')).to_have_text("uno", ignore_case=True)
    page.click("#play")
    choose("jazz")
    assert page.evaluate("!audio.paused")
    choose("code")
    expect(page.locator("#code .current")).to_be_visible()
    page.goto("http://127.0.0.1:3000/#studio?demo=compacta")
    preview = page.locator("main .compactSquare .now")
    expect(preview).to_have_text("DOS")
    assert page.evaluate("audio.paused && Math.abs(audio.currentTime-36.8)<.1")
    assert page.evaluate("localStorage.getItem('lyricode.theme') === 'code'")
    assert page.evaluate("""compactDemoLines.map(l=>l[1]).join(' ') ===
        tracks[0].lines.map(l=>l[1]).join(' ')""")
    page.click("#play")
    expect(preview).to_have_text("LUCES")
    page.click("#play")
    page.evaluate("audio.currentTime=55")
    expect(preview).to_have_text("QUÉDATE")
    scene = page.locator("main .poster canvas")
    for theme in ("tinta", "linea7", "umbral", "fotograma"):
        page.goto("http://127.0.0.1:3000/#studio?demo="+theme)
        expect(page.locator("main")).to_have_attribute("data-theme", theme)
        expect(scene).to_have_attribute("data-word", "lado")
        assert page.evaluate("audio.paused && Math.abs(audio.currentTime-12.9)<.1")
        assert page.evaluate("localStorage.getItem('lyricode.theme')==='code'")
        page.set_viewport_size(dict(width=390, height=844))
        page.evaluate("document.fonts.ready")
        page.evaluate("""() => {
            buildCode({title:'Viaje',lines:[
              [0,'¡Qué día!',[0,1,3]], [4,'Tú'], [8,'Gira'],
              [120,'¿Café, pingüino? 1234 こんにちは 💙'], [130,'Luz']
            ]})
            renderCode(.65)
        }""")
        assert page.evaluate("""()=>{
          renderCode(.65)
          const canvas=document.querySelector('main .poster canvas')
          if(canvas.dataset.word!=='¡Qué') return false
          const copy=document.createElement('canvas')
          copy.width=canvas.width
          copy.height=canvas.height
          const ctx=copy.getContext('2d',{willReadFrequently:true})
          const at=t=>{
            renderCode(t)
            ctx.drawImage(canvas,0,0)
            return ctx.getImageData(0,0,canvas.width,canvas.height).data
          }
          const before=at(.65)
          // Allow minor GPU rasterization differences when replaying a frame.
          const distance=frame=>{
            let sum=0
            for(let n=0;n<frame.length;n+=4) {
              if(Math.abs(frame[n]-before[n])>20) sum++
            }
            return sum
          }
          const moving=distance(at(.9))
          at(129.9)
          const single=distance(at(4.8))
          const replay=distance(at(.65))
          renderCode(1)
          return canvas.isConnected && canvas.dataset.word==='día!' &&
            moving>100 && single>100 && replay<moving*.1
        }"""), theme
        page.emulate_media(reduced_motion="reduce")
        assert page.evaluate("""()=>{
          renderCode(1.1)
          const canvas=document.querySelector("main .poster canvas")
          const still=canvas.toDataURL()
          renderCode(1.9)
          return still===canvas.toDataURL()
        }""")
        page.emulate_media(reduced_motion="no-preference")
        page.set_viewport_size(dict(width=1280, height=720))
        assert page.evaluate("""()=>{
          renderCode(125)
          return document.querySelector('main .poster canvas').getAttribute('aria-label')
        }""") == "¿Café, pingüino? 1234 こんにちは 💙"
    page.click("#play")
    for theme in ("tinta", "linea7", "umbral", "fotograma"):
        choose(theme)
        expect(scene).to_be_visible()
        assert page.evaluate("!audio.paused")
    choose("code")
    expect(scene).to_have_count(0)
    assert not errors, errors
    browser.close()
    print("OK: temas, persistencia, giros, tiempos, reducción de movimiento y reproducción")
