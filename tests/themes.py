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
    assert not errors, errors
    browser.close()
    print("OK: temas, persistencia, giros, tiempos, reducción de movimiento y reproducción")
