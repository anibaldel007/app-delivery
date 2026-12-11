# SPEC 04 — Conectar React con la API Express/MongoDB

> **Estado:** Implemented
> **Depende de:** SPEC 01 (dominio MERN), SPEC 02 (backend Express, modelos y seed), SPEC 03 (API REST y reglas de negocio)
> **Fecha:** 2026-12-10
> **Objetivo:** Sustituir el seed y `localStorage` como fuente de verdad del store global por la API de SPEC 03 en el modo normal, conservando la interfaz y el modo demo como alternativa explícita.

## Por qué este spec existe

SPEC 03 dejó una API que valida estados, drivers, cobros y auditoría, pero el frontend todavía no la llama. Hoy `DeliveryProvider` arranca de `initialState()`, persiste todo en `localStorage` con la clave `deliveryos-demo-v2` y avanza pedidos con `transitionOrder` en el navegador. Hay dos fuentes de verdad: MongoDB y la pestaña del usuario.

Este spec conecta las dos sin rehacer los módulos. El store sigue siendo el único punto de lectura para Customer, POS, Driver, Hub y ERP; cambia quién confirma las mutaciones. La UI existente, los tipos de estado y la máquina de estados pura de `delivery-model.ts` se conservan.

Estado real al escribir este spec:

- `front-end/src/components/delivery/store.tsx` mantiene pedidos, catálogo, drivers, carrito, eventos, autoplay y highlight en un único contexto.
- `front-end/src/lib/delivery-model.ts` define `Status`, `Order`, `Product`, `Driver`, el seed y `transitionOrder`.
- `modules.tsx` resuelve nombres de producto contra `state.products` y llama a `advance`, `createOrder` y `close` de forma síncrona.
- `shell.tsx` muestra siempre Reset, Autoplay y las etiquetas "Demo/Mock".
- `front-end/` tiene 3 archivos de test con 35 pruebas; no existe capa `services`, ni `fetch`, ni `.env.example`.
- El backend no necesita cambios: los 10 endpoints de SPEC 03 ya cubren lectura, creación, transición, despacho, cobro y auditoría.

## Alcance

**In:**

- Capa `src/services/` con `api-client.ts`, `catalog.ts`, `orders.ts` y `events.ts`.
- Adaptadores API → store y store → API en `src/lib/api-adapters.ts`.
- Selección de fuente en `src/lib/data-source.ts` con `VITE_DATA_SOURCE` (`api` por defecto, `mock` para la demo).
- URL base configurable con `VITE_API_URL` (por defecto `http://localhost:8000`).
- Carga inicial de restaurante, productos, drivers, pedidos y eventos desde la API.
- Creación de pedidos con `POST /api/orders` y acciones de POS, Driver y cobro con `transition`, `dispatch` y `payment`.
- Actualización del store solo con la respuesta confirmada; `pending` por pedido y botones deshabilitados.
- Toasts para error de red, 400/403/404 y 409; refetch de pedidos y eventos tras un 409.
- Modo API sin leer ni escribir `localStorage`; carrito solo en memoria.
- Reset y Autoplay ocultos en modo API; sin cambios en modo mock.
- Refetch de pedidos y eventos al recuperar foco la ventana, sin polling.
- Estado inicial neutral en SSR para el modo API.
- Indicador de conexión con Reintentar en el shell.
- Pruebas nuevas de adaptadores, servicios y store en modo API.
- `front-end/.env.example` y documentación en `front-end/README.md`.
- Actualización de `IMPLEMENTATION_PLAN.md` (Fase 5) cuando la verificación manual esté completa.

**Out of scope (para specs o fases posteriores):**

- Cambios en el backend, endpoints nuevos, seed o reset por HTTP.
- WebSockets, SSE o polling periódico.
- Autenticación, roles, sesión de driver o `actor` verificado.
- CRUD de catálogo, múltiples restaurantes o selector de sucursal.
- Skeletons o rediseño de módulos; se usan los estados vacíos existentes.
- Migrar `Product.price` y `Order.total` a centavos en todo el frontend.
- Configurar variables de entorno o desplegar el backend en Lovable.
- Supabase.

## Modelo de datos y contrato

No se agregan entidades nuevas al dominio. Se agregan tipos de infraestructura y dos campos opcionales al ítem del pedido.

