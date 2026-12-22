-- Cross-tenant isolation, suspension, e-mail blocking, plan limits and 1-click deletion.
-- Runs entirely inside one transaction and always rolls back: the final RAISE reports
-- "ALL TENANT TESTS PASSED" (or the first failing assertion). Safe on production.
-- Run with: Supabase SQL editor, `psql -f`, or the Supabase MCP execute_sql tool.
do $$
declare
  user_a uuid := gen_random_uuid();
  user_b uuid := gen_random_uuid();
  super_admin uuid := (select user_id from public.platform_admins limit 1);
  org_a uuid;
  org_b uuid;
  prop_a bigint;
  prop_b bigint;
  n integer;
  ok boolean;
  paths text[];
  type_label text := (select label from public.property_types order by sort_order limit 1);

begin
  -- Fixtures (as the table owner).
  insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
  values (user_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-a@test.invalid', now(), '{}', '{}', now(), now()),
         (user_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'tenant-b@test.invalid', now(), '{}', '{}', now(), now());

  -- ---------- User A creates organization A ----------
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'email', 'tenant-a@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  org_a := public.create_organization('Inmobiliaria Prueba A', 'prueba-a-' || substr(md5(random()::text), 1, 6), '573001112233', null, '{}');
  insert into public.properties (organization_id, title, slug, price, location, lat, lng, type, is_published)
  values (org_a, 'Casa A', 'casa-a-' || substr(md5(random()::text), 1, 8), 100000000, 'Bogotá', 4.65, -74.05, type_label, false) returning id into prop_a;
  -- A second organization for the same owner is refused (quota).
  begin
    perform public.create_organization('Otra de A', 'otra-a-' || substr(md5(random()::text), 1, 6), null, null, '{}');
    raise exception 'FAIL: owner quota not enforced';
  exception when others then
    if sqlerrm not like '%quota_exceeded%' then raise; end if;
  end;
  execute 'reset role';

  -- ---------- User B creates organization B ----------
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'email', 'tenant-b@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  org_b := public.create_organization('Inmobiliaria Prueba B', 'prueba-b-' || substr(md5(random()::text), 1, 6), null, null, '{}');
  insert into public.properties (organization_id, title, slug, price, location, lat, lng, type, is_published)
  values (org_b, 'Casa B', 'casa-b-' || substr(md5(random()::text), 1, 8), 200000000, 'Medellín', 6.24, -75.58, type_label, true) returning id into prop_b;

  -- B cannot read A's unpublished property, edit it, delete it, or write into A.
  select count(*) into n from public.properties where id = prop_a;
  if n <> 0 then raise exception 'FAIL: B can read an unpublished property of A'; end if;
  update public.properties set title = 'hacked' where id = prop_a;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B can update A''s property'; end if;
  delete from public.properties where id = prop_a;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B can delete A''s property'; end if;
  begin
    insert into public.properties (organization_id, title, slug, price, location, lat, lng, type) values (org_a, 'Intruso', 'intruso-' || substr(md5(random()::text), 1, 8), 1, 'x', 4.6, -74.1, type_label);
    raise exception 'FAIL: B can insert into A';
  exception when insufficient_privilege then null; end;
  begin
    update public.site_settings set data = '{}' where organization_id = org_a;
    get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: B can edit A''s brand'; end if;
  end;
  -- B cannot read A's leads, members or audit log, nor call governance RPCs.
  select count(*) into n from public.organization_members where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL: B can list A''s members'; end if;
  select count(*) into n from public.audit_logs where organization_id = org_a;
  if n <> 0 then raise exception 'FAIL: B can read A''s audit log'; end if;
  begin
    perform public.admin_list_organizations();
    raise exception 'FAIL: B can call admin_list_organizations';
  exception when insufficient_privilege then null; end;
  -- A changed only through RPC: B cannot change its own billing status directly.
  begin
    update public.organizations set billing_status = 'active', plan_code = 'enterprise' where id = org_b;
    raise exception 'FAIL: members can edit billing columns';
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------- Anonymous visitor ----------
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  select count(*) into n from public.properties where id = prop_b;
  if n <> 1 then raise exception 'FAIL: anon cannot read a published property of an active organization'; end if;
  select count(*) into n from public.properties where id = prop_a;
  if n <> 0 then raise exception 'FAIL: anon can read an unpublished property'; end if;
  -- A visitor can leave a lead exactly as the public site sends it (organization included).
  insert into public.leads (organization_id, name, phone_number, interested_property_id, lead_type, details, consent_accepted, consent_version)
  values (org_b, 'Visitante', '+573001234567', prop_b, 'property_inquiry', '', true, '2026-11-06');
  begin
    select count(*) into n from public.leads;
    if n <> 0 then raise exception 'FAIL: anon can read leads'; end if;
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.get_unified_comparables(4.65, -74.05, 1000, type_label, 80);
    raise exception 'FAIL: anon can run comparables';
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  -- ---------- Platform admin suspends B and blocks A's e-mail ----------
  if super_admin is null then raise exception 'FAIL: no platform admin configured'; end if;
  perform set_config('request.jwt.claims', json_build_object('sub', super_admin, 'email', 'super@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.admin_set_organization_status(org_b, 'suspended', 'Prueba de suspensión', false);
  perform public.admin_block_email('tenant-a@test.invalid', 'Prueba de bloqueo');
  execute 'reset role';

  -- Suspended B: its published property disappears for visitors and B loses write access.
  perform set_config('request.jwt.claims', json_build_object('role', 'anon')::text, true);
  execute 'set local role anon';
  select count(*) into n from public.properties where id = prop_b;
  if n <> 0 then raise exception 'FAIL: suspended organization still public'; end if;
  begin
    insert into public.leads (organization_id, name, phone_number, interested_property_id, lead_type, consent_accepted, details) values (org_b, 'Visitante', '3001234567', prop_b, 'property_inquiry', true, '');
    raise exception 'FAIL: leads accepted for a suspended organization';
  exception when insufficient_privilege then null; end;
  execute 'reset role';

  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'email', 'tenant-b@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  update public.properties set title = 'edit while suspended' where id = prop_b;
  get diagnostics n = row_count; if n <> 0 then raise exception 'FAIL: suspended organization can still edit'; end if;
  ok := public.has_org_role(org_b);
  if ok then raise exception 'FAIL: has_org_role true while suspended'; end if;
  execute 'reset role';

  -- Blocked e-mail A: no access although the organization is active.
  perform set_config('request.jwt.claims', json_build_object('sub', user_a, 'email', 'tenant-a@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select count(*) into n from public.properties where id = prop_a;
  if n <> 0 then raise exception 'FAIL: blocked e-mail still reads its data'; end if;
  if not public.is_current_email_blocked() then raise exception 'FAIL: block not reported'; end if;
  execute 'reset role';

  -- ---------- Plan limit (trial = 10 properties) ----------
  perform set_config('request.jwt.claims', json_build_object('sub', super_admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  perform public.admin_set_organization_status(org_b, 'active', null, false);
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', user_b, 'email', 'tenant-b@test.invalid', 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    for n in 1..10 loop
      insert into public.properties (organization_id, title, slug, price, location, lat, lng, type) values (org_b, 'Lote ' || n, 'lote-' || n || '-' || substr(md5(random()::text), 1, 8), 1, 'x', 6.2, -75.5, type_label);
    end loop;
    raise exception 'FAIL: plan property limit not enforced';
  exception when insufficient_privilege then
    if sqlerrm not like '%plan_property_limit%' then raise; end if;
  end;
  execute 'reset role';

  -- ---------- 1-click deletion ----------
  perform set_config('request.jwt.claims', json_build_object('sub', super_admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    perform public.admin_delete_organization_cascade(org_b, 'wrong-slug');
    raise exception 'FAIL: deletion without the right slug';
  exception when others then if sqlerrm not like '%slug_mismatch%' then raise; end if; end;
  paths := public.admin_delete_organization_cascade(org_b, (select slug from public.organizations where id = org_b));
  begin
    perform public.admin_delete_organization_cascade((select id from public.organizations where is_default), (select slug from public.organizations where is_default));
    raise exception 'FAIL: default organization can be deleted';
  exception when insufficient_privilege then null; end;
  execute 'reset role';
  select count(*) into n from public.properties where organization_id = org_b;
  if n <> 0 then raise exception 'FAIL: properties of the deleted organization remain'; end if;
  select count(*) into n from public.organization_members where organization_id = org_b;
  if n <> 0 then raise exception 'FAIL: members of the deleted organization remain'; end if;
  select count(*) into n from public.site_settings where organization_id = org_b;
  if n <> 0 then raise exception 'FAIL: brand settings of the deleted organization remain'; end if;
  select count(*) into n from public.audit_logs where organization_id = org_b and action = 'organization.deleted';
  if n <> 1 then raise exception 'FAIL: deletion not audited'; end if;

  raise exception 'ALL TENANT TESTS PASSED (rolled back)';
end $$;
