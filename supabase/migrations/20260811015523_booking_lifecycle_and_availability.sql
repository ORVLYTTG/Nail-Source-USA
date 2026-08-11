-- Privileged, account-scoped booking lifecycle and calculated availability.
-- All externally supplied commercial/scope fields are treated as identifiers;
-- price, duration, eligibility, and time validity are derived in-database.

create or replace function booking_api.authorize_service_account(
  p_account_id uuid,
  p_business_id uuid,
  p_capability text
)
returns void
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
begin
  if not exists (
    select 1
      from booking_api.integration_accounts a
     where a.id = p_account_id
       and a.business_id = p_business_id
       and a.active
       and p_capability = any (a.capabilities)
  ) then
    raise exception 'account_scope_forbidden' using errcode = '42501';
  end if;
end;
$$;

create or replace function booking_api.service_duration_minutes(
  p_business_id uuid,
  p_location_id uuid,
  p_staff_id uuid,
  p_service_id uuid
)
returns integer
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_duration integer;
begin
  select coalesce(ss.duration_override_minutes, s.duration_minutes)
    into v_duration
    from booking_api.services s
    join booking_api.staff_services ss
      on ss.service_id = s.id
     and ss.business_id = s.business_id
     and ss.staff_id = p_staff_id
     and ss.active
     and (ss.location_id is null or ss.location_id = p_location_id)
   where s.id = p_service_id
     and s.business_id = p_business_id
     and s.active
   order by (ss.location_id is not null) desc
   limit 1;

  if v_duration is null then
    raise exception 'staff_service_ineligible' using errcode = 'P0001';
  end if;
  return v_duration;
end;
$$;

create or replace function booking_api.service_price(
  p_business_id uuid,
  p_location_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_at timestamptz
)
returns table (price_cents integer, currency text)
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
begin
  return query
  select coalesce(sp.price_cents, s.price_cents), coalesce(sp.currency, 'USD'::text)
    from booking_api.services s
    left join lateral (
      select p.price_cents, p.currency
        from booking_api.service_prices p
       where p.business_id = p_business_id
         and p.service_id = p_service_id
         and (p.location_id is null or p.location_id = p_location_id)
         and (p.staff_id is null or p.staff_id = p_staff_id)
         and p.effective_range @> p_at
       order by ((p.location_id is not null)::integer + (p.staff_id is not null)::integer) desc,
                lower(p.effective_range) desc
       limit 1
    ) sp on true
   where s.id = p_service_id
     and s.business_id = p_business_id
     and s.active;

  if not found then
    raise exception 'service_unavailable' using errcode = 'P0001';
  end if;
end;
$$;

create or replace function booking_api.assert_staff_available(
  p_business_id uuid,
  p_location_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_time_range tstzrange,
  p_exclude_reservation_id uuid default null
)
returns void
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_timezone text;
  v_notice integer;
  v_max_days integer;
  v_local_start timestamp;
  v_local_end timestamp;
  v_weekday smallint;
