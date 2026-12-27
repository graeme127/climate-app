#!/usr/bin/env python3
"""Offline annual climate-grid pilot. No download, cloud provisioning or web dependencies.

Run a bounded synthetic benchmark first, then separately validate real local
NetCDF inputs before using annual products in the app. NumPy is mandatory;
CuPy and a working CUDA device are optional for --device gpu. xarray and a
NetCDF engine are needed only for the annual command.
"""
import argparse
import calendar
import datetime as dt
import json
import os
from pathlib import Path
import time

import numpy as np


def array_module(device):
    if device == 'cpu':
        return np
    import cupy as cp
    if cp.cuda.runtime.getDeviceCount() < 1:
        raise RuntimeError('No CUDA GPU available')
    return cp


def temperature_factor(units):
    if units in ('K', 'kelvin'):
        return -273.15
    if units in ('degC', 'deg_C', 'degrees_Celsius', 'degree_Celsius', 'Celsius', '°C'):
        return 0.
    raise ValueError(f'Unrecognised temperature units: {units!r}')


def rain_factor(units):
    # Exact daily precipitation amounts, or a mean flux for a whole day.
    if units in ('kg m-2 s-1', 'kg m**-2 s**-1'):
        return 86400.
    if units in ('mm', 'mm/day', 'mm d-1', 'mm day-1', 'kg m-2'):
        return 1.
    raise ValueError(f'Unrecognised precipitation units: {units!r}')


# These are climate indicators, not property damage or flood/fire predictions.
METRICS = {
    'temperature':'degC', 'hot_days':'days/year', 'rainfall':'mm/year',
    'very_hot_days':'days/year', 'warm_nights':'days/year', 'hot_nights':'days/year',
    'heavy_rain_days':'days/year', 'very_heavy_rain_days':'days/year', 'maximum_daily_rain':'mm/day',
    'cooling_degree_days':'degC days/year', 'monthly_rainfall':'mm/month'
}


def annual_tile(tmin, tmax, precip, xp=np, *, min_offset=0., max_offset=0., rain_scale=1., extended=False):
    """Input arrays [daily time, lat, lon], one verified complete calendar year.

    An incomplete cell is missing, never zero or extrapolated. Averages of
    daily min/max are paired, and impossible min/max pairs are rejected.
    Float64 reductions preserve scientific precision until display formatting.
    """
    if tmin.shape != tmax.shape or tmin.shape != precip.shape or len(tmin.shape) != 3:
        raise ValueError('Daily arrays must have the same three-dimensional shape')
    if tmin.shape[0] not in (365, 366):
        raise ValueError('A complete Gregorian calendar year is required')
    lo = xp.asarray(tmin, dtype=xp.float32) + min_offset
    hi = xp.asarray(tmax, dtype=xp.float32) + max_offset
    rain = xp.asarray(precip, dtype=xp.float32) * rain_scale
    paired = xp.isfinite(lo) & xp.isfinite(hi) & (lo <= hi)
    heat_ok = xp.isfinite(hi) & ~(xp.isfinite(lo) & (lo > hi))
    rain_ok = xp.isfinite(rain) & (rain >= 0)
    temp = xp.where(paired.all(axis=0), xp.sum((lo+hi)*.5, axis=0, dtype=xp.float64)/lo.shape[0], xp.nan)
    heat = xp.where(heat_ok.all(axis=0), (hi >= 35.).sum(axis=0), xp.nan)
    rainfall = xp.where(rain_ok.all(axis=0), xp.sum(rain, axis=0, dtype=xp.float64), xp.nan)
    host = np.asarray if xp is np else xp.asnumpy
    values = (temp, heat, rainfall)
    if extended:
        min_ok = xp.isfinite(lo) & ~(xp.isfinite(hi) & (lo > hi))
        valid_hi, valid_lo, valid_rain = heat_ok.all(axis=0), min_ok.all(axis=0), rain_ok.all(axis=0)
        def count(data, threshold, valid):
            return xp.where(valid, (data >= threshold).sum(axis=0), xp.nan)
        # Daily degree-days above 22°C (illustrative cooling demand proxy, not kWh).
        cooling = xp.where(paired.all(axis=0), xp.maximum((lo+hi)*.5-22.,0.).sum(axis=0,dtype=xp.float64), xp.nan)
        # Monthly sums permit correctly combining Dec-Jan-Feb across calendar years
        # in a later climatology step. Never treat DJF as a single-year interval.
        months, start = [], 0
        for month in range(1,13):
            end=start+calendar.monthrange(2000 if lo.shape[0]==366 else 2001,month)[1]
            months.append(xp.where(rain_ok[start:end].all(axis=0),rain[start:end].sum(axis=0,dtype=xp.float64),xp.nan))
            start=end
        values += (count(hi,40.,valid_hi),count(lo,20.,valid_lo),count(lo,25.,valid_lo),
                   count(rain,20.,valid_rain),count(rain,50.,valid_rain),
                   xp.where(valid_rain,rain.max(axis=0),xp.nan),cooling,xp.stack(months))
    return tuple(host(a) for a in values)


