# SPEC 03 — API REST y reglas de negocio del pedido

> **Estado:** Implemented
> **Depende de:** SPEC 01 (dominio MERN), SPEC 02 (backend Express, modelos y seed)
> **Fecha:** 2026-12-10
> **Objetivo:** Exponer la API REST de catálogo, pedidos, transiciones, despacho, cobro y auditoría sobre los modelos de SPEC 02, validando payloads, aplicando la máquina de estados en el servidor y registrando un evento con `traceId` por operación.

## Por qué este spec existe

SPEC 02 dejó modelos, seed, `GET /api/health` y un dominio puro con `applyTransition`, `createOrder` y `closePayment`. Nada de eso se puede invocar por HTTP: `routes/` solo tiene `health.js`, `controllers/` y `services/` están vacíos, `express.json()` nunca se usa y `globalErrorHandler` solo se activa con el 404.

Sin esta fase, la Fase 5 no tiene a quién llamar y el frontend seguiría siendo la única autoridad sobre estados, totales y auditoría. Este spec convierte el dominio existente en la única puerta de escritura del pedido.

## Alcance

**In:**

- Routers, controladores delgados y servicios para los recursos de negocio.
- `GET /api/restaurants`, `GET /api/products` y `GET /api/drivers` de solo lectura.
- `GET /api/orders` con filtros `status`, `posStatus`, `driverId`, `restaurantId` y `limit`.
- `POST /api/orders` con `code` generado por el backend.
- `PATCH /api/orders/:code/transition` para la matriz de estados, excluyendo `out_for_delivery`.
- `PATCH /api/orders/:code/dispatch` para asignar driver y pasar a `out_for_delivery` en una sola operación.
- `PATCH /api/orders/:code/payment` para pasar `posStatus` de `draft` a `paid`.
- `GET /api/events` con filtros `orderId`, `type`, `module`, `traceId` y `limit`.
- Validación de payloads en una capa propia, con rechazo explícito de `code`, `status`, `posStatus` e `items` en los cuerpos de entrada.
- Whitelist de módulo por destino de transición.
- `traceId` por petición, reutilizado como `traceId` del evento de auditoría y devuelto en errores.
- Mapeo `DomainError`/`ApiError` a respuestas HTTP con `code`, `message`, `status`, `traceId` y `errorStack`.
- Escritura consistente pedido + evento: compare-and-set por estado y compensación si falla el evento.
- Serialización: fechas ISO 8601, importes en centavos enteros, `_id` de catálogo expuesto como `id`.
- Pruebas con `node --test` sobre validación, serialización, generación de código, servicios (casos válidos, inválidos, inexistentes, concurrencia y fallo de auditoría) y controladores.
- Actualización de `back-end/README.md` y de `IMPLEMENTATION_PLAN.md`.

**Out of scope (para specs o fases posteriores):**

- Capa `services` del frontend, variables de entorno del navegador y retirada del mock (Fase 5).
- Autenticación, roles, sesión de driver y autorización por usuario.
- Endpoints de escritura de restaurantes, productos o drivers.
- `DELETE` de pedidos, reset de base o seed por HTTP.
- Edición de cliente o ítems de un pedido ya creado.
- Paginación por cursor, ordenamiento configurable o búsqueda por texto.
- `mongodb-memory-server`, `supertest`, Docker, replica set o transacciones.
- WebSockets, polling o sincronización multiusuario.
- Cambios en `front-end/`, en `back-end/domain/`, en `DOMAIN.md` o en el seed.
- Rate limiting, compresión, helmet o logging estructurado.

## Contrato HTTP y modelo de datos

No se agregan campos a los esquemas de SPEC 02. Lo nuevo es el contrato de transporte, la generación de `code` y la forma de las respuestas.

Convenciones:

