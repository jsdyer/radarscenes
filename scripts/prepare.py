"""Derive a common calibrated grayscale raster for querying and paired display."""
from pathlib import Path
import json,os,urllib.request as net
import numpy as np
from osgeo import gdal
ROOT=Path(__file__).resolve().parents[1]/'web'
def encode(power,mask):
 db=10*np.log10(np.maximum(power,1e-12))
 return np.where((mask>0)&(power>0)&np.isfinite(power),1+np.rint(254*np.clip((db+30)/30,0,1)),0).astype('uint8')
def run():
 cfg=json.loads((ROOT/'config.json').read_text());rows=[]
 for item in cfg['items']:
  day=item[17:25];day=day[:4]+'-'+day[4:6]+'-'+day[6:]
  url='https://planetarycomputer.microsoft.com/api/data/v1/item/bbox/'+','.join(map(str,cfg['bounds']))+'/1080x1100.tif?collection=sentinel-1-rtc&item='+item+'&assets=vv'
  if 'SEED' in os.environ:f=str(Path(os.environ['SEED'],day.replace('-','')+'.tif'))
  else:
   f='/vsimem/scene.tif';gdal.FileFromMemBuffer(f,net.urlopen(url,timeout=180).read())
  ds=gdal.Open(f);x,dx,_,y,_,dy=ds.GetGeoTransform()
  if not np.allclose([x,y+1100*dy,x+1080*dx,y],cfg['bounds'],atol=1e-6,rtol=0) or ds.GetSpatialRef().GetAuthorityCode(None)!='4326':raise ValueError('Unexpected grid')
  a=encode(ds.ReadAsArray()[0],ds.ReadAsArray()[1])
  if a.shape!=(1100,1080) or np.mean(a>0)<.98:raise ValueError('Incomplete area')
  out=gdal.GetDriverByName('MEM').Create('',1080,1100,1,gdal.GDT_Byte);out.GetRasterBand(1).WriteArray(a)
  gdal.GetDriverByName('PNG').CreateCopy(str(ROOT/'data'/(day+'.png')),out).FlushCache()
  rows.append(dict(day=day,id=item,url=url,dark=round(100*np.mean(a[a>0]<=111),2),valid=int(np.sum(a>0))))
  if f.startswith('/vsimem'):gdal.Unlink(f)
 (ROOT/'data/index.json').write_text(json.dumps(sorted(rows,key=lambda r:r['day']),indent=2)+'\n')
if __name__=='__main__':run()
