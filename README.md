# Radar Scenes

By Jeffrey Dyer · [Open Radar Scenes](https://coolcode.ca/radarscenes/)

Find Sentinel-1 radar passes, compare NASA daylight images and track how African lakes and reservoirs change over time.

<!-- coolcode:guide -->
Look up your town, pick it from the results and press **Last 12 weeks**. Keep the first radar pass fixed and move through matching dates. Slide across the images to spot changes around shorelines and fields. Try **Add NASA true colour** to compare the radar with daylight images. The flood example and elevation studies are separate saved views.
In Africa water, compare Lake Naivasha with Theewaterskloof, switch to a single calendar month and choose a year to see the individual readings. Search another area to replace either waterbody. Each percentage uses that site’s mapped footprint. Use Find radar scenes to inspect recent images there.
<!-- /coolcode:guide -->

## Exploring dates

**Find scenes** opens with Langley, British Columbia and six weeks ending today in UTC. Type another town, select **Look up place** and pick a result, or enter coordinates. **Last 6 weeks**, **Last 12 weeks** and **Last 52 weeks** each run a search immediately. For a custom interval, enter any dates within the [catalogue](https://planetarycomputer.microsoft.com/api/stac/v1/collections/sentinel-1-rtc), from 10 October 2014 to today, then press **Search Sentinel-1**. The newest available acquisition can lag behind today. Set a positive map width in kilometres. The single map rectangle must stay between the poles and within ±180° longitude. Larger areas may show only part of a satellite pass.

Use **Slide between dates** to drag the boundary between images. **Next matching pass** keeps the first image fixed and cycles through other dates with the same track, orbit direction and polarization. When there are multiple matching dates, drag the timeline or use the arrow keys to inspect them, then release to load the selected radar image. Either selector can show any pass. **Pass list (CSV)** exports the loaded pass IDs, dates, times, track, direction, polarization and whether the footprint covers the centre. Submitted names and dates stay out of the page URL.

Long searches fetch every result page in order, with progress and a stop option. If a later request fails or you stop the search, the results are marked incomplete. Try again for the full list.

**Why 2022?** The [Red River flood](https://www.gov.mb.ca/mti/wms/wm/pdf/reports/red_river_floodway_operation_report_spring_2022.pdf) is a historical case study. Compare April 3 with May 9 along one satellite track and follow the water through July 8. A separate example compares November 4 and 16 around [Fraser Valley flooding in 2021](https://news.gov.bc.ca/releases/2021TRAN0152-002174). The two saved radar and elevation studies use those dates so visitors can reproduce a comparison. The retrieval date records when the source files were downloaded.

## Coverage and privacy

- **[Flood example](https://coolcode.ca/radarscenes/?view=original)** keeps eight matched 2022 passes. Place markers and dates are reflected in the URL fragment. The Data Drawer link carries both dates in chronological order.
- **[Find scenes](https://coolcode.ca/radarscenes/?view=explore)** sends submitted place names to Open-Meteo and search bounds and dates to Microsoft Planetary Computer. True colour sends the area and dates to NASA when enabled. The search stays in this tab. Radar Scenes excludes it from the page address, logs and profiles. Providers receive normal browser requests, including IP address.
- **[Radar & elevation](https://coolcode.ca/radarscenes/?view=terrain)** loads saved maps for the Red River in Manitoba (April and May 2022) and the Lower Fraser in British Columbia (November 2021). Sampling, switching elevation models, drawing profiles and exporting CSV take place entirely in your browser. Inspect the retrieval date and source IDs beside the profile.
- The standard CoolCode aggregate counter receives the tool ID. An external link contacts its publisher.

## Africa water

[Compare two waterbodies](https://coolcode.ca/radarscenes/africa/) using optical Landsat observations from the [Digital Earth Africa Waterbodies Monitoring Service](https://registry.opendata.aws/deafrica-waterbodies/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The December 12, 2026 edition preserves the source CSV and GeoJSON for each named example. Refresh from source requests observations through today in UTC. Selecting a saved site loads its bundled files. A live lookup goes through the CoolCode visitor API, which requests the public data without an API key. The chart and comparisons run locally. A failed refresh keeps the previous series visible. Saved comparison links carry the public site IDs, filter and year. Custom searches stay out of those links.

For example, [March 2018](https://coolcode.ca/radarscenes/africa/?month=3&year=2018#history) and [October 2018](https://coolcode.ca/radarscenes/africa/?month=10&year=2018#history) each have one qualifying Theewaterskloof reading. The [source CSV](https://api.digitalearth.africa/waterbodies/waterbody/90561/observations/csv?start_date=1984-01-01&end_date=2026-12-12) reports 22.33% wet on March 3 and 73.73% on October 13. The change was 51.40 percentage points within the same historical outline. This measures the visible water surface. It cannot establish water volume or usable reservoir capacity.

Find another lake or dam sends town names to Open-Meteo only when you choose Find a town. Find waterbodies sends the centre coordinates, reach of up to 2° and page offset to CoolCode. The server sends the resulting bounding box to Digital Earth Africa. Results are sorted by historical area, eight per page. The selectable coordinates are the centre of the mapped bounds. A live selection or refresh sends the public UID and waterbody ID to CoolCode for an outline and observations from January 1984 through the current UTC date. Each site shows when the observation file was retrieved. The CSV download under the table preserves the exact source rows even if a direct provider link refuses browser requests. Very large polygons can exceed the browser preview budget of 4.5 MB. Their CSV can still load independently. Find radar scenes transfers coordinates and width in a local URL fragment. Press Search to submit to Microsoft.

The three read-only routes below receive no browser cookies or referrer. The [Digital Earth Africa Python client](https://github.com/digitalearthafrica/deafrica-sandbox-notebooks/blob/main/Tools/deafrica_tools/waterbodies.py) documents the upstream WFS and observation requests.

- [Find waterbodies](https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/nearby?lat=-34.04&lon=19.205&reach=0.1&start=0) uses latitude, longitude, reach and an offset in steps of eight.
- [Fetch an outline](https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/outline?uid=k3vwmjdbmc) uses the ten-character geohash.
- [Fetch the raw CSV](https://coolcode-visitor-api.jeffdyer.workers.dev/api/radarscenes/observations?id=90561) uses the numeric waterbody ID.

## Sources and matching rules

| Source | Request and access | What matches |
| --- | --- | --- |
| [Open-Meteo / GeoNames](https://open-meteo.com/en/docs/geocoding-api) | Public GET https://geocoding-api.open-meteo.com/v1/search | Name, country and region to latitude and longitude |
| [Planetary Computer Sentinel-1 RTC](https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc) | Public GET https://planetarycomputer.microsoft.com/api/stac/v1/search and https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/ | UTC date, scene ID, bounding box, track, direction and VV or HH |
| [Digital Earth Africa Waterbodies](https://docs.digitalearthafrica.org/en/latest/data_specs/Waterbodies_specs.html) | Keyless [GeoServer WFS](https://geoserver.digitalearth.africa/geoserver/wfs?service=WFS&version=2.0.0&request=GetCapabilities) waterbodies:DEAfrica_Waterbodies and [observations CSV](https://api.digitalearth.africa/waterbodies/waterbody/90561/observations/csv?start_date=1984-01-01&end_date=2026-12-12). On demand via the CoolCode visitor API. | Use wb_id, uid and date. Convert area_wet_m2 to km² and draw independently scaled outlines. Keep percent_observed > 85 and percent_invalid < 5. Calculate the median percent_wet per year, optionally in one calendar month. Gaps remain missing. |
| [NASA EOSDIS GIBS](https://www.earthdata.nasa.gov/data/tools/gibs) | Public WMS GetMap https://gibs.earthdata.nasa.gov/wms/epsg4326/best/wms.cgi | Terra MODIS true colour covers the same box and UTC day. An unavailable or black tile triggers one attempt with NOAA-20 VIIRS on the same day. Pass times and resolution differ. |
| [Copernicus Data Space Ecosystem](https://documentation.dataspace.copernicus.eu/APIs/SentinelHub/Process.html) | OAuth client credentials via CDSE identity service, POST https://sh.dataspace.copernicus.eu/api/v1/process | VV and VH, descending Sentinel-1 GRD IW, same track and matched UTC times per river |
| [NASA Earthdata / LP DAAC](https://doi.org/10.5067/MEASURES/NASADEM/NASADEM_HGT.001) | GET https://cmr.earthdata.nasa.gov/search/granules.json then Earthdata bearer for the LP DAAC protected NASADEM HGT v001 ZIP | One-degree granule, nearest elevation post, EGM96 metres |
| [ESA (2024) via OpenTopography](https://doi.org/10.5069/G9028PQB) | Keyed GET https://portal.opentopography.org/API/globaldem for COP90 | GLO-90, nearest elevation cell, EGM2008 metres |

The search requests only the needed fields and follows the catalogue’s continuation token until no next page remains. A page size of 400 controls network transfers. Repeated scene IDs are counted once. Among passes on separate days, the initial pair prioritizes coverage of the centre, matching geometry, coverage of the rest of the map, then elapsed time. Coverage uses 25 points in a five-by-five grid across each acquisition footprint. Where no outline is supplied it falls back to the bounding box. Missing pixels are still possible. The live views use linear radar power from 0 to 0.20. Clouds and missing data can obscure optical comparisons. Coverage depends on the catalogue. A change in radar brightness is not a flood determination.

Saved study grids share north-up EPSG:4326 bounds and cell centres. CDSE gamma nought values in dB use codes 1–255 across −40 to 0 with zero reserved for missing data. The display stretches −30 to −5 dB. Each day is stored in row order with interleaved VV and VH. Heights are nearest-neighbour signed 16-bit little-endian metres, missing −32768. The two surfaces include vegetation and structures, and use different epochs, resolution and vertical references. Comparing them does not measure water depth or land motion.

Contains modified Copernicus Sentinel data (2021, 2022 and selected search years). Produced using Copernicus WorldDEM-90 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA, all rights reserved. GeoNames and Open-Meteo place names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Expand or customize

1. **Original archive**. Add matching Sentinel-1 RTC item IDs in web/config.json. Use the same orbit, footprint and polarization. Update bounds, place presets and credits together. Run `python3 scripts/prepare.py` with GDAL Python bindings and NumPy to rebuild PNGs and measured shares from linked GeoTIFF crops. Commit reviewed images and index.
2. **Live search**. Edit the catalogue page size and examples in web/geography.mjs and corresponding hints in web/index.html. Add a named example with coordinates and a label. Supply a pair of YYYY-MM-DD dates for fixed historical searches or omit dates for a rolling six-week search. Keep the Morris record for the Red River shortcut. Date range, area and place are visitor choices. Public requests need no Worker or account.
3. **Terrain**. Append a new record to scripts/terrain.json with a unique slug, bounds inside a single NASADEM tile, named locations and two descending dual-polarization IW acquisition start times on the same relative track. Keep previous study IDs and dates. Update credits when adding years. Verify the acquisition IDs with Find scenes. Keep the initial studies for browser tests.
4. Store CDSE_CLIENT_ID, CDSE_CLIENT_SECRET, EARTHDATA_TOKEN and OPENTOPOGRAPHY_API_KEY as GitHub Actions secrets. On main, manually dispatch the Pages workflow with refresh_terrain enabled. This uses scripts/terrain-requirements.txt and scripts/terrain.py, four CDSE Process calls, two protected NASADEM granules and two OpenTopography requests for the initial edition. Signed file redirects never receive the Earthdata token. No credentials are needed during ordinary builds. [OpenTopography personal keys](https://opentopography.org/developers) are only for the maintainer's fixed analysis. Never pass visitor queries through this key.
5. Successful collection validates all providers and writes web/data/terrain plus a manifest. The workflow commits those files with the Actions bot, tests that revision and deploys it. Incomplete collections leave the last edition in place. Check the deployed study selector, marker and CSV. There is no scheduled scraper.
6. **Africa water**. In web/africa/water.mjs, keep pageSize aligned with the visitor API. To add a preset, append an example with a verified id, uid, name and country. Leave saved unset for a live selection. For another saved edition, create web/africa/YYYY-MM-DD, set edition in water.mjs and save the unmodified outputs of outlineURL(uid) and csvURL(id, edition) there as ID.geojson and ID.csv for every saved entry. Keep earlier editions, test ID matching and update the dated links and examples in the page, README and tests. The visitor refresh is independent of GitHub workflows and needs no key. Build and publish as below.

## Earthdata expiry advisory

The separate **Earthdata expiry advisory** workflow checks EARTHDATA_TOKEN daily at 07:41 UTC. Run it manually on main after rotating the token. It reads only a local expiry hint, without checking out the repository or contacting Earthdata. Its coarse window cannot confirm whether a credential works. Use the Earthdata Login account page to confirm any unknown expiry.

The check warns at 30 days, fails at seven days or less and fails if the secret is missing. The report distinguishes the 60, 30, 14 and seven day windows. This workflow never runs the terrain refresh or publishes the site.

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
