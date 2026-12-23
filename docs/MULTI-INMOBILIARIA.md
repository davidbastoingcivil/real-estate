# Plataforma multi-inmobiliaria: acceso por correo, gobernanza y cobro

Versión corregida de la especificación «Auth por Correo + Multi-Tenant con Gobernanza por Email y Eliminación en 1 Clic», tal como quedó implementada (diciembre 2026).

## 1. Modelo

| Tabla | Para qué |
|---|---|
| `organizations` | Una inmobiliaria: nombre, `slug` (subdominio), dominio propio, plan, estado de cobro, fechas de prueba/periodo, borrado programado. Una sola es `is_default` (Prediato) y está protegida. |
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

1. «Equipo y plan» (dueño o administrador) muestra los planes con precio y un botón que abre el Web Checkout de Wompi
   (tarjeta, PSE, Nequi, Bancolombia) con referencia `ORG-<organization_id>-<plan>-<nonce>` y firma de integridad.
   La pantalla de cuenta suspendida por falta de pago ofrece el mismo botón para reactivar.
2. En Wompi, URL de eventos: `https://<dominio>/api/billing/wompi`.
3. `APPROVED` activa el plan de la referencia por un mes **solo si el monto cubre su precio**; los días que quedaban
   (prueba o periodo pagado) se conservan. El mismo evento repetido no suma dos veces.
4. Un pago rechazado solo se registra: el acceso sigue hasta que vence el periodo y la tarea diaria hace el resto.
5. Un pago no levanta una suspensión manual del panel maestro: queda en `billing_events` con resultado `needs_review`.
6. Sin `WOMPI_PUBLIC_KEY`/`WOMPI_INTEGRITY_SECRET` los botones muestran «Pago en línea próximamente».

## 5. Variables de entorno nuevas (Vercel, solo servidor)

| Variable | Uso |
|---|---|
| `SUPABASE_SERVICE_ROLE_KEY` | Webhook y tarea diaria. Sin ella esas rutas responden 503 y todo lo demás funciona. |
| `WOMPI_PUBLIC_KEY` | Llave pública (`pub_test_…` en pruebas, `pub_prod_…` en producción). |
| `WOMPI_INTEGRITY_SECRET` | Firma de integridad del checkout. |
| `WOMPI_EVENTS_SECRET` | Verificación de la firma de los eventos de Wompi. |
| `CRON_SECRET` | Protege `/api/cron/billing`. |

Para subdominios por inmobiliaria se necesita un dominio propio con comodín (`*.tudominio.com`) en Vercel; con `*.vercel.app` solo funciona el sitio principal.

## 6. Pendiente antes de vender

- Plan Pro de Supabase (backups diarios, sin pausa por inactividad; la base ya usa ~470 de 500 MB).
- Activar «Leaked password protection» en Supabase Auth.
- SMTP propio en Supabase Auth (el correo integrado permite pocos envíos por hora).
- Términos, política de datos (Ley 1581) y contrato de encargo de tratamiento por inmobiliaria.
- Rotar la clave de Croma.

## IVA, facturación electrónica y textos legales

- `plans.price_cop` es el precio **antes de impuestos** y `plans.vat_rate` la tarifa de IVA (0.19 por defecto). El checkout cobra `plan_total_cop(price_cop, vat_rate)`, y `billing_apply_event` exige ese total. Si el contador confirma que el servicio no causa IVA, basta con `update plans set vat_rate = 0`.
- Antes de pagar, el dueño o un admin registra los datos de facturación en «Equipo y plan» (`organizations.billing_*`). Para un NIT, el dígito de verificación se calcula y valida con el algoritmo de la DIAN.
- Cada pago aprobado queda en `billing_events` con `invoice_status = 'pending'`, base, IVA y una copia de los datos del comprador. El panel maestro (`/admin/super`) lista las facturas por emitir; al emitirlas en la DIAN o en el software de facturación, se registra el número con `admin_mark_invoice_issued`.
- Datos legales del responsable de cada sitio (nombre o razón social, documento, dirección, correo): «Diseño del sitio → Datos legales». Se guardan en `site_settings` y **no** en el repositorio. Los de la plataforma se leen con `platform_legal()`.
- Páginas públicas: `/privacidad` (Ley 1581), `/terminos` (Ley 1480, Ley 527; parte B con las condiciones SaaS y el rol de encargado) y `/metodologia` (Ley 1673: el valor estimado no es un avalúo). Las autorizaciones de datos guardan `LEGAL_VERSION` (`src/lib/legal.ts`). Cambia esa constante cuando cambien los textos.
- `src/lib/propertySanity.ts` bloquea datos imposibles (habitaciones y baños que no caben en el área) y pide confirmar los valores inusuales de precio por m².
