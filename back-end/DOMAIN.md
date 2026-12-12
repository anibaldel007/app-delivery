# Dominio de DeliveryOS

Módulo puro en `back-end/domain/` que define las reglas de negocio de la API. No depende de Express, Mongoose, MongoDB, React ni del frontend. Las Fases 3 y 4 construyen modelos y endpoints sobre este contrato; la Fase 5 conecta la UI.

## Principios

- **Funciones puras:** no mutan sus entradas y no acceden a red, disco ni reloj global salvo por valores por defecto.
- **Determinismo:** `now`, `traceId` y `eventId` son inyectables para pruebas.
- **Un solo lugar para las reglas:** ninguna ruta, controlador o modelo debe redefinir transiciones, totales o eventos.
- **Errores tipados:** `DomainError` lleva `code` y `statusCode` para que el `globalErrorHandler` los responda.

## Convenciones

| Tema | Convención |
|---|---|
| Dinero | Entero en centavos (`8500` = `Bs 85,00`). Nunca decimales ni `float`. |
| Fechas | Cadena ISO 8601 en UTC (`toISOString()`). Persistencia y API en ISO. |
| IDs de negocio | Cadenas estables: `rest_01`, `p2`, `driver_01`, `DOS-1041`. |
| Código de pedido | `^DOS-\d{4,}$`. `OrderEvent.orderId` referencia ese código. |
| MongoDB `_id` | Interno, nunca expuesto por el dominio (decisión de Fase 3). |
| Inmutabilidad | Los eventos son append-only. Las operaciones devuelven objetos nuevos. |
| Totales | Mientras no existan impuestos ni envío, `totalCents === subtotalCents`. |

## Entidades

### Restaurant

| Campo | Tipo | Notas |
|---|---|---|
| `id` | string | Clave de negocio. |
| `name` | string | Nombre comercial. |
| `branch` | string | Sucursal; se copia al pedido. |
| `city` | string | Ciudad. |
| `initials` | string | Iniciales para la UI. |
| `currency` | string | `BOB`. |
| `timeZone` | string | `America/La_Paz`. |
| `active` | boolean | Baja lógica. |

### Product

| Campo | Tipo | Notas |
|---|---|---|
| `id` | string | Clave de negocio. |
| `restaurantId` | string | FK lógica a Restaurant. |
| `name` | string | Obligatorio, no vacío. |
| `description` | string | Texto breve. |
| `category` | string | Una de `CATEGORIES`. |
| `priceCents` | integer | Centavos, `>= 0`. |
| `photo` | number | Índice de imagen mock. |
| `available` | boolean | `false` bloquea la compra. |

`CATEGORIES = ["Entradas", "Platos fuertes", "Bebidas", "Postres", "Para llevar"]`. `"Todos"` es solo un filtro de UI.

### Driver

| Campo | Tipo | Notas |
|---|---|---|
| `id` | string | Clave de negocio. |
| `restaurantId` | string | FK lógica a Restaurant. |
| `name` | string | Nombre visible. |
| `phone` | string \| null | Opcional, solo perfil del portal de reparto. |
| `active` | boolean | Solo los activos pueden despachar o entregar. |

### User

Identidad de acceso. No duplica nombre, email ni credenciales en `Driver`.

| Campo | Tipo | Notas |
|---|---|---|
| `id` | string | Clave de negocio (`user_admin`, `user_driver_01`). `_id` en Mongo. |
| `email` | string | Único, minúsculas y `trim`; valida `EMAIL_PATTERN`. |
| `passwordHash` | string | Obligatorio, `select: false`. Nunca sale por la API. |
| `role` | `admin` \| `driver` | Enum `USER_ROLES`. |
| `active` | boolean | Por defecto `true`. |
| `driverId` | string \| null | FK lógica a `Driver`; `null` para admin. |
| `createdAt` | ISO string | `timestamps: true`. |
| `updatedAt` | ISO string | `timestamps: true`. |

Integridad `role`/`driverId` (hook `pre('validate')`):

