#!/usr/bin/env bash
# SCAG database backup, verification and restore.
# Usage: scag_backup.sh automatic | pre_update | operation <operation-uuid>
# Needs: SUPABASE_DB_URL, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, BACKUP_ENCRYPTION_KEY
set -Eeuo pipefail

trap 'rc=$?; echo "ERROR: Backup script failed at line $LINENO (exit code $rc)" >&2; exit "$rc"' ERR

umask 077

: "${SUPABASE_DB_URL:?missing}" "${SUPABASE_URL:?missing}" "${SUPABASE_SERVICE_ROLE_KEY:?missing}" "${BACKUP_ENCRYPTION_KEY:?missing}"
BUCKET=scag-backups
WORK=$(mktemp -d)
OUT_DIR=${OUT_DIR:-$PWD/backup-out}; mkdir -p "$OUT_DIR"
OP_ID=""; ACTOR=""; RUN_ID=""; KIND="backup"; FAIL_REASON=""; DB_CHANGED=no
UUID_RE='^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
# Never restored over: the audit trail and the backup history must survive a restore.
KEEP_TABLES="activity_logs|backup_runs|backup_operations"

q() { PGCONNECT_TIMEOUT=30 psql "$SUPABASE_DB_URL" -X -qAt -v ON_ERROR_STOP=1 "$@"; }

op_step() { # step, percent
  [[ -z $OP_ID ]] && return 0
  q -v id="$OP_ID" -v step="$1" -v pct="$2" <<'SQL'
update public.backup_operations set status='running', step=:'step', progress=:pct, updated_at=now() where id=:'id';
SQL
}

op_done() { # succeeded|failed, message
  [[ -z $OP_ID ]] && return 0
  q -v id="$OP_ID" -v s="$1" -v m="$2" <<'SQL'
update public.backup_operations set status=:'s', message=:'m', step=initcap(:'s'),
  progress=case when :'s'='succeeded' then 100 else progress end, updated_at=now() where id=:'id';
SQL
}

log() { # action, entity uuid, json details
  q -v actor="$ACTOR" -v a="$1" -v e="$2" -v d="$3" <<'SQL'
insert into public.activity_logs (actor_id, action, entity_type, entity_id, after_data)
values (nullif(:'actor','')::uuid, :'a', 'backups', nullif(:'e','')::uuid, :'d'::jsonb);
SQL
}

alert() { # title, message
  q -v t="$1" -v m="${2:0:990}" <<'SQL'
insert into public.notifications (user_id, title, message, notification_type, reference_type)
select p.id, :'t', :'m', 'error', 'backup'
from public.profiles p join public.user_roles r on r.user_id = p.id
where p.is_active and (r.role = 'super_admin' or coalesce(
  (select o.is_granted from public.user_permission_overrides o where o.user_id = p.id and o.permission_code = 'recovery.manage' limit 1),
  exists (select 1 from public.role_permissions rp where rp.role = r.role and rp.permission_code = 'recovery.manage')));
SQL
}

fail() { FAIL_REASON="$1"; echo "$1" > "$WORK/reason"; echo "ERROR: $1" >&2; exit 1; }

on_exit() {
  local code=$?
  set +e
  if (( code != 0 )); then
    local reason=${FAIL_REASON:-"The $KIND failed. See the GitHub Actions log for details."}
    if [[ $KIND == restore ]]; then
      if [[ $DB_CHANGED == no ]]; then reason="$reason The database was not changed."
      else reason="$reason The restore had already been committed; check the data and restore the safety backup if needed."; fi
    fi
    if [[ -n $RUN_ID ]]; then
      q -v id="$RUN_ID" -v m="$reason" <<'SQL'
update public.backup_runs set status='failed', error_message=:'m', completed_at=now() where id=:'id' and status='in_progress';
SQL
    fi
    op_done failed "$reason"
    case $KIND in
      restore) log RESTORE_FAILED "" "$(jq -n --arg r "$reason" '{error:$r}')"; alert "Restore failed" "$reason" ;;
      verify)  log BACKUP_VERIFY_FAILED "" "$(jq -n --arg r "$reason" '{error:$r}')"; alert "Backup verification failed" "$reason" ;;
      *)       log BACKUP_FAILED "$RUN_ID" "$(jq -n --arg r "$reason" '{error:$r}')"; alert "Backup failed" "$reason" ;;
    esac
  fi
  [[ -f $WORK/pg/postmaster.pid ]] && "$(pg_bin)/pg_ctl" -D "$WORK/pg" -m immediate stop >/dev/null
  rm -rf "$WORK"
}
trap on_exit EXIT