- **Identificador de pedido:** `code` (`DOS-####`). El `_id` ObjectId nunca se expone.
- **Identificador de catálogo:** `_id` se serializa como `id`; los documentos de pedido y evento no llevan `id` adicional.
- **Importes:** `subtotalCents`, `totalCents`, `unitPriceCents`, `lineTotalCents` como enteros. La API nunca devuelve `Bs 325,00`.
- **Fechas:** `createdAt`, `updatedAt` y `timestamp` como cadena ISO 8601 (`toISOString()`), no como `Date` de Mongoose.
- **Respuestas de lista:** array plano, sin envelope.
- **Respuestas de mutación:** `{ order, event }`, donde `event` es el evento de auditoría generado por esa operación.
- **Trace:** `middlewares/requestTrace.js` asigna `req.traceId = makeTraceId()` al inicio de cada petición. Se copia al evento y a la cabecera `X-Trace-Id` de la respuesta.
- **Cuerpos estrictos:** se rechazan con 400 las claves `code`, `status`, `posStatus`, `items`, `_id` y `totalCents` en cualquier body. El cliente no propone estado ni precios.

### Endpoints

| Método | Ruta | Body | Éxito | Uso |
|---|---|---|---|---|
| `GET` | `/api/health` | — | 200 / 503 | Sin cambios (SPEC 02) |
| `GET` | `/api/restaurants` | — | 200 `Restaurant[]` | Consultar sucursales |
| `GET` | `/api/products` | — | 200 `Product[]` | Catálogo |
| `GET` | `/api/drivers` | — | 200 `Driver[]` | Repartidores |
| `GET` | `/api/orders` | — | 200 `Order[]` | Pedidos, con filtros |
| `POST` | `/api/orders` | `CreateOrder` | 201 `{ order, event }` | Crear pedido |
| `PATCH` | `/api/orders/:code/transition` | `Transition` | 200 `{ order, event }` | Cambiar estado |
| `PATCH` | `/api/orders/:code/dispatch` | `Dispatch` | 200 `{ order, event }` | Asignar driver y salir |
| `PATCH` | `/api/orders/:code/payment` | `Payment` | 200 `{ order, event }` | Cobrar pedido entregado |
| `GET` | `/api/events` | — | 200 `OrderEvent[]` | Auditoría |

### `POST /api/orders`

```json
{
  "restaurantId": "rest_01",
  "customer": {
    "name": "María González",
    "phone": "555 010 2020",
    "address": "Colima 145, Roma Norte"
  },
  "selection": [{ "productId": "p2", "quantity": 2 }],
  "actor": "María González"
}
```

- `restaurantId`, `customer` y `selection` son obligatorios; `actor` es opcional y por defecto es `customer.name`.
- `selection` exige al menos un ítem, `productId` de tipo string y `quantity` entero ≥ 1. No se permiten productos repetidos.
- El backend carga el restaurante y los productos, y llama a `createOrder` del dominio con `catalog` mapeado a `{ id, name, priceCents, available }`.
- El `code` lo calcula `nextOrderCode()` a partir de los códigos existentes: toma el mayor sufijo numérico y suma 1. Base si no hay pedidos: `DOS-1001`. Con el seed actual el primer pedido es `DOS-1045`.
- Si el insert falla por índice único en `code` (`E11000`), se recalcula y reintenta hasta 3 veces; después responde 409 `CODE_CONFLICT`.
- El pedido nace `status: "created"`, `posStatus: "draft"`, `driverId: null`.
- `createdAt` y `updatedAt` los fija el servidor; el cliente no los envía.
- Respuesta 201 con `Location: /api/orders/DOS-1045`.
- Si falla la creación del evento, se ejecuta `orders.remove(code)` como compensación y se responde 500 `AUDIT_WRITE_FAILED`.

### `PATCH /api/orders/:code/transition`

```json
{ "to": "confirmed", "module": "pos", "actor": "POS" }
```

- `to` es obligatorio y debe pertenecer a `STATUSES`. `module` es opcional (`pos` por defecto) y debe pertenecer a `MODULES`. `actor` es opcional; por defecto se usa `POS`, `Driver`, `Cliente` o `Sistema` según el módulo.
- `driverId` solo se acepta (y es obligatorio) cuando `to = "delivered"`.
- `to = "out_for_delivery"` se rechaza con 409 `DISPATCH_REQUIRED`; el despacho solo existe en `/dispatch`.
- `to = "paid"`, `"draft"` o `"cancel"` se rechazan con 400 `INVALID_PAYLOAD`: `posStatus` no se escribe por esta ruta.