```ts
// src/lib/data-source.ts
export type DataSource = "api" | "mock";

// src/components/delivery/store.tsx
export type Connection = "connecting" | "online" | "offline";

// src/lib/delivery-model.ts — opcionales por exactOptionalPropertyTypes
export type Item = {
  productId: string;
  quantity: number;
  name?: string | undefined;      // snapshot del pedido; el carrito no lo usa
  unitPrice?: number | undefined; // Bs, snapshot del pedido
};

// Campos nuevos que expone useDelivery()
type Runtime = {
  mode: DataSource;
  connection: Connection;
  refreshing: boolean;
  creatingOrder: boolean;
  pending: Record<string, boolean>; // clave: código de pedido
};
```

Mapeo API → store, responsabilidad exclusiva de `api-adapters.ts`:

| API | Store |
|---|---|
| `restaurants[0]` (`id`, `name`, `branch`, `city`, `initials`) | `restaurant` |
| `product.priceCents` | `product.price = priceCents / 100` |
| `product.name`, `description`, `category`, `photo` | igual |
| `driver.id`, `name`, `active` | igual |
| `order.code` | `order.id` |
| `order.customer.name`, `phone`, `address` | `order.customer`, `order.phone`, `order.address` |
| `order.totalCents` | `order.total = totalCents / 100` |
| `order.items[]` (`name`, `unitPriceCents`) | `items[]` con `name` y `unitPrice` en Bs |
| `order.driverId: null` | `driverId: undefined` |
| `order.createdAt`, `updatedAt` | cadenas ISO sin convertir |
| evento (`id`, `orderId`, `type`, `label`, `from`, `to`, `actor`, `module`, `timestamp`, `traceId`) | `DeliveryEvent`; se ignora `driverId` |
| error `{ status, code, message, traceId }` | `ApiClientError` |

Payloads que construye el adaptador:

```ts
// POST /api/orders
{ restaurantId, customer: { name, phone, address }, selection: [{ productId, quantity }], actor: name }

// PATCH /api/orders/:code/transition — confirmed, preparing, ready, cancelled, delivered
{ to, module, actor, driverId? } // driverId solo si to = "delivered"

// PATCH /api/orders/:code/dispatch — ready → out_for_delivery
{ driverId, module, actor }

// PATCH /api/orders/:code/payment — delivered + draft → paid
{ module: "pos", actor }
```

Endpoints que consume el frontend:

| Uso | Petición |
|---|---|
| Bootstrap | `GET /api/restaurants?active=true`, `GET /api/products?available=true`, `GET /api/drivers`, `GET /api/orders`, `GET /api/events` |
| Crear pedido | `POST /api/orders` |
| Confirmar, preparar, listo, cancelar, entregar | `PATCH /api/orders/:code/transition` |
| Asignar rider y salir | `PATCH /api/orders/:code/dispatch` |
| Cerrar y cobrar | `PATCH /api/orders/:code/payment` |

Reglas de configuración y modo:

| Situación | Modo | Fuente |
|---|---|---|
| `VITE_DATA_SOURCE=api` | API | Mongo vía API |
| `VITE_DATA_SOURCE=mock` | Mock | Seed + `localStorage` |
| Sin variable, `MODE` distinto de `test` | API | Mongo vía API |
| Sin variable, `MODE === "test"` | Mock | Seed en memoria |

Convenciones:

- En el cable, importes enteros en centavos; en la UI, `number` en Bs y `money()` sin cambios.
- Fechas ISO 8601 tal como llegan; `formatTime` y `formatDateTime` sin cambios.
- `order.code` es el identificador visible; `nextId` queda en `0` en modo API y no se usa.
- El carrito no se envía al backend ni se persiste; vive en memoria de la SPA.
- En modo API no se toca `deliveryos-demo-v2`; la clave solo pertenece al modo mock.
- Restaurante placeholder en SSR y antes de la primera respuesta:
  `{ id: "", name: "Conectando…", branch: "—", city: "—", initials: "··" }`.
- Las variables `VITE_*` se leen en `import.meta.env["VITE_…"]` por `noPropertyAccessFromIndexSignature`.
- `.env.local` es el archivo local recomendado porque `*.local` ya está en `.gitignore`.

## Plan de implementación

Cada paso deja la aplicación ejecutable y es commiteable por separado.

