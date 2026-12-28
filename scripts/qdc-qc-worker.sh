#!/bin/bash
# Bounded disposable EC2 worker. Scope uploads to qdc-qc-v1/ only.
set -euo pipefail
exec > >(tee -a /var/log/climometer-qc.log /dev/console) 2>&1
shutdown -h +10
: "${CLIMOMETER_BUCKET:?}" "${CLIMOMETER_MODEL:?}" "${CLIMOMETER_SCENARIO:?}" "${CLIMOMETER_MEMBER:?}"
model=$CLIMOMETER_MODEL; scenario=$CLIMOMETER_SCENARIO; member=$CLIMOMETER_MEMBER
case "$model/$scenario/$member" in
  ACCESS-CM2/ssp245/r4i1p1f1|ACCESS-CM2/ssp585/r4i1p1f1|ACCESS-ESM1-5/ssp245/r6i1p1f1) first=2035; last=2064; sample=2043;;
  AGCD/historical/v-csiro) first=1985; last=2014; sample=2005;;
  *) echo 'Unapproved model/scenario'; exit 2;;
esac
[[ "$CLIMOMETER_BUCKET" = climometer-qdc-20261228-6a8cf147 ]]
shutdown -c; shutdown -h +240
started=$SECONDS
export PIP_DISABLE_PIP_VERSION_CHECK=1 PIP_NO_INPUT=1 PYTHONDONTWRITEBYTECODE=1 AWS_DEFAULT_REGION=us-east-1
mkdir -p /tmp/climometer-qc-v1; cd /tmp/climometer-qc-v1
prefix="qdc-qc-v1/$model/$scenario/$member"
upload() {
  timeout 180 env/bin/python - "$1" "$2" <<'PY'
import sys,os,boto3
from botocore.config import Config
boto3.client('s3',region_name='us-east-1',config=Config(connect_timeout=15,read_timeout=60,retries={'max_attempts':3})).upload_file(sys.argv[1],os.environ['CLIMOMETER_BUCKET'],sys.argv[2],ExtraArgs={'ServerSideEncryption':'AES256'})
PY
}
finish() {
  rc=$?; trap - EXIT; echo "QC_WORKER_FINISHED exit=$rc"
  if [ -x env/bin/python ]; then upload /var/log/climometer-qc.log "$prefix/worker.log" || true; fi
  sync; sleep 30; shutdown -h now
}
trap finish EXIT
nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv,noheader
export DEBIAN_FRONTEND=noninteractive
if ! python3 -m venv env; then timeout 480 apt-get update -q; timeout 480 apt-get install -y python3.10-venv; python3 -m venv env; fi
timeout 900 env/bin/python -m pip install --quiet numpy scipy xarray netCDF4 h5netcdf cupy-cuda12x boto3
curl -fsSL --max-time 60 --max-filesize 2097152 -o qdc-qc-ensemble.py https://raw.githubusercontent.com/graeme127/climate-app/c77e5c14a11a01539485cc01907dd6ad8d1d3509/scripts/qdc-qc-ensemble.py
echo '650dfcac468630d42ca4a2d1d8a55a40258a493e63f55ff2d75d914fd3ba9be1  qdc-qc-ensemble.py' | sha256sum -c -
echo QC_WORKER_STARTED "$model/$scenario/$member"
run_year() {
  local y=$1 var method period rel url expected
  rm -f tasmin.nc tasmax.nc pr.nc qc.npz qc.json inputs.sha256 outputs.sha256
  echo "BEGIN_QC_YEAR $y $(date -u --iso-8601=seconds)"
  for var in tasmin tasmax pr; do
    if [ "$model" = AGCD ]; then
      rel="obs/historical/v-csiro/day/$var/AUS-05/1985-2014/v20241104/${var}_day_AGCD_historical_v-csiro_AUS-05_${y}.nc"
    else
      method=qdc-additive-monthly-q100-linear; if [ "$var" = pr ]; then method=qdc-multiplicative-monthly-q100-linear-maxaf5-annual-change-matched; fi
      rel="$model/$scenario/$member/day/$var/AUS-05/2035-2064/v20241104/${var}_day_${model}_${scenario}_${member}_AUS-05_${y}_${method}_AGCD-baseline-1985-2014_model-baseline-1985-2014.nc"
    fi
    if [ "$var" = tasmin ]; then
      expected=$(env/bin/python -c "import calendar;print(365+calendar.isleap($y))") || return 1
      curl -fsSL --max-time 40 "https://data-cbr.csiro.au/thredds/dodsC/catch_all/qdc-cmip6/ssp-data/AGCD/$rel.dds" -o calendar.dds || return 1
      if ! grep -Eq "time\[time = $expected\]" calendar.dds; then echo "SOURCE_CALENDAR_INCOMPLETE $y expected=$expected"; head -12 calendar.dds; return 1; fi
    fi
    url="https://data-cbr.csiro.au/thredds/fileServer/catch_all/qdc-cmip6/ssp-data/AGCD/$rel"
    echo "DOWNLOAD $var $y"
    curl -fsSL --proto '=https' --max-time 900 --retry 1 --retry-delay 3 --max-filesize 1200000000 -o "$var.nc" "$url" || return 1
  done
  sha256sum tasmin.nc tasmax.nc pr.nc > inputs.sha256 || return 1
  timeout 1200 env/bin/python qdc-qc-ensemble.py --model "$model" --scenario "$scenario" --member "$member" --year "$y" --tasmin tasmin.nc --tasmax tasmax.nc --pr pr.nc --device gpu --output qc.npz || return 1
  sha256sum qc.npz qc.json > outputs.sha256 || return 1
  for f in qc.npz inputs.sha256 outputs.sha256 qc.json; do upload "$f" "$prefix/$y/$f" || return 1; done
  echo "QC_YEAR_SAVED $y"
  rm -f tasmin.nc tasmax.nc pr.nc qc.npz qc.json inputs.sha256 outputs.sha256
}
# Require a verified first real year before completing the remaining queue.
if ! run_year "$sample"; then echo "FIRST_YEAR_FAILED $sample"; exit 1; fi
for y in $(seq "$first" "$last"); do
  [ "$y" -ne "$sample" ] || continue
  if (( SECONDS-started > 210*60 )); then echo 'TIME_BUDGET_STOP before year' "$y"; break; fi
  if ! run_year "$y"; then echo "QC_YEAR_FAILED $y; stopped to avoid silently dropping additional years"; exit 1; fi
done