pg_bin() { echo "${PG_BIN:-/usr/lib/postgresql/${PG_MAJOR}/bin}"; }

storage() { # curl against the Storage API
  curl -fsS --retry 3 -H "apikey: $SUPABASE_SERVICE_ROLE_KEY" -H "Authorization: Bearer $SUPABASE_SERVICE_ROLE_KEY" "$@"
}
obj_url() { echo "${SUPABASE_URL%/}/storage/v1/object/$BUCKET/$1"; }

fingerprint() {
  q <<'SQL'
set search_path = '';
select md5(coalesce(string_agg(line, E'\n' order by line), '')) from (
  select format('col|%s.%s|%s|%s|%s', n.nspname, c.relname, a.attname, format_type(a.atttypid, a.atttypmod), a.attnotnull) as line
  from pg_catalog.pg_attribute a
  join pg_catalog.pg_class c on c.oid = a.attrelid
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname in ('public','private') and c.relkind in ('r','p') and a.attnum > 0 and not a.attisdropped
  union all
  select format('con|%s|%s|%s', conrelid::regclass, conname, pg_get_constraintdef(oid))
  from pg_catalog.pg_constraint
  where conrelid <> 0 and connamespace::regnamespace::text in ('public','private')
) s;
SQL
}

# Exact per-table row counts, read from the dump itself.
dump_counts() {
  "$(pg_bin)/pg_restore" --data-only -f - "$1" \
    | awk '/^COPY /{t=$2; n=0; inside=1; next} inside && $0=="\\."{print t "\t" n; inside=0; next} inside{n++}' \
    | jq -Rn '[inputs | split("\t") | {(.[0]): (.[1]|tonumber)}] | add // {}'
}

make_backup() { # type -> sets NEW_BACKUP_ID
  local type=$1 stamp dir file path size sum
  if [[ -n ${2:-} ]]; then NEW_BACKUP_ID=$2; else
    NEW_BACKUP_ID=$(q -v t="$type" -v actor="$ACTOR" <<'SQL'
insert into public.backup_runs (backup_type, created_by) values (:'t', nullif(:'actor','')::uuid) returning id;
SQL
)
  fi
  RUN_ID=$NEW_BACKUP_ID
  stamp=$(date -u +%Y%m%dT%H%M%SZ)
  dir=$WORK/b-$NEW_BACKUP_ID; mkdir -p "$dir"
  "$(pg_bin)/pg_dump" "$SUPABASE_DB_URL" -Fc -n public -n private -f "$dir/app.dump"
  "$(pg_bin)/pg_dump" "$SUPABASE_DB_URL" -Fc -t auth.users -t auth.identities -f "$dir/auth.dump"
  dump_counts "$dir/app.dump" > "$dir/counts.json"
  local fp; fp=$(fingerprint)
  q <<'SQL' > "$dir/env.json"
select json_build_object(
  'roles', (select json_agg(rolname) from pg_roles where rolname !~ '^pg_'),
  'extensions', (select json_agg(json_build_object('name', e.extname, 'schema', n.nspname)) from pg_extension e join pg_namespace n on n.oid = e.extnamespace));
SQL
  jq -n --arg t "$type" --arg at "$stamp" --arg fp "$fp" --slurpfile c "$dir/counts.json" --slurpfile e "$dir/env.json" \
    '{app:"SCAG", type:$t, created_at:$at, schema_fingerprint:$fp, row_counts:$c[0], roles:$e[0].roles, extensions:$e[0].extensions}' > "$dir/manifest.json"
  file=scag-$stamp-$type-${NEW_BACKUP_ID:0:8}.tar.gpg
  tar -C "$dir" -cf - manifest.json app.dump auth.dump \
    | gpg --batch --yes --pinentry-mode loopback --passphrase-fd 3 --symmetric --cipher-algo AES256 -o "$OUT_DIR/$file" 3<<<"$BACKUP_ENCRYPTION_KEY"
  path=$(date -u +%Y/%m)/$file
  size=$(stat -c %s "$OUT_DIR/$file"); sum=$(sha256sum "$OUT_DIR/$file" | cut -d' ' -f1)
  storage -X POST -H "Content-Type: application/octet-stream" --data-binary "@$OUT_DIR/$file" "$(obj_url "$path")" >/dev/null \
    || fail "Upload to cloud storage failed (check the bucket and the file size limit)."
  q -v id="$NEW_BACKUP_ID" -v p="$path" -v s="$size" -v h="$sum" -v fp="$fp" -v c="$(cat "$dir/counts.json")" <<'SQL'
update public.backup_runs set status='completed', storage_path=:'p', size_bytes=:s, sha256=:'h',
  schema_fingerprint=:'fp', row_counts=:'c'::jsonb, completed_at=now() where id=:'id';
SQL
  log BACKUP_COMPLETED "$NEW_BACKUP_ID" "$(jq -n --arg t "$type" --argjson s "$size" '{type:$t, size_bytes:$s}')"
  RUN_ID=""
}

