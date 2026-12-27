#!/usr/bin/env python3
"""Add Climometer's public domains to the existing Nginx site without changing its release.

Run as root on the server. Re-run after DNS propagation to finish certificates.
Uses the existing Certbot ACME account and webroot renewal. Never removes old domains.
"""
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
from pathlib import Path

PRIMARY = "climometer.com.au"
OLD = "www.myclimate.com.au"
EXPECTED_IP = "175.45.183.180"
DOMAINS = [PRIMARY, "climometer.au", "climometer.com"]
CONFIG = Path("/etc/nginx/nginx.conf")
DEFAULT = Path("/etc/nginx/sites-enabled/default")
NEW = Path("/etc/nginx/sites-enabled/climometer-domains")
WEBROOT = Path("/var/www/climometer-acme")
HOOK = Path("/etc/letsencrypt/renewal-hooks/deploy/climometer-domains")
BACKUP = Path("/root/climometer-domain-config-backup")
MARKER = "# Managed by Climometer domain setup"

def cmd(*args, check=True, timeout=45):
    return subprocess.run(args, check=check, text=True, capture_output=True, timeout=timeout)

def write(p, contents, mode=0o644):
    p.parent.mkdir(parents=True, exist_ok=True)
    fd, name = tempfile.mkstemp(prefix=".climo-", dir=p.parent)
    try:
        with os.fdopen(fd, "w") as f:
            f.write(contents)
        os.chmod(name, mode)
        os.replace(name, p)
    finally:
        if os.path.exists(name):
            os.unlink(name)

def name(d):
    return d.replace(".", "-")

def names(d):
    return [d, "www." + d]

def cert(d):
    return Path("/etc/letsencrypt/live") / name(d)

def has_cert(d):
    c = cert(d) / "fullchain.pem"
    if not c.is_file() or not (cert(d) / "privkey.pem").is_file():
        return False
    if cmd("openssl", "x509", "-in", str(c), "-noout", "-checkend", "86400", check=False).returncode:
        return False
    return all(cmd("openssl", "x509", "-in", str(c), "-noout", "-checkhost", h, check=False).stdout.strip().endswith("does match certificate") for h in names(d))

def health(host):
    return cmd("curl", "--max-time", "15", "--resolve", f"{host}:443:127.0.0.1", "-sS", "-o", "/dev/null", "-w", "%{http_code}", f"https://{host}/").stdout

def production_proxy():
    base = DEFAULT.read_text()
    # Production has a standalone block followed by a development block.
    before = re.split(r"(?m)^\s*server\s*\{", base)
    matches = [x for x in before if re.search(r"(?m)^\s*server_name\s+www\.myclimate\.com\.au\s*;", x) and "proxy_pass" in x]
    if len(matches) != 1:
        raise RuntimeError("Cannot identify the existing production proxy safely")
    original = matches[0]
    proxy = re.search(r"(?m)^\s*proxy_pass\s+(http://(?:localhost|127\.0\.0\.1):[0-9]+)\s*;", original)
    if not proxy:
        raise RuntimeError("Unexpected production backend; refusing to change Nginx")
    includes = re.findall(r"(?m)^\s*include\s+(/etc/nginx/sites-enabled/\*\.location)\s*;", original)
    return ("    include " + includes[0] + ";\n" if includes else "") + """    location / {
        proxy_pass """ + proxy.group(1) + """;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
"""

def configuration(proxy):
    ready = {d: has_cert(d) for d in DOMAINS}
    out = [MARKER, ""]
    challenge = "    location ^~ /.well-known/acme-challenge/ { root " + str(WEBROOT) + "; try_files $uri =404; }\n"
    for d in DOMAINS:
        hostnames = " ".join(names(d))
        # Until certificates exist, expose only ACME challenges over HTTP.
        # Once HTTPS is available, redirect HTTP without serving property data on it.
        target = PRIMARY if ready[PRIMARY] else d if ready[d] else None
        out += ["server {", "    listen 80;", f"    server_name {hostnames};", challenge.rstrip(),
                f"    location / {{ return 301 https://{target}$request_uri; }}" if target else "    location / { return 503; }", "}", ""]
        if ready[d]:
            tls = f"    ssl_certificate {cert(d)}/fullchain.pem;\n    ssl_certificate_key {cert(d)}/privkey.pem;\n    include /etc/letsencrypt/options-ssl-nginx.conf;\n    ssl_dhparam /etc/letsencrypt/ssl-dhparams.pem;"
            if d == PRIMARY:
                out += ["server {", "    listen 443 ssl;", f"    server_name {PRIMARY};", tls, proxy.rstrip(), "}", "",
                        "server {", "    listen 443 ssl;", f"    server_name www.{PRIMARY};", tls, f"    return 301 https://{PRIMARY}$request_uri;", "}", ""]
            else:
                out += ["server {", "    listen 443 ssl;", f"    server_name {hostnames};", tls,
                        f"    return 301 https://{PRIMARY}$request_uri;" if ready[PRIMARY] else "    add_header X-Robots-Tag noindex always;\n" + proxy.rstrip(), "}", ""]
    return "\n".join(out)

