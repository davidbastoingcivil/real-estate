# Plataforma multi-inmobiliaria: acceso por correo, gobernanza y cobro

Versión corregida de la especificación «Auth por Correo + Multi-Tenant con Gobernanza por Email y Eliminación en 1 Clic», tal como quedó implementada (diciembre 2026).

## 1. Modelo

| Tabla | Para qué |
|---|---|
| `organizations` | Una inmobiliaria: nombre, `slug` (subdominio), dominio propio, plan, estado de cobro, fechas de prueba/periodo, borrado programado. Una sola es `is_default` (David Basto Real Estate) y está protegida. |
| `organization_members` | Usuario ↔ organización con rol `owner`, `admin` o `advisor` y bloqueo individual. |
| `organization_invitations` | Invitaciones de 7 días por correo; se comparten como enlace (no requiere servidor de correo). |
| `plans` | `trial` (14 días), `starter`, `professional`, `enterprise` con límites de inmuebles, usuarios, informes PDF/mes y consultas IGAC/DANE/mes. |
| `usage_counters` | Consumo mensual por organización (`reports`, `official_syncs`). |
| `platform_admins` | Super administradores (reemplaza la variable de entorno propuesta en la especificación original). |
| `blocked_emails` | Correos vetados en toda la plataforma. |
| `audit_logs` | Toda acción de gobernanza, cobro y equipo. |
| `billing_events` | Eventos de pago idempotentes (`provider`, `external_id`). |

Todas las tablas de negocio (`properties`, `leads`, `site_settings`, `property_official_data`, `property_geo_analytics`, `property_valuations`, `properties_geoai_metrics`) tienen `organization_id NOT NULL`. Las tablas hijas lo heredan del inmueble por trigger. Los catálogos (`property_types`, `spatial_pois`, `spatial_areas`, `market_comparables`) siguen siendo compartidos.

Estados de cobro: `active` y `past_due` operan (past_due muestra aviso); `suspended` y `canceled` cortan el panel y ocultan el sitio público.

## 2. Seguridad (RLS)

- Toda política usa funciones `security definer` con `search_path = ''`: `has_org_role`, `my_active_organization_ids`, `org_is_public`, `is_platform_admin`.
- Visitantes: solo inmuebles publicados y marca de organizaciones operativas. Los leads solo se aceptan para organizaciones operativas.
- Miembros: leen y escriben solo su organización; borrar inmuebles y editar marca/equipo exige `owner` o `admin`.
- Las columnas de cobro (`plan_code`, `billing_status`, …) no son editables por los clientes: solo por RPC de gobernanza o el webhook.
- Storage: rutas `{organization_id}/...`; las rutas antiguas (`properties/`, `brand/`) pertenecen a la organización principal.
- Comparables y AVM requieren sesión y se limitan a la organización del usuario.
- Prueba de aislamiento: `supabase/tests/tenant_isolation.sql` (se revierte sola; termina con «ALL TENANT TESTS PASSED»). Pruebas unitarias: `npm test`.

## 3. Rutas

| Ruta | Función |
|---|---|
| `/login` | Contraseña, enlace/código por correo y registro (con confirmación de correo). |
| `/auth/callback` | Intercambio del código o `token_hash`. |
| `/onboarding/organization` | Alta de inmobiliaria (14 días de prueba) o aceptación de invitación (`?invite=`). |
| `/billing-locked` | Organización suspendida, correo bloqueado o miembro bloqueado. |
| `/admin` | Panel de la organización activa (selector si pertenece a varias). |
| `/admin/team` | Equipo, invitaciones y consumo del plan. |
| `/admin/super` | Panel maestro: suspender/reactivar, bloquear correos, eliminar (30 días de gracia o inmediato con confirmación del slug), purgar vencidas, auditoría. |
| `/api/billing/wompi` | Webhook de Wompi (firma SHA-256 verificada). |
| `/api/cron/billing` | Tarea diaria: vence pruebas/periodos → `past_due`; 7 días después → `suspended`. |

El sitio público identifica la inmobiliaria por el host: dominio propio exacto → primer subdominio como `slug` → organización principal.

## 4. Cobro

1. Crear el enlace de pago o widget de Wompi con referencia `ORG-<organization_id>-<lo-que-sea>`.
2. En Wompi, URL de eventos: `https://<dominio>/api/billing/wompi`.
3. `APPROVED` renueva un mes; `DECLINED`/`ERROR`/`VOIDED` pasa a `past_due`.

## 5. Variables de entorno nuevas (Vercel, solo servidor)

| Variable | Uso |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Webhook y tarea diaria. Sin ella esas rutas responden 503 y todo lo demás funciona. |
| `WOMPI_EVENTS_SECRET` | Verificación de la firma de Wompi. |
| `CRON_SECRET` | Protege `/api/cron/billing`. |

Para subdominios por inmobiliaria se necesita un dominio propio con comodín (`*.tudominio.com`) en Vercel; con `*.vercel.app` solo funciona el sitio principal.

## 6. Pendiente antes de vender

- Plan Pro de Supabase (backups diarios, sin pausa por inactividad; la base ya usa ~470 de 500 MB).
- Activar «Leaked password protection» en Supabase Auth.
- SMTP propio en Supabase Auth (el correo integrado permite pocos envíos por hora).
- Términos, política de datos (Ley 1581) y contrato de encargo de tratamiento por inmobiliaria.
- Rotar la clave de Croma.
