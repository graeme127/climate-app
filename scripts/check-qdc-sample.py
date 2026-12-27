#!/usr/bin/env python3
"""Independent check for small NCSS classic-NetCDF samples (NumPy/SciPy only).
Does not download, provision a GPU, or publish climate data. Inputs must be
matched QDC annual subsets, not large archives. GPU comparison optional.
"""
import argparse
import calendar
import datetime as dt
import importlib.util
import json
from pathlib import Path
import time

import numpy as np
from scipy.io import netcdf_file

spec=importlib.util.spec_from_file_location('grid_pilot',Path(__file__).with_name('climate-grid-pilot.py'))
pilot=importlib.util.module_from_spec(spec)
spec.loader.exec_module(pilot)


def read_sample(path,var,year):
    if Path(path).stat().st_size>8*1024*1024:
        raise ValueError('This check accepts only small classic NetCDF subsets (max 8 MiB per input)')
    with netcdf_file(path,'r',mmap=False,maskandscale=True) as f:
        keys=('cmip6_source_id','cmip6_experiment_id','cmip6_variant_label','observation_id','projection_baseline','projection_period','projection_method','license')
        attrs={key:getattr(f,key).decode('utf-8') for key in keys}
        v=f.variables[var]
        if v.dimensions!=('time','lat','lon'):
            raise ValueError('Unexpected coordinate dimensions')
        t=f.variables['time']
        if t.units!=b'days since 1850-01-01' or t.calendar!=b'proleptic_gregorian':
            raise ValueError('Unexpected calendar or date units, inspect actual metadata')
        first=(dt.date(year,1,1)-dt.date(1850,1,1)).days
        np.testing.assert_array_equal(t.data,np.arange(first,first+365+calendar.isleap(year)))
        unit=v.units.decode('utf-8')
        data=np.ma.filled(v[:],np.nan).astype(np.float64)
        return attrs,unit,data,np.array(f.variables['lat'][:]),np.array(f.variables['lon'][:])


def verify(paths,year,device):
    inputs=[read_sample(path,var,year) for path,var in zip(paths,('tasmin','tasmax','pr'))]
    meta=inputs[0][0]
    if meta['observation_id']!='AGCD' or meta['projection_baseline']!='1985-2014':
        raise ValueError('Expected AGCD and its matching 1985–2014 baseline')
    for item in inputs[1:]:
        if item[0]!=meta:
            raise ValueError('Inputs have different model-run provenance')
        np.testing.assert_array_equal(item[3],inputs[0][3])
        np.testing.assert_array_equal(item[4],inputs[0][4])
    lo,hi,rain=(x[2] for x in inputs)
    lat,lon=inputs[0][3:]
    offset_lo=pilot.temperature_factor(inputs[0][1]); offset_hi=pilot.temperature_factor(inputs[1][1]); factor=pilot.rain_factor(inputs[2][1])
    start=time.perf_counter()
    out=dict(zip(pilot.METRICS,pilot.annual_tile(lo,hi,rain,min_offset=offset_lo,max_offset=offset_hi,rain_scale=factor,extended=True)))
    elapsed=time.perf_counter()-start
    # Independently calculate each metric for every complete, valid source cell
    # using per-cell NumPy rather than the production tiled reduction. Preserve
    # any metric-specific missing cells in the output; never extrapolate.
    checked=0
    for i in range(len(lat)):
        for j in range(len(lon)):
            x=lo[:,i,j]+offset_lo; y=hi[:,i,j]+offset_hi; z=rain[:,i,j]*factor
            if not (np.isfinite(x).all() and np.isfinite(y).all() and np.isfinite(z).all() and (x<=y).all() and (z>=0).all()):
                continue
            mean=(x+y)/2
            expected={'temperature':mean.mean(),'hot_days':np.count_nonzero(y>=35),'rainfall':z.sum(),
                      'very_hot_days':np.count_nonzero(y>=40),'warm_nights':np.count_nonzero(x>=20),'hot_nights':np.count_nonzero(x>=25),
                      'heavy_rain_days':np.count_nonzero(z>=20),'very_heavy_rain_days':np.count_nonzero(z>=50),'maximum_daily_rain':z.max(),
                      'cooling_degree_days':np.maximum(mean-22,0).sum()}
            for name,value in expected.items():np.testing.assert_allclose(out[name][i,j],value,rtol=1e-6,atol=1e-4)
            months=np.repeat(np.arange(1,13),[calendar.monthrange(year,m)[1] for m in range(1,13)])
            np.testing.assert_allclose(out['monthly_rainfall'][:,i,j],[z[months==m].sum() for m in range(1,13)],rtol=1e-6,atol=1e-4)
            checked+=1
    if checked==0:raise ValueError('No full valid cells independently checked')
    timing={'cpu_kernel_seconds':elapsed}
    if device=='gpu':
        xp=pilot.array_module('gpu')
        # Warm CUDA before timing and compare full metric arrays (including NaNs).
        gpu=lambda:pilot.annual_tile(lo,hi,rain,xp=xp,min_offset=offset_lo,max_offset=offset_hi,rain_scale=factor,extended=True)
        gpu();start=time.perf_counter();result=gpu();timing['gpu_kernel_seconds']=time.perf_counter()-start
        for a,b in zip(out.values(),result):np.testing.assert_allclose(a,b,rtol=1e-6,atol=1e-4,equal_nan=True)
    print(json.dumps({'source_provenance':meta,'year':year,'grid_shape':[len(lat),len(lon)],'daily_records':len(lo),
                       'independently_verified_complete_cells':checked,'metrics':list(out),**timing,
                       'note':'Single model-year sample, not a 30-year property climate projection or cloud-cost benchmark.'},indent=2))


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    for v in ('tasmin','tasmax','pr'):p.add_argument('--'+v,required=True)
    p.add_argument('--year',required=True,type=int);p.add_argument('--device',choices=('cpu','gpu'),default='cpu')
    a=p.parse_args();verify([a.tasmin,a.tasmax,a.pr],a.year,a.device)
