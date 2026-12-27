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
    if units in ('degC', 'degrees_Celsius', 'degree_Celsius', 'Celsius', '°C'):
        return 0.
    raise ValueError(f'Unrecognised temperature units: {units!r}')


def rain_factor(units):
    # Exact daily precipitation amounts, or a mean flux for a whole day.
    if units in ('kg m-2 s-1', 'kg m**-2 s**-1'):
        return 86400.
    if units in ('mm', 'mm/day', 'mm d-1', 'mm day-1', 'kg m-2'):
        return 1.
    raise ValueError(f'Unrecognised precipitation units: {units!r}')


def annual_tile(tmin, tmax, precip, xp=np, *, min_offset=0., max_offset=0., rain_scale=1.):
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
    return tuple(host(a) for a in (temp, heat, rainfall))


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
    expected = annual_tile(*args)
    results = {}
    for device in (('cpu', 'gpu') if compare_gpu else ('cpu',)):
        xp = array_module(device)
        actual = annual_tile(*args, xp=xp)
        for a, b in zip(expected, actual):
            np.testing.assert_allclose(a, b, rtol=1e-6, atol=1e-5, equal_nan=True)
        times = []
        for _ in range(repeat):
            start = time.perf_counter()
            annual_tile(*args, xp=xp)  # includes host<->device transfer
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
        for path, var in zip((args.tasmin,args.tasmax,args.pr), ('tasmin','tasmax','pr')):
            ds = stack.enter_context(xr.open_dataset(path, decode_times=True, mask_and_scale=True))
            da = ds[var]
            if set(da.dims) != {'time','lat','lon'}:
                raise ValueError(f'{var}: expected time, lat, lon dimensions; verify source format')
            if da.time.dt.calendar not in ('standard','gregorian','proleptic_gregorian'):
                raise ValueError(f'{var}: unsupported calendar, no implicit conversion')
            if da.time.dt.strftime('%Y-%m-%d').values.tolist() != dates:
                raise ValueError(f'{var}: missing, duplicate or unordered days in {year}')
            da = da.transpose('time','lat','lon')
            arrays.append(da)
        a,b,c = xr.align(*arrays, join='exact', copy=False)
        for dim in ('lat','lon'):
            coords = a[dim].values
            if coords.ndim != 1 or len(coords)==0 or not np.all(np.isfinite(coords)) or not (np.all(np.diff(coords)>0) or np.all(np.diff(coords)<0)):
                raise ValueError(f'Invalid {dim} coordinate')
        offsets = dict(min_offset=temperature_factor(a.attrs.get('units')),max_offset=temperature_factor(b.attrs.get('units')),rain_scale=rain_factor(c.attrs.get('units')))
        fields = [np.full((a.sizes['lat'], a.sizes['lon']), np.nan) for _ in range(3)]
        start = time.perf_counter()
        for i in range(0,a.sizes['lat'],args.tile):
            for j in range(0,a.sizes['lon'],args.tile):
                sl = dict(lat=slice(i,i+args.tile),lon=slice(j,j+args.tile))
                data = annual_tile(*(d.isel(**sl).values for d in (a,b,c)),xp=xp,**offsets)
                for field, values in zip(fields,data):
                    field[sl['lat'],sl['lon']] = values
        metadata = {'source':args.source,'model':args.model,'scenario':args.scenario,'year':year,
                    'calendar':a.time.dt.calendar,'units':{'temperature':'degC','hot_days':'days/year','rainfall':'mm/year'},
                    'method':'mean of paired daily min/max; daily max >=35 C; total annual precipitation; complete daily coverage required per metric',
                    'inputs':[Path(p).name for p in (args.tasmin,args.tasmax,args.pr)],'pilot':True}
        # An incomplete or failed write must not look like a completed product.
        import tempfile
        with tempfile.NamedTemporaryFile(dir=output.parent,prefix=output.name+'.',suffix='.tmp') as f:
            np.savez_compressed(f, lat=a.lat.values,lon=a.lon.values,temperature=fields[0],hot_days=fields[1],rainfall=fields[2],metadata=json.dumps(metadata))
            f.flush()
            os.link(f.name,output)
        print(json.dumps({'output':str(output),'valid_cells':[int(np.isfinite(x).sum()) for x in fields], 'elapsed_seconds':round(time.perf_counter()-start,2)}))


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
    args=parser.parse_args()
    if args.command=='benchmark':
        benchmark(args.tile,args.repeat,args.compare_gpu)
    else:
        annual(args)


if __name__=='__main__':
    main()