fetch_backup() { # backup id -> downloads, checks and unpacks into $WORK/restore
  local row path sum
  row=$(q -v id="$1" <<'SQL'
select storage_path || '|' || sha256 from public.backup_runs where id=:'id' and status='completed';
SQL
)
  [[ -n $row ]] || fail "That backup is not available."
  path=${row%|*}; sum=${row#*|}
  storage "$(obj_url "$path")" -o "$WORK/enc" || fail "The backup file could not be downloaded from cloud storage."
  [[ $(sha256sum "$WORK/enc" | cut -d' ' -f1) == "$sum" ]] || fail "Checksum mismatch: the stored file has been altered or damaged."
  mkdir -p "$WORK/restore"
  gpg --batch --quiet --pinentry-mode loopback --passphrase-fd 3 -d "$WORK/enc" 3<<<"$BACKUP_ENCRYPTION_KEY" \
    | tar -C "$WORK/restore" -xf - || fail "Decryption failed. Is BACKUP_ENCRYPTION_KEY the same key used to create this backup?"
}

# Integrity check by performing a real restore into a throwaway PostgreSQL server.
verify_backup() { # backup id
  local d=$WORK/restore bin port=${VERIFY_PORT:-54329}
  bin=$(pg_bin)
  fetch_backup "$1"
  op_step "Restoring into a temporary test database" 50
  "$bin/initdb" -D "$WORK/pg" -U postgres --auth=trust >/dev/null
  "$bin/pg_ctl" -D "$WORK/pg" -o "-p $port -k $WORK -c listen_addresses=''" -l "$WORK/pg.log" -w start >/dev/null
  local t=(-h "$WORK" -p "$port" -U postgres -d postgres)
  {
    jq -r '.roles[] | select(. != "postgres") | "create role \"\(.)\";"' "$d/manifest.json"
    cat <<'SQL'
create schema auth;
create schema extensions;
create function auth.uid() returns uuid language sql stable as 'select null::uuid';
create function auth.role() returns text language sql stable as 'select null::text';
create function auth.email() returns text language sql stable as 'select null::text';
create function auth.jwt() returns jsonb language sql stable as 'select null::jsonb';
create publication supabase_realtime;
drop schema public cascade;
SQL
  } | psql "${t[@]}" -X -q -v ON_ERROR_STOP=1 >/dev/null
  # Extensions that this server does not ship are skipped; a missing one that matters fails below.
  jq -r '.extensions[] | select(.name != "plpgsql") | "create extension if not exists \"\(.name)\" with schema \(if .schema == "public" then "extensions" else "\"\(.schema)\"" end) cascade;"' "$d/manifest.json" \
    | psql "${t[@]}" -X -q >/dev/null 2>&1 || true
  "$bin/pg_restore" "${t[@]}" --no-owner --no-privileges --section=pre-data --section=data --exit-on-error "$d/auth.dump" || fail "Test restore of user accounts failed."
  psql "${t[@]}" -X -q -v ON_ERROR_STOP=1 -c 'alter table auth.users add primary key (id)'
  "$bin/pg_restore" "${t[@]}" --no-owner --no-privileges --exit-on-error "$d/app.dump" || fail "Test restore of the database failed."
  op_step "Comparing record counts" 85
  local table expected actual
  while IFS=$'\t' read -r table expected; do
    actual=$(psql "${t[@]}" -X -qAt -v ON_ERROR_STOP=1 -c "select count(*) from $table")
    [[ $actual == "$expected" ]] || fail "Record count mismatch in $table: expected $expected, restored $actual."
  done < <(jq -r '.row_counts | to_entries[] | "\(.key)\t\(.value)"' "$d/manifest.json")
  "$bin/pg_ctl" -D "$WORK/pg" -m fast stop >/dev/null
  q -v id="$1" -v m="Test restore succeeded: $(jq '.row_counts|length' "$d/manifest.json") tables, record counts match." <<'SQL'
update public.backup_runs set verification_status='passed', verification_detail=:'m', verified_at=now() where id=:'id';
SQL
  rm -rf "$WORK/pg" "$WORK/restore" "$WORK/enc"
  log BACKUP_VERIFIED "$1" '{}'
}

verify_and_record() { # backup id
  local previous=$KIND rc
  # Run in a subshell so a failed check can be recorded against the backup.
  set +e; ( set -Eeuo pipefail; trap - EXIT; verify_backup "$1" ); rc=$?; set -e
  if (( rc != 0 )); then
    [[ -f $WORK/pg/postmaster.pid ]] && "$(pg_bin)/pg_ctl" -D "$WORK/pg" -m immediate stop >/dev/null
    local why; why=$(cat "$WORK/reason" 2>/dev/null || echo "Test restore failed.")
    q -v id="$1" -v m="$why" <<'SQL'
update public.backup_runs set verification_status='failed', verification_detail=:'m', verified_at=now() where id=:'id';
SQL
    [[ $previous == restore ]] || KIND=verify
    fail "$why"
  fi
  KIND=$previous
}

restore_backup() { # backup id
  local target=$1 d=$WORK/restore bin; bin=$(pg_bin)
  op_step "Testing the selected backup" 10
  verify_and_record "$target"
  fetch_backup "$target"
  [[ $(jq -r .schema_fingerprint "$d/manifest.json") == "$(fingerprint)" ]] \
    || fail "The database structure has changed since this backup was made, so it cannot be restored in place. Use the disaster recovery steps in the setup guide."

  op_step "Creating a safety backup of the current database" 35
  make_backup safety
  q -v id="$OP_ID" -v s="$NEW_BACKUP_ID" <<'SQL'
update public.backup_operations set safety_backup_id=:'s' where id=:'id';
SQL

  op_step "Preparing the restore" 55
  local tables
  tables=$(q <<SQL
select string_agg(format('%I.%I', schemaname, tablename), ',' order by schemaname, tablename)
from pg_tables where schemaname in ('public','private')
  and not (schemaname='public' and tablename ~ '^($KEEP_TABLES)\$');
SQL
)
  "$bin/pg_restore" -l "$d/app.dump" | grep -E ' (TABLE DATA|SEQUENCE SET) ' \
    | grep -Ev " public ($KEEP_TABLES)(_id_seq)? " > "$d/list"
  "$bin/pg_restore" --data-only -L "$d/list" -f "$d/data.sql" "$d/app.dump"
  "$bin/pg_restore" --data-only -f "$d/auth.sql" "$d/auth.dump"
  sed -i -E 's/^COPY auth\.(users|identities) /COPY pg_temp.r_\1 /; /^SELECT pg_catalog\.setval\(/d' "$d/auth.sql"
  {
    echo "set lock_timeout = '60s';"
    echo "lock table $tables in exclusive mode;"
    echo "set session_replication_role = replica;"
    echo "create temp table r_users (like auth.users) on commit drop;"
    echo "create temp table r_identities (like auth.identities) on commit drop;"
    echo "\\i $d/auth.sql"
    # Only accounts that no longer exist are re-created; current passwords are left alone.
    local n cols
    for n in users identities; do
      cols=$(sed -n -E "s/^COPY pg_temp\.r_$n \((.*)\) FROM stdin;\$/\1/p" "$d/auth.sql")
      [[ -n $cols ]] && echo "insert into auth.$n ($cols) select $cols from pg_temp.r_$n on conflict do nothing;"
    done
    tr ',' '\n' <<<"$tables" | sed 's/^/delete from /; s/$/;/'
    echo "\\i $d/data.sql"
    echo 'do $check$ declare n bigint; begin'
    jq -r --arg keep "^public\\.($KEEP_TABLES)$" '.row_counts | to_entries[] | select(.key | test($keep) | not)
      | "  select count(*) into n from \(.key); if n <> \(.value) then raise exception \u0027Count mismatch in \(.key)\u0027; end if;"' "$d/manifest.json"
    echo "  if exists (select 1 from public.profiles p where not exists (select 1 from auth.users u where u.id = p.id)) then"
    echo "    raise exception 'Some profiles have no matching sign-in account'; end if;"
    echo 'end $check$;'
  } > "$d/restore.sql"

  op_step "Restoring data (all or nothing)" 70
  psql "$SUPABASE_DB_URL" -X -q -v ON_ERROR_STOP=1 --single-transaction -f "$d/restore.sql" >/dev/null 2>"$WORK/restore.err" \
    || { cat "$WORK/restore.err" >&2; fail "Restore was rolled back: $(grep -m1 ERROR "$WORK/restore.err" | sed 's/^.*ERROR: *//' | cut -c1-300)"; }
  DB_CHANGED=yes
  op_step "Finishing" 95
  log RESTORE_COMPLETED "$target" "$(jq -n --arg s "$NEW_BACKUP_ID" '{safety_backup:$s}')"
}

prune() {
  local id path
  while IFS='|' read -r id path; do
    [[ -n $id ]] || continue
    storage -X DELETE "$(obj_url "$path")" >/dev/null || continue
    q -v id="$id" <<'SQL'
update public.backup_runs set status='deleted', deleted_at=now() where id=:'id';
SQL
    log BACKUP_DELETED "$id" '{"reason":"retention"}'
  done < <(q <<'SQL'
select id || '|' || storage_path from (
  select id, storage_path, created_at, row_number() over (order by created_at desc) as rank
  from public.backup_runs where status = 'completed') b
where rank > 7 and created_at < now() - make_interval(days =>
  coalesce((select (value->>'retention_days')::int from public.system_settings where key='backup'), 30));
SQL
)
}

# Use client and server tools that match the database's major version.
PG_MAJOR=${PG_MAJOR:-$(( $(q -c 'show server_version_num') / 10000 ))}
[[ -x $(pg_bin)/pg_dump ]] || fail "PostgreSQL $PG_MAJOR tools are not installed."

case ${1:-} in
  automatic|pre_update)
    make_backup "$1"; id=$NEW_BACKUP_ID
    verify_and_record "$id"
    [[ $1 == automatic ]] && prune
    ;;
  operation)
    [[ ${2:-} =~ $UUID_RE ]] || { echo "Invalid operation id" >&2; exit 2; }
    # Claim the request once, so re-running a finished job can never repeat a restore.
    row=$(q -v id="$2" <<'SQL'
update public.backup_operations set status='running', updated_at=now() where id=:'id' and status='queued'
returning kind || '|' || coalesce(backup_id::text,'') || '|' || coalesce(requested_by::text,'');
SQL
)
    [[ -n $row ]] || { echo "This request was already handled." >&2; exit 2; }
    OP_ID=$2
    IFS='|' read -r KIND target ACTOR <<<"$row"
    case $KIND in
      backup)
        type=$(q -v id="$target" <<'SQL'
select backup_type from public.backup_runs where id=:'id' and status='in_progress';
SQL
)
        [[ -n $type ]] || fail "Backup record not found."
        op_step "Dumping and encrypting the database" 20
        make_backup "$type" "$target"
        op_step "Verifying with a test restore" 60
        verify_and_record "$target"
        op_done succeeded "Backup created and verified." ;;
      verify)
        verify_and_record "$target"
        op_done succeeded "Backup passed the integrity check." ;;
      restore)
        restore_backup "$target"
        op_done succeeded "Database restored. Ask everyone to reload SCAG." ;;
    esac
    ;;
  *) echo "Usage: $0 automatic | pre_update | operation <id>" >&2; exit 2 ;;
esac