1. **Fuente de datos y entorno.** Crear `src/lib/data-source.ts` con `resolveDataSource()`, `apiBaseUrl()` y `isApiMode()`. Reglas de la tabla anterior; `VITE_API_URL` por defecto `http://localhost:8000`, sin barra final. Crear `front-end/.env.example` con `VITE_DATA_SOURCE=api` y `VITE_API_URL=http://localhost:8000`. Verificar `npx tsc --noEmit`; sin variables, el modo mock sigue renderizando exactamente igual.
2. **Cliente HTTP.** Crear `src/services/api-client.ts` con `request<T>(path, init)`: base URL, `Content-Type: application/json`, timeout de 10 s con `AbortController`, parseo del cuerpo de error y `ApiClientError { status, code, message, traceId }`. Un fallo de red produce `code: "NETWORK_ERROR"` y un timeout `code: "TIMEOUT"`. Añadir `api-client.test.ts` con `fetch` mockeado: 200, 409 con `code`, error de red y timeout.
3. **Adaptadores.** Crear `src/lib/api-adapters.ts` con `centsToBs`, `toRestaurant`, `toProduct`, `toDriver`, `toOrder`, `toEvent`, `toSelection` y `toCreateOrderPayload`. Añadir `api-adapters.test.ts` con la respuesta realista de `GET /api/orders` de SPEC 03 (incluye `unitPriceCents`, `customer` objeto y `driverId: null`) y un evento.
4. **Servicios por recurso.** Crear `src/services/catalog.ts`, `orders.ts` y `events.ts`: `fetchRestaurants`, `fetchProducts`, `fetchDrivers`, `fetchOrders`, `fetchEvents`, `createOrder`, `transitionOrder`, `dispatchOrder`, `payOrder`. Cada función arma URL, método y cuerpo y devuelve tipos ya adaptados. Añadir tests de URL, query y cuerpo con `fetch` mockeado.
5. **Modelo y estado neutral.** En `src/lib/delivery-model.ts`, agregar `name?` y `unitPrice?` a `Item` y exportar `API_PLACEHOLDER_RESTAURANT` y `createApiInitialState()`. No tocar `initialState()`, `transitionOrder` ni el seed. Añadir tests de que el estado API nace vacío y de que el seed sigue con 4 pedidos y 12 productos.
6. **Lectura inicial en el store.** En `store.tsx`, ramificar por `resolveDataSource()` sin modificar el camino mock: estado neutral en API, bootstrap con `Promise.all` de restaurante, productos, drivers, pedidos y eventos, y `connection`/`refreshing`/`loaded` coherentes. Sin `localStorage` en API. Guardia de peticiones obsoletas con un contador incremental. Un fallo deja `offline`, muestra toast y no cae al seed. Verificar con backend y seed: 12 productos, 1 driver y 4 pedidos visibles en `/hub`; DevTools sin clave `deliveryos-demo-v2`.
7. **Mutaciones en el store.** Implementar en modo API `createOrder` (`POST`, espera respuesta, vacía el carrito, inserta `{ order, event }`), `advance` (`out_for_delivery` → `/dispatch`; `delivered` → `/transition` con `driverId`; resto → `/transition`) y `close` (`/payment`, módulo `pos`). Actualizar solo con la respuesta; marcar `pending[code]` y `creatingOrder`; desbloquear al terminar; conservar el carrito si la creación falla. Toast con `error.message`; en 409, refetch de pedidos y eventos. Verificar: crear en `/customer` y comprobar el nuevo `DOS-####` en Mongo con `GET /api/orders`.
8. **Resincronización.** Extraer `refreshAll()` para pedidos y eventos y usarlo en el arranque fallido, en Reintentar y tras un 409. En modo API, escuchar `focus` y `visibilitychange` (solo cuando la pestaña vuelve a ser visible) y refrescar si no hay `refreshing`, `creatingOrder` ni `pending`. Sin intervalos. Verificar: crear un pedido con `curl` y recuperar foco; aparece sin recargar.
9. **Módulos.** Ajustes mínimos en `modules.tsx`: nombre del ítem como `item.name ?? catálogo`, `await createOrder(...)` en el formulario del cliente, botón de creación deshabilitado con `creatingOrder` y acciones de POS/Driver/cobro deshabilitadas con `pending[order.id]`. Mantener layout, etiquetas y estructura de tarjetas.
10. **Shell.** En `shell.tsx`, ocultar Reset y Autoplay cuando `mode === "api"`. Reemplazar la píldora fija por `Conectando…`, `API en línea` o `Sin conexión` con botón Reintentar. Mostrar `MOCK` solo en modo mock; Gateway y Odoo conservan su etiqueta de integración simulada. Verificar apagando el backend: sin crash y con reintento funcional.
11. **Pruebas del store en modo API.** Crear `src/components/delivery/store.api.test.tsx` con `vi.stubEnv("VITE_DATA_SOURCE", "api")` y `fetch` mockeado: bootstrap, creación confirmada, rutas transition/dispatch/payment, error de red sin mutación, 409 con refetch, refetch por foco y cero accesos a `localStorage`. Ajustar `store.test.tsx` solo al `await` de `createOrder` si su firma pasa a `Promise`; no cambiar aserciones ni el comportamiento mock.
12. **Documentación.** Añadir a `front-end/README.md` los dos modos, las variables, el orden de arranque (Mongo → `npm run seed` → backend → frontend) y la tabla de qué se persiste en cada modo. Actualizar `IMPLEMENTATION_PLAN.md` (Fase 5) solo cuando los criterios estén verificados a mano.

