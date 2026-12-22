-- Commercial rebrand of the platform's default organization: "David Basto Real Estate" -> "Prediato".
update public.organizations set name = 'Prediato', slug = 'prediato', updated_at = now()
where is_default and slug = 'david-basto';

update public.site_settings set data = data || jsonb_build_object(
  'brandName', 'Prediato', 'brandSubtitle', 'Real Estate', 'brandMark', 'P',
  'contactName', 'Equipo Prediato', 'contactRole', 'Asesoría inmobiliaria',
  'siteDescription', 'Inmuebles en Colombia con informe técnico y financiero: catastro, entorno, norma urbana y cuota en un solo lugar.')
where organization_id = (select id from public.organizations where is_default);

-- Property codes: DBRE-… (David Basto Real Estate) -> PRD-… (Prediato).
update public.properties set property_code = 'PRD-' || substr(property_code, 6) where property_code like 'DBRE-%';
