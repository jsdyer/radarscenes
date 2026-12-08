# Radar Scenes

By Jeffrey Dyer · [Open Radar Scenes](https://coolcode.ca/radarscenes/)

Slide between two Sentinel-1 radar passes over the Red River south of Winnipeg. Follow the changing river corridor from April into July 2022.

<!-- coolcode:guide -->
Compare April 3 with May 9 near Morris. Move the divider, then tap the same point to compare returns. Open the dated GeoTIFFs to inspect the underlying values.
<!-- /coolcode:guide -->

## Coverage and privacy

Eight terrain-corrected Sentinel-1 acquisitions share an extent, orbit and brightness scale. The page links to original publishers and explains the limitations beside the results. Data entered in the controls is handled in the browser. Only non-sensitive, shareable selections use URL fragments. Following an external link contacts its publisher. The standard CoolCode aggregate counter receives the tool ID.

## Expand or customize

Add matching Sentinel-1 RTC item IDs in web/config.json. Use the same orbit, footprint and polarization. Update bounds, place presets and credits together for another study. Run python3 scripts/prepare.py with GDAL Python bindings and NumPy to rebuild the PNGs and measured shares from the linked GeoTIFF crops. Commit the reviewed images and index.

## Check and publish

Use Python 3.12 and Node 24. From the repository root, run the following commands.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Preview at http://localhost:8000/. The build uses the checked-in edition offline. Push tested changes to main using the CoolCode noreply identity. GitHub Pages uses Actions. Pull requests test without publishing. Run the Pages workflow manually to republish. A failed check leaves the previous deployment available.

This is a reviewed reference edition. Update the sources and review dates in a commit when coverage changes. There is no scheduled scraper.

The Data Drawer link carries both selected acquisition dates in chronological order.