## Criterios de aceptación

- [x] Con `VITE_DATA_SOURCE=api`, backend sembrado y `npm run dev` en ambos proyectos, el frontend muestra el mismo restaurante, 12 productos, 1 driver y 4 pedidos que `GET /api/...` devuelve.
- [x] En modo API, `localStorage` no contiene `deliveryos-demo-v2` ni ninguna otra clave escrita por el store (DevTools → Application).
- [x] Crear un pedido en `/customer` ejecuta `POST /api/orders`; el código real `DOS-####` aparece en Customer, POS, Hub, Driver y ERP sin recargar, el carrito queda vacío y `GET /api/orders` incluye el pedido.
- [x] Confirmar, preparar, marcar listo, asignar rider, marcar salida, marcar entregado y cerrar/cobrar persisten en MongoDB y se reflejan en los seis módulos sin recargar la SPA.
- [x] Cada acción válida agrega exactamente un evento visible en `/erp`; no hay eventos duplicados por doble clic.
- [x] "Marcar salida" desde Driver sobre un pedido `ready` asignado no duplica el despacho; repetir la acción sobre un pedido ya en ruta responde 409 y muestra toast.
- [x] Un 400/403/404/409 muestra el `message` del backend en un toast y no muta el store; un 409 además resincroniza pedidos y eventos.
- [x] Un fallo de red (backend detenido) muestra toast, deja `connection: "offline"` y no vacía pedidos ni carrito.
- [x] Al recuperar foco la ventana, pedidos y eventos se actualizan sin polling ni recarga.
- [x] Si el backend no responde al arrancar, el shell muestra "Sin conexión" con Reintentar, no aparece el seed demo y la UI no lanza errores.
- [x] En modo API no aparecen Reset ni Autoplay; con `VITE_DATA_SOURCE=mock` el seed, `localStorage`, Reset, Autoplay y los 35 tests previos siguen funcionando.
- [x] El SSR en modo API renderiza el placeholder y colecciones vacías; no hay warnings de hidratación ni aparece `DOS-1041` en el HTML inicial.
- [x] Las rutas `/`, `/hub`, `/customer`, `/pos`, `/driver` y `/erp` renderizan sin errores de consola con datos de la API.
- [x] `cd front-end && npm test`, `npm run lint`, `npx tsc --noEmit` y `npm run build` pasan; `cd back-end && npm test` sigue pasando sin cambios.
- [x] El diff de la fase solo toca `front-end/`, `specs/` e `IMPLEMENTATION_PLAN.md`; ningún archivo de `back-end/` cambia.

## Decisiones tomadas y descartadas

