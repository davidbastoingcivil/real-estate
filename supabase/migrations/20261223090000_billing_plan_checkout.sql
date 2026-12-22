-- Online checkout (Wompi): an approved payment activates the plan it was bought for, only if
-- the amount covers that plan's price. References look like ORG-<org uuid>-<plan code>-<nonce>.
drop function if exists public.billing_apply_event(text, text, uuid, text, text, bigint, jsonb);

create or replace function public.billing_apply_event(
  p_provider text, p_external_id text, p_organization_id uuid, p_event_type text, p_status text,
  p_amount_cop bigint, p_payload jsonb, p_plan_code text default null)
returns text
language plpgsql
security definer
set search_path to ''
as $function$
declare
  inserted integer;
  updated integer;
  target_plan text;
  target_price bigint;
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
    select price_cop into target_price from public.plans where code = target_plan;
    if target_price is null or target_price <= 0 then
      outcome := 'plan_not_purchasable';
    elsif coalesce(p_amount_cop, 0) < target_price then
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