Whitelist de módulo por destino:

| `to` | Módulos permitidos |
|---|---|
| `confirmed` | `pos` |
| `preparing` | `pos` |
| `ready` | `pos` |
| `cancelled` | `pos`, `customer`, `driver` |
| `delivered` | `driver` |

Un módulo fuera de la lista responde 403 `MODULE_NOT_ALLOWED`. El destino sigue validándose contra la matriz de `TRANSITIONS`, así que `created → delivered` es 409 `INVALID_TRANSITION` aunque el módulo sea correcto.

### `PATCH /api/orders/:code/dispatch`

```json
{ "driverId": "driver_01", "module": "pos", "actor": "POS" }
```

- Requiere una orden en `ready`. `driverId` es obligatorio; `module` acepta `pos` o `driver` (por defecto `pos`).
- El servicio carga el driver antes de invocar el dominio: inexistente → 404 `DRIVER_NOT_FOUND`; `active: false` → 409 `DRIVER_INACTIVE`.
- `applyTransition` con `to: "out_for_delivery"` asigna `driverId` y cambia el estado en una sola escritura.
- Un pedido ya en ruta responde 409 `INVALID_TRANSITION` y no genera evento nuevo.
- POS y Driver llaman al mismo endpoint, así que no hay dos caminos que dupliquen la transición.

### `PATCH /api/orders/:code/payment`

```json
{ "module": "pos", "actor": "POS" }
```

- Solo válido para `status: "delivered"` y `posStatus: "draft"`; cualquier otro caso es 409 `PAYMENT_NOT_ALLOWED`.
- Llama a `closePayment` del dominio: `posStatus` pasa a `paid` y el evento es `payment_closed` con `from: null`, `to: null`.
- Un pedido `paid` o `cancel` no se puede volver a cobrar.
- El módulo permitido es solo `pos`; otro módulo responde 403 `MODULE_NOT_ALLOWED`.

### Filtros y orden

| Ruta | Filtros | Orden | Límite |
|---|---|---|---|
| `/api/orders` | `status`, `posStatus`, `driverId`, `restaurantId` | `createdAt` desc | 100 por defecto, 1–200 |
| `/api/events` | `orderId`, `type`, `module`, `traceId` | `timestamp` desc | 200 por defecto, 1–500 |
| `/api/products` | `category`, `available`, `restaurantId` | `_id` asc | sin límite |
| `/api/drivers` | `active`, `restaurantId` | `_id` asc | sin límite |
| `/api/restaurants` | `active` | `_id` asc | sin límite |

- Un valor fuera del enum en `status`, `posStatus`, `type`, `module` o `category`, o un `limit` no entero fuera de rango, responde 400 `INVALID_PAYLOAD`.
- `available` y `active` solo aceptan `true`/`false`.
- El orden visual por categoría y el orden de productos dentro de una categoría siguen siendo responsabilidad de la Fase 5.

### Forma de `Order` y `OrderEvent` serializados

```json
{
  "code": "DOS-1044",
  "restaurantId": "rest_01",
  "branch": "Roma Norte",
  "customer": { "name": "Diego Ramírez", "phone": "555 010 2020", "address": "Orizaba 120, Roma Norte" },
  "items": [
    { "productId": "p2", "name": "Tacos de birria", "unitPriceCents": 14500, "quantity": 2, "lineTotalCents": 29000 },
    { "productId": "p5", "name": "Agua de jamaica", "unitPriceCents": 3500, "quantity": 1, "lineTotalCents": 3500 }
  ],
  "subtotalCents": 32500,
  "totalCents": 32500,
  "status": "out_for_delivery",
  "posStatus": "draft",
  "driverId": "driver_01",
  "createdAt": "2026-12-08T17:54:00.000Z",
  "updatedAt": "2026-12-08T17:54:00.000Z"
}
```

```json
{
  "id": "5f0f6c1e-6d3a-4a55-9e3a-2f0c7d8b1a20",
  "orderId": "DOS-1044",
  "type": "status_changed",
  "label": "En ruta",
  "from": "ready",
  "to": "out_for_delivery",
  "actor": "POS",
  "module": "pos",
  "timestamp": "2026-12-09T12:00:00.000Z",
  "traceId": "trace_2a1c9e77-5b4a-4f6e-9d1c-3a8f0b7e6d21",
  "driverId": "driver_01"
}
```