| `role` | `driverId` | Resultado |
|---|---|---|
| `admin` | `null` | válido |
| `admin` | string | error `admin-no-driver` |
| `driver` | string no vacío | válido |
| `driver` | `null` | error `driver-requiere-driver` |

Índices: `{ email: 1 }` único y `{ driverId: 1 }` único **parcial**
(`partialFilterExpression: { driverId: { $type: 'string' } }`). El índice parcial
permite varios admins con `driverId: null` y garantiza máximo una cuenta por driver.

### OrderItem (snapshot)

| Campo | Tipo | Notas |
|---|---|---|
| `productId` | string | Referencia al producto original. |
| `name` | string | Copia del nombre al comprar. |
| `unitPriceCents` | integer | Copia del precio al comprar. |
| `quantity` | integer | `>= 1`. |
| `lineTotalCents` | integer | `unitPriceCents * quantity`. |

El pedido no vuelve a leer el catálogo para calcular importes ya creados.

### Order

| Campo | Tipo | Notas |
|---|---|---|
| `code` | string | `DOS-####`, único. |
| `restaurantId` | string | FK lógica. |
| `branch` | string | Snapshot de la sucursal. |
| `customer` | object | `{ name, phone, address }`, todos obligatorios. |
| `items` | OrderItem[] | No vacío, sin productos repetidos. |
| `subtotalCents` | integer | Suma de líneas. |
| `totalCents` | integer | Igual al subtotal en esta fase. |
| `status` | Status | Estado operativo. |
| `posStatus` | PosStatus | Estado de caja, independiente. |
| `driverId` | string \| null | Repartidor asignado. |
| `createdAt` | ISO string | Creación. |
| `updatedAt` | ISO string | Última operación válida. |

### OrderEvent

| Campo | Tipo | Notas |
|---|---|---|
| `id` | string | UUID. |
| `orderId` | string | `Order.code`. |
| `type` | EventType | `created`, `status_changed`, `payment_closed`, `seed`. |
| `label` | string | Etiqueta en español para la UI/ERP. |
| `from` | Status \| null | Estado anterior. |
| `to` | Status \| null | Estado nuevo. |
| `actor` | string | Quién ejecutó la operación. |
| `module` | Module | `customer`, `pos`, `driver`, `system`. |
| `timestamp` | ISO string | Igual a `Order.updatedAt`. |
| `traceId` | string | `trace_<uuid>`. |
| `driverId` | string \| null | Se informa en despacho y entrega. |

## Relaciones

- Restaurant 1—N Product (`Product.restaurantId`).
- Restaurant 1—N Driver (`Driver.restaurantId`).
- Restaurant 1—N Order (`Order.restaurantId`).
- Order N—1 Driver, opcional (`Order.driverId`).
- Order 1—N OrderEvent (`OrderEvent.orderId`).
- User N—1 Driver, opcional (`User.driverId`): **máximo una cuenta por driver**.
- OrderItem referencia Product por `productId`, pero copia `name` y `unitPriceCents`.

## Roles y permisos

`ROLES = { ADMIN: 'admin', DRIVER: 'driver' }` y `USER_ROLES = ['admin', 'driver']`.

`domain/permissions.js` expone `RESOURCE`, `ACTION`, `PERMISSIONS`, `rolesFor(resource, action)` y
`can(role, resource, action)`. La matriz es declarativa: **no** implementa scoping por fila ni
middleware de sesión.

| Recurso | Acción | `admin` | `driver` |
|---|---|:--:|:--:|
| `orders` | `read` | ✅ | ✅ (solo los propios) |
| `orders` | `create` | ✅ | — |
| `orders` | `transition` | ✅ | — |
| `orders` | `dispatch` | ✅ | — |
| `orders` | `deliver` | — | ✅ |
| `orders` | `pay` | ✅ | — |
| `products` | `read` / `create` / `update` / `delete` | ✅ / ✅ / ✅ / ✅ | — |
| `drivers` | `read` / `create` / `update` | ✅ / ✅ / ✅ | — |
| `users` | `read` / `create` / `update` | ✅ / ✅ / ✅ | — |
| `events` | `read` | ✅ | — |
| `restaurant` | `read` | ✅ | ✅ |
| `restaurant` | `update` | ✅ | — |

