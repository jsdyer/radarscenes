"""Prepare aligned public study grids. This script never processes visitor requests."""
from datetime import datetime, timedelta, timezone
from io import BytesIO
import json
import math
import os
from pathlib import Path
import re
from urllib.error import HTTPError
from urllib.parse import urlencode, urlsplit, urljoin
from urllib.request import Request, build_opener, HTTPRedirectHandler
from zipfile import ZipFile

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / 'web/data/terrain'
TOKEN = 'https://identity.dataspace.copernicus.eu/auth/realms/CDSE/protocol/openid-connect/token'
PROCESS = 'https://sh.dataspace.copernicus.eu/api/v1/process'
CMR = 'https://cmr.earthdata.nasa.gov/search/granules.json'
LP = 'data.lpdaac.earthdatacloud.nasa.gov'
URS = 'urs.earthdata.nasa.gov'
DEM = 'https://portal.opentopography.org/API/globaldem'
LIMIT = 48_000_000


class Unavailable(Exception):
    """Only internally selected labels are safe to log."""


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def request(url, headers=None, data=None, earth=None):
    opener = build_opener(NoRedirect)
    for _ in range(6):
        h = {'User-Agent': 'CoolCode Radar Scenes (+https://coolcode.ca/radarscenes/)', **(headers or {})}
        if earth:
            parts = urlsplit(url)
            host = parts.hostname or ''
            if parts.scheme != 'https' or parts.netloc != host:
                raise Unavailable('unexpected download location')
            if host == LP or host == URS:
                h['Authorization'] = 'Bearer ' + earth
            elif host.endswith(('.earthdata.nasa.gov', '.earthdatacloud.nasa.gov', '.cloudfront.net')):
                pass  # Signed file delivery. Do not forward the token.
            elif not host.endswith('.amazonaws.com') or not ('.s3' in host or host.startswith('s3.')):
                raise Unavailable('unexpected download host')
        try:
            with opener.open(Request(url, headers=h, data=data), timeout=90) as resp:
                body = resp.read(LIMIT + 1)
        except HTTPError as exc:
            if earth and exc.code in (301, 302, 303, 307, 308) and exc.headers.get('Location'):
                url = urljoin(url, exc.headers['Location'])
                continue
            raise Unavailable(f'HTTP {exc.code}') from None
        if not body or len(body) > LIMIT:
            raise Unavailable('unexpected file size')
        return body
    raise Unavailable('Earthdata authorization redirects')


def secret(name):
    value = os.environ.get(name, '').strip()
    if not value:
        raise Unavailable('missing configuration')
    return value


def authorize():
    body = urlencode(dict(client_id=secret('CDSE_CLIENT_ID'), client_secret=secret('CDSE_CLIENT_SECRET'),
                          grant_type='client_credentials')).encode()
    return json.loads(request(TOKEN, {'Content-Type': 'application/x-www-form-urlencoded'}, body))['access_token']


def radar(study, instant, token):
    import numpy as np
    from PIL import Image
    start = datetime.fromisoformat(instant)
    stop = start + timedelta(seconds=40)
    script = """//VERSION=3
function setup(){
  return {input:["VV","VH","dataMask"],output:{bands:4,sampleType:"UINT8"}};
}
function db(v){return Math.max(1,Math.min(255,1+Math.round((10*Math.log(v)/Math.LN10+40)*254/40)));}
function evaluatePixel(s){
  return s.dataMask ? [db(s.VV),db(s.VH),0,255] : [0,0,0,0];
}"""
    payload = {
        'input': {'bounds': {'bbox': study['bounds']}, 'data': [{
            'type': 'sentinel-1-grd',
            'dataFilter': {'timeRange': {'from': (start-timedelta(seconds=3)).strftime('%Y-%m-%dT%H:%M:%SZ'),
                                         'to': stop.strftime('%Y-%m-%dT%H:%M:%SZ')},
                           'acquisitionMode': 'IW', 'polarization': 'DV', 'orbitDirection': 'DESCENDING'},
            'processing': {'orthorectify': True, 'demInstance': 'COPERNICUS_30', 'backCoeff': 'GAMMA0_TERRAIN'}
        }]},
        'output': {'width': study['width'], 'height': study['height'],
                   'responses': [{'identifier': 'default', 'format': {'type': 'image/png'}}]},
        'evalscript': script
    }
    raw = request(PROCESS, {'Authorization': 'Bearer '+token, 'Content-Type': 'application/json',
                            'Accept': 'image/png'}, json.dumps(payload).encode())
    with Image.open(BytesIO(raw)) as im:
        if im.format != 'PNG' or im.size != (study['width'], study['height']) or im.mode != 'RGBA':
            raise Unavailable('unexpected radar format')
        grid = np.array(im)
    for band in (0, 1):
        if np.mean((grid[:, :, band] > 0) & (grid[:, :, 3] == 255)) < 0.60:
            raise Unavailable('partial radar coverage')
    return grid[:, :, :2].tobytes()


def centres(study):
    import numpy as np
    w,s,e,n = study['bounds']
    return (w+(np.arange(study['width'])+.5)*(e-w)/study['width'],
            n-(np.arange(study['height'])+.5)*(n-s)/study['height'])


