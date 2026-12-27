#!/usr/bin/env python3
"""Build a complete per-model 30-year climatology from validated annual NPZs.

No remote access or provisioning. Require exactly one annual file per year,
matching QDC model/member/scenario/source/grid. Missing cells are metric-
specific and stay missing; a partial period cannot look like a climatology.
Interannual SD is not model disagreement or projection uncertainty.
"""
import argparse
import hashlib
import json
from pathlib import Path
import numpy as np

METRICS = ('temperature','hot_days','rainfall','very_hot_days','warm_nights',
           'hot_nights','heavy_rain_days','very_heavy_rain_days',
           'maximum_daily_rain','cooling_degree_days','monthly_rainfall')


def aggregate(paths, first, last):
    if last-first+1 != 30:
        raise ValueError('Exactly 30 calendar years are required')
    paths=list(map(Path,paths))
    if len(paths)!=30 or len(set(paths))!=30:
        raise ValueError('Provide 30 distinct annual input files')
    grid=None; provenance=None; years=set(); states={}; inputs=[]
    for p in paths:
        with np.load(p,allow_pickle=False) as f:
            m=json.loads(str(f['metadata']))
            year=m.pop('year')
            if year not in range(first,last+1) or year in years:
                raise ValueError(f'Duplicate or out-of-period year: {year}')
            years.add(year)
            m.pop('inputs',None)
            if not m.get('pilot') or m.get('qdc_provenance',{}).get('observation_id')!='AGCD':
                raise ValueError('Expected validated QDC AGCD annual products')
            coords=[f[k].copy() for k in ('lat','lon','month')]
            if grid is None: grid,provenance=coords,m
            if m!=provenance or not all(np.array_equal(a,b) for a,b in zip(grid,coords)):
                raise ValueError('Annual inputs have inconsistent metadata or grid')
            if not np.array_equal(coords[2],np.arange(1,13)):
                raise ValueError('Invalid month coordinate')
            shape=(len(coords[0]),len(coords[1]))
            for name in METRICS:
                a=f[name].astype('float64')
                expected=(12,*shape) if name=='monthly_rainfall' else shape
                if a.shape!=expected: raise ValueError(f'Wrong shape for {name}')
                finite=np.isfinite(a)
                if name!='temperature' and (a[finite]<0).any():
                    raise ValueError(f'Negative values in {name}')
                if name not in states:
                    states[name]=(np.zeros(a.shape,np.float64),np.zeros(a.shape,np.float64),np.zeros(a.shape,np.uint8))
                mean,m2,count=states[name]
                # Welford online update, preserves missing masks without storing all years.
                count[finite]+=1
                delta=a[finite]-mean[finite]
                mean[finite]+=delta/count[finite]
                m2[finite]+=delta*(a[finite]-mean[finite])
        with p.open('rb') as f:
            digest=hashlib.sha256()
            for block in iter(lambda:f.read(1024*1024),b''):digest.update(block)
        inputs.append({'year':year,'sha256':digest.hexdigest()})
    if years!=set(range(first,last+1)):raise ValueError('Incomplete period')
    result={}
    coverage={}
    for name,(mean,m2,n) in states.items():
        complete=n==30
        if name=='monthly_rainfall':
            complete_months=complete.all(axis=0)
            complete=np.broadcast_to(complete_months,mean.shape)
        result[name]=np.where(complete,mean,np.nan)
        result[name+'_interannual_sd']=np.where(complete,np.sqrt(np.maximum(m2,0)/29),np.nan)
        result[name+'_valid_years']=n
        coverage[name]=int((complete.all(axis=0) if name=='monthly_rainfall' else complete).sum())
    result.update(lat=grid[0],lon=grid[1],month=grid[2],metadata=json.dumps({
        'period':[first,last],'source':provenance,'input_checksums':sorted(inputs,key=lambda x:x['year']),
        'valid_cells':coverage,'method':'mean of complete calendar-year indicators across 30 years; sample interannual SD; no partial-cell extrapolation; single climate model, not ensemble uncertainty',
        'pilot':True}))
    return result


if __name__=='__main__':
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--first',type=int,required=True);p.add_argument('--last',type=int,required=True)
    p.add_argument('--output',type=Path,required=True);p.add_argument('inputs',nargs='+',type=Path)
    a=p.parse_args()
    if a.output.exists() or a.output.suffix!='.npz':p.error('output must be a new NPZ file')
    data=aggregate(a.inputs,a.first,a.last)
    import tempfile, os
    with tempfile.NamedTemporaryFile(dir=a.output.parent,suffix='.tmp') as f:
        np.savez_compressed(f,**data);f.flush();os.link(f.name,a.output)
    print(json.loads(data['metadata'])['valid_cells'])
