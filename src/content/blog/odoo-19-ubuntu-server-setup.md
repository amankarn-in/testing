---
title: "Set Up Odoo 19 on Ubuntu Server"
description: "A source-install guide for Odoo 19 Community on Ubuntu 24.04 LTS with PostgreSQL, systemd, Nginx, HTTPS, and operational checks."
pubDate: 2026-12-03
tags: [Odoo, Ubuntu, PostgreSQL, Nginx, Deployment]
draft: false
featured: true
---

For an Odoo server, I want a clear separation between application code, writable business data, and the public entry point. This guide uses Odoo 19 Community, Ubuntu 24.04 LTS, local PostgreSQL, and Nginx for HTTPS.

The commands describe a fresh, single-instance server. Adapt and rehearse the configuration on staging before using it for business data.

## Plan the server

Have an Ubuntu 24.04 server, a sudo-capable SSH account, and a hostname such as **erp.example.com** pointing to the server. Replace that hostname throughout the examples. Confirm any AAAA record points to a working IPv6 endpoint too.

A small starting configuration is 2 vCPU and 4 GB RAM. Treat this as a staging baseline and measure memory, CPU, and response times under your actual modules and workload before choosing production capacity.

Odoo 19 requires Python 3.10 or later and PostgreSQL 13 or later. Its Python dependency file includes Ubuntu 24.04 package equivalents. This guide uses Ubuntu-managed Python dependencies and a virtual environment that can access those packages. [Odoo source installation](https://github.com/odoo/documentation/blob/19.0/content/administration/on_premise/source.rst), [Odoo 19 requirements](https://github.com/odoo/odoo/blob/19.0/requirements.txt).

<div class="mermaid">
flowchart LR
  accTitle: Single-server Odoo deployment
  accDescr: HTTPS requests reach Nginx, which forwards application and WebSocket traffic to local Odoo ports. Odoo uses local PostgreSQL and a persistent filestore.
  Browser["Browser"] --> Proxy["Nginx / HTTPS"]
  Proxy --> App["Odoo HTTP / 8069"]
  Proxy --> Events["Odoo WebSocket / 8072"]
  App --> Database["PostgreSQL / Unix socket"]
  App --> Files["Persistent filestore"]
</div>

## Install the base packages

Run these commands on the Ubuntu server.

~~~sh
sudo apt update
sudo apt upgrade
sudo apt install git python3-venv python3-ldap postgresql postgresql-client nginx openssl ufw snapd
sudo systemctl enable --now postgresql
~~~

Keep your current SSH session open while setting firewall rules. Allow your actual SSH port before enabling UFW. The OpenSSH profile assumes the standard SSH port; adjust it if you use a custom port.

~~~sh
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
~~~

Apply equivalent rules in the cloud provider firewall. Public inbound application traffic should reach ports 80 and 443. Keep PostgreSQL and Odoo's internal ports private. [Ubuntu firewall guidance](https://documentation.ubuntu.com/server/how-to/security/firewalls/).

## Create the service account and source checkout

The runtime account owns its data directory. Application code and custom add-ons remain owned by the deployment administrator.

~~~sh
sudo useradd --system --create-home --home-dir /var/lib/odoo19 --shell /usr/sbin/nologin --user-group odoo19
sudo install -d -o root -g root -m 0755 /opt/odoo19
sudo install -d -o root -g root -m 0755 /opt/odoo19/custom-addons
sudo git clone --depth 1 --branch 19.0 https://github.com/odoo/odoo.git /opt/odoo19/server
sudo git -C /opt/odoo19/server rev-parse HEAD
~~~

Record the commit returned by the final command in your deployment notes. Future updates should use a reviewed revision and a tested database backup.

Install dependencies using the script provided with that checkout.

~~~sh
sudo /opt/odoo19/server/setup/debinstall.sh
sudo python3 -m venv --system-site-packages /opt/odoo19/venv
sudo -u odoo19 /opt/odoo19/venv/bin/python /opt/odoo19/server/odoo-bin --version
~~~

The script reads Odoo's Debian package dependency list. The virtual environment deliberately shares Ubuntu's Python packages, so OS dependency updates also affect this instance. Avoid layering a second set of pip requirements into this environment. [Odoo dependency installer](https://github.com/odoo/odoo/blob/19.0/setup/debinstall.sh), [Debian dependency list](https://github.com/odoo/odoo/blob/19.0/debian/control).

For an Enterprise installation, obtain the matching Enterprise 19.0 add-ons with your licensed access and add their directory to the add-ons path. The Community checkout still supplies the server.

## Create a PostgreSQL role and database

Use a dedicated database role with no superuser, role-creation, or database-creation privileges. Create this instance's database as PostgreSQL's administrator.

~~~sh
sudo -u postgres createuser --no-superuser --no-createrole --no-createdb odoo19
sudo -u postgres createdb --owner=odoo19 odoo19_prod
sudo -u odoo19 psql -d odoo19_prod -c 'SELECT current_user;'
~~~

The last command should return **odoo19**. This relies on local Unix-socket peer authentication matching the operating-system account. If authentication fails, inspect the active PostgreSQL cluster's local authentication rules before proceeding. [PostgreSQL createuser reference](https://www.postgresql.org/docs/16/app-createuser.html).

## Write the Odoo configuration

Create the configuration with restricted permissions, then edit it.

~~~sh
sudo install -o root -g odoo19 -m 0640 /dev/null /etc/odoo19.conf
sudoedit /etc/odoo19.conf
~~~

Use this configuration and replace **REPLACE_WITH_A_RANDOM_MASTER_PASSWORD** with a unique secret generated by your password manager or **openssl rand -hex 32**.

~~~ini
[options]
admin_passwd = REPLACE_WITH_A_RANDOM_MASTER_PASSWORD
db_host = False
db_port = False
db_user = odoo19
db_password = False
db_name = odoo19_prod
dbfilter = ^odoo19_prod$
list_db = False
addons_path = /opt/odoo19/server/addons,/opt/odoo19/custom-addons
data_dir = /var/lib/odoo19
http_interface = 127.0.0.1
http_port = 8069
gevent_port = 8072
proxy_mode = True
workers = 2
max_cron_threads = 1
limit_memory_soft = 805306368
limit_memory_hard = 1073741824
limit_time_cpu = 60
limit_time_real = 120
log_level = info
~~~

The memory limits apply per worker. Include PostgreSQL, cron, the event process, and the OS when assessing total RAM. The master password protects database-management operations and is separate from a user's login password.

The fixed database filter and disabled database listing narrow this instance to one database. Enable proxy mode only behind a controlled reverse proxy. [Odoo configuration options](https://github.com/odoo/odoo/blob/19.0/odoo/tools/config.py).

## Initialize the database

Initialize before starting the public service. This command exits after installing the base application.

~~~sh
sudo -u odoo19 /opt/odoo19/venv/bin/python /opt/odoo19/server/odoo-bin -c /etc/odoo19.conf -d odoo19_prod -i base --without-demo --stop-after-init --no-http --workers=0 --max-cron-threads=0
~~~

Odoo 19 uses the **--without-demo** flag here. The newly initialized base data includes an **admin** login with an **admin** password. Change that password through the SSH tunnel in the next section before exposing the application publicly. [Odoo command-line reference](https://github.com/odoo/documentation/blob/19.0/content/developer/reference/cli.rst), [Initial administrator record](https://github.com/odoo/odoo/blob/19.0/odoo/addons/base/data/res_users_data.xml).

## Run Odoo with systemd

Create **/etc/systemd/system/odoo19.service**.

~~~ini
[Unit]
Description=Odoo 19
After=network.target postgresql.service
Requires=postgresql.service

[Service]
Type=simple
User=odoo19
Group=odoo19
WorkingDirectory=/opt/odoo19/server
ExecStart=/opt/odoo19/venv/bin/python /opt/odoo19/server/odoo-bin -c /etc/odoo19.conf
Restart=on-failure
RestartSec=5
TimeoutStopSec=120
KillSignal=SIGINT
UMask=0027
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
~~~

Odoo writes application logs to the service journal. Keep uploaded files and sessions in the persistent data directory. The service restrictions also mean custom modules should use configured writable locations. [systemd execution settings](https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html).

~~~sh
sudo systemctl daemon-reload
sudo systemctl enable --now odoo19
sudo systemctl status odoo19 --no-pager
sudo journalctl -u odoo19 -n 100 --no-pager
curl -I http://127.0.0.1:8069/web/login
sudo ss -ltnp
~~~

Check that Odoo's HTTP and event listeners use loopback addresses. A redirect from the login endpoint can be normal; a 500 response needs investigation.

From your workstation, open an SSH tunnel.

~~~sh
ssh -L 18069:127.0.0.1:8069 deploy@SERVER_IP
~~~

Visit **http://localhost:18069/web/login**, sign in, and immediately replace the initial administrator password. Configure the administrator's email and review installed applications while the public proxy is still unconfigured.

## Configure Nginx and WebSockets

Create **/etc/nginx/sites-available/odoo19**. Replace the hostname.

~~~nginx
map $http_upgrade $odoo19_connection {
    default upgrade;
    '' close;
}

server {
    listen 80;
    server_name erp.example.com;
    client_max_body_size 50m;

    proxy_read_timeout 120s;
    proxy_connect_timeout 10s;
    proxy_send_timeout 120s;

    location /web/database {
        return 404;
    }

    location /websocket {
        proxy_pass http://127.0.0.1:8072;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $odoo19_connection;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_read_timeout 720s;
    }

    location / {
        proxy_pass http://127.0.0.1:8069;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_redirect off;
    }
}
~~~

The event route matters when using multiple workers. This example assumes Nginx receives traffic directly; a CDN or load balancer requires an explicit trusted-proxy and real-client-IP configuration. [Odoo reverse-proxy guidance](https://github.com/odoo/documentation/blob/19.0/content/administration/on_premise/deploy.rst).

~~~sh
sudo ln -s /etc/nginx/sites-available/odoo19 /etc/nginx/sites-enabled/odoo19
sudo nginx -t
sudo systemctl enable --now nginx
sudo systemctl reload nginx
~~~

Keep public access limited to your administrator IP in the cloud firewall during this HTTP bootstrap. Complete HTTPS before allowing general access or using real credentials through the public hostname. [Ubuntu Nginx setup](https://documentation.ubuntu.com/server/how-to/web-services/install-nginx/).

## Enable HTTPS

On a fresh server using the Certbot snap installation method, install the certificate client and request a certificate for the hostname.

~~~sh
sudo snap install --classic certbot
sudo /snap/bin/certbot --nginx -d erp.example.com --redirect
sudo /snap/bin/certbot renew --dry-run
sudo nginx -t
curl -I https://erp.example.com/web/login
~~~

Certbot's HTTP validation needs publicly reachable port 80 and correct DNS. During the initial IP-restricted bootstrap, open port 80 for validation while keeping general application use deferred until HTTPS succeeds. Review the resulting Nginx configuration and confirm HTTP redirects to HTTPS. Existing Certbot installations should follow the appropriate upgrade method instead of installing a second client. [Certbot's Nginx instructions](https://certbot.eff.org/instructions?ws=nginx&os=snap).

## Check PDF reports and optional features

Odoo's PDF reporting uses wkhtmltopdf. Odoo recommends **0.12.6.1-3** for Odoo 16 and later. Select a trusted build with patched Qt that is compatible with your OS release and architecture, then verify the installed binary.

~~~sh
wkhtmltopdf --version
~~~

Confirm the version output reports patched Qt, restart Odoo if the binary was added after startup, and render an actual quotation or invoice. Check headers, footers, fonts, and images. [Odoo's wkhtmltopdf compatibility notes](https://github.com/odoo/odoo/wiki/Wkhtmltopdf), [Odoo 19 report implementation](https://github.com/odoo/odoo/blob/19.0/odoo/addons/base/models/ir_actions_report.py).

Right-to-left layouts and AI modules have additional dependencies. Consult the matching Odoo installation guidance before enabling those features.

## Back up the database and filestore together

For a simple consistent backup, pause Odoo writes by stopping the service. The following example assumes this is the only application writing to the database.

~~~sh
set -o pipefail
backup_stamp=$(date -u +%Y%m%dT%H%M%SZ)
sudo install -d -m 0700 "/var/backups/odoo19/$backup_stamp"
sudo systemctl stop odoo19
sudo -u postgres pg_dump --format=custom odoo19_prod | sudo tee "/var/backups/odoo19/$backup_stamp/database.dump" > /dev/null
sudo tar -C /var/lib/odoo19 -czf "/var/backups/odoo19/$backup_stamp/filestore.tar.gz" filestore
sudo systemctl start odoo19
~~~

Run the backup commands individually and stop if one fails. Protect the configuration, source revision, and custom add-ons in the recovery plan too. Copy backups to protected off-server storage, define retention, and rehearse restoration into an isolated database before relying on them.

## Verify before handover

- Sign in over HTTPS and verify the database manager path returns 404.
- Test an attachment upload and download.
- Confirm browser developer tools show a working WebSocket connection.
- Generate a PDF report and run a representative business workflow.
- Check cron jobs and service recovery after a planned reboot.
- Verify certificate renewal and a complete database-plus-filestore restore.
- Measure resource use with the actual modules and expected concurrency.

For custom add-ons, take a backup and rehearse the module upgrade on a restored staging database before applying it to production. Review requirements for source updates, OS packages, and custom modules together.

## Troubleshooting

| Symptom | First checks |
| --- | --- |
| Service exits immediately | Read the journal, verify the configuration path and Python imports, and inspect file permissions. |
| PostgreSQL peer authentication fails | Confirm the runtime user and database role both use odoo19 and inspect local authentication rules. |
| Nginx returns 502 | Check the Odoo service, loopback port 8069, and Nginx error log. |
| Chat or live updates fail | Check the event process on 8072 and the WebSocket upgrade headers. |
| Redirects use HTTP or the wrong hostname | Verify proxy mode, forwarded headers, DNS, and any additional proxy layer. |
| PDF output fails or loses headers | Check the wkhtmltopdf build, server logs, and report asset accessibility. |

The end state is an instance whose code, runtime data, access path, and recovery procedure are explicit. For related module and integration work, see [Odoo development services](/services/odoo/) and the [connector blueprint](/docs/odoo-connector-blueprint/).