def heights(data):
    import numpy as np
    good = np.isfinite(data) & (data >= -450) & (data < 9000)
    if np.mean(good) < 0.95 or np.ptp(data[good]) < 1:
        raise Unavailable('insufficient terrain coverage')
    return np.where(good, np.rint(data), -32768).astype('<i2').tobytes()


def nasa(study):
    import numpy as np
    w,s,e,n = study['bounds']
    left, bottom = math.floor(w), math.floor(s)
    if not (left <= w < e <= left+1 and bottom <= s < n <= bottom+1):
        raise Unavailable('study crosses a NASADEM tile')
    tile = f"{'n' if bottom >= 0 else 's'}{abs(bottom):02d}{'e' if left >= 0 else 'w'}{abs(left):03d}"
    granule = 'NASADEM_HGT_' + tile
    url = CMR + '?' + urlencode(dict(short_name='NASADEM_HGT', version='001', point=f'{(w+e)/2},{(s+n)/2}'))
    items = json.loads(request(url))['feed']['entry']
    dest = f'https://{LP}/lp-prod-protected/NASADEM_HGT.001/{granule}/{granule}.zip'
    if not any(row['producer_granule_id'] == granule and
               any(link.get('href') == dest for link in row['links']) for row in items):
        raise Unavailable('granule not listed')
    raw = request(dest, earth=secret('EARTHDATA_TOKEN'))
    if not raw.startswith(b'PK'):
        raise Unavailable('Earthdata did not return the elevation file')
    with ZipFile(BytesIO(raw)) as z:
        name = tile + '.hgt'
        if z.getinfo(name).file_size != 3601**2*2:
            raise Unavailable('unexpected NASADEM dimensions')
        dem = np.frombuffer(z.read(name), dtype='>i2').reshape(3601,3601)
    x,y = centres(study)
    cols = np.rint((x-left)*3600).astype(int)
    rows = np.rint((bottom+1-y)*3600).astype(int)
    return heights(dem[np.ix_(rows,cols)]), granule


def opentopo(study):
    import numpy as np
    from rasterio.io import MemoryFile
    w,s,e,n = study['bounds']
    query = dict(demtype='COP90', south=s, north=n, west=w, east=e,
                 outputFormat='GTiff', API_Key=secret('OPENTOPOGRAPHY_API_KEY'))
    raw = request(DEM + '?' + urlencode(query))
    if raw[:4] not in (b'II*\x00', b'MM\x00*'):
        raise Unavailable('invalid GeoTIFF response')
    with MemoryFile(raw) as f, f.open() as src:
        if src.crs.to_epsg() != 4326 or src.count != 1 or src.width*src.height > 5_000_000:
            raise Unavailable('unexpected terrain grid')
        if max(abs(a-b) for a,b in zip(src.bounds,study['bounds'])) > .005:
            raise Unavailable('terrain boundary mismatch')
        x,y = centres(study)
        cols = np.floor((x-src.transform.c)/src.transform.a).astype(int)
        rows = np.floor((y-src.transform.f)/src.transform.e).astype(int)
        dem = src.read(1, masked=True).astype(float).filled(np.nan)
        return heights(dem[np.ix_(np.clip(rows,0,src.height-1),np.clip(cols,0,src.width-1))])


def descriptor(study):
    if not re.fullmatch('[a-z0-9-]+',study['id']):
        raise ValueError('Invalid study identifier')
    w,s,e,n = study['bounds']
    if not (-180 <= w < e <= 180 and -60 <= s < n <= 60) or min(e-w,n-s) <= .01 or max(e-w,n-s) > 1:
        raise ValueError('Choose a small supported extent')
    if len(study['dates']) != 2 or any(not re.fullmatch(r'\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z',v) for v in study['dates']):
        raise ValueError('Choose two UTC acquisitions')
    ratio=(e-w)*math.cos(math.radians((s+n)/2))/(n-s)
    return dict(study, width=round(560*min(1,ratio)), height=round(560*min(1,1/ratio)))


def main():
    studies = [descriptor(s) for s in json.loads((ROOT/'scripts/terrain.json').read_text())]
    output = {}
    errors = False
    token = None
    for study in studies:
        name = study['id']
        for provider in ('cdse','nasa','opentopo'):
            try:
                if provider == 'cdse':
                    token = token or authorize()
                    result = b''.join(radar(study,when,token) for when in study['dates'])
                elif provider == 'nasa':
                    result, study['granule'] = nasa(study)
                else:
                    result = opentopo(study)
                if len(result) != study['height']*study['width']*(4 if provider=='cdse' else 2):
                    raise Unavailable('incomplete response')
                print(name, provider, 'verified', flush=True)
                output[name+'-'+provider+'.bin'] = result
            except Exception as exc:
                errors = True
                message = str(exc) if isinstance(exc, Unavailable) else type(exc).__name__
                print(f'::error::{name} {provider} failed ({message})', flush=True)
    if errors:
        raise SystemExit('Incomplete study. Previous edition retained.')
    OUTPUT.mkdir(exist_ok=True, parents=True)
    for filename, data in output.items():
        (OUTPUT / filename).write_bytes(data)
    info = {'retrieved':datetime.now(timezone.utc).date().isoformat(), 'studies':studies}
    (OUTPUT/'index.json').write_text(json.dumps(info,indent=2,ensure_ascii=False)+'\n')


if __name__ == '__main__':
    main()