begin
  if isempty(p_time_range) or not lower_inc(p_time_range) or upper_inc(p_time_range) then
    raise exception 'invalid_time_range' using errcode = '22023';
  end if;

  select l.timezone, l.minimum_notice_minutes, l.maximum_advance_days
    into v_timezone, v_notice, v_max_days
    from booking_api.locations l
   where l.id = p_location_id
     and l.business_id = p_business_id
     and l.status = 'active';
  if not found then raise exception 'location_unavailable' using errcode = 'P0001'; end if;

  if lower(p_time_range) < now() + make_interval(mins => v_notice)
     or lower(p_time_range) > now() + make_interval(days => v_max_days) then
    raise exception 'outside_booking_window' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from booking_api.staff_members s
    where s.id = p_staff_id and s.business_id = p_business_id and s.status = 'active'
  ) or not exists (
    select 1 from booking_api.staff_location_assignments a
    where a.business_id = p_business_id and a.staff_id = p_staff_id
      and a.location_id = p_location_id and a.status = 'active'
  ) then
    raise exception 'staff_location_unavailable' using errcode = 'P0001';
  end if;

  perform booking_api.service_duration_minutes(p_business_id, p_location_id, p_staff_id, p_service_id);

  v_local_start := lower(p_time_range) at time zone v_timezone;
  v_local_end := upper(p_time_range) at time zone v_timezone;
  v_weekday := extract(dow from v_local_start)::smallint;

  if v_local_start::date <> v_local_end::date then
    raise exception 'appointment_crosses_local_day' using errcode = 'P0001';
  end if;

  if not exists (
    select 1 from booking_api.location_hours h
     where h.business_id = p_business_id and h.location_id = p_location_id
       and h.weekday = v_weekday and not h.is_closed
       and v_local_start::time >= h.opens_at and v_local_end::time <= h.closes_at
  ) then
    raise exception 'outside_location_hours' using errcode = 'P0001';
  end if;

  if not (
    exists (
      select 1 from booking_api.staff_schedules s
       where s.business_id = p_business_id and s.staff_id = p_staff_id
         and s.location_id = p_location_id and s.status = 'active'
         and s.weekday = v_weekday and s.effective_dates @> v_local_start::date
         and v_local_start::time >= s.starts_at and v_local_end::time <= s.ends_at
    ) or exists (
      select 1 from booking_api.schedule_exceptions e
       where e.business_id = p_business_id and e.staff_id = p_staff_id
         and e.location_id = p_location_id and e.available and e.time_range @> p_time_range
    )
  ) then
    raise exception 'outside_staff_schedule' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from booking_api.schedule_exceptions e
     where e.business_id = p_business_id and e.staff_id = p_staff_id
       and e.location_id = p_location_id and not e.available and e.time_range && p_time_range
  ) or exists (
    select 1 from booking_api.blackouts b
     where b.business_id = p_business_id
       and (b.location_id is null or b.location_id = p_location_id)
       and (b.staff_id is null or b.staff_id = p_staff_id)
       and b.time_range && p_time_range
  ) then
    raise exception 'blackout_conflict' using errcode = 'P0001';
  end if;

  if exists (
    select 1 from booking_api.reservations r
     where r.business_id = p_business_id and r.staff_id = p_staff_id
       and r.status = 'ACTIVE' and r.time_range && p_time_range
       and r.id is distinct from p_exclude_reservation_id
       and (r.kind = 'BOOKING' or r.expires_at > now())
  ) then
    raise exception 'reservation_conflict' using errcode = '23P01';
  end if;
end;
$$;

