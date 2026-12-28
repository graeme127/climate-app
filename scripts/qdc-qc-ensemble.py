#!/usr/bin/env python3
"""QDC sensitivity pilot: retain strict results and compare bounded corrections.

All variants are exploratory, not property risk rankings. No days are imputed.
Near-crossing daily temperature pairs are collapsed to their shared mean; a
second ordering variant tests sensitivity of threshold events. Large crossings
and incomplete pairs remain missing for the annual temperature indicators.
"""
import argparse
import calendar
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
from contextlib import ExitStack
import tempfile
import time
import numpy as np

VARIANTS = {'strict': (0., 'midpoint'), 'midpoint_0p1': (.1, 'midpoint'),
            'midpoint_0p5': (.5, 'midpoint'), 'ordered_0p5': (.5, 'ordered'),
            'midpoint_1p0': (1., 'midpoint')}
TEMP = ('temperature','hot_days','very_hot_days','warm_nights','hot_nights','cooling_degree_days')
RAIN = ('rainfall','heavy_rain_days','very_heavy_rain_days','maximum_daily_rain','monthly_rainfall')
LIMITS = (0., .05, .1, .25, .5, 1., 2., 5.)
SOURCE = 'CSIRO QDC CMIP6 AGCD 5-km daily v20241104; https://researchdata.edu.au/application-ready-quantile-5km-grid/3651925'


def units(value, variable):
    if variable=='pr':
        if value in ('kg m-2 s-1','kg m**-2 s**-1'): return (86400.,0.)
        if value in ('mm','mm/day','mm d-1','mm day-1','kg m-2'): return (1.,0.)
    else:
        if value in ('K','kelvin'): return (1.,-273.15)
        if value in ('degC','deg_C','degrees_Celsius','degree_Celsius','Celsius','°C'): return (1.,0.)
    raise ValueError(f'Unexpected units {variable}: {value!r}')


def tile(lo,hi,pr,xp=np):
    """Arrays already converted to Celsius/mm, shape (time, lat, lon)."""
    lo,hi,pr=(xp.asarray(z,dtype=xp.float32) for z in (lo,hi,pr))
    if lo.shape != hi.shape or lo.shape != pr.shape or lo.ndim!=3 or lo.shape[0] not in (365,366):
        raise ValueError('Need aligned complete 365/366-day tiles')
    finite=xp.isfinite(lo)&xp.isfinite(hi)
    cross=xp.where(finite,xp.maximum(lo-hi,0),0)
    mean=(lo+hi)*.5
    max_cross=xp.max(cross,axis=0)
    complete=finite.all(axis=0)
    result={'qc_missing_pair_days':(~finite).sum(axis=0),'qc_inverted_days':(cross>0).sum(axis=0),
            'qc_max_inversion_c':max_cross,'qc_total_inversion_c':cross.sum(axis=0,dtype=xp.float64)}
    for n,limit in enumerate(LIMITS):
        result[f'qc_days_over_bin_{n}']=(cross>limit).sum(axis=0)
    for tag,(limit,method) in VARIANTS.items():
        ok=complete & (max_cross <= limit)
        inversion=cross>0
        if method=='midpoint':
            low=xp.where(inversion,mean,lo); high=xp.where(inversion,mean,hi)
        else:
            low=xp.minimum(lo,hi); high=xp.maximum(lo,hi)
        fields=(mean.mean(axis=0,dtype=xp.float64),(high>=35).sum(axis=0),
                (high>=40).sum(axis=0),(low>=20).sum(axis=0),(low>=25).sum(axis=0),
                xp.maximum(mean-22,0).sum(axis=0,dtype=xp.float64))
        for name,value in zip(TEMP,fields): result[tag+'__'+name]=xp.where(ok,value,xp.nan)
    rainok=xp.isfinite(pr)&(pr>=0); ok=rainok.all(axis=0)
    fields=(pr.sum(axis=0,dtype=xp.float64),(pr>=20).sum(axis=0),(pr>=50).sum(axis=0),pr.max(axis=0))
    for name,value in zip(RAIN,fields): result[name]=xp.where(ok,value,xp.nan)
    months=[]; start=0
    for month in range(1,13):
        end=start+calendar.monthrange(2000 if lo.shape[0]==366 else 2001,month)[1]
        months.append(xp.where(rainok[start:end].all(axis=0),pr[start:end].sum(axis=0,dtype=xp.float64),xp.nan)); start=end
    result['monthly_rainfall']=xp.stack(months)
    host=np.asarray if xp is np else xp.asnumpy
    return {k:host(v) for k,v in result.items()}


