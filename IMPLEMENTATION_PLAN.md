# DeliveryOS — Implementation Plan

## 1. Objetivo

Continuar en OpenCode la aplicación DeliveryOS creada inicialmente con Lovable, conservar su interfaz útil y convertirla progresivamente en una aplicación **MERN**:

- React para el frontend.
- Node.js + Express para la API.
- MongoDB + Mongoose para persistencia.

El resultado debe permitir demostrar el ciclo completo de un pedido, primero sin autenticación real y después con autenticación y autorización por roles, sin integraciones externas.

El plan se divide en dos partes:

- **Parte I — Base MERN (fases 0–5, completada):** auditoría, estabilización del flujo mock, dominio, backend Express/MongoDB, API REST y conexión del frontend con la API. No se reimplementa.
- **Parte II — Autenticación, roles y administración (fases 6–12, pendiente):** login de administrador y repartidor, autorización real en Express, plantilla administrativa, CRUD de productos y repartidores, portal Driver protegido y verificación integral final.

## 2. Decisiones de arquitectura

| Tema | Decisión |
|---|---|
| Arquitectura final | MERN: React + Express + MongoDB |
| Interfaz existente | Partir del código generado por Lovable; inspeccionar antes de modificar |
| Estrategia | Primero estabilizar el modo mock, luego construir API y persistencia MERN |
| Estado frontend | Un solo store global compartido por todos los módulos |
| Store | Conservar el existente si está bien implementado; Zustand como opción para una implementación nueva |
| Persistencia demo | `localStorage` en modo mock |
| Persistencia final | MongoDB como fuente de verdad en modo API |
| Sincronización | Actualización inmediata de todas las vistas del mismo SPA mediante el store; WebSockets quedan fuera de alcance por ahora |
| Autenticación | Sí, en la Parte II: roles `admin` y `driver`; sin registro público |
| Sesión | Cookie `HttpOnly` (JWT firmado) emitida por Express; nunca token ni contraseña en `localStorage` |
| Autorización | Real en Express (`401` sin sesión, `403` por rol/asignación); los guards del frontend son solo UX |
| Alcance del driver | Solo sus pedidos (`User.driverId` → `Driver`); no consulta ni opera pedidos ajenos |
| Rutas privadas | `/admin/*`, `/hub`, `/pos`, `/erp` (admin) y `/driver` (driver) en modo API; el modo mock conserva el comportamiento abierto actual |
| Admin inicial | Seed idempotente desde `ADMIN_EMAIL` / `ADMIN_PASSWORD`; credenciales nunca en el repositorio |
| Estado operativo | `created`, `confirmed`, `preparing`, `ready`, `out_for_delivery`, `delivered`, `cancelled` |
| Estado POS | `draft`, `paid`, `cancel`, separado del estado operativo |
| Moneda | Bolivianos (Bs), con manejo monetario que evite errores de coma flotante |
| Idioma UI | Español; conservar los identificadores técnicos de estado en el código |

**Importante:** el prompt inicial mencionaba Supabase como posible integración futura. La decisión más reciente del proyecto es MERN, por lo que este plan no contempla Supabase.

## 3. Reglas de negocio que no deben cambiar

### 3.1 Máquina de estados operativos

```text
created -> confirmed -> preparing -> ready -> out_for_delivery -> delivered
   |             |
   v             v
cancelled      cancelled
```

Transiciones permitidas:

| Estado actual | Estado siguiente | Acción |
|---|---|---|
| `created` | `confirmed` | Confirmar en POS |
| `created` | `cancelled` | Reportar incidencia/cancelar |
| `confirmed` | `preparing` | Iniciar preparación |
| `confirmed` | `cancelled` | Reportar incidencia/cancelar |
| `preparing` | `ready` | Marcar listo |
| `ready` | `out_for_delivery` | Asignar rider/salida |
| `out_for_delivery` | `delivered` | Marcar entregado |

Cualquier transición no incluida en la tabla debe rechazarse. Una operación inválida no puede mutar el pedido ni crear un evento exitoso.

### 3.2 Asignación y Driver

- La asignación desde POS requiere estado `ready` y un driver válido/activo.
- La acción POS **Asignar rider** asigna `driverId` y cambia el estado a `out_for_delivery` como una única operación.
- El Driver solo puede marcar entregado un pedido `out_for_delivery` que esté asignado al driver activo.
- La acción **Marcar salida** debe proteger la misma transición `ready` → `out_for_delivery` y solo es aplicable si el pedido ya tiene conductor asignado. No se debe permitir una segunda salida cuando ya está en ruta.
- El Driver lista pedidos del conductor activo y permite filtrarlos por pendientes, en ruta y completados.
- Para que el filtro y la incidencia se puedan probar con los datos demo, el seed puede incluir un pedido pendiente asignado al conductor. No crear una regla de asignación anticipada en la UI si no está solicitada.

### 3.3 Estado POS y cierre

