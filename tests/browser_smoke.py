import functools, http.server, threading, shutil, os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]


def run():
    out = root / "browser-checks"
    out.mkdir(exist_ok=True)
    server = http.server.ThreadingHTTPServer(
        ("127.0.0.1", 0),
        functools.partial(
            http.server.SimpleHTTPRequestHandler, directory=str(root / "dist")
        ),
    )
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = os.getenv("LIVE_URL") or f"http://127.0.0.1:{server.server_port}/"
    with sync_playwright() as p:
        opts = {
            "executable_path": os.getenv("BROWSER") or shutil.which("google-chrome")
        }
        if os.getenv("LIVE_URL") and os.getenv("HTTPS_PROXY"):
            opts["proxy"] = {"server": os.environ["HTTPS_PROXY"]}
        b = p.chromium.launch(**opts)
        for width in [375, 1240]:
            t = b.new_page(
                viewport={"width": width, "height": 850}, ignore_https_errors=True
            )
            t.add_init_script(
                "Object.defineProperty(navigator,'globalPrivacyControl',{get:()=>true})"
            )
            t.route(
                "**/assets/tool-metrics.js*",
                lambda r: r.fulfill(
                    status=200, content_type="text/javascript", body=""
                ),
            )
            errors = []
            t.on("pageerror", lambda e: errors.append(str(e)))
            t.goto(url, wait_until="domcontentloaded", timeout=90000)
            t.set_default_timeout(40000)
            t.locator("#ready").wait_for()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.screenshot(path=str(out / f"{width}.png"), full_page=True)
            t.locator("#slide").fill("80")
            t.get_by_role("button", name="Morris", exact=True).click()
            t.click("#swap")
            t.locator("#reading").get_by_text("dB", exact=False).first.wait_for()
            assert t.locator("#left").evaluate("n=>n.naturalWidth") == 1080
            assert not errors, errors
            assert not t.locator("#error").inner_text()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.click('[data-tab="terrain"]')
            t.wait_for_selector('#maps canvas')
            t.screenshot(path=str(out / f"{width}-terrain.png"), full_page=True)
            reading = t.inner_text('#values')
            assert 'NASADEM' in reading and 'dB' in reading, reading
            t.locator('#maps canvas').first.press('ArrowRight')
            assert t.inner_text('#values') != reading
            t.select_option('#study', '1')
            t.wait_for_selector('#towns button:has-text("Fort Langley")')
            t.select_option('#band', '1')
            t.select_option('#surface', 'opentopo')
            assert '2021-11-16' in t.inner_text('#values')
            with t.expect_download() as download:
                t.click('#export')
            assert 'egm2008_m' in download.value.path().read_text()
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.click('[data-tab="explore"]')
            t.route('https://geocoding-api.open-meteo.com/**',
                    lambda r: r.fulfill(json={"results":[dict(name="Langley", latitude=49.1, longitude=-122.6)]},
                                        headers={'Access-Control-Allow-Origin':'*'}))
            t.fill('#town','Langley')
            t.click('#geocode button')
            t.click('#matches button')
            assert t.input_value('#lon-search') == '-122.6'
            t.route('https://planetarycomputer.microsoft.com/api/stac/**',
                    lambda r: r.fulfill(json={"features":[
                        dict(id='S1A_IW_'+day+'_rtc', assets={'vv':{}}, bbox=[-123,49,-122,50],
                             properties={'sat:relative_orbit':13,'sat:orbit_state':'descending',
                                         'datetime':'2022-04-'+day+'T12:42:21Z'})
                        for day in ('03','15')]}, headers={'Access-Control-Allow-Origin':'*'}))
            t.route('https://planetarycomputer.microsoft.com/api/data/**', lambda r: r.abort())
            t.click('#lookup button:first-child')
            t.wait_for_selector('#pair select')
            assert 'Matched geometry' in t.inner_text('#pairs')
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.click('[data-tab="original"]')
            assert t.input_value('#slide') == '80'
            t.go_back()
            assert t.is_visible('#compare')
            assert not errors, errors
            t.close()
        b.close()
    server.shutdown()


if __name__ == "__main__":
    run()