def independently_check(lo,hi,pr,result,i,j):
    """Independent scalar-loop oracle for threshold and mean calculations."""
    a,b,c=([float(v) for v in z[:,i,j]] for z in (lo,hi,pr))
    finite=all(np.isfinite(x) and np.isfinite(y) for x,y in zip(a,b))
    crossings=[max(x-y,0) for x,y in zip(a,b) if np.isfinite(x) and np.isfinite(y)]
    assert result['qc_missing_pair_days'][i,j] == len(a)-len(crossings)
    assert result['qc_inverted_days'][i,j] == sum(v>0 for v in crossings)
    np.testing.assert_allclose(result['qc_max_inversion_c'][i,j],max(crossings,default=0),atol=1e-5)
    for tag,(limit,method) in VARIANTS.items():
        if not finite or max(crossings,default=0)>limit:
            assert all(np.isnan(result[tag+'__'+n][i,j]) for n in TEMP)
            continue
        pairs=[]
        for x,y in zip(a,b):
            if x<=y: pairs.append((x,y))
            elif method=='midpoint': pairs.append(((x+y)/2,(x+y)/2))
            else: pairs.append((y,x))
        mean=[(x+y)/2 for x,y in pairs]
        vals=(sum(mean)/len(mean),sum(y>=35 for x,y in pairs),sum(y>=40 for x,y in pairs),
              sum(x>=20 for x,y in pairs),sum(x>=25 for x,y in pairs),sum(max(x-22,0) for x in mean))
        for n,v in zip(TEMP,vals): np.testing.assert_allclose(result[tag+'__'+n][i,j],v,atol=1e-3,rtol=1e-6)
    if all(np.isfinite(z) and z>=0 for z in c):
        v=(sum(c),sum(z>=20 for z in c),sum(z>=50 for z in c),max(c))
        for n,x in zip(RAIN,v): np.testing.assert_allclose(result[n][i,j],x,atol=1e-3,rtol=1e-6)
        start=0
        for month in range(1,13):
            end=start+calendar.monthrange(2000 if len(c)==366 else 2001,month)[1]
            np.testing.assert_allclose(result['monthly_rainfall'][month-1,i,j],sum(c[start:end]),atol=1e-3,rtol=1e-6);start=end
    else:
        assert all(np.isnan(result[n][i,j]) for n in RAIN[:-1])