- Todos los pedidos nuevos comienzan con `posStatus: draft`.
- No inferir `paid` a partir de estados de entrega; debe existir una confirmación de pago explícita antes de utilizarlo.
- Si un pedido en `draft` se cancela, puede pasar a `cancel`; no sobrescribir un pedido `paid` con `cancel` automáticamente.
- “Cerrados” es una agrupación visual del POS para estados terminales (`delivered` y `cancelled`). No agregar un estado operativo `closed`.
- El timeline puede mostrar “Entregado” y luego “Cerrado” como hitos de presentación/auditoría sin cambiar el valor almacenado `delivered`.

### 3.4 Autorización y sesión

Estas reglas se añaden en la Parte II y no modifican la máquina de estados.

Matriz de acceso:

| Recurso | Público | Admin | Driver |
|---|---:|---:|---:|
| Landing `/` | Sí | Sí | Sí |
| Menú y checkout `/customer` | Sí | Sí | Sí (vista pública) |
| Login `/admin/login` | No | Sí | No |
| Panel `/admin/*` | No | Sí | No |
| Hub `/hub`, POS `/pos`, ERP `/erp` | No | Sí | No |
| Portal `/driver` | No | No | Sí, solo sus pedidos |
| Crear/editar/desactivar productos | No | Sí | No |
| Crear/editar/desactivar repartidores y cuentas | No | Sí | No |
| Consultar todos los pedidos | No | Sí | No |
| Actualizar entrega | No | Sí, con las reglas de 3.2 | Sí, solo sus pedidos y acciones permitidas |

- No existe registro público de usuarios ni cambio de rol desde el cliente: el rol y el `driverId` salen de la sesión, nunca del cuerpo de la petición.
- `actor` y `module` de `OrderEvent` deben derivarse de la sesión y de la ruta. Hoy llegan en el body (`parseActor`/`parseModule`); al proteger la API hay que dejar de confiar en ellos y ajustar `front-end/src/services/`.
- La autorización real se aplica en Express. Los guards del frontend solo evitan navegación inútil.
- Modo mock (`VITE_DATA_SOURCE=mock`): sin login ni guards, las seis rutas actuales siguen abiertas y `/admin/*` no se usa. El modo mock es un *fallback de desarrollo*, no la demo.

## 4. Fases de implementación

Las fases deben ejecutarse en orden. No intentes completar todo en una sola modificación. Antes de comenzar cada fase, revisa el estado real del repositorio y ajusta las tareas a lo que ya esté implementado.

**Parte I — Base MERN completada (fases 0–5).** Estas fases están implementadas y verificadas; se conservan como registro. Si una funcionalidad parece faltar, verifícala contra el código antes de reabrir la fase.

### Fase 0 — Auditoría del proyecto Lovable

**Objetivo:** entender qué existe antes de modificarlo.

Tareas:

- [x] Revisar estructura de carpetas y archivos.
- [x] Leer `package.json`, lockfile y scripts.
- [x] Identificar Vite/React, router, librería de UI, estilos, iconos y sistema de toast.
- [x] Identificar store actual y cómo se comparten los pedidos entre rutas.
- [x] Revisar las seis rutas obligatorias.
- [x] Localizar mocks, datos iniciales, localStorage y autoplay.
- [x] Detectar dependencias o referencias a Supabase, APIs, autenticación u otros servicios que no correspondan al alcance.
- [x] Ejecutar la aplicación y build/lint existentes si es posible.
- [x] Anotar problemas encontrados y proponer la mínima corrección necesaria.

**Entregable:** diagnóstico breve con estructura actual, funcionalidades existentes, problemas y cambios recomendados. No rediseñar ni migrar todavía.

**Criterio de aceptación:** se entiende cómo arranca el proyecto, dónde vive el estado y qué partes del prompt original están implementadas o faltan.

### Fase 1 — Estabilizar el frontend y el flujo mock

**Objetivo:** conseguir que la experiencia completa funcione con datos mock antes de integrar MongoDB.

Tareas:

- [x] Mantener las rutas `/`, `/hub`, `/customer`, `/pos`, `/driver` y `/erp`.
- [x] Consolidar el estado global en un único store.
- [x] Centralizar datos seed, estados, transiciones, etiquetas y colores.
- [x] Garantizar persistencia del modo demo en localStorage.
- [x] Implementar Reset para recuperar el seed inicial.
- [x] Verificar que Customer crea pedidos visibles inmediatamente en POS, Hub y ERP.
- [x] Verificar que las transiciones desde POS se reflejan en Hub, Driver y ERP sin recargar.
- [x] Verificar filtros y acciones del Driver.
- [x] Verificar tabla administrativa y timeline de auditoría.
- [x] Verificar autoplay: start/stop, intervalos, resaltado del módulo y respeto de las transiciones.
- [x] Adaptar el Hub a tabs en móvil y paneles simultáneos en desktop.
- [x] Añadir estados de carga, vacío y error donde correspondan.

**Criterio de aceptación:** todo el flujo de demo funciona en una sola sesión de la SPA, se conserva al recargar y Reset devuelve exactamente los datos iniciales.

### Fase 2 — Definir y probar el dominio MERN

**Objetivo:** dejar las reglas y entidades preparadas para que la API no duplique lógica improvisada.

Tareas:

