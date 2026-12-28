# ODÍSEA — Landing (Contexto del proyecto)

> Fuente de verdad de este proyecto para Claude Code. Mantener actualizado a
> medida que se avanza. (Distinto de JuventudApp: son proyectos separados.)

---

## 1. Qué es

Landing / web de **ODÍSEA**, productora de eventos de música electrónica en
Uruguay (Colonia del Sacramento). Muestra eventos y promociones, permite a las
personas **registrarse, confirmar su cuenta por email** y a un admin gestionar
eventos y usuarios. En producción en **https://odiseaoficial.com** (redirige a
`www.`), desplegada en **Vercel**.

---

## 2. Stack

- **Frontend:** React 18 + Vite + TypeScript + Tailwind. UI shadcn/ui (Radix),
  `sonner` (toasts), `react-router-dom`, `react-hook-form` + `zod`,
  `@tanstack/react-query`, `recharts`, `libphonenumber-js`, `lucide-react`.
- **Backend/DB:** **Supabase** (Postgres + Auth + Storage). No hay backend propio;
  el front pega directo a Supabase con la anon key.
- **Deploy:** Vercel (build `vite build`). SPA con rewrites a `/index.html`
  (`vercel.json`). Push a `master` → deploy automático.
- **Scripts:** `npm run dev` | `build` | `preview` | `lint`.

---

## 3. Estructura

- `src/pages/` — páginas por ruta: `Index`, `Register`, `Login`, `ForgotPassword`,
  `ResetPassword`, `AuthCallback`, `Profile`, `Admin`, `Terms`, `Privacy`, `NotFound`.
- `src/contexts/AuthContext.tsx` — **núcleo**: sesión, login/register/logout,
  perfil (`profiles`), eventos (CRUD admin + realtime), promos de cumpleaños.
- `src/components/` — UI propia + `src/components/ui/` (shadcn).
- `src/lib/supabase.ts` — cliente Supabase (`persistSession`, `detectSessionInUrl`).
- `supabase/` — DDL y migraciones **a mano** (`schema.sql` + `v3..v8`) + template
  de email. **Se corren manualmente** en el SQL Editor de Supabase.
- `public/` — assets servidos tal cual en producción (incluye `email-logo-*.png`).

---

## 4. Config / secretos

- `.env` (fuera del repo, en `.gitignore`): `VITE_SUPABASE_URL`,
  `VITE_SUPABASE_ANON_KEY`. Ver `.env.example`.
- Cuenta **admin única e inmutable**: `lisoftuy@gmail.com` (enforzado en front y DB,
  ver `v6_lock_admin.sql`). Correo de contacto público: `odiseaoficialcolonia@gmail.com`.

---

## 5. Flujo de registro / confirmación de email (Supabase Auth)

Estado actual (funcionando en producción):

1. **Registro** (`Register.tsx` → `AuthContext.register`): `signUp` con metadata
   (nombre, cédula, etc.) y `emailRedirectTo = <origin>/auth/callback`. Hay campo
   **"Confirmar email"** (coincidencia obligatoria + `onPaste` bloqueado) anti-typo.
2. **"Confirm email" está PRENDIDO** en Supabase → `signUp` no devuelve sesión;
   se muestra "REVISÁ TU EMAIL". Sin confirmar **no** se puede iniciar sesión.
3. **Perfil sólo al confirmar** (`v7_profile_on_confirm.sql`): un trigger crea la
   fila en `public.profiles` recién cuando `email_confirmed_at` pasa de NULL a fecha.
   Mientras no confirme, no existe perfil (los datos viven en `auth.users`).
4. **Callback** (`AuthCallback.tsx`): consume el token, crea sesión y muestra
   **"¡BIENVENIDO, {NOMBRE}!"** (nombre desde la metadata de la sesión) y redirige.
5. **Expiración 5 min**: setting Supabase **Authentication → Emails → Email OTP
   Expiration = 300**. Link vencido → callback muestra "LINK INVÁLIDO".
6. **Limpieza automática** (`v8_cleanup_unconfirmed.sql`): job `pg_cron` que corre
   cada 5 min y borra de `auth.users` los no-confirmados con **> 15 min**, así el
   email queda libre si alguien se equivocó al tipearlo.
7. **Reenvío**: `AuthContext.resendConfirmation` (botón en Register y Login).

> Config de Supabase que debe estar seteada (dashboard, no en repo):
> - Authentication → Providers → Email → **Confirm email ON**.
> - Authentication → URL Configuration → **Site URL** `https://odiseaoficial.com`
>   y **Redirect URLs** con `https://odiseaoficial.com/auth/callback`.
> - Email OTP Expiration = **300**.
> - Template "Confirm signup" = contenido de `supabase/email-confirm-signup.html`.

**Envío de mails — Resend:** para no depender del SMTP de prueba de Supabase (límite
bajo), se configura **Resend** como SMTP propio (dominio `odiseaoficial.com`, remitente
`no-reply@odiseaoficial.com`, DNS en Vercel). Runbook paso a paso en
**`supabase/RESEND_SMTP.md`**. Es trabajo de dashboards/DNS (sin cambios de código).

---

## 6. Migraciones SQL (orden)

`schema.sql` (base) → `profile_features.sql` → `v3_profile_and_promos.sql` →
`v4_sale_ends_at.sql` → `v5_fix_registration.sql` → `v6_lock_admin.sql` →
`v7_profile_on_confirm.sql` → `v8_cleanup_unconfirmed.sql` →
`v9_ticket_deliveries.sql` → `v10_delivery_user_link.sql` → `v11_operator_role.sql` →
`v12_birthday_signups.sql` → `v13_payment_accounts.sql` →
`v14_birthday_minor_warning.sql` → `v15_ticket_types.sql` →
`v16_birthday_self_service.sql` → `v17_purge_rejected_birthdays.sql` →
`v18_delivery_ticket_types.sql` → `v19_site_settings.sql` →
`v20_birthday_role.sql` → `v21_ticket_promos.sql` → `v22_manager_role.sql` →
`v23_profile_city.sql` → `v24_promo_windows.sql` → `v25_event_slug.sql` →
`v26_event_groups.sql` → `v27_site_banners.sql` → `v28_ticket_abono.sql` →
`v29_ticket_stock.sql` → `v30_operador_banners_etiquetas.sql` →
`v32_orden_eventos_home.sql` → `v33_galeria_eventos_anteriores.sql` → `v34_evento_etiqueta.sql` → `v35_votacion_disfraces.sql` → `v36_votacion_slug.sql` → `v37_galeria_albumes.sql` → `v38_album_link_externo.sql` →
`v39_comprobantes_ventas.sql` → `v40_ventas_por_estado.sql` → `v41_pedidos_sin_vencimiento.sql` →
`v42_votacion_ganadores.sql` → `v43_mi_pedido_y_cupo_lote.sql` → `v44_mis_pedidos.sql` → `v45_varios_comprobantes.sql` → `v46_cumples_con_evento.sql` → `v47_historia_odisea.sql` → `v48_moneda_evento.sql` → `v49_evento_proximamente.sql` → `v50_cancelados_y_devoluciones.sql` → `v51_comprobante_devolucion.sql` → `v52_roles_y_caja.sql` → `v53_orden_no_enviada.sql` → `v54_campanas_mail.sql` → `v55_carritos_abandonados.sql` → `v56_base_mailing.sql` → `v57_campana_varias_listas.sql` → `v58_sorteos.sql` → `v59_ticketera.sql` → `v60_carrito_vuelve.sql` → `v61_invitaciones.sql` → `v62_ubicacion_evento.sql` → `v63_rol_puerta.sql` → `v64_busqueda_puerta.sql` → `v65_mis_entradas.sql` → `v66_historial_puerta.sql` → `v67_cedula_ventas.sql` → `v68_beneficio_compradores.sql`.
> **v39 y v40 nacieron como v35 y v36** en otra rama, al mismo tiempo que las votaciones
> de Franco usaban esos números. Se renumeraron antes de correrlas: si alguna vez aparece
> un `v35_comprobantes_ventas.sql` o `v36_ventas_por_estado.sql`, es la versión vieja.

Todas idempotentes y pensadas para pegarse en el SQL Editor. Al agregar una nueva,
seguir la numeración `vN_...` y documentar arriba qué hace.

**v9 — Entregas de entradas:** tabla `ticket_deliveries` (sólo admin vía RLS) para
llevar a mano a quién enviarle las entradas por mail y a quién ya se le enviaron,
**agrupado por evento** (reemplaza el Excel). Datos del cliente (nombre, contacto,
ubicación, documento) + `quantity` + `value` (total pagado) + estado `pending`/`sent`.
FK a `events` con `on delete restrict` (no se puede borrar un evento con entregas
cargadas). UI: pestaña **Entregas** en el panel admin (`DeliveriesAdmin` en
`Admin.tsx`); acceso a datos en `src/lib/deliveries.ts`.

**v10 — Link a cliente registrado:** columna opcional `user_id` en
`ticket_deliveries` (FK a `profiles`, `on delete set null`). Si el que compra ya es
usuario registrado, el form permite elegirlo con `UserSearchSelect` (typeahead, ver v12)
y copia sus datos del perfil (badge "Registrado"); si no, carga manual. La lista de Entregas es **mobile-first**
(tarjetas en celular, tabla en desktop). Extras del módulo: exportar CSV de la lista
visible, aviso de duplicados (mismo email+evento) y resumen de recaudación. El envío
de las entradas al cliente es **manual** (botón ✉️ que abre el correo; se marca como
enviada a mano).

**v11 — Rol `operador`:** rol intermedio entre `user` y `admin`. El operador entra al
panel pero **sólo ve/gestiona Entregas** (no eventos ni usuarios). DB: helper
`is_staff()` (admin u operador); las políticas de `ticket_deliveries` y la lectura de
`profiles` pasan a `is_staff()`. Front: `isStaffRole()` en `AuthContext`; el guard de
`Admin.tsx` deja pasar a staff y fuerza la pestaña Entregas para el operador; el rol se
asigna desde la pestaña Usuarios (selector user/operador). El admin sigue siendo único
(`lisoftuy@gmail.com`).

**v12 — Promo cumpleaños:** tabla `birthday_signups` (RLS `is_staff()`) para registrar
a quién le corresponde el beneficio de cumpleaños y a quién ya se le dio el regalo.
La persona puede ser un **usuario registrado** (`user_id` opcional a `profiles`; el form
trae sus datos del perfil y quedan editables) o **alguien de afuera** (carga manual).
Campos: nombre, apellido, documento + país/depto, **fecha de nacimiento**, email y
teléfono (opcionales), notas, `event_id` **opcional** (`on delete set null`) y el toggle
`gift_given` + `gift_given_at`. **Mayoría de edad:** validada en el form y con un trigger
en la DB (trigger y no CHECK porque `current_date` no es inmutable). **v14 la convirtió
en aviso, ver abajo.** Otro trigger mantiene coherente `gift_given_at`.
**Foto del frente del documento:** bucket **privado** `id-photos` (`public = false`,
políticas de `storage.objects` para staff); se guarda la **ruta** en `id_photo_path`, no
una URL pública, y el panel la muestra con **URLs firmadas de 5 min** — nunca se expone
un documento de identidad por link permanente. UI: pestaña **Cumpleaños** en el panel
(`BirthdaysAdmin` + `BirthdayFormModal` + `IdPhotoModal` en `Admin.tsx`), accesible a
**admin y operador** (`OPERATOR_TABS`); acceso a datos en `src/lib/birthdays.ts`. Lista
mobile-first agrupada por evento, ordenada por cumple más próximo, con buscador,
contador "cumple en N días", export CSV (sin la foto) y aviso de documento repetido.
En el form, elegir un usuario registrado usa `UserSearchSelect`
(`src/components/UserSearchSelect.tsx`): typeahead que filtra por nombre/email/documento/
teléfono ignorando tildes, con navegación por teclado (reemplaza al `<select>` nativo,
inusable con muchos usuarios). La foto del documento se puede **arrastrar y soltar**
sobre el recuadro o **pegar con Ctrl+V**, además del explorador de archivos.

**v13 — Cuentas de cobro por evento:** los datos para transferir estaban **hardcodeados**
en `TicketPurchaseModal.tsx` (una sola cuenta Itaú). Ahora hay catálogo `payment_accounts`
(label interno, titular, banco, tipo, nro de cuenta, documento, nota, `active`, `is_default`)
y `events.payment_account_id` **not null** con `on delete restrict`: cada evento cobra en la
cuenta que se le asigne y **no se puede publicar un evento sin cuenta**. Para retirar una
cuenta se **desactiva** (borrarla falla si algún evento la usa → el error 23503 se traduce a
un mensaje claro); así los eventos viejos conservan a qué cuenta se cobró. Un trigger
mantiene una sola `is_default` (la que se propone al crear un evento). RLS: **lectura
pública** (el comprador tiene que ver a dónde transferir — ese dato ya viajaba en el JS del
sitio), escritura **sólo admin**: el operador no toca cuentas. UI: pestaña **Cuentas** en el
panel (`AccountsAdmin` + `AccountFormModal` en `Admin.tsx`, sólo admin), selector obligatorio
en el form de evento y columna "Cuenta" en la tabla de eventos; acceso a datos en
`src/lib/paymentAccounts.ts`. El modal de compra resuelve la cuenta del evento en una sola
consulta (`fetchAccountForEvent`, embed por la FK) y la usa tanto en el bloque visual como
en el mensaje de WhatsApp. La migración siembra la Itaú actual, hace backfill de los eventos
existentes y recién ahí aplica el `not null`.

**v14 — Menor de edad en cumpleaños: aviso, no bloqueo.** v12 bloqueaba en tres capas
(`max` del input de fecha, validación del submit y trigger `enforce_birthday_signup_adult`).
No servía: es habitual que la persona cumpla 18 **entre la carga y el evento** (nace el
13/08, el evento es el 24), y el sistema no puede decidirlo solo porque `event_id` es
opcional en la ficha. Ahora se puede cargar igual, avisando dos veces —mensaje en rojo bajo
la fecha con **la fecha exacta en que cumple 18** (helper `eighteenthBirthday`) y diálogo de
confirmación al guardar, mismo patrón que el documento repetido y la foto faltante—. En la
DB, el trigger de 18+ se reemplazó por uno que sólo rechaza **fechas de nacimiento futuras**.

**v15 — Tipos de entrada por evento.** Antes el evento tenía **un** precio (`events.price`) y
el sitio inventaba un único tipo `"general"` en el código. Ahora: catálogo `ticket_types`
(nombre único, `description` = qué incluye, `sort_order`, `active`) + `event_ticket_types`
(`event_id`, `ticket_type_id`, `price`, `active`, `sort_order`, único por evento+tipo). El
**precio vive en la relación**, no en el catálogo, porque el mismo "VIP" vale distinto en
cada fecha. **El evento ya no tiene precio propio:** `events.price` pasó a ser DERIVADO —el
tipo activo más barato, mantenido por el trigger `sync_event_price`— y `eventToDb` **dejó de
escribirlo**; el form muestra "desde $X". El comprador arma un carrito (cantidades por tipo)
y el total + desglose salen en el mensaje de WhatsApp; el modal ya soportaba varios tipos,
sólo se le cambió el origen de los datos. RLS: lectura pública, escritura sólo admin.
UI: pestaña **Entradas** (`TicketTypesAdmin` + `TicketTypeFormModal`) para el catálogo, y
`TicketsEditor` dentro del form de evento (tildar tipo + poner precio; al menos uno,
validado). Acceso a datos en `src/lib/ticketTypes.ts` (`saveEventTickets` reemplaza el
conjunto: borra los que salieron y hace upsert del resto).
**OJO — realtime:** `loadEvents` ahora trae los tipos embebidos
(`event_ticket_types(*, ticket_types(*))`), así que la suscripción de `events` **recarga**
en vez de parchear con el payload; parchear dejaba los eventos sin entradas (el payload de
realtime es sólo la fila de `events`). `createEvent` devuelve el `id` porque las entradas se
guardan después, en su propia tabla.

**v18 — Qué tipo de entrada compró cada uno.** `ticket_deliveries` (v9) guardaba `quantity` y
`value` pero nunca **cuál** entrada: cuando se hizo el módulo el evento tenía un precio único.
Desde v15 los tipos son una tabla y el comprador puede armar un carrito mezclado, así que el
dato existía y se perdía (el importador de mensajes lo escribía en Notas como texto suelto).
La planilla que el staff llevaba a mano **sí** tenía la columna "Tipo de entrada". Ahora hay
tabla hija `delivery_ticket_types` (`delivery_id`, `ticket_type_id`, `quantity`, `unit_price`),
sólo staff por RLS. Decisiones: **tabla hija y no una columna** porque una compra puede tener
más de un tipo; apunta al **catálogo** (`ticket_types`) y no a `event_ticket_types` porque
`saveEventTickets` **borra** las filas de esa tabla cuando el evento deja de vender un tipo, y
con una FK ahí editar las entradas de un evento fallaría por las ventas viejas; `unit_price` es
una **foto** de lo que se cobró (mismo criterio que v13); y `quantity`/`value` de la entrega
**siguen siendo la verdad**, no se derivan del desglose (hay entregas viejas sin desglose y el
staff puede cobrar un total distinto por promo o cortesía) — el form los recalcula al cargar el
desglose y avisa si no coinciden. Al editar, los tipos que la entrega tiene pero el evento ya
no vende **se muestran igual**: si no, al guardar se borraría un desglose que nadie pidió
borrar. Acceso a datos en `src/lib/deliveries.ts` (`saveDeliveryTickets`, `ticketsSummary`);
`createDelivery` ahora devuelve el `id` porque el desglose se guarda después.

**v19 — Ajustes del sitio + tema estacional.** Para Halloween 2026 la landing cambia de
paleta. La pregunta era dónde vive el interruptor: en el código (deploy para prenderlo y otro
para apagarlo) o en la base (se prende desde el panel). Va en la base, y el motivo es
operativo: el sitio está **vendiendo entradas**, así que si el tema se ve mal en un celular a
las 3 de la mañana se apaga en 5 segundos en vez de esperar un deploy. Tabla `site_settings`
clave/valor — **genérica y no una tabla `theme`** porque cuesta lo mismo y la próxima bandera
global (un banner de aviso, "preventa cerrada") no va a necesitar otra migración. RLS:
**lectura pública** (la landing tiene que saber qué pintar antes de que nadie inicie sesión;
lo que se expone es el nombre de un tema) y **escritura sólo admin** — el operador no toca la
cara pública del sitio. Está en la publicación de realtime: al prender el tema, las pestañas
ya abiertas cambian solas. El valor **no se valida en la DB** a propósito (un CHECK con los
nombres de los temas obligaría a migrar cada vez que se agrega uno, y mete reglas de UN valor
en una tabla genérica): valida el front en `src/lib/siteSettings.ts`, que cae en `base` ante
cualquier valor que no reconoce.

Front: `src/contexts/ThemeContext.tsx` lee el valor, lo escucha por realtime y lo escribe como
`data-theme` en `<html>`, que es donde `index.css` redefine los tokens. Dos detalles que
explican el diseño:

1. **El panel queda afuera.** Los tokens son globales, así que `data-theme` en `<html>` pintaría
   también Admin — que es herramienta de trabajo interna y nadie de afuera ve. La única forma
   de excluirlo es no poner el atributo en esa ruta (`isThemedPath`). Envolver el panel y
   redefinir los tokens ahí **no sirve**: modales y toasts salen por portal, fuera del wrapper.
2. **Anti-flash.** El valor viene por red: sin nada más, cada carga pinta la paleta clara y
   después salta a la oscura. Un script inline en `index.html` aplica el último tema conocido
   (cacheado en `localStorage` por el provider) antes de que React monte.

UI: pestaña **Apariencia** en el panel (`AppearanceAdmin` en `Admin.tsx`), **sólo admin**. Las
muestras de color de esa pestaña están escritas a mano y no salen de los tokens a propósito:
como el panel no se tematiza, `bg-celeste` ahí siempre daría el naranja de siempre.

**Importar la planilla histórica:** `scripts/planilla-a-sql.mjs` convierte los CSV exportados
de Google Sheets (una hoja por fecha) en un SQL para pegar en el SQL Editor. Detecta las
columnas por el nombre del encabezado (el total es la columna sin título, anterior al nombre),
normaliza el teléfono a E.164 y la plata escrita a mano, y salta las filas de plantilla. La
clave de deduplicación es **email + cantidad + total**, no sólo el email: en la planilla real
hay mails repetidos con **compras distintas** (alguien que compró para otro) y deduplicando
sólo por email se perdía una de las dos sin avisar. El SQL generado es idempotente y pide
pegar a mano el `id` de cada evento (una hoja no se puede cruzar sola con un evento: hay dos
fechas distintas el mismo día).

> **El verde de la planilla no se puede importar solo.** En la planilla, la fila verde significa
> "ya le envié las entradas", pero **el CSV no exporta colores de celda**. Se resuelve de dos
> formas: `--enviadas` si la hoja entera ya fue enviada, o una marca en la columna
> *Confirmacion* de las verdes antes de exportar (fila con marca = `sent`). Las importadas como
> enviadas llevan en `sent_at` la **fecha del evento**, no la de la importación: no se sabe el
> día exacto del envío, pero es una aproximación razonable y no dice que se enviaron hoy. El
> bloque de cada hoja aborta con un mensaje claro si el `id` de evento pegado no existe.

**v20 — Rol `cumples` (encargado de la promo de cumpleaños).** Tercer rol de staff,
al lado de `operador` (v11). Entra al panel y ve **únicamente** la pestaña
Cumpleaños: no ve Entregas —o sea, no ve las ventas, los montos ni los datos de los
compradores—, ni eventos, ni usuarios, ni cuentas de cobro.

> **Por qué NO alcanzaba con sumarlo a `is_staff()`.** Esa función es la que protege
> `ticket_deliveries`: agregarle el rol le abría la recaudación entera de una, que es
> exactamente lo contrario de lo que este rol existe para hacer. Va una función
> aparte y `is_staff()` queda intacta:
>
> - `is_staff()` → admin, operador → **Entregas**
> - `is_birthday_staff()` → admin, operador, cumples → **Cumpleaños + fotos de documento**
>
> El operador queda incluido en la nueva porque **hoy ya ve Cumpleaños**
> (`TABS_POR_ROL` en `Admin.tsx`): la migración no le saca acceso a nadie.

La política del bucket privado `id-photos` también pasa a `is_birthday_staff()`. Sin
eso el rol ve la lista pero no puede abrir la cédula, que es una de las cosas para
las que existe. La lectura de `profiles` se suma con una política **aparte**
(`profiles_select_birthday_staff`) en vez de modificar la de v11: varias políticas
permisivas se combinan con OR, así que agregar una no le saca acceso a nadie ni
depende del orden en que se corran las migraciones.

El candado del admin único (v6) no se toca: `enforce_unique_admin()` sólo reescribe
el rol cuando el email es el del admin oficial o cuando alguien intenta ponerse
`admin`, así que `cumples` pasa sin que lo toque.

**Front.** `TABS_POR_ROL` reemplaza al viejo `OPERATOR_TABS` + `if (!isOperator)`:
con dos roles limitados esa condición ya no alcanzaba y con tres era ilegible. El
sidebar y el ruteo leen la misma tabla, así que no puede aparecer un botón que la
pestaña después rechaza. **Es comodidad, no seguridad** — lo que separa los módulos
de verdad son las políticas RLS.

## 6.7 El aviso de WhatsApp al cumpleañero

Al **aprobar** una solicitud se abre un modal con el mensaje ya armado; el encargado
lo lee, lo edita si quiere y lo manda. **No manda nada solo**, y es a propósito: un
envío automático de verdad necesita la API de WhatsApp Business. Esto abre el chat
con el texto puesto, que es lo que el staff ya hacía a mano.

El modal se abre **después** de que la aprobación quedó guardada. Si el update falla
no tiene que aparecer un mensaje que le diga a la persona que su beneficio está
confirmado cuando en la base no lo está.

**El texto vive en `src/lib/birthdayMessage.ts`** y está calcado del que el staff ya
escribía: no es un texto inventado, el autor pasó la captura de un mensaje real. Por
eso no es un cupón ni un aviso formal sino una **presentación personal** — el
beneficio son regalitos que el encargado entrega en mano durante la noche, así que
lo que importa es que la persona sepa QUIÉN se los va a dar y tenga su número.

> Tres reglas del texto, pedidas explícitamente: **sin emojis** (van signos de
> exclamación en su lugar), **firma con el nombre real del encargado** —sale de su
> perfil; un "somos el equipo de ODÍSEA" impersonal rompe justo lo que el mensaje
> hace— y **que no suene a IA**: nada de viñetas, frases simétricas ni
> "¡Esperamos verte pronto!".

> **El evento es opcional en la ficha** (`event_id` es nullable desde v12), así que el
> mensaje se arma igual sin él: no nombra el evento ni cierra con "nos vemos el N",
> que sería hablar de algo que no existe. El día se saca cortando el string ISO y no
> con `new Date()`, por el mismo motivo que `formatEventDate`: interpretarlo como
> fecha lo pasa a UTC y puede devolver el día anterior.

> **El teléfono también es opcional.** Sin teléfono se aprueba igual, pero el botón
> queda deshabilitado explicando por qué, y queda el de copiar el mensaje. Nunca se
> abre un chat vacío.

> **El mensaje sale del WhatsApp del encargado, o sea de su número personal**, no del
> de ODÍSEA. Es consecuencia de abrir `wa.me` desde su teléfono, y acá es lo buscado:
> el texto justamente dice "te dejo mi número". Si alguna vez tiene que salir del
> número de ODÍSEA, no se arregla con otro link — hay que ir a la API de WhatsApp
> Business.

En las fichas ya aprobadas queda un botón de WhatsApp para reenviar: el mensaje sale
solo al aprobar, pero puede no haberse mandado ahí (sin teléfono en ese momento, o el
encargado cerró el modal). Y el filtro **"A revisar"** es el que abre por defecto para
el rol `cumples`, que es donde empieza su trabajo; admin y operador entran donde
entraban siempre.


**v21 — Promos de entrada (2x1, 2da al 50%, 3x2).** Catálogo `ticket_promos` +
unión `event_ticket_promos`, mismo molde que `ticket_types` ↔
`event_ticket_types` (v15) y por el mismo motivo: **la misma promo se aplica a
varios eventos**.

**Un solo mecanismo, tres números.** `cada N entradas, M con X% de descuento`.
La cuenta vive en `src/lib/ticketPromos.ts`:

    descuento = floor(cantidad / everyN) * discountedUnits * precio * percentOff / 100

| Promo | N | M | X |
|---|---|---|---|
| 2x1 | 2 | 1 | 100% |
| 2da al 50% | 2 | 1 | 50% |
| 3x2 | 3 | 1 | 100% |
| 3 al precio de 1 | 3 | 2 | 100% |
| cada 4, 2 a mitad | 4 | 2 | 50% |

> **El tercer número se agregó después de probarlo.** La primera versión tenía M
> fijo en 1, que alcanza para 2x1 y 3x2 pero **no** para "3 al precio de 1" ni
> "cada 4, dos a mitad de precio" — el autor lo detectó cargando promos reales.
> Un CHECK exige `M < N`: descontar las N sería regalar el grupo entero.

> **Con el doble de entradas la promo entra DOS veces**, a propósito. Si entrara
> una sola vez, premiaría comprar de a dos y castigaría comprar de a cuatro.
> Verificado: 4 entradas de $700 con "2da al 50%" pagan $2100.

> **Los tres números son INTERNOS.** El comprador ve el `name` que escribió el
> admin ("2x1") y el precio ya descontado, nunca la fórmula.

**El formulario se rehízo porque no se entendía.** La primera versión eran cajas
con las etiquetas "CADA N ENTRADAS" y "DESCUENTO EN 1 (%)": correctas y bastante
incomprensibles. Ahora tiene **atajos** (2x1, 3x2, 2da al 50%, 3 al precio de 1)
que cargan los tres números de un click —nadie piensa "cada 2, 1 al 100%", piensa
"2x1"—, la regla escrita como **una frase con los números adentro** ("Cada `3`
entradas, `2` salen con `100`% de descuento"), y el ejemplo en vivo con plata,
que es lo único que de verdad se lee.

> **Apunta al CATÁLOGO `ticket_types`, no a `event_ticket_types`.** Misma lección
> que v18: `saveEventTickets` **borra** filas de esa tabla cuando un evento deja
> de vender un tipo, y una FK ahí haría fallar la edición de las entradas de un
> evento que tenga una promo cargada.

> **Si dos promos vigentes se pisan sobre el mismo tipo, gana la que más
> descuenta.** La tabla permite varias a propósito —es lo que deja programar una
> de preventa y otra después, cada una con su ventana— y elegir la mejor para el
> comprador es la única regla que no necesita explicación. **No se acumulan.**

**Las fechas son inclusivas de los dos lados** y se comparan contra el día local,
armado con los getters de `Date` y **no** con `toISOString()`: ése pasa a UTC y
en Uruguay (UTC−3) devuelve el día siguiente desde las 21:00, así que una promo
que vence hoy se apagaría tres horas antes. Mismo motivo que `formatEventDate`.

**El total se calcula en el sitio** (decisión del autor sobre la alternativa de
mostrarlo informativo): el cliente ve lo que va a pagar y el staff no hace
cuentas. Eso toca el camino de la plata, y por eso:

> **El subtotal de cada línea del mensaje ya viene descontado**, así que **los
> ítems siguen sumando el TOTAL** y el importador del panel no necesita saber
> nada de promos para que la cuenta cierre — en particular, no salta el aviso de
> "no coinciden" de v18. La línea `PROMO:` va aparte y sólo explica por qué el
> total es más bajo que el precio de lista; sin ella, al vendedor le llega un
> número que no le cierra y parece un error de tipeo del cliente. Se toca
> `buildPurchaseMessage` **y** `parsePurchaseMessage` de una vez, que es la regla
> de 6.2.

> **El descuento se calcula UNA vez, en `lineas`.** De ahí salen la pantalla, el
> TOTAL y el mensaje. Antes el total se recalculaba en dos lugares; con
> descuentos de por medio eso es pedir que algún día muestren números distintos.

**UI.** Pestaña **Promos** (sólo admin) para el catálogo, en
`src/components/admin/PromosAdmin.tsx` — **fuera de `Admin.tsx`**, que ya pasa
las 5000 líneas; lo nuevo empieza afuera. Dentro del form de evento,
`EventPromosEditor` va **debajo** de `TicketsEditor` porque una promo se aplica
sobre un tipo de entrada: sólo se ofrecen los tipos que el evento ya vende, y si
se saca un tipo sus promos se caen solas. En la card del evento se muestra un
cartel con la promo —deduplicado por nombre y oculto si está agotado—, porque una
promo escondida detrás de un click no vende nada.

> **Trampa encontrada por TypeScript:** `promos.filter(promoVigente)` le pasa el
> **índice** como segundo argumento, que en esa función es `hoy`. Comparaba las
> fechas contra un número. Va `.filter((p) => promoVigente(p))`.

> **La carrera que hacía parecer que no se guardaba nada.** El autor reportó
> "clickeo la promo, guardo, y no se guarda" — pero en la base estaba bien. El
> realtime **sólo escucha la tabla `events`**: al guardar, `updateEvent` la toca
> y dispara una recarga que corre **antes** de `saveEventTickets` y
> `saveEventPromos`, así que lee el estado anterior. Y como
> `event_ticket_types` y `event_ticket_promos` no tienen suscripción propia,
> nada la vuelve a disparar. Por eso `AuthContext` expone `refreshEvents` y el
> guardado lo llama **al final**. Es el mismo bug latente que tenían las entradas
> desde v15.


**v22 — El operador gestiona el panel casi entero.** Hasta acá veía 2 de 9
pestañas, porque todo lo demás —eventos, entradas, promos, cuentas,
apariencia— colgaba de `is_admin()`. Ahora hace el trabajo del día: crea y
edita eventos, tipos de entrada y promos.

    is_admin()           → sólo lisoftuy@gmail.com
    is_manager()         → admin, operador          ← NUEVA
    is_staff()           → admin, operador          → Entregas          (v11)
    is_birthday_staff()  → admin, operador, cumples → Cumpleaños        (v20)

> **`is_manager()` e `is_staff()` dan hoy el mismo conjunto y aun así son dos
> funciones.** No es duplicación: significan cosas distintas —"puede gestionar
> el contenido del sitio" contra "puede ver la recaudación"— y el día que
> aparezca un rol que sólo cargue eventos se cambia una sin tocar la otra.

**Qué NO puede el operador, y por qué.** `payment_accounts` es a dónde va la
plata; `site_settings` es la cara pública; `profiles` es cambiar roles y dar
de baja gente (la lee entera, no la escribe); y el DELETE de `events`,
`ticket_types` y `ticket_promos`, que no se deshace.

> **El corte de DELETE es por tabla, no por rol.** Las tablas de unión
> (`event_ticket_types`, `event_ticket_promos`) SÍ le dejan borrar, y es
> obligatorio: `saveEventTickets()` y `saveEventPromos()` **borran** las filas
> que salieron antes de insertar las nuevas (v15, v21). Ahí "borrar" es un paso
> de editar un evento, no una baja. Lo que queda cerrado es borrar el EVENTO
> entero o un tipo/promo del CATÁLOGO, que le pega a todos los eventos.

> **El candado de la cuenta de cobro es un trigger, no una política.** Sin él,
> "el operador no toca las cuentas" sería mentira: no puede crear ni editar una,
> pero podría **editar un evento** y apuntarlo a otra. El techo del daño es bajo
> —sólo elige entre cuentas que ya existen— pero la promesa tiene que valer en
> la base y no sólo en la pantalla. `events_payment_account_lock` corre sólo en
> UPDATE: al CREAR hay que poder elegirla, porque `payment_account_id` es
> `not null` (v13).

**Front: `src/lib/adminPermisos.ts`** reemplaza a `TABS_POR_ROL`. Esa era una
lista de pestañas y ya no alcanza: "ve Eventos" y "puede borrar un evento" son
dos preguntas distintas y una lista sólo contesta la primera. Cada permiso tiene
su espejo en la base, anotado en el archivo; si se agrega uno que la base no
tiene, el botón aparece y la acción falla con un error de RLS. El hook
`usePuede("eventos:borrar")` existe para que esconder un botón sea **una línea**:
si cuesta tres, termina no haciéndose.

**v23 — Ciudad en el perfil.** `profiles` guardaba país y departamento (v3) y
eso es demasiado grueso para decidir dónde hacer una fecha: de los eventos
cargados, **dos son en el departamento de Colonia pero en ciudades distintas**
—Colonia del Sacramento y Nueva Helvecia—, y para el filtro del panel eran el
mismo "Colonia".

**La columna es nullable, y no es pereza.** Ponerla `not null` obligaría a
inventarle un valor a todos los perfiles que ya existen, y un `''` o un
"Sin especificar" es **peor que un NULL**: se cuela en los filtros como si fuera
una ciudad de verdad y no hay forma de distinguir "no lo sabemos" de "eligió
eso". Se exige en el **registro nuevo**, que es donde se puede exigir sin
mentirle a nadie.

**El catálogo vive en `src/lib/ciudades.ts`, NO en `locations.ts`.** Ese archivo
lo importa `PhoneInput`, que sí está en la cara pública, así que las 122
localidades viajarían de arrastre con el prefijo telefónico de cada país. Es la
trampa de `manualChunks` (§6.4) a nivel de módulo.

> **Lista y no texto libre.** "Nueva Helvecia", "nueva helvecia" y "N. Helvecia"
> son tres ciudades distintas para un filtro, y los desplegables del panel se
> arman **con los datos que hay** (§6.9): texto libre los convierte en un puré.
> Pero la lista tiene las localidades principales, no las ~1.100 del país, así
> que **siempre hay una opción "Otra"** que deja escribir: sin salida, alguien de
> un pueblo chico no puede terminar de registrarse, y eso es mucho peor que un
> dato imperfecto. Lo que llega por "Otra" se guarda tal cual y se ve en el
> panel; si una se repite, se sube al catálogo.

> **El valor NO se normaliza en la DB.** Un trigger que "arregle" mayúsculas y
> tildes rompe el nombre propio de un pueblo antes de arreglar nada.

> **Sin el cambio al trigger, el campo se perdía en silencio.** El perfil no lo
> crea el front: lo crea `handle_email_confirmed()` al confirmarse el email
> (v7), leyendo la metadata de `auth.users`. Si esa función no copia `city`, el
> registro pide la ciudad, la manda... y nunca llega a `profiles`. La migración
> reescribe la función entera porque no hay forma de agregarle una columna a una
> función; lo único que cambia respecto de v7 son tres líneas.

> **El único backfill posible es Montevideo**, que es el único departamento del
> país con una sola ciudad. Cualquier otra deducción sería inventar el dato.

**Se le pide a los que ya están, sin trabarlos (`AvisoCiudad`).** Una barra
abajo con el desplegable ahí mismo y un "Ahora no" de verdad; quien la cierra no
la vuelve a ver por dos semanas. La alternativa era un modal que no se puede
saltear: llena la base más rápido, pero **si le aparece a alguien que estaba por
comprar una entrada, se pierde la venta** — y es justo la gente que más
interesa. No vuelve "nunca más" a propósito: el dato sigue haciendo falta y la
persona puede estar apurada hoy y no la semana que viene.

> **Son dos archivos (`AvisoCiudad` + `AvisoCiudadBarra`) por dos motivos.** La
> barra importa el catálogo de localidades, así que tiene que ir diferida o entra
> en el bundle de la landing para cualquiera que pase a mirar una fiesta. Y un
> `lazy` suelto que se suspende durante el render inicial —que es síncrono— hace
> que React avise por consola en **cada carga**, aunque el `fallback` sea `null`
> y no se vea nada; un error benigno que aparece siempre es exactamente lo que
> después tapa uno de verdad. Con el chequeo de sesión afuera, la suspensión pasa
> a ocurrir cuando llega `currentUser` —un cambio asincrónico— y no hay aviso. De
> yapa, el chunk **no se descarga** para quien no lo necesita.

> **El campo de ciudad de `LocationSelect` es opt-in por prop.** Ese componente
> lo usa también el formulario de cumpleaños del panel, y `birthday_signups`
> **no tiene columna de ciudad**: si apareciera solo, ahí se completaría para
> nada y encima `required` trabaría un formulario que el staff usa a diario.

> **Si el valor guardado no está en la lista, el campo abre en modo "Otra" con el
> texto puesto.** Sin eso, alguien que escribió "Puerto Gómez" abre su perfil, ve
> el desplegable en "Seleccioná..." y **al guardar pierde su ciudad sin haber
> tocado nada**.

> **Los nombres de los departamentos tienen que coincidir exactamente con los de
> `locations.ts`.** Si no coinciden, el desplegable de ciudad queda vacío y **no
> falla nada**: es silencioso. Por eso `departamentosSinCiudades()` existe y hay
> una prueba que la usa.

**v24 — Promos con vencimiento por evento, cupo y precio especial.** Base de la
sección "PROMOS ACTIVAS" de la home con contador regresivo. Tres cambios:

1. **La ventana pasa a la asignación y lleva hora.** `event_ticket_promos`
   gana `starts_at`/`ends_at` `timestamptz`: el mismo "2x1" puede vencer el
   viernes en una fecha y el sábado en otra, y un contador necesita hora. Las
   ventanas de v21 (`date`, en el catálogo) se copian **una sola vez** —al
   crear las columnas— como 00:00 a 23:59:59 hora de Uruguay. Las columnas del
   catálogo quedan **obsoletas pero no se borran** todavía: el front viejo las
   usa.
2. **Mecanismos nuevos.** "% off en todas" es la fórmula de v21 con N = 1; el
   CHECK de unidades se reescribió para prohibir sólo descontar el 100% de
   todas. "Precio especial" es `kind = 'precio_especial'` con el precio en
   `event_ticket_promos.special_price` (depende del evento y del tipo). Un
   trigger exige precio para ese tipo y lo rechaza para los descuentos, y otro
   impide cambiarle el tipo a una promo que ya está en un evento.
3. **Cupo contado desde las ventas.** `quota` (entradas, las de regalo
   incluidas) en la asignación; lo vendido sale de
   `delivery_ticket_types.promo_id` (nueva, `restrict`), no de un contador a
   mano. La home lo lee con la RPC `promo_cupos_restantes()`
   (`security definer`, sólo devuelve el número restante).

**Front.** `promoVigente` compara instantes (`Date.parse`), no días. El cupo
se aplica sólo a las entradas que quedan (quedan 3 y se compran 4 en 2x1: un
2x1 y dos a precio de lista). Las fechas se **muestran** siempre en hora de
Uruguay (`formatFinPromo`, armado con `formatToParts` porque `format()` cambia
entre motores: salía "11:59 p. m."). `AuthContext.loadEvents` pide
`promo_cupos_restantes` en paralelo y lo cuelga en `EventPromo.remaining`; si
falla, las promos se muestran igual. En el form de evento las fechas se cargan
**una vez por promo** (el editor las copia a todas sus filas) y el cupo y el
precio van por tipo. En Entregas cada tipo tiene "Promo aplicada", que el
importador de WhatsApp completa cruzando la línea `PROMO:` (el parser ahora la
devuelve desarmada en `promoLines`); si no la puede cruzar, avisa.

**Home: `PromosActivasSection`**, entre el hero y los eventos. Una tarjeta es
**una promo en un evento** (el mismo 2x1 sobre General y VIP es una sola que
dice "en General y VIP"), ordenadas por la que vence antes. **Si no hay
ninguna vigente la sección no se renderiza**, ni el título. Con más de
`HORAS_CONTADOR` (72) horas dice "Hasta el vie 12/10, 23:59"; después,
contador de días/hs/min/seg, en rojo en la última hora. El reloj late cada
segundo **sólo** si hay un contador a la vista; si no, cada minuto. El
contador es `role="timer"` sin `aria-live` (anunciar cada segundo es
inusable) y con el dato en el `aria-label`. "Comprar" abre el mismo
`TicketPurchaseModal` del evento, que aplica el descuento con la misma
`promoVigente`.

**Destacado en la primera pantalla (`PromoDestacada`).** "Promos activas" queda bajo el
banner y los dos atajos; una promo que vence en pocos días tiene que verse apenas se
entra. Por eso, bajo el banner y sobre "Ver eventos / Ver promociones", va una tarjeta
naranja por **cada promo vigente**, hasta 3, la que vence antes arriba (el mismo orden
de la sección; las demás quedan en "Promos activas"). Sale de los
**mismos datos**: no hay un texto aparte que mantener. Muestra el evento, el nombre de la
promo (hasta 2 líneas) y **el cierre entero en su propia línea** ("Hasta el mar 27/10,
23:59", o "Termina en 2d 03h 12m" en las últimas 72 hs). Tocarla abre directo la compra
de ese evento. Sin promo vigente no se renderiza nada. La cuenta de ofertas vive en
`src/lib/ofertasActivas.ts` (`useOfertas`), compartida con `PromosActivasSection`.
**Conviene un nombre de promo corto** ("5X4", "1 ENTRA DE REGALO"): es el título de la tarjeta.

> **`fetchDeliveries` ahora TIRA si la consulta falla.** La v18 nunca se había
> corrido en producción: el embed fallaba, devolvía `[]` y la pestaña Entregas
> se veía vacía sin ningún error. Ahora el panel muestra el error.

> **Ojo en la transición:** `saveEventPromos` borra y reinserta las filas de
> `event_ticket_promos` **cada vez que se guarda un evento**, aunque no se
> toquen sus promos. Con el front anterior a v24 eso **borra las ventanas
> migradas**. Entre correr la migración y el deploy, no guardar ningún evento.

**v25 — URL propia por evento.** `odiseaoficial.com/evento/halloween-colonia`.
Nace de dos necesidades que se pedían juntas: **poner una fecha en un anuncio** y
**que compartirla por WhatsApp muestre el flyer de esa fiesta** y no el logo.
Estaba propuesto desde el 16/09/2026 y pospuesto a propósito.

**Son dos mitades con costos muy distintos, y conviene no confundirlas.**

1. **La página funciona al instante.** La arma React leyendo Supabase, igual que
   todo el resto: una fecha creada hace cinco minutos ya tiene URL. Para un
   anuncio esto alcanza — el creativo se sube a Meta, no sale del `og:image`.
2. **El preview del link NO se actualiza solo.** WhatsApp, Instagram y Facebook
   **no ejecutan JavaScript**: leen el HTML crudo. Por eso se hornea un archivo
   real por evento en el build, y por eso el panel tiene el botón
   **"Actualizar páginas"** (dispara un Deploy Hook de Vercel, guardado en
   `admin_settings`).

> **El botón no "publica" el evento, que ya está publicado.** Pone al día el
> preview y el sitemap. Por eso dice lo que dice y no "Publicar".

**El slug es una COLUMNA, no algo que se calcula del nombre al vuelo.** Si se
derivara, cambiarle una tilde a un evento rompería todos los anuncios que estén
corriendo. Y lo garantiza un **trigger** y no un `not null`: el `not null`
obligaría al front a inventarlo y haría fallar cualquier insert hecho a mano.
El trigger además **normaliza** el que se manda, así que el panel no puede
guardar una URL inválida ni escribiéndola con espacios y tildes.

> **El backfill va fila por fila y no en un solo UPDATE.** En una sola
> sentencia, el trigger de cada fila lee el snapshot del inicio: dos eventos con
> el mismo nombre no se ven entre sí, calculan el mismo slug y el índice único
> revienta.

> **`slugify` usa `translate` y no la extensión `unaccent`**, que hay que
> instalar y no está en todos los proyectos. El mapeo tiene que tener **el mismo
> largo de los dos lados** o Postgres borra los sobrantes en silencio (hay una
> verificación de eso).

**El carrusel: la tarjeta entera lleva a la página**, botón de comprar incluido.
Va con un *stretched link* —un `::after` del `<Link>` del título que cubre la
tarjeta— y **no** envolviendo todo en un `<a>`: adentro hay otros dos links
(Comprar e Instagram) y **un `<a>` dentro de otro `<a>` es HTML inválido**, el
navegador rompe el árbol y el de adentro deja de andar.

> **`eventsLoaded` en `AuthContext`** distingue "la consulta todavía no volvió"
> de "no existe". `loading` es de la SESIÓN y se apaga mucho antes; sin esta
> bandera, quien llega desde un anuncio pagado ve "no encontramos esa fecha"
> medio segundo y se va.

**El horneado vive en `vite/paginasEvento.ts`, fuera de `vite.config.ts`.** No es
sólo por tamaño: así `htmlDeEvento` se puede **importar y probar**
(`scripts/probar-paginas-evento.mjs`, 31 chequeos contra el `dist` real). Corre
en `closeBundle` y parte del `dist/index.html` **terminado** —con el tema, el CSS
crítico y los scripts con hash—, en vez de engancharse a `transformIndexHtml` y
depender del orden de los plugins.

> **La prueba ya encontró un bug, y del tipo que no se ve.** La primera versión
> reemplazaba el **primer `<noscript>`** del documento… que no es el de contenido
> sino **el de la hoja de estilos** para quien tiene JavaScript apagado (§6.6).
> Dejaba a ese visitante sin estilos y metía un `<h1>` dentro del `<head>`. El
> archivo se veía perfecto. Ahora se ancla a `#root`. Es la misma forma de falla
> que el `.replace("<body>", …)` de §6.8.

> **Los datos estructurados se REEMPLAZAN, no se agregan.** `bakeEventos` dejó en
> el HTML un `Event` por cada fecha; en la página de UNA fecha, tener las cuatro
> le dice a Google que la página habla de las cuatro.

> **Se sacan `og:image:width/height/type`.** Los de la home (1200×630) son de una
> imagen apaisada hecha a propósito; los flyers son verticales, y declarar una
> medida que no es la real hace que WhatsApp recorte mal.

> **Se publica página para TODOS los eventos, también los que pasaron.** Un link
> repartido no deja de existir porque la fiesta terminó. Lo que sí queda afuera
> del **sitemap** es lo viejo.

**Falla en silencio, como `bakeTheme`.** Si Supabase no contesta durante el build
no se emite ninguna página: las URLs siguen andando por el rewrite, sin preview
propio. El **sitemap base sobrevive** porque se reescribe encima del que emitió
`seoEstatico` en vez de moverse ahí.

> **PENDIENTE DE VERIFICAR EN PRODUCCIÓN:** que Vercel resuelva
> `/evento/<slug>` (sin barra final) al archivo
> `evento/<slug>/index.html` **antes** de aplicar el rewrite de la SPA. El
> proyecto ya depende de que un archivo real le gane al rewrite (`sitemap.xml`,
> §6.8), pero eso es una ruta exacta y esto necesita además resolución de
> índice de directorio. **`vite preview` NO lo hace** —con barra final sí sirve
> el horneado, sin barra gana su fallback— así que localmente no se puede
> comprobar. Si en producción fallara, lo que se pierde es sólo el preview: la
> página se ve igual porque la arma React.

**Un solo camino a la compra: `CompraEntradas`.** El componente que era
`TicketPurchaseModal` toma un `modo`:

- `modal` — sobre el sitio, con velo y botón de cerrar. Lo usan las dos
  secciones de promos de la home.
- `pagina` — dentro de la página del evento, **sin cáscara y sin botón que lo
  abra**: el formulario está puesto. Un modal encima de una página que ya es de
  ese evento es un paso de más, y a esa página se llega desde un anuncio.

> **Es un parámetro y no dos componentes**, y el motivo es el camino de la
> plata: las cantidades, los descuentos, el total y el armado del mensaje tienen
> que salir del MISMO código. Dos copias que algún día muestran números
> distintos es exactamente lo que no puede pasar.

> **En la página se entra derecho al formulario.** El paso de "iniciá sesión o
> seguí como invitado" es un empujón a registrarse, y en el modal está bien
> porque ahí la persona ya decidió comprar; en la página del evento es una pared
> antes de ver siquiera el precio. El empujón queda como una línea arriba del
> formulario. **Ojo:** no alcanzaba con el valor inicial del `useState` — hay un
> efecto que vuelve a `auth-prompt` cuando no hay sesión, y pisaba el valor.

> **El pie fijo es del modal, no de la página.** Se intentó con
> `sticky bottom-0` y **no funciona**: el pie es el último hijo de su
> contenedor, así que no hay rango donde pegarse —sticky necesita contenido
> debajo dentro del mismo contenedor—; medido, quedaba 47 px por debajo del
> viewport. Y `fixed` sería peor, porque chocaría con la barra de
> `AvisoCiudad` (v23), que también es fija abajo. Igual acá no hace falta: el
> problema de §6.5 era de una **hoja de alto fijo** donde el cuerpo scrollea
> adentro, no de una página.

**El flujo de la página, medido y acortado.** La primera versión se veía bien
y funcionaba mal. Los números, en un teléfono de 375×812:

| | antes | después |
|---|---:|---:|
| Scroll hasta ver el primer precio | 845 px | **en pantalla** |
| Vacío a la izquierda en escritorio (1440×900) | 520 px | **0** |
| Por qué el botón está apagado | no se decía | se dice |

**El precio estaba a una pantalla de distancia.** "Seleccionar entradas"
arrancaba a los 845 px con una ventana de 812: había que scrollear más que el
alto del teléfono para ver cuánto salía. Ahora hay un "Desde $X" arriba, junto a
la fecha y el lugar.

**El flyer se capa al 45 % de la pantalla en celular** (`object-contain`, así se
sigue viendo entero) y **tocarlo lo abre a tamaño real** en una pestaña, donde el
navegador da zoom con los dedos — mejor que cualquier visor propio.

> **Capar el flyer solo no alcanzaba:** se midió después del cambio y había
> ahorrado 31 px. El espacio se iba en partes iguales entre el flyer (367),
> el título que se parte en tres líneas (86) y el bloque de fecha/lugar/precio
> (128). Vale la pena medir el reparto antes de tocar una sola cosa.

**En escritorio la columna del flyer va `sticky`.** La columna derecha mide el
doble que la izquierda (1172 contra 583), así que al bajar quedaban 520 px de
nada. Pegado, el flyer acompaña toda la compra. Verificado: con 300 px de scroll
el flyer queda clavado en `top-6`.

**La descripción pasó DEBAJO de las entradas** (decisión del autor): primero el
precio y el contador, después el texto.

**Con sesión, "Tus datos" se muestra resumido.** Tres campos grandes con datos
que ya tenemos del perfil es pedirle a la persona que revise algo que no tiene
que tocar. Queda una línea con nombre, email y teléfono más un "Editar"; los que
FALTAN sí aparecen como campo, ahí mismo.

> **El caso que lo destapó:** una cuenta **sin teléfono en el perfil**. Los otros
> dos campos venían llenos, así que el formulario se veía completo, el botón
> estaba gris y **la pantalla no decía nada**. Ahora debajo del botón se lee
> "Falta tu teléfono" y el campo aparece suelto, sin tener que entrar a "Editar"
> por un solo dato.

> **El `useState` de "estoy editando" va arriba del `if (!isOpen) return null`.**
> Puesto donde se usa, quedaba después de un return temprano y cambiaba el orden
> de los hooks entre renders. Lo cazó el lint; es la segunda vez en el proyecto
> que aparece esta misma forma de falla.

**Todo el flujo entra en UNA pantalla, sin scroll.** Es lo que pidió el autor,
sobre la alternativa de hacerlo en pasos. La cuenta, en un teléfono de 375×812
(quedan 743 px bajo el header): el layout anterior sumaba **~1400 px**.

| | ¿entra sin scroll? | |
|---|---|---|
| Celular (375×812) | **sí** | 0 px de scroll |
| Tablet (768×1024) | **sí** | 0 |
| Escritorio (1440×900) | **sí** | 0 |
| Portátil bajo (1440×768) | no | 123 px de scroll |
| Celular chico (375×667, tipo SE) | no | 136 px |

Medido **con entradas elegidas**, que es el caso largo: ahí aparecen los tres
campos de datos.

> **La página del evento NO lleva `<Footer />`.** Pedido explícito del autor:
> tiene que ser una pantalla y nada más. Los links de Términos y Privacidad
> siguen en el footer de la home. Si alguna vez una plataforma de anuncios los
> exige en la página de destino, es acá donde hay que volver a ponerlos.

> **El flyer no lleva marco.** Tenía `border border-border bg-papel`; el fondo
> estaba para que un PNG con transparencia no quedara flotando, pero con
> `object-contain` lo que hace es pintar de claro las franjas que sobran — o
> sea, un marco alrededor del arte. Sin fondo, esas franjas muestran el fondo
> de la página y desaparecen.

> **El `<Header>` es `fixed top-0 z-50` y mide 69 px en celular y 85 en
> escritorio: flota SOBRE el contenido.** El resto de las páginas lo compensan
> con `pt-24 md:pt-32` en su `<main>`; la home no lo necesita porque el `<Hero>`
> está hecho para pasar por debajo. **La página del evento no tenía ninguno de
> los dos**, así que el link de "Todas las fechas" quedaba tapado y —peor— el
> click se lo comía el header: `elementFromPoint` sobre el link devolvía un
> `div` del header. El bug estuvo desde que se creó la página y recién se hizo
> visible al apretar los márgenes.

> **El link de volver se sacó en vez de moverse.** Era justo el que quedaba
> debajo del header, y el header ya lleva a la home por dos lados: el logo
> (`/`) y "Eventos" (`/#eventos`, que además cae directo en la sección). Entre
> eso y el `pt` que ahora despeja el header, el saldo de píxeles queda parejo.

**En escritorio lo que más pesaba no era el formulario sino el TÍTULO.** Con
`max-w-5xl` la columna de texto queda en 470 px y un nombre como "ODISEA x
OVERSIZE HALLOWEEN PAYSANDU" se parte en **cuatro líneas (~230 px)**. Pasando a
`max-w-6xl` entra en dos (80 px) — ensanchar no agranda los campos, que son de
ancho completo igual. Eso solo se llevó 130 de los 149 px que faltaban; el resto
salieron de separaciones `sm:` que estaban generosas. **El flyer se capa también
en escritorio** (`md:max-h-[72vh]`): al ensanchar el contenedor su columna crecía
y pasaba a ser ella la que no entraba.

> **El techo de esta decisión.** Entra con **dos o tres** tipos de entrada; con
> más, vuelve a scrollear. Hacerlo en pasos escalaba sin límite y se descartó a
> propósito. Si algún día una fecha vende cinco tipos, esto es lo primero que
> se cae.

Lo que se recortó: filas de entrada en **una sola línea** con el nombre truncado
(§6.5 las apilaba en celular para que un nombre largo no se partiera contra el
contador; truncar cuesta 0 px de alto), campos más bajos, la descripción del
tipo de entrada fuera, el aviso de sesión en una línea y **los datos de la
transferencia plegados** — ese bloque mide ~230 px y aparece justo al final,
cuando menos lugar queda; el mensaje de WhatsApp los lleva igual.

**El flyer pasa a miniatura en celular** (96 px, flotando a la izquierda del
título) y sigue grande en escritorio. Tocarlo lo abre a tamaño real.

> **Dos trampas de CSS, las dos del mismo tipo: `float` no funciona contra un
> contenedor que crea su propio contexto de formato.**
>
> 1. El contenedor era `grid gap-6 md:grid-cols-2` — o sea **grid también en
>    celular**, de una columna. Dentro de un grid el `float` no hace nada: el
>    flyer y el texto quedaban apilados. Va `md:grid`, sin `grid` a secas.
> 2. La columna del contenido era `flex flex-col`. **Un contenedor flex no se
>    superpone a un float: se encoge al lado.** La columna entera quedó de
>    235 px y los nombres de las entradas se truncaban a "G...". Va
>    `md:flex md:flex-col`, y el bloque de compra lleva `clear-both`.

> **Ninguna de las dos daba error ni se veía rota a simple vista** — se veían
> como un problema de diseño. Las encontró medir el ancho de la fila (235 px
> donde debía haber 343).

**La tarjeta del carrusel perdió el botón de comprar.** La tarjeta entera ya es
el link a la página, así que un botón al lado era una segunda llamada a la
acción compitiendo con ella, en una tarjeta que ya tiene flyer, fecha, lugar y
cartel de promo. Queda una pista —"VER Y COMPRAR →"; sin algo, nada dice que la
tarjeta lleva a algún lado— y el acceso a Instagram, que va a otro destino y por
eso sigue siendo un botón de verdad.

> **Lo que se paga:** desde la home ahora hay un toque más para comprar. Es la
> decisión del autor y tiene sentido —la página del evento convierte mejor que
> una tarjeta— pero si alguna vez se mide una caída en las ventas que vienen de
> la home, acá está el cambio que la explica.

> **`admin_settings` es una tabla aparte y no `site_settings`.** Esa es de
> **lectura pública** a propósito (la landing tiene que saber qué tema pintar
> antes de que nadie inicie sesión). El Deploy Hook no expone datos, pero quien
> lo tenga puede hacer que el sitio se reconstruya en loop y quemar la cuota de
> builds.

> **El botón dispara el hook en `no-cors`, así que NO se puede saber si salió
> bien.** Los deploy hooks de Vercel están pensados para llamarse desde un
> servidor y no mandan cabeceras CORS: el navegador deja salir el POST pero no
> deja leer la respuesta. Por eso el cartel dice "pedido enviado" y no "listo" —
> confirmarlo pedía un proxy, o sea el primer pedazo de backend del proyecto.

**v26 — Fiestas de varios días (selector de día).** Una fecha que dura tres
días son **tres eventos separados**: cada día tiene sus entradas, sus precios,
su venta y su URL, y **se compra por separado** (decisión del autor: quien va
viernes y domingo hace dos compras). Lo único que faltaba era que el sitio
supiera que van juntos.

**Dos columnas en `events` (`group_key`, `group_name`), no una tabla
`event_groups`.** El proyecto viene eligiendo tablas de catálogo (v13 cuentas,
v15 tipos, v21 promos) y acá **no corresponde**, porque el motivo de aquéllas no
se cumple: una cuenta o un tipo de entrada **se reusan entre eventos distintos**
y por eso conviene tenerlos una sola vez. Un grupo lo usan exactamente sus
propios días. Sería una fila con un solo campo útil, más su CRUD, más una
pestaña, para algo que el autor avisó que "seguramente no usemos más allá de
esto".

> **Lo que se paga:** `group_name` queda repetido en los días. Si no coinciden
> gana el del día más temprano. Renombrar un grupo es editar sus eventos de a
> uno.

> **El grupo NO tiene slug propio**, y es a propósito: sería un segundo espacio
> de nombres que podría chocar con `events.slug` (v25) sin que ningún índice lo
> impida. No hace falta — **cada día ya tiene su URL**, y la página de cualquier
> día muestra el selector con todo el grupo. Un anuncio apunta al día que se
> quiera.

> **El `group_key` se normaliza con un trigger** (`slugify()` de v25). Es lo
> que une a los días: sin eso, "Halloween XXL" y "halloween-xxl" serían dos
> fiestas de un día cada una. El panel igual ofrece los grupos que ya existen en
> un desplegable —armado **con los datos que hay**, como los filtros de §6.9—
> así que esto es el cinturón para lo que se cargue a mano por SQL.

**Front.** Todo es derivación en memoria (`src/lib/grupos.ts`): no hay ninguna
consulta nueva, los eventos ya venían todos.

- **La home colapsa el grupo en UNA tarjeta** (`agruparEventos`), ubicada donde
  está su primer día. Muestra el nombre de la fiesta, el rango de fechas y la
  pista "Elegí tu día (3)". **Sin ningún evento agrupado la función es la
  identidad**, así que no cambia nada de lo que ya existe.
- **Agotado sólo si lo están TODOS los días**, y la tarjeta entra por el primer
  día que todavía venda: mandar a alguien a un día agotado cuando los otros dos
  tienen entradas es perder la venta. Por eso `soldOut` y `tickets` se le dan
  resueltos a `EventCard` y **no** se le pasa `saleEndsAt` — el cierre de un
  día no cierra la fiesta.
- **El lugar se omite si los días no coinciden.** Decir "Ruta 90 km 6" cuando
  dos de los tres días son en otro lado es peor que no decir dónde: el que lee
  no vuelve a mirar.
- **El selector son `<Link>`, no botones con estado.** Cada día es una página
  propia (v25), así que elegir un día es navegar — y por eso el día elegido se
  puede compartir, abrir en otra pestaña y deshacer con el botón de atrás. Va
  **arriba** de las promos y las entradas porque lo que se elija ahí cambia los
  precios, las promos y el cupo de todo lo que está debajo.
- **El H1 es el nombre de la FIESTA**, que es el que dice el anuncio por el que
  llegó la persona; el nombre propio del día va debajo del selector si difiere
  (tres días pueden tener line-ups distintos y ese dato no está en ningún otro
  lado). **El día agotado se muestra igual, apagado**: sacarlo deja a alguien
  buscando una fecha que vio en el anuncio.

> **Las fechas se arman cortando el string ISO**, y el día de la semana sale de
> `Date.UTC` + `getUTCDay`. Con `new Date(iso)` + `getDay()` en Uruguay
> (UTC−3) un evento del sábado se anuncia como viernes. Es la misma trampa de
> `formatEventDate` y de §6.9.

> **Un solo día sigue saliendo con `formatEventDate` ("31 OCTUBRE 2026").** El
> rango abrevia los meses ("31 OCT – 1 NOV 2026") porque el nombre completo dos
> veces no entra en la píldora, pero cambiar el formato de lo que ya existía
> habría sido un cambio visual que nadie pidió.

**Medido con dos días agrupados: la página sigue entrando sin scroll** en
375×812 y en 1440×900, que es el techo que fijó v25. El selector cuesta ~56 px y
todavía hay margen; con 5 días en una fila angosta vuelve a scrollear.

> **Lo que NO se tocó:** `PromosActivasSection` sigue mostrando **una tarjeta
> por promo y por día**. Es discutible, pero es lo correcto hoy: cada día tiene
> su propia ventana, su cupo y su precio, así que colapsarlas escondería que
> vencen en momentos distintos.

**v27 — Banners del hero (slider de la home).** El hero de la home es un
slider de banners que carga el staff. Hoy son 3, de **1920×600**.

> **Estado actual: el slider es el ÚNICO hero.** La v27 original convivía con un
> hero clásico (logo + tagline + botones) y un interruptor en `site_settings`
> (clave `hero` = `clasico` | `banners`) para elegir entre los dos. **Se sacó**
> (rama `feat/banner-principal`): la web va enfocada a la venta y lo primero que
> tiene que verse es la fecha que se está vendiendo, no la marca. Se borraron
> `Hero.tsx`, el interruptor del panel y `heroModo`/`setHeroModo`/`HERO_KEY` de
> `ThemeContext` y `siteSettings`. **La fila `hero` de `site_settings` queda
> huérfana en la base**: nadie la lee y se puede borrar a mano.
>
> `HeroDelSitio.tsx` pide los banners activos y pinta `HeroBanners` y, **debajo**,
> dos botones chicos (44 px de alto): "Ver eventos" (`#eventos`, con el acento) y
> "Ver promociones" (`#promos`, en contorno). Son atajos: el contenido es el banner.
> **Sin ningún banner activo no queda hueco**: se ve sólo el despeje del header
> (`fixed`) y los botones. Mientras la consulta no contesta se reserva el alto del
> banner para que lo de abajo no salte. Los murciélagos del tema Halloween vivían
> sólo en el hero clásico y **ya no se montan en ningún lado** (`SpookyBats.tsx`
> quedó sin uso): se probaron en la franja de los botones y, con ~70 px de alto,
> quedaban cortados. Las arañas de Eventos no cambian.

**Qué se necesita para cargar un banner:** 2 imágenes, escritorio **1920×600** y
celular **1080×1350** (4:5). Se suben desde el panel (pestaña Banners), no al
repo. **Con que a UN banner activo le falte la versión de celular, todo el slider
va en 16:5** (ver más abajo): hay que cargar siempre las dos.

**Una tabla, cuando el cartel de §6.0 fue una clave suelta.** Un banner no
es un valor: son varias filas, con orden entre ellas, cada una con su imagen,
su texto alternativo y su link. La regla que viene siguiendo el proyecto se
mantiene — **un valor global va a `site_settings` (v19), una lista ordenada va
a su tabla**.

**Escritura sólo admin**, con el criterio de v22: el operador gestiona el
contenido (eventos, entradas, promos) pero no la cara pública. El hero es LO
PRIMERO que ve cualquiera. Para abrirlo al operador se cambia la política a
`is_manager()` y la línea del permiso en `adminPermisos.ts`; no hay nada más.

**Las imágenes van al bucket que ya existe** (`event-images`, bajo `banners/`):
un bucket nuevo son políticas nuevas de `storage.objects` para ganar nada, que
un banner es tan público como un flyer.

### El problema del 1920×600 en un celular

**3,2:1 en un teléfono de 375 px son 117 px de alto.** Donde había un hero de
pantalla completa queda una franja fina, y el 99% del tráfico entra desde el
teléfono. No se resuelve recortando a ciegas —eso corta justo lo que el
diseñador puso en los costados— así que cada banner acepta una **versión
vertical opcional** (1080×1350). El panel avisa cuántos banners activos no la
tienen, con la medida exacta para pedírsela al diseñador.

> **La proporción es UNA para todo el carrusel**, decidida por el conjunto:
> vertical sólo si **todos** los banners tienen versión vertical. Mezclar no es
> una opción y no por prolijidad: las diapositivas son items de un flex, así
> que **se estiran a la más alta** — medido, con un 4:5 al lado de dos 16:5 los
> tres quedaban en 469 px y a los apaisados les entraba `object-cover` y se
> les comía los costados. En silencio, que es exactamente lo que se quería
> evitar.

> **El header fijo tapaba el 59% del banner.** `<Header>` es `fixed top-0` y
> mide 69/85 px: medido, de los 117 px de la franja tapaba 69, y el click de
> arriba se lo comía (`elementFromPoint` devolvía un div suyo). El hero
> clásico no lo sufre porque está hecho para pasarle por debajo. **Van tres
> veces en el proyecto** —la página del evento en v25 fue la anterior—, así
> que: contenido nuevo arriba de todo = acordarse del `pt`.

### Próximos Eventos: carrusel con la fecha elegida al centro

> **Estado actual: vuelve a ser un carrusel** (`CarruselEventos.tsx`), distinto del
> primero. La fecha elegida va grande al centro y las vecinas **asoman** a los
> costados (70 vw de ancho por tarjeta, máx. 300 px), con puntitos y, desde `md:`,
> flechas. Lo que se explica abajo del grid sigue valiendo para el contenido de la
> tarjeta; cambia el contenedor y la tarjeta pasa a ser **vertical** (`EventCard`
> con `vertical`: flyer 4:5 arriba, datos y botón abajo).
>
> - **Sin librería**: el deslizar y el imán al centro son `scroll-snap` nativo; en
>   JS sólo se calcula cuál es la del medio (para resaltarla y los puntitos).
> - **Es infinito**: las fechas se dibujan 3 veces (`copia | reales | copia`) y se arranca
>   en la tanda del medio; cuando el scroll se detiene (140 ms sin eventos) en una de las
>   tandas de los costados se salta, sin animación, a la misma fecha de la del medio. El
>   salto es invisible porque las tandas son idénticas. **El estilo de "elegida" va por la
>   fecha y no por la posición**: si fuera por la posición, el salto haría animar la tarjeta
>   (0.93 → 1) justo después de saltar. Las copias van `aria-hidden` y con `tabindex=-1`.
>   Con una sola fecha no se repite nada. Las flechas y los puntitos dan la vuelta por el
>   camino más corto.
> - No se pudo ver el deslizar con el dedo en el navegador de pruebas (con la pestaña
>   oculta Chrome no despacha eventos de scroll): el salto se verificó disparando el
>   evento a mano desde cada tanda.
> - **Tocar una vecina NO navega: la trae al centro** (captura del click). Un toque
>   que roza una tarjeta a medio ver no tiene que abrir una compra.
> - **Por qué el carrusel no repite el problema que hizo pasar al grid**: antes
>   se veía UNA tarjeta y nadie sabía que había más; ahora las vecinas asoman y hay
>   puntitos que cuentan cuántas son.
> - El flyer vertical usa sólo el foco del encuadre (`object-position`), no el zoom ni
>   el ajuste del 4:3: es la misma regla de la miniatura de celular.
> - **Visto en navegador con datos de prueba, no con los flyers reales.**

### Próximos Eventos: de carrusel a grid, con precio y botón de compra

El carrusel horizontal con flechas **se reemplazó por un grid** que se ve entero:
una tarjeta debajo de otra en celular (`max-w-[400px]`) y filas centradas de
320 px desde `sm:`. Con pocas fechas el carrusel escondía las que no entraban —en
un celular se veía UNA tarjeta y el borde de la siguiente— y desde un anuncio
nadie desliza para descubrir que hay más. Se borraron las flechas, los degradés
y el estado de scroll de `EventsSection`.

- **Los agotados van al final** (sort estable sobre `agruparEventos`: dentro de
  cada grupo se conserva el orden por fecha). Una tarjeta que no se puede comprar
  no tiene por qué ser lo primero que se ve.
- **La tarjeta NO muestra el precio, a propósito** (decisión del autor). El
  precio depende del lote vigente y cambia a mano en cada evento; mostrarlo en la
  tarjeta sería un segundo lugar que mantener al día. Los precios y los lotes
  viven **sólo en la página del evento**. (En un primer intento la tarjeta
  mostraba "Desde $X" con el tachado; se sacó.)
- **El botón de compra es el llamado a la acción** y lleva el cartel del sitio:
  "COMPRAR · 15% OFF SOLO WEB" (el texto es `cartel_eventos`, editable desde el
  panel, hasta 24 caracteres; sin cartel dice "Comprar entradas"; con varios días
  "Elegí tu día (N)"; agotado, "Ver la fecha" en contorno). Es de 48 px, ancho
  completo. **No es un link nuevo**: es un `<span>` con cara de botón y el click
  lo recibe el *stretched link* del título, así que sigue habiendo UNA sola
  llamada a la acción (lo que v25 quiso lograr al sacar el botón). Con el botón
  de Instagram al lado y un cartel largo, el texto puede bajar a dos líneas.
- **El cartel ya no es una pastilla sobre el flyer**: sólo quedan las pastillas de
  las promos reales (2x1, etc.).
- **Los lotes no existen como concepto en el código.** Un lote es un tipo de
  entrada ("General – 1er lote") con su precio y su casilla de "a la venta" en el
  formulario del evento; **cambiar de lote es editar el evento a mano**. No hay
  stock automático: las ventas entran por WhatsApp y se cargan a mano en Entregas.
  Lo único automático es el cierre por fecha (`sale_ends_at`), que es del evento
  entero y no de un tipo de entrada.
- **Objetivos táctiles de 44 px** en lo que se toca más desde un celular: los
  iconos del header (ingresar, WhatsApp, panel, cerrar sesión; eran 34) y los
  links legales del footer (eran 16 de alto).

### Fiestas aparte: Expo Fiesta sin el tema estacional (y también en la grilla)

ODÍSEA también hace fechas que no son de la temporada del sitio (la Expo Fiesta
no tiene nada que ver con Halloween). Esas **no llevan el tema estacional**: tienen su
propia página (`/expofiesta`) y su acceso bajo el banner. Todo vive en
`src/lib/fiestasAparte.ts`.

> **Historia:** primero se sacaron de Próximos Eventos para no mezclarlas con las de la
> temporada. **A pedido del cliente volvieron a la grilla**, ordenadas por fecha como
> cualquier otra, y el botón bajo el banner se mantiene. Lo único que las distingue ahí
> es el destino: `EventsSection` le pasa a `EventCard` `destino="/expofiesta"`
> (prop nueva, manda sobre `slug`) cuando `esFiestaAparte`, así que la tarjeta lleva a la
> página sin tema y no a `/evento/<slug>`. Entrar por `/expofiesta` o por la tarjeta da
> lo mismo (y el mismo `PageView` al píxel de la Expo).

- **Cómo se reconoce una: por el NOMBRE.** Si el nombre del evento, de la fiesta
  o su clave de grupo contiene una de `PALABRAS_APARTE` (hoy `"expo"`), es
  aparte. **Sin migración**, a propósito: no hubo que correr nada en Supabase.
  El costo: si una fiesta se carga con otro nombre no se detecta y queda en el
  carrusel con el tema. Falla hacia el lado inofensivo. Si llegan a ser varias,
  lo natural es una columna en `events` editable desde el panel; `esFiestaAparte`
  es el único lugar que lo sabe.
- **`/expofiesta`** es la URL para anuncios y banners. Renderiza la misma
  `Evento` pero resolviendo la fiesta aparte vigente (`fiestaAparte`: la primera
  por fecha que no esté finalizada), en vez del `:slug`. **No es un redirect**,
  para que la URL no cambie y el tema se decida por la ruta.
- **Sin tema, por dos vías.** (1) Por la URL: `/expofiesta` queda fuera de
  `isThemedPath` (`ThemeContext`) y el script anti-flash de `index.html` quita el
  atributo ahí, así que no parpadea. (2) Por los datos: `useSinTema` en `Evento`
  la deja sin tema aunque se entre por `/evento/<slug>`, pero eso corre cuando
  llegaron los eventos, así que **ese camino puede mostrar el tema un instante**.
  Por eso los anuncios y banners deben usar `/expofiesta`.
- **Acceso:** `HeroDelSitio` agrega una línea bajo "Ver eventos / Ver
  promociones" con el nombre de la fiesta que lleva a `/expofiesta`. Sin fiesta
  aparte vigente no se renderiza. Para ponerla también **como banner**: en el
  panel (Banners) cargarlo con el link `/expofiesta`.
- **El preview del link** (WhatsApp, etc.) de `/expofiesta` es el de la home: el
  horneado de `paginasEvento` es por `/evento/<slug>`. Para compartir con el
  flyer de la fiesta, usar `/evento/<slug>`.
- **Lo que NO se tocó:** `PromosActivasSection` sigue listando las promos de la
  fiesta aparte en la home (con el tema), y el sitemap no cambió.

### Aire entre secciones de la home

`.section-padding` pasó de `py-16 md:py-28 lg:py-36` (64/112/144 px) a
`py-10 md:py-16 lg:py-20` (40/64/80), y los títulos de Eventos, Promos y Promos
activas bajaron sus márgenes inferiores (`mb-10 md:mb-16` → `mb-8 md:mb-10`; el
eyebrow y el `h2`, un escalón). Motivo: con tráfico de anuncios en celular, cada
pantalla de aire entre el banner y las fechas es una pantalla más antes de poder
comprar. **No se tocaron los tamaños de letra.** Sólo lo usan esas tres secciones;
si se usa en una nueva, hereda esta medida.

### Sin librería de carrusel

`manualChunks` manda cualquier dependencia nueva al chunk `vendor`, que **sí
se precarga en la landing** (§6.9): serían 40-200 KB que baja todo el que entra
a mirar una fiesta, para algo que el navegador ya trae. El deslizar con el dedo
lo hace `scroll-snap` nativo, igual que el carrusel de eventos. Verificado:
`vendor` quedó en 137,19 KB, sin moverse.

- **La primera imagen va `eager` + `fetchpriority="high"`**: con el slider
  prendido el banner ES el LCP de la home. Las demás van `lazy`.
- **El avance automático se detiene** con la pestaña en segundo plano o el hero
  fuera de pantalla (misma lección que los Lottie de §6.4), y **no corre con
  `prefers-reduced-motion`**.
- **La proporción la fija el contenedor, no la imagen**, para que el navegador
  reserve el espacio antes de que la foto llegue — el mismo salto de layout que
  §6.4 arregló en las tarjetas.

> **`fetchpriority` va en MINÚSCULAS y por spread.** React 18.3.1 —el que usa
> el proyecto— **no conoce la prop camelCase `fetchPriority`**: avisa por
> consola y **no la escribe en el DOM**, o sea que la prioridad del LCP se
> perdía en silencio. Lo cazó leer la consola, no el typecheck. Con React 19
> puede volver a ser una prop normal.

> **El puntito se marca al hacer click, sin esperar al evento de scroll.** El
> click se siente inmediato y el estado no queda colgado de un evento que el
> navegador puede no despachar.

> **Lo que NO se pudo verificar acá:** el avance automático y la sincronía de
> los puntitos al deslizar. El panel del navegador reporta `document.hidden =
> true`, y con el documento oculto Chrome **no despacha eventos de scroll** ni
> anima `scrollTo({behavior:"smooth"})` — comprobado: con `behavior:"auto"` el
> scroll salta a 1425 px y con `"smooth"` se queda en 0. Es la misma familia
> que la trampa del `requestAnimationFrame` de §6.6. El código está bien; el
> entorno no puede ejercitarlo.

> **El slider viaja en el bundle de la landing aunque esté apagado** (~6 KB,
> ~2 KB en brotli). Diferirlo sería peor: es el LCP, y un `lazy` ahí mete un
> salto justo en la métrica que §6.6 se dedicó a arreglar.
### Crear una fiesta de varios días en una sola pantalla

v26 modeló la fiesta de tres días como **tres eventos unidos por un campo**, y
eso está bien **en la base**: cada día tiene su fecha, sus entradas, su venta y
su URL de verdad. Lo que estaba mal era **obligar a quien carga la fiesta a
entender ese modelo**.

> **Cómo se vio que estaba mal.** El autor abrió "Nuevo evento", vio el campo
> "Fiesta de varios días" y escribió ahí **el día** —`16 de Octubre` primero,
> `OCTUBRE 16` después—, esperando agregar los otros dos desde esa misma
> pantalla. No es que no leyera: desde el formulario de UN evento **no hay
> forma de adivinar** que la respuesta es crear tres. Dos intentos fallidos y
> un "NO ENTIENDO" son suficiente evidencia de que el problema era la pantalla.

**`FiestaFormModal` invierte el orden**: se describe la fiesta una vez (nombre,
lugar, flyer, cuenta, Instagram) y después se agregan los días, cada uno con su
fecha, su line-up y sus entradas. Por abajo sigue creando N eventos agrupados —
**el modelo no cambió, cambió quién tiene que conocerlo**.

- **Dos botones y no un paso previo que pregunte "¿uno o varios?".** Casi todas
  las fechas son de un día: cobrarle un click extra a todas para el caso raro
  es al revés de lo que conviene.
- **Arranca con dos días**, porque una fiesta de uno se carga con "Nuevo
  evento".
- **"Copiar las entradas del primer día a todos"**: en la práctica los precios
  se repiten, y cargar lo mismo tres veces es donde la gente abandona.
- **El nombre de cada día se arma solo** (`EXPO FIESTA OCTUBRE — VIE 16`) y se
  puede pisar.

> **El riesgo real son N inserts sin transacción.** Si el tercer día falla, los
> dos primeros ya existen, y dejar a alguien sin saber qué quedó creado es peor
> que el error. Se crean **en orden**, se corta en el primer fallo, y el
> mensaje dice cuántos quedaron y cómo completar el resto.

> **Quedan afuera a propósito** las promos (se cargan editando cada día:
> meterlas acá multiplica el formulario por N) y reposicionar el flyer.

> **`TicketsEditor` y `FormField` salieron de `Admin.tsx` a
> `components/admin/CamposEvento.tsx`.** No es prolijidad: si el modal nuevo
> las importara de `Admin.tsx` quedaría un **import circular** —Admin importa
> el modal, el modal importa Admin—. Rollup hoy lo resuelve, pero sólo mientras
> nadie use esos valores durante la evaluación del módulo, y eso es una promesa
> que nadie puede sostener.

> **Falta el ABONO**, igual que antes: un pase para toda la fiesta no tiene
> dónde vivir en un modelo donde cada día se compra por separado.

**v28 — El ABONO: una entrada que vale para todos los días.** Lo que faltaba
de la fiesta de varios días (v26): un pase para toda la fiesta, como el que
ofrece cualquier ticketera.

**Es una BANDERA en el catálogo, no una tabla.** El abono no necesita
estructura nueva: es un tipo de entrada más, con su precio en
`event_ticket_types` como todos. Lo único que le faltaba al modelo es **saber
que vale para todos los días**, y eso es un booleano (`ticket_types.is_abono`).

> **Por qué una bandera y no una convención de nombres.** Buscar "ABONO" en el
> nombre es exactamente la clase de regla que se rompe el día que alguien lo
> escribe "Abono 3 días". Con la bandera: el comprador ve **"Vale para los 3
> días"** al lado del precio, el formulario de fiesta lo ofrece en su propia
> sección, y el panel puede distinguir una venta de abono de tres sueltas.

**Se asigna a TODOS los días, no a uno.** Se podría haber colgado del primer
día y mostrarlo en los otros, pero eso obliga a que cada página vaya a buscar
entradas de OTRO evento y rompe la regla de que lo que se vende en una página
sale de su propio evento. Puesto en los tres, cada página lo ofrece con su
propia relación y **el camino de la compra no cambia en nada** — que es lo que
no se quiere tocar.

> **Lo que se paga:** la venta queda registrada en el día desde el que se
> compró. Para el staff no cambia nada, porque el mensaje de WhatsApp dice
> ABONO.

**En el formulario de fiesta va en su propia sección**, y los abonos **se
sacan de la lista de entradas de cada día**: si estuvieran ahí, invitarían a
cargarlos tres veces y nada impediría ponerle tres precios distintos al mismo
pase. Por abajo el guardado se los suma a los tres días igual.

> **El rótulo no aparece con un solo día.** Ahí "abono" no significa nada
> distinto de una entrada, y un cartel que dice "vale para 1 día" es ruido.

**v29 — Cuántas entradas quedan antes del cambio de lote.** Urgencia **real**
para vender: "QUEDAN 50 ENTRADAS ANTES DEL CAMBIO DE LOTE", en la tarjeta de la
home (arriba del botón) y en la página del evento. Una columna nueva,
`event_ticket_types.stock_remaining` (entero, NULL = no informado), porque un lote
es un tipo de entrada con su precio (v15) y el número vive donde vive el precio.

> **Se pidió un contador falso en loop (72 hs que se reinician) y se rechazó**:
> un reloj que llega a cero sin que cambie nada es urgencia inventada, publicidad
> engañosa, y expone a ODÍSEA a un reclamo. La alternativa honesta es ésta: un
> dato verdadero que carga el staff.

- **Lo carga el staff** en el formulario del evento (`TicketsEditor`, campo
  "Quedan N entradas antes del cambio de lote" bajo cada tipo vendido). Vacío =
  no se muestra nada. **Se muestra tal cual**, así que hay que mantenerlo al día
  con las ventas; el campo lo avisa. No hay descuento automático: las ventas
  entran por WhatsApp y se cargan a mano en Entregas. Si algún día tiene que bajar
  solo, el camino es un trigger sobre `delivery_ticket_types` (v18).
- **`stockDelLote`** (en `ticketTypes.ts`) toma, de las entradas **a la venta**, la
  que **menos queda** (lo urgente es lo que se acaba primero); un 0 no cuenta (un
  lote sin entradas se apaga con "A la venta", no con un cartel). Para una fiesta
  de varios días mira los tipos de todos los días.
- **Tolera la columna sin migrar**: `saveEventTickets` sólo manda
  `stock_remaining` si hay un valor, así que guardar eventos antes de correr v29
  sigue funcionando; cargar un stock sin migrar da un error claro ("Falta correr
  la migración v29").
- Sin migrar, o con stock vacío, la tarjeta y la página quedan **exactamente como
  antes**.

### Píxel de Meta (anuncios)

Dos píxeles, en `src/lib/pixel.ts`: **`PIXEL_WEB` (1782457719620401)**, el de toda
la web, y **`PIXEL_EXPO` (2313308699445374)**, sólo para la sección de la Expo
(la fiesta "aparte", `fiestasAparte.ts`). Lo de la Expo va a los dos; lo demás,
sólo al de la web. Son ids públicos, no secretos.

- **No es el snippet pegado en el `<head>`.** Es una SPA: el snippet cuenta la
  primera carga y nada más. Acá hay un `PageView` por cambio de ruta
  (`PixelPageView`, dentro del router; mira el `pathname`, no la query) y eventos
  propios: **`ViewContent`** al abrir la página de una fecha (con `value` = la
  entrada más barata, en UYU) y **`Lead`** al tocar "Enviar por WhatsApp"
  (`CompraEntradas`, con el total ya con promos). La compra se cierra por
  WhatsApp, así que **no hay un `Purchase` real**: `Lead` es el momento de mayor
  intención y es lo que se le da a Meta para optimizar.
- **`trackSingle` con el id explícito, nunca `track`**: con dos píxeles iniciados,
  `track` dispara en los dos y el de la Expo recibiría toda la web.
- **La Expo se decide distinto según cómo se entre.** `/expofiesta` va al píxel de
  la Expo por la ruta. `/evento/<slug>` de una fecha de la Expo no se puede decidir
  por la ruta (depende de los datos): lo manda `Evento` cuando ya sabe cuál es.
- **`fbevents.js` se baja después del `load` y con el navegador libre** (misma
  regla que la decoración, §6.6). Los eventos anteriores quedan en la cola del stub
  de `fbq` y salen cuando llega la librería.
- **Sólo se carga en `odiseaoficial.com` y `www.odiseaoficial.com`.** En localhost
  y en las previews de Vercel no sale nada, para no ensuciar los datos reales de
  los anuncios; en desarrollo los eventos se imprimen por consola (`[pixel] …`).
  **Consecuencia: la preview de Vercel NO sirve para ver el píxel funcionando; se
  verifica en producción** (Meta Pixel Helper o Events Manager → Probar eventos).
- **No se mide en `/admin`, `/auth`, `/reset-password`, `/recuperar` ni `/perfil`**
  (`RUTAS_SIN_PIXEL`): ahí la URL puede llevar un código de sesión, y Meta
  recibe la URL de la página.
- **La Política de Privacidad (§10) decía "No usamos cookies de seguimiento
  publicitario"** y con el píxel dejaba de ser verdad: se reescribió para
  declararlo y se actualizó `LEGAL_LAST_UPDATED` (que comparte con Términos). **El
  texto legal conviene que lo revise quien corresponda.** No hay banner de
  consentimiento.
- **Quedó afuera:** `Contact` en los botones sueltos de WhatsApp (header, footer,
  botón flotante) y `CompleteRegistration` en el registro. Se suman en una línea
  con `rastrear(...)`.

**v30 — El operador carga banners y edita el cartel de las tarjetas.** Hasta v29
los banners (v27) y los ajustes del sitio (v19) eran sólo del admin. Para una web
que vende con anuncios, el cambio diario del banner y del cartel ("15% OFF SOLO
WEB") no puede colgar de una única cuenta. Se abren al operador, **y sólo eso**:

- **Banners → `is_manager()`** (admin u operador), mismo criterio que v22 aplicó a
  eventos, entradas y promos. Las imágenes ya las podía subir: el bucket
  `event-images` admite insert/update del manager desde v22.
- **Cartel → política POR CLAVE, no por tabla.** `site_settings` guarda también el
  **tema** del sitio y la **comisión de ticketera** (el número tachado junto al
  precio, con consecuencias legales). Abrirla entera le daría al operador, a nivel
  de base, cambiar la paleta de todo el sitio y ese número. La política nueva
  (`site_settings_write_cartel_manager`) sólo deja escribir la fila
  `cartel_eventos`; las políticas permisivas se combinan con OR, así que la del
  admin (v19) sigue cubriendo todo y ésta suma una excepción acotada.
- **Front:** permiso nuevo `apariencia:cartel` en `adminPermisos.ts` (abre la
  pestaña Apariencia y es el único que el operador tiene ahí); el tema y la
  comisión siguen pidiendo `apariencia`, que es sólo del admin. Para el operador la
  pestaña muestra únicamente "Cartel en las tarjetas".
- **Verificado en una base Postgres temporal** con la cadena completa de
  migraciones: el operador escribe/edita/borra banners y el cartel; su intento de
  cambiar el tema, la comisión o de insertar otra clave no afecta ninguna fila o
  es rechazado por RLS; un usuario común no puede nada; el admin puede todo. La
  migración corre dos veces sin error.
- El texto del panel del cartel decía que se muestra "arriba a la derecha" como una
  pastilla: ya no. Es el texto del botón de compra de la tarjeta.

### El flyer de la página del evento: esquinas redondeadas y visor propio

- **Esquinas redondeadas** (`rounded-xl` en celular, `rounded-2xl` desde `sm:`) y una
  sombra suave. El marco **se ajusta a la imagen** (`md:w-fit`, imagen con
  `md:w-auto md:max-w-full md:max-h-[72vh]`): antes la imagen era `w-full` con
  `object-contain`, y al toparse con el tope de alto quedaba una caja más ancha
  que el dibujo, así que redondear la caja no redondeaba el flyer. Medido: marco e
  imagen miden lo mismo en un vertical (518×648) y en un cuadrado chico (320×320).
- **La sombra va inline** (`style={{ boxShadow: "var(--shadow-lg)" }}`): la clase
  `shadow-[var(--shadow-lg)]` no genera nada (Tailwind no distingue si el valor es
  una sombra o un color; comprobado: `box-shadow: none`).
- **Tocar el flyer ya no abre la imagen en otra pestaña**, que sacaba a la persona
  de la compra. Abre `VisorFlyer`: la imagen grande sobre un velo, en la misma
  página; se cierra tocándola, tocando el fondo, con el ✕ (44 px) o con Escape, y
  devuelve el scroll de la página. Va por `createPortal` (§6.5), pero **no** por
  `ModalShell`: ése es una hoja con fondo pensada para formularios.
- **Lo que la página NO puede arreglar: un flyer que ya viene cortado o chico.**
  El de Halloween Colonia se subió de **320×320 px** y con el texto de arriba
  ("VIERNES X ODISEA") ya recortado en el archivo; se ve borroso al ampliarlo. La
  subida redimensiona hacia abajo (máx. 800 px, `compressImageToBlob`) pero no
  puede agrandar. **La solución es volver a subir el arte original del diseñador**
  (conviene 800×1000 o mayor, vertical).
- La tarjeta de la home recorta los flyers verticales a 4:3 (el encuadre se ajusta
  en el formulario del evento); no se tocó.

### El flyer de la página del evento: esquinas redondeadas y visor propio

- **Esquinas redondeadas** (`rounded-xl` en celular, `rounded-2xl` desde `sm:`) y una
  sombra suave. El marco **se ajusta a la imagen** (`md:w-fit`, imagen con
  `md:w-auto md:max-w-full md:max-h-[72vh]`): antes la imagen era `w-full` con
  `object-contain`, y al toparse con el tope de alto quedaba una caja más ancha
  que el dibujo, así que redondear la caja no redondeaba el flyer. Medido: marco e
  imagen miden lo mismo en un vertical (518×648) y en un cuadrado chico (320×320).
- **La sombra va inline** (`style={{ boxShadow: "var(--shadow-lg)" }}`): la clase
  `shadow-[var(--shadow-lg)]` no genera nada (Tailwind no distingue si el valor es
  una sombra o un color; comprobado: `box-shadow: none`).
- **Tocar el flyer ya no abre la imagen en otra pestaña**, que sacaba a la persona
  de la compra. Abre `VisorFlyer`: la imagen grande sobre un velo, en la misma
  página; se cierra tocándola, tocando el fondo, con el ✕ (44 px) o con Escape, y
  devuelve el scroll de la página. Va por `createPortal` (§6.5), pero **no** por
  `ModalShell`: ése es una hoja con fondo pensada para formularios.
- **Lo que la página NO puede arreglar: un flyer que ya viene cortado o chico.**
  El de Halloween Colonia se subió de **320×320 px** y con el texto de arriba
  ("VIERNES X ODISEA") ya recortado en el archivo; se ve borroso al ampliarlo. La
  subida redimensiona hacia abajo (máx. 800 px, `compressImageToBlob`) pero no
  puede agrandar. **La solución es volver a subir el arte original del diseñador**
  (conviene 800×1000 o mayor, vertical).
- La tarjeta de la home recorta los flyers verticales a 4:3 (el encuadre se ajusta
  en el formulario del evento); no se tocó.

### Promociones: compactas, de un toque y sin recorrer pantallas

La sección (`PromosSection`) eran tres tarjetas enormes (título hasta 5xl, un número
de fondo "01/02/03", párrafo largo y un botón chico) más un bloque negro de "HABLÁ
CON NOSOTROS" de unos 250 px: ~1.600 px en celular para tres atajos. Para una web
que vende desde el teléfono, el cliente no tiene que recorrer eso.

- **Ahora son ~660 px en celular y entran en una sola pantalla** (verificado con el
  botón "Ver promociones" del hero). Una fila por promo: ícono, etiqueta, título,
  dos líneas de texto y una flecha de 44 px. **Toda la tarjeta es la acción**: un
  solo toque, no hace falta apuntarle a un botón chico. Desde `md:` son tres
  columnas con el botón con texto ("Comprar directo", "Reclamar beneficio",
  "Consultar").
- **El orden es el de lo que más vende**: Precio directo (la única que cierra una
  venta en el momento, destacada en naranja), Cumpleaños y Grupos (una consulta).
  Antes iban numeradas en el orden en que se fueron agregando. Textos más cortos.
- **Se mantiene todo el comportamiento**: el selector de evento + compra directa, el
  modal de cumpleaños (pide cuenta) y el link de WhatsApp de grupos. Se conservan
  las clases `promo-card` / `promo-card--destacada`, que son los ganchos del tema
  Halloween en `index.css`.
- **El bloque de contacto es una fila de 3 líneas**, no una pantalla: "¿Tenés dudas?
  Escribinos." + botón de WhatsApp de 44 px.
- **`scroll-mt-20` en `#promos` y `scroll-mt-16` en `#eventos`**: el header es
  `fixed` (69 px en celular) y al llegar desde "Ver promociones" / "Ver eventos" el
  título de la sección quedaba tapado.
- **Dónde está la sección**: sigue DESPUÉS de los eventos (lo que vende va primero), y
  a ella se llega con el botón del hero. La altura de cada tarjeta de evento en
  celular (~630 px) es lo que la deja "abajo"; achicarlas es una decisión aparte.

### Tarjetas de evento compactas en celular

Una tarjeta de evento en celular medía ~630 px (flyer 4:3 a todo el ancho + título +
lugar + descripción + stock + botón), así que con 3-4 fechas la home se iba a más de
2.300 px antes de llegar a Promociones. Ahora, **por debajo de `sm:` (640 px)** la
tarjeta es una fila compacta de **216 px**: miniatura 4:5 de 104 px a la izquierda,
fecha + título + lugar + stock a la derecha y **el botón de compra a ancho completo
abajo**. De `sm:` para arriba es la tarjeta vertical de siempre (320 px).

- **Es la misma tarjeta con otra grilla, no dos componentes**: el artículo es
  `grid grid-cols-[104px_1fr]` en celular y `flex-col` desde `sm:`; el contenedor de
  texto usa `contents` en celular (no existe) para que la miniatura, los datos y el
  botón se acomoden en la grilla. Un solo camino de datos y de click.
- **Qué se oculta en celular y por qué**: la descripción (es lo que más alto hacía la
  tarjeta y se lee en la página del evento) y la pastilla de fecha sobre el flyer (la
  fecha pasa a texto encima del título). Las promos (2x1, etc.) pasan de pastilla
  sobre el flyer a una pastilla bajo el título.
- **El encuadre del admin (ajuste, zoom, foco) vale desde `sm:`.** Está pensado para
  el 4:3; en la miniatura 4:5 el zoom la recortaría mal, así que ahí la imagen llena
  el cuadro (`object-cover`) respetando sólo el foco. Va por variables CSS
  (`--fit`, `--pos`, `--scale`) porque un `style` inline no puede depender del tamaño
  de pantalla.
- **El click sigue siendo el *stretched link* del título**: toda la tarjeta es
  tocable; el botón es un `<span>` con cara de botón (UNA sola llamada a la acción).
- Medido en 375 px: tarjetas de 216 px (antes ~630), sección de eventos de 943 px con
  3 fechas, las promos pasan de empezar en ~2.330 px a ~1.600, la página total de
  ~3.500 a ~2.780, sin desborde horizontal y sin toques menores de 44 px.

### Banners: cambiar la imagen de uno que ya existe

La pestaña Banners sólo dejaba **crear** un banner nuevo o **borrar** uno (y en la
versión de celular, "quitarla"): para corregir una imagen había que borrar el banner
y cargarlo de nuevo, perdiendo su lugar en el orden, el texto alternativo, el link y
el estado. Ahora cada versión tiene su botón **"Cambiar imagen"**:

- **Escritorio (1920×600)** y **celular (1080×1350)** muestran cada una su medida y su
  botón. En celular, si ya hay imagen aparece "Cambiar imagen" y "Quitar la de
  celular"; si no hay, "Subir versión de celular".
- `cambiarImagen` sube un archivo NUEVO a `banners/` y apunta el banner a él (`updateBanner`),
  así que el **orden, el texto, el link y el estado se conservan** y, como la URL cambia,
  ningún navegador ni CDN muestra la imagen vieja. **La anterior queda en el storage**
  (bucket público de flyers) sin usarse; no se borra.
- Mientras sube, sólo ese botón dice "Subiendo…" y se bloquea. Se rechaza un archivo que
  no sea imagen. El `<input>` se vacía tras elegir, para poder volver a elegir el mismo
  archivo.
- No necesita migración: `updateBanner` ya aceptaba `imageUrl` e `imageUrlMobile`, y la
  política de escritura de `site_banners` (v30) ya cubre al operador.

### El stock sale del Google Sheets de ventas (`/api/stock`)

El "Quedan N entradas antes del cambio de lote" (v29) era un número que el staff
tipeaba a mano y que casi nunca se movía: **un número fijo se lee como inventado** y
hace dudar. Ahora puede salir de las ventas que el staff ya anota en el Google Sheets
(una pestaña por fiesta, una fila por compra, columna `Cantidad`), así se mueve solo.

> **Se descartó que el número baje con cada click en "Consultar por WhatsApp"**: un
> click no es una venta, y un contador que se mueve sin ventas es urgencia inventada
> (mismo motivo por el que no hay un reloj falso en loop).

- **El contrato con la hoja es mínimo**: una pestaña **"Resumen"** con las columnas
  `slug` y `quedan` (el resto de columnas, las que sean). Ahí se calcula
  `quedan = capacidad − vendidas` con fórmulas sobre las pestañas de cada fiesta.
  **Sólo esa pestaña se publica** (como CSV): las de ventas tienen nombres, teléfonos y
  mails de compradores y **no se publican nunca**. `api/_parseStock.js` además sólo
  devuelve `slug` y `quedan`, aunque la hoja traiga más.
- **`api/stock.js`** (función de Vercel) lee el CSV de `STOCK_SHEET_CSV_URL` y
  contesta `{ stock: { slug: quedan } }`. **Caché de 1 minuto en el CDN**
  (`s-maxage=60`): con tráfico de anuncios, Google recibe como mucho una consulta por
  minuto. Sólo le pega a `docs.google.com`. **Nunca rompe la página**: ante cualquier
  error (hoja despublicada, Google lento, sin red) contesta `{ stock: {} }` y el sitio
  usa el número manual. Para apagarlo, se borra la variable de entorno.
- **Precedencia (`stockAMostrar`, `src/lib/stockHoja.ts`)**: si la fiesta (por `slug`)
  está en la hoja, **manda el de la hoja sobre el manual del panel**; si no, el manual.
  **Un 0 de la hoja no muestra nada** (un lote sin entradas se apaga desde el panel).
- **`vercel.json`**: el rewrite de la SPA pasó a `/((?!api/).*)` para no capturar
  `/api/*`. En `vite` (desarrollo) `/api/stock` no existe: el `json()` falla, se atrapa
  y queda el manual.
- **Retraso**: Google refresca el CSV publicado cada pocos minutos (hasta ~5) y el CDN
  suma 1 más. El número NO es en tiempo real. Y **depende de que el staff anote las
  ventas con puntualidad** (igual que Entregas).
- **Qué cuenta como vendida es una decisión de la hoja, no del código**: la fórmula de
  `vendidas` puede sumar todas las filas o sólo las con `Confirmacion` completa.
- **El cambio de lote sigue siendo manual** (apagar un tipo de entrada y prender el
  siguiente en el panel). Que el precio cambie solo al agotarse es otra feature, y toca
  el precio que se cobra.
- Probado con 13 casos del lector (CSV sucio, filas rotas, miles, datos personales que
  no viajan) y del servicio (sin variable, URL ajena, Google 500, sin red) más la
  pantalla con una hoja simulada. **No probado contra una hoja real de Google.**

### "Mi pedido" y stock automático por lote (v43)

**Mi pedido (`/pedido/:codigo`, `src/pages/Pedido.tsx`).** El cliente ve en qué está su
compra con el número que ya va en su mensaje: pedido recibido → pago confirmado → entradas
enviadas. Ataca el problema con el que arrancó todo: los "¿te llegó mi transferencia?" que
tapaban el WhatsApp en plena venta.

- La RPC `estado_pedido(code)` devuelve **sólo** estado, evento, cantidad, total, detalle
  y el **primer nombre**. Nada de email, teléfono ni documento.
- **v44: sólo lo ve su dueño.** En v43 la llamaba `anon` y cualquiera con el número veía
  el pedido de otro; el autor lo marcó como error (el número viaja en chats y capturas).
  Ahora hace falta sesión y la base sólo lo devuelve si es de esa cuenta (`user_id`) o
  del **mismo email** de la cuenta —seguro porque una cuenta sólo existe con el email
  confirmado— o al staff. "No existe" y "no es tuyo" se ven igual, a propósito: no se
  puede averiguar si un número existe. Sin sesión, las páginas piden entrar
  (`PedirIngresoPedidos`): quien compró sin cuenta la crea con el mismo mail y lo ve.
- **"Mis pedidos" (`/pedidos`, v44)**: botón en el menú (texto en escritorio, ícono en
  celular) que aparece con sesión o si desde ese navegador se hizo algún pedido (el
  número se guarda en `localStorage` sólo para mostrar el botón; **no da acceso a
  nada**). Lista los pedidos de la cuenta (RPC `mis_pedidos()`, también los hechos sin
  sesión con el mismo mail) y tiene un buscador por número.
- El link llega por tres lados: una línea `Seguí tu pedido:` en el mensaje que manda el
  cliente (le queda en su propio chat; el parser la ignora), la respuesta del staff al
  confirmar (`ventaMessage.ts`) y un toast con "Ver pedido" al tocar Enviar.
- Fuera del píxel (`RUTAS_SIN_PIXEL`) y de los buscadores (`robots.txt`).
- **Crear la cuenta en la compra** (`src/lib/cuentaDesdePedido.ts`, sin migración). Sin
  sesión, con el pedido completo, el botón de enviar pasa a ser la pregunta "¿Querés
  crear tu cuenta para seguir tu pedido?". **No** y **Sí** son cada uno el toque que abre
  WhatsApp, así el celular no lo bloquea. Con Sí aparecen ahí mismo los datos que faltan
  (`CamposCuentaCompra`, en su propio chunk porque trae el catálogo de ciudades): fecha
  de nacimiento, documento, departamento/ciudad, contraseña y términos, con las mismas
  reglas que `/registro`. "Crear cuenta y enviar" **abre WhatsApp primero** y registra
  la cuenta después, en paralelo (esperar al alta dejaría a WhatsApp bloqueado); si
  falla, el pedido ya salió y sólo se avisa. El pedido se ve en la cuenta por ser del
  mismo mail (v44). Al confirmar el mail, `/auth/callback` lleva al pedido
  (`recordarVolverA`, en `localStorage` y no en el `emailRedirectTo`, que tiene que
  coincidir con la lista de Supabase). `/registro` también respeta `state.from`.
  > `register()` ahora detecta el email que **ya tiene cuenta**: con "Confirm email"
  > prendido Supabase no da error, devuelve un usuario sin identidades y no manda nada,
  > así que la persona esperaba un mail que nunca llegaba.
  > De paso: en la página del evento `CompraEntradas` llamaba a `onClose()`, que ahí no
  > existe, y tiraba un error después de cada envío. No se notaba porque era lo último.

**Stock automático (`event_ticket_types.lote_cupo`).** En el formulario del evento se
carga cuántas entradas tiene el lote; lo que queda se cuenta solo con las ventas
**confirmadas** de ese tipo (RPC `stock_lotes()`, mismo criterio que los cupos de promo:
un pedido sin confirmar no gasta lote). Manda sobre el Google Sheets y sobre el número a
mano (v29), que queda para los tipos sin cupo.

- **Lote agotado = "Agotado" en su fila** y el `+` apagado; tampoco deja pedir más de lo
  que queda. El "Desde $X" de la página salta al siguiente lote, y si todos los lotes con
  cupo se vendieron, el evento se ve agotado. **El cambio de lote "automático" es dejar el
  siguiente lote a la venta al mismo tiempo**: se ve "1er lote Agotado · 2do lote $900"
  sin que nadie toque nada. No hay relación "siguiente lote" en la base: no hizo falta.
- Cuenta sólo las ventas con el tipo de entrada cargado (`delivery_ticket_types`). Las de
  la web y las de Cargar ventas lo tienen; una venta cargada a mano sin desglose no
  descuenta.

> **v43 y no v42:** Franco usó v42 para los ganadores de la votación, en paralelo. Tercera
> vez que pasa: antes de crear una migración, mirar `supabase/` en el `master` más nuevo.

**Probado:** la migración contra un Postgres temporal (17 chequeos: corre dos veces,
pedidos sin confirmar no gastan cupo, nunca negativo, `estado_pedido` sin datos
sensibles) y en navegador la página con un pedido de prueba y con el error esperado.
**No probado contra la base real.**

### Ventas por estado: el pedido de la web se registra solo (v40)

Pedido del autor: que la venta exista en la web desde que el cliente escribe, y que
avance por estados. Sin la API de WhatsApp (en pausa, tiene costo), el momento que el
sitio SÍ ve es el toque en **"Enviar por WhatsApp"**: ahí se registra el pedido.

| Estado | Cuándo | Quién |
|---|---|---|
| `por_confirmar` | El cliente toca Enviar en la web | Automático (`crear_pedido_web`) |
| `pending` "Por enviar" | El staff vio el comprobante | Staff: "Confirmar pago" o Cargar ventas |
| `sent` | Se mandaron las entradas | Staff, como siempre |
| ~~`vencido`~~ | ~~48 hs sin confirmar~~ | **Sacado en v41** (abajo) |

`pending` y `sent` conservan el nombre de v9: las ventas cargadas antes no cambian.

> **v41 — los pedidos ya no vencen** (pedido del autor). Hay gente que transfiere días
> después, y un pedido que se movía solo a otra lista era una venta más para buscar. Se
> apagó la tarea de `pg_cron`, se borró `vencer_pedidos_web()` y los vencidos volvieron a
> por confirmar. El estado `vencido` sigue permitido en la tabla y el panel muestra su
> pestaña sólo si queda alguno. El freno de 5 pedidos abiertos por teléfono en 48 hs
> **no** es un vencimiento y sigue igual.

**Exportar a Excel** (botón "Excel" de Entregas, `src/lib/exportarVentasExcel.ts`).
Reemplaza al CSV y copia la planilla que el staff ya usaba ("Odisea Venta …"): una hoja
por evento con las columnas de la plantilla (Precio total, Nombre del comprador, PRECIO
UNITARIO, Teléfono, Mail, Tipo de entrada, Cantidad, Confirmacion, Cuenta, —, Enviada),
encabezado naranja `FF9900`, **las enviadas en verde** `D9EAD3`, y al costado TOTAL
VENTA, entradas, enviadas, por enviar y cuántas se vendieron a cada precio (lo que la
planilla hacía con `SUMIF` para los lotes). Primero va "Resumen" con las mismas columnas
que la de la planilla (fiesta, slug, capacidad, vendidas, quedan) más enviadas, por enviar
y recaudado, todo con fórmulas que apuntan a cada hoja.

- **Va todo lo confirmado** (Por enviar + Enviadas), no la pestaña abierta: la planilla
  es de todas las ventas. Los pedidos sin confirmar no entran.
- "Cuenta" es el titular de la cuenta de cobro del evento (v13). El teléfono va sin `+`
  ("598 99 …") y el unitario es `total / cantidad`, como en la planilla.
- **`exceljs` se carga sólo al tocar el botón** y va en su propio chunk (~940 KB, ~270 KB
  gzip): sin la regla en `manualChunks` caía en `vendor`, que baja todo visitante.
  Verificado: `vendor` sigue en 137,19 KB.
- Prueba: `scripts/probar-excel-ventas.mjs` (22 chequeos sobre el archivo generado y
  vuelto a leer). **No se abrió en Excel de verdad** (no hay Excel en el entorno).

- **Un pedido NO es una venta.** No suma a la recaudación del panel, ni a "ya compró"
  en Usuarios, ni gasta cupo de promo (`promo_cupos_restantes` cuenta sólo `pending`
  y `sent`; si contara, alguien agotaría una promo tocando Enviar sin pagar). Un
  trigger impide pasar de `por_confirmar`/`vencido` a `sent` sin confirmar.
- **El número de pedido lo genera el navegador** (`src/lib/pedidosWeb.ts`) y va en el
  mensaje como `Pedido: #K7Q2XM`. No lo genera la base porque `window.open` tiene que
  pasar en el mismo toque: esperar la respuesta hace que el celular bloquee WhatsApp.
  El pedido se manda en paralelo con `fetch` + `keepalive`. Si no llega a guardarse,
  el staff carga la venta a mano como antes: nada se rompe.
- **Mismo número = mismo pedido**: tocar dos veces o volver y cambiar el carrito lo
  reemplaza mientras siga por confirmar (y sea del mismo teléfono).
- **La función valida contra la base**: evento `activo` y con venta abierta, tipos que
  el evento vende **al precio de lista de hoy**, promo asignada, total ≤ suma de lista,
  hasta 20 por tipo y 30 en total, y hasta 5 pedidos abiertos por teléfono. El que
  compra puede no tener cuenta, por eso es una función `security definer` y no se abre
  la tabla a `anon`.
- **Cargar ventas busca el pedido por el número**: si el mensaje pegado lo trae y está
  por confirmar o vencido, Guardar **confirma ese pedido** con el comprobante (no crea
  otra venta) y no avisa "duplicado" contra sí mismo.
- **Mandan los datos del MENSAJE, no los del pedido.** Caso real: alguien con cuenta
  arma el pedido (la web lo guarda con SUS datos) y en el WhatsApp cambia el nombre y
  el documento porque la entrada es para una amiga. La web no ve esa edición. Cargar
  ventas guarda nombre, documento, email, teléfono, cantidad y total del mensaje,
  muestra la lista de lo que cambió (`cambiosDelPedido`) y, si el pedido **ya estaba
  confirmado** (alguien tocó "Confirmar pago"), lo actualiza sin cambiarle el estado y
  sin cargar otra venta. "Confirmar pago" sigue usando los datos del pedido y lo avisa.
- **"Registrado" sólo si es la misma persona** (`mismaPersona`): el email coincide con
  una cuenta pero el nombre del mensaje no contiene su primer nombre → no se vincula a
  esa cuenta, y el panel lo dice. Vale también para las ventas cargadas sin pedido.
- **Panel**: pestañas Por confirmar · Por enviar · Enviadas · Vencidos; abre en Por
  confirmar si hay pedidos. Cada pedido muestra `#número`, hace cuánto espera y
  "vence en N h" (en rojo las últimas 6).
- **Privacidad**: la política declara que el pedido se guarda al tocar Enviar.

**Probado:** la migración contra un Postgres temporal (pglite) con 33 chequeos —corre
dos veces, valida precios/promos/evento/abuso, reemplazo por número, cupos, estados y
vencimiento—, `probar-carga-ventas.mjs` (+7 chequeos del número de pedido) y en
navegador el toque en Enviar con la red interceptada (mensaje con número, pedido con
`keepalive`, mismo número al tocar dos veces). **No probado contra la base real ni el
panel con sesión de staff.**

### Moneda por evento: pesos o dólares (v48)

Hay eventos que se venden en dólares. Hasta acá el "$" estaba escrito a mano en cada
pantalla. Ahora el evento tiene **Moneda** (`events.currency`, `UYU` por defecto o `USD`),
que se elige en el formulario de evento y en el de fiesta de varios días (una sola para
todos los días), al lado de las entradas.

- **La moneda es del EVENTO, no de cada tipo de entrada.** Un evento se vende entero en una
  moneda (entradas, promos, total, cuenta de cobro). En `event_ticket_types` dejaría armar
  un carrito con pesos y dólares mezclados, que no se puede sumar ni transferir de una vez.
- **Las ventas NO guardan moneda**: `ticket_deliveries.value` se lee en la moneda de su
  evento (que no se puede borrar mientras tenga ventas). **La Historia SÍ**
  (`event_history.currency`), porque sobrevive al evento.
- **Todo sale de `src/lib/moneda.ts`**: `fmtPrecio` ("$1.500" / "US$ 20", lo usa el panel),
  `fmtSimple` ("$1600" / "US$ 40", sin separador de miles: es como la web pública y el
  mensaje escribieron siempre los pesos, y así **en pesos no cambia nada de lo que se ve**),
  `monedaDe` (lo desconocido es pesos) y `sumarPorMoneda` + `fmtTotales`.
- **Nunca se suman pesos con dólares.** Donde se juntan varios eventos el total va por
  moneda ("$62.800 · US$ 1.200"): Recaudado de Entregas, "Últimos 7 días" del Inicio,
  lo gastado en Usuarios, los totales de la Historia y el ranking. Cuando ordenan por
  plata (Usuarios "Más gastaron", desempate del ranking) van los pesos primero y los
  dólares para desempatar: **no hay tipo de cambio en el sitio**. Los CSV de Usuarios y
  del ranking tienen dos columnas ("Gastado ($)" y "Gastado (US$)").
- **Mensaje de WhatsApp** (`purchaseMessage.ts`, armado y lector tocados a la vez): en
  dólares cada monto va como `US$ 40` (`TOTAL: US$ 80`); en pesos el mensaje es **byte a
  byte el de antes** (comparado contra el de master). El lector acepta `US$`, `U$S` y `USD`
  y devuelve `currency`; **Cargar ventas avisa si el mensaje está en una moneda y el evento
  en otra** (`revisarMoneda`: casi siempre es el evento equivocado).
- **Web pública**: la página del evento, la compra, las promos y el selector de Compra
  directa escriben con la moneda del evento. **Mi pedido y Mis pedidos la toman del evento
  por su slug** (de `events` del `AuthContext`), para no tocar las funciones de v44. El
  píxel de Meta manda `currency` del evento. Los datos estructurados y el texto del preview
  (horneados en el build) llevan `priceCurrency` y "desde US$ X"; las consultas del build
  pasaron a `select=*` para no fallar si la columna todavía no existe.
- **Excel de ventas**: la hoja de un evento en dólares y su fila del Resumen van con
  formato `US$`. El Resumen no suma el recaudado entre eventos.
- **Filtro de precio en Entregas**: los botones llevan la moneda del evento elegido; con
  "Todos los eventos" y monedas mezcladas muestran el número solo.
- **Cambiar la moneda de un evento que ya existe no se bloquea**: el formulario avisa en
  rojo. Los precios y las ventas ya cargadas conservan el número y pasan a leerse en la
  moneda nueva; sirve para corregir un evento cargado mal antes de vender.
- **Tolera v48 sin correr**: los formularios mandan `currency` sólo si es dólares o si
  cambió (mismo patrón que la etiqueta, v34), y todo lo que lee cae en pesos. Guardar un
  evento en dólares sin la migración da error de la base.
- **La cuenta de cobro tiene que ser en dólares** y eso NO se valida: `payment_accounts`
  no tiene moneda. El formulario lo recuerda en el texto de ayuda.
- **Las planillas que se importan a la Historia entran siempre en pesos** (no hay selector).
- Probado: v48 en un Postgres temporal (11 chequeos, dos corridas, con y sin
  `event_history`), `probar-carga-ventas.mjs` (69 chequeos, +31 de moneda),
  `probar-historia.mjs` (24), `probar-excel-ventas.mjs` (25), la página horneada de un
  evento en dólares, y en navegador el sitio real con un evento pasado a dólares sólo en
  esa pestaña (página del evento y carrito: US$ 85 por 2×30 + 25, sin scroll horizontal
  en 375 px) más el selector del formulario. **No probado con el panel logueado ni
  mandando un pedido real en dólares.**

### Historia de ODÍSEA y ranking de compradores (v47)

Pestaña **Historia** (admin y operador, mismo permiso que Entregas): el archivo de cada
evento con sus números congelados, y el ranking de los que más van. Nace del borrado en
lote: las ventas se limpian, y lo que no queda guardado en otro lado se pierde.

- **Tablas `event_history`** (un evento: entradas, ventas, recaudado, compradores, por
  tipo en jsonb, cumpleañeros) **y `event_history_buyers`** (cada comprador con sus
  entradas y lo que gastó). `is_staff()`. `event_id` es único y `set null`: borrar el
  evento del sitio NO borra su historia. Las de planilla no tienen evento.
- **Se guarda con un botón** (decisión del autor): "Para guardar" lista los eventos que ya
  pasaron (o están finalizados) con ventas confirmadas y sin guardar; "Guardar en la
  historia" congela los números. El ícono de recargar de cada tarjeta vuelve a guardar con
  las ventas de hoy (reemplaza). Después las ventas se pueden borrar sin perder nada.
- **Importar planilla** (decisión del autor, desde el panel): un .xlsx con una hoja por
  fiesta, como la planilla de siempre o la que exporta el panel. Lee con el mismo criterio
  que `scripts/planilla-a-sql.mjs` (encabezado con "Nombre del comprador", el total es la
  columna sin título antes del nombre o "Precio total"), toma la fecha del nombre de la
  hoja si la tiene (Excel no deja "/" en el nombre: "Halloween 31-10-2025") y deja
  revisar nombre y fecha antes de guardar. Avisa si ya existe uno con el mismo nombre y
  fecha. `exceljs` se baja recién al leer.
- **Ranking** (`rankingCompradores`): por cantidad de **eventos distintos** en los que
  compró, desempatan entradas y plata; empatados comparten puesto. La misma persona se une
  por **mail, teléfono o documento** (union-find: mail en una planilla y sólo teléfono en
  otra cuentan como una si en algún evento aparecen juntos). Sin ningún dato, por nombre.
  **Mide a quien COMPRA**: el que compra 4 entradas para amigos cuenta una vez y los amigos
  no aparecen. Exporta a CSV.
- **Recaudado por tipo** reparte el total de cada venta según el precio de lista de sus
  líneas: los tipos suman exactamente lo cobrado aunque haya habido promo.
- Cuentas en `src/lib/historiaCalculo.ts` (sin base ni React), probadas con
  `scripts/probar-historia.mjs` (22 chequeos). Migración probada en un Postgres temporal
  (10 chequeos). Pantalla e importación probadas en navegador con Supabase simulado.
  **No probado con el panel logueado ni con una planilla real.**

### Borrar varias de una en Entregas y Cumpleaños (sin migración)

Botón **"Seleccionar"** en la barra de cada lista: aparecen casillas en cada fila (y una
en el encabezado de cada grupo, para tildar todo el evento) y abajo una barra con
**"Todas"** (todo lo que se está viendo), "Ninguna" y **"Borrar N"**, que pide
confirmación. El flujo pedido: "seleccionar todo y después destildar los que no".

- **Sólo se borra lo que se está viendo** (`src/lib/seleccion.ts`): si se tilda algo y
  después se cambia de pestaña o filtro, lo escondido no se borra aunque siga tildado.
- `src/lib/borrarEnLote.ts` borra de a tandas de 100 con `.select("id")` para saber
  cuántas se borraron **de verdad** (RLS no da error, simplemente no borra), y recién
  después los archivos: comprobantes (v45) de las ventas y fotos de cédula de los
  cumpleaños. Si se borraron menos de las pedidas, lo dice.
- Al borrar ventas avisa cuántas ya tenían el pago confirmado.
- En Usuarios no, a propósito: dar de baja gente es sólo del admin y de a una.
- **La barra de herramientas de las dos listas en celular**: el buscador va solo en su
  fila y los botones abajo. En una sola fila no entraban y el buscador quedaba aplastado
  a un ícono (reportado con captura).
- Probado en navegador con datos de ejemplo (375 px). **No probado con el panel logueado.**

### Todo cumpleañero tiene evento (v46)

v12 dejó el evento opcional ("si no sabés, lo coordinamos después") y se juntaron
decenas sin evento: el staff no sabía en qué noche dar el regalo. Pedido del autor: que
se reclame siempre PARA un evento y que se borren los de eventos que ya pasaron.

- **Web** (`BirthdayPromoModal`): elegir el evento es obligatorio; se sacó "Todavía no lo
  elegí". **Panel** (`BirthdayFormModal`): lo mismo, y aprobar una solicitud sin evento
  pide asignarlo antes.
- **Los que quedaron sin evento se asignan a mano** (decisión del autor; hay gente que
  cumple esa misma semana): aviso en rojo arriba con cuántos son y un selector
  `AsignarEventoCumple` debajo de cada nombre, con las fechas que no pasaron.
- **Botón "Borrar los de eventos pasados"** (decisión del autor, sobre borrarlos solo cada
  día): aparece si hay alguno, confirma cuántos y borra fila **y foto de la cédula**
  (`deleteBirthday`). Un evento cuenta como pasado desde el día siguiente. Lógica en
  `src/lib/cumplesConEvento.ts`.
- **v46**: CHECK `birthday_signups_event_required` **`not valid`**: vale para todo lo
  nuevo y para cada fila que se edite, sin fallar por las viejas. Una ficha vieja sin
  evento no se puede aprobar ni marcar con regalo hasta asignarle uno. **Cuando no quede
  ninguna sin evento, correr v46 de nuevo la valida.** La FK del evento pasa de
  `set null` a `cascade` (con la regla, `set null` haría fallar el borrado del evento;
  las fotos quedarían en el bucket, por eso conviene el botón).
- Probado: la migración en un Postgres temporal (9 chequeos). **No probado con el panel
  logueado ni el reclamo con sesión.**

### El panel nuevo: claro/oscuro, barra de abajo, pendientes, inicio y buscador

Rediseño del panel pedido por el autor ("más intuitivo, mobile first"). **Sin
librerías nuevas**: shadcn/ui ya estaba instalado (Sheet, Dialog, Command), y una
dependencia nueva iría a `vendor`, que se precarga en la landing (§6.9).

- **Claro y oscuro propios del panel** (`src/lib/panelTema.ts`). Botón en la barra
  lateral, en el menú y arriba en celular; se guarda por navegador y sin elección
  sigue al sistema. Va como `data-admin` + clase `dark` en `<html>` (modales y
  toasts salen por portal) y `index.css` redefine los tokens en
  `:root[data-admin=...]`, más los colores `nav-*` de las barras. El script de
  `index.html` lo aplica antes de React para que el oscuro no arranque en blanco. Al
  salir del panel se quita. El tema de temporada del sitio no se toca.
- **Barra de abajo en celular** (`AdminShell`): las 4 pestañas más usadas que el rol
  ve (`ABAJO`: Inicio, Ventas, Eventos, Cumples…) y "Más", que abre todas desde
  abajo. Reemplaza al menú hamburguesa de arriba a la izquierda, el rincón más lejos
  del pulgar. Con una sola pestaña (rol `cumples`) no hay barra.
- **Números de pendientes** en el menú (`src/lib/pendientesPanel.ts`): Entregas =
  pagos por confirmar + entradas por enviar; Cumpleaños = solicitudes a revisar. Son
  consultas de conteo (no bajan filas), sólo de lo que el rol ve, refrescadas por
  realtime y cada 2 min. Si una falla no se muestra (un 0 inventado mentiría).
- **Inicio con tareas del día** (`TareasDelDia`): pagos por confirmar, entradas por
  enviar, cumpleaños a revisar (cada una lleva derecho a eso, con la pestaña y el
  estado puestos) y lo vendido en los últimos 7 días. La pestaña "Dashboard" pasó a
  llamarse **Inicio**; los números de antes siguen abajo como "Resumen".
- **Buscador** (`BuscadorPanel`, lupa o Ctrl+K): ventas, usuarios y eventos por
  nombre, mail, teléfono, documento o número de pedido. Lleva a la pestaña con la
  búsqueda puesta (prop `irA` en Entregas, Usuarios y Eventos). Filtra por su cuenta
  (`shouldFilter={false}`): con miles de ventas, dejar que cmdk dibuje todo traba el
  teclado. `cmdk` va fuera de `vendor` en `manualChunks`.
- Probado en navegador con un banco de pruebas (claro, oscuro, 375 px y escritorio,
  menú "Más" y buscador). **No probado con el panel logueado**: ojo con pantallas
  internas que tengan colores escritos a mano y en oscuro queden raras.

### Varios comprobantes por venta, con a qué cuenta fue (v45)

El caso que lo pidió: alguien compra la fecha equivocada (Colonia en vez de
Paysandú), transfiere a la cuenta de Colonia —la de Gabriel— y después manda la
diferencia, a veces a la de Paysandú —la de Salvador—. Eran dos comprobantes y la
venta sólo guardaba uno; lo demás quedaba en comentarios.

- **Tabla `delivery_receipts`** (venta, ruta, hash, `account_id`), sólo staff. El
  primer comprobante sigue en `ticket_deliveries.receipt_path` como en v39 (Cargar
  ventas y el formulario no cambiaron) y **un trigger lo copia a la tabla**; los
  demás se agregan directo. La migración pasa los que ya había, con la cuenta del
  evento.
- **El botón 🧾 de cada venta está siempre** (gris si no tiene) y abre la lista:
  ver, quitar, elegir **a qué cuenta se transfirió** cada uno y agregar otro (Ctrl+V,
  arrastrar o elegir, igual que siempre). Si la venta no tenía ninguno, el que se
  agrega pasa a ser el principal (`receipt_path`).
- **Si un comprobante fue a una cuenta que no es la del evento**, la lista lo dice
  ("Fue a Salvador, pero este evento cobra en Gabriel") y el botón 🧾 de la venta se
  pone en ámbar con un "!": es la plata que hay que pasar entre cuentas.
- Aviso de comprobante repetido al agregar (mismo archivo en cualquier venta). **Cargar
  ventas** sigue mirando sólo el principal de cada venta.
- Filtro "Con / Sin comprobante" cuenta todos. Borrar una venta borra todos sus archivos.
- **Sin v45 todo sigue como antes**: un comprobante por venta, y el panel dice que falta
  la migración si se quiere agregar un segundo.
- Probado: la migración en un Postgres temporal (16 chequeos, dos corridas) y la
  pantalla en navegador con datos de ejemplo. **No probado con el panel logueado ni
  subiendo un archivo real.**
- **Lo que NO hace:** no pasa una venta de un evento a otro (se sigue editando) ni
  calcula la diferencia de precio.
- **"Confirmar pago" desde el modal de comprobantes** (si la venta está sin confirmar) y,
  al cerrarlo, **la lista vuelve a esa venta y la marca un momento** (`volverAVenta`, por
  `data-venta-id`). Motivo: mientras el modal está abierto la lista se pone al día sola
  (realtime) y en Por confirmar los más nuevos van arriba; con pedidos entrando, la venta
  quedaba más abajo y había que buscarla para confirmarla. El salto es `instant`: el sitio
  tiene `scroll-behavior: smooth`.

### Entregas: un evento a la vez, con filtros (sin migración)

Antes la pestaña mostraba todos los eventos uno debajo del otro, y con dos o tres
fechas a la venta quien manda entradas bajaba buscando la suya. Ahora arriba hay un
**desplegable de evento** (próximos por fecha y después los pasados; "Todos los
eventos" sigue estando) y dentro de ese evento se filtra por **tipo de entrada**
(botones: General, VIP… con cuántas ventas tiene cada uno, más "Sin tipo" para las
anteriores a v18), **comprobante** (con / sin) y **origen** (web / a mano). Lógica en
`src/lib/filtrosEntregas.ts`, barra en `components/admin/FiltrosEntregas.tsx`.

- Abre en el evento elegido la última vez en ese navegador, o en el próximo con ventas.
- Los contadores de las pestañas de estado y el resumen de arriba son **del evento
  elegido** (el resumen ignora los demás filtros).
- Con un tipo elegido, "N entradas" cuenta **sólo las de ese tipo** (una venta de 2
  General + 1 VIP suma 1 en VIP): es lo que hay que mandar. Sin tipo elegido, el
  encabezado muestra el reparto ("General 40 · VIP 12").
- Los botones de tipo salen de lo que se está mirando **sin** el filtro de tipo: si no,
  al elegir VIP desaparecería General.
- El Excel sigue exportando todo, no lo filtrado.
- Probado: `scripts/probar-filtros-entregas.mjs` (18 chequeos) y la barra en
  navegador (375 y escritorio). **No probado con el panel logueado.**

**Más filtros: precio, promo, fecha y orden** (pedido del autor, sin migración).

- **Precio** (botones, como el tipo): los precios unitarios que aparecen en lo que se
  está mirando, de menor a mayor, con cuántas ventas tiene cada uno ("$800 (18)"). Es el
  precio de **lista** de la línea (`unit_price`), que es lo que identifica el **lote**,
  no lo pagado después de una promo. Una venta sin desglose (anterior a v18) entra por su
  promedio (`total / cantidad`). Con un solo precio la fila no se muestra.
- **Tipo y precio se miran en la MISMA entrada**: con "VIP" y "$800", una venta de General
  a $800 y VIP a $1.500 no pasa. Con un tipo elegido los botones de precio son sólo los de
  ese tipo; cambiar de tipo o de evento suelta el precio. "N entradas" cuenta las de esa
  combinación.
- **Promo** (con / sin): si alguna línea tiene `promo_id`. **Fecha** (hoy / ayer / últimos
  7 días): por `created_at` en hora local, o sea cuándo se cargó la venta o entró el pedido
  de la web, no cuándo se confirmó el pago.
- **Orden**: más nuevas primero (el de siempre), las que más esperan, mayor monto o por
  nombre. No es un filtro: "Limpiar filtros" (`limpiarFiltros`) deja el evento y el orden.
- **Comentario** (con / sin): las ventas donde el staff escribió algo en Notas. Nace de
  la gente que compra el evento equivocado (Colonia en vez de Paysandú) y transfiere a
  otra cuenta: el staff lo anota en el comentario y después no había cómo juntarlas.
  **Lo que "Cargar ventas" escribe solo en Notas no cuenta** (`comentarioDe`): el
  documento ("Doc: …"), las promos del mensaje ("2x1 en General (-$700)"), "PROMO
  CUMPLEAÑOS", "Sin cruzar: …" y el desglose del importador viejo ("2 General", sólo si
  es un tipo de la venta). Se corta por " · " y por renglones y sólo se descarta un
  pedazo que sea EXACTAMENTE uno de esos textos: lo escrito pegado se conserva. El
  comentario ahora **se ve en la lista** (ícono de globo, hasta 3 líneas; antes había que
  entrar a editar) y **el buscador busca en las notas**, sin tildes ("paysandu", "salvador").
- **En celular los seis desplegables van plegados** detrás del botón "Filtros", con el
  número de los que están puestos; abiertos siempre eran tres filas antes de ver una
  venta. Desde `md:` van siempre a la vista (3 columnas, 6 desde `xl:`).
- Probado: el script pasó a 39 chequeos (precio, tipo+precio, promo, fecha con un "ahora"
  fijo, los cuatro órdenes, limpiar) y la barra en navegador (375 px y escritorio).
  **No probado con el panel logueado.**

### Cargar ventas: varios mensajes, comprobante y respuesta (v39)

**El problema era de tiempo, no de datos.** El flujo real: el cliente manda por
WhatsApp el mensaje que arma el sitio + el comprobante; UNA persona verifica, copia
los datos a un Excel por evento, reenvía mensaje y comprobante a un grupo "para
guardarlos", y otra manda las entradas marcándolas en el Excel. En venta masiva los
mensajes quedaban **días sin contestar**. Se evaluó que el cliente subiera el
comprobante a la web y **se descartó** (el autor: el cliente no iba a entender
descargarlo, entrar al sitio y subirlo). El cliente no cambia nada; se ordena el lado
del staff. Se sigue con transferencias: el staff revisa el comprobante, no el banco.
(Una pasarela con Mercado Pago está en evaluación, sujeta a lo que diga el contador.)

"Pegar mensaje" pasó a ser **"Cargar ventas"** (`components/admin/CargarVentasModal.tsx`,
fuera de `Admin.tsx`):

- **Varios mensajes de una vez** (`splitPurchaseMessages` en `purchaseMessage.ts`): se
  seleccionan en WhatsApp Web, se copian y se pegan juntos; se cortan por el saludo
  (`MSG.greeting`) y se cargan de a uno ("Venta 2 de 5", con números para saltar).
  Pegar en el cuadro vacío arranca solo. El mismo mensaje pegado dos veces queda uno.
  > **WhatsApp Web pone la HORA primero** en el sello al copiar varios
  > (`[21:03, 19/10/2026] Juan: `); el teléfono y el chat exportado ponen la fecha
  > primero. `CHAT_STAMP` acepta los dos. **No se probó con una copia real de
  > WhatsApp Web**, sólo con el formato armado a mano.
- **El comprobante se pega con Ctrl+V** en la misma pantalla (o se arrastra, o se
  elige; imagen o PDF) y queda en la venta: `receipt_path` en un bucket **privado**
  `comprobantes`, sólo `is_staff()`, URLs firmadas de 5 min (`lib/comprobantes.ts`,
  `components/admin/Comprobante.tsx`). Bucket propio y no `id-photos` porque ése lo
  ve el rol `cumples`, que no tiene que ver ventas. Reemplaza al grupo de comprobantes.
  Se sube al elegirlo; lo que no se guarda se borra al cerrar o al cambiarlo.
- **Guardar directo** sin pasar por el formulario cuando el mensaje se entendió entero
  (`createDeliveryWithTickets`). Si falta algo (evento, teléfono válido, un tipo de
  entrada o una promo que no cruza) el botón se apaga y dice qué falta; "Revisar en
  formulario" abre el de siempre con todo cargado. **La cola se esconde pero NO se
  desmonta** mientras el formulario está abierto (`oculto`), así no se pierden las
  ventas que quedan; al guardar, el form devuelve `{id, receiptPath}` y la cola la
  marca como cargada.
- **Duplicados en dos niveles** (`lib/duplicadosVenta.ts`, ninguno bloquea):
  - **fuerte** (rojo, pide confirmar): el mismo archivo de comprobante (`receipt_hash`,
    SHA-256 del archivo original) en cualquier evento, o misma persona (email **o**
    teléfono) + misma cantidad + mismo total en **48 h**.
  - **aviso** (amarillo, no pide nada): la persona ya compró para ese evento pero
    algo cambia. **Es el caso normal**: compra para Halloween Colonia hoy y vuelve a
    comprar la semana que viene. El aviso viejo (mismo email + evento) saltaba
    justo ahí y por eso no se leía.
  - También avisa precio distinto al que vende hoy el evento (¿lote anterior?; las
    líneas con promo se saltean) y evento finalizado o ya pasado.
  > `receipt_hash` sólo detecta el MISMO archivo. Una captura nueva del mismo
  > comprobante tiene otro hash.
- **Responder por WhatsApp** al guardar (`lib/ventaMessage.ts`): abre `wa.me` al
  cliente con "Recibimos tu comprobante por N entradas para X… te llegan a tu@mail"
  ya escrito y editable. Mismas reglas de estilo que `birthdayMessage.ts` (sin
  emojis, que no suene a IA). En la lista "Por enviar" cada venta tiene el mismo
  botón (por si no se mandó al cargar) y el de 🧾 ver comprobante. **El texto lo
  tiene que validar el autor**: es una propuesta.
- **Cerrar con ventas sin cargar pregunta** (Escape y el velo incluidos). Un Escape
  sobre un diálogo de confirmación cierra sólo el diálogo: `pedirCierre` ignora el
  cierre si hay un `[role="alertdialog"]` en el DOM.
- El export CSV suma la columna "Comprobante" (Sí/No). Borrar una venta borra su
  comprobante del bucket.

**Tolera la migración sin correr**: las columnas del comprobante sólo se mandan si hay
comprobante, así que sin v39 todo se guarda igual salvo eso; con comprobante, el error
dice "Falta correr la migración v39".

**Probado:** `scripts/probar-carga-ventas.mjs` (31 chequeos: separar mensajes, los dos
formatos de sello, duplicados, precios, respuesta) y en navegador con un banco de
pruebas y Supabase simulado (celular y escritorio: pegar varios, comprobante por
Ctrl+V, guardar, responder, cierre con pendientes). **No probado contra la base real**
ni con el panel logueado. Pendiente para después: cuánto hace que espera cada venta en
"Por enviar" y exportar a `.xlsx`.

### Lotes (tandas) adentro de cada entrada

En el formulario del evento, la tarjeta de cada entrada tildada ("General") tiene un botón
**"+ Agregar lote"**: suma "General – 2do lote", "3er lote"…, cada uno con su precio, su "A la
venta" y su cupo, **adentro de la tarjeta de su entrada**. No necesita migración.

- **Un lote es un tipo de entrada del catálogo** con el nombre de su entrada base y el número
  (`src/lib/lotes.ts`: `parteDeLote`, `nombreDeLote`). "General" es el 1er lote. Así la compra, el
  stock y las ventas no cambian: las ventas ya hechas siguen apuntando al lote en que se compraron.
- **Agregar lote** reutiliza el tipo si ya existe con ese nombre (el "2do lote" de otra fecha sirve:
  el precio es de cada evento) o lo crea, leyendo el catálogo fresco (el nombre es único). Lo suma
  **a la venta** con el precio del último lote para ajustarlo y **saca de la venta los anteriores**
  (no los borra). Nada se guarda hasta "Guardar". La ✕ de un lote lo quita del evento.
- **Los lotes que el evento no vende no se listan** como tarjetas sueltas (si no, el catálogo se
  llena de "2do lote" de otras fechas); se vuelven a sumar con el botón.
- **Las entradas del evento van primero** en el formulario, y toda entrada del evento se muestra
  aunque falte en el catálogo cargado (el catálogo se lee al abrir la pestaña).
- **Reemplaza al botón "Cambiar tanda"** (un modal aparte que creaba el lote y subía un %), que se
  sacó a pedido del autor: después del cambio el lote nuevo no aparecía en "Editar" (catálogo viejo
  y ordenado al final) y no se le podía cambiar el precio. Las promos ahora se asignan al lote desde
  la sección de promos del mismo formulario, como cualquier entrada.
- Probado en navegador con un catálogo de prueba: reutiliza un "2do lote" existente, crea el "3er
  lote", apaga los anteriores y los muestra adentro de "General". **No se probó contra la base real.**

### Diseño nuevo: la home y la página del evento

Pedido del autor: que la web "no quede tan IA". **Sin librería nueva de componentes**: es
dirección de arte propia, bajo la clase `.nv` (`src/components/nueva/nueva.css`). Negro
noche, hueso y un degradé **atardecer** de acento (`--nv-degrade`: ámbar `#ffb547` →
naranja `#ff6b3d` → rojo `#ec3d4e`; sólido `--nv-acento` `#ff6b3d` para detalles chicos).
Pedido del autor después de probar un rosa que brillaba y cambiaba de tono ("rosa camaleón",
se sacó). El degradé va en los botones, la cinta y la palabra resaltada de los títulos
(recortado a las letras); sin brillo ni animación. Los tokens del sitio dentro de `.nv`
(`--celeste`) también son rosa, así que la compra y los avisos lo toman solos; títulos en **Big Shoulders Display** (ya estaba en
`package.json`), texto en Inter Tight; sin tarjetas redondeadas.

- **La página del evento (`/evento/<slug>` y `/expofiesta`) ya usa el diseño nuevo, en
  producción.** Cambió sólo lo que se ve: header y footer nuevos (`NavNueva` /
  `PieNueva` en `components/nueva/MarcoNuevo.tsx`, con `RUTAS_HOME` → las secciones de la
  home de siempre), el flyer entero (miniatura al lado del título en celular; grande y
  pegado a la izquierda en escritorio), fecha / nombre / lugar / "Desde $X" arriba, y los
  estados de siempre (selector de día, promos, sorteo, mapa 3D, cancelado, agotado,
  teaser, no existe). **La compra es el mismo `CompraEntradas`, sin tocar.**
- **Cómo se pinta la compra sin tocarla:** `.nv` redefine los tokens del sitio
  (`--papel`, `--tinta`, `--celeste`, `--background`, `--card`, `--border`,
  `--font-sport`…) con la paleta nueva. Las variables derivadas se recalculan en ese
  elemento y heredan para abajo, por encima del tema estacional de `<html>`. Lo que sale
  por portal (`VisorFlyer`, diálogos) queda fuera de `.nv` y usa el tema del sitio.
- **La página del evento AHORA lleva footer** (v25 lo había sacado para que entrara en una
  pantalla). Va debajo de la compra, así que no la empuja; las medidas de "entra sin
  scroll" de v25 ya no son las de esta página.
- **El tema estacional ya no pinta la página del evento** (sí el fondo de `<html>` en el
  rebote del scroll y el telón de arranque).
- **La home (`/`) es `HomeNueva.tsx`** (antes `Index.tsx`, borrado; `/nueva`, donde
  estuvo la maqueta, redirige a `/`). Tiene banners del panel (con un `<h1>` sólo para
  buscadores), cinta de fechas, la cuenta regresiva de Año Nuevo, los avisos (votación,
  ganadores, sorteo, promo destacada), el catálogo, las promos con sus acciones (compra
  directa con el selector de siempre, cumpleaños, grupos), las fotos y el footer. **Los ids
  de sección son los de siempre** (`#eventos`, `#promos`, `#anteriores`), porque otras
  páginas linkean a `/#eventos`. Desde otra página los links del header y del footer
  navegan dentro de la app (`Ir` en `MarcoNuevo.tsx`), sin recargar.
- **El tema estacional ya no decora la home**: se dejaron de montar `ClimaTema`
  (nieve, fuegos), `SpookyLayer`, `SoundToggle` y `MusicaTema`, y el header nuevo no
  lleva la guirnalda. Los componentes siguen en el repo. El tema sí sigue en login,
  registro, perfil, pedidos, etc.
- **Catálogo en 4:5**: los flyers 4:5 enteros; las historias (9:16) se recortan con
  `ENCUADRE` (por slug, elegido a mano mirando el arte) o, si no está, con el encuadre
  vertical del panel (`imagePosition.y`: en % significa lo mismo en 4:3 que en 4:5; si
  quedó en 50 se usa 40). Los cuadrados se completan con el color de su borde (canvas;
  Supabase sirve con CORS). **Pendiente:** la vista previa del encuadre en el panel sigue
  en 4:3.
- **Header nuevo:** el botón de menú está también en escritorio (ahí está "Cerrar sesión").
- **El logo es el de verdad, en vector** (`LogoOdisea`, `components/nueva/LogoOdisea.tsx`): header,
  menú, footer y el gigante del pie (ése con el degradé y el ®). El trazado sale del PNG
  (`src/assets/odisea-logo-black.png`, fondo ya transparente) con `scripts/logo-a-svg.mjs`
  → `logoTrazado.ts`: lo agranda 8×, desenfoca, corta y simplifica los bordes. Se pinta con
  `currentColor` (blanco sobre oscuro). Si cambia el logo, se reemplaza el PNG y se corre el
  script.
- **No hay más temas de temporada** (pedido del autor, 19/12/2026: "dejar la web estándar";
  el verde que se veía era Navidad pintando el fondo). `ThemeContext` ya no pone `data-theme`
  (lo quita si quedó), el script de `index.html` tampoco, se borró `bakeTheme` del build y la
  pestaña Apariencia del panel quedó sólo con el cartel y la comisión. El fondo de arranque es
  el negro del diseño. El CSS de los temas (§6.3 y "Temas Navidad y Año Nuevo") sigue en
  `index.css` pero nada lo activa; el valor `theme` de `site_settings` nadie lo lee.
- **Login, registro y las páginas de cuenta** (recuperar y cambiar contraseña, la
  confirmación del mail, perfil, Mis pedidos y Mi pedido) van con el diseño nuevo:
  `PaginaNueva` (header + contenido + footer) en `MarcoNuevo.tsx`. Login y registro se
  rehicieron por fuera (`TituloPagina`, `.nv-form`); las demás conservan su markup y
  `.nv-legado` (sólo en `PaginaNueva`) traduce las clases de siempre: `title-sport`,
  `highlight-celeste` (sin el dorado que Navidad le pone en `data-surface="vidriera"`),
  `btn-techno` / `btn-celeste` / `btn-techno-outline` cuadrados y en la letra nueva, y
  `rounded-2xl`/`rounded-xl` a 0. La lógica de ninguna se tocó. Términos y Privacidad también (`TituloPagina` + el
  texto de siempre), y Fotos, Votación, Sorteo, la entrada con QR (`/entrada`, el QR sigue
  sobre blanco) y la baja de mails (`/baja`) con `PaginaNueva` + `.nv-legado`. **Toda la web
  pública** usa ya el diseño nuevo.
- **El panel también** (19/12/2026): mismo negro y hueso, el naranja atardecer de acento
  (degradé en `.btn-celeste`), Big Shoulders en `title-sport`/`font-sport`, esquinas más
  cerradas y el logo en vector (`LogoOdisea` en `AdminShell`). Todo por tokens en
  `:root[data-admin…]` de `index.css`: las pantallas internas no se tocaron. Claro y oscuro
  siguen siendo elección de cada uno. Probado montando `AdminShell` suelto (claro, oscuro,
  375 px y escritorio); **no con el panel logueado**: alguna pantalla con colores escritos a
  mano puede quedar desentonada.
- **El aviso del sorteo en la home** también se muestra entre el cierre y el sorteo ("Cerró
  la participación · estamos sorteando", hasta 7 días): antes desaparecía justo ahí.
- Al pasar la home: el JS de la primera carga bajó de 145 a 113,5 KB (no se bajan los
  efectos del tema) y el CSS subió 3 KB gzip (no bloquea, §6.6).
- `manualChunks` saca `@fontsource/big-shoulders-display` de `vendor`. Verificado:
  `vendor` sigue en 137,19 KB con el mismo hash.
- Probado en navegador (375 px y 1440×900): un evento a la venta, una compra entera con
  WhatsApp y `crear_pedido_web` interceptados (mensaje, total y pedido correctos), un
  evento cancelado y uno que no existe. **No probado:** una fiesta de varios días ni un
  teaser (no había ninguno cargado), ni con sesión iniciada.

### Hero de la home: las fechas a la venta van pasando (sin migración)

**Sin banners activos** (pestaña Banners), el hero de la home ya no muestra una sola fecha:
pasan solas **las fechas que se pueden comprar** (ni agotadas ni teaser, ni finalizadas o
canceladas), en el orden de la home y hasta 4 (`fechasDelHero` / `HeroFechas` en
`HomeNueva.tsx`). Cada una con el mismo diseño de antes (título gigante, fecha, lugar,
"Comprar entradas" y el flyer; el fondo se tiñe con su flyer). Pedido del autor para las
fechas de Punta del Este (Paradise 02/01 y Oversize XXL 09/01) junto con Año Nuevo, en vez de
banners de imagen. **Si se carga un banner activo, vuelve a mandar el slider de banners.**

- Cambia cada 6 s; se frena con el mouse encima, con la pestaña oculta, fuera de pantalla y
  con `prefers-reduced-motion`. Puntitos de 44 px para elegir y se desliza con el dedo.
- **Las diapositivas se apilan en la misma celda de la grilla** y sólo cambia la opacidad (la
  que se va sale en 0,35 s y la que entra espera): el hero mide lo que la más alta y lo de
  abajo no salta. Las ocultas van `aria-hidden` + `inert`. Un solo `<h1>` (la primera).
- Rótulo "Próxima fecha" en la primera y "También a la venta" en las demás.
- Nombres de más de 16 letras van más chicos (`nv-hero__titulo--largo`), y del lugar se
  muestra lo que está antes de " - " (sin la dirección).
- Probado con la build contra la base real en 375×812 y 1440×900 (las tres fechas, puntitos).
  En 375 px el hero mide 837 px con la fecha de nombre más largo: los puntitos quedan apenas
  debajo del borde, el botón de compra se ve.

### Croquis 3D del predio (sin migración)

En la página del evento, al lado de "Ver en Instagram", aparece **"Ver el mapa 3D"** si el
evento tiene croquis. Abre un visor a pantalla completa con el predio en 3D animado: sectores
con su color, vallas con guirnaldas, barras, baños, primeros auxilios, DJ con pantalla y haces
de luz, controles e ingresos, gente bailando y árboles alrededor. Abajo, un **recorrido por
vistas** (Todo el predio, Llegada, cada sector, Barras, Baños y auxilios) con una línea que
explica cada una, y **Día / Atardecer / Noche**. Se gira arrastrando y se acerca pellizcando.
Modelo: el croquis de referencia que pasó el autor (`baile-en-la-carpa.vercel.app`).

- **Es código, no modelos ni fotos**: todo está armado con cajas, conos y esferas de Three.js
  (licencia MIT, sin costo ni servicio externo). Por eso se puede hacer para cualquier predio
  a partir de un plano o del mapa que publica la organización.
- **Un predio es un archivo de DATOS** (`src/croquis/golf.ts`): zonas (polígonos), vallas,
  piezas (`barra`, `banos`, `auxilios`, `dj`, `pantalla`, `control`, `acceso`,
  `arbolNavidad`, `banderaGolf`) y vistas. El motor (`src/croquis/motor.ts`) sabe dibujar cada
  pieza. **Un predio nuevo es un archivo nuevo, no código nuevo.** Los tipos, en
  `src/croquis/tipos.ts`.
- **Qué evento lo muestra: `src/croquis/eventos.ts`**, por `slug` (v25) → id de predio, sin
  migración. Archivo sin dependencias porque lo leen también el build y la página del evento;
  `registro.ts` carga el predio por su id. El mismo predio puede servir a varias fechas (una
  línea por slug). Hoy: `navidad-en-el-golf-paysandu` (golf) y `navidad-colonia` (plazaToros).
- **Dirección propia para marketing: `/evento/<slug>/mapa`** (`src/pages/MapaEvento.tsx`,
  `urlDeMapa` en `rutas.ts`). Abre el mapa directo, con **"Comprar entradas"** (o "Ver la
  fecha" si no está a la venta) debajo del nombre y un botón de **compartir** (menú del
  celular o copia el link). Cerrar lleva a la página del evento. El botón "Ver el mapa 3D" de
  la página del evento es un link a esa ruta con `desdeEvento`: ahí no se muestra la compra
  (ya está abajo) y cerrar —o el botón de atrás— vuelve a la página. El píxel cuenta el
  `PageView` de la ruta como cualquier otra.
- **"Caminar por el predio", en primera persona**: los ojos a 1,65 m y lo único que se ve de
  uno es **la mano con un vaso negro de ODÍSEA** (logo de `public/email-logo-white.png`,
  hielo y sorbete naranja), abajo a la derecha, como en los juegos
  (`src/croquis/personaje.ts`, `crearManoConVaso`). Diseño propio, hecho con geometría simple.
  - **PC**: WASD para caminar, flechas ← → para girar, Shift para correr, arrastrar el mouse para
    mirar. **Celular**: joystick abajo a la izquierda, "Correr" a la derecha y arrastrar el dedo
    sobre el mapa para mirar (sólo táctil, `pointer: coarse`); en vertical sugiere girarlo.
  - **La mano se dibuja en una pasada aparte** (`escenaMano` + `clearDepth` en `dibujar`):
    pegado a una pared o a la pantalla del DJ, la pared tapaba la mano. Su posición se calcula
    con el lente y el tamaño de pantalla (puesta a ojo quedaba fuera del cuadro), más al centro
    en el celular por el botón de correr. Caminando el lente se abre (66°, 78° en vertical).
  - **Frenan**: las vallas, las barras, baños, auxilios, DJ, pantalla y el árbol (cajas que se
    sacan de sus mallas) y **la gente**. Si algo tapa, se esquiva probando el paso girado a un
    lado y al otro. Los controles y arcos de ingreso se atraviesan.
  - Arriba se ve **en qué sector estás**; los carteles de barras y baños aparecen sólo cerca.
  - **Bailar y fumar** (botones redondos a la derecha, arriba de "Correr" en el celular;
    teclas **B** y **F** en la PC). *Bailar* se prende y se apaga: la cámara rebota al ritmo
    (~124 bpm) con un vaivén de cabeza y el vaso sube y baja; **caminar lo corta** (el motor
    avisa con `onBaile` para apagar el botón). *Fumar* es una pitada de ~5,6 s: entra la otra
    mano con el cigarro desde abajo a la izquierda (`mano.izquierda`), lo lleva a la boca, la
    brasa se aviva, baja y sale el humo (9 sprites en `mano.humo`, delante de la cara). Todo
    en `personaje.ts`, en la misma pasada de la mano. Con `prefers-reduced-motion` no hay
    rebote de cámara. En desarrollo, `__croquis.congelar()` frena el bucle para sacar una
    captura de un momento exacto (la animación sigue sola mientras la pestaña está a la vista).
    > **Ojo legal**: Uruguay prohíbe la publicidad y promoción de productos de tabaco
    > (Ley 18.256). Un botón de fumar en la web que vende entradas lo pidió el autor; si
    > alguien lo objeta, se saca borrando el botón de `CroquisVisor` (y la tecla F del motor).
- **Comprar al entrar a un sector**: cada zona dice qué entradas son suyas por palabras en el
  nombre (`entradas: { incluye, excluye }` en el predio, sin tildes ni mayúsculas, así
  "VIP – 2do lote" sigue siendo del VIP al cambiar de lote). Parado en esa zona aparece abajo
  **"Comprar VIP – 2do lote · $1200"**, que cambia con el sector. **El modal NO se abre solo**
  (pedido del autor: abrirse cada vez que se pasa por un sector molestaba; existió una
  versión con zonas `especial` y se sacó, también del VIP de la Plaza de Toros). Tocando el
  botón se abre el mismo `CompraEntradas`
  de siempre, encima del mapa (`encima` → `ModalShell` con `capa` `z-[90]`) y con esa
  entrada ya en 1 (`preseleccion`, sólo el valor inicial del contador: precios, promos y
  mensaje no cambian). Con el modal abierto la caminata se pausa y Escape cierra sólo el modal.
  En el Golf: General (sin "+15"), VIP, Backstage y "+15" para el Sector +15.
- **La gente** son seis mallas instanciadas: piernas con zapatillas, remera con brazos, piel
  (cabeza, cuello y manos) y pelo, en dos posturas (brazos abajo y brazos arriba bailando, más
  en la pista). Miran al DJ o al centro de la pista, con colores de ropa, piel y pelo variados.
  800 en escritorio, 300 en celular.
- Probado en navegador: recorrido desde la entrada hasta el VIP (el modal se abrió solo con 1
  VIP), el Backstage (1 Backstage, total $2000), Escape con el modal abierto, y la vista en
  1440 px y en 740×360 táctil. **No se probó en un celular real.**
- **La vista previa del link** se hornea en el build (`htmlDeMapa` en
  `vite/paginasEvento.ts`, `dist/evento/<slug>/mapa/index.html`): "Mapa 3D · <evento>",
  una descripción propia y el flyer como imagen (no hay foto del mapa). También entra al
  sitemap. Igual que las páginas de evento, **se pone al día con "Actualizar páginas"**.
- **Navidad en el Golf sale del mapa que publicó la organización**: las posiciones se tomaron en
  píxeles de esa imagen y se pasan a metros con `p()` (0,25 m por píxel). **No está a escala**
  y el visor lo dice. **Suposición:** los íconos redondos con una cara en los bordes se tomaron
  como baños; la gente, los árboles, el árbol de Navidad y la bandera de golf son ambientación.
- **Peso: nada en la carga de la página.** El botón sólo importa `registro.ts`; el visor va con
  `lazy` y el motor con `import()` al abrirse. Three.js va en su propio chunk (`motor`, ~140 KB
  gzip) porque `manualChunks` lo excluye de `vendor` (misma trampa que `lottie-web`, §6.4).
  Verificado: `vendor` sigue en 137,19 KB y en un evento sin croquis no se baja nada de Three.
- **Liviano a propósito**: sin postproceso (bloom), gente en UNA malla instanciada, menos gente
  y árboles en celular, sombras sólo en escritorio, resolución topeada. Con
  `prefers-reduced-motion` la cámara salta en vez de viajar y la gente no baila.
- **Se dibuja un cuadro apenas se arma**, sin esperar a `requestAnimationFrame` (que no corre
  con la pestaña en segundo plano). En desarrollo, `window.__croquis.cuadro()` avanza la
  animación a mano para probar con el panel oculto.
- **El panel de abajo no tapa lo que se mira**: la cámara corre el centro de la imagen hacia
  arriba (`setViewOffset`), y en un celular parado se aleja sola (×1,7) para que el predio
  entre a lo ancho. La página del evento **sigue entrando en una pantalla** (el botón va en la
  misma línea que Instagram).
- Sin WebGL, el visor dice que no se puede mostrar en ese dispositivo.
- Probado en navegador con el evento real (escritorio y 375×812): las vistas, día y noche,
  cerrar (devuelve el scroll y libera el canvas) y que en otro evento no aparece el botón.
  **No se probó en un celular real**: es lo que hay que mirar primero (fluidez en uno de gama
  media).

### El Golf como en las fotos, mano nueva y mirar con el mouse

Con fotos del lugar (cancha de césped abierta, escenario de truss) el Golf dejó de ser un
plano de colores:

- **Césped de cancha** (`texturaPasto`: verde con hojitas y franjas de corte de 8 m) y
  **cielo** en un domo con degradé por hora (`texturaCielo`; el atardecer, violeta arriba y
  naranja en el horizonte, como en las fotos). La niebla toma el color del horizonte. Los
  **sectores son un tinte** sobre el pasto (opacidad 0,16) con el borde marcado: todo es césped.
- **Vallas con estilo** (`Valla.estilo`): `media` = media sombra negra de 2,1 m (el
  perímetro), `reja` (por defecto) = valla de contención con textura de barrotes. Postes de
  todas las vallas en una sola malla instanciada.
- **El escenario (`dj`) es el de las fotos**: tarima, torres y techo de truss de aluminio
  (textura con transparencia), techo negro, banderines negros colgando, alas con el sonido
  colgado, subwoofers, cabina del DJ, luces y haces, y el **vallado azul** adelante. Para
  chocar se usa su huella (`userData.solido`), no la caja de todas sus mallas.
- Piezas nuevas: `torreLuz` (torre de cancha con reflectores), `palosRugby`, `contenedor`
  (chapa acanalada) y `bandera` (vertical con el logo, flamea). Árboles: **pinos y
  cipreses** altos y árboles de copa ancha, instanciados.
- **Mano nueva**: dorso al costado del vaso, pulgar por adelante, los otros dedos atrás,
  muñeca y manga con el puño naranja (`RoundedBoxGeometry` y cápsulas, sombreado suave).
- **La gente no frena** al caminar (pedido del autor: complicaba recorrer). Sólo frenan
  vallas y piezas sólidas.
- **Mirar con el mouse sin mantener apretado** (Pointer Lock): un click en el mapa lo toma
  (pide `unadjustedMovement` donde existe), aparece una mirilla, y **Esc lo suelta**. Ese
  Escape no saca de la caminata (`soltadoEn`). Con el dedo se sigue arrastrando. **El andar
  se suaviza** (la velocidad se acerca a la pedida, sin tirones).
- **Carteles caminando**: los de piezas se ven entre 7 y 22 m; los de sector, a más de 20 m
  (arriba ya dice dónde se está).
- Al mezclar con el PR de Franco (Plaza de Toros, bailar y fumar) conviven todo: `onMira` y
  `onBaile`, `estilo` e `invisible` en las vallas, y los pinos respetan `radioLibre`.
- Probado en navegador (vista general y caminata, Golf y Plaza). **El Pointer Lock no se
  pudo probar** (el navegador de pruebas no lo permite): hay que verlo en Chrome normal.

### Gente con ropa y tu personaje en el mapa: personajes de Mixamo

La gente del croquis eran cajas y esferas. Ahora **las personas más cercanas a la cámara
son personajes de verdad**, con ropa, cara y animaciones, y **al caminar se maneja un
personaje propio** con el vaso de ODÍSEA en la mano, en primera o tercera persona.

> **Primero se probó con Quaternius (CC0) y se descartó.** Sus cuerpos gratis vienen en
> ropa interior, y la ropa pintada por código encima (remera y pantalón según el hueso de
> cada vértice) se veía pintada, con el cuerpo marcado debajo. El autor lo rechazó con
> capturas. Tampoco tenía animaciones de tomar ni de fumar.

- **De dónde salen**: **Mixamo** (mixamo.com, de Adobe, gratis con cuenta). Adobe permite
  usar personajes y animaciones en proyectos comerciales, webs incluidas; lo que no se
  puede es redistribuirlos sueltos. Los bajó el autor con su cuenta: Remy (el personaje
  propio), 8 personajes con ropa de calle para la gente y las animaciones (Breathing Idle,
  Talking, Drinking, Smoking, Walking, Running y cuatro bailes: Bboy Hip Hop Move, Brooklyn
  Uprock, Snake Hip Hop Dance, Dancing Twerk).
- **Lo que va al repo**: `public/croquis/gente/` (y su versión `movil/`, ver abajo): `yo.glb`, `persona-1..8.glb`
  (~340 KB cada uno) y `animaciones.glb` (810 KB). **Los FBX no** (~550 MB). Se arman con
  `scripts/gente/` (pasos en la cabecera de `armar-mixamo.mjs`): el FBX se pasa a GLB **en
  el navegador** (`convertir.html`: FBXLoader + GLTFExporter de three, servido por
  `servidor-fbx.mjs`), sin instalar FBX2glTF ni Blender; después gltf-transform simplifica
  (14 mil triángulos el propio, 7-13 mil la gente), pasa las texturas a WebP (1024 y 512)
  y comprime con meshopt. Las animaciones van a 15 cuadros por segundo.
- **Tres trampas del armado, por si se agregan personajes**:
  1. FBXLoader crea **un hueso por cada prenda que lo usa** y cuelga las copias del
     original. Las animaciones mueven sólo el primero por nombre: el armado junta todas las
     copias en él (`juntarHuesos`).
  2. Mixamo **numera el prefijo** de los huesos de algunos personajes (`mixamorig2Hips`,
     `mixamorig6Hips`): esos quedaban en pose en T. El armado lo normaliza a `mixamorig`.
  3. Las animaciones traen la traslación y la escala de cada hueso con las medidas del
     esqueleto con que se bajaron. Se dejan **sólo los giros** y la cadera, que el sitio
     lleva a la medida de cada cuerpo (`adaptar` en `modelos.ts`). Caminar y correr, en
     el lugar.
- **La gente** (`src/croquis/gente.ts`): la multitud sigue siendo la malla instanciada
  (cientos en pocas llamadas de dibujo). Cada ¼ s el motor toma la gente **en cuadro y a
  menos de 70 m** y se la reparte a un grupo fijo de personajes: **40 en escritorio, 14 en
  el celular**, hasta 5 por modelo; la instanciada de ese lugar se achica a nada. Cada
  persona guarda **qué modelo es y qué hace** (`Persona.fig`: bailar —uno de los cuatro—,
  charlar, tomar o quieto), así se ve igual cada vez que le toca. Los que charlan o toman
  tienen el vaso de ODÍSEA. **La gente no fuma**: el botón de fumar es sólo del personaje
  propio (ver el "Ojo legal" de más abajo).
- **Tu personaje** (`src/croquis/jugador.ts`): Remy con el vaso en la mano izquierda.
  Elige la animación por la velocidad (quieto, caminar, correr; las velocidades bajaron a
  2,6 y 6 m/s para que no patine) y hace **bailar** (B; apretarlo de nuevo después cambia
  de baile), **tomar** (T, botón nuevo) y **fumar** (F), con animaciones de cuerpo entero.
  Moverse corta lo que esté haciendo. **Las animaciones de Mixamo toman con la izquierda y
  fuman con la derecha** (medido: qué mano se acerca a la cabeza en cada una): por eso el
  vaso va en la izquierda y el cigarro aparece en la derecha, con humo que sale de la brasa.
- **Primera y tercera persona con un botón** (y la tecla **V**). Arranca en tercera: la
  cámara va atrás, sobre el hombro derecho, a la altura de los hombros, y el cuerpo gira
  hacia donde camina. En primera, la cámara va en los ojos y **la cabeza se achica a nada**
  (si no, se ve por dentro); se ve el cuerpo al mirar para abajo y el vaso y el cigarro al
  tomar o fumar. La mano dibujada de `personaje.ts` queda **sólo de respaldo** mientras el
  modelo no llegó o si no carga.
- **Carga y peso**: nada se baja hasta abrir el mapa. Primero `animaciones.glb` y `yo.glb`
  (1,25 MB) y después la gente de a un modelo (**3 en el celular**, 8 en escritorio): la
  gente aparece a medida que llega y, mientras tanto, está la de siempre. El lector de
  modelos va en el chunk `motor` (~190 KB gzip); `vendor` sigue en 137,19 KB.
- **De noche** los personajes tienen luz propia (`ponerRelleno`: 0 de día, 0,12 al
  atardecer, 0,32 de noche); si no, quedaban negros.
- En el celular, Vista, Bailar, Tomar y Fumar van en dos columnas: en un teléfono acostado
  no entran cuatro botones uno arriba del otro.
- **La gente no se pisa ni se mete en las cosas** (pedido del autor): al repartirla se
  respeta una distancia entre personas (0,8 m bailando, 0,6 m en las rondas), medio metro
  de las vallas, lo sólido de la caminata (barras, baños, DJ…), 1,3 m de los postes finos
  (torres de luz, banderas, palos de rugby) y los molinetes del control. En una zona en alto
  (el VIP sobre el escenario) no se miran los sólidos: se está parado encima.
- **Fuera de la pista la gente está en rondas** de 2 a 4, mirándose, charlando o tomando.
  Antes cada uno miraba para cualquier lado y en la entrada parecía que hablaban solos. El
  que queda solo (no entró la ronda) no habla: toma o está quieto.
- **Más liviano para el celular** (pedido del autor):
  - **Cada personaje es UNA malla con UN esqueleto** (`unificarPiel` en el armado). Mixamo
    trae cada prenda como malla aparte con su propio esqueleto: 6 a 8 llamadas de dibujo por
    persona. Ahora son 2 (cuerpo y ropa en una textura, pelo en otra); el propio, 6 (Remy
    trae una textura por prenda).
  - **Los "extras" de FBXLoader se borran** (`sinExtras`): datos de cada hueso que el
    exportador escribía en el JSON del archivo y eran 600 de los 760 KB de las animaciones.
    Los giros de las animaciones van a 16 bits (`KHR_mesh_quantization`).
  - **El celular baja su propia versión** (`public/croquis/gente/movil/`): texturas de 256
    (512 la propia), 3.500 triángulos por persona (8.000 la propia) y animaciones a 10 cps.
    `cargarRecursos` elige la carpeta. Medido en 740×360: **945 KB** con 4 modelos de gente
    (antes 2,3 MB con 3). Escritorio: 2,9 MB con los 8.
- **Baile suave por defecto, fuerte sólo por sector** (pedido del autor: "que no bailen
  todos así re locos"). `ZonaPredio.baile: "fuerte"` marca el sector: hoy la **pista
  electrónica** del Golf y el **VIP +30** de la Plaza. Ahí la mitad baila con el baile entero
  (y en la malla instanciada, brazos arriba y saltos); el resto, y todos en las demás zonas,
  bailan **suave**: el baile mezclado un tercio con "quieto" dos tercios y más lento (dos
  acciones con peso en el mismo mixer, `vestir` en `gente.ts`), así se mueven al ritmo en el
  lugar sin saltar ni girar. Sin bajar animaciones nuevas. El baile del personaje propio
  (B) sigue siendo el entero.
- **El visor dice "Demo en desarrollo · versión cómica"** bajo el nombre del predio,
  pedido del autor: los personajes y las animaciones no están a la altura todavía y se
  publica igual como demo.
- En desarrollo: `__croquis.reales()`, `ir(x, z, giro)`, `mover(x, y)`, `vista(primera)`,
  `tomar()`, `fumar()`, `bailar(true)` y `jugador()`, para probar con el panel oculto.
- Probado en navegador: el Golf de día y de noche (la gente bailando y tomando, el
  personaje caminando, bailando, tomando y fumando en tercera y tomando en primera) y
  740×360 táctil. **No se probó en un celular real** (fluidez con 14 personajes + el propio)
  **ni el Pointer Lock en Chrome normal**.

### Croquis 3D de la Plaza de Toros (Navidad Colonia)

Segundo predio del croquis (`src/croquis/plazaToros.ts`, para `navidad-colonia`). La plaza
está hecha con código, como el Golf. **Se descartó el modelo de Sketchfab** que pasó el
autor (Top Quad.uy): no se puede descargar, no tiene licencia, es la plaza vieja en ruinas y
tiene un millón de caras.

- **Lo que agregó al motor** (sirve para cualquier predio):
  - `ZonaPredio.altura`: una zona en alto. Su piso se dibuja a esa altura, la gente se para
    ahí y su cartel sube con ella.
  - Pieza `escalera`: se dibuja y además se anota en `rampas`. Al caminar, la cámara sube
    según `alturaEn(x, z)` (la altura de la zona o lo que se subió de la escalera), con
    suavizado.
  - `Valla.invisible`: frena pero no se dibuja. Se usa cuando lo que se ve ya es otra cosa:
    el muro del ruedo, el borde del escenario, la baranda del VIP.
  - Pieza `plazaToros`: muro del ruedo con el hueco del túnel al sur, 16 gradas
    (RingGeometry + CylinderGeometry unidas), galería, fachada circular con textura de
    arcos que de noche se prenden, almenas instanciadas, techo sobre la mitad del frente,
    reflectores, torre del arco y dos torres, explanada y calle.
  - Pieza `escenario`: tarima, parte de atrás más alta (`elevado`, el VIP) con baranda de
    vidrio, DJ adelante, sonido, techo de estructura, pantalla y haces de luz.
  - `Predio.radioLibre`: sin árboles adentro del edificio.
  - La pantalla LED pasó a `texturaPantalla()`, compartida por `pantalla` y `escenario`.
- **El armado del evento lo contó el autor**: la fiesta es **sólo en el ruedo**, con un
  escenario grande en un borde, el **VIP +30 arriba del escenario, atrás del DJ**, y
  **barras en los tres lados sin escenario**.
  **Suposiciones**: el escenario está al norte (enfrente del arco de entrada), la barra del
  sur va corrida al lado del ingreso, la escalera del VIP sube por el costado este, y el árbol
  de Navidad es ambientación. **No hay baños ni auxilios dibujados** (están en el edificio y
  no se sabe dónde).
- **Música (SoundCloud) y sponsor (Ferant)** — pedido del autor para que no quede vacío:
  - `Predio.musica = { soundcloud, fuente }`. `MusicaSoundcloud.tsx` usa el **widget oficial
    de SoundCloud** (iframe escondido + `api.js`): la licencia es de SoundCloud. Botón con
    una nota arriba a la derecha (pausa/vuelve a sonar) y una tira con el tema y el link a
    SoundCloud. **Arranca sola al entrar al mapa** (`auto`); si el navegador la frena (sin un
    toque previo de la persona, p. ej. al entrar por un link en iOS), queda "esperando" con el
    botón titilando y **suena con el primer toque o tecla en cualquier parte del mapa**; si
    ni así arranca, aparece el reproductor de SoundCloud para darle play. El volumen sigue al
    mapa (`volumenMusica()` del motor): caminando, de 100% cerca del escenario a 40% lejos;
    desde las vistas, 65-90%.
  - **"Sonando" = el tema AVANZA** (evento `PLAY_PROGRESS`), no el evento `PLAY`: con el audio
    bloqueado por el navegador SoundCloud igual avisa PLAY, y la primera versión dejaba el
    botón en naranja sin sonido y sin el aviso de "Tocá el mapa" (reportado por el autor
    después del merge). `intentar()` hace `pause()` + `play()` (si SoundCloud cree que ya
    suena, `play()` solo no hace nada) y a los 3,5 s se fija si avanzó. Una pausa sólo cuenta
    si estaba sonando. No se pudo simular un navegador que bloquee: en el de pruebas el audio
    arranca solo.
  - **Al salir del mapa la música se corta de verdad** (el autor reportó que seguía sonando).
    `pause()` es un mensaje al iframe que puede no llegar antes de que React lo saque, y
    Safari (iPhone) deja sonando el audio de un iframe quitado. Ahora, en la limpieza de un
    `useLayoutEffect` —que corre con el nodo todavía en la página—, se pausa y se le pone
    `src = "about:blank"`; también se pausa en `pagehide`. En Chrome de escritorio no se pudo
    reproducir que siguiera sonando (al cerrar el iframe ya se borraba): **falta confirmarlo
    en el celular del autor**. De paso, `MapaEvento` devuelve el título de la pestaña al salir
    (quedaba "Mapa 3D · …" en la página del evento).
  - **Ojo**: al entrar al mapa se carga SoundCloud (tercero, con sus cookies) aunque nadie
    toque nada. Conviene mencionarlo en la Política de Privacidad. Los sets son de usuarios
    de SoundCloud: Plaza de Toros "bavikon" (reggaetón), Golf "roulien" (playlist de Nick
    Fanciulli, 5 temas). Si el dueño lo borra o lo hace privado, deja de sonar. Cambiar la
    música de un predio es cambiar `musica.soundcloud` en su archivo.
  - **El link tiene que dejar insertarse**: si el dueño lo marcó "embeddable by: me", el
    reproductor no lo pasa fuera de soundcloud.com (pasó con un set de jezza155). Se
    comprueba en SoundCloud → Compartir → que aparezca la pestaña "Insertar", o con
    `https://soundcloud.com/oembed?format=json&url=<link>` (403 = no se puede).
  - Pieza nueva **`lona`** (imagen de `public/`, con marco): 9 lonas de Ferant sobre el muro
    del ruedo, 4 grandes colgadas arriba de las gradas y 2 paneles amarillos a los costados
    del escenario. Logos en `public/sponsors/`.
  - **Dos trampas**: (1) los PNG venían con **fondo transparente**, y en 3D (material opaco)
    lo transparente se dibuja **negro**: con letras oscuras la lona quedaba toda negra. Se
    aplanaron sobre blanco. (2) Caminando, el plano cercano de la cámara está a 5 cm (por la
    mano) y el marco a 1 cm detrás del logo lo tapaba: el marco va 20 cm atrás y el logo con
    `polygonOffset`.
  - **Lisoft, intercalado con Ferant** (pedido del autor): en el muro y arriba de las gradas
    una lona Ferant, una Lisoft; al costado del escenario, Ferant a la izquierda y Lisoft a la
    derecha. `lisoft-horizontal.png` (1200×391, la misma medida que la de Ferant) y
    `lisoft-cuadrado.png` (560×586, ícono con la palabra abajo, la proporción del panel),
    armados del proyecto de logo que pasó el autor y **aplanados sobre blanco** por la
    trampa de arriba.
  - **En el Golf, sólo Lisoft** (pedido del autor; Ferant no está ahí): 6 lonas sobre la
    media sombra, mirando hacia adentro —dos en la pared oeste de General, dos en la este,
    y dos en la pista electrónica (fondo y derecha)— y un panel cuadrado a cada costado del
    escenario. Van medio metro hacia adentro de la valla para no pegarse a la tela. En la
    pared oeste se esquivan la barra (y≈305 del mapa) y los baños de adentro (y≈432): la
    primera versión quedaba escondida detrás de la barra.

### Croquis 3D de Canelones: "Baile en la carpa" como decorado del motor (sin migración)

Tercer predio (`src/croquis/carpa.ts`, para `odisea-navidad-canelones`). La escena no es de
piezas: es la que se hizo en conjunto con la organización (`baile-en-la-carpa.vercel.app`),
copiada casi tal cual en **`src/croquis/carpa/escena.ts`** (`// @ts-nocheck`, JS original).
Se le sacó su motor propio (cámara, cielo, horas, OrbitControls, postproceso) y se le agregó
`crearEscenaCarpa()` al final. **Para actualizarla**: volver a copiar desde el HTML publicado
las funciones de base (de `azar` a `crearAutos`) y la escena (de `// ===== escena =====` hasta
el `return` de `crear()`), y dejar ese `return` como `{ grupo: raiz, vistas, tic, deco: DECO }`.

- **`Predio.decorado`** (nuevo, en `tipos.ts`): una función que devuelve `{ grupo, noche(n),
  tic(t, dt, noche), deco }`. Con decorado, el motor **no dibuja** su pasto, sus árboles ni
  el tinte/borde/cartel de las zonas (la escena trae los suyos); agrega el grupo, llama a
  `noche()` al cambiar la hora (día 0, atardecer 0,3, noche 1) y a `tic()` en cada cuadro.
  El brillo del postproceso va al 45% (`brillo` en `crearPostproceso`): la escena trae luces
  fuertes y con el brillo de siempre se quemaba de cerca.
- **Para caminar**, `carpa.ts` define lo que la escena no sabe: **zonas** (Llegada, General,
  Sector +21, Tarima +21 a 1,42 m, Backstage a 1,4 m; las entradas `general`, `+21` y
  `backstage`), **vallas invisibles** (perímetro con los dos accesos, pórtico +21, pared del
  DJ, bordes de las tarimas con el hueco de cada escalera), **`solidos`** (cajas sin dibujo:
  barras, baños, ropería, cabina, generador, árbol) y **`rampas`** (escaleras sin dibujo, las
  tres suben hacia el sur desde la franja +21). Los adornos de la escena (`deco`: Papá Noel,
  trineo, muñecos…) también frenan. `inicio` admite `giro` (grados; acá -90, mirando a la carpa).
- La gente de la escena es la suya (low-poly, animada por `tic`): las zonas van con `gente: 0`,
  así que no hay personajes de Mixamo alrededor. El propio sí (jugador.ts).
- Verificado caminando: sube a las dos tarimas por sus escaleras, la baranda +21 y la cabina
  frenan, se sale por el acceso a la Llegada y el perímetro frena.

### HUD del mapa en el celular: modo compacto (sin migración)

Pedido del autor: en el celular el HUD de los tres mapas tapaba la pantalla. `CroquisVisor`
tiene `compacto` (`(max-width: 639px), (max-height: 500px)`: teléfono parado o acostado):

- Encabezado: título `text-base`, cartel de demo chico, sin subtítulo, botones de 36 px y la
  música (`MusicaSoundcloud` con `chico`) sin el cartel de qué suena (pisaba el título).
- Vistas: descripción en 2 renglones (1 acostado), botones más bajos en una sola fila con
  scroll, las horas sólo con ícono y sin la nota del pie.
- Caminando: arriba, debajo del encabezado, **Salir · sector** y abajo la **compra de la zona**
  (sin "Comprar entradas" del encabezado); abajo sólo la palanca (96 px), "Correr" (64 px) y
  las cuatro acciones con ícono solo (44 px). En pantallas grandes, todo como antes.
- "Girá el celular": ya no es una franja en el medio. Es un cartelito arriba con cruz, que se va
  solo a los 6 s (vuelve a aparecer al entrar de nuevo a caminar).

### El brillo de las luces y la luz de ambiente (`postproceso.ts`, sin archivos)

Primer paso para que los predios se vean mejor, sin bajar nada:

- **Luz de ambiente con reflejos** (`RoomEnvironment` de three → PMREM, una vez al abrir):
  los materiales PBR —ropa, piel, truss, pantallas— dejaron de verse planos. Va también en
  el celular (se arma una vez). Su intensidad sigue la hora (0,45 de día, 0,2 al atardecer,
  0,05 de noche): con más, la noche se veía gris y las gradas de la Plaza casi blancas.
- **Brillo de las luces (bloom)**, **sólo en escritorio**: `EffectComposer` + `UnrealBloomPass`
  a media resolución + `OutputPass` (que aplica el ACES y el sRGB que antes aplicaba el
  render directo). Fuerza y umbral por hora (de día casi nada; de noche 0,55 con umbral 0,9).
  En el celular sería una pasada más por cuadro: no va.
- **Los carteles van en gris 0xe6e6e6 y no en blanco pleno**: con el brillo, el texto blanco
  pasaba el umbral y se veían manchas en vez de letras.
- **Ojo al probar con Vite**: la recarga en caliente del motor deja dos copias y
  `__croquis` apunta a la nueva; hay que recargar la página entera.

### Cielos de foto y texturas reales (Poly Haven, CC0)

Segundo paso de gráficos, con permiso del autor para bajar 6 archivos de Poly Haven
(polyhaven.com, CC0). Lo que va al repo pesa ~165 KB (`public/croquis/cielos/` y
`public/croquis/texturas/`; detalle en `public/croquis/LEEME-cielos-texturas.txt`).

- **Cielos** (día, atardecer, noche con estrellas): `.hdr` de 1k pasados a imagen común con
  `scripts/cielo-hdr-a-webp.mjs` (lector RGBE propio, exposición a mano, curva ACES, WebP de
  1024×512, 9-23 KB). Van en el domo (`ponerCielo` en el motor): **el degradé de antes queda
  mientras cargan** o si no cargan. El domo se gira (`uSol`) para que el sol de la foto
  coincida con la luz del sol de la escena. **La luz de ambiente sale de la foto** del cielo
  (`post.ponerCielo` → PMREM una vez por cielo); como es más tenue que la genérica, tiene su
  propia tabla de intensidades (1,1 / 0,7 / 0,3). La niebla tomó el color del horizonte de
  cada foto.
- **Texturas** (WebP 512, en `textura()` / `conFoto()` del motor, con caché por archivo):
  ladrillo en la fachada de la Plaza (dibujado de fondo en su lienzo, debajo de los arcos y
  las ventanas que se prenden de noche), en las torres, las almenas y el muro del ruedo (este
  último teñido de rojo); revoque en las gradas y la galería; **arena en el ruedo** (un
  círculo nuevo debajo de la fiesta).
  > **La arena y el revoque de Poly Haven son casi lisos** (el detalle está en los mapas de
  > relieve, que no se bajaron): se les subió el contraste ×7 y ×4 al convertirlos.
  > **Trampa:** la fachada pide la imagen del ladrillo cuando ya la había pedido el muro; el
  > aviso de "cargó" se perdía y la fachada quedaba beige. `textura()` guarda una lista de
  > espera por archivo.
- **Se pasó la Plaza a ladrillo** (era beige liso) sin una foto actual de la fachada
  restaurada: si no se parece, el color se ajusta en `texturasFachada` y en `conFoto`.
- Probado en navegador: Plaza de día (vista general y Llegada) y Golf al atardecer
  caminando. **No probado en un celular real** (las texturas son 165 KB más y la luz de
  ambiente se arma una vez por hora).
- **No está a escala** (ruedo de ~52 m). Las formas salen de una foto aérea de la plaza
  remodelada y de cuadros de los videos de julio (en Drive, sólo miniaturas: los videos
  pesan 130-740 MB).
- **La gente frena al caminar**: con 28 por cada 100 m² no se podía cruzar el ruedo. Queda en
  14, como en el Golf.
- Probado en navegador con datos de prueba: vistas de día y de noche, escritorio y 375 px;
  caminar del ingreso a la escalera; la altura medida al subir (a mitad 1,1 m, arriba 2,5 m,
  en el VIP 2,6 m con la zona "vip"); la compra del VIP +30 (ya no se abre sola: ver arriba); y la
  vista desde el VIP. **No se probó en un celular real.**

### Eventos "próximamente": flyer borroso + contador (v49)

Un evento con **`events.reveal_at`** en el futuro se muestra como teaser hasta esa hora: en la
home, una tarjeta con el flyer borroso, un candado y "Próximamente", el nombre, la fecha y el
lugar a la vista, y un contador ("Se revela en: días / hs / min / seg"). Sin link, sin compra.
Al llegar a cero **se desbloquea sola** (flyer, descripción y venta), sin recargar.

- **Se carga en el formulario del evento**: "Revelar el evento el…" (fecha y hora). Vacío =
  evento normal. El evento tiene que estar `activo` y con su cuenta de cobro como siempre; las
  entradas se pueden cargar antes o después. Sin v49 corrida, un evento normal se guarda igual
  (el campo sólo viaja si hay fecha o se borra una).
- **`src/lib/proximamente.ts`**: `esProximamente(revealAt, ahora)` y `useAhora(fechas)`, que se
  refresca **justo en el momento del desbloqueo** con un `setTimeout` al próximo `revealAt` (no
  hay un reloj latiendo). `ContadorReveal` es el reloj visible (late cada segundo).
- **Qué NO se muestra de un teaser**: descripción (suele traer el line-up), etiqueta destacada,
  promos, stock, Instagram, botón de compra, ni se cuenta como "agotado" aunque aún no tenga
  entradas (`eventoAgotado` lo excluye). Tampoco entra al selector de "Compra directa" ni a las
  promos activas/destacadas de la home (`ofertasDe`).
- **Borroso de verdad**: la tarjeta pide el flyer a 48 px de ancho (`imagenRedimensionada`) y lo
  desenfoca por CSS, así el navegador **no descarga el flyer real** y no se puede "des-borronear".
  Límite: la URL del flyer sigue viajando en los datos del evento (API pública), así que alguien
  técnico puede encontrarla. Es un teaser, no un secreto.
- **Páginas horneadas**: `vite/paginasEvento.ts` y el JSON-LD de la home (`bakeEventos`) **saltean**
  los teasers; si no, el preview de WhatsApp y Google mostrarían el flyer real. Consecuencia: tras
  el desbloqueo hay que tocar **"Actualizar páginas"** (Deploy Hook) para que el preview de
  WhatsApp aparezca; la página de React funciona al instante.
- **`/evento/<slug>` de un teaser** muestra la versión teaser (flyer borroso, contador, "Ver todas
  las fechas") y no dispara `ViewContent` al píxel.
- **Fiestas de varios días**: la tarjeta es teaser sólo si TODOS los días siguen sin revelar; el día
  destino prefiere uno ya revelado. No se cargan desde `FiestaFormModal` (se edita cada día).
- Verificado en navegador con datos de prueba: tarjeta, desbloqueo automático a la hora (cierre a
  25 s) y la página directa. **No se vio el panel con sesión real.**

### Eventos cancelados y devoluciones (v50)

Caso real: se canceló **Falsa Boda** (05/12/2026) y en Entregas el staff dejó de ver los
pedidos "por confirmar" y "por enviar" de ese evento; sólo quedaban las enviadas. **No hay
nada en el código que esconda ventas por el estado del evento** (la lista no mira
`events.status`) **ni nada en la base que las borre solo** (la FK es `restrict` y el evento
seguía existiendo, en "finalizado"). Lo único que borra ventas es el staff, de a una o con
"Seleccionar → Borrar". Hay que confirmarlo en la base (consulta abajo) antes de dar por
perdidos los datos; si se borraron, sólo vuelven de un backup de Supabase.

- **Estado de evento `cancelado`** (y `events.cancelled_at`, que pone un trigger). Se elige
  en el formulario del evento ("Cancelado", con un aviso en rojo). **Sale de la home, de los
  selectores y del sitemap** como "finalizado" (`fueraDeVenta` en `src/lib/eventoEstado.ts`),
  pero la página del evento sigue: sello **CANCELADO** sobre el flyer y "Si compraste una
  entrada, te vamos a escribir para devolverte el dinero" en vez de la compra.
- **Las ventas de un evento cancelado no se pueden borrar**: un trigger en la base
  (`ticket_deliveries_no_borrar_cancelado`) y, en el panel, el botón de borrar y
  "Seleccionar → Borrar" las saltean con un aviso. Son la lista de a quién devolverle.
- **Estado de venta `devuelto`**, con `refunded_at`, `refund_amount` (por defecto el total),
  `refund_note` (cómo se devolvió) y `refund_from` (de qué estado venía, para deshacer). Un
  trigger sella todo al pasar a devuelto y lo limpia al salir. **Sirve para cualquier
  devolución**, no sólo de eventos cancelados. No cuenta como venta en ningún lado: la
  recaudación, el Excel, la Historia, "ya compró" y los cupos miran sólo `pending` y `sent`.
- **Panel → Entregas, con un evento cancelado elegido**:
  - Aviso rojo arriba: cuántas ventas y cuánta plata **a devolver** (y cuántas por
    confirmar, por enviar y enviadas), y cuántas **devueltas**.
  - En cada venta, en vez de confirmar o enviar, **"Devolver"**: abre `DevolucionModal`, con
    un botón de WhatsApp que **le pide al cliente los datos de su cuenta**, el monto y una
    nota. "Ya la devolví" la pasa a **Devueltas**, y ahí aparece "Avisarle que ya se
    devolvió" por WhatsApp. El panel **no transfiere nada**: sólo anota lo hecho en el banco.
  - Pestaña **Devueltas** (siempre con un evento cancelado elegido, y en los demás si hay
    alguna), con fecha, monto y nota de cada devolución, y un botón para deshacerla.
  - Las "por confirmar" son pedidos de la web: **puede que esa persona no haya transferido**;
    el aviso lo recuerda (fijarse el comprobante antes de devolver).
- **El cliente** ve en "Mi pedido" "Este evento se canceló…" o "Te devolvimos el dinero…" en
  vez de los tres pasos, y en "Mis pedidos" la etiqueta "Evento cancelado" o "Dinero
  devuelto".
- Mensajes de WhatsApp en `src/lib/devolucionMessage.ts` (mismas reglas: sin emojis y que no
  suene a IA). **El texto lo tiene que validar el autor.**
- Probado: la migración en un Postgres temporal (pglite, 18 chequeos: corre dos veces,
  cancelado y `cancelled_at`, no deja borrar ventas de un cancelado y sí de otros, devuelto
  con y sin monto, deshacer, descancelar) y en navegador la página de un evento cancelado y
  el modal de devolución. **No probado con el panel logueado.**

Para ver qué quedó en la base de Falsa Boda (SQL Editor, no cambia nada):

    select status, count(*), sum(value)
    from public.ticket_deliveries
    where event_id = (select id from public.events where slug = 'falsa-boda')
    group by status;

> **Resultado en la base (03/12/2026):** 2 por enviar ($2.200) y 11 enviadas ($19.200);
> ninguna por confirmar. Las por enviar estaban; no se sabe si hubo por confirmar que se
> borraron antes de v50.

**v51 — Comprobante de la devolución.** En el modal de "Devolver" se adjunta la captura o
el PDF de la transferencia que se le hizo al cliente (Ctrl+V, arrastrar o elegir, con el
mismo `CampoComprobante` de Cargar ventas, que ahora acepta `etiqueta` y `ayuda`). Va en
`ticket_deliveries.refund_receipt_path`, en el bucket privado `comprobantes` (URL firmada
de 5 min).

- **Columna aparte y no una fila de `delivery_receipts`** (v45): ésos son los pagos que
  ENTRARON, y la plata que salió no se puede mezclar con lo cobrado.
- En **Devueltas**, cada venta dice "Ver comprobante" o, en ámbar, "Falta el comprobante".
  Las dos abren la misma devolución, ya cargada, para verlo, agregarlo, cambiarlo o
  corregir el monto y la nota (botón "Guardar", sin cambiar el estado).
- **Deshacer la devolución NO borra el comprobante** (el trigger de v50 no toca esta
  columna): es la prueba de una transferencia real. Si se vuelve a devolver, sigue ahí.
- Se sube al elegirlo. Lo subido que no se guarda se borra al cerrar; el que se reemplaza o
  se quita se borra **después** de guardar, para no perder la prueba si el guardado falla.
  Borrar la venta borra también este archivo.
- **Sin v51 corrida**, una devolución sin comprobante se guarda igual (la columna sólo viaja
  si se tocó); con comprobante, el error dice que falta la migración.
- Probado: la migración en pglite (5 chequeos: dos corridas, guardar, cambiar, deshacer no
  lo borra) y el modal en navegador con Storage simulado (pegar, reemplazar, cancelar,
  quitar). **No probado con el panel logueado ni subiendo a Storage de verdad.**

**v52 — Roles de verdad (operador = admin, moderador nuevo) y la caja: gastos y transferencias.**
Pedido del autor: que los roles existan bien, y llevar en el panel los gastos de la web y lo
que se le va transfiriendo a **Martín Larrama** (el administrador, que recibe todo lo
recaudado) o a terceros.

    is_admin()           → admin                                → roles y bajas de usuarios
    is_direccion()       → admin, operador              ← NUEVA → cuentas, tema, comisión, borrados, Deploy Hook
    is_staff()           → admin, operador                      → la plata: Entregas, Historia, Gastos, Transferencias
    is_manager()         → admin, operador, moderador           → contenido del sitio
    is_birthday_staff()  → admin, operador, moderador, cumples  → Cumpleaños

- **Operador = admin, menos una cosa**: cambiar roles y dar de baja usuarios (lo sigue
  decidiendo la cuenta única de v6). Todo lo que en v13/v19/v22/v25 era `is_admin()` —cuentas
  de cobro, ajustes del sitio, Deploy Hook, borrar eventos y catálogos, borrar flyers y el
  candado de la cuenta de cobro de un evento— pasa a `is_direccion()`. En el front,
  `operador: TODOS.filter((p) => p !== "usuarios:editar")`.
- **Moderador (rol nuevo)**: eventos, entradas, promos, banners, galería, votación, cartel y
  cumpleaños. **No ve plata**: ni Entregas, ni Historia, ni Gastos, ni Transferencias, ni
  Cuentas, ni Usuarios (la lista trae lo que gastó cada uno); en Inicio no ve los números de
  usuarios ni las ventas de la semana. Tampoco borra eventos/catálogos ni cambia la cuenta de
  un evento ya creado (sí la elige al crearlo). Se asigna desde Usuarios con la cuenta admin.
  > **Ojo:** puede LEER `profiles` por la política de cumpleaños de v20
  > (`profiles_select_birthday_staff`, la necesita el buscador de usuarios de esa pestaña).
  > El panel no se la muestra, pero el dato le llega, igual que al rol `cumples`.
- **`is_direccion()` e `is_staff()` dan hoy el mismo conjunto** y son dos funciones por lo
  mismo que v22 separó `is_manager()`: "toca la configuración del negocio" contra "ve la plata".
- **La caja: tabla `cash_movements`** (sólo `is_staff()`): cada fila es un `gasto` o una
  `transferencia`, con fecha, monto > 0, moneda, cuenta de la que salió (opcional), evento
  (opcional), concepto, comprobante (bucket privado `comprobantes`, como los pagos) y notas.
  Gasto lleva categoría (texto libre; el panel sugiere Anuncios, Hosting y dominio…);
  transferencia lleva `recipient_kind` (`administrador` | `tercero`) y `recipient`, que la
  base exige. **Una tabla y no dos**: tienen los mismos campos salvo esos y el saldo los resta
  juntos.
- **Pestañas Transferencias y Gastos** (`CajaAdmin` con `tipo`, `MovimientoModal`). Arriba de
  las dos, el **saldo**: cobrado (ventas `pending`/`sent` y también las `devuelto`, que
  entraron) − devuelto (`refund_amount`) − gastos − transferido = **queda en las cuentas**.
  Transferencias suma "a quién se transfirió" (el administrador primero; los terceros se
  juntan sin tildes ni mayúsculas) y **por cuenta** (una venta entra en la cuenta de su
  evento; un gasto o transferencia sale de la que se eligió). Gastos suma por categoría.
  Buscador, filtro por mes, CSV de lo filtrado, editar y borrar (borra también el
  comprobante). El comprobante funciona como en Devolver (v51). Nunca suma pesos con dólares.
  Cuentas en `src/lib/cajaCalculo.ts`, probadas con `scripts/probar-caja.mjs` (20 chequeos).
- Probado: la migración en pglite con los cinco roles (20 chequeos: dos corridas, funciones
  por rol, el moderador no ve ni carga la caja ni cambia la cuenta de un evento, el operador
  crea cuentas de cobro, transferencia sin destinatario y monto 0 rechazados) y las pestañas
  en navegador con Supabase simulado (cargar una transferencia a un tercero con comprobante
  pegado, cancelar borra lo subido, borrar un gasto). **No probado con el panel logueado.**

**v53 — "Orden no enviada" y mail para recuperar el carrito.** Mucha gente arma el pedido,
toca "Enviar por WhatsApp" (ahí nace el `por_confirmar`, v40) y nunca manda el mensaje ni el
comprobante. Antes se borraban. Ahora:

> **⚠ PENDIENTE (para Gabriel) — cargar en Vercel las variables del mail.** La migración v53
> **ya se corrió en Supabase** (Odisea Web, 11/12/2026, verificada). Falta, en el proyecto de
> Vercel → **Settings → Environment Variables**, tildando **Production y Preview**:
>
> - `RESEND_API_KEY` = la API key de Resend (panel de Resend → API Keys). Es secreta.
> - `MAIL_RECUPERO_FROM` = `ODÍSEA <hola@odiseaoficial.com>` (el dominio `odiseaoficial.com`
>   ya está verificado en Resend; más adelante conviene pasarlo a un subdominio, ver abajo).
> - Opcional: `MAIL_RECUPERO_REPLY_TO` = a dónde llegan las respuestas
>   (ej. `odiseaoficialcolonia@gmail.com`).
>
> Después, **volver a desplegar** (Deployments → Redeploy) para que la función las tome.
> **Sin esto la web anda igual**: la pestaña "No enviadas" y mover pedidos funcionan; lo único
> que falla es el botón "Mandar mail", que avisa "Falta configurar RESEND_API_KEY y
> MAIL_RECUPERO_FROM". Cuando esté cargado, borrar este aviso.

- **Estado `no_enviada`** ("Orden no enviada", pestaña **No enviadas** en Entregas, al lado
  de Por confirmar). **Se pasa A MANO** (decisión del autor): en Por confirmar,
  Seleccionar → "A no enviadas". Se vuelve con "Por confirmar" desde la barra. Sigue sin ser
  una venta (no suma, no gasta cupo) y el trigger de v40 lo trata como sin confirmar: no se
  puede marcar enviado; "Confirmar pago" y Cargar ventas (pegando el mensaje con su número)
  lo pasan a Por enviar como siempre. El cliente lo ve como "Pago por confirmar".
- **Mandar mail**: en No enviadas, Seleccionar → Todas → "Mandar mail" abre
  `MailRecuperoModal`: asunto + HTML (editar, **cargar un .html** o volver a la de fábrica),
  vista previa en un iframe `sandbox` con los datos del primero, **"Mandarme una prueba"**
  (al email de la cuenta, con `[PRUEBA]`) y "Mandar a N". Variables: `{{nombre}}` (primer
  nombre), `{{evento}}`, `{{fecha}}`, `{{link}}` (la página del evento) y `{{pedido}}`. La
  plantilla se guarda en `admin_settings` (`mail_recupero_carrito`), compartida por el staff.
- **No se manda dos veces**: `recovery_sent_at` y `recovery_count` en la venta; los que ya
  recibieron uno se saltean salvo que se tilde incluirlos. Cada fila dice "Mail enviado hace
  X" o "Sin mail todavía". **Los que volvieron a pedir solos** (misma persona por email o
  teléfono con otro pedido del mismo evento que no es no_enviada) llevan "Volvió a pedir" y
  no reciben mail (`volvieronAPedir` en `src/lib/mailRecupero.ts`).
- **El envío es una función de Vercel, `api/recuperar-carritos.js`**, porque la API key de
  Resend no puede estar en el navegador. **No usa service role**: pide todo a Supabase con
  el token del staff que tocó el botón, así que la RLS (`is_staff()`) decide; los emails y
  nombres salen de la base, el panel sólo manda ids. Usa la API batch de Resend (lotes de
  100, con pausa entre lotes) y al final llama a `marcar_recupero_enviado(ids)` (security
  invoker) sólo con los que Resend aceptó. El armado (`api/_recupero.js`) es **el mismo
  archivo** para el servidor y la vista previa del panel; escapa los valores para HTML.
- **Variables de entorno en Vercel** (las pone el autor): `RESEND_API_KEY` y
  `MAIL_RECUPERO_FROM` (ej. `ODÍSEA <hola@novedades.odiseaoficial.com>`, dominio verificado
  en Resend), opcional `MAIL_RECUPERO_REPLY_TO`. Las de Supabase son las `VITE_` de siempre.
  > **Conviene un subdominio para lo masivo** (`novedades.`): si una campaña junta reportes
  > de spam, la reputación cae en ese subdominio y no en el de `no-reply@`, que manda los
  > mails de confirmación de cuenta.
- **En local (`npm run dev`) `/api` no existe**: el modal avisa que el envío sólo anda en
  Vercel. Se puede probar en una preview de Vercel.
- Probado: `scripts/probar-recupero.mjs` (26 chequeos con Supabase y Resend simulados:
  armado y escape, sólo no_enviada con mail válido, prueba al propio email, Resend caído no
  marca nada, no-staff 403, lotes de 100) y la migración en pglite (10 chequeos: dos
  corridas, no pasa a enviada sin confirmar, RLS en el marcado, anon no puede).
  **No probado en navegador ni contra Resend/Supabase reales** (faltaba el `.env`).

**v54 — Campañas de mail a registrados y compradores, con baja.** Segunda parte del
mailing (la primera es v53). Pestaña **Mails** del panel (admin y operador, `is_staff()`:
la audiencia son los compradores, así que es el mismo corte que la plata).

> **v54 ya corrida en Supabase** (Odisea Web, 11/12/2026, verificada: al correrla le
> llegaba a 2.335 registrados, 404 compradores y 2.562 entre los dos). Para mandar hacen falta las mismas
> variables de Vercel que v53 (`RESEND_API_KEY` y remitente). Opcional:
> `MAIL_CAMPANA_FROM` / `MAIL_CAMPANA_REPLY_TO` para que las campañas salgan de otra
> dirección que el recupero; si no están, usan las de `MAIL_RECUPERO_*`.

- **A quién** (se elige en "Nueva campaña", y la base cuenta cuántos antes de mandar):
  **todos los registrados**, **los que compraron** (ventas confirmadas, `pending`/`sent`;
  de los eventos que se tilden o de cualquiera) o **registrados y compradores**. Un mail
  por email (sin repetir aunque esté en las dos listas; el nombre del perfil gana).
  **La lista la arma la base** (`_candidatos_campana`): el panel nunca baja los emails.
- **Qué**: asunto + HTML, igual que el recupero: editar, **cargar un .html**, de fábrica,
  guardar plantilla (`admin_settings` → `mail_campana_plantilla`), vista previa en un
  iframe `sandbox` y **"Mandarme una prueba"**. Variables: `{{nombre}}` y `{{baja}}`. Los
  links a fechas se escriben en el HTML.
- **La baja es obligatoria** (Ley 18.331, art. 21): si el HTML no tiene `{{baja}}`, se le
  agrega un pie con el link (`conBaja` en `api/_campana.js`). Además cada mail lleva
  `List-Unsubscribe` + `List-Unsubscribe-Post` (el botón "Anular suscripción" de Gmail y
  Yahoo, que lo exigen a quien manda mucho).
  - **El link funciona sin sesión** (un comprador puede no tener cuenta): `/baja?e=…&t=…`,
    con el email en base64url y una **firma HMAC** que valida la base (`dar_de_baja`). La
    clave vive en `mail_secreto`, que nadie puede leer, ni el staff. Sin la firma no se
    puede dar de baja a otro.
  - **La página pide confirmar con un botón**: los antivirus de los correos abren solos los
    links, y un GET que diera de baja daría de baja a gente que no tocó nada. Por lo mismo
    `api/baja.js` sólo da de baja por **POST** (el de un click); por GET redirige a la página.
  - `/baja` está fuera del píxel (`RUTAS_SIN_PIXEL`, la URL lleva el email) y de los
    buscadores.
  - El staff puede **anotar una baja** pedida por WhatsApp y **sacar** una. El mail de
    recupero del carrito (v53) **también respeta las bajas**.
- **De a partes y sin repetir**: `api/campana.js` manda tandas de 100 por ~40 s y contesta
  si quedó gente; el panel la vuelve a llamar con el avance a la vista. Cada tanda se anota
  en `mail_campana_envios` apenas Resend la acepta, y `proximos_de_campana` excluye a los
  anotados. **Si se corta, la campaña queda "incompleta" con un botón "Seguir"** que no le
  repite a nadie. Si Resend aceptó una tanda pero no se pudo anotar, frena (seguir la
  repetiría).
- Sin service role, como v53: todo con el token del staff.
- **Política de Privacidad**: suma los mails de novedades con su baja y a Resend como
  encargado (`LEGAL_LAST_UPDATED` 11/12/2026). **Conviene que la revise quien corresponda.**
- **Lo que NO hace (todavía)**: filtrar por departamento o ciudad, programar un envío, ver
  aperturas y clicks (Resend los tiene en su panel si se prenden los webhooks), ni pedir el
  consentimiento con una casilla en el registro.
- Probado: la migración en pglite (25 chequeos: dos corridas, audiencias, sin repetir,
  firma, anon y usuario común sin acceso, el staff no lee la clave),
  `scripts/probar-campanas.mjs` (27 chequeos con Supabase y Resend simulados: tandas,
  cortes, prueba, baja por GET/POST), `probar-recupero.mjs` con las bajas, y en navegador
  la página `/baja` (375 px) y la pestaña y el modal con datos simulados. **No probado
  contra Supabase ni Resend reales.**

**v55 — Carritos abandonados: nombre claro, botones por pedido, volver de Por enviar y
campaña.** Pedido del autor: "No enviadas" no se entendía y desde Por enviar no se podía
volver atrás.

> **v55 ya corrida en Supabase** (Odisea Web, 11/12/2026, verificada).

- **"Orden no enviada" pasa a llamarse "Carrito abandonado"** en todo el panel (pestaña
  **Carritos abandonados**). Por dentro el estado sigue siendo `no_enviada` (v53): renombrar
  el valor tocaba la base, los filtros y los pedidos ya cargados para nada. El cliente sigue
  viendo "Pago por confirmar".
- **Se pasa A MANO, también desde la fila**: en Por confirmar cada pedido tiene
  **"Abandonado"** (además de Seleccionar → "A carritos abandonados"). **No hay corte
  automático por horas** (decisión del autor: quién abandonó lo deciden ellos).
- **La pestaña explica qué es y qué hacer** (cuadro arriba: mandar el mail, si pagan
  confirmar como siempre, si no vuelven borrar). Cada carrito tiene **Mail** (manda el de
  recupero sólo a ese) y **volver a Por confirmar**.
- **Volver de Por enviar a Por confirmar**: botón ↶ en cada venta de Por enviar y
  Seleccionar → "A Por confirmar", con confirmación. La v55 cambia el trigger de estados:
  al volver se borra `confirmed_at`, así deja de contar como venta (recaudación, cupos,
  stock). **El comprobante no se borra.** De Enviadas no se vuelve desde el panel.
- **Audiencia "Carritos abandonados" en Campañas** (pestaña Mails): los pedidos en
  `no_enviada` de los eventos elegidos. Cada mail sale con los datos de SU pedido
  (`{{evento}}`, `{{fecha}}`, `{{link}}` a la página del evento, `{{pedido}}`; con dos
  carritos, el más nuevo) y la plantilla de fábrica es la de "seguí con tu compra". Se
  saltea a quien ya compró para ese evento y, salvo que se tilde, a quien ya recibió un
  mail de recupero. **Al mandar, el pedido queda marcado como "mail enviado"** (el mismo
  registro de v53), así la pestaña y la campaña no se repiten entre sí.
- La v55 **borra y vuelve a crear** `_candidatos_campana`, `contar_audiencia` y
  `proximos_de_campana` (cambian las columnas que devuelven) y reescribe
  `anotar_envios_campana`. Requiere v53 y v54.
- Probado: v55 en pglite sobre v53+v54 (12 chequeos: audiencia de carritos, ya compró,
  ya avisados, el más nuevo, marca el recupero, volver borra `confirmed_at` y sigue sin
  poder pasar a enviada), `probar-campanas.mjs` (+3 de las variables de carrito) y en
  navegador con el panel logueado contra la base real, sólo mirando: botones "Abandonado"
  y ↶, la pestaña con su explicación y la opción nueva en Nueva campaña. **No se mandó
  ningún mail ni se movió ningún pedido real.**

**v60 — El carrito abandonado vuelve con el link del mail, y la pestaña separada en tres.**
Pedido del autor: al mandar el mail, "Seleccionar → Todas" tomaba también a los que ya lo
habían recibido, y el que tocaba el link tenía que armar el pedido de nuevo.

> **v60 ya corrida en Supabase** (18/12/2026). Sin ella el link igual traería el carrito;
> lo que no pasaría es que el pedido vuelva solo a Por confirmar.

- **Tres grupos en Carritos abandonados**: **Sin mail todavía**, **Ya les mandamos**
  (`recovery_sent_at`) y **Volvieron a pedir** (`volvieronAPedir`). Arranca en "Sin mail
  todavía". Como la selección sólo toma lo que está a la vista, "Todas" ya no agarra a los
  que recibieron el mail. Los contadores respetan búsqueda y filtros.
- **El link del mail trae el carrito**: `/evento/<slug>?pedido=K7Q2XM&carrito=<tipo>:2,<tipo>:1`
  (`linkDePedido` y `carritoParaUrl` en `api/_recupero.js`). Vale para el mail de la pestaña
  (`api/recuperar-carritos.js`) y para la campaña a carritos (`api/campana.js` lee las líneas de
  cada pedido con el token del staff; si falla, el link es el de la página). **Sólo viajan
  ids de tipo de entrada y cantidades, ningún dato de la persona**: nombre, mail y teléfono
  se completan de nuevo (o salen del perfil si entra con su cuenta).
- **La página del evento lo lee** (`src/lib/recuperarCarrito.ts` → prop `recuperado` de
  `CompraEntradas`): arranca con esas cantidades, con un aviso "Retomamos tu pedido #…" y
  **con el mismo número de pedido**. Lo que hoy no está a la venta (cambio de lote,
  agotado) no se pone y el aviso lo dice.
- **v60**: `crear_pedido_web` ahora también reemplaza un pedido `no_enviada` del mismo
  teléfono y lo **vuelve a Por confirmar**: una sola fila, sin duplicado. Conserva el
  "Mail enviado". Con otro teléfono, o ya confirmado, no toca nada (como antes).
- El texto de la plantilla de fábrica dice que el pedido "ya está armado". **Si en el panel
  se guardó una plantilla propia, ésa manda**: `{{link}}` igual lleva el carrito.
- Probado: v60 en pglite (10 chequeos: dos corridas, vuelve a por confirmar, reemplaza
  líneas y total, no duplica, conserva el mail, otro teléfono y confirmado no se tocan,
  precio validado), `scripts/probar-recuperar-carrito.mjs` (17: armado y lectura del link,
  sin datos personales, lote que ya no se vende, valores raros), `probar-recupero` y
  `probar-campanas` al día, y en navegador la página real de Nacho fest con el link
  (cantidades, aviso, total) y el envío con la red interceptada (sale con el mismo número),
  más la pestaña con datos simulados (los tres grupos, "Todas" toma sólo los del grupo).
  **No probado: un mail real ni la v60 contra la base real.**

**v56 — La base de compradores por ciudad y el evento que promociona cada campaña.**
Pedido del autor: mandarle a la gente de cada ciudad el mail de la fecha de esa ciudad,
eligiendo en el panel qué evento va a qué grupo, con los mails mal escritos corregidos.

> **v56 ya corrida en Supabase** (Odisea Web, 14/12/2026). Para MANDAR hacen falta las
> variables de Vercel de v53 (`RESEND_API_KEY` y remitente).

- **Tabla `mail_contactos`** (`is_staff()`): un contacto por email, con `lugares` (las
  hojas de la planilla donde compró) y cuántas compras tiene. Se importa desde la pestaña
  Mails → **"Importar planilla"** (el .xlsx "Base de datos ODISEA", una hoja por lugar, con
  las columnas Email y Nombre Completo). Antes de subir muestra cuántos hay por lugar, **qué
  mails se corrigieron** y cuáles se descartan. **Importar otra vez SUMA** (junta lugares, se
  queda con más compras): la misma planilla dos veces no cambia nada.
  (`importar_mail_contactos`, de a 1000; `lugares_mail_contactos` cuenta por lugar sin las bajas.)
- **El corrector** (`src/lib/mailContactos.ts`, probado con `scripts/probar-mail-contactos.mjs`
  contra la base real: 12.711 contactos, 89 corregidos, 577 descartados): dominios mal
  escritos de **Gmail, Hotmail, Outlook, Yahoo e iCloud** (`gamil.com`, `gmail.con`,
  `gmail.com.uy`, `hormail.com`…), tildes en la dirección (ningún proveedor las acepta), la
  "@" que falta ("juangmail.com") o sobra. **Otros dominios no se tocan**: pueden ser reales
  (`adinet.com.uy`, `hotmail.com.uy`, una facultad). Los descartados son nombres o códigos
  escritos en la columna Email.
- **Audiencia "Base de compradores (por ciudad)"** en Nueva campaña, con las ciudades a
  tildar (vacío = toda la base). Quien compró en dos ciudades recibe un solo mail. Respeta las
  bajas de v54.
- **"Evento que se promociona"** (en todas las audiencias menos carritos, que ya llevan el
  de su pedido): se guarda en la audiencia (`promociona`) y cada mail lleva `{{evento}}`,
  `{{fecha}}`, `{{link}}` (su página) y **`{{faltan}}`** ("Faltan 10 días" / "Falta 1 día" /
  "Es hoy"), calculado **el día que sale el mail** en hora de Uruguay (`faltanPara`,
  `hoyUruguay` en `api/_campana.js`). Si la plantilla usa esas variables y no hay evento
  elegido, no deja mandar.
- **Plantillas listas** (`PLANTILLAS_LISTAS` en `src/lib/campanas.ts`): los HTML de
  `public/mails/plantillas/` (Navidad Colonia y Navidad en el Golf, los del diseñador con
  sus marcadores pasados a `{{faltan}}`, `{{link}}`, `{{baja}}`). Elegir una **elige sola el
  evento** por su slug. Las imágenes van en `public/mails/`: **hasta que se publiquen, la
  vista previa las muestra rotas**. Para agregar una: el .html en esa carpeta y una línea en
  la lista.
- Probado: v56 en pglite (22 chequeos: dos corridas, reimportar suma, por lugar, sin
  repetir, bajas, las audiencias de antes iguales, RLS de staff/no staff/anon),
  `probar-campanas.mjs` (+10: cuenta regresiva, evento en cada mail, evento inexistente no
  manda, prueba con evento) y en navegador con una página de prueba sin sesión y una
  planilla inventada (importar con correcciones, elegir ciudades, plantilla → evento → "Faltan
  10 días", aviso sin evento). **No probado con el panel logueado ni subiendo la base real.**

**v57 — Campañas a varias listas juntas, sin repetidos.** Pedido del autor: para llegar a
más gente con la fecha de una ciudad, juntar la base importada (v56) con los registrados y
los compradores de la web.

> **v57 ya corrida en Supabase** (Odisea Web, 14/12/2026, verificada: las funciones nuevas
> existen y rechazan a `anon`).

- **"A quién" pasó de elegir UNA opción a tildar varias**: **Base de compradores
  (planilla)** por ciudad, **Registrados en la web** por el **departamento** del perfil
  (`profiles.state`; "Sin departamento" son los perfiles sin ese dato) y **Compradores de
  la web** por evento (sólo ventas confirmadas). Sin tildar ningún filtro, la lista entera.
- **Un mail por email**: la base junta las listas y saca los repetidos. Cada lista muestra
  cuántos aporta y abajo se lee "Las listas suman X: Y están en más de una y reciben uno
  solo". El nombre que va en el mail: el del perfil, si no el de la venta, si no el de la
  planilla.
- **Carritos abandonados va solo** (cada mail lleva los datos de su pedido). Tildarlo
  oculta las otras listas; tocar una lista vuelve a la mezcla.
- Audiencia nueva `{ tipo: "mixta", fuentes, deptos, eventos, lugares }`. Las campañas
  viejas se resuelven igual. `_fuentes_campana` devuelve cada lista por separado;
  `_candidatos_campana` (mismas columnas, así `proximos_de_campana` y el envío no
  cambian) la junta. `desglose_audiencia` y `departamentos_registrados` son
  `is_staff()`. La línea de cada campaña en la lista la arma `describirAudiencia`.
- Probado: v57 en pglite sobre v56 (23 chequeos: dos corridas, junta sin repetir, desglose,
  nombre que gana, sin fuentes = nadie, departamento vacío, sólo ventas confirmadas, las
  audiencias de antes iguales, bajas, permisos) y el modal en navegador con Supabase
  simulado (escritorio y 375 px: tildar listas y filtros, repetidos, confirmación, ir y
  volver de carritos). **No probado con el panel logueado ni contra la base real.**

**v59 — Ticketera: entradas con QR por mail, sólo en los eventos elegidos.** Primera
prueba: **Nacho fest** (19/12/2026). El flujo de compra NO cambia para nadie: se pide por
WhatsApp, se transfiere y el staff confirma el pago como siempre. Lo único nuevo es que, en
un evento con la casilla **"Ticketera"** tildada (formulario del evento), confirmado el pago la
venta queda en Por enviar y, con **"Mandar QR"**, le llega un mail con un QR por entrada y pasa
a Enviadas. En los demás eventos todo sigue igual.

> **Los QR NO salen solos al confirmar** (cambio pedido por el autor después de publicar,
> "por las dudas"). La primera versión los mandaba en el mismo toque de "Confirmar pago" y
> de Cargar ventas; ahora la venta espera en Por enviar para revisarla (sobre todo los
> pedidos repetidos) y "Mandar QR" pregunta antes, avisando si la persona tiene otros pedidos
> para el evento y si alguno ya recibió los QR.

> **v59 ya corrida en Supabase** (15/12/2026; se corrió con el nombre `v58_ticketera.sql`
> y se renumeró después, porque los sorteos de Franco usaron v58 en paralelo: cuarta vez
> que pasa). **PENDIENTE (para Gabriel):** tildar "Ticketera" en Nacho fest. El mail usa las variables de Vercel que ya están
> (`RESEND_API_KEY` y `MAIL_RECUPERO_FROM`); opcional `MAIL_ENTRADAS_FROM` /
> `MAIL_ENTRADAS_REPLY_TO` para que salga de otra dirección. Cuando esté, borrar este aviso.

- **Decisiones del autor:** un QR por entrada (4 entradas = 4 QR, cada uno deja pasar a una
  persona), la puerta la controla el staff con el panel, y **no es nominativa** (el QR alcanza;
  se puede reenviar a un amigo).
- **Tabla `entradas`**: una fila por entrada, con un `codigo` de 32 caracteres al azar (un
  uuid sin guiones; adivinarlo no es posible), su tipo, "N de M", `usada_at`/`usada_por` y
  `anulada`. Sólo la lee el staff; **nadie escribe directo**: todo por funciones.
- **`emitir_entradas(venta)`** (staff, evento con ticketera, venta `pending`/`sent`): crea las
  que falten según el desglose (`delivery_ticket_types`, la más cara primero) y devuelve las
  vigentes. **Llamarla dos veces da los MISMOS códigos**: reenviar el mail no invalida los QR
  ya mandados. Si se bajó la cantidad, anula las que sobran; si se subió, agrega.
- **Se anulan solas** (trigger) si la venta sale de `pending`/`sent` (devuelta, vuelta a Por
  confirmar, carrito abandonado). Si se vuelve a confirmar, se reactivan con los mismos códigos.
- **`validar_entrada(codigo, evento)`** es la puerta: marca `usada_at` con un `update … where
  usada_at is null`, así dos celulares que escanean el mismo QR a la vez dejan pasar a UNO.
  Respuestas: `valida`, `ya_usada` (con la hora), `anulada`, `otro_evento` (NO se marca),
  `evento_cancelado`, `no_existe`. `deshacer_ingreso` por si se escaneó y no entró;
  `resumen_puerta` da "entraron X de Y".
- **`ver_entrada(codigo)`** es la única pública (`anon`): evento, fecha, lugar, tipo, "N de M"
  y el **primer nombre**. Nada de email, teléfono ni documento.
- **El mail** (`api/entradas.js` + `api/_entradas.js`, función de Vercel con el token del
  staff, como las campañas): "Tus entradas para X", una tarjeta por entrada con su QR como
  imagen adjunta (`cid:`, porque Gmail no muestra imágenes en base64) y el link "Abrir esta
  entrada". Va por `/emails` de a uno (el batch de Resend no acepta adjuntos) con
  `Idempotency-Key`: un doble click no manda dos mails. **Pide sacarle captura a los QR antes de ir**
  (recuadro naranja arriba de todo): la puerta necesita internet, pero el cliente no si tiene
  la captura; el mail abierto suele quedar guardado, la página `/entrada` no. Si ya se mandó, no lo repite salvo
  "Reenviar QR". Anota `entradas_mail_at`/`entradas_mail_count` y pasa la venta a Enviadas.
- **El QR lleva la URL** `https://www.odiseaoficial.com/entrada/<código>`: escaneado con la
  cámara común del celular abre la entrada, y la Puerta saca el código de la URL.
- **Panel:**
  - "Confirmar pago" y **Cargar ventas** dejan la venta en Por enviar; ahí **"Mandar QR"**
    (pide confirmar) manda el mail y la pasa a Enviadas. Si el mail falla, la venta sigue en
    Por enviar para reintentar.
  - En Enviadas, **"Reenviar QR"** (pide confirmar; los mismos QR). El título dice cuándo y
    cuántas veces se mandó.
  - **Pestaña Puerta** (`PuertaAdmin`, admin y operador; ve nombres, es `is_staff()`):
    se elige el evento, "Entraron X de Y" (se refresca cada 20 s), **Abrir cámara**
    (`qr-scanner`, en su propio chunk, cámara de atrás) y el resultado a pantalla completa:
    verde ENTRA con "Entrada 1 de 3 · VIP — nombre", rojo YA USADA (con la hora), ANULADA,
    NO ES VÁLIDA; ámbar OTRO EVENTO. Vibra distinto si entra o no, la pantalla no se apaga
    con la cámara abierta, y el mismo QR leído dos veces seguidas se ignora 5 s. Abajo, las
    últimas lecturas con "Deshacer".
  - **Si el QR no lee, se busca al comprador** ("¿No lee el QR? Buscá al comprador"; antes era
    un campo para pegar el link, incómodo en la puerta: el código tiene 32 caracteres). Por
    **cédula** (con o sin puntos, o una parte), **nombre** (sin tildes, palabras en cualquier
    orden), **teléfono** (como se dice, "099…") o **#pedido**. Aparecen las compras del evento
    elegido con cada entrada: "Dejar pasar" (una o "Dejar pasar las N"), "Entró 23:14" con
    Deshacer, o "Anulada". Marca con la misma `validar_entrada` que el escáner, así que **cada
    entrada pasa una sola vez, sea por QR o desde la lista**; si otro celular la escaneó recién,
    avisa. Pegar el link o el código sigue andando en el mismo campo ("Validar esta entrada").
    - **La cédula es la de quien COMPRÓ**, no la de cada persona (no son nominativas): con ella
      entra su grupo. **Hay que pedirla y mirarla**: si no, cualquiera que sepa la cédula de un
      comprador entra con sus entradas. La pantalla lo recuerda.
    - Las entradas del evento (con los datos de su venta) se bajan al empezar a buscar
      (`entradasDelEvento`, `traerTodo`; RLS de staff) y se ponen al día cada 20 s con el
      contador. La búsqueda es en memoria (`src/lib/puertaBuscar.ts`, probada con
      `scripts/probar-puerta-buscar.mjs`, 17 chequeos). Las ventas viejas sin documento sólo
      se encuentran por nombre o teléfono.
    - Probado en navegador con la base simulada (375 px): buscar, dejar pasar una y todas,
      deshacer, anulada, pegar el link. **No probado con el panel logueado.**
- **Diseño del mail (pedido del autor: "muy soso")**: fondo negro, logo, **el flyer del evento**
  (`events.image_url`, pedido achicado a 480 px con `resize=contain` por `flyerParaMail`), "Tus N
  entradas" + el nombre grande, fecha y lugar destacados, y cada QR en una **tarjeta tipo ticket**:
  franja naranja con "Entrada N de M" y el tipo, el QR sobre blanco y un troquel punteado antes de
  "Abrir esta entrada". El logo es `email-logo-white-ancho.png`: el `email-logo-white.png` es un
  cuadrado de 500×500 con la palabra chiquita en el medio, y a 40 px de alto la palabra quedaba de
  ~25 px. Los mails de recupero y campañas siguen con el cuadrado.
  > Un evento sin flyer real (Nacho fest tiene el logo como imagen) muestra eso arriba: el mail
  > usa lo que tenga el evento.
- **Página `/entrada/<código>`** (`Entrada.tsx`): el QR grande (dibujado en el navegador con
  `qrcode`, en su propio chunk), evento, fecha, tipo y "N de M". Usada, anulada o con el evento
  cancelado, lo dice en vez del QR. Fuera del píxel y de `robots.txt`. **"Descargar QR"**
  arma en un canvas una imagen de 720×960 con el QR, el evento, la fecha y "Entrada N de M · tipo"
  (el nombre se achica hasta entrar) y la guarda como `odisea-<evento>-entrada-N.png`. En el
  celular abre el menú de compartir (`navigator.share` con el archivo), que tiene "Guardar
  imagen": en iPhone va a Fotos, mientras que una descarga común iría a Archivos. En la compu, o
  si no se puede compartir, baja el PNG. Verificado: el QR de esa imagen lo lee `qr-scanner`.
- **Peso:** `qrcode` y `qr-scanner` quedan fuera de `vendor` en `manualChunks`. Verificado:
  `vendor` sigue en 137,19 KB y con el mismo hash que producción.
  > Un `await import("sonner")` en `ticketera.ts` le sumaba 122 bytes a `vendor` (el objeto del
  > módulo): sonner ya está ahí, así que va import normal.
- **Probado:** v59 en pglite (31 chequeos: emitir, mismos códigos, tipos, una sola vez, mayúsculas
  y espacios, otro evento, deshacer, resumen, anular por devolución y reactivar, bajar/subir
  cantidad, cancelado, la vista pública sin datos personales, permisos de staff/no staff/anon),
  `scripts/probar-entradas.mjs` (25: el mail y cada QR leído de vuelta con jsQR, el servidor con
  Supabase y Resend simulados) y en navegador la Puerta (375 px: entra, ya usada, otro evento,
  no válida, deshacer) y la página de la entrada con datos simulados. **No probado:** la cámara
  (el navegador de pruebas no tiene; hay que probarla en un celular antes de la fiesta, en
  https), el mail real de Resend en Gmail/Outlook, y el panel logueado contra la base real.

### Invitaciones: QR por mail sin compra (v61)

Pedido del autor: mandarle entradas con QR a gente que no compró (invitados, prensa, DJs,
sponsors). Botón **"Invitar"** en Entregas (aparece si algún evento tiene Ticketera),
`InvitacionesModal` en `components/admin/`.

- **Se elige el evento** (sólo los próximos con Ticketera, ni pasados ni cancelados), los
  **QR por persona** (1 a 10) y se **pega la lista**: un mail por renglón, con nombre y
  cantidad si se quiere (`juan@gmail.com, Juan Pérez, 2`, `Ana <ana@x.com> 3`, o dos
  columnas de un Excel). El lector (`src/lib/invitaciones.ts`, probado con
  `scripts/probar-invitaciones.mjs`, 13 chequeos) avisa los renglones sin mail y los
  repetidos, y marca a quien **ya tiene una invitación** para ese evento (no bloquea).
  Nota interna opcional, que va a las notas de cada una.
- **Cada invitado es una fila de ventas** con `origin = 'invitacion'`, `value = 0` y
  `status = 'pending'`; sale el mismo mail de la ticketera (`api/entradas.js`) y pasa a
  Enviadas. Así reusa todo: un QR por entrada, mismos códigos al reenviar, la Puerta, la
  búsqueda por nombre y anular. **El mail dice "Tus invitaciones para…" / "Te invitamos a…"**
  y cada QR sale con el tipo **"Invitación"** (`emitir_entradas`, v61), que es lo que ve
  la Puerta.
- **No es una venta**: no suma a la recaudación ($0), no gasta lote (no tiene desglose), no
  entra a los sorteos (exigen `value > 0`), y el panel la saca del Excel, la Historia, "ya
  compró" de Usuarios y los pedidos repetidos (`esVenta` en `deliveries.ts`). **Sí** entra
  en la audiencia "Compradores de la web" de las campañas (v57 mira el estado, no el origen).
- **Se mandan de a uno.** Si una falla, sigue con las demás y la lista muestra cuál no salió.
  Reintentar **no crea otra**: vuelve a mandar el mail de la que ya se creó (y desde la
  lista, "Mandar QR" como cualquier venta). Una vez que se mandó algo, la lista queda fija.
- En la lista de Entregas llevan el rótulo **Invitación** y hay filtro "Origen → Invitaciones".
- **Sin v61 corrida**, crear la primera da "Falta correr la migración v61" y corta ahí.
- Probado: v61 en pglite (7 chequeos: dos corridas, sin v61 rechaza, sale "Invitación",
  mismos códigos, una venta común no cambia, sigue exigiendo pago confirmado y ticketera),
  el lector, `probar-entradas.mjs` y el modal en navegador con la base y el mail simulados
  (375 px: lista con errores, confirmación, una que falla y el reintento sin duplicar).
  **No probado: un mail real ni el panel logueado.**

### Rol `puerta`: sólo escanear los QR (v63)

Para la gente de la entrada de una fiesta con ticketera. Entra al panel ("Panel Puerta") y
ve **únicamente la pestaña Puerta**: escanear, pegar el link o el código de una entrada,
deshacer un ingreso y "Entraron X de Y". Se asigna desde Usuarios con la cuenta admin.

    is_puerta()  → admin, operador, puerta   (v63)

- **No es `is_staff()`**, que abre las ventas, la plata y los datos de los compradores.
  `validar_entrada`, `deshacer_ingreso` y `resumen_puerta` (v59, `security definer`)
  pasan a pedir `is_puerta()`; el resto de la ticketera sigue en `is_staff()`.
- Ve lo que ya devolvía `validar_entrada`: evento, tipo, "N de M" y el nombre del titular.
  No ve email, teléfono ni documento.
- **"Buscá al comprador", limitado (v64).** Admin y operador (`puerta:buscar`) bajan todas
  las entradas del evento y buscan en memoria, como siempre. El rol `puerta` busca en la
  base con `buscar_entradas_puerta(evento, texto)` (`security definer`, `is_puerta()`): por
  nombre (palabras en cualquier orden, sin tildes), cédula, teléfono ("099…") o #pedido, con
  al menos 3 caracteres y **hasta 15 compras de ese evento** (no sirve para listar a todos).
  Devuelve las entradas con nombre, cédula (para mirarla contra la que muestran) y sólo los
  últimos 3 números del teléfono ("Tel. ··· 456"); nunca el email. La pantalla es la misma:
  `agruparCompras` (en `puertaBuscar.ts`) arma las compras con lo que vuelve, y se busca
  300 ms después de la última tecla. Las reglas de búsqueda son las de `puertaBuscar.ts`
  pasadas a SQL: si se cambia una, cambiar la otra.
- Probado: v63 en pglite (14 chequeos: dos corridas, rol aceptado y uno inventado rechazado,
  puerta valida / ya usada / resumen / deshacer, no lee `entradas` ni `ticket_deliveries`,
  no es staff, user, moderador y anon no validan, el operador sigue) y los permisos en el
  navegador; v64 en pglite (14: nombre sin tildes, cédula sin puntos y sólo del evento,
  teléfono 099, pedido, menos de 3 nada, tope de 15, sin email, otros roles no). **No probado
  con una cuenta puerta logueada.**

### Historial de la puerta guardado, con buscador (v66)

Pedido del autor: el historial de lecturas de la Puerta tiene que quedar fijo, con buscador,
y con todos los movimientos. Antes eran las 15 "últimas lecturas" de cada celular, que se
perdían al recargar.

- **Tabla `puerta_movimientos`**: cada lectura (resultado: entra, ya usada, anulada, otro
  evento, cancelado, no existe) y cada "Deshacer", con el titular, "N de M", el tipo, **de
  dónde vino** (`origen`: QR, código pegado o "Dejar pasar" desde la lista), **quién lo hizo**
  (`por`, `por_nombre`) y la hora. La escriben `validar_entrada` y `deshacer_ingreso`
  (recreadas de v63 con el insert); **nadie escribe ni borra la tabla directo**. Lectura
  `is_puerta()`.
- `validar_entrada` suma `p_origen` (opcional). El front lo manda y, si la base todavía no
  tiene v66, reintenta sin él: escanear nunca se rompe por la migración.
- **`historial_puerta(evento, texto, límite)`** (`is_puerta()`): el más nuevo primero, buscando
  por titular, quién lo hizo (sin tildes, palabras en cualquier orden) o el principio del código.
  Hasta 500.
- **Panel → Puerta**: "Historial de la puerta" abajo, de **todos los celulares**, con buscador
  (300 ms), "Ver más" de a 50 y refresco con el contador (cada 20 s) y después de cada lectura.
  "Deshacer" sólo en la última vez que entró cada entrada, si después no se deshizo. Un
  movimiento de otro evento dice de cuál es. Sin v66, queda la lista de la sesión con el aviso.
- Probado: v66 en pglite (17 chequeos: dos corridas, sigue andando con dos parámetros, cada
  resultado y el deshacer quedan con origen y quién, búsquedas por titular sin tildes / quién /
  código, límite, nadie escribe ni borra directo, usuario común y anon no) y el historial en
  navegador con datos de prueba (375 px, Deshacer en la fila correcta). **No probado con el
  panel logueado.**

### Tus entradas con QR en "Mis pedidos" (v65)

Pedido del autor: el que tiene cuenta ve en la web los MISMOS QR que le llegaron por mail
(mismo código); sin cuenta, sólo por mail.

- **`mis_entradas()`** (sólo con sesión, `security definer`): las entradas de las ventas
  propias con la regla de "Mis pedidos" (`es_pedido_propio`, v44: hechas con la sesión
  iniciada aunque con otro mail, o con el mismo mail confirmado de la cuenta), con el pago
  confirmado (`pending`/`sent`) y no anuladas. Incluye invitaciones y ventas cargadas a mano
  a ese mail. Devuelve código, pedido, evento, tipo, "N de M" y si se usó; nada del comprador.
- Aparecen cuando se emiten, o sea al mandar los QR por mail ("Mandar QR").
- **`/pedidos`**: sección "Tus entradas" arriba, sólo de eventos que no pasaron.
  **`/pedido/:codigo`**: los QR de ese pedido debajo de los pasos. `MisEntradasQr` agrupa
  por evento y pedido (o "Invitación"); cada QR lleva la URL de `/entrada/<código>`, igual que
  el del mail, y "Abrir esta entrada" lleva a su página (con "Descargar QR"). La usada dice
  "Ya se usó (hora)" sin QR; un evento cancelado lo dice en vez de los QR.
- Un pedido hecho **sin sesión y con otro mail** no aparece: no hay forma segura de saber que
  es tuyo.
- Si `mis_entradas` falla (sin v65), las páginas se ven como antes.
- Probado: v65 en pglite (9 chequeos: mismo mail sin cuenta, con sesión y otro mail,
  invitación, no las sin confirmar ni de otro ni anuladas, mail sin confirmar nada, sin
  sesión no) y `MisEntradasQr` en navegador con datos de prueba (375 px). **No probado con
  una cuenta real.**

### Ubicación del evento por mail a los que tienen entrada (v62)

Pedido del autor para **Nacho fest**: el lugar exacto no se publica, se le manda por mail a
quien ya tiene entrada.

- **Se carga en el formulario del evento** ("Ubicación para los que tienen entrada"): lugar o
  dirección, link de Google Maps (opcional; sin link, el botón del mail busca la dirección) e
  indicaciones (hora de apertura, estacionamiento…). Se guarda con el evento, sólo si cambió.
- **Tabla aparte, `event_ubicaciones`, y no columnas en `events`**: `events` es de lectura
  pública, así que una dirección guardada ahí la ve cualquiera que mire la API. La cargan
  admin, operador y moderador (`is_manager()`); MANDARLA necesita los mails de los
  compradores, o sea `is_staff()`. Un CHECK exige que el link empiece con `https://`.
- **Se manda desde Ventas → "Ubicación"** (aparece con un evento elegido; `UbicacionModal`):
  la ubicación, **"Mandarme una prueba"**, la vista previa del mail (plegada; el mismo
  `api/_ubicacion.js` que usa el servidor) y **la lista de personas con casillas**, en tres
  grupos: **Faltan** (tienen entrada y nunca la recibieron; vienen tildados), **Ya la
  recibieron** (con "Recibió hace X"; se tildan sólo para reenviar) y **Por confirmar** (sin
  casilla: al confirmar el pago pasan a Faltan). Buscador con más de 5, "Todos / Ninguno" sobre
  lo visible, y "Mandar a N" manda sólo a los tildados (avisa cuántos ya la tenían). El
  servidor recibe los mails tildados (`emails` + `desde`) y vuelve a filtrar contra la base: un
  tildado sin entrada no recibe nada.
- **A quién**: ventas `pending`/`sent` del evento (pagos confirmados e invitaciones de v61),
  un mail por email sin mayúsculas. Los por confirmar y los carritos no: se suman al
  confirmar el pago y les llega con el mismo botón (sólo a los que faltan). Una persona "ya la
  recibió" si alguna de sus ventas tiene `ubicacion_mail_at`; al mandarle se marcan todas.
- **`api/ubicacion.js`**: con el token del staff (sin service role), tandas de 100 por la API
  batch de Resend durante ~40 s y `restantes: true` si quedó gente (el panel vuelve a llamar).
  Cada tanda se marca con `marcar_ubicacion_enviada(ids)` apenas Resend la acepta, así nunca
  se repite; al reenviar, el panel manda `desde` (la hora del click) y el servidor toma a los
  que no la recibieron desde ahí. Remitente: el de las entradas (`MAIL_ENTRADAS_FROM` o
  `MAIL_RECUPERO_FROM`).
- **Es un mail de servicio**, no publicidad: no lleva link de baja ni respeta las bajas de
  las campañas (v54). Pide no compartir la ubicación y llevar los QR con captura.
- `_ubicacion.js` copia `fechaLarga` y `flyerParaMail` de `_entradas.js` en vez de
  importarlas: ése importa `qrcode`, que entraría al chunk del panel por la vista previa.
- Probado: v62 en pglite (12 chequeos: dos corridas, moderador carga, usuario común y anon no
  ven ni cambian, link no https rechazado, moderador no marca envíos, cuenta, borrar el evento
  borra la ubicación), `scripts/probar-ubicacion.mjs` (35: armado, a quién, tildados, prueba, tandas
  de 100, no repite, reenviar, Resend caído no marca, sin v62) y en navegador el modal y los
  campos con la base y `/api` simulados (375 px). **No probado: un mail real ni el panel
  logueado.**

### Mensaje por WhatsApp a los compradores, por tipo de entrada (sin migración)

Pedido del autor: escribirle a todos los que compraron un tipo de entrada (el caso: a los del
**VIP +30**, pedirles foto de la cédula para comprobar la edad). En **Ventas**, con un evento
elegido, botón **"WhatsApp"** (`WhatsappVariosModal`):

- **A quién**: pago confirmado (Por enviar y Enviadas), por confirmar o las dos (nunca carritos
  ni devueltas), y los **tipos de entrada** tildados (sin tildar, todos). Las ventas sin
  desglose salen como "Sin tipo cargado" y las invitaciones como "Invitación".
- **Una fila por persona** (mismo teléfono, o mismo mail si no tiene): junta sus ventas y muestra
  sólo las entradas de los tipos elegidos ("2 VIP +30"), los pedidos y el teléfono.
- **Mensaje** con `{nombre}` (primer nombre), `{evento}` y `{entradas}`, dos mensajes listos
  ("Pedir foto de cédula", "Aviso general") y cómo le llega al primero. Se guarda en el navegador.
- **No manda nada solo**: cada persona tiene su botón, que abre su chat de WhatsApp con el
  mensaje escrito (`wa.me`), y "Abrir el siguiente" va de a uno. Mandar a muchos sin abrir cada
  chat necesita la API de WhatsApp Business. **"Copiar teléfonos"** los copia separados por coma,
  para armar una lista de difusión. Sin teléfono, la fila lo dice y muestra el mail.
- **Más rápido en la compu: "Abrir en"** (se recuerda en el navegador; en el celular no aparece
  y se usa wa.me, que ya abre la app):
  - **WhatsApp Web**: todos los chats en LA MISMA pestaña (`web.whatsapp.com/send` con
    `window.open` a una pestaña con nombre, `odisea-whatsapp`), no una nueva por persona.
    Igual recarga WhatsApp Web en cada chat (unos segundos).
  - **App de WhatsApp** (`whatsapp://send`): la app de escritorio salta de chat al instante. Es
    lo más rápido; la primera vez el navegador pregunta si abrirla.
  - El botón "Abrir el siguiente" se queda con el foco: se manda con Enter en WhatsApp, se
    vuelve al panel y Enter abre el siguiente. Mandar sin abrir cada chat sigue necesitando la
    API de WhatsApp Business (o automatizar WhatsApp Web, que va contra sus reglas y puede
    hacer que bloqueen el número).
- **Queda marcado "Abierto"** a quién ya se le abrió el chat con ESE mensaje, en ese navegador
  (`localStorage`, por evento y texto): cambiar el texto empieza de cero. Tocar la marca la saca.
  Abierto no es mandado: el mensaje se manda en WhatsApp.
- Lógica en `src/lib/whatsappVarios.ts`, probada con `scripts/probar-whatsapp-varios.mjs`
  (28 chequeos). Probado en navegador con ventas inventadas (375 px). **No probado con el panel
  logueado.**

**v67 — La foto de la cédula queda guardada en la venta.** Cuando la persona la manda por
WhatsApp, en esa misma lista cada fila tiene un botón de **cédula** (`CedulaVentaModal`): se
pega la foto con Ctrl+V desde WhatsApp Web (o se arrastra, o se elige) y se tilda **"Edad
comprobada"**. Se guarda en todas las compras de esa persona en la lista (`guardarCedula`).

- Columnas `ticket_deliveries.id_photo_path`, `id_checked_at` e `id_checked_by` (este último
  lo pone un trigger con `auth.uid()`; lo que mande el navegador no cuenta).
- **La foto va al bucket privado `comprobantes`** (v39), carpeta `cedulas/`: sólo staff, URL
  firmada de 5 min. **No** a `id-photos` (cumpleaños), que también lee el rol `cumples`. No hizo
  falta ninguna política nueva.
- El botón se ve gris (sin foto), ámbar (foto sin comprobar) o verde (comprobada), y arriba de
  la lista hay un filtro **Cédula: Todas · Sin foto · Sin comprobar · Comprobadas**: con "Sin
  foto" y "Abrir el siguiente" se le vuelve a escribir sólo a los que faltan.
- Mismo manejo de archivos que la devolución (v51): lo subido y no guardado se borra al
  cerrar, el reemplazado se borra después de guardar, y borrar la venta borra la foto.
- Sin v67, guardar dice "Falta correr la migración v67".
- Probado: v67 en pglite (6 chequeos: dos corridas, quién lo comprobó lo pone la base y no
  cambia al tocar otra cosa, desmarcar lo limpia) y en navegador con Supabase simulado (pegar
  con Ctrl+V, guardar en las dos compras de una persona, reemplazar borra la anterior).
  **No probado con el panel logueado ni subiendo a Storage de verdad.**

### Beneficio por días para los que ya compraron (v68)

Pedido del autor para **Año Nuevo Colonia**: los que compraron **Navidad Colonia** tienen 30% el
28/12, 20% el 29/12 y desde el 30/12 el precio de siempre; sólo en la web, sólo ellos, ajustable
cuando se quiera, con un mail avisándoles. Las promos (v21/v24) no sirven: son para todos.

- **Pestaña Beneficios** (`BeneficiosAdmin`, mismo permiso que Entregas: la lista son mails de
  compradores). Se crea el beneficio (nombre que ve el comprador, evento con descuento, eventos
  que dan derecho) y sus **días**: desde / hasta / porcentaje, editables en cualquier momento (la
  página toma lo nuevo al instante). Al crearlo arma la lista; "Sumar compradores nuevos" la
  completa sin cambiarle el código a nadie.
- **Quién tiene derecho**: ventas `pending`/`sent` de los eventos de origen con `value > 0`
  (las invitaciones no). Un código por email (`beneficio_codigos`, 12 caracteres al azar).
- **El código vale sólo con el MISMO mail** (decisión del autor). El link del mail es
  `/evento/<slug>?beneficio=<código>`; la página pregunta `ver_beneficio(código, evento, email)`
  (pública) medio segundo después de escribir el mail, y la base sólo dice el porcentaje, hasta
  cuándo, el próximo tramo, el **primer nombre** y si el mail coincide: **nunca devuelve el mail**.
  Con otro mail se ve "Tu 30% OFF se aplica comprando con el mismo mail…". A la medianoche pasa
  solo al tramo siguiente (vuelve a preguntar cuando termina el actual).
- **El porcentaje va sobre el precio de ticketera** (decisión del autor), como el "15% OFF": precio
  de la web + comisión (`comision_ticketera`), redondeado como el tachado, menos el %. Con 15% de
  comisión: $1000 → $805 al 30% y $920 al 20%; $700 → $564. Nunca más caro que el de la web. La
  cuenta vive en `src/lib/beneficioPrecio.ts` (sin base, probada).
- **Beneficio y promo no se suman**: por línea gana el que más descuenta.
- **Mensaje de WhatsApp**: línea `BENEFICIO: <nombre> 30% en General (-$390)` por tipo, con el
  subtotal ya descontado (los ítems siguen sumando el TOTAL). Se tocaron `buildPurchaseMessage` y
  `parsePurchaseMessage` a la vez; Cargar ventas lo muestra, lo anota en Notas (no cuenta como
  comentario) y no avisa "¿lote anterior?" en esas líneas.
- **El pedido** (`crear_pedido_web`, ahora con `p_beneficio` opcional) guarda
  `beneficio_codigo_id` y `beneficio_porcentaje` sólo si el código es de ese evento, de ese mail y
  hay tramo vigente; si no, se guarda igual sin beneficio. El front manda `p_beneficio` sólo si se
  aplicó (sin v68 corrida, un parámetro de más haría fallar el pedido). El total sigue validado
  como antes (≤ lista): lo confirma el staff con el comprobante.
- **El mail** (`api/beneficio.js` + `api/_beneficio.js`, mismo molde que la ubicación): asunto y
  HTML editables (se guardan en el navegador por beneficio), vista previa, "Mandarme una prueba"
  (con tu propio código si estás en la lista), "Mandar a los que faltan" o a los tildados. Tandas
  de 100, marca cada tanda (`marcar_beneficio_enviado`), nunca repite. **Es publicidad**: lleva
  baja y `List-Unsubscribe` y no le llega a quien se dio de baja (v54). Variables `{{nombre}}`
  `{{evento}}` `{{fecha}}` `{{link}}` `{{descuento}}` (el de hoy) `{{descuentos}}` (los días que
  quedan, como renglones) `{{baja}}`. Remitente: `MAIL_CAMPANA_FROM` o `MAIL_RECUPERO_FROM`.
- En la lista, cada comprador tiene un botón para **copiar su link** (para mandarlo por WhatsApp).
- Probado: v68 en pglite (25 chequeos: dos corridas, quién entra a la lista, re-armar no cambia
  códigos, ver con y sin mail, otro evento, sin tramo, apagado, pedido con/sin beneficio y la
  llamada vieja de 9 parámetros, bajas, permisos), `scripts/probar-beneficio.mjs` (29: la cuenta,
  el mail, el envío con Supabase y Resend simulados) y en navegador la página real de Año Nuevo
  Colonia con `ver_beneficio`, WhatsApp y el pedido interceptados (otro mail no aplica; el correcto
  baja $700 a $564; mensaje y pedido con el beneficio) y la pestaña con datos simulados. **No
  probado contra la base real ni mandando un mail real.**

### Pedidos repetidos: que no se confirme dos veces la misma compra (sin migración)

Pedido del autor con la ticketera ya andando: hay gente que arma el pedido, toca "Enviar",
vuelve a entrar y lo arma de nuevo (cada carga de la página es un número nuevo, v40). Quedan
2 o 3 "Por confirmar" del mismo evento y transfirió UNA vez. Si el staff confirma todos, en
un evento con ticketera salen QR de más y en la puerta pasan todos.

- **"Misma persona" = mismo email (sin mayúsculas) o mismo teléfono, en el mismo evento.**
  Cuentan los pedidos por confirmar, vencidos, por enviar y enviados; los carritos
  abandonados y los devueltos no (ya se decidió que no son una compra). Se mira la relación
  directa con cada pedido, no la cadena. Lógica en `src/lib/pedidosRepetidos.ts`, probada
  con `scripts/probar-pedidos-repetidos.mjs` (20 chequeos).
- **Cartel en la fila** (`AvisoRepetidos`, `components/admin/PedidosRepetidos.tsx`), en
  todas las pestañas: "Tiene 3 pedidos para este evento" con los otros debajo (número,
  cantidad, total, estado y si ya recibió los QR). Ámbar; **rojo** si éste está sin
  confirmar y alguno de los otros ya se confirmó. "Igual a éste" marca los de misma
  cantidad y mismo total. Se calcula sobre TODAS las ventas, no sobre lo filtrado: el
  repetido suele estar en otra pestaña.
- **"Confirmar pago" frena** si hay repetidos (`ConfirmarRepetidoDialog`, reemplaza al
  "¿Viste el comprobante?"): lista los otros, dice en rojo si alguno ya está confirmado o
  con QR, y en un evento con ticketera cuántos QR más serían. Botones: Cancelar (con el
  foco, así un Enter apurado no confirma), **"Es la misma: a Carritos abandonados"** (sólo
  desde Por confirmar; no borra ni manda nada) y **"Es otra compra: confirmar"**.
- **Filtro "Con pedidos repetidos"** en Entregas, para una pasada antes de la fiesta.
- **Cargar ventas**: el aviso rojo de "misma compra" (que ya pedía confirmar) agrega, en un
  evento con ticketera, que mandarle los QR después serían N QR más.
- **No bloquea nada**: a veces la misma persona compra dos veces de verdad.
- Probado: el script y en navegador una página de prueba con datos inventados (375 px y
  escritorio: cartel, pregunta, "Es la misma", Escape, foco). **No probado con el panel
  logueado.**

### Ganadores destacados al cerrar la votación (v42)

Cuando una votación termina, la home deja de mostrar el aviso "Votación abierta" y pasa a
mostrar un destacado con sus ganadores (`GanadoresDestacados`, en el mismo lugar del hero).

- **"Terminada" = `closed` a mano, o `open` con `closes_at` ya pasado** (`haTerminado` en
  `votacion.ts`, el espejo de `estaAbierto`). Un borrador nunca cuenta.
- **El cambio es automático y sin recargar**: `useConcursosHome` agenda un `setTimeout` al
  próximo `closes_at` y, al llegar, recalcula abiertas/terminadas. Verificado en navegador con
  un cierre a 25 s. Quien tenga la página abierta a esa hora lo ve cambiar solo.
- **Cuántos ganadores: `contests.winners_count`** (v42, 1 a 10, por defecto 3), editable por
  votación en el panel ("Cantidad de ganadores"). Son los más votados, sólo con votos > 0;
  **el empate en el borde no se resuelve**: desempata el orden cargado (una foto con los mismos
  votos que la última puede quedar afuera). Cada tarjeta muestra foto, puesto, nombre y votos,
  y lleva a la página de la votación. Hasta 2 tarjetas (`MAX`).
- La página de la votación cerrada marca el podio con la misma cantidad (antes fijo en 3).
- **Para sacar el destacado de la home**: pasar la votación a "Borrador" en el panel.
- Sin v42 corrida todo anda con 3 ganadores; cambiar la cantidad da el aviso de migración.

### Votación de disfraces (v35)

Concurso con fotos de la gente disfrazada y premios: página **`/votacion`**, pestaña
**Votación** en el panel (admin y operador) y un aviso negro con borde de acento en la
primera pantalla de la home mientras haya una votación abierta (`VotacionDestacada`).

- **Quién vota: sólo con cuenta, un voto por persona** (decisión del autor), y **lo
  impone la base, no la pantalla**. `contest_votes` tiene clave (concurso, usuario) y NO
  tiene política de insert/update: se vota únicamente por la función `cast_vote()`
  (security definer), que valida sesión, **perfil existente** (el perfil sólo se crea con
  el email confirmado, v7: una dirección inventada no vota), que la foto exista y esté
  activa y que el concurso esté `open` y antes de `closes_at`. Se puede **cambiar** el voto
  mientras esté abierto (la pantalla pide confirmación). Verificado en un Postgres temporal
  con roles: anon, sin sesión, sin perfil, insert directo, concurso cerrado y vencido.
- **"Los más votados"** (top 4): mientras la votación está abierta, una franja sobre la
  grilla con las 4 fotos con más votos, marcadas 1°-4°, en vivo y **con su propio botón de
  votar** (el mismo que el de la grilla). Sólo entran las que tienen algún voto (un top con
  cero votos sería azar) y desempata el orden cargado. Cerrada, no hay franja: la grilla
  entera ya va ordenada con el podio. La grilla de abajo NO se reordena, así que una foto
  puede aparecer en las dos; cada lista abre el visor con sus propias fotos.
- **Contador en vivo** (decisión del autor): `contest_results()` devuelve votos por foto,
  público y sin decir quién votó; cada usuario sólo lee su propio voto. La página se
  refresca cada 20 s mientras está abierta (no consulta con la pestaña en segundo plano) y
  **no reordena las fotos** al cambiar los números, para que no salten.
- **Estados**: borrador (sólo staff) → abierta → cerrada. Cerrada: se ordena por votos y se
  marcan 1°, 2° y 3°. `closes_at` opcional corta los votos solo, aunque el estado siga en
  abierta (`estaAbierto` en `votacion.ts` dice lo mismo que la base).
- **Fotos** al bucket `gallery` (v33), carpeta `disfraces/`; se achican a 1200 px. Borrar
  una foto borra también sus votos (cascada) y el panel avisa cuántos tenía.
- El visor es el de la galería (`Visor`, ahora exportado). **Tocar "Votar" sin sesión no
  manda directo al login: salta un aviso** ("Tenés que tener una cuenta para votar", un
  voto por persona, email confirmado) con "Ahora no", "Crear cuenta" e "Ingresar". "Ingresar"
  **vuelve a `/votacion`** (el login respeta `state.from`); desde "Crear cuenta" hay que
  confirmar el email y volver a mano.
- **Fotos de personas**: conviene tener el OK de quien aparece, sobre todo si se muestra
  su @ de Instagram. El campo de nombre del panel es opcional ("Disfraz #12").
- Límite conocido: 1 voto por cuenta no frena a quien se hace varias cuentas con emails
  distintos. Sube el costo de hacer trampa (hay que confirmar cada email) pero no lo
  elimina; el staff puede borrar votos sospechosos (política `delete` de `is_manager()`).

### Varias votaciones a la vez (v36)

La base ya lo permitía desde v35 (cada votación tiene sus fotos y la clave del voto es
**(votación, usuario)**: un voto por persona POR votación, así que votar en una no toca
la otra). Lo que faltaba era la web:

- **`/votacion`** con una sola votación visible la abre directo (los links de antes
  siguen andando); con varias muestra **"Elegí dónde votar"**. Cada una vive en
  **`/votacion/:clave`**, donde la clave es su dirección (`colonia`) o su id.
- **v36** agrega `contests.slug` (opcional, único, `[a-z0-9-]`, máx. 40). Sin correrla,
  la votación se abre igual por su id: `fetchConcursoPorClave` busca sólo por id cuando la
  clave parece un uuid. El panel avisa si falta la migración o si la dirección ya está usada.
- **La home muestra un aviso negro por cada votación abierta** (hasta 2; `MAX` en
  `VotacionDestacada`), cada una con su link.
- El login/registro vuelven a la ruta exacta de la votación (`state.from = pathname`).
- Panel: el campo **Dirección** (al crear y al editar) y el link para compartir.

### Etiqueta destacada por evento (v34)

Un texto corto propio de cada evento ("FREE ANTES DE 1:30", "LADIES FREE") que se ve
como pastilla **negra** ABAJO a la izquierda del flyer en la tarjeta de la home (arriba
va la fecha, a la izquierda, y las promos a la derecha: arriba la etiqueta le pisaba la
fecha en una tarjeta de 300 px) y como pastilla naranja junto a la fecha en la página del
evento. Se carga en el formulario del evento ("Etiqueta destacada", máx. 30).

- **Es sólo un letrero**: no calcula nada ni toca el precio, a diferencia de las promos
  (v21/v24). Tampoco es el cartel global (`cartel_eventos`, v19), que es uno solo para
  todo el sitio. Columna `events.badge` (nullable; correr v34 no cambia ningún evento).
- **Tolera la migración sin correr**: el formulario sólo manda `badge` si hay algo que
  guardar o borrar; si no, se omite. Cargar una etiqueta sin migrar da un error de la base.
- Con el evento agotado la pastilla de la tarjeta no se muestra.
- **No está en el formulario de fiestas de varios días** (`FiestaFormModal`): se carga
  editando cada día.

### Álbumes de fotos por evento (v37)

Banners "Fotos Halloween Colonia" / "Fotos Halloween Paysandú" arriba de la galería de
"Eventos anteriores"; cada uno abre **`/fotos/<slug>`** con todas las fotos de ese evento.

- **`gallery_albums`** (`slug` único, `title`, `sort_order`, `active`; lectura pública,
  escritura `is_manager()`) y **`gallery_items.album_id`** (NULL = suelta). Borrar un álbum
  **no borra sus fotos**: quedan sueltas (`on delete set null`). La migración crea ya los
  álbumes `halloween-colonia` y `halloween-paysandu`.
- **Las fotos de un álbum NO entran al mosaico general** de la home (serían cientos): el
  mosaico sólo muestra las sueltas. Un álbum **sin fotos activas no muestra banner**, y la
  sección entera sigue la regla de siempre (nada que mostrar = no se renderiza); el botón
  "Eventos anteriores" del header usa la misma condición.
- El banner dice "Fotos " + el título del álbum (se escribe sin "Fotos"); la portada es la
  primera foto. `GaleriaAnteriores` espera a las dos consultas (fotos y álbumes) antes de
  pintar, para que el mosaico no salte cuando lleguen los banners.
- **Página `Fotos.tsx`**: grilla pareja (3 columnas en celular, 5 en escritorio), 30 por
  tanda con "Ver más", mismo `Visor` que la home. Miniaturas redimensionadas y `lazy`.
- **Panel → Galería**: sección "Álbumes por evento" (crear, renombrar, activar, borrar, link
  al álbum y **"Subir fotos" directo a cada álbum**), un filtro (Todo / Sueltas / álbum) y un
  selector de álbum por foto. El orden con filtro puesto intercambia con el vecino de la lista
  visible. Las fotos nuevas siguen quedando primero.
- **Tolera v37 sin correr**: `album_id` sólo se manda si hay álbum elegido, los álbumes que
  fallan dan lista vacía en la home y el panel avisa "Falta correr la migración v37".
- **Link externo (v38)**: `gallery_albums.link_url` (https). Si un álbum lo tiene, su banner
  abre ese link en otra pestaña (`target=_blank`, `noopener`) en vez de `/fotos/<slug>`, y el
  álbum **no necesita fotos cargadas** (portada de marca con una cámara). Se pensó para
  carpetas compartidas de Adobe Creative Cloud cuando falló el hosteo de imágenes. Se carga
  en el panel (campo "Link externo" de cada álbum); sin v38 corrida, guardarlo da el aviso de
  migración y el resto sigue andando.
- Probado en navegador con datos de prueba (banners, página, visor) y typecheck/lint/build.
  **El panel no se vio con sesión real** y la migración **no se corrió en un Postgres**.

### Galería de eventos anteriores y botones del header (v33)

Sección bajo Promociones (`GaleriaAnteriores`, `#anteriores`) con fotos y videos de
fiestas pasadas, y dos botones nuevos en el header: **"Eventos anteriores"** y
**"Promociones"** (resaltado).

- **Tabla `gallery_items`** (`kind` image|video, `url`, `poster_url`, `caption`,
  `sort_order`, `active`). Lectura pública, escritura `is_manager()` (admin y
  operador). Permiso `galeria` en `adminPermisos.ts`, pestaña **Galería**
  (`GaleriaAdmin`).
- **Bucket propio `gallery`** (público, 50 MB, jpg/png/webp/mp4/webm/mov). A diferencia
  de los banners (v27, que usaron `event-images`), acá sí conviene bucket aparte: los
  videos pesan decenas de MB y así el tope y los tipos permitidos no tocan la config con
  la que ya andan los flyers. ⚠ Existe además el tope GLOBAL del proyecto (Supabase →
  Storage → Settings; 50 MB en el plan gratis): si es menor, manda ése.
- **Sin items activos no se renderiza nada** (ni el título), y el botón "Eventos
  anteriores" del header sigue la misma condición (comparten `useGaleria()`, una sola
  consulta por carga). `Contenido` es un componente aparte que se monta sólo con datos:
  `useScrollReveal` engancha el observer en el primer efecto y, con el título todavía
  inexistente, quedaría invisible para siempre.
- **Mosaico**: 2 columnas en celular, 4 desde `md:`; un item cada 7 es grande (2×2) y
  otro es alto (1×2), con `grid-auto-flow: dense`. Muestra 8 y "Ver más" suma de a 8.
  **La cola se ajusta** (`src/lib/mosaico.ts`): si la última foto es grande y no quedan
  más para rellenar a su lado, queda un hueco de 2×2 (pasó en producción con 8 fotos). Se
  simula cómo acomoda CSS `dense` y, mientras el borde de abajo quede desparejo (>1 fila
  entre columnas, en las grillas de 2 y de 4), la última grande/alta pasa a chica; hay
  solución para cualquier cantidad de 1 a 40. **La foto alta NO lleva `aspect-square`**:
  un item de grilla con `aspect-ratio` y alto automático no se estira, y medía una sola
  fila aunque ocupara dos.
- **Los videos no se bajan hasta tocarlos**: en la grilla se ve su póster (un cuadro
  suelto que se captura en el navegador al subir; si no se puede decodificar, el video
  se sube igual y la grilla usa `preload="metadata"`). El visor (`Visor`, por portal)
  tiene flechas, swipe, teclado y bloquea el scroll del fondo.
- **Subida**: varios archivos a la vez; las fotos se achican a 1600 px; videos tal cual
  (tope 50 MB, recomendado ≤ 15 MB). **Lo último que se sube queda primero**, que es el
  lugar grande de la home. Borrar un item borra también los archivos del bucket.
- **Header en celular**: "Promociones" va relleno y "Eventos anteriores" en dos líneas.
  Con sesión iniciada hay más iconos a la derecha, así que "Promociones" se achica y
  **"Eventos anteriores" se oculta** (la sección se sigue viendo al scrollear).
- **`ScrollToTop` reintenta** hasta 3 s si el ancla todavía no existe: las secciones que
  se arman con datos de red aparecen después de montar la home, y `/#anteriores` desde
  otra página caía al tope.
- En la home los botones **scrollean** en vez de navegar (un `<Link to="/#x">` a la URL
  en la que ya estás no hace nada).
- Probado en navegador con datos de prueba (celular, escritorio, visor, panel y subida,
  incluido un video de 51 MB rechazado) y la migración dos veces en un Postgres temporal.
  **No se vio reproducir un video real** (no hay archivos de video en el entorno de prueba).

### Orden de las tarjetas de la home, elegido a mano (v32)

La grilla de Próximos Eventos salía siempre por fecha. A veces conviene poner primero la
fecha que más se quiere vender. Ahora el staff elige el orden en **Eventos → "Orden en la
home"** (un panel plegable arriba de la lista), con una flecha para subir o bajar cada
tarjeta.

- **Columna `events.home_order`** (entero, NULL = sin elegir; migración
  `v32_orden_eventos_home.sql`). Correrla **no mueve nada**: todos quedan en NULL = por fecha.
- **El panel muestra la grilla tal cual está en la home**: usa la misma lista
  (`agruparEventos` + `compararParaHome`, en `grupos.ts`). **Una fiesta de varios días es
  UNA fila** y su lugar es el más alto de sus días (`menorOrden`).
- **Reglas del orden (`compararParaHome`)**: (1) **los agotados siempre al final**, tengan
  el número que tengan; (2) los que tienen lugar elegido, por ese número; (3) los que no
  tienen (un evento recién creado) **van después de los que sí**, por fecha. Con ningún
  evento ordenado es exactamente el orden de antes (fecha, agotados al final).
- **Mover una tarjeta numera todas** (0, 1, 2…) y escribe `home_order` en todos los días
  de cada tarjeta (`guardarOrdenHome`, `src/lib/ordenEventos.ts`): si había números
  repetidos o eventos sin número, intercambiar dos valores no arreglaría nada (mismo
  criterio que los banners). Va directo a `supabase` y no por `updateEvent`, que dispararía
  una recarga por cada fila; se recarga UNA vez al final (`refreshEvents`).
- **Las flechas no cruzan la frontera de agotados**: un agotado no se puede subir por
  encima de uno a la venta (en la home no se vería), así que ese botón se deshabilita.
- **"Volver al orden por fecha"** borra todos los números (con confirmación).
- Sin la migración corrida, mover una tarjeta muestra "Falta correr la migración v32"; la
  home sigue por fecha. La escritura es de `is_manager()` (admin y operador, v22).
- **Pendiente de decidir si molesta**: los agotados no se pueden fijar arriba aunque el
  staff quiera (por ejemplo, una fiesta "agotada" que se usa como prueba social).

### El panel se quedaba en 1000 usuarios (tope de Supabase)

El contador de usuarios del Dashboard se clavó en **1000** aunque la gente se seguía
registrando. Supabase (PostgREST) **corta cada respuesta en 1000 filas sin dar
error**: la lista simplemente termina. No era sólo el número: la pestaña Usuarios
dejaba afuera a todos los registrados después, y Entregas (y el Excel) iban a perder
ventas en la primera venta masiva que pasara las 1000.

`src/lib/traerTodo.ts` pide de a páginas con `.range()` y un orden estable
(`created_at` + `id`). Corta con una página **vacía** y no con "llegaron menos de
1000", así sigue andando si el tope del proyecto cambia. Lo usan `loadUsers`
(AuthContext), `fetchDeliveries` y `fetchBirthdays`.

> **Regla:** cualquier lista del panel que pueda pasar las 1000 filas va por
> `traerTodo`. Un `.select()` suelto sobre una tabla que crece es este mismo bug
> esperando su fecha.

### El sidebar del panel cortaba el botón de cerrar sesión

Reportado con una captura: el bloque de sesión quedaba partido contra el borde
de abajo. **No era un tema de alturas sino la trampa clásica de flexbox**: un
hijo con `flex-1` **no se encoge por debajo de su contenido**, porque su
`min-height` es `auto`. Con el sidebar en `h-screen`, la lista de pestañas se
quedaba con su alto natural y empujaba al pie fuera de la pantalla.

Medido antes, en 1280×800: el bloque de sesión terminaba en **818 px** con 800
de alto. La lista pedía 556 y no cedía los 18 que faltaban.

`min-h-0` la deja encogerse y `overflow-y-auto` le da scroll propio, así en una
pantalla baja **se scrollean las pestañas y no se pierde el pie**. El pie y el
logo van `flex-shrink-0`: el que cede tiene que ser la lista, que es la única
que puede scrollear.

| viewport | lista con scroll | ¿se corta? |
|---:|---|---|
| 600 | sí | no (584) |
| 800 | sí | no (784) |
| 1200 | no | no (1184) |

> **Apareció recién ahora porque la lista creció.** Con 2 pestañas (el operador
> antes de v22) sobraba lugar; con 9 y el bloque de sesión abajo, 800 px de
> alto ya no alcanzan. Cualquier pestaña nueva lo habría destapado igual.

> **Se midió montando `AdminShell` suelto**, que es puramente presentacional
> —recibe todo por props— así que se puede renderizar fuera de `/admin` sin
> sesión. Vale la pena recordarlo: es la única parte del panel que se puede
> verificar sin credenciales.

### El encuadre del flyer también es de la fiesta

La pantalla de fiesta dejaba afuera el reposicionamiento de la imagen, y el
agujero se midió solo. El flyer de la Expo es **800×1000** y la tarjeta de la
home es 4:3: se recorta el **40 % del alto**. El autor acomodó a mano el del
primer día (`x: 27, y: 100`, para que se viera el line-up) y los otros dos
quedaron centrados.

> **Por qué eso iba a romperse solo.** La tarjeta de la home usa el flyer del
> **primer día que todavía venda** (`agruparEventos`). Mientras el viernes
> tuviera entradas se veía bien; el día que se agotara, la tarjeta pasaba al
> sábado y **el encuadre saltaba al centro** sin que nadie tocara nada. Un bug
> con fecha de aparición, que es la peor clase.

Si el flyer es uno solo para toda la fiesta, **el recorte también tiene que
serlo**: pasó a la sección compartida, al lado de la imagen, y se escribe en
todos los días. Al editar se toma del primer día, que es el que la tarjeta está
usando.

> **`EventCardPreview` e `ImageEditorControls` salieron de `Admin.tsx` a
> `CamposEvento.tsx`** (~300 líneas). Duplicar la lógica de arrastre y zoom era
> garantizar que algún día las dos se comportaran distinto, e importarlas de
> `Admin.tsx` habría vuelto a armar el import circular que ese archivo existe
> para evitar. Es el mismo movimiento que ya se había hecho con `TicketsEditor`.

> **La vista previa muestra los datos de la FIESTA** —su nombre y el rango de
> fechas— y no los del primer día: es lo que va a decir la tarjeta de la home,
> y mostrar otra cosa sería encuadrar contra una referencia que no existe.

### La fiesta también se EDITA como una sola cosa

La primera versión de `FiestaFormModal` sólo creaba, y el agujero se vio en el
mismo día: el autor cargó los tres días de la Expo y después quiso sumarles el
ABONO. Con la fiesta ya creada eso era **editar tres eventos a mano**, tildando
el mismo tipo y escribiendo el mismo precio tres veces, sin nada que garantice
que quedaran iguales. Terminó borrando los tres para rehacerlos.

> **Una pantalla que sólo sirve para crear deja el problema donde estaba.**
> Todo lo que es "de la fiesta" —el nombre, el flyer, el lugar, la cuenta, el
> abono— nace compartido y se mantiene compartido; que se pueda definir de una
> vez pero no corregir de una vez es una asimetría que no tiene defensa.

La misma pantalla toma ahora un grupo opcional y, si viene, **actualiza** en
vez de crear. Lo compartido se escribe en todos los días; lo de cada día
—fecha, line-up, entradas— sigue siendo suyo.

- **Un solo estado (`fiesta`) para las dos cosas**: `true` = crear, un array =
  editar ese grupo. Con dos banderas sueltas queda la puerta abierta a que las
  dos estén prendidas y no se sepa cuál gana.
- **Día existente → `updateEvent`; día nuevo → `createEvent`.** Así se le
  pueden agregar días a una fiesta que ya existe sin elegir antes qué se va a
  hacer.
- **Los abonos se filtran de la lista de entradas de cada día también al
  editar**: si quedaran ahí se verían dos veces y se podrían cambiar por dos
  lados.
- **No se pueden quitar días desde acá.** Borrar un día es borrar un evento,
  que puede tener entregas cargadas (FK `restrict`) y es sólo del admin. Se
  hace desde la lista, donde el borrado ya avisa lo que corresponde. Agregar
  días sí.

**En la lista de eventos, un día agrupado tiene dos botones**: "Editar" (ese
día) y "Editar fiesta" (los N días). Sin esa distinción a la vista, cualquiera
entra por el primero y vuelve a hacer el trabajo tres veces.

### Las sugerencias se aceptan con Tab

Varios campos del panel proponen un valor y lo muestran en gris —el nombre de
cada día de una fiesta, la dirección de la página del evento—. Eso era
**decorativo**: para usarlo había que retipearlo entero. Pedido del autor: que
se complete con **Tab**, como en una terminal.

`useAceptarConTab` (en `components/admin/CamposEvento.tsx`) **sólo secuestra
Tab cuando hay algo que completar**: campo vacío y sugerencia disponible. En
cualquier otro caso Tab navega como siempre, que es lo que espera quien se
mueve por el formulario con el teclado, y **`Shift+Tab` nunca se toca** —va
hacia atrás, ahí completar no tiene sentido—.

Después de aceptar **el foco se queda en el campo**: lo normal es querer
ajustar lo que acaba de entrar, y un segundo Tab ya navega porque el campo dejó
de estar vacío. Verificado con teclas reales: primer Tab completa y retiene el
foco, segundo Tab pasa al campo siguiente con el valor intacto, `Shift+Tab`
navega sin completar.

> **La pista ("apretá Tab para completar") aparece sólo donde aplica.** Una
> leyenda permanente al lado de un campo ya lleno es ruido; con tres días en
> pantalla serían tres.

> **En la dirección de la página el placeholder pasó a mostrar la dirección
> REAL** que va a quedar (`expo-fiesta-octubre-vie-16`) en vez de describirla
> ("se arma sola con el nombre"). Se calcula con `claveDeGrupo`, el espejo en
> JS de `slugify()` (v25). **La corrección no depende de que coincidan**: si no
> se acepta la sugerencia, el trigger la arma igual.

> **El campo del nombre del día tuvo que salir a su propio componente**, porque
> `useAceptarConTab` es un hook y no se puede llamar dentro del `.map()` de los
> días. Es la tercera vez en el proyecto que la regla de los hooks empuja a
> separar un pedazo de formulario.

### Dos asperezas del formulario de compra y del de evento

**El bloque de la transferencia saltaba 337 px bajo el dedo.** Estaba
condicionado a `isFormValid` y además abierto en el modal, así que para quien
NO tiene cuenta aparecía justo al escribir el **primer dígito del teléfono**
—el último campo que le queda—: medido, el cuerpo del modal pasaba de 576 a
913 px de golpe. En un celular, con el teclado abierto y el navegador
reacomodando el scroll, eso se siente como que el campo "te cortó", que fue
exactamente como lo reportó el autor. Ahora va **siempre presente y plegado**:
medido después, 0 px de crecimiento. De yapa, el comprador puede ver a dónde
transfiere antes de cargar sus datos.

> **No se pudo reproducir la pérdida de foco en sí.** Se probó en la página y
> en el modal, con eventos sintéticos y con teclado real, midiendo
> `document.activeElement` y la identidad del nodo tecla por tecla: el foco
> nunca se perdió y el input nunca se remontó. Lo que sí se midió es el salto
> de 337 px. Si con esto sigue pasando, el siguiente sospechoso es el teclado
> del teléfono real, que no se puede emular acá.

**El campo "Fiesta de varios días" no explicaba el modelo.** El autor cargó un
evento y escribió **"16 de Octubre"** como nombre de la fiesta, esperando
agregar los otros días desde ahí. Es un error razonable: el campo está al lado
de la fecha y la pantalla habla de días. Tres cambios:

- **La explicación va ARRIBA del campo**, no debajo. Debajo no se leyó.
- El nombre pide ser **"el de la fiesta, no el del día"**, con
  `EXPO FIESTA OCTUBRE` de ejemplo en vez de un placeholder genérico.
- **Si lo que se escribe parece una fecha, avisa** ("16 de Octubre", "17/10",
  "24 de Agosto"). Avisa y no bloquea: un nombre es libre.

> **Falta el ABONO.** RedTickets, que es el modelo que pidió el autor, ofrece
> además de los días sueltos un pase para toda la fiesta. En este modelo —cada
> día es un evento y se compra por separado— un pase de 3 días no tiene dónde
> vivir. Se puede resolver sin código cargándolo como un **tipo de entrada
> "ABONO" en uno de los días**; si alguna vez tiene que ser de verdad, hay que
> decidir a qué evento pertenece la venta.

## 6.0 El cartel de las tarjetas (sin migración)

"15% OFF en todas las tarjetas de eventos activos". Lo primero que hay que
entender es lo que **no** es:

> **Es una ETIQUETA, no un descuento.** El precio que se carga en el evento ya
> viene con el 15% aplicado. Si esto se cargara como una promo de verdad (v21),
> el sitio restaría el porcentaje **otra vez** sobre un precio que ya lo tiene:
> una entrada de $1.000 se vendería a $850. El autor lo aclaró justo a tiempo;
> la primera lectura fue tratarlo como una promo, que era el camino equivocado.

Por eso vive en `site_settings` (v19) y no en `ticket_promos`: son dos cosas
que se parecen en la pantalla y no tienen nada que ver abajo — **una pinta, la
otra cobra**. Y por eso no hizo falta ninguna migración, que es exactamente lo
que v19 anticipó ("la próxima bandera global no va a necesitar otra
migración").

- Clave `cartel_eventos`, texto libre de hasta 24 caracteres. Vacío = sin
  cartel. **Es texto y no un booleano de "15%"**: mañana es "2x1",
  "ÚLTIMAS ENTRADAS" o "PREVENTA" sin tocar una línea.
- Se muestra en la **misma pila** que las promos, arriba de todo y hasta tres
  carteles. Para el comprador son lo mismo —una oferta— y distinguirlos
  visualmente sería resolver en la cara pública un problema que es interno.
  Donde sí se dice fuerte es en el panel.
- Sólo en eventos **a la venta**: con el evento agotado el velo tapa todo igual.
- **Lectura pública y escritura sólo admin**, como todo `site_settings`: el
  operador no toca la cara pública del sitio (v22).

**`ThemeContext` pasó a ser el lector de `site_settings`**, no sólo del tema.
El archivo se sigue llamando así porque el tema sigue siendo su trabajo
principal y renombrarlo tocaba siete imports sin cambiar nada. Dos detalles:

1. **Una sola suscripción de realtime para toda la tabla**, repartida por clave.
   El filtro era `key=eq.theme`; con dos claves, un segundo canal sobre la misma
   tabla sería gastar una conexión por cada bandera que se agregue.
2. **El `DELETE` deja `new` vacío y la clave viene en `old`.** Sin mirar los
   dos, borrar la fila del cartel lo dejaría puesto en las pestañas abiertas
   hasta que alguien recargue.
3. **`loading` es del TEMA y no espera al cartel.** Una tarjeta sin su etiqueta
   medio segundo no se nota; el sitio entero sin color, sí.

### El precio tachado = la comisión de ticketera

Al lado de cada precio va tachado **lo que esa entrada costaría en una
ticketera**. Clave `comision_ticketera` en `site_settings`, un solo número
para todo el sitio.

> **Qué es el 15%, porque el nombre decide el diseño.** No es un descuento que
> ODÍSEA hace: es el **cargo por servicio que cobran las plataformas de venta**
> (MiEntrada, RedTickets). Una entrada de $600 allá sale $690 porque le suman
> su 15%; acá sale $600 porque se vende directo. Eso es lo que dice "15% OFF",
> y por eso **es el mismo porcentaje en todos los eventos**: la comisión no
> depende de la fecha.

De ahí salen tres cosas que de otro modo parecen arbitrarias:

- **La cuenta es `precio × 1,15`**, no `precio ÷ 0,85`. No es la fórmula de un
  descuento mal aplicada: es literalmente cómo la ticketera calcula lo que
  cobra.
- **El número tachado es un precio REAL**, el de la competencia, no un "precio
  de lista" inflado para que la rebaja parezca más grande. Esa distinción es
  justo la que mira la ley de relaciones de consumo.
- **Vive en los ajustes del sitio y no en cada evento**, porque es uno solo
  para todos.

> **Esto se entendió mal la primera vez y conviene dejarlo escrito.** Leí el
> "15% OFF" como un descuento nuestro, calculé que de $690 a $600 el cliente
> "sólo" lee 13% y llegué a poner en el panel un botón que ofrecía subir el
> recargo a 18% para que el 15% fuera "verdadero". **Eso habría inflado el
> precio de comparación por encima de lo que una ticketera cobra**, que es
> exactamente el problema legal que se quería evitar. El botón se sacó. La
> lección: cuando un número de la cara pública no cierra, la explicación puede
> estar en el negocio y no en la aritmética.

**Es COSMÉTICO y eso es una invariante, no un detalle.** `conComision` y
`totalConComision` existen sólo para pintar: el TOTAL, el bloque de la
transferencia y el mensaje de WhatsApp siguen saliendo de `subtotal` y
`total`, que no se tocaron. Si alguna vez el tachado se cuela en el mensaje,
el vendedor cobra de más.

- **Por unidad y después multiplicado** (y no al revés): redondear la suma
  puede dar un peso de diferencia con la suma de los redondeos, y entonces el
  total no coincidiría con lo que dice cada fila.
- **El tachado del total ya cubre las dos cosas**, porque sale del bruto con
  la comisión encima: la comisión que acá no se cobra y las promos de v21. Sin
  comisión configurada se cae al comportamiento anterior —tachar sólo cuando
  hay promo— así que no cambia nada de lo que ya existía.
- Va en **los cuatro lugares donde se muestra un precio**: las filas de
  entrada, el total, el "Desde $X" de la página del evento y el selector de
  "Compra Directa". Ese último se había pasado por alto en la primera vuelta y
  apareció probando el flujo entero en el navegador.

> **"Ahorrás $X" pasó a la misma línea que "Total" en la página.** Apilado
> costaba 16 px, y medido, eso era exactamente lo que había agregado de scroll
> a una pantalla que v25 dejó justa. En el modal sigue apilado: ahí el cuerpo
> scrollea y los 16 px no se pagan. Medido antes y después: 22 px de scroll
> con el tachado apagado, 22 con el tachado prendido.

### Sección "Promos activas" fuera de la home (sin migración)

`PromosActivasSection` ya no se monta en `pages/Index.tsx` (pedido del cliente,
nov-2026): repetía lo que muestran las tarjetas de eventos y la pastilla del
hero (`PromoDestacada`, que sigue). El componente queda en el repo; volver a
ponerla es agregar `<PromosActivasSection />` entre `CuentaRegresiva` y
`EventsSection`.

### Tarjeta negra de Black Friday (sin migración)

`EventCard`: si el evento tiene **vigente** una promo cuyo nombre contiene
"Black Friday" (sin importar mayúsculas), la tarjeta pasa a negro (`.evento-black`
en `index.css`, que redefine las variables de color dentro de la tarjeta y le gana
al tema estacional). Lleva una franja sobre el flyer con "BLACK FRIDAY" y el
porcentaje **sacado del nombre** de la promo ("BLACK FRIDAY 30% OFF" → "30% OFF").
El botón dice "Comprar · 30% OFF" en vez del cartel del sitio, y esa promo no
repite su pastilla celeste. Las demás tarjetas siguen con el cartel de siempre
("15% OFF").

El % sale del nombre y no del descuento real a propósito: se anuncia contra el
precio de ticketera (con comisión). 20% sobre $1000 = $800 contra $1150 ≈ 30%.
Se apaga sola cuando vence la promo. Sin número en el nombre, la franja dice
sólo "Black Friday".

**Mientras Black Friday esté vigente en algún evento, TODAS las tarjetas a la
venta van en negro** (`modoBlack`, lo calcula `EventsSection`): las que no tienen
la promo muestran el cartel del sitio en grande ("BLACK FRIDAY 15% OFF"). Es
sólo cómo se ven: el precio no cambia (el 15% ya está en el precio cargado).
Quedan normales las agotadas, los teasers y, si no hay cartel cargado, las que
no tienen la promo. La promo se reconoce con `esBlackFriday` (`ticketPromos.ts`).

## 6.1 Promo cumpleaños en el sitio (sin migración)

La card 02 de `PromosSection` era un link fijo a WhatsApp ("Quiero info"). Ahora abre
`BirthdayPromoModal`, que **exige cuenta**: sin sesión el modal muestra sólo el paso de
login/registro (`AuthPromptStep` sin `onContinue`) y no hay forma de reclamar el beneficio
como invitado. Con sesión, el form se autocompleta del perfil (nombre, fecha de nacimiento,
email, teléfono; el documento sale del perfil y no se vuelve a pedir), se adjunta la **foto
del frente de la cédula** y la solicitud se carga como `pendiente` (ver v16 abajo). Si el
cumple **no** cae en la ventana de ±15 días **avisa pero deja enviar** (mismo criterio que
v14).

> **La vía de WhatsApp se sacó** (antes el modal armaba un mensaje con los datos y la foto se
> pasaba por el chat). Motivo: por WhatsApp la cédula queda en un chat, la solicitud no tiene
> dueño en la base y el staff tenía que retipearla. Ahora hay **un solo camino desde el
> sitio** —la solicitud del cliente registrado—; el staff **sigue pudiendo cargar a mano** en
> la pestaña Cumpleaños a quien no tenga cuenta. `AuthPromptStep` conserva la opción de
> invitado como **opcional** (`onContinue`), porque la compra de entradas sí la usa.

> `daysBirthdayToEvent` (en `BirthdayPromoModal`) replica la regla de la RPC
> `can_claim_birthday_promo` (±15 días) pero **corrige el salto de año**: la RPC compara el
> cumple contra el año del evento, así que un cumple del 28/12 con evento del 05/01 le da
> ~357 días en vez de 8. El modal prueba los años vecinos. La RPC sigue con el bug y la usa
> el modal de compra (`birthday_promo_claims`, cooldown 90 días) — pendiente de arreglar.

**v16 — El cliente registrado carga su propia solicitud.** Un usuario **con cuenta** envía la
solicitud desde el sitio (con la foto del documento) y entra como **`pendiente`** hasta que el
staff la apruebe. Es la **única** vía de autogestión. Dos decisiones que explican el diseño:

1. **Sólo registrados.** Abrirle el insert a `anon` sería exponer a escritura pública una
   tabla con documentos y fechas de nacimiento más un bucket de fotos de cédula. Con cuenta,
   cada fila tiene dueño (`user_id = auth.uid()`) y el abuso es rastreable.
2. **Nunca directo a la lista.** Si el cliente escribiera en la lista verificada, se perdería
   la diferencia entre lo que el staff validó y lo que afirma un desconocido.

DB: `status` (`pendiente`/`aprobado`/`rechazado`), default **`aprobado`** para que lo ya
cargado no cambie. El `with check` de `birthdays_insert_own` es lo que hace segura la
autogestión: fuerza `user_id = auth.uid()`, `status = 'pendiente'` y `gift_given = false`
—sin lo último, un usuario podría insertarse el regalo como ya entregado—. `select` propio sí;
**update y delete del dueño, no** (una vez enviada la solicitud es del staff). Dos índices
únicos parciales frenan las repetidas (van dos porque `event_id` es nullable y los NULL no
colisionan entre sí). Storage: las fotos pasan a `{uid}/archivo.jpg` y la política nueva sólo
deja **escribir** en la carpeta propia — **leerlas sigue siendo exclusivo del staff**, ni el
dueño puede volver a bajar la suya. La foto se sube **al enviar**, no al elegirla: si cierra
el modal antes, no queda un archivo huérfano que el cliente no puede borrar.
UI: pestaña Cumpleaños con un tercer filtro **"A revisar"** (badge en rojo si hay algo) +
botones Aprobar/Rechazar; las listas de regalo muestran sólo `aprobado`. **Rechazar borra
(v17).**

## 6.2 Cargar la entrega pegando el mensaje de WhatsApp (sin migración)

El flujo real de una venta era: el cliente manda por WhatsApp el mensaje que **el propio
sitio le armó**, el staff lo pasaba a un Excel a mano y además lo retipeaba en la pestaña
Entregas. Ahora hay un botón **"Pegar mensaje"**: se pega el texto (Ctrl+V), se muestra
**qué se entendió** y al confirmar se abre el form de entrega de siempre con todo cargado.

**El formato vive en un solo archivo, `src/lib/purchaseMessage.ts`**, con
`buildPurchaseMessage()` (lo usa `TicketPurchaseModal`) y `parsePurchaseMessage()` (lo usa el
panel) **pegados uno al lado del otro**, compartiendo las etiquetas en la constante `MSG`. La
razón es concreta: si el armado cambia en un archivo y el parser queda en otro, el importador
se rompe **en silencio** —una carga que sale vacía, sin ningún error—. Al tocar el mensaje,
tocar los dos lados de una vez.

Decisiones del importador (`PasteMessageModal` en `Admin.tsx`):

- **No escribe en la base.** Deja el form pre-cargado (`DeliveryPrefill`) y guarda el staff.
  Así el importador no duplica la validación, el aviso de duplicado ni el vínculo al perfil.
- **Corta el bloque de la transferencia antes de buscar etiquetas.** El mensaje trae
  `Documento:` (del cliente) y `Documento del titular:` (de *nuestra* cuenta de cobro, v13).
  Sin ese corte se carga la cédula del titular como si fuera la del comprador.
- **Limpia el sello del chat** (`[12/9/26, 21:03] Juan: ` al principio de cada línea), que
  aparece cuando se copian varios mensajes o se exporta el chat. El nombre del remitente se
  saca sólo si lo que sigue no es una etiqueta conocida, para no comerse `Nombre completo:`.
- **`parseMoney`**: `$1.500` es 1500 (miles, como se escribe en Uruguay) y `1500,50` es
  decimal. La regla es cuántos dígitos quedan después del último separador.
- **El desglose por tipo de entrada va a Notas** ("2 General · 1 VIP"): `ticket_deliveries`
  sólo tiene `quantity` y `value`, así que si no se perdería qué compró cada uno. El documento
  también va ahí (la tabla tiene la columna `document_id`, pero el form nunca la expuso).
- Cruza el evento por nombre sin tildes ni mayúsculas (si no lo encuentra, se elige a mano) y
  el email contra los perfiles, para enganchar el `user_id` y el badge "Registrado" (v10).

**La promo de cumpleaños NO viaja en este mensaje, y es la única asimetría entre
`buildPurchaseMessage` y `parsePurchaseMessage`.** El modal de compra tenía un botón
"Aplicar promo cumpleaños" que insertaba en `birthday_promo_claims` y escribía la línea
`PROMO CUMPLEAÑOS APLICADA` en el texto. **Se sacó entero** —botón, banner, chequeo de
elegibilidad y las funciones `checkBirthdayPromo`/`claimBirthdayPromo` de `AuthContext`,
que no las usaba nadie más—. El motivo es de negocio y no de código: el beneficio se
reclama **sólo** desde la sección Promociones, con la foto del documento, y queda
`pendiente` hasta que el staff lo apruebe (6.1 y v16). El botón del modal salteaba esa
aprobación: cualquiera con la fecha de nacimiento a mano le mandaba al vendedor un
mensaje afirmando un descuento que nadie había validado.

> **Sacar sólo la línea del texto habría sido peor que dejarla.** Ese es exactamente el
> bug que había antes de esto (el banner decía "aplicada" y el mensaje no decía nada, así
> que se cobraba el precio lleno). O va el camino entero o no va ninguno.

> El **parser sigue detectando** la etiqueta aunque el sitio ya no la escriba. Puede quedar
> algún mensaje viejo sin mandar en el teléfono de alguien; si el staff lo pega, el dato se
> ve en el resumen en vez de perderse en silencio. La tabla `birthday_promo_claims` queda
> en la base con lo ya reclamado: no se borra nada, sólo dejó de escribirse.

> El plegado de tildes (`foldText`) se subió de `UserSearchSelect` a `src/lib/utils.ts`, que
> ahora lo comparten el buscador y el parser. Usa `\p{M}` y no un rango `[U+0300-U+036F]`
> a propósito: el rango obliga a escribir marcas combinantes en el fuente, que se pegan al
> carácter anterior en cualquier editor.

## 6.3 Tema Halloween (sin migración)

El tema que prende el interruptor de v19. Vive entero en `[data-theme="halloween"]`
dentro de `src/index.css`: **ningún componente sabe que este tema existe**, sólo se
redefinen tokens. Con el tema apagado el sitio queda exactamente como estaba —
verificado: fondo blanco, Inter Tight, logo negro, cero nodos de decoración.

**Paleta** (del flyer de "Halloween Colonia" y de la referencia de la calabaza): noche
verde azulada `#0B1D22` de fondo, hueso `#E8EFEE` de texto, calabaza `#FA7A1E` de acento
y un verde espectral `#4FD1B3` como secundario. El acento casi no se mueve porque **el
naranja de ODÍSEA ya era el de la calabaza**: lo que cambia es el fondo, y por eso el tema
no se lee como un disfraz pegado encima. El rojo de error se **aclara** a `#FF5A47`:
`#E54B3C` se lee bien sobre blanco pero queda apagado sobre la noche.

**Contraste:** `--accent-foreground` pasa a tinta oscura y `.btn-celeste` dejó de usar
`text-white`. Blanco sobre `#FA7A1E` da **2.7:1** y no pasa; la tinta da 7:1. El mismo
cambio en el badge de fecha de `EventCard`. En la paleta base el token sigue siendo
blanco, así que ahí no cambia nada.

**Tipografía — Creepster, pero sólo en la vidriera.** `--font-scream` es un token aparte
de `--font-display` y se define **únicamente** bajo `[data-surface="vidriera"]`, que
ThemeContext pone sólo en `/`. El motivo es concreto: `.title-sport` lo usan **todas** las
páginas —"INICIAR SESIÓN", los encabezados de Términos, los números del dashboard—, así
que ponerlo en la raíz del tema metía una tipografía de terror justo donde la persona
tiene algo que completar. El color del tema sí llega a registro, login y perfil; la
tipografía no. Creepster trae un solo peso, así que el `font-black` y el tracking negativo
que le sientan a Inter Tight se corrigen en el mismo selector. (Se verificó que la fuente
trae los acentos del español: sin eso, la Í de "ODÍSEA" caía a Inter Tight y se veía rota.)

**Vista previa por URL:** `?tema=halloween` fuerza un tema sólo para quien abre ese link,
sin escribir en la DB ni en el cache. Sin esto, la única forma de ver cómo quedó era
prenderlo **para todos** — que es exactamente la prueba que uno quiere hacer antes de
prenderlo. El panel sigue mostrando el tema guardado (`siteTheme`), no el de la vista previa.

**Decoración: qué se intentó y por qué se sacó.** `SpookyLayer` llegó a tener murciélagos
cruzando, hojas cayendo, ojos que seguían el cursor y una luna, todo dibujado a mano en SVG y
repartido en tres planos de profundidad. **No funcionó y se quitó entero** (queda en el commit
`945b51b`). Tres motivos, y el tercero es el que importa para el futuro:

1. **Tapaba las cards.** La capa estaba en `z-30`, o sea por encima del contenido, así que los
   bichos cruzaban por delante de las tarjetas de evento. Error de diseño, no de ajuste.
2. **Iba demasiado rápido.** El plano "frente" cruzaba la pantalla en ~7 segundos y las hojas
   giraban 720° en 4.
3. **Una figura dibujada a mano en SVG tiene un techo bajo.** Se probó agregando planos,
   desenfoque, dos recortes de hoja, velocidades y direcciones distintas: seguía leyéndose como
   calcomanías sobre un color liso. No es un problema de cantidad ni de parámetros. **Si alguna
   vez se quiere atmósfera, va por una imagen real de fondo, no por más SVG.**

Queda sólo el **grano** de película (`.spooky-grano`, `z-40`, estático, `mix-blend-mode:
overlay` para conservar los negros). Sobrevive porque no es una figura sino una textura: no
tiene silueta que pueda verse mal, no se mueve, y estar por encima del contenido no molesta
porque no tapa nada. No se anima a propósito — obligaría a repintar la pantalla entera 60 veces
por segundo por algo que nadie nota conscientemente.

> **Dos trampas encontradas por el camino, por si se vuelve a animar algo.**
>
> `animationiteration` **burbujea**: las capas internas con animación propia (unas alas que
> aletean cada 0.4s) suben su evento al contenedor, y un handler que resortea al recibirlo se
> dispara dos veces por segundo, dejando al elemento clavado en el arranque. Hay que filtrar
> con `e.target !== e.currentTarget`.
>
> Un `animation-delay` **positivo** deja al elemento visible y quieto en su posición natural
> —el borde de la pantalla— hasta que le toca arrancar. Eso es lo que hacía que "aparecieran
> todos en el borde". Se resuelve con retrasos **negativos** (entra ya a mitad de recorrido) y
> `animation-fill-mode: backwards`.

**Animaciones con Lottie (`SpookyLottie`).** Después de que la decoración en SVG a mano
fracasara, la conclusión fue que **el dibujo no puede salir de acá**. Lottie reproduce
animaciones exportadas de After Effects por ilustradores; el componente sólo las pone en
pantalla. Las dos las eligió el autor en LottieFiles (filtro **Free** = *Lottie Simple License*:
uso comercial permitido, sin atribución obligatoria).

**Bandada de murciélagos (`SpookyBats`) — HOY SIN USO, ver v27.** Estaba en el hero clásico, que se sacó. Cuatro, a distintas alturas, tamaños,
velocidades y direcciones — uno solo y quieto en un rincón se lee como un sticker pegado, que
fue el primer intento. **Van lentos**: el más rápido tarda ~38s en cruzar (la decoración vieja
lo hacía en 7 y se sentía agresiva). Los **tres tonos** —negro, gris y blanco— salen de pisar
por CSS los rellenos que Lottie escribe en el SVG, así no hace falta un `.json` por color; el
negro va más grande y más opaco porque sobre la noche casi no se ve. El ancho llega por
variable (`--bat-ancho`) y el CSS lo acota con `min(..., 38vw)`: responsivo sin un `@media`
aparte.

**Arañas (`SpookySpiders`, en la sección de eventos).** Dos grupos con reglas distintas:

- **Una cuelga del título** "PRÓXIMOS EVENTOS", cambiando de letra en cada ciclo. Es la única que
  se muda. Antes también se anclaba a las tarjetas y quedaba en lugares raros — el autor lo
  describió como que "hacía lo que quería".
- **Tres cuelgan por DEBAJO de las tarjetas**, quietas, en colores distintos y a alturas
  escalonadas. El hilo nace detrás de la card (van en `z-0`) y sólo asoma la araña por abajo, así
  que no tapan nada.

> **La caja de la animación NO es el bicho, y el bicho se mueve.** Ésta es la trampa del archivo
> y costó tres intentos. Primero: el dibujo ocupa sólo del 5% al 23% de su contenedor y el 77% de
> abajo está vacío, porque la telaraña cuelga muy por encima del viewBox — calcular el alto del
> contenedor para "llegar" a un punto deja la araña flotando. Segundo, y menos obvio: **la araña
> sube y baja por el hilo durante el ciclo**, así que medir un solo fotograma da un valor que no
> vale para el resto y la deja colgando lejísimos del anclaje.
>
> La solución es recorrer el ciclo con `goToAndStop` (16 muestras) y quedarse con **los dos
> extremos**, porque cada grupo necesita uno distinto: la del título se ancla al **promedio** —así
> oscila alrededor del borde de las letras— y las de abajo al **mínimo**, que es su punto más
> alto, para no meterse nunca detrás de la tarjeta.
>
> La medición va sobre los `path` y **no** sobre `getBBox()`: los rects de los `path` llevan
> aplicadas las transformaciones de Lottie, mientras que `getBBox()` devuelve coordenadas sin
> transformar, fuera del viewBox.

> **Se observa la sección con `ResizeObserver`, no la ventana.** Las tarjetas llegan de Supabase
> **después** de que la araña termina de cargar (su `.json` es local e instantáneo), así que en la
> primera medición no hay ninguna card y las de abajo se quedaban sin posición, fuera de pantalla.
> Cuando los eventos aparecen, la sección cambia de alto y el observer dispara el recálculo. De
> paso cubre el redimensionado y el apilado en celular, así que reemplaza al listener de `resize`.

> **Cuidado con el "negro".** Los colores se pisan por CSS sobre los rellenos del SVG (igual que
> los murciélagos: una silueta plana por variante, sin un `.json` por color). El primer intento
> usó `#071A21`, que sobre el fondo del tema (`#0B1D22`) da contraste **1.05**: invisible. El tono
> oscuro es un gris azulado `#2C4B55` — contraste 1.85, se lee como araña oscura de verdad.

Medir el DOM resuelve la responsividad sola: en celular las tarjetas se apilan y todo se
recalcula, sin un `@media` que mantener. Se recalcula también al cambiar el tamaño de ventana.

**Iconos monocromos sobre botón claro.** El logo de WhatsApp es un PNG **blanco** (medido:
`rgb(254,254,254)`). En la paleta base el botón `btn-techno` es tinta oscura y se lee perfecto;
con el tema, "tinta" es el hueso y el botón queda claro, así que el icono **desaparecía**. Se
invierte por CSS, acotado a `.btn-techno`: el mismo logo en el footer sí está sobre fondo oscuro
y ahí tiene que seguir blanco.

**La regla que todas respetan, y que la decoración anterior no respetaba: van DETRÁS del
contenido.** Los murciélagos viven en `z-0` dentro del hero —la única sección sin tarjetas—. La
araña va en `z-0` contra el `z-10` del contenedor de eventos: cuando le queda una tarjeta
delante, **gana la tarjeta**. Verificado forzándola encima de una card: los cuatro puntos de
muestra resuelven a la tarjeta.

**Peso.** El runtime va en su propio chunk y se consulta **primero el JSON**: si no está, la
función retorna **antes** del `import`, así esos 300 KB no se descargan nunca. Con brotli —lo
que sirve Vercel— el total agregado es ~82 KB: murciélago 2, araña 16 (ese JSON es repetitivo y
comprime ×25), runtime 64.

> **Para cambiar una animación:** bajar el `.json` de lottiefiles.com y reemplazar el archivo en
> `public/`. Si distrae, lo primero que se toca es la **opacidad**, después la velocidad (prop
> `speed`). El `fetch` **no** usa `cache: "force-cache"`: el navegador se quedaría con la
> animación vieja al cambiarla. Y el `catch` **avisa por consola en desarrollo** — un catch mudo
> acá ya costó un rato de no entender por qué el contenedor quedaba vacío.

**Sonido (`src/lib/spookySound.ts` + `SoundToggle`):** apagado por defecto, con la
preferencia guardada. Tres restricciones lo definen: el navegador **bloquea el audio
automático** (por eso el AudioContext se crea recién al tocar el altavoz, que es el gesto
que lo habilita); nadie quiere sonido que no pidió en un sitio que **vende entradas**; y
los sonidos cortos se **sintetizan con Web Audio**, sin archivos ni licencias. Al restaurar
la preferencia de una visita anterior se arma un escuchador de un solo uso para el primer
gesto —si no, el botón diría "prendido" y no sonaría nada— y ahí no suena el golpe de
confirmación, que salido de la nada sobresalta.

> **El ambiente necesita un archivo y es opcional.** `public/halloween-ambiente.mp3`
> (viento, aullido lejano). Sintetizarlo con osciladores suena a módem, así que tiene que
> ser un audio real **libre de derechos**. Si el archivo no está, el `error` del elemento
> `<audio>` apaga esa parte y **no se vuelve a intentar**: los sonidos de interacción andan
> igual. Hoy no está puesto.

**Las cards en el tema.** Se encienden por dentro con un `box-shadow` **inset** y no con una
capa `::after` encima: una sombra interior se pinta sobre el fondo pero DEBAJO del contenido,
así que no le tira naranja al texto ni a los botones. Queda algo prendida siempre, porque en
celular no hay hover y si el efecto dependiera sólo de él desde un teléfono no existiría; se
intensifica con `:hover`, `:focus-within` y `:active`. La foto lleva viñeteado para que deje de
ser un rectángulo pegado sobre la noche (en `z-1`; la fecha y el sello van en `z-2` o quedarían
tapados). El CSS se engancha de clases propias (`.evento-card`, `.evento-media`, `.evento-fecha`,
`.evento-agotado`, `.promo-card--destacada`) y **nunca de utilidades de Tailwind**: esas clases
existen para pintar, no para identificar una variante, y usar `:not(.bg-celeste)` para detectar
la promo destacada ya generó selectores raros en el build.

**Barrido de contraste.** `--accent-foreground` existe para esto: blanco sobre el naranja del
tema da **2,7:1**. Se reemplazó `text-white` por `text-accent-foreground` en los seis lugares que
lo tenían junto a `bg-celeste` (header, footer, promos, ErrorBoundary, botones) — quedan en 7:1.
En la paleta base el token sigue siendo blanco, así que ahí no cambió nada. El sello AGOTADO usa
un rojo propio y profundo, porque el `--charrua` del tema es claro a propósito (para que un error
grite sobre la noche) y con blanco encima no se leería.

**Sin parpadeo al cargar: dos arreglos, dos causas.** (1) El `data-theme` se ponía al
instante pero el CSS de la app no estaba en el primer cuadro —en dev Vite lo inyecta por JS,
y aun en producción React tiene que montar—, así que el navegador pintaba su blanco por
defecto. Hay un `<style>` **crítico** en `index.html` con el fondo del tema; es el único lugar
donde `--papel` y `--tinta` están duplicados como hex, porque tiene que funcionar antes de que
exista la hoja que define los tokens. (2) Para el visitante **nuevo** el valor tardaba ~600ms
en llegar (medido) y ningún truco de cliente lo evita: el dato no está. El plugin `bakeTheme`
de `vite.config.ts` lo lee **en tiempo de build** y lo escribe en el `<html>`, así el primer
cuadro sale correcto sin depender de la red. Falla en silencio: si Supabase no contesta
durante el build no inyecta nada y el sitio se comporta como antes — un deploy no se cae
porque no se pudo averiguar un color. En ejecución `localStorage` y la consulta lo siguen
pisando, así que cambiar el tema sin redeployar sigue andando. Por esto el script inline ahora
también **quita** el atributo (antes sólo lo ponía): hace falta en `/admin` y para cuando la
base dice `base` pero el build trae otro tema.

**El sonido viene PRENDIDO** (decisión del autor). El navegador igual no deja sonar nada hasta
el primer gesto —Chrome y Safari lo prohíben—, así que el altavoz aparece prendido y el audio
arranca cuando la persona toca algo. Se escuchan tres tipos de gesto porque un scroll con la
rueda **no** cuenta como activación. Quien lo apaga (se guarda un `"0"`) no se lo vuelve a
encontrar prendido.

**Tipografía en las pantallas de entrada.** `ENTRADA_PATHS` (en `ThemeContext`) es la lista
explícita de rutas que llevan Creepster: la home, login, registro, recuperar y reset. Es una
lista y no "todo menos el panel" porque en esas pantallas `.title-sport` marca **un solo
título corto**, mientras que en Términos, Privacidad y Perfil marca **cada encabezado de
sección** — ahí una tipografía de terror vuelve ilegible un texto legal. Los formularios no se
tocan: etiquetas, campos y errores siguen en Inter Tight, que es donde la legibilidad decide
si alguien termina de registrarse. **La misma lista está duplicada en el script de
`index.html`**: si no coinciden, el título parpadea de Inter Tight a Creepster al montar React.

**Bloques que se invierten (`.bloque-invertido`).** El footer y la tarjeta de "Hablá con
nosotros" usan `bg-tinta text-papel` a propósito: en la paleta base son una banda oscura sobre
papel blanco. Con el tema, invertir daba una banda **clara** sobre la noche — un slab blanco
enorme al pie. Se arregla intercambiando los dos tokens **sólo dentro del bloque**: el markup
no cambia, cambia qué significan esas palabras ahí adentro. Por lo mismo, el velo de
**AGOTADO** pasó de `bg-tinta/65` a `bg-velo/70`: tiene que oscurecer la foto siempre, y con
el tema "tinta" es el hueso, así que la aclaraba.

**v17 — Rechazar una solicitud la borra.** El `status = 'rechazado'` de v16 era un registro
que **ninguna lista mostraba** pero que **sí sumaba en las tarjetas de totales** (el resumen
contaba `rows`, las listas `verified`): el panel decía que había cumpleañeros cargados que no
aparecían en ningún lado. Encima guardaba la foto de una cédula de alguien a quien se le
rechazó la solicitud. Ahora el botón ✕ llama a `deleteBirthday` (fila + foto del documento) y
el resumen cuenta sólo `aprobado`. No se pierde nada: los índices únicos de v16 sólo miran
las pendientes, así que la persona ya podía reenviar una corregida. El estado `rechazado`
salió del `check` de la DB y del tipo `BirthdayStatus`. **La migración incluye un `select`
previo con las rutas de las fotos a borrar a mano en Storage**: borrar la fila no borra el
archivo del bucket.

> **Retención:** las fotos de documento se guardan **sin plazo de borrado**. Fue una decisión
> explícita del autor, tomada después de plantearle un job de limpieza a 30/90 días. Si
> alguna vez se quiere un vencimiento, el molde es el `pg_cron` de `v8_cleanup_unconfirmed`.

### Formularios en los temas oscuros: desplegables, fecha y el teléfono que se cerraba

- **Las listas de los `<select>` salían blancas** con el texto claro del tema encima. Esa
  lista la dibuja el navegador, no la página: `color-scheme: dark` en los temas oscuros
  (`index.css`) la pinta en oscuro, junto con calendarios y scrollbars, y las `option`
  llevan además color explícito para Chrome en Windows. **Sin librería**: un desplegable
  propio en celular es peor que el nativo (que abre la rueda del sistema) y sumaría peso.
- **La fecha de nacimiento es `CampoFecha`** ("dd/mm/aaaa" con teclado numérico) en
  Registro, Perfil y la promo de cumpleaños. El `type="date"` nativo tomaba el idioma del
  navegador (pedía "mm/dd/yyyy" en un Chrome en inglés) y obligaba a ir mes por mes
  hasta 1995. Hacia afuera sigue hablando en ISO; incompleta o inexistente (31/02)
  devuelve "" y queda inválida para el navegador, así `required` frena igual. Los
  `type="date"` del panel no se tocaron.
  **El calendario sigue estando** (pedido del autor, después de la primera versión que
  lo había sacado): un `type="date"` transparente encima del ícono de la derecha. Tocarlo
  directo es lo que abre el selector en iOS; en escritorio además se llama a
  `showPicker()`. Lo elegido se escribe en el campo como si se hubiera tipeado.
- **El teléfono suelto de la compra se cerraba con cada dígito.** Con sesión y sin
  teléfono en el perfil aparece ese campo; se mostraba mientras el teléfono estuviera
  **vacío**, así que el primer número lo desmontaba y el teclado se cerraba. Ahora se
  decide una vez, al cargar el perfil (`telefonoSuelto`). Misma familia que los hooks
  después de un return: una condición que depende de lo que el propio campo está
  editando.

### Temas Navidad y Año Nuevo (sin migración)

Dos temas más en el interruptor de v19: `navidad` (pino de noche, rojo y dorado) y
`anio-nuevo` (negro y dorado). Se prenden desde **Apariencia** y antes se pueden ver con
`?tema=navidad` o `?tema=anio-nuevo`. El id va sin ñ porque el script de `index.html` sólo
acepta `[a-z-]`. No hizo falta migrar: `site_settings` no valida el valor a propósito.

- **Un tema nuevo se agrega en cinco lugares:** `SITE_THEMES` y `THEME_LABELS`
  (`siteSettings.ts`), los tokens y lo específico en `index.css`, el fondo en el `<style>`
  crítico de `index.html`, `fondos` en `bakeTheme` (`vite.config.ts`) y `THEME_SWATCHES` en
  `Admin.tsx`. TypeScript avisa sólo si falta el último.
- **El rojo de Navidad va claro y con texto oscuro.** El mismo token pinta botones y texto
  chico: con rojo profundo y letra blanca las etiquetas rojas quedan en 3,5:1 sobre el pino.
  Medido así: 4,57 sobre el fondo y 5,18 el texto del botón. Sobre una tarjeta da 4,09, que
  alcanza para texto grande pero no para letra chica. Año Nuevo queda por encima de 7:1.
- **`--resplandor`** es el brillo interior de las cards. En Navidad es dorado porque rojo
  sobre verde daba un marrón embarrado.
- **`ClimaTema`** es un canvas en `z-index: -1` (por eso el contenedor de `Index` lleva
  `isolate`: sin esa clase su `bg-background` lo taparía). Se ve donde la sección es
  translúcida (la de eventos); las de fondo `bg-papel` lo tapan. Sólo en la home.
  (La primera versión eran puntos de CSS en baldosas; se reemplazó por lo de abajo.)

#### Efectos de fin de año (`src/efectos/motorEfectos.ts`)

Pedido del autor: "mejor calidad, efectos, copos más gráficos". Todo en UN canvas, sin
librería (~8 KB, 3,5 KB gzip) y **bajado después del `load` con el navegador libre**, igual
que la decoración de Halloween.

- **Navidad:** copos en tres profundidades —lejos chicos y nítidos, cerca grandes,
  transparentes y rápidos—, algunos **cristales de seis puntas** que giran, viento que
  cambia en ráfagas, y **bokeh** (luces cálidas desenfocadas rojas, doradas y verdes).
- **Año Nuevo:** un **"2027" de lamparitas** de marquesina (se escribe el texto en un canvas
  aparte y se toman los puntos del BORDE de cada número) que se prenden en ola, **fuegos
  artificiales** espaciados (cohete que sube y explota) y **burbujas de champagne**.
- **Nada dibujado a mano como silueta**: cada partícula se pinta una vez en un sprite y
  después sólo se copia. Es lo que lo hace barato y parejo.
- Menos partículas en celular, resolución topeada en 1,5x, `requestAnimationFrame` (se
  frena solo en segundo plano), y con `prefers-reduced-motion` un cuadro quieto.
- **Guirnalda** (`Guirnalda.tsx`): lamparitas colgando del borde del menú, multicolor en
  Navidad y doradas en Año Nuevo. SVG medido al ancho real, cada una titila con su ritmo
  (sólo `opacity`). Va dentro del `<Header>`, sólo en `/`.
- **"EVENTOS" en dorado con destello** (`.highlight-celeste` de los `.title-sport` en la
  vidriera): gradiente metálico recortado al texto que se cruza cada 7 s.
- **Cuenta regresiva al 2027** (`CuentaRegresiva.tsx`, sólo Año Nuevo, debajo del hero):
  real, hacia la medianoche del 31 en Uruguay. Después dice "¡Feliz 2027!" hasta el
  mediodía del 1° y desaparece.
- **Confeti al comprar** (`estallido()`): en Año Nuevo, al tocar "Enviar por WhatsApp" sale
  confeti dorado del botón. Va DESPUÉS de abrir WhatsApp para no demorarlo; en el celular
  casi no se ve porque se abre la app.
- **No se pudo ver animando**: el panel del navegador de pruebas está oculto y ahí
  `requestAnimationFrame` no corre. Se verificaron cuadros quietos (celular y escritorio) y
  que el motor se baja aparte.

#### Música de los temas (`MusicaTema.tsx`)

Viene **apagada** y la prende quien quiere (una canción que arranca sola en un sitio que
vende entradas espanta, y el navegador igual la bloquea hasta el primer toque). Sin el
archivo, el botón no aparece. Los archivos van en `public/` y **tienen que ser libres de
derechos**: `navidad-musica.mp3` y `anio-nuevo-musica.mp3` (mp3 de 1-3 MB, que se pueda
repetir en loop).

> **Cargados (5/11/2026), los dos de Pixabay Music:** `navidad-musica.mp3` = "Merry
> Christmas" de *atlasaudio* (1,5 MB) y `anio-nuevo-musica.mp3` = "New Year Background" de
> *tunetank* (4,4 MB). Se bajan recién cuando alguien toca el botón; el chequeo de que
> existen es un `HEAD`, que no baja la canción.

Dónde buscar:

- **Música:** Pixabay Music (pixabay.com/music, se puede usar gratis y sin citar). Un
  villancico "tradicional" está libre como melodía, pero cada GRABACIÓN tiene sus propios
  derechos: usar la de Pixabay, nunca una de Spotify o YouTube.
- **Animaciones:** LottieFiles (lottiefiles.com, filtro *Free*, licencia Lottie Simple:
  uso comercial sin atribución). El proyecto ya sabe reproducirlas (`SpookyLottie`).
- **Sonidos sueltos:** Freesound (freesound.org, filtrar por licencia **CC0**).

> **Las arañas abrían ~1.700 px de vacío con cualquier tema que no fuera Halloween, también
> con el normal.** Su `position: absolute` vive en el CSS de Halloween, pero
> `SpookySpiders` se montaba siempre y sus cajas de 420 px quedaban en el flujo. Medido en
> celular: 4.335 px de página contra 2.655. Era un bug esperando a que se apagara Halloween;
> ahora se monta sólo con ese tema.

> **El título de la promo destacada no se leía en los temas oscuros** (`text-tinta` claro
> sobre el acento). Se corrige con `.promo-card__titulo` y no cambiando `--tinta` en toda la
> tarjeta: eso dejaba el botón oscuro sobre oscuro y la flecha desaparecía.

**El tema cambia la paleta, no el contenido.** Los banners y los flyers son imágenes que se
cargan desde el panel: sin banners de Navidad, el hero sigue mostrando los que estén activos.

**No se probó** la pestaña Apariencia con una sesión real de admin: sólo compila.

---
## 6.4 Rendimiento de la landing

PageSpeed (móvil) daba **66/100**. Todo lo de abajo se midió sobre el sitio real antes y
después; ningún número es estimado.

**Imágenes: 990 KB → 277 KB (−72%).** Los flyers se suben a Supabase Storage tal como los manda
el diseñador —hasta 533 KB— y se muestran a 318 px. Supabase tiene habilitado el endpoint de
transformación (`/storage/v1/render/image/public/…?width=&quality=`), que redimensiona al vuelo y
**negocia WebP por el `Accept` del navegador**. `src/lib/imagenes.ts` arma esa URL más un `srcset`
de 320/480/640/960 con `sizes`, así el celular baja la variante chica. No hay que resubir nada.

> **`resize=contain` no es opcional: sin eso el servidor RECORTA.** El modo por defecto de
> Supabase es `cover`, que rellena la caja pedida cortando lo que sobra. Con `?width=480` a
> secas sobre un flyer vertical de 800×1000 **no escala**: devuelve `480×1000`, o sea le corta
> los dos costados al dibujo, y después el CSS lo recorta otra vez contra el 4:3 de la tarjeta.
> Se veía un pedazo del medio del flyer. Sólo se salvaban los **cuadrados**, porque ahí el
> ancho pedido ya era mayor que el original y no había nada que recortar — por eso mirando una
> sola imagen el problema puede no aparecer. Medido con `contain`: proporción intacta y **menos
> peso** (70 KB contra 134), porque el recorte conservaba el alto completo de 1000 px. Los
> cuatro flyers a 480w pasan de 277 a **151 KB**. Verificado por píxeles: el encuadre recortado
> se desviaba 29/255 del original y con el arreglo se desvía 2 (ruido de recompresión).

> El `<img>` lleva `width`/`height` explícitos. **No fijan el tamaño** —de eso se encarga el CSS—
> sino la proporción, para que el navegador reserve el espacio antes de que llegue la foto. Sin
> eso la tarjeta salta al cargar, que era el "salto de layout" que marcaba PageSpeed. Son la
> proporción de la **caja** (4:3, la del `aspect-[4/3]` del contenedor), no la del flyer: el
> encuadre lo decide `object-fit`/`object-position`, que es donde el admin lo ajusta.

**Iconos: −82 KB.** El logo de WhatsApp eran dos PNG de 360×360 mostrados a **16×16**. Ahora es
`WhatsAppIcon`, un SVG en línea con `currentColor`. De paso resolvió solo un parche: el PNG blanco
desaparecía sobre el botón claro del tema y había un `filter: invert(1)` para taparlo. Un icono
que hereda el color del texto no puede volver a tener ese problema.

**Fuentes.** Los imports genéricos de `@fontsource` traen los **seis** subsets (cirílico, griego,
vietnamita…): 43 bloques `@font-face`, 14,8 KB del CSS que bloquea el render, en un sitio en
español. Pasan a `latin-NNN.css`: **43 → 7** bloques, el CSS baja de 102,9 a 89,8 KB.

> **No se sacó el peso 800** aunque no tenga usos como clase de Tailwind (sí lo usa la regla base
> de los `h1..h6`). El navegador **sólo descarga las fuentes que efectivamente usa**, así que ese
> archivo nunca se bajaba: quitarlo ahorraba 300 bytes de CSS y arriesgaba cambiar el grosor de
> los títulos. `font-display: swap` ya estaba — lo pone `@fontsource`.

**Caché.** Los archivos de `/assets/` llevan hash de contenido en el nombre y Vercel los servía
con `max-age=0, must-revalidate`: cada visita repetida revalidaba el bundle entero. El bloque
`headers` de `vercel.json` los pasa a un año + `immutable`. Los de `/public/` **no** llevan hash,
así que van a una semana con `stale-while-revalidate` — un año ahí sería una trampa: cambiar la
animación o el audio no llegaría nunca. `index.html` sigue sin cachearse: lleva el tema escrito
por `bakeTheme` y es lo que apunta a los assets con hash.

**JS de la carga inicial: 297 KB → 173 KB (−42%).** `manualChunks` parte el bundle por librería —
hacía falta para diagnosticar (con 741 KB en un archivo no se ve qué pesa) y ayuda al caché, ya
que el código de terceros deja de invalidarse cada vez que se toca una línea del sitio. Con la
división a la vista aparecieron dos cosas que no tenían por qué estar en la carga inicial:

- **libphonenumber (35 KB).** `EventCard` ya difería `TicketPurchaseModal`, pero `PromosSection`
  lo importaba **directo** para la card "Precio Directo", así que la cadena entraba igual. Los dos
  modales pasan a `lazy` + `Suspense`.
- **lottie-web (77 KB).** Es decoración y arrancaba a los 33 ms. Ahora espera a
  `requestIdleCallback`: medido, llega a los **4741 ms**, con la página ya usable.

> **Trampa de `manualChunks`:** no alcanza con quitarle el nombre a un chunk dinámico. Sin un
> `return` explícito, `lottie-web` caía en el `return 'vendor'` final — y `vendor` **sí** se
> precarga, así que la decoración se colaba en la carga inicial escondida ahí (medido: vendor pasó
> de 49 a 128 KB antes de que me diera cuenta).

**Hilo principal.** Dos cosas nuestras lo estaban cargando:

- **El grano tenía `mix-blend-mode: overlay`.** Conservaba mejor los negros, pero un blend sobre
  una capa fija a pantalla completa obliga al navegador a recomponer **todo lo que hay debajo** en
  una sola capa, en cada pintado — carísimo para una textura que casi no se nota. Ahora es
  opacidad plana (0.035); sobre fondo oscuro el resultado es prácticamente igual.
- **Los ocho Lottie corrían siempre.** Lottie dibuja cada cuadro desde JavaScript, así que cada
  instancia cuesta hilo principal esté o no en pantalla — y las ocho nunca se ven juntas.
  `SpookyLottie` ahora las pausa con un `IntersectionObserver` (margen de 200 px para que no se
  vea "arrancar" al entrar) y con la pestaña en segundo plano. Medido en el hero: **3 de 4 arañas
  pausadas**; al bajar a eventos se invierte.

> **Las imágenes de 5-11 MB de `src/assets/` NO se publican.** Vite sólo empaqueta lo que se
> importa, y de esa carpeta se importan cuatro archivos. El resto (`sunset.png`, `saltocarru.png`,
> las fotos de carrusel…) son ~59 MB de peso muerto **del repo**, no del sitio: molestan al clonar,
> no al visitante. Se pueden borrar, pero no cambian el rendimiento.



## 6.5 Los modales del sitio público (`ModalShell`)

Los tres modales de la cara pública —compra de entradas, promo de cumpleaños y el
selector de evento de "Compra Directa"— repetían a mano su propio `fixed inset-0
z-50`. Ahora comparten `src/components/ModalShell.tsx`, y el motivo no es el
ahorro de líneas.

**El bug: el modal de compra se abría DENTRO del carrusel.** El velo oscurecía
sólo la franja de las tarjetas y el panel quedaba, medido, a **935 px del borde
de arriba** en un celular de 360×740 — o sea fuera de la pantalla. La causa no
está en el modal sino arriba: las secciones aparecen al hacer scroll con
`opacity-0 translate-y-12`, y **un ancestro con `transform` deja de ser el
viewport para el `position: fixed` de sus hijos**; `inset-0` se resolvía contra la
tarjeta del evento. Es una regla del CSS y no un detalle de Tailwind: vale igual
para `filter`, `perspective`, `backdrop-filter`, `contain` y `will-change`, así
que **cualquier animación que se agregue mañana lo vuelve a romper**. La única
solución estable es sacar el modal del árbol: va por `createPortal` a
`document.body`, donde no hay ancestros transformados.

> **Regla:** un modal nuevo va por `ModalShell`. Nunca un `fixed inset-0` suelto
> dentro del árbol de la página.

Lo que la cáscara resuelve de una vez para los tres:

- **Hoja completa en celular, diálogo centrado de `sm:` para arriba.** El 99% del
  tráfico entra desde el teléfono; ahí un diálogo flotante con márgenes
  desperdicia pantalla y deja el contenido apretado.
- **`h-[100dvh]` y no `100vh`.** En Safari de iOS `100vh` cuenta la barra de
  direcciones que está tapando la pantalla, así que el borde de abajo —donde vive
  el botón de enviar— queda debajo de ella. En un navegador sin `dvh` la
  declaración se descarta y el `items-stretch` del padre lo estira igual: se
  degrada solo, sin `@supports`.
- **Se traba el scroll del fondo** mientras está abierto, y se restaura lo que
  había (no "auto"): si alguna vez hay dos modales encadenados, el de adentro no
  tiene por qué devolverle el scroll a la página al cerrarse.
- **Cierra con Escape y tocando el velo.** El cierre por velo escucha `mousedown`
  y compara `e.target === e.currentTarget`: con `click`, seleccionar texto adentro
  y soltar afuera cerraba el modal.

**Encabezado fijo, cuerpo que scrollea.** El panel es `flex-col` + `overflow-hidden`
y **el que scrollea es el cuerpo**, no el panel. El encabezado era `sticky` con
`p-6` y el título en `text-2xl`: medido en 360 px se comía **157 px, el 23% del
modal**, y un nombre de evento largo lo hacía crecer todavía más. Ahora son 76 px.

**El total y el botón de comprar van en un pie fijo.** Vivían al final del
contenido que scrollea, así que en un celular quedaban debajo del pliegue: había
que bajar hasta el fondo para ver cuánto se estaba por pagar y para poder enviar.
En un flujo que cobra plata eso tiene que estar siempre a la vista. Lleva
`env(safe-area-inset-bottom)` para despegarse de la barra de gestos del iPhone.

> **Ningún campo de formulario baja de 16px en celular.** Safari de iOS hace
> **zoom** sobre cualquier `input`/`textarea`/`select` con fuente menor, y ese zoom
> descoloca la pantalla entera. `.input-techno` pasó a `text-base sm:text-sm`, así
> que el arreglo alcanza a **todos** los formularios del sitio (registro, login,
> perfil), no sólo al modal; en escritorio el tamaño no cambia. `ui/input.tsx` ya
> lo hacía —viene así de shadcn, por este mismo motivo— y `ui/textarea.tsx` se
> alineó.

**Objetivos táctiles de 44×44.** Los botones de cerrar (40×40) y los de cantidad
(32×32) quedaban por debajo del mínimo de las guías de accesibilidad; con el pulgar
se fallan. Verificado por DOM: cero controles por debajo de 44 px en los tres
modales.

**En celular la fila de cada entrada se apila.** Nombre y precio arriba, el
contador abajo: con los dos en la misma fila, un nombre como "Backstage +23" se
partía en dos líneas contra el contador. De `sm:` para arriba vuelven a ir en
línea. Mismo criterio en el selector de evento.


## 6.6 Arranque en celular: pantalla vacía y hilo trabado

La queja fue concreta: *"abre primero la web en blanco y está 10 segundos para
cambiar al estilo halloween, todo trabado al principio"*. Lo primero que se
descartó es lo que parecía: **el tema NO llega tarde**. Medido en producción, el
HTML sale en 252 ms ya con `data-theme="halloween"` escrito por `bakeTheme`, y el
`<style>` crítico pinta el fondo oscuro en el primer cuadro. También se verificó
que `odiseaoficial.com` y `www.` sirven el mismo build (hay **dos proyectos de
Vercel** apuntando al mismo repo, así que valía la pena mirarlo).

La causa real es estructural: **el HTML no tiene nada que pintar**. Es
`<div id="root"></div>` vacío, así que hasta que no se bajan, parsean y
**ejecutan** ~574 KB de JavaScript (react 139 + vendor 157 + supabase 156 +
radix 45 + router 12 + app ~64) no existe el sitio. Más 90 KB de CSS que bloquea
el render. En una conexión de escritorio eso son 1,3 s; en un celular con datos
móviles y CPU lenta, los 10 s que reportó el autor.

**Pantalla de arranque (`#arranque` en `index.html` + `OcultarArranque`).** No
acelera la carga: hace que lo primero que se vea sea la marca sobre el fondo del
tema en vez del vacío. Se pinta apenas el navegador lee el `<body>` porque no
depende ni del CSS de la app ni de una línea de JavaScript — el logo va como
`background-image` desde el `<style>` crítico, y así además se baja **sólo la
variante del tema activo** (los `email-logo-*.png` de `/public` son byte a byte
los mismos que `src/assets/odisea-logo-*.png`).

> **Va FUERA de `#root`, y eso no es un detalle.** Adentro, React lo borra de
> golpe al montar; y como el hero arranca en `opacity 0` con un fundido de 700 ms,
> entre una cosa y la otra queda un parpadeo de pantalla vacía. Superpuesto y con
> su propio fundido de 600 ms, los dos se cruzan.

> **Nada de `requestAnimationFrame` para destaparlo.** Fue el primer intento,
> buscando la garantía de que el navegador hubiera pintado. Se rompía: los `rAF`
> **no corren en una pestaña en segundo plano**, así que quien abriera el sitio en
> una pestaña de fondo se encontraba el telón tapando todo al volver. Se detectó
> probando el build real: el telón quedaba sin la clase, en `opacity 0.55`, encima
> del contenido. Un `useEffect` solo alcanza —corre después del commit, o sea con
> el DOM real ya escrito— y no tiene ese modo de falla.

> **Tiene un seguro de 15 s en CSS puro.** Si el JavaScript nunca llega a correr
> (bundle caído, red cortada a la mitad), el telón se destapa solo en vez de dejar
> la pantalla tapada para siempre. En una carga normal no se ve nunca.

**El blanco que seguía apareciendo: la hoja de estilos bloqueaba al propio telón.**
Un `<link rel="stylesheet">` en el `<head>` **bloquea el render**: el navegador no
pinta NADA hasta tenerlo. Eso incluía al `<style>` crítico y a `#arranque`, que
existen justamente para que se vea algo enseguida — o sea que la pantalla quedaba
en blanco durante toda la descarga de 91 KB de CSS. Rápido en escritorio, lento en
un celular con datos móviles: exactamente la diferencia que se reportó.

> **La pista que lo confirmó.** El logo del telón es un `background-image` del CSS
> crítico, y se pedía recién a los **240 ms**, después de que la hoja externa
> terminara a los 211. Si el CSS inline hubiera podido pintar por su cuenta, ese
> pedido habría salido con el parseo del HTML.

`cssNoBloqueante` (en `vite.config.ts`) reescribe esa etiqueta a `media="print"`
con `onload="this.media='all'"`: el navegador la baja sin bloquear y la aplica al
terminar. Medido después del cambio: el logo pasa a pedirse a los **19 ms**, en
paralelo con el CSS en vez de después.

> **Tres cosas lo hacen seguro, y ninguna sobra.** (1) El telón tapa la pantalla
> hasta que React monta. (2) `OcultarArranque` **espera explícitamente** a que la
> hoja esté aplicada antes de levantarlo —mientras no cargó queda en
> `media="print"`—, con un respaldo por tiempo para que un error de red en el CSS
> no deje el telón puesto. (3) El `<noscript>` deja la etiqueta bloqueante de
> siempre para quien tenga JavaScript apagado, que es para quien el `onload` nunca
> corre. Hay margen de sobra igual: la hoja son 91 KB contra ~574 KB de JavaScript.
> Verificado también que el sitio **no tiene CSP**, que es lo que rompería un
> `onload` en línea.

**`bakeTheme` aprovecha que conoce el tema para dos cosas más.** Escribe
`<meta name="theme-color">` —en Android, Chrome pinta su propia barra con ese
valor, y sin él queda clara aunque el sitio sea oscuro, que también se lee como
"aparece blanco"— y un `<link rel="preload" as="image">` del logo del telón, que si
no el navegador recién descubre al calcular estilos.


**Los ocho Lottie parseaban 1660 KB de JSON.** Cada instancia hacía su propio
`fetch` + `json()`: cuatro murciélagos (16 KB) y cuatro arañas, y el `.json` de la
araña pesa **399 KB**. El `fetch` lo deduplicaba el caché HTTP, pero el **parseo**
—que es lo caro y corre en el hilo principal— se pagaba entero las ocho veces. Eso
era buena parte del "todo trabado". Ahora se baja y se parsea **una vez por
archivo** (`cacheAnimaciones` en `SpookyLottie`): medido, **1660 KB → 415 KB** y 8
pedidos → 2.

> **Cada instancia recibe una COPIA (`structuredClone`).** Lottie escribe estado
> interno dentro del objeto que se le pasa, así que compartir el mismo entre cuatro
> reproductores es justo la clase de bug que aparece en el segundo y el tercero.
> Clonar sigue siendo mucho más barato que volver a parsear. Verificado en el build:
> las ocho animaciones renderizan.

> **Un fallo de red no queda cacheado.** Si se cayó la red un segundo, la próxima
> instancia tiene que poder reintentar; por eso el `catch` borra la entrada.

**La decoración espera al evento `load`, no sólo al idle.** El `timeout: 4000` del
`requestIdleCallback` es un piso, no un techo: en un celular lento la página
todavía se está montando a los 4 s, así que la decoración arrancaba **encima** del
trabajo crítico. Medido en producción: los ocho `.json` empezaban a los 856 ms, no
"con la página ya usable" como pretendía 6.4.

> **Lo que NO se tocó, y por qué.** Sacar `supabase` (156 KB) del arranque es lo
> siguiente en la lista, pero `AuthContext` lo necesita al montar y diferirlo
> significa renderizar la app sin estado de sesión: es un cambio de arquitectura, no
> un ajuste. Y en `vendor` (160 KB) no hay una ganancia fácil: se revisó si
> `react-hook-form` y `zod` se estaban colando —el molde de la trampa de `lottie`—
> y no, porque el único que los importa es `src/components/ui/form.tsx`, que **no lo
> usa nadie** y por lo tanto nunca entra al bundle.


## 6.8 SEO

**El punto de partida, medido en Google real, no supuesto.** El sitio ya salía
**primero** en "odisea fiesta" y "odisea oficial". Posicionar nunca fue el
problema; el problema era qué decía el resultado y qué NO aportaba el sitio:

> **ODÍSEA**
> ODÍSEA es una productora de eventos de música en Uruguay.

Y algo peor, visible en la misma búsqueda: el resumen de IA de Google armaba las
"Próximas Fechas" de ODÍSEA citando **Instagram y MiEntrada**, y MiEntrada salía
segunda mostrando fecha, hora y lugar. **Google ya sabía las fechas, pero las
aprendía de terceros**, porque el `<body>` que recibe un bot es
`<div id="root">` vacío.

**Título y descripción.** El título nombra la categoría ("fiestas", "música
electrónica") porque nadie busca la marca sin conocerla, y la descripción nombra
las ciudades donde hay fechas, que es como busca alguien de la zona. Se cortan
cerca de los 60 y 160 caracteres: más largo, Google trunca. Se **borró**
`<meta name="keywords">`: Google la ignora desde 2009 y encima nombraba
Montevideo, que no es donde ODÍSEA hace fechas.

> **`document.title` en `Index.tsx` pisaba todo.** Había un
> `document.title = "ODÍSEA WEB"` en un efecto: el título escrito para Google
> duraba hasta el primer render de React. Google ejecuta JavaScript, así que
> podía quedarse con el pisado. **El título de la home vive en `index.html` y en
> ningún otro lado.**

**Open Graph.** Faltaba `og:image` entera, y el sitio se comparte por WhatsApp:
cada link salía pelado. WhatsApp, Instagram y Facebook **no ejecutan
JavaScript**, así que las meta tags son todo lo que reciben. Hoy apunta al logo
cuadrado (360×360); con un archivo de 1200×630 se cambia esa URL y las dos
medidas de al lado.

**Datos estructurados horneados en el build (`bakeEventos` en `vite.config.ts`).**
Mismo molde que `bakeTheme` —consultar Supabase en tiempo de build— porque ya
estaba resuelto. Inyecta un `Organization` y un `Event` por evento vigente, más
un `<noscript>` con la lista de fechas en texto plano. Se hornea y **no** se
inyecta desde React justamente porque React no lo ven ni WhatsApp ni Instagram.
Falla en silencio como `bakeTheme`: un deploy no se cae porque no se pudo listar
una fiesta.

> **El precio: los datos son del último deploy.** Los eventos se editan desde el
> panel sin redeployar, así que uno nuevo no aparece hasta el próximo push. Es
> aceptable —las fechas se cargan con semanas de anticipación— y la alternativa
> no la verían los que comparten el link.

> **Sólo se listan los eventos que no pasaron y no están finalizados.** Un evento
> viejo en los datos estructurados es peor que no tener nada: Google muestra una
> fecha pasada como si fuera la próxima.

> **`eventStatus` NO es donde va "agotado".** Ese campo es para cancelado,
> pospuesto o movido. Un evento agotado sigue programado; que no queden entradas
> se dice en `offers.availability` con `SoldOut`.

> **Hay que escapar `</` dentro del JSON-LD.** Esa secuencia cierra la etiqueta
> `<script>` aunque esté dentro de un string JSON.

**El sitemap no existía.** `/sitemap.xml` devolvía `text/html`: el rewrite de la
SPA (`vercel.json`) le sirve el index a cualquier ruta que no sea un archivo
real. Ahora `seoEstatico` lo emite en el build —un archivo de verdad le gana al
rewrite, igual que `robots.txt`, que funcionaba porque está en `public/`— y
`robots.txt` lo declara y bloquea `/admin`, `/perfil` y `/auth/`.

**Los comentarios del HTML se publicaban.** Vite no los borra, así que los
bloques que explican el telón de arranque y el script del tema viajaban en cada
carga — y como el `<body>` es una SPA vacía, esos comentarios eran literalmente
**el único texto** que un extractor encontraba en la home. Se borran del build
(HTML de 16,4 a 10,8 KB); en el fuente quedan, que es donde sirven.

> **Trampa al inyectar en el HTML: `String.replace` reemplaza la PRIMERA
> ocurrencia.** El primer intento usaba `.replace("<body>", …)` y la primera
> `<body>` del fuente está **dentro de un comentario** (el que explica el telón).
> El `<noscript>` terminaba adentro del comentario y después el limpiador lo
> borraba junto con él: no fallaba, simplemente no aparecía. Se ancla a
> `<div id="root"></div>`, que no puede estar duplicado, y se avisa por consola
> si un ancla no está.


## 6.9 El panel en el celular

El panel se hizo pensando en una pantalla grande y se notaba. Con el operador
viendo 2 pestañas se toleraba; desde v22 ve 7 y el admin 9, así que lo que antes
era incómodo pasó a ser inusable.

**La navegación va en un `Sheet`, no en una tira.** El sidebar era
`flex md:flex-col` con `overflow-x-auto`: en el teléfono quedaba una fila de
botones con scroll horizontal, donde no se ve dónde termina ni dónde estás
parado. Ahora en celular hay una barra superior **`sticky`** —con listas largas,
tener que subir hasta arriba para cambiar de pestaña era la mitad del problema—
y el menú se desliza desde el costado con las 9 verticales. De `md:` para
arriba no cambió nada.

> **No se agregó ninguna librería.** `sheet.tsx`, `drawer.tsx`,
> `dropdown-menu` y `tabs` ya estaban instalados de shadcn y sin usar. Y hay un
> motivo más fuerte que el ahorro: `manualChunks` manda cualquier dependencia
> nueva al chunk `vendor`, que **sí se precarga en la landing** — una librería
> de tablas serían 40-200 KB que baja todo el que entra a ver una fiesta.

**Tarjetas en celular, tabla en escritorio.** Eventos y Usuarios eran tablas con
`min-w-[720px]`, o sea scroll lateral. Ahora siguen el patrón que Entregas y
Cumpleaños ya usaban.

**Los modales.** Tres de los nueve (tipo de entrada, cuenta y evento) se abrían
como un diálogo flotante con `p-4` **también en el teléfono**, desperdiciando
pantalla. Pasan a hoja completa con `h-[100dvh]`, y el encabezado baja de
`p-6`/`text-2xl` a `px-4 py-3`/`text-lg` en celular: medido en la cara pública,
esa combinación se comía 157 px, el 23 % del modal. Los botones de cerrar pasan
de 40 a 44 px, el mínimo táctil.

> **`ModalAdmin` envuelve a `ModalShell`, no lo copia.** El panel no tiene el
> problema del ancestro con `transform` que obligó a portar los modales públicos
> (§6.5), pero todo lo demás que ModalShell resuelve —`100dvh` en iOS, trabar el
> scroll del fondo, cerrar con Escape y con el velo— hace falta igual. Un segundo
> shell era garantizar que uno de los dos se quedara atrás. **Los 6 modales
> restantes todavía no se migraron**: mover el botón de guardar a un pie fijo lo
> saca del `<form>` y hay que engancharlo con `form="id"`. Es su propio PR.

**Usuarios: filtros, ficha y export.** Era un buscador de texto y 7 columnas, y
mostraba menos de la mitad de lo que la base guarda (faltaban teléfono, país,
departamento y foto). Ahora hay 10 filtros —rol, país, departamento, con o sin
teléfono, edad, mes de cumpleaños, antigüedad, si compró, estado de la promo de
cumpleaños y si tiene foto—, cinco ordenamientos y export CSV de lo filtrado.

> **`profiles` es la única tabla del panel que se cruza con las otras dos**
> (`ticket_deliveries.user_id`, `birthday_signups.user_id`) y ese cruce no se
> usaba en ningún lado: "¿este tipo ya compró alguna vez?" no tenía dónde
> contestarse. La ficha ahora muestra qué compró, cuánto gastó y en qué quedó su
> promo de cumpleaños. **Los cruces se piden aparte y si fallan la lista se
> muestra igual**: son datos de adorno para esta pantalla, y romper la pestaña
> entera sería cambiar un problema chico por uno grande.

> **Los desplegables de ubicación se arman con los usuarios que hay, no con el
> catálogo.** La primera versión usaba `getCountry(f.pais)?.states`, y
> `getCountry("")` devuelve `undefined`: **mientras no eligieras un país la
> lista de departamentos quedaba vacía**. Abrías "Departamento", veías sólo
> "Todos" y parecía roto — así lo reportó el autor. Y para un panel donde
> prácticamente todos son de Uruguay, obligar a elegir "Uruguay" antes de poder
> elegir "Colonia" es un paso escondido que nadie adivina. Armarlos desde los
> datos arregla eso y dos cosas más: **ninguna opción ofrecida puede dar cero**
> —el catálogo trae 19 países de los que se usan dos o tres— y los perfiles
> anteriores a v3, que tienen `country` y `state` en NULL, dejan de ser
> **imposibles de listar**: van bajo "Sin país cargado", que necesita un valor
> centinela porque en un `<select>` el string vacío ya significa "Todos".
> **La foto del documento NO se muestra en la ficha**, a propósito. Vive en un
> bucket privado y se abre sólo desde la pestaña Cumpleaños con una URL firmada
> de 5 minutos (v12). Una cédula no se muestra "de paso".

> **La edad se calcula cortando el string ISO.** El `calcAge` viejo hacía
> `new Date("1990-05-15")`, que se parsea como medianoche **UTC**: con los
> getters locales en Uruguay (UTC−3) devolvía el 14. Es el mismo motivo por el
> que `formatEventDate` corta el string, y acá importa el doble — una edad
> corrida un día puede marcar mayor a un menor.

**`lucide-react` salió de `vendor`, y es la misma trampa que `lottie-web`.**
Cada icono es un módulo suelto; cayendo en el `return 'vendor'` final se
juntaban todos ahí, así que **los ~40 que usa sólo el panel los descargaba
cualquiera que entrara a ver una fiesta**, aunque `/admin` esté en un chunk
lazy. Sin agrupar, Rollup pone cada icono donde se usa. Medido:
`vendor` 162 → 137 KB (−25 KB; −5,2 KB en brotli), `index` +5 KB, y el resto se
va al chunk de Admin, que sólo baja el staff.

**El CSV vive en `src/lib/csv.ts`.** El mismo bloque —escape, BOM y el baile del
`<a>` temporal— estaba copiado en Entregas y Cumpleaños; con Usuarios iban a ser
tres. El BOM se escribe como `\uFEFF` y no como carácter literal: escrito a mano
deja un byte invisible en el fuente que dispara `no-irregular-whitespace`.

## 7. Branding / UI

- **La marca se escribe ODISEA, sin tilde** (pedido del autor, 18/12/2026): en el sitio,
  los títulos, el preview de los links, los mails y el panel. En este documento quedan
  muchas "ODÍSEA" de antes: son historia, no la regla. El remitente de los mails
  (`MAIL_RECUPERO_FROM` en Vercel) y la plantilla de confirmación de Supabase se cambian
  a mano.

- **Paleta "Minimal Monochrome"** (en `src/index.css`): naranja `#F25C26`
  (token `celeste`, acento), tinta `#141414` (token `tinta`), papel blanco,
  rojo error `#E54B3C` (token `charrua`). Tipografía **Inter Tight**.
- **Mobile first** y responsive (Tailwind).
- **Pop-ups con estética ODÍSEA** (nada de diálogos nativos del navegador):
  - `src/components/ConfirmDialog.tsx` — `ConfirmProvider` + hook `useConfirm()`
    (promesa, `AlertDialog`, variante destructiva en rojo). Usado en Admin
    (borrar evento/usuario) y Profile (quitar foto).
  - **Toasts** (`sonner`) branded en `src/index.css` (bloque "Toasts (sonner)"):
    fondo tinta, texto papel, barra de acento por tipo (verde éxito / charrúa
    error / naranja default). `Toaster` en `src/components/ui/sonner.tsx`.
- Email de confirmación (`supabase/email-confirm-signup.html`): table-based +
  estilos inline, logo hosteado en `https://odiseaoficial.com/email-logo-white.png`.

---

## 8. Convenciones / forma de trabajar

- DB: tablas plural snake_case; PK `tabla_id`.
- Código: `lowerCamelCase`; componentes React en `PascalCase`.
- Ir **paso a paso**, explicar el porqué, mostrar los cambios antes de aplicar y
  confirmar. Después de cada módulo que quede funcionando, **commit** con mensaje
  claro (co-author de Claude). **Push sólo cuando el usuario lo pide.**
- Verificar antes de pushear: `npx tsc --noEmit -p tsconfig.app.json` y `npm run build`.
- Los pasos de dashboard (Supabase/Vercel/Resend) los ejecuta el usuario; Claude
  no tiene acceso a esas consolas.

### Botones de promo en la portada como llamado a la acción (Black Friday)

`PromoDestacada` (las tarjetas bajo el banner) se agrandó para que se lean como
botón de compra y no como aviso: nombre de la promo en `text-2xl` / `sm:text-4xl`,
y a la derecha un botón negro con la palabra **"Comprar"** en vez de la flechita
sola. En celular el ícono de regalo se oculta para dejarle ancho al nombre (que
entra en 2 líneas, ~110 px de alto por tarjeta). En `EventCard`, con Black Friday
activo (`negra`), el botón "Comprar · 30% OFF" pasa a 56 px, `text-base` y con
borde blanco.


### Sorteos entre los que compraron (v58)

Primer uso: **Sorteo Navidad Colonia**, 10 ganadores de 4 consumiciones, el viernes 18/12 a
las 20:00, entre los que compraron para NAVIDAD COLONIA. Pedido del autor el 15/12 para
sacarlo en redes ese mismo día.

- **Participa sólo quien toca "Participar"** (decisión del autor, antes del merge: nadie
  entra solo por haber comprado). `raffle_join()` (con sesión) busca una compra del evento
  por `user_id` o por el **email de la cuenta**, en **Por enviar o Enviada**, con
  `value > 0` (cortesías no) y antes del cierre, y anota a la persona en `raffle_entries`.
  **Una chance por persona**: la clave es el email en minúsculas, o el teléfono si no hay
  email (`_raffle_key`), única por sorteo. Quien compró como invitado tiene que crear la
  cuenta con el mismo mail. Un pedido "Por confirmar" no puede anotarse todavía (la página
  se lo dice). Al sortear se vuelve a mirar la compra: si se devolvió, no entra.
- **Contador en vivo**: `raffles.entries_count`, mantenido por un trigger sobre
  `raffle_entries`; `raffles` se suma a la publicación `supabase_realtime`. La página
  `/sorteo` lo escucha por realtime (y lo vuelve a pedir cada 20 s por si se corta) y
  muestra "N personas ya participan" y la **chance de ganar** = ganadores / anotados (tope
  100 %, un decimal por debajo de 10). **La home y la página del evento NO abren realtime**
  (`useAnotadosEnVivo(s, false)`): cada pestaña es una conexión y Supabase tiene un tope de
  conexiones simultáneas; con el tráfico de anuncios se llegaría. Ahí se ve el número al cargar.
- **El cierre es la hora del sorteo** (`raffles.closes_at`). Después no se puede anotar
  nadie, y antes de esa hora `raffle_draw()` no deja sortear.
- **Sortear antes de la hora programada** (21/12, el autor apretó "Sortear" el lunes con el
  sorteo programado para el jueves y "no hacía nada": el botón quedaba apagado sin
  explicación). Ahora el botón dice **"Cerrar y sortear ahora"**, pide confirmación con la
  hora programada y cuántos anotados entran, y antes de sortear adelanta `closes_at` a dos
  minutos atrás (margen por si el reloj de la compu va adelantado respecto de la base). El
  Modo pantalla hace lo mismo y lo avisa debajo del botón. La base no cambió: sigue sin
  dejar sortear antes del cierre.
- **Los ganadores sólo salen de `raffle_draw()`**, entre los ANOTADOS (`random()` en la
  base, `security definer`, `is_staff()`): `raffle_winners` no tiene política de insert. El
  sorteo principal se hace **una vez**; después sólo suplentes de a uno (`p_alternate`),
  marcados. Queda quién apretó (`drawn_by`), la hora y cuántos participaban.
- **Lo público**: `raffles` (si no es borrador, con el contador) y
  `raffle_public_winners()` con **nombre + inicial del apellido** ("Juan P."), nunca
  contacto. Las filas de `raffle_entries` no son públicas (cada uno ve la suya).
  `raffle_my_status()` le dice a quien tiene sesión `participa` / `puede` /
  `por_confirmar` / `no`, mirando sólo sus compras.
- **Web**: `/sorteo` y `/sorteo/:clave` (`src/pages/Sorteo.tsx`): premio, contador en vivo
  con la chance, el botón **Participar** (sin sesión lleva al login y vuelve; con compra
  anota; si no, ofrece comprar), cuenta regresiva, cómo participar, bases (estándar si no
  se escriben) y, ya sorteado, los ganadores (la página los busca cada 20 s pasado el cierre).
  `SorteoDestacado` va en la home (bajo el banner, mientras esté abierto y hasta 3 días
  después del sorteo) y, en versión de una línea, arriba de las entradas en la página del
  evento del sorteo.
- **Panel**: pestaña **Sorteos** (`SorteosAdmin`, mismo permiso que Entregas porque muestra
  mails y teléfonos): crear/editar, link para redes, cuántos participan (personas y
  cuántos se anotaron de los compradores habilitados, la lista con quién se anotó y quién
  no), **Sortear** y **Sortear suplente**, y cada ganador con **Avisar** por
  WhatsApp con el mensaje armado. **Modo pantalla** (`PantallaSorteo`): pantalla completa
  para transmitir; "Sortear" hace el sorteo en la base y después los revela de a uno con una
  ruleta de nombres (Espacio o → para el siguiente). El azar no está en la animación.
- **El preview del link `/sorteo/...` es el de la home** (no se hornea). Para redes conviene
  el link igual, con una placa propia en la historia/posteo.
- **Ojo legal**: en Uruguay los sorteos promocionales pueden requerir autorización de la
  Dirección Nacional de Loterías y Quinielas. Se dejó dicho al autor.
- Probado: la migración en un Postgres temporal (pglite, 37 chequeos: corre dos veces,
  quién puede anotarse y quién no, anotarse dos veces no duplica, contador, anon lee el
  número pero no los anotados, permisos de cada rol, cerrado no anota, no antes del cierre,
  sólo anotados y no devueltos ganan, no dos veces, suplentes hasta agotar, inserts directos
  rechazados, lo público sin contacto) y en navegador con un proxy que simulaba las respuestas de la base: la página
  abierta y sorteada (375 px), el contador subiendo solo, el aviso de la home y del evento,
  y el panel con el modo pantalla sorteando y revelando. **No probado contra la base real,
  ni el realtime de verdad, ni tocar Participar con sesión, ni el panel logueado.**