- **Sí:** API por defecto y `VITE_DATA_SOURCE=mock` como modo demo. Es el objetivo de la fase; la demo queda a un flag explícito y no se mezcla con datos reales.
- **No:** dejar el mock por defecto. Retrasaría la Fase 5 y mantendría dos fuentes de verdad en el flujo normal.
- **Sí:** Reset y Autoplay ocultos en modo API. Evita borrar o mover datos reales y evita eventos falsos en la auditoría.
- **No:** "Reset" contra la API. El backend no tiene seed ni reset por HTTP y el plan prohíbe truncar la base desde la UI.
- **Sí:** sin `localStorage` en modo API; carrito en memoria. MongoDB es la única fuente de verdad.
- **No:** caché de lectura en `localStorage`. Mostraría datos viejos como reales y compite con el backend.
- **Sí:** refetch al enfocar, sin polling. Cubre la misma SPA y dos pestañas sin intervalos ni carga constante.
- **No:** WebSockets o SSE. Añaden infraestructura y quedan fuera del alcance del plan.
- **Sí:** adaptadores convierten centavos a Bs. `money()` y los cálculos de los módulos no cambian.
- **No:** migrar todo el frontend a centavos. Toca toda la UI por un beneficio que el adaptador ya resuelve.
- **Sí:** snapshot opcional de nombre y precio en `Item`. Respeta la invariante de SPEC 01 y cae al catálogo si falta.
- **Sí:** actualizar solo con la respuesta confirmada y `pending` por pedido. Cumple la tarea de la fase y evita dobles mutaciones.
- **No:** actualización optimista con rollback. Complica eventos, totales y conflictos sin necesidad para la demo.
- **Sí:** 409 → toast + refetch. El usuario ve el estado real y entiende por qué no se aplicó su acción.
- **No:** reintento automático del 409. Un bucle de reintentos puede repetir una operación que ya no corresponde.
- **Sí:** capa `services` + `adapters` separada. Facilita pruebas y mantiene el store legible.
- **No:** un único `api.ts` con todo. Mezcla transporte, mapeo y recursos.
- **Sí:** estado inicial neutral en SSR. Evita mostrar el seed demo en modo API y cualquier desajuste de hidratación.
- **No:** renderizar el seed como placeholder. Mostraría pedidos que no existen en Mongo.
- **Sí:** en `MODE === "test"` el modo por defecto es `mock`, salvo variable explícita. Los tests actuales no dependen de `fetch` y los nuevos fuerzan `api` con `vi.stubEnv`.
- **Sí:** indicador de conexión + estados vacíos existentes. Cumple el manejo de errores sin rediseñar los módulos.
- **No:** skeletons por módulo. Añaden trabajo visual fuera del objetivo de la fase.
- **Sí:** `createOrder` pasa a `Promise<string | undefined>` para poder esperar la API; el modo mock resuelve de inmediato y solo se ajusta el `await` en los tests existentes. Sus aserciones no cambian.
- **No:** un fallback silencioso a mock cuando la API falla. Ocultaría un problema real de conectividad y mezclaría datos.
- **Sí:** `available=true` en productos y sin filtro de `active` en drivers; la UI ya filtra drivers activos.
- **No:** cambios en el backend. La API de SPEC 03 ya cubre lectura, mutación y auditoría.
- **No:** múltiples restaurantes o selector de sucursal. El seed tiene uno y la UI también.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Con API por defecto, el preview de Lovable (sin backend) queda sin datos | Documentar `VITE_DATA_SOURCE=mock`; configurar variables en Lovable queda fuera de este spec. El shell muestra "Sin conexión" y permite reintentar. |
| CORS si cambia el puerto del frontend | Mantener `strictPort` en 8080 y `CLIENT_ORIGIN` con ese origen. |
| Dos pestañas o una mutación lenta pisan el estado | `pending` por pedido, guardia de respuestas obsoletas y refetch tras 409. |
| `PRODUCT_UNAVAILABLE` porque el catálogo cambió con el carrito abierto | Toast del backend y refetch de productos; el carrito se conserva para que el usuario lo ajuste. |
| Muchos 409 seguidos (`ORDER_CHANGED`) | Refetch una vez por fallo, sin reintentos automáticos en bucle. |
| Latencia percibida al esperar cada mutación | Botones deshabilitados y toasts de resultado; no se promete optimismo. |
| El seed asigna el driver al pedido `ready`; elegir otro rider en POS devuelve `DRIVER_ALREADY_ASSIGNED` | Toast + refetch; el pedido muestra el rider real. No se agrega reasignación en esta fase. |
| Reloj fijo del seed vs timestamps reales de pedidos nuevos | El modo API usa los timestamps del backend; el reloj fijo solo aplica al modo mock. |
| El HTML SSR en modo API llega vacío hasta la hidratación | Aceptado para evitar datos demo falsos; la píldora "Conectando…" explica el estado. |
| Cambiar `.env.local` no surte efecto | Vite inyecta `VITE_*` al arrancar; hay que reiniciar `npm run dev`. |
| Tests que dependen del modo por defecto | Defecto `mock` en `MODE === "test"` y `vi.stubEnv` explícito en los tests de API. |
| Cambiar de modo deja la clave `deliveryos-demo-v2` de una sesión mock anterior | En modo API se ignora por completo; al volver a mock se restaura esa demo previa, que es el comportamiento esperado del modo demo. |
| El nombre del producto se congela en el pedido y ya no sigue al catálogo | Es el snapshot que exige SPEC 01; el catálogo solo se usa como fallback. |
| `nextId` y otros campos del seed quedan residuales en el estado API | `nextId: 0`, colecciones vacías al inicio y ningún render los usa como fuente de verdad. |

## Qué **no** está en este spec

- Endpoints nuevos, seed/reset por HTTP o cambios de reglas en Express.
- WebSockets, SSE, polling o sincronización multiusuario en tiempo real.
- Autenticación, roles, permisos por módulo o `actor` verificado.
- Edición de catálogo, multi-restaurante o selector de sucursal.
- Skeletons, rediseño visual o cambios de etiquetas fuera de los descritos.
- Migración del modelo de dinero a centavos.
- Configuración de entorno o despliegue en Lovable.
- Reasignar un rider ya asignado o editar un pedido creado.

Cada uno, si llega, va en su propio spec.