El mapeo vive en `services/serializers.js` y es el único lugar que convierte `Date` a ISO y `_id` a `id`.

### Errores

`globalErrorHandler` conserva su forma y agrega `code` y `traceId`:

```json
{
  "status": 409,
  "code": "INVALID_TRANSITION",
  "message": "Transición inválida: Nuevo → Entregado.",
  "traceId": "trace_2a1c9e77-5b4a-4f6e-9d1c-3a8f0b7e6d21",
  "errorStack": ""
}
```

| `code` | HTTP | Origen |
|---|---|---|
| `INVALID_TRANSITION` | 409 | `DomainError` |
| `DRIVER_REQUIRED`, `DRIVER_MISMATCH`, `DRIVER_NOT_ASSIGNED`, `DRIVER_ALREADY_ASSIGNED`, `DRIVER_INACTIVE` | 409 | `DomainError` |
| `PAYMENT_NOT_ALLOWED` | 409 | `DomainError` |
| `PRODUCT_UNAVAILABLE` | 409 | `DomainError` |
| `CUSTOMER_DATA_REQUIRED`, `EMPTY_ORDER`, `INVALID_QUANTITY`, `DUPLICATE_ITEM`, `PRODUCT_NOT_FOUND`, `INVALID_AMOUNT`, `INVALID_EVENT_CONTEXT` | 400 | `DomainError` |
| `INVALID_PAYLOAD` | 400 | `ApiError` |
| `MODULE_NOT_ALLOWED` | 403 | `ApiError` |
| `ORDER_NOT_FOUND`, `RESTAURANT_NOT_FOUND`, `DRIVER_NOT_FOUND`, `NOT_FOUND` | 404 | `ApiError` / `notFound` |
| `DISPATCH_REQUIRED`, `ORDER_CHANGED`, `CODE_CONFLICT` | 409 | `ApiError` |
| `AUDIT_WRITE_FAILED`, `INTERNAL` | 500 | `ApiError` |

- `services/api-error.js` define `ApiError` con `statusCode`, `code` y `message`. El dominio no se modifica.
- `errorStack` solo aparece con `NODE_ENV=development`, igual que hoy.
- `notFound.js` añade `code: "NOT_FOUND"` al error que ya crea.

### Consistencia pedido + evento

Sin transacciones (el `mongod` usado es standalone):

1. El servicio valida el payload y carga el pedido por `code`. Inexistente → 404.
2. Llama al dominio con `{ actor, module, drivers, driverId, now: nowIso(), traceId: req.traceId }`.
3. Escribe el pedido con compare-and-set: `findOneAndUpdate({ code, status: estadoLeído }, { $set: { status, posStatus, driverId, updatedAt } })`. Si no matchea, responde 409 `ORDER_CHANGED` y no crea evento.
4. Inserta el evento.
5. Si la inserción del evento falla, restaura el pedido con los valores previos (`status`, `posStatus`, `driverId`, `updatedAt`) y responde 500 `AUDIT_WRITE_FAILED`.

La creación de pedido sigue el mismo patrón: insertar pedido, insertar evento y, si el evento falla, borrar el pedido recién creado.

### Repositorios y servicios

`services/repositories.js` expone la implementación Mongoose con `.lean()` y esta interfaz, que es la que reciben los servicios:

```js
{
  restaurants: { byId(id), list(filter) },
  products:    { byIds(ids), list(filter) },
  drivers:     { byId(id), byIds(ids), list(filter) },
  orders:      { byCode(code), list(filter, limit), create(doc), updateIfCurrentStatus(code, expected, patch), restore(code, snapshot), remove(code), listCodes() },
  events:      { create(event), list(filter, limit) },
}
```