- [x] Definir entidades: Restaurant, Product, Driver, Order y OrderEvent.
- [x] Definir los campos y relaciones mínimos de cada entidad.
- [x] Mantener los productos de un pedido como snapshot del nombre y precio al momento de la compra.
- [x] Definir la máquina de estados y sus transiciones permitidas.
- [x] Definir la regla de asignación de conductor y entrega.
- [x] Definir qué eventos se registran en cada operación válida.
- [x] Definir formato de importes y fechas.
- [x] Crear pruebas unitarias para transiciones, totales y eventos.

**Criterio de aceptación:** las reglas de dominio están documentadas y cubiertas por pruebas independientes de los componentes React.

### Fase 3 — Crear el backend Express y MongoDB

**Objetivo:** montar una API pequeña, organizada y comprobable.

Tareas:

- [x] Crear o completar el servidor Express sin alterar innecesariamente el frontend.
- [x] Configurar conexión MongoDB mediante variables de entorno.
- [x] Crear `.env.example` con nombres de variables, sin valores secretos.
- [x] Añadir middleware de errores y manejo de rutas inexistentes.
- [x] Crear modelos Mongoose para Restaurant, Product, Driver, Order y OrderEvent.
- [x] Añadir validaciones e índices necesarios.
- [x] Implementar seed idempotente para la demo.
- [x] Crear endpoint de health check.
- [x] Documentar comandos reales de desarrollo y seed según los scripts implementados.

**Criterio de aceptación:** el servidor arranca, se conecta a MongoDB y el seed se puede ejecutar varias veces sin duplicar los datos demo.

### Fase 4 — Implementar API REST y reglas de negocio

**Objetivo:** centralizar la persistencia y validación de operaciones en el backend.

