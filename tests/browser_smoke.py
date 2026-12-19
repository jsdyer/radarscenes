import functools, http.server, threading, shutil, os, json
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
            t.wait_for_selector('#examples button')
            assert t.is_visible('#explore') and not t.is_visible('#original')
            assert 'Red River' not in t.inner_text('.intro')
            assert t.locator('#left').get_attribute('src') is None
            t.click('[data-tab=original]')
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
            assert 'Langley, British Columbia' in t.inner_text('#area-label')
            assert t.input_value('#town') == 'Langley'
            assert t.input_value('#lon-search') == '-122.65883'
            today=t.evaluate('new Date().toISOString().slice(0,10)')
            assert t.input_value('#end') == today
            assert t.evaluate("document.querySelector('#end').valueAsNumber - document.querySelector('#start').valueAsNumber") == 41*86400000
            assert 'lon=' not in t.url
            t.screenshot(path=str(out / f"{width}-search.png"), full_page=True)
            t.route('https://geocoding-api.open-meteo.com/**',
                    lambda r: r.fulfill(json={"results":[dict(name="Lisbon",country="Portugal",latitude=38.7,longitude=-9.14)]},
                                        headers={'Access-Control-Allow-Origin':'*'}))
            t.fill('#town','Lisbon')
            assert not t.input_value('#lon-search')
            assert t.is_disabled('#search-scenes')
            t.click('#geocode button')
            t.click('#matches button')
            assert t.input_value('#lon-search') == '-9.14'
            assert 'Lisbon, Portugal' in t.inner_text('#area-label')
            t.fill('#lat-search','54')
            assert not t.input_value('#town')
            assert 'Custom coordinates' in t.inner_text('#area-label')
            t.route('https://planetarycomputer.microsoft.com/api/stac/**',
                    lambda r: r.fulfill(json={"features":[
                        dict(id='S1A_IW_'+day.replace('-', '')+'_rtc', assets={'vv':{}}, bbox=[-98,49,-97,50],
                             properties={'sat:relative_orbit':12,'sat:orbit_state':'descending',
                                         'datetime':'2022-'+day+'T12:42:21Z'})
                        for day in ('04-03','04-15','05-09')]}, headers={'Access-Control-Allow-Origin':'*'}))
            t.route('https://planetarycomputer.microsoft.com/api/data/**',
                    lambda r: r.fulfill(path=str(root / 'dist/data/2022-04-03.png')))
            t.click('#examples button:has-text("Red River")')
            t.wait_for_selector('#pair select')
            assert 'Morris, Manitoba' in t.inner_text('#area-label')
            assert 'Morris, Manitoba' in t.inner_text('#comparison')
            assert t.input_value('#start') == '2022-04-03'
            assert t.input_value('#end') == '2022-05-09'
            assert 'Matched geometry' in t.inner_text('#pairs')
            with t.expect_download() as passes:
                t.click('#export-scenes')
            assert '2022-04-15' in passes.value.path().read_text()
            t.locator('#pass-time').press('Home')
            assert '2022-04-15' in t.inner_text('#wipe-b')
            t.locator('#pass-time').press('End')
            assert '2022-05-09' in t.inner_text('#wipe-b')
            t.click('#wipe')
            assert t.is_visible('#overlay')
            assert t.locator('#overlay img').count()==2
            t.fill('#divider','74')
            t.click('#next-match')
            assert '2022-04-15' in t.inner_text('#wipe-b')
            assert t.locator('#overlay img').count()==2
            t.click('#wipe')
            assert not t.is_visible('#overlay')
            assert t.locator('#pair img').count()==2
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.click('[data-tab="original"]')
            assert t.input_value('#slide') == '80'
            t.go_back()
            assert t.is_visible('#compare')
            t.fill('#end','2022-04-03')
            t.click('#search-scenes')
            t.wait_for_selector('#pairs:has-text("One pass")')
            assert t.locator('#pair img').count()==1
            assert not t.is_visible('#wipe')
            t.click('#longer')
            assert t.input_value('#end')==today
            assert t.evaluate("document.querySelector('#end').valueAsNumber - document.querySelector('#start').valueAsNumber") == 83*86400000
            t.wait_for_selector('#scene-status:has-text("No matching passes")')
            t.click('#recent')
            assert not t.is_visible('#compare')
            t.wait_for_selector('#scene-status button')
            assert 'No matching passes' in t.inner_text('#scene-status')
            t.click('#scene-status button')
            t.wait_for_selector('#scene-status:has-text("No matching passes")')
            assert t.locator('#scene-status button').count()==0
            t.fill('#start','2014-10-10')
            t.click('#search-scenes')
            t.wait_for_selector('#compare')
            assert t.locator('#pair select').first.locator('option').count()==3
            t.click('[data-tab="original"]')
            t.click('#latest-morris')
            assert t.input_value('#town')=='Morris'
            assert t.input_value('#end')==today
            assert t.is_visible('#lookup')
            assert 'lon=' not in t.url
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.goto(url+'#a=2022-04-15&b=2022-05-09',wait_until='domcontentloaded')
            t.wait_for_selector('#reading p')
            assert t.input_value('#a')=='2022-04-15'
            assert not errors, errors
            t.locator('a[href="./africa/"]').click()
            t.locator('#records table').nth(1).wait_for()
            assert '67.49%' in t.inner_text('#records')
            assert '86.63%' in t.inner_text('#records')
            assert '2026-12-12' in t.inner_text('#sites')
            assert t.locator('#sites canvas').count()==2
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.select_option('#month','3')
            assert '22.33%' in t.inner_text('#records')
            t.select_option('#month','10')
            assert '73.73%' in t.inner_text('#records')
            t.locator('#year').fill('2022')
            assert '2022' in t.inner_text('#difference')
            t.locator('#history').scroll_into_view_if_needed()
            t.screenshot(path=str(out / f"{width}-water.png"))
            t.select_option('#site-1','eveqw7cspc')
            t.locator('text=351 readings').wait_for()
            t.click('#permalink')
            t.locator('text=351 readings').wait_for()
            assert t.input_value('#year')=='2022'
            assert t.input_value('#month')=='10'
            t.click('#open-search')
            assert t.is_visible('#bounds')
            archive = root / 'web' / 'africa' / '2026-12-12'
            geo = json.loads((archive / '90561.geojson').read_text())
            readings = (archive / '90561.csv').read_text()
            calls = []

            def water_lookup(route):
                assert 'referer' not in route.request.headers
                assert 'cookie' not in route.request.headers
                query = route.request.url.split('/radarscenes/')[1]
                calls.append(query)
                payload = readings if query.startswith('observations?') else geo
                route.fulfill(
                    status=429 if len(calls)>3 else 200,
                    headers={'Access-Control-Allow-Origin':'*'},
                    json={'data':payload,'fetched_at':'2026-12-12T16:15:00Z'},
                )

            t.route('https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/**', water_lookup)
            t.click('#bounds button')
            t.wait_for_selector('#matches')
            t.click('#replace-0')
            t.locator('text=Retrieved 2026-12-12').wait_for()
            assert set(calls)=={'nearby?lat=-34.04&lon=19.205&reach=0.1&start=0',
                                'outline?uid=k3vwmjdbmc','observations?id=90561'}
            assert t.is_hidden('#permalink')
            assert t.locator('#records a').first.get_attribute('href').startswith('blob:')
            t.locator('#sites .foot button').first.click()
            t.locator('text=Too many requests').wait_for()
            assert '186 readings' in t.inner_text('#sites')
            assert t.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            t.locator('#sites .foot a').first.click()
            # The empty inputs are visible before views.mjs applies the water link.
            t.wait_for_selector('#area-label:has-text("African waterbody")')
            t.wait_for_selector('#lat-search')
            assert abs(float(t.input_value('#lat-search'))+34.0316)<.001
            assert abs(float(t.input_value('#lon-search'))-19.20615)<.001
            assert not errors, errors
            t.close()
        b.close()
    server.shutdown()


if __name__ == "__main__":
    run()