- `orders.listCodes()` devuelve solo `{ code }`; el cálculo del siguiente número es puro (`services/order-code.js`).
- Los servicios reciben `{ repos }` como dependencia inyectable: `transitionOrder(payload, { repos, traceId })`. En producción se usa el objeto de `repositories.js`; en pruebas, un fake en memoria.
- `services/validation.js` valida y normaliza cuerpos y query strings, y devuelve datos listos para el dominio.
- `services/orders-service.js` concentra creación, transición, despacho, cobro y listado.
- `services/catalog-service.js` y `services/events-service.js` solo leen.
- Los controladores se limitan a extraer `req.params`, `req.body`, `req.query`, `req.traceId`, llamar al servicio y responder con el código correcto.

## Plan de implementación

Cada paso deja `npm start` ejecutable y es commiteable por separado.

1. **Errores y trazabilidad.** Crear `services/api-error.js`, `middlewares/requestTrace.js` y `middlewares/asyncHandler.js`. Extender `globalErrorHandler` con `code` y `traceId` sin cambiar `status`, `message` ni `errorStack`, y añadir `code: "NOT_FOUND"` a `notFound.js`. Montar `requestTrace` en `app.js` después de CORS. Verificar `GET /`, `GET /api/health` y una ruta inexistente.
2. **Serializadores.** Crear `services/serializers.js` con `serializeOrder`, `serializeEvent`, `serializeProduct`, `serializeDriver` y `serializeRestaurant`. Pruebas en `services/__tests__/serializers.test.js`: fechas ISO, centavos intactos, `_id` como `id`, `Order` sin `_id`.
3. **Repositorios.** Crear `services/repositories.js` con las funciones de la interfaz, `.lean()` y filtros construidos a partir de un objeto ya validado. Sin lógica de negocio ni validación. Comprobar `node -e "require('./services/repositories')"` desde `back-end/`.
4. **Validación.** Crear `services/validation.js` con `parseCreateOrder`, `parseTransition`, `parseDispatch`, `parsePayment`, `parseOrderFilters`, `parseEventFilters`, `parseProductFilters`, `parseDriverFilters` y `parseRestaurantFilters`. Rechazar claves de estado, tipos incorrectos, enums inválidos y límites fuera de rango. Pruebas en `services/__tests__/validation.test.js`.
5. **Código de pedido.** Crear `services/order-code.js` con `nextOrderCode(codes)` (base `DOS-1001`, sufijo numérico máximo + 1). Pruebas con lista vacía, códigos del seed, huecos y `DOS-9999` → `DOS-10000`.
6. **Creación de pedidos.** Crear `services/orders-service.js` con `createOrderFromPayload`. Cargar restaurante y productos, invocar `createOrder`, generar código, persistir con reintento ante `E11000` y compensar si falla el evento. Pruebas con repos falsos: válido, producto inexistente, producto no disponible, selección vacía, duplicado, restaurante inexistente y fallo de auditoría.
7. **Transición y despacho.** Añadir `transitionOrder` y `dispatchOrder` a `services/orders-service.js`: whitelist de módulo, rechazo de `out_for_delivery` en `/transition`, prechequeo de driver, compare-and-set y compensación. Pruebas: transición válida, transición inválida, módulo no permitido, pedido inexistente, driver inexistente/inactivo, doble despacho, `ORDER_CHANGED` y fallo al insertar el evento.
8. **Cobro y consultas.** Añadir `closeOrderPayment` y `listOrders` a `services/orders-service.js`; crear `services/events-service.js` y `services/catalog-service.js`. Pruebas: cobro válido, cobro duplicado, cobro desde estado equivocado, filtros de pedidos/eventos y límites.
9. **Controladores y rutas.** Crear `controllers/orders-controller.js`, `controllers/catalog-controller.js` y `controllers/events-controller.js`, y `routes/orders.js`, `routes/catalog.js` y `routes/events.js`. Montar `/api/orders`, el router de catálogo en `/api` y `/api/events` en `app.js` antes de `notFound`. Verificar con `curl` cada endpoint contra Mongo y el seed.
10. **Pruebas de controlador.** Añadir `controllers/__tests__/controllers.test.js` con `req`/`res` falsos: 201 en creación, 200 en mutaciones, propagación de errores a `next` y `X-Trace-Id` presente. Añadir todos los archivos nuevos al script `test` de `package.json`.
11. **Documentación.** Actualizar `back-end/README.md` con tabla de endpoints, ejemplos `curl`, códigos de error, whitelist de módulos, compensación y límites de filtros. Marcar la Fase 4 en `IMPLEMENTATION_PLAN.md` solo cuando los criterios estén verificados.

