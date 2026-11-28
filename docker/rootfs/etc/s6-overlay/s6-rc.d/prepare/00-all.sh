#!/command/with-contenv bash
# shellcheck shell=bash

set -e

. /usr/bin/common.sh

if [ "$(id -u)" != "0" ]; then
	log_fatal "This docker container must be run as root, do not specify a user.\nYou can specify PUID and PGID env vars to run processes as that user and group after initialization."
fi

if [ "$DEBUG" = "true" ]; then
	set -x
fi

. /etc/s6-overlay/s6-rc.d/prepare/10-usergroup.sh
. /etc/s6-overlay/s6-rc.d/prepare/20-paths.sh
. /etc/s6-overlay/s6-rc.d/prepare/30-ownership.sh
if [ -n "${JAPKA_CONFIG:-}" ]; then
	if [ -n "${JAPKA_PREVIOUS_CONFIG:-}" ]; then
		node /app/scripts/migrate-japka-config
	fi
	(
		umask 077
		install -d -m 0700 -o "$PUID" -g "$PGID" /run/japka
		openssl req -x509 -newkey ec -pkeyopt ec_paramgen_curve:P-256 -nodes -days 7 \
			-subj /CN=localhost -addext subjectAltName=DNS:localhost \
			-keyout /run/japka/fallback.key -out /run/japka/fallback.crt >/dev/null 2>&1
		chown "$PUID:$PGID" /run/japka/fallback.key /run/japka/fallback.crt
	)
else
	. /etc/s6-overlay/s6-rc.d/prepare/40-dynamic.sh
	. /etc/s6-overlay/s6-rc.d/prepare/45-admin-port.sh
	. /etc/s6-overlay/s6-rc.d/prepare/50-ipv6.sh
fi
. /etc/s6-overlay/s6-rc.d/prepare/60-secrets.sh
. /etc/s6-overlay/s6-rc.d/prepare/90-banner.sh
