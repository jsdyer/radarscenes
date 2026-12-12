# Radar Scenes

By Jeffrey Dyer · [Open Radar Scenes](https://coolcode.ca/radarscenes/)

Compare Sentinel-1 radar passes over the Red River, search other places by date, or trace elevation across two Canadian river valleys.

<!-- coolcode:guide -->
Slide between April 3 and May 9 near Morris, Manitoba. Choose Find scenes to search your own town and dates. In Radar & elevation, tap either radar view to compare heights along the same latitude.
<!-- /coolcode:guide -->

## Coverage and privacy

- **Red River** keeps eight matched 2022 passes. Place markers and dates are reflected in the URL fragment. The Data Drawer link carries both dates in chronological order.
- **[Find scenes](https://coolcode.ca/radarscenes/?view=explore)** sends submitted place names to Open-Meteo and search bounds and dates to Microsoft Planetary Computer. True colour sends the area and dates to NASA when enabled. Search input is not saved to a URL, log or profile by this tool. Providers receive normal browser requests, including IP address.
- **[Radar & elevation](https://coolcode.ca/radarscenes/?view=terrain)** loads saved maps for the Red River in Manitoba (April and May 2022) and the Lower Fraser in British Columbia (November 2021). Sampling, switching elevation models, drawing profiles and exporting CSV take place entirely in your browser. Inspect the retrieval date and source IDs beside the profile.
- The standard CoolCode aggregate counter receives the tool ID. An external link contacts its publisher.

## Sources and matching rules

| Source | Request and access | What matches |
| --- | --- | --- |
| [Open-Meteo / GeoNames](https://open-meteo.com/en/docs/geocoding-api) | Public GET https://geocoding-api.open-meteo.com/v1/search | Name, country and region to latitude and longitude |
| [Planetary Computer Sentinel-1 RTC](https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc) | Public GET https://planetarycomputer.microsoft.com/api/stac/v1/search and https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/ | UTC date, scene ID, bounding box, track, direction and VV or HH |
| [NASA EOSDIS GIBS](https://www.earthdata.nasa.gov/data/tools/gibs) | Public WMS GetMap https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi | Terra MODIS true colour covers the same box and UTC day. Pass times and resolution differ. |
| [Copernicus Data Space Ecosystem](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process.html) | OAuth client credentials via CDSE identity service, POST https://sh.dataspace.copernicus.eu/api/v1/process | VV and VH, descending Sentinel-1 GRD IW, same track and matched UTC times per river |
| [NASA Earthdata / LP DAAC](https://doi.org/10.5067/MEASURES/NASADEM/NASADEM_HGT.001) | GET https://cmr.earthdata.nasa.gov/search/granules.json then Earthdata bearer for the LP DAAC protected NASADEM HGT v001 ZIP | One-degree granule, nearest elevation post, EGM96 metres |
| [ESA (2024) via OpenTopography](https://doi.org/10.5069/G9028PQB) | Keyed GET https://portal.opentopography.org/API/globaldem for COP90 | GLO-90, nearest elevation cell, EGM2008 metres |

Search prioritizes separate dates, matching geometry and coverage of the centre by both scene bounding boxes. The first 100 hits are eligible. Actual images can end inside a bounding box. The live views use linear radar power from 0 to 0.20. Clouds and missing data can obscure optical comparisons. Coverage depends on the catalogue. A change in radar brightness is not a flood determination.

Saved study grids share north-up EPSG:4326 bounds and cell centres. CDSE gamma nought values in dB use codes 1–255 across −40 to 0 with zero reserved for missing data. The display stretches −30 to −5 dB. Each day is stored in row order with interleaved VV and VH. Heights are nearest-neighbour signed 16-bit little-endian metres, missing −32768. The two surfaces include vegetation and structures, and use different epochs, resolution and vertical references. Comparing them does not measure water depth or land motion.

Contains modified Copernicus Sentinel data (2021, 2022 and selected search years). Produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved. GeoNames and Open-Meteo place names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Expand or customize

1. **Original archive**. Add matching Sentinel-1 RTC item IDs in web/config.json. Use the same orbit, footprint and polarization. Update bounds, place presets and credits together. Run `python3 scripts/prepare.py` with GDAL Python bindings and NumPy to rebuild PNGs and measured shares from linked GeoTIFF crops. Commit reviewed images and index.
2. **Live search**. Edit the limits object in web/geography.mjs and corresponding form defaults and hints in web/index.html. Date range, area and place are visitor choices. Public requests need no Worker or account.
3. **Terrain**. Append a new record to scripts/terrain.json with a unique slug, bounds inside a single NASADEM tile, named locations and two descending dual-polarization IW acquisition start times on the same relative track. Keep previous study IDs and dates. Update credits when adding years. Verify the acquisition IDs with Find scenes. Keep the initial studies for browser tests.
4. Store CDSE_CLIENT_ID, CDSE_CLIENT_SECRET, EARTHDATA_TOKEN and OPENTOPOGRAPHY_API_KEY as GitHub Actions secrets. On main, manually dispatch the Pages workflow with refresh_terrain enabled. This uses scripts/terrain-requirements.txt and scripts/terrain.py, four CDSE Process calls, two protected NASADEM granules and two OpenTopography requests for the initial edition. Signed file redirects never receive the Earthdata token. No credentials are needed during ordinary builds. [OpenTopography personal keys](https://opentopography.org/developers) are only for the maintainer's fixed analysis. Never pass visitor queries through this key.
5. Successful collection validates all providers and writes web/data/terrain plus a manifest. The workflow commits those files with the Actions bot, tests that revision and deploys it. Incomplete collections leave the last edition in place. Check the deployed study selector, marker and CSV. There is no scheduled scraper.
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