## Criterios de aceptación

- [x] `cd back-end && npm start` arranca sin cambios en `/` ni en `GET /api/health`.
- [x] `GET /api/restaurants`, `/api/products` y `/api/drivers` responden 200 con 1, 12 y 1 documentos del seed, con `id` en lugar de `_id`.
- [x] `GET /api/orders` responde 200 con los 4 pedidos del seed, `createdAt`/`updatedAt` ISO, importes en centavos y sin `_id`.
- [x] `GET /api/orders?status=ready` devuelve solo `DOS-1043`; `?status=inventado` responde 400 `INVALID_PAYLOAD`; `?limit=0` y `?limit=201` responden 400.
- [x] `GET /api/events` responde 200 ordenado por `timestamp` descendente; `?orderId=DOS-1041` devuelve un solo evento; `?traceId=` inexistente devuelve `[]`.
- [x] `POST /api/orders` con `p2 × 2` + `p5 × 1` responde 201, `code: "DOS-1045"`, `status: "created"`, `posStatus: "draft"`, `totalCents: 32500`, y devuelve `Location`.
- [x] El evento de creación tiene `type: "created"`, `from: null`, `to: "created"`, `module: "customer"` y el mismo `traceId` que la cabecera `X-Trace-Id`.
- [x] Tres `POST` consecutivos generan `DOS-1045`, `DOS-1046` y `DOS-1047` sin duplicados.
- [x] `POST /api/orders` con `status`, `posStatus`, `code` o `items` en el body responde 400 `INVALID_PAYLOAD`.
- [x] `POST /api/orders` con producto inexistente responde 400 `PRODUCT_NOT_FOUND` y no crea pedido ni evento.
- [x] `POST /api/orders` con producto `available: false` o `quantity: 0` responde 409 `PRODUCT_UNAVAILABLE` o 400 `INVALID_QUANTITY`, respectivamente.
- [x] `POST /api/orders` con `restaurantId` inexistente responde 404 `RESTAURANT_NOT_FOUND`.
- [x] `PATCH /api/orders/DOS-1041/transition` con `{ "to": "confirmed", "module": "pos" }` responde 200, deja `status: "confirmed"` y crea un evento `status_changed` con `from: "created"`, `to: "confirmed"` y `driverId: null`.
- [x] `PATCH /api/orders/DOS-1041/transition` con `{ "to": "delivered", "module": "driver", "driverId": "driver_01" }` responde 409 `INVALID_TRANSITION`, no muta el pedido y no crea evento.
- [x] La misma transición `created → confirmed` con `module: "driver"` responde 403 `MODULE_NOT_ALLOWED`.
- [x] `PATCH /api/orders/DOS-9999/transition` responde 404 `ORDER_NOT_FOUND`.
- [x] `PATCH /api/orders/DOS-1041/transition` con `{ "to": "out_for_delivery", "driverId": "driver_01" }` responde 409 `DISPATCH_REQUIRED`.
- [x] `PATCH /api/orders/DOS-1043/dispatch` con `{ "driverId": "driver_01" }` responde 200, deja `status: "out_for_delivery"` y `driverId: "driver_01"`, y crea un único evento.
- [x] Repetir `dispatch` sobre `DOS-1043` responde 409 y no crea un segundo evento.
- [x] `dispatch` con `driverId: "driver_99"` responde 404 `DRIVER_NOT_FOUND`; con un driver `active: false` responde 409 `DRIVER_INACTIVE`.
- [x] `PATCH /api/orders/DOS-1044/transition` con `{ "to": "delivered", "module": "driver", "driverId": "driver_02" }` responde 409 `DRIVER_MISMATCH` y no muta el pedido.
- [x] `PATCH /api/orders/DOS-1044/transition` con `{ "to": "delivered", "module": "driver", "driverId": "driver_01" }` responde 200 y deja `status: "delivered"`.
- [x] `PATCH /api/orders/DOS-1044/payment` sobre un pedido recién entregado responde 409 `PAYMENT_NOT_ALLOWED`; tras marcarlo `delivered` desde un seed limpio, responde 200 y deja `posStatus: "paid"` con un evento `payment_closed`.
- [x] Un segundo `payment` sobre el mismo pedido responde 409 `PAYMENT_NOT_ALLOWED`.
- [x] Cancelar un pedido `created` con `module: "customer"` deja `status: "cancelled"` y `posStatus: "cancel"`; cancelar un pedido `paid` no cambia `posStatus`.
- [x] Toda respuesta de error contiene `status`, `code`, `message` y `traceId`; `errorStack` solo aparece en desarrollo.
- [x] Si se fuerza un fallo de `events.create` en las pruebas, el pedido vuelve a su estado anterior y la respuesta es 500 `AUDIT_WRITE_FAILED`.
- [x] Toda respuesta incluye la cabecera `X-Trace-Id`.
- [x] `npm test` pasa sin MongoDB, sin red y sin variables de entorno, incluyendo los archivos nuevos y sin regresiones en las 121 pruebas actuales.
- [x] El diff de la fase solo toca `back-end/`, `specs/` e `IMPLEMENTATION_PLAN.md`; ningún archivo de `front-end/`, `domain/` o el seed cambia.
- [x] No se añaden dependencias npm ni scripts nuevos salvo ampliar el array de `npm test`.