Invariante de scoping (Fase 7): que `driver` pueda `orders:read` no significa leer todos los
pedidos; la consulta debe filtrar `driverId === session.driverId`. El rol y el actor de los eventos
deberán derivarse de la sesión, no del body.

### Hash de contraseñas

`services/passwords.js` usa `node:crypto` (`scrypt`), sin dependencias nuevas:

```text
scrypt$16384$8$1$<saltBase64>$<keyBase64>
```

`hashPassword(plain, { salt? })` genera una sal aleatoria de 16 bytes y una clave de 64. Los
parámetros van dentro del hash, así que subir el coste no invalida hashes viejos.
`verifyPassword(plain, stored)` recalcula con los parámetros guardados, compara con
`timingSafeEqual` y devuelve `false` (sin lanzar) ante formato inválido o longitudes distintas.
`passwordHash` es `select: false`: la Fase 7 deberá pedirlo con `.select('+passwordHash')`.

### Seed del primer admin

`seed/admin.js` es puro y `seed/index.js` lo integra:

- Sin `ADMIN_EMAIL` ni `ADMIN_PASSWORD`: se omite el admin con log
  `Admin no creado: define ADMIN_EMAIL y ADMIN_PASSWORD`; el resto del seed sigue igual.
- Con una sola variable, email inválido o contraseña de menos de 8 caracteres: error claro y
  **antes** de escribir en Mongo.
- Con ambas válidas: `User.init()` y `updateOne({ _id: 'user_admin' }, { $setOnInsert }, { upsert: true, timestamps: false })`.
  Re-ejecutar no reescribe email, rol, contraseña ni `updatedAt`; las fechas se insertan una sola
  vez con el reloj demo.

## Máquina de estados

```text
created -> confirmed -> preparing -> ready -> out_for_delivery -> delivered
   |            |
   v            v
cancelled    cancelled
```

| Desde | Hacia permitidos |
|---|---|
| `created` | `confirmed`, `cancelled` |
| `confirmed` | `preparing`, `cancelled` |
| `preparing` | `ready` |
| `ready` | `out_for_delivery` |
| `out_for_delivery` | `delivered` |
| `delivered` | — |
| `cancelled` | — |

Existen 7 transiciones válidas y 42 pares inválidos sobre 49 combinaciones. Un par inválido lanza `INVALID_TRANSITION` y no produce pedido ni evento nuevos.

## Reglas de creación

- Todo pedido nace en `created` y `posStatus: draft`, con `driverId: null`.
- El cliente no puede imponer `status`, `posStatus` ni `driverId`; `createOrder` los ignora.
- El `code` lo aporta quien llama (Fase 3/4) y debe cumplir `^DOS-\d{4,}$`.
- El nombre, teléfono y dirección se recortan y no pueden quedar vacíos.
- La selección no puede estar vacía ni repetir `productId`.
- El producto debe existir y estar disponible.
- Los precios se copian del catálogo al momento de la compra.

## Reglas de asignación y entrega

- `ready -> out_for_delivery` es la única operación de despacho: asigna `driverId` y cambia el estado en el mismo resultado.
- El driver objetivo es `ctx.driverId`; si no viene, se usa `order.driverId`. Sin ninguno: `DRIVER_REQUIRED`.
- El driver debe existir en `ctx.drivers`: si no, `DRIVER_NOT_FOUND`. Si está inactivo: `DRIVER_INACTIVE`.
- Un pedido con otro `driverId` no se reasigna: `DRIVER_ALREADY_ASSIGNED`.
- Si el driver coincide con el ya asignado, se permite (acción “Marcar salida” del Driver).
- `out_for_delivery -> delivered` exige `ctx.driverId` igual a `order.driverId`.
- Sin driver asignado: `DRIVER_NOT_ASSIGNED`.
- Sin `ctx.driverId` o con otro driver: `DRIVER_MISMATCH`.
- Un driver inactivo no puede entregar: `DRIVER_INACTIVE`.
- La entrega conserva `driverId`. La cancelación también lo conserva si existía.
- `ctx.drivers` es obligatorio en operaciones con driver. Una lista vacía produce `DRIVER_NOT_FOUND`; el backend no omite la comprobación como el mock.
- El módulo no autentica: `driverId` identifica, no prueba identidad.