def install(proxy):
    config = CONFIG.read_text()
    prior_new = NEW.read_text() if NEW.exists() else None
    if prior_new is not None and not prior_new.startswith(MARKER):
        raise RuntimeError(f"Refusing to overwrite unmanaged configuration {NEW}")
    include = f"    include {NEW};"
    if not re.search(r"(?m)^\s*include\s+/etc/nginx/sites-enabled/climometer-domains\s*;", config):
        match = re.search(r"(?m)^([ \t]*)include\s+/etc/nginx/sites-enabled/default\s*;[ \t]*$", config)
        if not match:
            raise RuntimeError("Expected explicit site include not found; refusing to modify nginx.conf")
        updated = config[:match.end()] + "\n" + match.group(1) + include.strip() + config[match.end():]
    else:
        updated = config
    before = health(OLD)
    if before != "200":
        raise RuntimeError(f"Current production homepage returned {before}; not making changes")
    BACKUP.mkdir(mode=0o700, exist_ok=True)
    original_backup = BACKUP / "nginx.conf.original"
    if not original_backup.exists():
        shutil.copy2(CONFIG, original_backup)
    try:
        write(NEW, configuration(proxy))
        if updated != config:
            write(CONFIG, updated)
        cmd("nginx", "-t")
        cmd("systemctl", "reload", "nginx")
        if health(OLD) != "200":
            raise RuntimeError("Old production homepage not healthy after reload")
    except Exception:
        if prior_new is None:
            NEW.unlink(missing_ok=True)
        else:
            write(NEW, prior_new)
        if updated != config:
            write(CONFIG, config)
        cmd("nginx", "-t")
        cmd("systemctl", "reload", "nginx")
        raise

def dns_ready(d):
    for h in names(d):
        try:
            ips = {x[4][0] for x in socket.getaddrinfo(h, 80, socket.AF_INET)}
        except socket.gaierror:
            ips = set()
        if ips != {EXPECTED_IP}:
            print(f"DNS_PENDING {h}: {','.join(sorted(ips)) or 'none'}", flush=True)
            return False
        if shutil.which("dig"):
            for resolver in ("1.1.1.1", "8.8.8.8"):
                r = cmd("dig", "+time=3", "+tries=1", "+short", f"@{resolver}", h, "A", check=False, timeout=10)
                if r.returncode == 0 and r.stdout.strip() and EXPECTED_IP not in r.stdout.splitlines():
                    print(f"DNS_PENDING {h} at {resolver}: {r.stdout.strip()}", flush=True)
                    return False
    return True

def main():
    if os.geteuid() != 0:
        raise RuntimeError("Must run as root")
    WEBROOT.mkdir(mode=0o755, exist_ok=True)
    proxy = production_proxy()
    install(proxy)
    print("NGINX_HTTP_READY; old homepage healthy", flush=True)
    for d in DOMAINS:
        if has_cert(d):
            print(f"CERT_EXISTS {d}", flush=True)
            continue
        if not dns_ready(d):
            continue
        args = ["certbot", "certonly", "--webroot", "-w", str(WEBROOT), "--non-interactive", "--keep-until-expiring", "--cert-name", name(d)]
        for h in names(d):
            args += ["-d", h]
        try:
            result = cmd(*args, check=False, timeout=180)
            print(f"CERTBOT {d} exit={result.returncode}", flush=True)
            if result.returncode:
                print((result.stdout + result.stderr)[-1000:], flush=True)
        except subprocess.TimeoutExpired:
            print(f"CERTBOT_TIMEOUT {d}; inspect certbot before retrying", flush=True)
            break
    install(proxy)
    hook = """#!/bin/sh
case "$RENEWED_LINEAGE" in
  /etc/letsencrypt/live/climometer-com-au|/etc/letsencrypt/live/climometer-au|/etc/letsencrypt/live/climometer-com)
    nginx -t && systemctl reload nginx ;;
esac
"""
    if not HOOK.exists():
        write(HOOK, hook, 0o755)
    for d in DOMAINS:
        if has_cert(d):
            for h in names(d):
                try:
                    print(f"HTTPS {h} {health(h)}", flush=True)
                except subprocess.CalledProcessError as e:
                    print(f"HTTPS_FAIL {h}: {e.stderr}", flush=True)
        else:
            print(f"TLS_PENDING {d}", flush=True)
    print(f"OLD_SITE {health(OLD)}", flush=True)

if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, subprocess.SubprocessError) as e:
        print(f"SETUP_STOPPED: {e}", file=sys.stderr)
        if isinstance(e, subprocess.CalledProcessError):
            print((e.stderr or "")[-1200:], file=sys.stderr)
        sys.exit(1)