def benchmark(size, repeat, compare_gpu):
    # 3 x 365 x 128 x 128 float32 ~72 MB by default, independent of web requests.
    rng = np.random.default_rng(42)
    shape = (365, size, size)
    lo = rng.uniform(5, 30, shape).astype('float32')
    hi = lo + rng.uniform(5, 15, shape).astype('float32')
    rain = rng.exponential(2, shape).astype('float32')
    lo[0, 0, 0] = np.nan
    rain[0, 0, 1] = np.nan
    args = (lo, hi, rain)
    expected = annual_tile(*args,extended=True)
    results = {}
    for device in (('cpu', 'gpu') if compare_gpu else ('cpu',)):
        xp = array_module(device)
        actual = annual_tile(*args, xp=xp,extended=True)
        for a, b in zip(expected, actual):
            np.testing.assert_allclose(a, b, rtol=1e-6, atol=1e-5, equal_nan=True)
        times = []
        for _ in range(repeat):
            start = time.perf_counter()
            annual_tile(*args, xp=xp,extended=True)  # includes host<->device transfer
            times.append(time.perf_counter()-start)
        results[device] = round(float(np.median(times)), 4)
    print(json.dumps({'synthetic': True, 'tile_shape': shape, 'median_seconds': results,
                      'gpu_speedup': round(results['cpu']/results['gpu'], 2) if results.get('gpu', 0) else None,
                      'note': 'Not an end-to-end NetCDF or cloud cost benchmark.'}, indent=2))