## Decisiones tomadas y descartadas

- **Sí:** el backend genera `code`. Evita que el cliente proponga identificadores y mantiene la secuencia aunque se llame a la API sin la UI.
- **No:** aceptar `code` del cliente. Duplica el control de unicidad, permite colisiones y traslada una regla de negocio a la Fase 5.
- **No:** una colección `counters` para la secuencia. Añade un documento y una escritura extra para un cálculo que el demo resuelve leyendo `listCodes()`.
- **Sí:** `nextOrderCode(codes)` como función pura probada. El cálculo del siguiente número no requiere base de datos para testearse.
- **Sí:** reintento de 3 intentos ante `E11000` en `code`. El índice único es la última defensa; el reintento evita un 409 por una carrera breve.
- **Sí:** `/dispatch` propio y `/transition` rechaza `out_for_delivery`. Asignar driver y despachar es una sola operación con una sola regla, no dos caminos que puedan duplicar eventos.
- **No:** aceptar el despacho por `/transition` con `driverId`. Obligaría a mantener dos validaciones y dos formas de auditarlo.
- **Sí:** `PATCH` para transición, despacho y cobro. Son actualizaciones parciales de un recurso existente.
- **Sí:** `PATCH /payment` en este spec. `closePayment` ya existe, el POS mock ya lo usa y sin endpoint `paid` sería inalcanzable por HTTP.
- **No:** un `PATCH /pos-status` genérico. Permitiría escribir `pay` desde estados no entregados y saltarse la regla de cobro.
- **Sí:** whitelist de módulo por destino. La matriz de estados no distingue quién pide la transición y la auditoría sí necesita esa garantía.
- **No:** validar `actor` contra usuarios o drivers reales. No hay identidad ni sesión; agregarlo exige autenticación, fuera de alcance.
- **No:** exigir que el driver asignado cancele el pedido. La regla del proyecto solo restringe la entrega; añadir otra condición ahora contradice SPEC 01.
- **Sí:** rechazar `code`, `status`, `posStatus`, `items`, `_id` y `totalCents` en los bodies. Es la forma concreta de impedir que el cliente escriba cualquier estado.
- **Sí:** array plano en los `GET` y `{ order, event }` en las mutaciones. El frontend no necesita envelope y la mutación devuelve el evento que Fase 5 usará para el ERP.
- **Sí:** importes en centavos y fechas ISO. Coherente con el modelo y con el dominio; el formato `Bs` se queda en la UI.
- **No:** devolver importes formateados. Duplicaría la lógica de `formatMoney` en el transporte y rompería comparaciones.
- **Sí:** `traceId` por petición, compartido por evento, cabecera y error. Correlaciona una llamada HTTP con su fila de auditoría sin introducir un segundo concepto.
- **No:** un `requestId` separado del `traceId`. Dos identificadores para el mismo alcance complican el ERP sin aportar.
- **Sí:** compare-and-set por `status` y compensación explícita. El `mongod` local es standalone y no hay transacciones; la compensación cubre el fallo del evento sin exigir replica set.
- **No:** `session.withTransaction`. Exigiría cambiar el entorno de ejecución de la demo y el seed.
- **No:** ignorar el fallo del evento. Dejaría pedidos sin auditoría y rompería el invariante de SPEC 01.
- **Sí:** `ApiError` en la capa HTTP para errores 400/403/404/409/500 propios. El dominio no se toca y `DomainError` sigue siendo la fuente de las reglas de negocio.
- **Sí:** prechequear driver y restaurante en el servicio antes de invocar el dominio. Devuelve 404 claros en vez de un 409 “no existe” del dominio.
- **Sí:** `.lean()` y filtros ya validados en el repositorio. Evita documentos Mongoose en los servicios y mantiene el fake de pruebas simple.
- **Sí:** pruebas de servicio con repos falsos y de controlador con `req`/`res` falsos. Cubren casos válidos, inválidos e inexistentes sin Mongo, sin red y sin nuevas dependencias.
- **No:** `supertest` o `mongodb-memory-server`. Añaden dependencias y peso; la verificación HTTP real se documenta con `curl`.
- **Sí:** orden `createdAt` desc en pedidos y `timestamp` desc en eventos. Reproduce el orden del store mock (lo nuevo primero) y deja la agrupación visual a la Fase 5.
- **No:** paginación. El volumen del demo no la necesita; añadirla obliga a un envelope que este spec descartó.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Dos `POST` simultáneos calculan el mismo `code` | Índice único de `code` + reintento acotado; tras 3 intentos se responde 409 `CODE_CONFLICT` y el cliente reintenta. |
| La compensación no es atómica: el proceso puede caer entre el pedido y su restauración | Se documenta como limitación; el seed y la demo son de un solo proceso. Un spec futuro puede introducir transacciones si el entorno pasa a replica set. |
| `findOneAndUpdate` con CAS puede devolver `null` por concurrencia legítima | Se responde 409 `ORDER_CHANGED` con mensaje comprensible, se recarga el pedido y no se crea evento. |
| La UI sigue en mock hasta la Fase 5 y puede divergir de la API | Los criterios fijan estados, totales y eventos; la Fase 5 consume estos contratos. |
| `listCodes()` lee todos los códigos; crecerá con el volumen | Aceptable en demo. Si crece, se sustituye por un contador o un `aggregate` sin cambiar la firma del servicio. |
| Serializar `Date` a ISO justo antes de responder puede omitir campos nuevos | Un solo serializador por entidad y pruebas de forma; los controladores nunca devuelven documentos sin serializar. |
| El cambio de forma del error afecta a consumidores futuros | Se mantienen `status`, `message` y `errorStack`; `code` y `traceId` son aditivos. |
| `payment` solo desde `delivered` puede dejar pedidos sin cobrar si el operador olvida cerrar | Es la regla del proyecto: `paid` nunca se deriva de `delivered`. Se documenta el flujo POS. |
| Cancelar un pedido `created` del seed con `module: "customer"` no tiene cliente autenticado | El modo demo no tiene identidad; el evento registra `actor` y `module` para auditar la acción. |
| Los tests con fakes pueden divergir del comportamiento real de Mongoose | Los repos falsos replican la interfaz y los tests HTTP manuales con `curl` se documentan en el README. |

## Qué **no** está en este spec

- Conectar el frontend a la API, capa `services` del navegador o retirada del mock (Fase 5).
- Autenticación, roles, sesión de driver o permisos por usuario.
- Escritura de restaurantes, productos o drivers; el catálogo es de solo lectura.
- `DELETE`, reset de base o seed por HTTP.
- Edición de cliente, ítems o precios de un pedido existente.
- Paginación, búsqueda o filtros arbitrarios.
- Transacciones MongoDB, replica set, Docker, CI con Mongo, `supertest` o `mongodb-memory-server`.
- WebSockets, polling o sincronización multiusuario.
- Cambios en `front-end/`, en `back-end/domain/`, en `DOMAIN.md` o en el seed.

Cada uno, si llega, va en su propia fase o spec.
