#!/bin/bash
# CLI user data for a disposable GPU worker only. Launch with shutdown behavior terminate.
# CLIMOMETER_BUCKET must be supplied by the launch wrapper.
set -euo pipefail
exec > >(tee -a /var/log/climometer-qdc.log /dev/console) 2>&1
# Install a fallback timer before accepting run parameters.
shutdown -h +10
first_year=${CLIMOMETER_START_YEAR:-2035}
last_year=${CLIMOMETER_END_YEAR:-2037}
max_minutes=${CLIMOMETER_MAX_MINUTES:-120}
[[ "$first_year" =~ ^20[0-9][0-9]$ && "$last_year" =~ ^20[0-9][0-9]$ && "$max_minutes" =~ ^[1-9][0-9]{1,2}$ ]]
(( first_year >= 2035 && last_year <= 2064 && first_year <= last_year && max_minutes >= 30 && max_minutes <= 240 ))
shutdown -c
shutdown -h "+$max_minutes"
started=$SECONDS
export PYTHONDONTWRITEBYTECODE=1 PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_INPUT=1 AWS_DEFAULT_REGION=us-east-1
mkdir -p /tmp/climometer-qdc
cd /tmp/climometer-qdc
upload() {
  env/bin/python - "$1" "$2" <<'PY'
import sys, boto3, os
from botocore.config import Config
boto3.client('s3',region_name='us-east-1',config=Config(connect_timeout=15,read_timeout=60,retries={'max_attempts':3})).upload_file(sys.argv[1],os.environ['CLIMOMETER_BUCKET'],'qdc-pilot/'+sys.argv[2],ExtraArgs={'ServerSideEncryption':'AES256'})
PY
}
finish() {
  rc=$?
  trap - EXIT
  echo "CLIMOMETER_QDC_FINISHED exit=$rc"
  if [ -x env/bin/python ]; then timeout 150 env/bin/python -c "import boto3" && upload /var/log/climometer-qdc.log "logs/worker-$first_year-$last_year.log" || true; fi
  sync
  sleep 45
  shutdown -h now
}
trap finish EXIT
echo CLIMOMETER_QDC_STARTED
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
export DEBIAN_FRONTEND=noninteractive
if ! python3 -m venv env; then
  timeout 480 apt-get update -q
  timeout 480 apt-get install -y python3.10-venv
  python3 -m venv env
fi
timeout 600 env/bin/python -m pip install --quiet numpy scipy xarray netCDF4 h5netcdf cupy-cuda12x boto3
curl -fsSL --proto '=https' --max-time 60 --max-filesize 2097152 -o climate-grid-pilot.py https://raw.githubusercontent.com/graeme127/climate-app/355da777577818039bbf5e29f238f044b9aa3d2d/scripts/climate-grid-pilot.py
echo '50868f54cf9dc719b89189414a7cde415a2eaf3ecc8495d875e256da014a7fca  climate-grid-pilot.py' | sha256sum -c -
cat > verify.py <<'PY'
import sys, calendar, json, numpy as np, xarray as xr
from pathlib import Path
from contextlib import ExitStack
year=int(sys.argv[1]); path=sys.argv[2]
out=np.load(path,allow_pickle=False); meta=json.loads(str(out['metadata']))
assert meta['year']==year and meta['model']=='ACCESS-CM2' and meta['scenario']=='ssp245'
assert meta['qdc_provenance']['observation_id']=='AGCD' and meta['qdc_provenance']['projection_baseline']=='1985-2014'
names=['temperature','hot_days','rainfall','very_hot_days','warm_nights','hot_nights','heavy_rain_days','very_heavy_rain_days','maximum_daily_rain','cooling_degree_days']
data={k:out[k] for k in [*names,'monthly_rainfall']}
valid=np.logical_and.reduce([np.isfinite(data[n]) for n in names])
assert valid.sum()>100000
ij=np.argwhere(valid); rng=np.random.default_rng(20261228+year)
chosen=ij[rng.choice(len(ij),size=20,replace=False)]
with ExitStack() as stack:
    a,b,c=[stack.enter_context(xr.open_dataset(v+'.nc',cache=False))[v] for v in ('tasmin','tasmax','pr')]
    # Read each NetCDF array once; avoid decompressing all daily map chunks
    # for every independently checked point. Memory is bounded as in the worker.
    tasmin_units, tasmax_units = a.units, b.units
    expected=3*a.size*4
    assert expected<=6*1024**3
    data_arrays=tuple(np.asarray(d.transpose('time','lat','lon').values,dtype='float32') for d in (a,b,c))
    for i,j in chosen:
        x,y,z=(np.asarray(d[:,int(i),int(j)],dtype='float64') for d in data_arrays)
        for arr,d in [(x,a),(y,b)]:
            if d.units in ('K','kelvin'):arr-=273.15
        if c.units in ('kg m-2 s-1','kg m**-2 s**-1'):z*=86400
        assert np.isfinite(x).all() and np.isfinite(y).all() and np.isfinite(z).all() and (x<=y).all() and (z>=0).all()
        mean=(x+y)/2
        expect=(mean.mean(),(y>=35).sum(),z.sum(),(y>=40).sum(),(x>=20).sum(),(x>=25).sum(),(z>=20).sum(),(z>=50).sum(),z.max(),np.maximum(mean-22,0).sum())
        for k,v in zip(names,expect):np.testing.assert_allclose(data[k][i,j],v,atol=1e-3,rtol=1e-6)
        months=np.repeat(np.arange(1,13),[calendar.monthrange(year,m)[1] for m in range(1,13)])
        np.testing.assert_allclose(data['monthly_rainfall'][:,i,j],[z[months==m].sum() for m in range(1,13)],atol=1e-3,rtol=1e-6)