Endpoints orientativos (ajustar nombres a las convenciones existentes):

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/health` | Verificar servidor |
| `GET` | `/api/restaurants` | Consultar restaurante/sucursal |
| `GET` | `/api/products` | Consultar catálogo |
| `GET` | `/api/drivers` | Consultar repartidores |
| `GET` | `/api/orders` | Consultar pedidos, con filtros simples si hacen falta |
| `POST` | `/api/orders` | Crear pedido |
| `PATCH` | `/api/orders/:code/transition` | Ejecutar una transición válida |
| `PATCH` | `/api/orders/:code/dispatch` | Asignar driver y despachar pedido listo |
| `PATCH` | `/api/orders/:code/payment` | Cobrar un pedido entregado |
| `GET` | `/api/events` | Consultar auditoría |

Tareas:

- [x] Mantener controladores delgados y lógica de negocio en servicios.
- [x] Validar entradas y comprobar que los recursos existan.
- [x] Rechazar transiciones inválidas con un error de conflicto comprensible.
- [x] Comprobar que el driver asignado sea válido y esté activo.
- [x] Comprobar que solo el driver asignado pueda completar la entrega.
- [x] Guardar cambios del pedido y su evento de auditoría de forma consistente.
- [x] Generar `traceId` para cada operación relevante.
- [x] Evitar endpoints que permitan al cliente escribir cualquier estado sin validación.
- [x] Probar los casos válidos, inválidos y de recursos inexistentes.

**Criterio de aceptación:** la API hace cumplir la máquina de estados aunque se invoque sin pasar por la interfaz.

### Fase 5 — Conectar React con Express/MongoDB

**Objetivo:** reemplazar la fuente mock por la API sin rehacer la interfaz.

Tareas:

- [x] Crear una capa `services` para las llamadas HTTP.
- [x] Configurar URL base mediante variable de entorno del frontend.
- [x] Crear un adaptador para que los componentes sigan consumiendo el store global.
- [x] Cargar catálogo, drivers y pedidos desde la API.
- [x] Enviar creación de pedidos y acciones POS/Driver al backend.
- [x] Actualizar el store con las respuestas confirmadas por la API.
- [x] Manejar errores de red, validación y conflictos con toasts.
- [x] Evitar que localStorage sobrescriba la información del backend.
- [x] Mantener el modo demo/reset de forma controlada para desarrollo.
- [x] Comprobar que los seis módulos muestran los mismos datos persistidos.

**Criterio de aceptación:** crear y avanzar un pedido persiste en MongoDB y se refleja en todos los módulos del frontend sin recargar la SPA.

**Parte II — Autenticación, roles y administración (fases 6–12).** Se apoya en la Parte I: reutiliza modelos, servicios, rutas, middlewares, store y componentes existentes. No rehace la conexión React–Express–MongoDB ni duplica entidades.

### Fase 6 — Modelo de usuarios, roles y permisos

**Objetivo:** añadir identidad y roles al dominio existente sin duplicar entidades.

**Estado de partida (verificado):** `Driver` solo tiene `_id`, `restaurantId`, `name` y `active`; no existe modelo `User`; el backend no tiene dependencias de autenticación y todas las rutas están abiertas. No repitas la auditoría: parte de estos datos.

Tareas:

- [x] Crear `back-end/models/User.js` con `_id` string, `email` (único, minúsculas, `trim`), `passwordHash`, `role` (`admin` | `driver`), `active`, `driverId` (ref `Driver`, `null` para admin), `createdAt` y `updatedAt`. Índice único en `email` e índice único parcial en `driverId`.
- [x] Vincular usuario y perfil de repartidor en un solo lugar (`User.driverId`, recomendado). No duplicar email, nombre ni credenciales en `Driver`.
- [x] Ampliar `Driver` solo con lo necesario para el portal (`phone` opcional); conservar `_id`, `restaurantId`, `name` y `active`.
- [x] Añadir `ROLES`/`USER_ROLES` a `back-end/domain/constants.js` y una matriz de permisos (recurso + acción + roles) en `back-end/domain/permissions.js`, exportada por `domain/index.js`.
- [x] Mantener los nombres actuales de campos y estados (`status`, `posStatus`); no introducir alias como `operationalStatus`.
- [x] Definir la creación segura del primer admin con `ADMIN_EMAIL` / `ADMIN_PASSWORD` y seed idempotente; documentar las variables en `.env.example` sin valores.
- [x] Documentar el modelo y la relación en `back-end/DOMAIN.md`.
- [x] Añadir pruebas del modelo, la matriz de permisos, el hashing y el seed del admin.

**Criterio de aceptación:** `User` distingue `admin` y `driver`, cada driver tiene como máximo una cuenta vinculada, la matriz de permisos está probada y no se duplicó ninguna entidad existente.

### Fase 7 — Autenticación y autorización en el backend

**Objetivo:** sesión real y enforcement en Express; el frontend nunca es la autoridad.

**Decisiones:** JWT firmado en cookie `HttpOnly` `deliveryos_session` (`SameSite=Lax`, `Secure` en producción, `Path=/`, expiración corta), `GET /api/auth/me` para rehidratar y CORS con `credentials: true` sobre el `clientOrigin` existente. Dependencias nuevas en CommonJS: `bcryptjs`, `cookie-parser`, `jsonwebtoken`, `express-rate-limit`. En local (8080 → 8000) es same-site; con dominios distintos en producción hará falta `SameSite=None; Secure` o un proxy same-origin.

Endpoints y rol (las rutas de la Fase 4 conservan su nombre y ganan autorización; ajusta nombres nuevos a las convenciones reales):

| Método | Ruta | Rol |
|---|---|---|
| `GET` | `/api/health` | público |
| `GET` | `/api/restaurants`, `/api/products` | público (solo productos `available`) |
| `POST` | `/api/orders` | público (checkout invitado) |
| `GET` | `/api/orders` | admin; driver solo los propios |
| `PATCH` | `/api/orders/:code/transition` | admin |
| `PATCH` | `/api/orders/:code/dispatch` | admin |
| `PATCH` | `/api/orders/:code/payment` | admin |
| `GET` | `/api/events` | admin |
| `POST` | `/api/auth/login` | público, con rate limit |
| `GET` | `/api/auth/me` | autenticado |
| `POST` | `/api/auth/logout` | autenticado |
| `POST`/`PATCH` | `/api/products`, `/api/products/:id` | admin (Fase 10) |
| `GET`/`POST`/`PATCH` | `/api/drivers`, `/api/drivers/:id` | admin (Fase 11) |
| `GET` | `/api/driver/orders` | driver, filtrado por su `driverId` |
| `PATCH` | `/api/driver/orders/:code/transition` | driver asignado, solo acciones permitidas |

Tareas:

- [ ] Implementar login con email y contraseña, hash con `bcryptjs` y mensaje genérico ante credenciales incorrectas; nunca registrar contraseñas ni cookies.
- [ ] Emitir y limpiar la cookie en login/logout; `GET /api/auth/me` devuelve `{ user, role, driverId }` sin `passwordHash`.
- [ ] Middlewares `requireAuth` y `requireRole(...)`: `401` sin sesión, `403` por rol insuficiente, con el formato de error existente.
- [ ] Verificación de asignación para el driver dentro de `orders-service`: comprobar `order.driverId === user.driverId`; no duplicar la máquina de estados ni crear un segundo servicio de transiciones.
- [ ] Derivar `actor` y `module` de la sesión y la ruta. Hoy llegan en el body (`parseActor`/`parseModule`): en modo API hay que dejar de confiar en ellos y ajustar `front-end/src/services/`.
- [ ] Rechazar usuarios `active: false` y drivers inactivos en login y asignación. Sin registro público y sin aceptar `role` desde el cliente.
- [ ] Rate limit en `/api/auth/login` (IP y email) y validación de payloads, adaptando `parseTransition`, `parseDispatch` y `parsePayment`.
- [ ] Seed idempotente del admin y de la cuenta del driver demo, sin credenciales reales en el repositorio.
- [ ] Pruebas de `401`/`403`/`200` por rol, atributos de cookie, rate limit, usuario inactivo y driver ajeno.

**Criterio de aceptación:** admin y driver inician sesión; `/api/auth/me` y logout funcionan; todo endpoint protegido rechaza sin sesión (`401`) o con rol/asignación incorrectos (`403`), incluso llamando la API directamente.

### Fase 8 — Login y protección de rutas en React

**Objetivo:** pantallas de acceso y estado de sesión conectados a la autenticación real.

Tareas:

- [ ] Crear `/admin/login` y `/driver/login` (mobile-first el de driver) reutilizando `components/ui` y el sistema de toasts; validación visual local.
- [ ] Añadir `credentials: "include"` a `front-end/src/services/api-client.ts` y un manejo común de `401`.
- [ ] Crear un contexto de sesión pequeño (`useSession`) montado en `__root.tsx`, separado de `DeliveryProvider`; no meter autenticación en el store de negocio.
- [ ] Rehidratar la sesión con `GET /api/auth/me` al cargar; rol, `driverId` y permisos de UI salen de ahí, nunca de `localStorage`.
- [ ] Guards: `/admin/*`, `/hub`, `/pos`, `/erp` para admin; `/driver` para driver; `/`, `/customer` y checkout siguen públicos.
- [ ] Redirigir al destino correcto tras login y al login correspondiente tras logout o sesión expirada; si se entra por el login del rol equivocado, mostrar un mensaje claro y no conceder acceso.
- [ ] Manejar carga, credenciales incorrectas, sesión expirada y error de red con mensajes coherentes.
- [ ] Guards solo en modo API: con `VITE_DATA_SOURCE=mock` las rutas actuales siguen abiertas y `/admin/*` muestra un aviso de “requiere API”, sin credenciales ni sesión simuladas.
- [ ] Nota técnica: los guards de cliente no ven la cookie de Express durante el SSR; la seguridad real es la de la Fase 7. Implementa el guard tras hidratar (o reenvía la cookie explícitamente si eliges SSR) y no confíes en él como autorización.
- [ ] Pruebas de guards y contexto de sesión con API simulada; conservar los tests de rutas existentes.

**Criterio de aceptación:** ambos logins funcionan contra la API; cada rol entra solo a sus rutas; las rutas públicas siguen operativas y no queda nada sensible en `localStorage`.

### Fase 9 — Plantilla administrativa y dashboard

**Objetivo:** estructura administrativa reutilizable, consistente y responsive.

Tareas:

- [ ] `/admin` redirige a `/admin/dashboard` para admin autenticado.
- [ ] Crear `AdminLayout` reutilizable (`components/admin/layout.tsx`) con sidebar (Dashboard, Pedidos, Platos, Repartidores y enlaces a Hub, POS y ERP), topbar con usuario, rol y logout, y área de contenido.
- [ ] En móvil, sidebar como drawer con `components/ui/sheet` o `sidebar`; no añadir otra librería de layout.
- [ ] `/admin/dashboard` con indicadores reales: pedidos del día (zona `America/La_Paz`), pendientes (`created` + `confirmed`), en ruta (`out_for_delivery`), ventas del día (`posStatus: paid`, sumando `totalCents`) y productos/drivers activos. Marcar explícitamente cualquier dato que todavía no exista en la API.
- [ ] `/admin/orders`: extraer la tabla del ERP a un componente compartido y montarla, o enlazar a `/erp`; prohibido copiar la tabla o duplicar su lógica.
- [ ] Estados de carga, vacío y error con los componentes existentes.

**Criterio de aceptación:** el admin navega un panel consistente y responsive, con métricas verificables y sin duplicar los módulos existentes.

### Fase 10 — Gestión de platos/productos

**Objetivo:** gestionar el catálogo desde el panel administrativo y reflejarlo en el menú del cliente.

Tareas:

- [ ] Reutilizar `Product` tal como está: `priceCents` (entero), `photo` (índice entero al set de imágenes existente), `available` y `CATEGORIES`.
- [ ] Endpoints: listado público solo con `available: true`, listado admin con inactivos, alta, edición y cambio de disponibilidad. Ampliar `catalog-service`, no crear otro servicio.
- [ ] Validar en backend: nombre, categoría válida, `priceCents` entero > 0, `photo` válido y descripción opcional. No aceptar precios en coma flotante.
- [ ] `/admin/products`: tabla con búsqueda, filtro por categoría y disponibilidad, diálogo de alta/edición y confirmación antes de desactivar.
- [ ] Mostrar precio en Bs y convertirlo a centavos con los helpers existentes (`money` y adaptadores); no reimplementar el formato.
- [ ] Customer consume solo productos activos; uno desactivado no puede entrar en pedidos nuevos.
- [ ] Desactivar en lugar de borrar: no eliminar productos presentes en pedidos históricos.
- [ ] Verificar que editar un producto no altera `order.items` (snapshot de nombre y precio ya implementado).
- [ ] Auditar alta, edición y desactivación. `OrderEvent` exige `orderId`: decide y documenta una sola solución (por ejemplo eventos de catálogo con `orderId` opcional y `entity`, o un `AuditLog` genérico) antes de implementar; no convivan dos formatos.
- [ ] Pruebas de validación, permisos y snapshots intactos.

**Criterio de aceptación:** el admin gestiona el catálogo desde el panel, los cambios persisten en MongoDB y se reflejan en el menú del cliente sin alterar pedidos históricos.

### Fase 11 — Gestión de repartidores y portal Driver

**Objetivo:** administrar conductores y cuentas, y limitar el portal a los pedidos del usuario autenticado.

Tareas:

- [ ] `/admin/drivers`: listado con búsqueda y filtro por estado; alta de perfil y cuenta de acceso en una operación consistente (si falla la cuenta, compensar el perfil y documentar la estrategia).
- [ ] Contraseña inicial definida por el admin en el alta (mínimo 8 caracteres), hasheada en backend; la respuesta nunca devuelve `passwordHash`. Sin envío de emails.
- [ ] Editar perfil y permitir reactivar/desactivar driver y usuario; la desactivación bloquea login y nuevas asignaciones sin borrar el perfil ni el historial.
- [ ] Rechazar asignaciones a drivers inactivos en el endpoint de dispatch existente (comprobar que ya lo hace y cubrirlo con prueba).
- [ ] `/driver`: eliminar la selección manual del driver demo; usar el `driverId` de la sesión y filtrar en backend, no en el cliente.
- [ ] Mantener las pestañas Pendientes / En ruta / Completados con los estados reales y las acciones permitidas (marcar salida y marcar entregado), reutilizando la transición existente.
- [ ] Impedir que el driver cambie la asignación, consulte pedidos ajenos o ejecute acciones administrativas; el rechazo debe venir de la API.
- [ ] Auditar alta, edición y desactivación de drivers con `actor` de sesión y sin datos sensibles.
- [ ] Pruebas: el driver no ve pedidos ajenos, el driver inactivo no entra y el admin sí gestiona.

**Criterio de aceptación:** el admin mantiene repartidores y sus cuentas; cada repartidor entra, ve únicamente sus pedidos y completa solo las acciones autorizadas; la desactivación corta acceso y asignaciones sin borrar historial.

### Fase 12 — Verificación integral y preparación de demo

**Esta fase absorbe y amplía la anterior “Fase 6 — Verificación integral”.** Se mantiene al final y solo empieza con las fases 6–11 completadas.

Tareas:

- [ ] Verificar que Customer, POS, Hub, Driver y ERP siguen funcionando tras los cambios.
- [ ] Probar login válido e inválido de admin y driver, logout, rehidratación y sesión expirada.
- [ ] Verificar `401`/`403` en cada endpoint protegido, incluido el acceso directo a la API sin pasar por la UI.
- [ ] Verificar que un driver no puede leer ni operar pedidos de otro repartidor.
- [ ] Probar alta, edición y desactivación de productos; confirmar que Customer solo ofrece activos y que los pedidos históricos conservan su snapshot.
- [ ] Probar alta de driver con cuenta, edición y desactivación; verificar que un driver inactivo no entra ni recibe asignaciones.
- [ ] Recorrer el ciclo completo del pedido con los roles correspondientes.
- [ ] Probar cancelación desde `created` y `confirmed`.
- [ ] Intentar transiciones inválidas y comprobar que no alteran el pedido ni crean eventos exitosos.
- [ ] Verificar independencia entre `status` y `posStatus` (no `operationalStatus`).
- [ ] Verificar eventos, `actor` de sesión y `traceId` en ERP; confirmar que no se registran contraseñas, cookies ni tokens.
- [ ] Verificar Reset y seed en entorno demo sin truncar la base de datos.
- [ ] Probar desktop y móvil: logins, Admin Layout y portal Driver.
- [ ] Ejecutar `npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` en frontend; `npm test` en backend.
- [ ] Actualizar README, `.env.example` y documentación solo para lo implementado, sin secretos.
- [ ] Preparar datos y cuentas de demo reproducibles sin credenciales incrustadas en el repositorio.
- [ ] Registrar limitaciones conocidas y resultados de verificación.

**Criterio de aceptación:** flujos existentes y nuevos pasan las pruebas; la autorización se aplica en backend; la demo se reproduce desde una instalación limpia siguiendo el README.

## 5. Datos iniciales sugeridos

Los datos definitivos deben centralizarse en un archivo seed, no repartirse entre componentes.

### Restaurante

- `restaurantId`: `rest_01`
- Nombre: `La Milpa` (restaurante mexicano mock).
- Sucursal: `Roma Norte`, `CDMX`.

### Driver

- `driverId`: `driver_01`
- Nombre: `Luis`
- Estado: activo.
- Cuenta de acceso asociada: un usuario con rol `driver` y `driverId: "driver_01"`. La contraseña inicial sale de una variable de entorno o de una credencial de demo documentada fuera del repositorio.

### Usuarios

- `admin_01`: rol `admin`, `driverId: null`, email y contraseña inicial desde `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
- `user_driver_01`: rol `driver`, `driverId: "driver_01"`.
- Ambos con `active: true`. En la base solo se guarda `passwordHash`; el seed no contiene credenciales reales ni valores por defecto en el código.

### Catálogo

12 productos distribuidos entre:

- Entradas.
- Platos fuertes.
- Bebidas.
- Postres.
- Para llevar.

Cada producto incluye identificador, nombre, descripción breve, categoría, precio, imagen mock estable y disponibilidad.

### Pedidos

4 pedidos demo con estados variados:

- Uno `created`.
- Uno `confirmed`.
- Uno `ready`.
- Uno `out_for_delivery`.

El Driver se asigna en el seed a los pedidos `confirmed`, `ready` y `out_for_delivery` para poder probar incidencias, salida y entrega en la vista Driver. Todos nacen con `posStatus: draft`. Los eventos iniciales incluyen `from`/`to`, `actor`, `módulo` y `traceId`. Los IDs y datos son claramente ficticios.

## 6. Contrato funcional mínimo de pantallas

### Landing `/`

- Hero: “Sistema operativo para restaurantes con delivery”.
- Subtítulo que presente Menu, POS y Driver.
- Arquitectura visual: App Cliente, POS/Operación, Driver App, Gateway mock y Odoo ERP mock.
- Beneficios: multi-sucursal, trazabilidad, roles y bajo costo operativo.

### Autenticación `/admin/login` y `/driver/login`

- Formulario de email y contraseña; el de driver optimizado para móvil.
- Mensajes claros de credenciales incorrectas, rol equivocado, sesión expirada y error de red.
- Al autenticarse: admin → `/admin/dashboard`; driver → `/driver`.
- Sin registro público ni recuperación de contraseña en este alcance.

### Hub `/hub`

- Desktop: tres paneles simultáneos, Cliente/Menu, POS y Driver.
- Mobile: tabs para cambiar de panel.
- Barra superior con nombre del restaurante y navegación a Customer, POS, Driver y ERP.
- Timeline: Pedido creado, Confirmado, Preparando, Listo, En ruta, Entregado y Cerrado.
- Reflejar cambios del store de forma inmediata.

### Customer `/customer`

- Categorías: Entradas, Platos fuertes, Bebidas, Postres y Para llevar.
- Cards de producto con imagen mock, nombre, precio y acción Agregar.
- Carrito con items, subtotal, total y datos de cliente: nombre, teléfono y dirección.
- Crear pedido con estado operativo inicial `created` y POS `draft`.
- Confirmación visible al crear.

### POS `/pos`

- Columnas: Nuevos, Preparando, Listos para entregar y Cerrados.
- Tarjetas con ID, cliente, sucursal, items, total y hora.
- Acciones: Confirmar, Preparar, Marcar listo y Asignar rider.
- Selector de repartidor.
- No permitir acciones que no correspondan al estado actual.

### Driver `/driver`

- Lista los pedidos del repartidor autenticado; en modo mock, los del driver demo (`driver_01`, Luis).
- Sin selector manual de driver cuando hay sesión real.
- Filtros: Pendientes, En ruta y Completados.
- Mostrar cliente, teléfono, dirección, total y sucursal.
- Acciones: Marcar salida cuando corresponda, Marcar entregado y Reportar incidencia desde `created`/`confirmed`.
- Badges de estado con etiquetas y colores centralizados.

### ERP `/erp`

- Tabla: `order_id`, `restaurant_id`, `customer_name`, `total`, `status_operativo`, `status_pos`, `driver` y `updated_at`.
- Auditoría con timestamp y `trace_id`.
- Mostrar claramente la separación entre estado operativo y estado POS.

### Administración `/admin/*`

- `AdminLayout`: sidebar con Dashboard, Pedidos, Platos/Productos y Repartidores; enlaces a Hub, POS y ERP; topbar con usuario, rol y logout; drawer en móvil.
- `/admin/dashboard`: pedidos del día, pendientes, en ruta, ventas pagadas y productos/drivers activos, marcando lo que no exista aún en la API.
- `/admin/orders`: vista global de pedidos reutilizando la tabla del ERP (componente compartido) o enlazando a `/erp`.
- `/admin/products`: listado, búsqueda, filtros, alta, edición y activación/desactivación.
- `/admin/drivers`: listado, búsqueda, filtros, alta con cuenta de acceso, edición, activación/desactivación.
- Estados de carga, vacío, error y confirmaciones con los componentes y toasts existentes.

## 7. Riesgos y puntos que requieren cuidado

1. **Código de Lovable desconocido (resuelto en la Fase 0):** el stack real es React 19 + TanStack Start, Tailwind v4 y shadcn/ui. No lo reemplaces por otro router o estado.
2. **Doble fuente de verdad:** al activar la API, MongoDB debe ser la fuente de verdad; localStorage no puede competir con ella.
3. **Estados inconsistentes:** las transiciones deben validarse en Express y reflejarse en el frontend desde una única configuración de dominio.
4. **Asignación y salida duplicadas:** POS y Driver pueden iniciar el despacho. Ambas acciones deben compartir la misma regla y no duplicar eventos ni transiciones.
5. **Estado de caja distinto del delivery:** no derivar `paid` de `delivered`, ni sobrescribir un pago por una cancelación operativa sin una regla aprobada.
6. **Autoplay:** debe operar solo sobre pedidos de demo y detenerse al desactivarse o al desmontar la vista; evitar múltiples intervalos.
7. **Reset:** en modo API no debe truncar o borrar toda la base de datos.
8. **Cookies, CORS y CSRF:** la cookie `HttpOnly` exige `credentials: "include"` y CORS con credenciales. En local es same-site; con dominios distintos en producción necesita `SameSite=None; Secure` o proxy same-origin. Añadir una comprobación CSRF (header propio o double-submit) antes de exponer la API.
9. **Falsa seguridad en el frontend:** los guards no son autorización. Todo endpoint se prueba con `curl`/`fetch` directo, sin pasar por la UI.
10. **Sesión en SSR:** el servidor de TanStack Start no recibe por defecto la cookie emitida por Express en otro puerto; no implementes guards de SSR que asuman lo contrario sin reenviar la cookie.
11. **`actor` falsificable:** hoy el cliente envía `actor`/`module` en el body. Al proteger la API, derivarlos de la sesión o un usuario podría firmar eventos como otro.
12. **Regresión de la demo:** los guards no deben romper `/hub`, `/pos`, `/erp`, `/driver` en modo mock ni los tests existentes de rutas y store.

## 8. Orden recomendado de trabajo en OpenCode

La Parte I está cerrada: no reabras sus fases ni repitas la auditoría. Para la Parte II, el repositorio ya usa el flujo de specs (`/spec` → revisión humana → `Approved` → `/spec-impl`), así que cada fase se convierte en un spec antes de tocar código.

| Fase | Spec propuesto |
|---|---|
| Fase 6 | `specs/05-usuarios-roles-permisos.md` |
| Fase 7 | `specs/06-auth-backend.md` |
| Fase 8 | `specs/07-login-guards-frontend.md` |
| Fase 9 | `specs/08-admin-layout-dashboard.md` |
| Fase 10 | `specs/09-crud-productos.md` |
| Fase 11 | `specs/10-crud-drivers-portal.md` |
| Fase 12 | Sin spec: checklist de verificación |

Orden de trabajo:

0. Corregir `AGENTS.md` (raíz) y `front-end/AGENTS.md` si contradicen el código real (el backend ya tiene `models/`, `routes/`, `services/`, `controllers/` y el frontend tiene `services/`). Es el primer archivo que lee cualquier agente.
1. `/spec` de la Fase 6 y su implementación. No avanzar sin pruebas y sin actualizar el estado del plan.
2. Fase 7 (auth backend). Verificar con pruebas de `401`/`403` y con llamadas directas a la API.
3. Fase 8 (login y guards).
4. Fase 9 (Admin Layout y dashboard).
5. Fase 10 (productos).
6. Fase 11 (drivers y portal).
7. Fase 12 (verificación integral y demo).

No avances automáticamente a la siguiente fase si la fase actual tiene fallos importantes o decisiones pendientes. Los cambios de alcance que aparezcan durante una fase van a un spec nuevo, no dentro del que ya está en curso.

## 9. Estado del plan

### Parte I — Base MERN (completada)

- [x] Fase 0 — Auditoría del proyecto Lovable.
- [x] Fase 1 — Estabilizar frontend y flujo mock.
- [x] Fase 2 — Definir y probar dominio MERN.
- [x] Fase 3 — Backend Express y MongoDB.
- [x] Fase 4 — API REST y reglas de negocio.
- [x] Fase 5 — Integración React con API.

### Parte II — Autenticación, roles y administración (en curso)

- [x] Fase 6 — Modelo de usuarios, roles y permisos.
- [ ] Fase 7 — Autenticación y autorización en backend.
- [ ] Fase 8 — Login y protección de rutas en React.
- [ ] Fase 9 — Plantilla administrativa y dashboard.
- [ ] Fase 10 — Gestión de platos/productos.
- [ ] Fase 11 — Gestión de repartidores y portal Driver.
- [ ] Fase 12 — Verificación integral y preparación de demo.

**Estado real:** Fases 0, 1, 2, 3, 4, 5 y 6 completadas. El frontend (Puerto 8080, SSR con TanStack Start) consume la API de Express por defecto mediante `src/services/`, `src/lib/api-adapters.ts` y `src/lib/data-source.ts`; el modo demo/mock sigue disponible con `VITE_DATA_SOURCE=mock`. El backend (Puerto 8000, Express 5 + Mongoose) tiene seis modelos Mongoose (incluye `User`), seed idempotente (1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos; admin opcional con `ADMIN_EMAIL`/`ADMIN_PASSWORD`), `npm run seed`, `GET /api/health` y la API REST de negocio: catálogo de solo lectura, creación y consulta de pedidos, transiciones, despacho, cobro y auditoría, con validación de payloads, `traceId` por petición, compare-and-set y compensación pedido + evento. La Fase 5 se verificó el 2026-12-11 con 63 pruebas de Vitest, `lint`, `tsc --noEmit` y `build` en el frontend, 216 pruebas de `node --test` en el backend, y un flujo real `POST /api/orders` → confirmed → preparing → ready → dispatch → delivered → payment contra MongoDB, con siete eventos y 409 en acciones duplicadas. La Fase 6 se verificó el 2026-12-12 con 256 pruebas de `node --test`, seed sin variables (omite el admin) y con variables (primer upsert crea `user_admin`, el segundo deja `matched=1, upserted=0`), hash `scrypt` verificable sin texto plano, fallos tempranos sin escrituras y `GET /api/health` + `/api/orders` sin cambios. Sigue pendiente la autenticación real: no hay login ni middleware; la matriz `can()` es declarativa (fases 7–12).

**Nota de fusión:** este documento absorbe el plan anterior `IMPLEMENTATION_PLAN_NEW.md` (que numeraba las fases nuevas 1–7). Esa numeración ya no se usa: las fases nuevas son 6–12 y la verificación final es la Fase 12, que reemplaza a la antigua “Fase 6 — Verificación integral”. Las tareas marcadas como completadas en la Parte II solo deben marcarse cuando estén implementadas y verificadas en el repositorio.