def annual(args):
    import xarray as xr
    from contextlib import ExitStack
    year = args.year
    xp = array_module(args.device)
    # Reject existing output: annual files are immutable and version-specific.
    output = Path(args.output)
    if output.exists() or output.suffix != '.npz':
        raise ValueError('Output must be a new .npz path')
    if args.model.strip() == '' or args.scenario.strip() == '' or args.source.strip() == '':
        raise ValueError('Explicit model, scenario and dataset citation required')
    dates = [(dt.date(year,1,1)+dt.timedelta(days=i)).isoformat() for i in range(365+calendar.isleap(year))]
    with ExitStack() as stack:
        arrays = []
        provenance = []
        for path, var in zip((args.tasmin,args.tasmax,args.pr), ('tasmin','tasmax','pr')):
            ds = stack.enter_context(xr.open_dataset(path, decode_times=True, mask_and_scale=True, cache=False))
            keys=('cmip6_source_id','cmip6_experiment_id','cmip6_variant_label','observation_id','projection_baseline','projection_period','projection_method','license')
            attrs={k:ds.attrs.get(k) for k in keys}
            if attrs['cmip6_source_id'] != args.model or attrs['cmip6_experiment_id'] != args.scenario:
                raise ValueError(f'{var}: model/scenario metadata does not match requested values')
            if any(not isinstance(x,str) or not x.strip() for x in attrs.values()):
                raise ValueError(f'{var}: incomplete QDC provenance')
            provenance.append(attrs)
            da = ds[var]
            if set(da.dims) != {'time','lat','lon'}:
                raise ValueError(f'{var}: expected time, lat, lon dimensions; verify source format')
            if da.time.dt.calendar not in ('standard','gregorian','proleptic_gregorian'):
                raise ValueError(f'{var}: unsupported calendar, no implicit conversion')
            if da.time.dt.strftime('%Y-%m-%d').values.tolist() != dates:
                raise ValueError(f'{var}: missing, duplicate or unordered days in {year}')
            da = da.transpose('time','lat','lon')
            arrays.append(da)
        if any(p != provenance[0] for p in provenance[1:]):
            raise ValueError('Model run, observational reference, projection period, method or licence mismatch')
        a,b,c = xr.align(*arrays, join='exact', copy=False)
        for dim in ('lat','lon'):
            coords = a[dim].values
            if coords.ndim != 1 or len(coords)==0 or not np.all(np.isfinite(coords)) or not (np.all(np.diff(coords)>0) or np.all(np.diff(coords)<0)):
                raise ValueError(f'Invalid {dim} coordinate')
        offsets = dict(min_offset=temperature_factor(a.attrs.get('units')),max_offset=temperature_factor(b.attrs.get('units')),rain_scale=rain_factor(c.attrs.get('units')))
        shape=(a.sizes['lat'],a.sizes['lon'])
        fields={name:np.full(((12,)+shape if name=='monthly_rainfall' else shape),np.nan) for name in METRICS}
        start = time.perf_counter()
        # Some NetCDF archives chunk by entire daily maps. Reading spatial tiles
        # straight from each file may decompress the same chunks repeatedly.
        # Preload once when the worker has explicitly budgeted enough memory;
        # the actual GPU computation is still tiled.
        preloaded=None
        if args.preload:
            estimate=3*len(dates)*int(np.prod(shape))*4
            if estimate>6*1024**3:
                raise MemoryError('Preloaded input exceeds the 6 GiB hard limit')
            meminfo=Path('/proc/meminfo')
            if meminfo.exists():
                available=int(next(s.split()[1] for s in meminfo.read_text().splitlines() if s.startswith('MemAvailable:')))*1024
                if available<estimate*1.5+2*1024**3:
                    raise MemoryError('Not enough host memory for bounded full-grid preloading')
            preloaded=tuple(np.asarray(d.values,dtype=np.float32) for d in (a,b,c))
            print(json.dumps({'preloaded_input_bytes':sum(x.nbytes for x in preloaded),'preload_seconds':round(time.perf_counter()-start,2)}),flush=True)
        tiles=0
        for i in range(0,a.sizes['lat'],args.tile):
            for j in range(0,a.sizes['lon'],args.tile):
                sl = dict(lat=slice(i,i+args.tile),lon=slice(j,j+args.tile))
                tile_data=tuple(x[:,sl['lat'],sl['lon']] for x in preloaded) if preloaded is not None else tuple(d.isel(**sl).values for d in (a,b,c))
                data = annual_tile(*tile_data,xp=xp,extended=True,**offsets)
                tiles+=1
                if tiles%10==0:
                    print(json.dumps({'tiles_completed':tiles,'elapsed_seconds':round(time.perf_counter()-start,2)}),flush=True)
                for field, values in zip(fields.values(),data):
                    field[...,sl['lat'],sl['lon']] = values
        metadata = {'source':args.source,'model':args.model,'scenario':args.scenario,'year':year,
                    'calendar':a.time.dt.calendar,'units':METRICS,'qdc_provenance':provenance[0],
                    'method':'paired daily min/max; Tmax >=35 and >=40 C; Tmin >=20 and >=25 C; rainfall totals, maximum, >=20 and >=50 mm daily counts; degree days above 22 C; missing data preserved',
                    'inputs':[Path(p).name for p in (args.tasmin,args.tasmax,args.pr)],'pilot':True}
        # An incomplete or failed write must not look like a completed product.
        import tempfile
        with tempfile.NamedTemporaryFile(dir=output.parent,prefix=output.name+'.',suffix='.tmp') as f:
            np.savez_compressed(f, lat=a.lat.values,lon=a.lon.values,month=np.arange(1,13),metadata=json.dumps(metadata),**fields)
            f.flush()
            os.link(f.name,output)
        print(json.dumps({'output':str(output),'valid_cells':{name:int(np.isfinite(x).all(axis=0).sum() if x.ndim==3 else np.isfinite(x).sum()) for name,x in fields.items()}, 'elapsed_seconds':round(time.perf_counter()-start,2)}))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands=parser.add_subparsers(dest='command',required=True)
    bench=commands.add_parser('benchmark')
    bench.add_argument('--tile',type=int,default=128,choices=(16,32,64,128,256))
    bench.add_argument('--repeat',type=int,default=3,choices=range(1,11))
    bench.add_argument('--compare-gpu',action='store_true')
    run=commands.add_parser('annual')
    for arg in ('tasmin','tasmax','pr','source','model','scenario','output'):
        run.add_argument('--'+arg,required=True)
    run.add_argument('--year',required=True,type=int,choices=range(1900,2101))
    run.add_argument('--tile',type=int,default=64,choices=(16,32,64,128,256))
    run.add_argument('--device',choices=('cpu','gpu'),default='cpu')
    run.add_argument('--preload',action='store_true',help='Preload verified daily inputs once into bounded host memory')
    args=parser.parse_args()
    if args.command=='benchmark':
        benchmark(args.tile,args.repeat,args.compare_gpu)
    else:
        annual(args)


if __name__=='__main__':
    main()