# Exact tie-preserving empirical cumulative distributions: unweighted valid grid cells,
# NOT property distributions, area weights, or an overall property risk score.
ranks={}
counts={}
for k in names:
    metric=data[k]; mask=np.isfinite(metric); v=metric[mask]; ordered=np.sort(v)
    counts[k]=int(len(v)); assert len(v)>100000
    lo=np.full(metric.shape,np.nan,dtype='float32'); hi=lo.copy()
    lo[mask]=np.searchsorted(ordered,v,'left')/len(v)
    hi[mask]=np.searchsorted(ordered,v,'right')/len(v)
    ranks[k+'_lower']=lo; ranks[k+'_upper']=hi
np.savez_compressed('grid-cell-percentile.npz',lat=out['lat'],lon=out['lon'],metadata=json.dumps({'source':meta,'reference':'all valid model-grid cells, unweighted; single model-year; raw index percentiles, not risk or property ranks','rank_interval':'fraction strictly below to fraction at or below','valid_cells':counts}),**ranks)
# Report coverage reasons, not an inference that every valid cell is land.
lo,hi,rain=data_arrays
paired_missing=(~np.isfinite(lo)|~np.isfinite(hi)).any(axis=0)
offset_a=-273.15 if tasmin_units in ('K','kelvin') else 0.
offset_b=-273.15 if tasmax_units in ('K','kelvin') else 0.
inconsistent=((lo+offset_a)>(hi+offset_b)).any(axis=0)
rain_missing=(~np.isfinite(rain)|(rain<0)).any(axis=0)
quality={'grid_cells':int(valid.size),'temperature_cells_with_missing_days':int(paired_missing.sum()),'temperature_cells_with_inconsistent_pairs':int(inconsistent.sum()),'rain_cells_with_missing_or_negative_days':int(rain_missing.sum()),'note':'No land-area or address mask applied; all valid model-grid cell percentiles are a provisional technical statistic.'}
report={'year':year,'coverage_quality':quality,'valid_cells':counts,'all_metrics_valid_cells':int(valid.sum()),'independent_cells_verified':len(chosen),'grid_shape':list(valid.shape),'data_provenance':meta,'status':'validated annual pilot; not a climatology'}
Path('validation.json').write_text(json.dumps(report,indent=2)+'\n')
print(json.dumps(report))
PY
for ((year=first_year; year<=last_year; year++)); do
  # Reserve 20 minutes for the next year; the hard shutdown timer applies regardless.
  if (( year > first_year && SECONDS-started > (max_minutes-20)*60 )); then echo "Stopping before next year: time budget"; break; fi
  echo "BEGIN_YEAR $year at $(date -u --iso-8601=seconds)"
  for var in tasmin tasmax pr; do
    method=qdc-additive-monthly-q100-linear
    if [ "$var" = pr ]; then method=qdc-multiplicative-monthly-q100-linear-maxaf5-annual-change-matched; fi
    url="https://data-cbr.csiro.au/thredds/fileServer/catch_all/qdc-cmip6/ssp-data/AGCD/ACCESS-CM2/ssp245/r4i1p1f1/day/$var/AUS-05/2035-2064/v20241104/${var}_day_ACCESS-CM2_ssp245_r4i1p1f1_AUS-05_${year}_${method}_AGCD-baseline-1985-2014_model-baseline-1985-2014.nc"
    echo "DOWNLOAD $var $year"
    curl -fSsL --proto '=https' --max-time 1000 --retry 1 --max-filesize 1200000000 -o "$var.nc" "$url"
    stat -c '%n %s bytes' "$var.nc"
  done
  sha256sum tasmin.nc tasmax.nc pr.nc > inputs.sha256
  timeout 1200 env/bin/python climate-grid-pilot.py annual --tasmin tasmin.nc --tasmax tasmax.nc --pr pr.nc --source 'CSIRO QDC-CMIP6 AGCD 5km daily projections v20241104 https://researchdata.edu.au/application-ready-quantile-5km-grid/3651925' --model ACCESS-CM2 --scenario ssp245 --year "$year" --tile 128 --device gpu --preload --output annual.npz
  timeout 300 env/bin/python verify.py "$year" annual.npz
  sha256sum annual.npz grid-cell-percentile.npz validation.json > outputs.sha256
  for f in annual.npz grid-cell-percentile.npz inputs.sha256 outputs.sha256 validation.json; do
    upload "$f" "ACCESS-CM2/ssp245/$year/$f"
  done
  echo "CLIMOMETER_YEAR_SAVED $year"
  rm -f tasmin.nc tasmax.nc pr.nc annual.npz grid-cell-percentile.npz inputs.sha256 outputs.sha256 validation.json
done