def main(a):
    import xarray as xr
    xp=np
    if a.device=='gpu':
        import cupy as xp
        if xp.cuda.runtime.getDeviceCount()<1: raise RuntimeError('No GPU')
    out=Path(a.output); report=out.with_suffix('.json')
    if out.exists() or report.exists() or out.suffix!='.npz': raise ValueError('New output path required')
    dates=[(dt.date(a.year,1,1)+dt.timedelta(days=i)).isoformat() for i in range(365+calendar.isleap(a.year))]
    source_attributes=[]; start=time.perf_counter()
    with ExitStack() as stack:
        arrays=[]; transforms=[]
        for var,path in zip(('tasmin','tasmax','pr'),(a.tasmin,a.tasmax,a.pr)):
            ds=stack.enter_context(xr.open_dataset(path,cache=False)); d=ds[var]
            if set(d.dims)!={'time','lat','lon'}: raise ValueError(f'Unexpected {var} dimensions')
            if d.time.dt.calendar not in ('standard','gregorian','proleptic_gregorian') or d.time.dt.strftime('%Y-%m-%d').values.tolist()!=dates:
                raise ValueError(f'{var} lacks the exact complete Gregorian year {a.year}')
            attrs={k:str(v) for k,v in ds.attrs.items() if k in ('title','source','license','observation_id','cmip6_source_id','cmip6_experiment_id','cmip6_variant_label','projection_baseline','projection_period','projection_method')}
            if 'CC BY 4.0' not in attrs.get('license',''): raise ValueError('Unknown licence')
            if a.model!='AGCD':
                expected={'cmip6_source_id':a.model,'cmip6_experiment_id':a.scenario,'cmip6_variant_label':a.member,'observation_id':'AGCD','projection_baseline':'1985-2014','projection_period':'2035-2064'}
                if any(attrs.get(k)!=v for k,v in expected.items()): raise ValueError(f'{var} inconsistent provenance {attrs}')
            elif a.scenario!='historical' or a.member!='v-csiro' or not 1985<=a.year<=2014:
                raise ValueError('Invalid AGCD historical input')
            source_attributes.append(attrs); transforms.append(units(d.attrs.get('units'),var)); arrays.append(d.transpose('time','lat','lon'))
        if a.model=='AGCD' and any('cmip6_source_id' in x for x in source_attributes): raise ValueError('Expected observations, not projections')
        arrays=xr.align(*arrays,join='exact',copy=False); lat=arrays[0].lat.values; lon=arrays[0].lon.values
        if len(lat)!=691 or len(lon)!=886 or not all(np.all(np.isfinite(x)) and (np.all(np.diff(x)>0) or np.all(np.diff(x)<0)) for x in (lat,lon)):
            raise ValueError('Unexpected grid')
        if 3*len(dates)*len(lat)*len(lon)*4>6*1024**3: raise MemoryError('Preload bound exceeded')
        # Convert in place, after exact coordinate and date alignment.
        daily=[]
        for d,(scale,offset) in zip(arrays,transforms):
            z=np.asarray(d.values,dtype=np.float32).copy();z*=scale;z+=offset;daily.append(z)
    fields={}; shape=(len(lat),len(lon)); tiles=0
    for i in range(0,len(lat),a.tile):
        for j in range(0,len(lon),a.tile):
            sl=(slice(i,i+a.tile),slice(j,j+a.tile)); r=tile(*(x[(slice(None),*sl)] for x in daily),xp=xp)
            for name,value in r.items():
                if name not in fields:
                    dtype=np.uint16 if ('days' in name and name.startswith('qc_')) else np.float32
                    fields[name]=np.empty((12,*shape) if name=='monthly_rainfall' else shape,dtype=dtype)
                fields[name][(...,*sl)]=value
            tiles+=1
            if tiles%10==0: print(f'TILES={tiles}',flush=True)
    # Target both invalid and valid cells; random sample is not exhaustive.
    rng=np.random.default_rng(20261228+a.year); chosen=[]
    for mask in (np.isfinite(fields['strict__temperature']),fields['qc_inverted_days']>0,fields['qc_missing_pair_days']>0):
        ij=np.argwhere(mask)
        if len(ij): chosen.extend(ij[rng.choice(len(ij),min(20,len(ij)),replace=False)])
    for i,j in chosen: independently_check(*daily,fields,int(i),int(j))
    valid={tag:int(np.isfinite(fields[tag+'__temperature']).sum()) for tag in VARIANTS}
    bins={str(limit):int(fields[f'qc_days_over_bin_{n}'].sum(dtype=np.int64)) for n,limit in enumerate(LIMITS)}
    meta={'source':SOURCE,'year':a.year,'model':a.model,'scenario':a.scenario,'member':a.member,'period':'1985-2014' if a.model=='AGCD' else '2035-2064','source_attributes':source_attributes,'variants':VARIANTS,'inversion_bin_limits_c':LIMITS,'grid_shape':list(shape),'note':'Exploratory technical outputs. No land mask, property ranks, publication approval or imputation. Temperature candidates require all days finite and maximum pair reversal <= stated threshold; rainfall unchanged.','independent_cells_verified':len(chosen),'valid_temperature_cells':valid,'rainfall_cells':int(np.isfinite(fields['rainfall']).sum()),'inverted_cell_days_over_c':bins,'cells_with_missing_pairs':int((fields['qc_missing_pair_days']>0).sum()),'elapsed_seconds':round(time.perf_counter()-start,1)}
    if not len(chosen) or valid['midpoint_1p0']<100000: raise ValueError('Insufficient comparable grid coverage')
    with tempfile.NamedTemporaryFile(dir=out.parent,suffix='.tmp') as f:
        np.savez_compressed(f,lat=lat,lon=lon,month=np.arange(1,13),metadata=json.dumps(meta),**fields);f.flush();os.link(f.name,out)
    report.write_text(json.dumps(meta,indent=2)+'\n'); print(json.dumps(meta),flush=True)


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for arg in ('tasmin','tasmax','pr','model','scenario','member','output'): p.add_argument('--'+arg,required=True)
    p.add_argument('--year',type=int,required=True);p.add_argument('--device',choices=('cpu','gpu'),default='cpu');p.add_argument('--tile',type=int,choices=(64,128,256),default=128)
    main(p.parse_args())