## Estados POS

- `draft`, `paid`, `cancel`.
- Todo pedido nace `draft`.
- Cancelar un `draft` en `created` o `confirmed` lo pasa a `cancel`.
- Cancelar un `paid` conserva `paid`.
- `delivered` no implica `paid`.
- `closePayment` exige `delivered + draft` y deja `paid`; en cualquier otro caso lanza `PAYMENT_NOT_ALLOWED`.
- “Cerrados” es una agrupación visual de `delivered` y `cancelled`; no es un estado almacenado.

## Matriz de operaciones y eventos

| Operación | Estado | POS | Evento | `from → to` | Actor / módulo | `driverId` |
|---|---|---|---|---|---|---|
| Crear pedido | `created` | `draft` | `created` | `null → created` | nombre del cliente / `customer` | `null` |
| Confirmar | `confirmed` | sin cambio | `status_changed` | `created → confirmed` | `POS` / `pos` | `null` |
| Preparar | `preparing` | sin cambio | `status_changed` | `confirmed → preparing` | `POS` / `pos` | `null` |
| Marcar listo | `ready` | sin cambio | `status_changed` | `preparing → ready` | `POS` / `pos` | `null` |
| Asignar rider / marcar salida | `out_for_delivery` | sin cambio | `status_changed` | `ready → out_for_delivery` | `POS`/`pos` o `Driver`/`driver` | asignado |
| Marcar entregado | `delivered` | sin cambio | `status_changed` | `out_for_delivery → delivered` | `Driver` / `driver` | asignado |
| Cancelar | `cancelled` | `draft → cancel`; `paid` se conserva | `status_changed` | `created\|confirmed → cancelled` | `POS` / `pos` | `null` |
| Cerrar y pagar | `delivered` | `draft → paid` | `payment_closed` | `null → null` | `POS` / `pos` | `null` |
| Seed | el del seed | `draft` | `seed` | `null → status` | `Sistema` / `system` | `null` |

Etiquetas:

- `created`: `"Pedido creado"`.
- `status_changed`: `STATUS_LABELS[to]` → `Confirmado`, `Preparando`, `Listo`, `En ruta`, `Entregado`, `Cancelado`.
- `payment_closed`: `"Cerrado y pagado"`.
- `seed`: `STATUS_LABELS[to]`.

## Formatos

- `formatMoney(cents)` → `Intl.NumberFormat("es-BO", BOB, 2 decimales)`. `8500` → `Bs 85,00`; `123456` → `Bs 1.234,56`.
- `formatDateTime(iso)` → `Intl.DateTimeFormat("es-BO", short/short, America/La_Paz)`. `2026-12-08T18:00:00.000Z` → `8/12/26, 2:00 p. m.`.
- El formato es solo presentación; la persistencia usa centavos e ISO UTC.

## Errores