create or replace function booking_api.claim_idempotency(
  p_account_id uuid,
  p_business_id uuid,
  p_operation text,
  p_idempotency_key text,
  p_request_fingerprint text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_inserted integer;
  v_record booking_api.idempotency_records;
begin
  if nullif(btrim(p_idempotency_key), '') is null or nullif(btrim(p_correlation_id), '') is null then
    raise exception 'idempotency_and_correlation_required' using errcode = '22023';
  end if;

  insert into booking_api.idempotency_records (
    account_id, business_id, idempotency_key, operation,
    response_status, response_body, principal_type, principal_id,
    request_fingerprint, state, correlation_id, expires_at
  ) values (
    p_account_id, p_business_id, p_idempotency_key, p_operation,
    0, '{}'::jsonb, 'SERVICE', p_account_id,
    p_request_fingerprint, 'PROCESSING', p_correlation_id, now() + interval '30 days'
  ) on conflict (account_id, idempotency_key, operation) do nothing;
  get diagnostics v_inserted = row_count;

  select * into v_record
    from booking_api.idempotency_records
   where account_id = p_account_id
     and idempotency_key = p_idempotency_key
     and operation = p_operation
   for update;

  if v_record.request_fingerprint is distinct from p_request_fingerprint then
    raise exception 'idempotency_key_reused_with_different_request' using errcode = '22023';
  end if;
  if v_record.state = 'COMPLETED' then return v_record.response_body; end if;
  if v_inserted = 0 then raise exception 'idempotency_request_in_progress' using errcode = '55P03'; end if;
  return null;
end;
$$;

create or replace function booking_api.complete_idempotency(
  p_account_id uuid,
  p_operation text,
  p_idempotency_key text,
  p_response_status integer,
  p_response_body jsonb
)
returns void
language sql
security definer
set search_path = booking_api, pg_catalog
as $$
  update booking_api.idempotency_records
     set state = 'COMPLETED', response_status = p_response_status, response_body = p_response_body
   where account_id = p_account_id
     and operation = p_operation
     and idempotency_key = p_idempotency_key;
$$;

create or replace function booking_api.expire_holds()
returns integer
language plpgsql
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_count integer;
begin
  update booking_api.reservations
     set status = 'EXPIRED', updated_at = now()
   where kind = 'HOLD' and status = 'ACTIVE' and expires_at <= now();
  get diagnostics v_count = row_count;

  -- Retain logical cleanup for legacy slot holds during the compatibility period.
  with expired as (
    update booking_api.booking_holds h
       set status = 'expired'
     where h.status = 'active' and h.expires_at <= now()
     returning h.slot_id
  )
  update booking_api.availability_slots s
     set status = 'open', updated_at = now()
   where s.id in (select slot_id from expired) and s.status = 'held';
  return v_count;
end;
$$;

create or replace function booking_api.create_hold(
  p_account_id uuid,
  p_business_id uuid,
  p_location_id uuid,
  p_staff_id uuid,
  p_service_id uuid,
  p_starts_at timestamptz,
  p_idempotency_key text,
  p_correlation_id text,
  p_ttl_seconds integer default 300
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, extensions, pg_catalog
as $$
declare
  v_duration integer;
  v_range tstzrange;
  v_fingerprint text;
  v_replay jsonb;
  v_reservation booking_api.reservations;
  v_response jsonb;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'holds:write');
  perform booking_api.expire_holds();
  v_duration := booking_api.service_duration_minutes(p_business_id, p_location_id, p_staff_id, p_service_id);
  v_range := tstzrange(p_starts_at, p_starts_at + make_interval(mins => v_duration), '[)');
  v_fingerprint := encode(digest(concat_ws('|', p_business_id, p_location_id, p_staff_id, p_service_id, p_starts_at, p_ttl_seconds), 'sha256'), 'hex');
  v_replay := booking_api.claim_idempotency(p_account_id, p_business_id, 'create_hold', p_idempotency_key, v_fingerprint, p_correlation_id);
  if v_replay is not null then return v_replay; end if;
  begin
    perform booking_api.assert_staff_available(p_business_id, p_location_id, p_staff_id, p_service_id, v_range);
    insert into booking_api.reservations (
      business_id, location_id, staff_id, service_id, account_id,
      kind, status, time_range, expires_at, created_by_type, created_by_id,
      correlation_id, idempotency_key
    ) values (
      p_business_id, p_location_id, p_staff_id, p_service_id, p_account_id,
      'HOLD', 'ACTIVE', v_range, now() + make_interval(secs => greatest(30, least(p_ttl_seconds, 1800))),
      'SERVICE', p_account_id, p_correlation_id, p_idempotency_key
    ) returning * into v_reservation;
  exception when exclusion_violation then
    v_response := jsonb_build_object('ok', false, 'error', 'reservation_conflict');
    insert into booking_api.booking_audit_log (
      business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id,
      correlation_id, idempotency_key_hash, outcome
    ) values (
      p_business_id, 'SERVICE', p_account_id, 'create_hold', 'reservation', gen_random_uuid(),
      p_correlation_id, encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'REJECTED'
    );
    perform booking_api.complete_idempotency(p_account_id, 'create_hold', p_idempotency_key, 409, v_response);
    return v_response;
  end;

  v_response := jsonb_build_object(
    'ok', true, 'hold_id', v_reservation.id, 'business_id', p_business_id,
    'location_id', p_location_id, 'staff_id', p_staff_id, 'service_id', p_service_id,
    'starts_at', lower(v_range), 'ends_at', upper(v_range), 'expires_at', v_reservation.expires_at,
    'correlation_id', p_correlation_id
  );
  insert into booking_api.booking_audit_log (
    business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id,
    correlation_id, idempotency_key_hash, outcome
  ) values (
    p_business_id, 'SERVICE', p_account_id, 'create_hold', 'reservation', v_reservation.id,
    p_correlation_id, encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'SUCCEEDED'
  );
  insert into booking_api.integration_outbox (event_type, business_id, aggregate_id, correlation_id, payload)
  values ('availability.changed', p_business_id, v_reservation.id, p_correlation_id,
    jsonb_build_object('location_id', p_location_id, 'staff_id', p_staff_id));
  perform booking_api.complete_idempotency(p_account_id, 'create_hold', p_idempotency_key, 201, v_response);
  return v_response;
end;
$$;

create or replace function booking_api.release_hold(
  p_account_id uuid,
  p_business_id uuid,
  p_hold_id uuid,
  p_idempotency_key text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, extensions, pg_catalog
as $$
declare
  v_hold booking_api.reservations;
  v_fingerprint text;
  v_replay jsonb;
  v_response jsonb;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'holds:write');
  v_fingerprint := encode(digest(concat_ws('|', p_business_id, p_hold_id), 'sha256'), 'hex');
  v_replay := booking_api.claim_idempotency(p_account_id, p_business_id, 'release_hold', p_idempotency_key, v_fingerprint, p_correlation_id);
  if v_replay is not null then return v_replay; end if;

  select * into v_hold from booking_api.reservations
   where id = p_hold_id and business_id = p_business_id and account_id = p_account_id and kind = 'HOLD'
   for update;
  if not found then raise exception 'hold_not_found' using errcode = 'P0001'; end if;
  if v_hold.status = 'ACTIVE' then
    update booking_api.reservations set status = 'RELEASED', updated_at = now()
      where id = v_hold.id returning * into v_hold;
  end if;
  v_response := jsonb_build_object('ok', true, 'hold_id', v_hold.id, 'status', v_hold.status, 'correlation_id', p_correlation_id);
  insert into booking_api.booking_audit_log (business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id, correlation_id, idempotency_key_hash, outcome)
  values (p_business_id, 'SERVICE', p_account_id, 'release_hold', 'reservation', v_hold.id, p_correlation_id,
    encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'SUCCEEDED');
  insert into booking_api.integration_outbox (event_type, business_id, aggregate_id, correlation_id, payload)
  values ('availability.changed', p_business_id, v_hold.id, p_correlation_id,
    jsonb_build_object('location_id', v_hold.location_id, 'staff_id', v_hold.staff_id));
  perform booking_api.complete_idempotency(p_account_id, 'release_hold', p_idempotency_key, 200, v_response);
  return v_response;
end;
$$;

create or replace function booking_api.create_booking(
  p_account_id uuid,
  p_business_id uuid,
  p_hold_id uuid,
  p_customer_ref text,
  p_idempotency_key text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, extensions, pg_catalog
as $$
declare
  v_hold booking_api.reservations;
  v_booking booking_api.bookings;
  v_price integer;
  v_currency text;
  v_duration integer;
  v_fingerprint text;
  v_replay jsonb;
  v_response jsonb;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'bookings:write');
  perform booking_api.expire_holds();
  v_fingerprint := encode(digest(concat_ws('|', p_business_id, p_hold_id, coalesce(p_customer_ref, '')), 'sha256'), 'hex');
  v_replay := booking_api.claim_idempotency(p_account_id, p_business_id, 'create_booking', p_idempotency_key, v_fingerprint, p_correlation_id);
  if v_replay is not null then return v_replay; end if;

  select * into v_hold from booking_api.reservations
   where id = p_hold_id and business_id = p_business_id and account_id = p_account_id
   for update;
  if not found or v_hold.kind <> 'HOLD' or v_hold.status <> 'ACTIVE' or v_hold.expires_at <= now() then
    raise exception 'hold_expired_or_invalid' using errcode = 'P0001';
  end if;
  v_duration := booking_api.service_duration_minutes(p_business_id, v_hold.location_id, v_hold.staff_id, v_hold.service_id);
  if upper(v_hold.time_range) <> lower(v_hold.time_range) + make_interval(mins => v_duration) then
    raise exception 'service_duration_changed' using errcode = 'P0001';
  end if;
  select p.price_cents, p.currency into v_price, v_currency
    from booking_api.service_price(p_business_id, v_hold.location_id, v_hold.staff_id, v_hold.service_id, lower(v_hold.time_range)) p;

  insert into booking_api.bookings (
    business_id, service_id, account_id, customer_ref, status, starts_at, ends_at,
    price_cents, currency, location_id, staff_id, reservation_id, correlation_id, idempotency_key
  ) values (
    p_business_id, v_hold.service_id, p_account_id, p_customer_ref, 'confirmed',
    lower(v_hold.time_range), upper(v_hold.time_range), v_price, v_currency,
    v_hold.location_id, v_hold.staff_id, v_hold.id, p_correlation_id, p_idempotency_key
  ) returning * into v_booking;
  update booking_api.reservations
     set kind = 'BOOKING', expires_at = null, booking_id = v_booking.id, updated_at = now()
   where id = v_hold.id;

  v_response := jsonb_build_object(
    'ok', true, 'booking_id', v_booking.id, 'business_id', p_business_id,
    'location_id', v_booking.location_id, 'staff_id', v_booking.staff_id,
    'service_id', v_booking.service_id, 'starts_at', v_booking.starts_at,
    'ends_at', v_booking.ends_at, 'price_cents', v_booking.price_cents,
    'currency', v_booking.currency, 'status', v_booking.status,
    'correlation_id', p_correlation_id
  );
  insert into booking_api.booking_audit_log (business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id, correlation_id, idempotency_key_hash, outcome)
  values (p_business_id, 'SERVICE', p_account_id, 'create_booking', 'booking', v_booking.id, p_correlation_id,
    encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'SUCCEEDED');
  insert into booking_api.integration_outbox (event_type, business_id, aggregate_id, correlation_id, payload)
  values ('booking.created', p_business_id, v_booking.id, p_correlation_id,
    jsonb_build_object('location_id', v_booking.location_id, 'staff_id', v_booking.staff_id,
      'service_id', v_booking.service_id, 'starts_at', v_booking.starts_at, 'ends_at', v_booking.ends_at));
  perform booking_api.complete_idempotency(p_account_id, 'create_booking', p_idempotency_key, 201, v_response);
  return v_response;
end;
$$;

create or replace function booking_api.reschedule_booking(
  p_account_id uuid,
  p_business_id uuid,
  p_booking_id uuid,
  p_location_id uuid,
  p_staff_id uuid,
  p_starts_at timestamptz,
  p_idempotency_key text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, extensions, pg_catalog
as $$
declare
  v_booking booking_api.bookings;
  v_reservation booking_api.reservations;
  v_duration integer;
  v_range tstzrange;
  v_fingerprint text;
  v_replay jsonb;
  v_response jsonb;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'bookings:write');
  perform booking_api.expire_holds();
  v_fingerprint := encode(digest(concat_ws('|', p_business_id, p_booking_id, p_location_id, p_staff_id, p_starts_at), 'sha256'), 'hex');
  v_replay := booking_api.claim_idempotency(p_account_id, p_business_id, 'reschedule_booking', p_idempotency_key, v_fingerprint, p_correlation_id);
  if v_replay is not null then return v_replay; end if;

  select * into v_booking from booking_api.bookings
   where id = p_booking_id and business_id = p_business_id and account_id = p_account_id
   for update;
  if not found or v_booking.status <> 'confirmed' then raise exception 'booking_not_reschedulable' using errcode = 'P0001'; end if;
  select * into v_reservation from booking_api.reservations where id = v_booking.reservation_id for update;
  if not found or v_reservation.kind <> 'BOOKING' or v_reservation.status <> 'ACTIVE' then
    raise exception 'booking_reservation_invalid' using errcode = 'P0001';
  end if;

  v_duration := booking_api.service_duration_minutes(p_business_id, p_location_id, p_staff_id, v_booking.service_id);
  v_range := tstzrange(p_starts_at, p_starts_at + make_interval(mins => v_duration), '[)');
  begin
    perform booking_api.assert_staff_available(p_business_id, p_location_id, p_staff_id, v_booking.service_id, v_range, v_reservation.id);
    update booking_api.reservations
       set location_id = p_location_id, staff_id = p_staff_id, time_range = v_range,
           correlation_id = p_correlation_id, idempotency_key = p_idempotency_key, updated_at = now()
     where id = v_reservation.id;
  exception when exclusion_violation then
    v_response := jsonb_build_object('ok', false, 'error', 'reservation_conflict');
    perform booking_api.complete_idempotency(p_account_id, 'reschedule_booking', p_idempotency_key, 409, v_response);
    return v_response;
  end;
  update booking_api.bookings
     set location_id = p_location_id, staff_id = p_staff_id,
         starts_at = lower(v_range), ends_at = upper(v_range),
         correlation_id = p_correlation_id, idempotency_key = p_idempotency_key,
         reschedule_count = reschedule_count + 1, updated_at = now()
   where id = v_booking.id
   returning * into v_booking;

  v_response := jsonb_build_object('ok', true, 'booking_id', v_booking.id,
    'starts_at', v_booking.starts_at, 'ends_at', v_booking.ends_at,
    'location_id', v_booking.location_id, 'staff_id', v_booking.staff_id,
    'status', v_booking.status, 'correlation_id', p_correlation_id);
  insert into booking_api.booking_audit_log (business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id, correlation_id, idempotency_key_hash, outcome,
    metadata)
  values (p_business_id, 'SERVICE', p_account_id, 'reschedule_booking', 'booking', v_booking.id, p_correlation_id,
    encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'SUCCEEDED',
    jsonb_build_object('previous_starts_at', v_reservation.time_range));
  insert into booking_api.integration_outbox (event_type, business_id, aggregate_id, correlation_id, payload)
  values ('booking.rescheduled', p_business_id, v_booking.id, p_correlation_id,
    jsonb_build_object('location_id', v_booking.location_id, 'staff_id', v_booking.staff_id,
      'service_id', v_booking.service_id, 'starts_at', v_booking.starts_at, 'ends_at', v_booking.ends_at));
  perform booking_api.complete_idempotency(p_account_id, 'reschedule_booking', p_idempotency_key, 200, v_response);
  return v_response;
end;
$$;

create or replace function booking_api.cancel_booking(
  p_account_id uuid,
  p_business_id uuid,
  p_booking_id uuid,
  p_idempotency_key text,
  p_correlation_id text
)
returns jsonb
language plpgsql
security definer
set search_path = booking_api, extensions, pg_catalog
as $$
declare
  v_booking booking_api.bookings;
  v_reservation booking_api.reservations;
  v_fingerprint text;
  v_replay jsonb;
  v_response jsonb;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'bookings:write');
  v_fingerprint := encode(digest(concat_ws('|', p_business_id, p_booking_id), 'sha256'), 'hex');
  v_replay := booking_api.claim_idempotency(p_account_id, p_business_id, 'cancel_booking', p_idempotency_key, v_fingerprint, p_correlation_id);
  if v_replay is not null then return v_replay; end if;

  select * into v_booking from booking_api.bookings
   where id = p_booking_id and business_id = p_business_id and account_id = p_account_id
   for update;
  if not found then raise exception 'booking_not_found' using errcode = 'P0001'; end if;
  select * into v_reservation from booking_api.reservations where id = v_booking.reservation_id for update;
  if v_booking.status = 'cancelled' then
    v_response := jsonb_build_object('ok', true, 'booking_id', v_booking.id,
      'status', 'cancelled', 'correlation_id', p_correlation_id);
    perform booking_api.complete_idempotency(p_account_id, 'cancel_booking', p_idempotency_key, 200, v_response);
    return v_response;
  end if;
  update booking_api.bookings set status = 'cancelled', cancelled_at = now(), updated_at = now(),
    correlation_id = p_correlation_id, idempotency_key = p_idempotency_key
    where id = v_booking.id returning * into v_booking;
  update booking_api.reservations set status = 'CANCELLED', updated_at = now()
    where id = v_reservation.id and status = 'ACTIVE';

  v_response := jsonb_build_object('ok', true, 'booking_id', v_booking.id,
    'status', 'cancelled', 'correlation_id', p_correlation_id);
  insert into booking_api.booking_audit_log (business_id, actor_type, actor_id, operation, aggregate_type, aggregate_id, correlation_id, idempotency_key_hash, outcome)
  values (p_business_id, 'SERVICE', p_account_id, 'cancel_booking', 'booking', v_booking.id, p_correlation_id,
    encode(digest(p_idempotency_key, 'sha256'), 'hex'), 'SUCCEEDED');
  insert into booking_api.integration_outbox (event_type, business_id, aggregate_id, correlation_id, payload)
  values ('booking.cancelled', p_business_id, v_booking.id, p_correlation_id,
    jsonb_build_object('location_id', v_booking.location_id, 'staff_id', v_booking.staff_id,
      'service_id', v_booking.service_id));
  perform booking_api.complete_idempotency(p_account_id, 'cancel_booking', p_idempotency_key, 200, v_response);
  return v_response;
