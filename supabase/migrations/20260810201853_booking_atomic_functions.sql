create or replace function booking_api.expire_holds()
returns integer
language plpgsql
security definer
set search_path = booking_api, public
as $$
declare
  affected integer;
begin
  with expired as (
    update booking_api.booking_holds h
       set status = 'expired'
     where h.status = 'active' and h.expires_at <= now()
     returning h.slot_id
  )
  update booking_api.availability_slots s
     set status = 'open', updated_at = now()
   where s.id in (select slot_id from expired) and s.status = 'held';
  get diagnostics affected = row_count;
  return affected;
end;
$$;

create or replace function booking_api.create_hold(
  p_account_id uuid,
  p_business_id uuid,
  p_service_id uuid,
  p_slot_id uuid,
  p_idempotency_key text,
  p_ttl_seconds integer default 300
)
returns booking_api.booking_holds
language plpgsql
security definer
set search_path = booking_api, public
as $$
declare
  existing booking_api.booking_holds;
  slot booking_api.availability_slots;
  created booking_api.booking_holds;
begin
  perform booking_api.expire_holds();
  select * into existing from booking_api.booking_holds where account_id=p_account_id and idempotency_key=p_idempotency_key;
  if found then return existing; end if;

  select * into slot from booking_api.availability_slots where id=p_slot_id and business_id=p_business_id for update;
  if not found or slot.status <> 'open' or (slot.service_id is not null and slot.service_id <> p_service_id) then
    raise exception 'slot_unavailable' using errcode='P0001';
  end if;

  update booking_api.availability_slots set status='held', updated_at=now() where id=p_slot_id;
  insert into booking_api.booking_holds(business_id,slot_id,service_id,account_id,idempotency_key,expires_at)
  values(p_business_id,p_slot_id,p_service_id,p_account_id,p_idempotency_key,now()+make_interval(secs=>greatest(30,p_ttl_seconds)))
  returning * into created;
  return created;
end;
$$;

create or replace function booking_api.confirm_booking(
  p_account_id uuid,
  p_hold_id uuid,
  p_customer_ref text default null
)
returns booking_api.bookings
language plpgsql
security definer
set search_path = booking_api, public
as $$
declare
  h booking_api.booking_holds;
  s booking_api.availability_slots;
  svc booking_api.services;
  b booking_api.bookings;
begin
  perform booking_api.expire_holds();
  select * into h from booking_api.booking_holds where id=p_hold_id and account_id=p_account_id for update;
  if not found or h.status <> 'active' or h.expires_at <= now() then raise exception 'hold_expired' using errcode='P0001'; end if;
  select * into s from booking_api.availability_slots where id=h.slot_id for update;
  if s.status <> 'held' then raise exception 'slot_unavailable' using errcode='P0001'; end if;
  select * into svc from booking_api.services where id=h.service_id and active=true;
  if not found then raise exception 'service_unavailable' using errcode='P0001'; end if;

  insert into booking_api.bookings(business_id,service_id,slot_id,account_id,customer_ref,starts_at,ends_at,price_cents)
  values(h.business_id,h.service_id,h.slot_id,p_account_id,p_customer_ref,s.starts_at,s.ends_at,svc.price_cents)
  returning * into b;
  update booking_api.booking_holds set status='consumed' where id=h.id;
  update booking_api.availability_slots set status='booked', updated_at=now() where id=h.slot_id;
  return b;
end;
$$;

create or replace function booking_api.cancel_booking(p_account_id uuid,p_booking_id uuid)
returns booking_api.bookings
language plpgsql
security definer
set search_path = booking_api, public
as $$
declare b booking_api.bookings;
begin
  select * into b from booking_api.bookings where id=p_booking_id and account_id=p_account_id for update;
  if not found then raise exception 'booking_not_found' using errcode='P0001'; end if;
  if b.status='cancelled' then return b; end if;
  update booking_api.bookings set status='cancelled',cancelled_at=now(),updated_at=now() where id=b.id returning * into b;
  if b.slot_id is not null then update booking_api.availability_slots set status='open',updated_at=now() where id=b.slot_id and status='booked'; end if;
  return b;
end;
$$;

revoke all on function booking_api.expire_holds() from public, anon, authenticated;
revoke all on function booking_api.create_hold(uuid,uuid,uuid,uuid,text,integer) from public, anon, authenticated;
revoke all on function booking_api.confirm_booking(uuid,uuid,text) from public, anon, authenticated;
revoke all on function booking_api.cancel_booking(uuid,uuid) from public, anon, authenticated;
grant execute on function booking_api.expire_holds() to service_role;
grant execute on function booking_api.create_hold(uuid,uuid,uuid,uuid,text,integer) to service_role;
grant execute on function booking_api.confirm_booking(uuid,uuid,text) to service_role;
grant execute on function booking_api.cancel_booking(uuid,uuid) to service_role;