| `code` | HTTP | Cuándo |
|---|---|---|
| `INVALID_TRANSITION` | 409 | Par `from → to` no permitido. |
| `INVALID_EVENT_CONTEXT` | 400 | `actor`, `module`, `orderId`, estado o timestamp inválidos. |
| `INVALID_ORDER_CODE` | 400 | `code` no cumple `DOS-####`. |
| `INVALID_RESTAURANT` | 400 | Restaurante sin `id` o `branch`. |
| `DRIVER_REQUIRED` | 409 | Despacho sin driver objetivo. |
| `DRIVER_NOT_FOUND` | 409 | Driver inexistente o lista vacía. |
| `DRIVER_INACTIVE` | 409 | Driver inactivo. |
| `DRIVER_ALREADY_ASSIGNED` | 409 | Pedido con otro driver asignado. |
| `DRIVER_NOT_ASSIGNED` | 409 | Entrega sin driver asignado. |
| `DRIVER_MISMATCH` | 409 | Entrega sin identificar o con otro driver. |
| `PAYMENT_NOT_ALLOWED` | 409 | Cobro sin `delivered + draft`. |
| `CUSTOMER_DATA_REQUIRED` | 400 | Nombre, teléfono o dirección vacíos. |
| `EMPTY_ORDER` | 400 | Pedido sin ítems. |
| `INVALID_QUANTITY` | 400 | Cantidad no entera o `< 1`. |
| `DUPLICATE_ITEM` | 400 | `productId` repetido. |
| `PRODUCT_NOT_FOUND` | 400 | Producto inexistente o sin nombre. |
| `PRODUCT_UNAVAILABLE` | 409 | Producto con `available: false`. |
| `INVALID_AMOUNT` | 400 | Importe no entero, negativo o línea manipulada. |

## API pública

`back-end/domain/index.js` exporta:

```js
canTransition(from, to)                        // boolean
applyTransition(order, to, ctx)                // { order, event }
createOrder(input, ctx)                        // { order, event }
closePayment(order, ctx)                       // { order, event }
buildOrderItems(selection, catalog)            // OrderItem[]
orderTotals(items)                             // { subtotalCents, totalCents }
buildEvent(input)                              // OrderEvent
formatMoney(cents)                             // string
formatDateTime(iso)                            // string
makeTraceId()                                  // string
DomainError, ERROR_CODES
STATUS, STATUSES, POS_STATUS, POS_STATUSES
EVENT_TYPE, EVENT_TYPES, MODULE, MODULES
CATEGORIES, TRANSITIONS, STATUS_LABELS, POS_LABELS
ROLES, USER_ROLES, EMAIL_PATTERN, PASSWORD_MIN_LENGTH
RESOURCE, ACTION, PERMISSIONS, rolesFor(resource, action), can(role, resource, action)
```

`ctx` de `applyTransition`: `{ actor, module, driverId?, drivers?, now?, traceId?, eventId? }`.

`ctx` de `createOrder` y `closePayment`: `{ now?, traceId?, eventId?, actor?, module? }`. En `createOrder`, `actor` y `module` son fijos (`customer.name` / `customer`).

## Pruebas

```sh
cd back-end
npm test
```

- Runner: `node --test` sobre los archivos listados explícitamente en `package.json`
  (`domain/`, `models/`, `seed/`, `services/` y `controllers/`).
- La suite completa no requiere MongoDB, red ni variables de entorno.
- Cubren 7 transiciones válidas, 42 inválidas, reglas de driver, POS, snapshots, totales, eventos,
  formatos, flujos completos, matriz de permisos, hashing, modelo `User` y seed del admin.
- Los casos de dominio viven en `domain/__tests__/` y comparten datos en `fixtures.js`.

## Relación con el frontend (hasta Fase 5)

| `front-end/src/lib/delivery-model.ts` | Dominio backend |
|---|---|
| `Order.id` | `Order.code` |
| `Order.customer` / `phone` / `address` | `Order.customer.name` / `.phone` / `.address` |
| `Product.price` (Bs) | `Product.priceCents` |
| `Item { productId, quantity }` | `OrderItem { productId, name, unitPriceCents, quantity, lineTotalCents }` |
| `Order.total` | `Order.totalCents` |
| `DeliveryEvent` | `OrderEvent` |
| `trace_<8 caracteres>` | `trace_<uuid>` |

La Fase 5 mapea estos campos en la capa `services` y retira la resolución de nombres desde el catálogo.

## Fuera de alcance

Este módulo no define modelos ni índices de Mongoose, seed, rutas, controladores, login/sesiones, scoping por fila, impuestos, envío, reembolsos, WebSockets ni cambios de UI. La matriz de permisos es declarativa: sin middleware de sesión no protege la API. Cada tema va en su fase o spec.