end;
$$;

create or replace function booking_api.get_availability(
  p_account_id uuid,
  p_business_id uuid,
  p_location_id uuid,
  p_service_id uuid,
  p_from timestamptz,
  p_to timestamptz,
  p_staff_id uuid default null
)
returns table (staff_id uuid, starts_at timestamptz, ends_at timestamptz)
language plpgsql
stable
security definer
set search_path = booking_api, pg_catalog
as $$
declare
  v_interval integer;
  v_notice integer;
  v_max_days integer;
  v_timezone text;
begin
  perform booking_api.authorize_service_account(p_account_id, p_business_id, 'availability:read');
  if p_to <= p_from or p_to - p_from > interval '31 days' then
    raise exception 'invalid_availability_window' using errcode = '22023';
  end if;
  select l.booking_interval_minutes, l.minimum_notice_minutes, l.maximum_advance_days, l.timezone
    into v_interval, v_notice, v_max_days, v_timezone
    from booking_api.locations l
   where l.id = p_location_id and l.business_id = p_business_id and l.status = 'active';
  if not found then raise exception 'location_unavailable' using errcode = 'P0001'; end if;

  return query
  with eligible as (
    select distinct sm.id,
      booking_api.service_duration_minutes(p_business_id, p_location_id, sm.id, p_service_id) duration
    from booking_api.staff_members sm
    join booking_api.staff_location_assignments a on a.staff_id = sm.id and a.location_id = p_location_id and a.status = 'active'
    join booking_api.staff_services ss on ss.staff_id = sm.id and ss.service_id = p_service_id and ss.active
      and (ss.location_id is null or ss.location_id = p_location_id)
    where sm.business_id = p_business_id and sm.status = 'active'
      and (p_staff_id is null or sm.id = p_staff_id)
  ), candidates as (
    select e.id staff_id, gs starts_at, gs + make_interval(mins => e.duration) ends_at
    from eligible e
    cross join lateral generate_series(
      greatest(p_from, now() + make_interval(mins => v_notice)),
      least(p_to, now() + make_interval(days => v_max_days)),
      make_interval(mins => v_interval)
    ) gs
  )
  select c.staff_id, c.starts_at, c.ends_at
    from candidates c
   where c.ends_at <= p_to
     and exists (
       select 1 from booking_api.location_hours h
        where h.location_id = p_location_id and h.business_id = p_business_id and not h.is_closed
          and h.weekday = extract(dow from c.starts_at at time zone v_timezone)::smallint
          and (c.starts_at at time zone v_timezone)::date = (c.ends_at at time zone v_timezone)::date
          and (c.starts_at at time zone v_timezone)::time >= h.opens_at
          and (c.ends_at at time zone v_timezone)::time <= h.closes_at
     )
     and (
       exists (
         select 1 from booking_api.staff_schedules s
          where s.staff_id = c.staff_id and s.location_id = p_location_id and s.business_id = p_business_id
            and s.status = 'active'
            and s.weekday = extract(dow from c.starts_at at time zone v_timezone)::smallint
            and s.effective_dates @> (c.starts_at at time zone v_timezone)::date
            and (c.starts_at at time zone v_timezone)::time >= s.starts_at
            and (c.ends_at at time zone v_timezone)::time <= s.ends_at
       ) or exists (
         select 1 from booking_api.schedule_exceptions e
          where e.staff_id = c.staff_id and e.location_id = p_location_id and e.business_id = p_business_id
            and e.available and e.time_range @> tstzrange(c.starts_at, c.ends_at, '[)')
       )
     )
     and not exists (
       select 1 from booking_api.schedule_exceptions e
        where e.staff_id = c.staff_id and e.location_id = p_location_id and e.business_id = p_business_id
          and not e.available and e.time_range && tstzrange(c.starts_at, c.ends_at, '[)')
     )
     and not exists (
       select 1 from booking_api.blackouts b
        where b.business_id = p_business_id
          and (b.location_id is null or b.location_id = p_location_id)
          and (b.staff_id is null or b.staff_id = c.staff_id)
          and b.time_range && tstzrange(c.starts_at, c.ends_at, '[)')
     )
     and not exists (
       select 1 from booking_api.reservations r
        where r.business_id = p_business_id and r.staff_id = c.staff_id and r.status = 'ACTIVE'
          and r.time_range && tstzrange(c.starts_at, c.ends_at, '[)')
          and (r.kind = 'BOOKING' or r.expires_at > now())
     )
   order by c.starts_at, c.staff_id;
