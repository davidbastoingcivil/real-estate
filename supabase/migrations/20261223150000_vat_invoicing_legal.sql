-- Phase 1 (commercial readiness): VAT on plan prices, buyer invoicing data, invoice tracking per
-- payment, and the platform's public legal identity (used by the SaaS terms on every tenant site).

-- 1. VAT per plan. price_cop stays the price before taxes; the checkout charges the total.
alter table public.plans add column if not exists vat_rate numeric(5,4) not null default 0.19
  check (vat_rate >= 0 and vat_rate < 1);

create or replace function public.plan_total_cop(p_price bigint, p_vat_rate numeric)
returns bigint language sql immutable set search_path to ''
as $$ select round(p_price * (1 + coalesce(p_vat_rate, 0)))::bigint $$;
grant execute on function public.plan_total_cop(bigint, numeric) to anon, authenticated, service_role;

-- 2. Who the invoice is issued to (the agency that pays). Owners/admins edit it from "Equipo y plan".
alter table public.organizations
  add column if not exists billing_legal_name text,
  add column if not exists billing_tax_id_type text check (billing_tax_id_type in ('NIT', 'CC', 'CE', 'PAS')),
  add column if not exists billing_tax_id text check (billing_tax_id ~ '^[0-9A-Za-z-]{4,20}$'),
  add column if not exists billing_email text check (billing_email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  add column if not exists billing_address text,
  add column if not exists billing_city text;
grant update (billing_legal_name, billing_tax_id_type, billing_tax_id, billing_email, billing_address, billing_city)
  on public.organizations to authenticated;

-- 3. Invoice tracking: every approved payment that activates a plan needs an electronic invoice.
alter table public.billing_events
  add column if not exists subtotal_cop bigint,
  add column if not exists vat_cop bigint,
  add column if not exists buyer jsonb,
  add column if not exists invoice_status text not null default 'not_required'
    check (invoice_status in ('not_required', 'pending', 'issued')),
  add column if not exists invoice_number text,
  add column if not exists invoice_issued_at timestamptz;

create or replace function public.billing_apply_event(p_provider text, p_external_id text, p_organization_id uuid, p_event_type text,
  p_status text, p_amount_cop bigint, p_payload jsonb, p_plan_code text default null)
returns text language plpgsql security definer set search_path to ''
as $function$
declare
  inserted integer;
  updated integer;
  target_plan text;
  target_price bigint;
  target_vat numeric;
  target_total bigint;
  outcome text := 'applied';
begin
  insert into public.billing_events (provider, external_id, organization_id, event_type, status, amount_cop, payload)
  values (p_provider, p_external_id, p_organization_id, p_event_type, p_status, p_amount_cop, coalesce(p_payload, '{}'))
  on conflict (provider, external_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return 'duplicate'; end if;
  if p_organization_id is null then return 'unmatched'; end if;

  if p_status = 'APPROVED' then
    -- The plan named in the reference, or the organization's current plan when renewing.
    target_plan := coalesce(p_plan_code, (select plan_code from public.organizations where id = p_organization_id));
    select price_cop, vat_rate into target_price, target_vat from public.plans where code = target_plan;
    target_total := public.plan_total_cop(target_price, target_vat);
    if target_price is null or target_price <= 0 then
      outcome := 'plan_not_purchasable';
    elsif coalesce(p_amount_cop, 0) < target_total then
      outcome := 'amount_too_low';
    else
      update public.organizations set plan_code = target_plan, billing_status = 'active', suspended_reason = null, suspended_at = null,
        -- Days left in the trial or the paid period carry over.
        current_period_end = greatest(coalesce(current_period_end, trial_ends_at, now()), now()) + interval '1 month', updated_at = now()
      where id = p_organization_id and deletion_scheduled_at is null
        -- A payment lifts suspensions for non-payment only; manual ones stay for the platform admin.
        and (billing_status in ('active', 'past_due') or (billing_status = 'suspended' and suspended_reason = 'Pago vencido por más de 7 días'));
      get diagnostics updated = row_count;
      if updated = 0 then outcome := 'needs_review'; end if;
    end if;

    -- Money was received in every APPROVED case, so it must be invoiced (or refunded) either way.
    -- The VAT split uses the amount actually paid.
    update public.billing_events e set
      subtotal_cop = round(coalesce(p_amount_cop, 0) / (1 + coalesce(target_vat, 0)))::bigint,
      vat_cop = coalesce(p_amount_cop, 0) - round(coalesce(p_amount_cop, 0) / (1 + coalesce(target_vat, 0)))::bigint,
      invoice_status = 'pending',
      buyer = (select jsonb_build_object('organization', o.name, 'legal_name', o.billing_legal_name, 'tax_id_type', o.billing_tax_id_type,
        'tax_id', o.billing_tax_id, 'email', o.billing_email, 'address', o.billing_address, 'city', o.billing_city,
        'plan', target_plan, 'outcome', outcome) from public.organizations o where o.id = p_organization_id)
    where e.provider = p_provider and e.external_id = p_external_id;
  end if;
  -- A declined attempt only gets logged: access keeps running until the paid period (or trial)
  -- ends, and billing_daily_maintenance handles expiry from there.

  insert into public.audit_logs (organization_id, organization_slug, action, details)
  values (p_organization_id, (select slug from public.organizations where id = p_organization_id), 'billing.' || lower(coalesce(p_status, 'event')),
    jsonb_build_object('provider', p_provider, 'external_id', p_external_id, 'amount_cop', p_amount_cop, 'plan', target_plan, 'outcome', outcome));
  return outcome;
end $function$;
revoke all on function public.billing_apply_event(text, text, uuid, text, text, bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public.billing_apply_event(text, text, uuid, text, text, bigint, jsonb, text) to service_role;

-- Platform admin marks an invoice as issued (number from the DIAN / billing software).
create or replace function public.admin_mark_invoice_issued(p_event_id bigint, p_invoice_number text)
returns void language plpgsql security definer set search_path to ''
as $$
begin
  if not public.is_platform_admin() then raise exception 'not allowed'; end if;
  if coalesce(trim(p_invoice_number), '') = '' then raise exception 'invoice number required'; end if;
  update public.billing_events set invoice_status = 'issued', invoice_number = trim(p_invoice_number), invoice_issued_at = now()
  where id = p_event_id and invoice_status = 'pending';
  insert into public.audit_logs (organization_id, action, details)
  select organization_id, 'billing.invoice_issued', jsonb_build_object('event_id', p_event_id, 'invoice_number', trim(p_invoice_number))
  from public.billing_events where id = p_event_id;
end $$;
revoke all on function public.admin_mark_invoice_issued(bigint, text) from public, anon;
grant execute on function public.admin_mark_invoice_issued(bigint, text) to authenticated;

-- 4. Public legal identity of the platform (default organization): shown in the SaaS terms and as
-- data processor ("encargado") in every tenant's privacy policy. Only the legal* keys are exposed.
create or replace function public.platform_legal()
returns jsonb language sql stable security definer set search_path to ''
as $$
  select jsonb_build_object('brandName', s.data->>'brandName') ||
    coalesce((select jsonb_object_agg(key, value) from jsonb_each(s.data) where key like 'legal%'), '{}'::jsonb)
  from public.site_settings s join public.organizations o on o.id = s.organization_id
  where o.is_default and s.id = 'brand'
$$;
grant execute on function public.platform_legal() to anon, authenticated;
