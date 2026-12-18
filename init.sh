#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname forma --set=pw="$APP_PASSWORD" <<'SQL'
CREATE ROLE shop LOGIN PASSWORD :'pw';
GRANT CONNECT ON DATABASE forma TO shop;
GRANT CREATE, USAGE ON SCHEMA public TO shop;
SQL