end;
$$;

-- Retire privileged access to the slot-authority operations while preserving
-- their definitions for rollback/compatibility inspection.
revoke execute on function booking_api.create_hold(uuid, uuid, uuid, uuid, text, integer) from service_role;
revoke execute on function booking_api.confirm_booking(uuid, uuid, text) from service_role;
revoke execute on function booking_api.cancel_booking(uuid, uuid) from service_role;

revoke all on function booking_api.authorize_service_account(uuid, uuid, text) from public, anon, authenticated;
revoke all on function booking_api.service_duration_minutes(uuid, uuid, uuid, uuid) from public, anon, authenticated;
revoke all on function booking_api.service_price(uuid, uuid, uuid, uuid, timestamptz) from public, anon, authenticated;
revoke all on function booking_api.assert_staff_available(uuid, uuid, uuid, uuid, tstzrange, uuid) from public, anon, authenticated;
revoke all on function booking_api.claim_idempotency(uuid, uuid, text, text, text, text) from public, anon, authenticated;
revoke all on function booking_api.complete_idempotency(uuid, text, text, integer, jsonb) from public, anon, authenticated;
revoke all on function booking_api.create_hold(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer) from public, anon, authenticated;
revoke all on function booking_api.release_hold(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function booking_api.create_booking(uuid, uuid, uuid, text, text, text) from public, anon, authenticated;
revoke all on function booking_api.reschedule_booking(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text) from public, anon, authenticated;
revoke all on function booking_api.cancel_booking(uuid, uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function booking_api.get_availability(uuid, uuid, uuid, uuid, timestamptz, timestamptz, uuid) from public, anon, authenticated;

grant execute on function booking_api.create_hold(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text, integer) to service_role;
grant execute on function booking_api.release_hold(uuid, uuid, uuid, text, text) to service_role;
grant execute on function booking_api.create_booking(uuid, uuid, uuid, text, text, text) to service_role;
grant execute on function booking_api.reschedule_booking(uuid, uuid, uuid, uuid, uuid, timestamptz, text, text) to service_role;
grant execute on function booking_api.cancel_booking(uuid, uuid, uuid, text, text) to service_role;
grant execute on function booking_api.get_availability(uuid, uuid, uuid, uuid, timestamptz, timestamptz, uuid) to service_role;
grant execute on function booking_api.expire_holds() to service_role;
