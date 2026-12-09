# SPEC 01 — Dominio MERN de DeliveryOS

> **Estado:** Implemented
> **Depende de:** Ninguno (primer spec del repo; Fases 0 y 1 completadas)
> **Fecha:** 2026-12-09
> **Objetivo:** Definir y probar en `back-end/domain/` un módulo puro que formalice entidades, transiciones, asignación de driver, eventos, totales en centavos y formatos, sin tocar MongoDB, Express ni React.

## Por qué este spec existe

Las reglas vivían solo en `front-end/src/lib/delivery-model.ts` y servían únicamente al mock. El backend no tenía modelos, servicios ni tests. Sin un dominio explícito, cada endpoint de las Fases 3 y 4 habría improvisado sus propias reglas y habrían aparecido dos verdades incompatibles.

Este spec crea la fuente de verdad de la API, independiente de React y de Mongoose. La Fase 5 conectará el frontend a ella y retirará la duplicación. Las Fases 3 y 4 construirán modelos y endpoints sobre este módulo sin redefinir reglas.

## Alcance

**In:**

- Módulo CommonJS puro en `back-end/domain/`, sin Express, Mongoose, MongoDB ni acceso a red.
- Constantes de estados, estados POS, tipos de evento, módulos y categorías.
- Errores de dominio con `code` y `statusCode`.
- Entidades y tipos documentados: Restaurant, Product, Driver, Order, OrderItem y OrderEvent.
- Snapshot de nombre y precio por ítem al crear el pedido.
- Máquina de estados y reglas de asignación, salida y entrega.
- Operaciones puras: crear pedido, transicionar y cerrar pago.
- Registro de eventos append-only para cada operación válida.
- Totales en centavos y formatos de importe y fecha.
- Pruebas unitarias con el runner nativo `node --test`, sin MongoDB.
- Documento `back-end/DOMAIN.md` con entidades, relaciones, matriz de eventos y catálogo de errores.
- Script `npm test` en `back-end/package.json`.
- Actualización de `back-end/README.md` para reflejar tests y estructura.

**Out of scope (para specs o fases posteriores):**

- Modelos, esquemas, índices y seed de Mongoose (Fase 3).
- Rutas, controladores, servicios HTTP y middlewares de Express (Fase 4).
- Mapeo de `DomainError` a respuestas HTTP (Fase 4; el dominio solo expone `statusCode`).
- Cambios en el frontend: `delivery-model.ts`, store, UI y migración al snapshot (Fase 5).
- Autenticación, autorización real y sesiones de repartidor.
- Impuestos, propinas, descuentos, costo de envío y reembolsos.
- WebSockets, multiusuario y sincronización en tiempo real.
- Motivos de cancelación, notas de incidencia y adjuntos.
- Implementación del seed demo (Fase 3); este spec solo define las reglas que el seed deberá cumplir.

## Modelo de datos

Convenciones generales:

- **Dinero:** entero en centavos (`Cents`), nunca decimales ni `float`. `85,00 Bs` se representa como `8500`.
- **Fechas:** cadena ISO 8601 en UTC (`new Date().toISOString()`). El dominio no persiste objetos `Date`; Mongoose los convertirá en Fase 3.
- **Identificadores:** cadenas de negocio estables (`rest_01`, `p2`, `driver_01`, `DOS-1041`). El `_id` de MongoDB es interno y no se expone.
- **Código de pedido:** `code` cumple `^DOS-\d{4,}$`. `OrderEvent.orderId` referencia ese `code`, no un ObjectId.
- **Inmutabilidad:** todas las funciones son puras y no mutan sus entradas. Devuelven objetos nuevos.
- **Dinero total:** mientras no existan impuestos ni envío, `totalCents === subtotalCents`.

### Restaurant

```js
{
  id: "rest_01",
  name: "La Milpa",
  branch: "Roma Norte",
  city: "CDMX",
  initials: "LM",
  currency: "BOB",
  timeZone: "America/La_Paz",
  active: true,
}
```

### Product

```js
{
  id: "p2",
  restaurantId: "rest_01",
  name: "Tacos de birria",
  description: "Tres tacos, consomé y salsa de la casa",
  category: "Platos fuertes", // una de CATEGORIES
  priceCents: 14500,
  photo: 1,
  available: true,
}
```

`CATEGORIES = ["Entradas", "Platos fuertes", "Bebidas", "Postres", "Para llevar"]`. `"Todos"` es un filtro de UI y no es una categoría de dominio.

### Driver

```js
{
  id: "driver_01",
  restaurantId: "rest_01",
  name: "Luis",
  active: true,
}
```

### OrderItem (snapshot)

```js
{
  productId: "p2",
  name: "Tacos de birria",   // copia al momento de la compra
  unitPriceCents: 14500,     // copia al momento de la compra
  quantity: 2,
  lineTotalCents: 29000,
}
```

`lineTotalCents = unitPriceCents * quantity`. El pedido nunca vuelve a leer el catálogo para calcular importes ya creados.

### Order

```js
{
  code: "DOS-1041",
  restaurantId: "rest_01",
  branch: "Roma Norte",      // snapshot de la sucursal
  customer: {
    name: "María González",
    phone: "555 010 2020",
    address: "Colima 145, Roma Norte",
  },
  items: [/* OrderItem[] */],
  subtotalCents: 32500,
  totalCents: 32500,
  status: "created",         // Status operativo
  posStatus: "draft",        // PosStatus, independiente
  driverId: null,            // o "driver_01"
  createdAt: "2026-12-08T17:42:00.000Z",
  updatedAt: "2026-12-08T17:42:00.000Z",
}
```

### OrderEvent

```js
{
  id: "5f0c8f7e-6f4a-4b5e-9b1e-2f6a7c8d9e0f",
  orderId: "DOS-1041",       // Order.code
  type: "status_changed",    // created | status_changed | payment_closed | seed
  label: "Confirmado",
  from: "created",           // Status | null
  to: "confirmed",           // Status | null
  actor: "POS",
  module: "pos",             // customer | pos | driver | system
  timestamp: "2026-12-08T18:00:00.000Z",
  traceId: "trace_5f0c8f7e-6f4a-4b5e-9b1e-2f6a7c8d9e0f",
  driverId: null,            // "driver_01" cuando la operación involucra un driver
}
```

Los eventos son append-only: no se editan ni se borran. Los campos nuevos solo se agregan; nunca se reinterpretan los existentes.

### Relaciones

- Restaurant 1—N Product (`Product.restaurantId`).
- Restaurant 1—N Driver (`Driver.restaurantId`).
- Restaurant 1—N Order (`Order.restaurantId`).
- Order N—1 Driver, opcional (`Order.driverId`).
- Order 1—N OrderEvent (`OrderEvent.orderId`).
- OrderItem referencia Product por `productId`, pero copia `name` y `unitPriceCents`.

### Máquina de estados

```text
created -> confirmed -> preparing -> ready -> out_for_delivery -> delivered
   |            |
   v            v
cancelled    cancelled
```

`TRANSITIONS` es la única fuente permitida:

```js
const TRANSITIONS = {
  created: ["confirmed", "cancelled"],
  confirmed: ["preparing", "cancelled"],
  preparing: ["ready"],
  ready: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};
```

Existen 7 transiciones válidas y 42 pares inválidos sobre 7 estados. Un par inválido lanza `INVALID_TRANSITION` y no produce pedido ni evento nuevos.

### Estados POS

- `draft | paid | cancel`.
- Todo pedido nuevo nace `draft`; el cliente no puede enviar otro valor.
- `paid` solo se obtiene con `closePayment`, que exige `status === "delivered"` y `posStatus === "draft"`.
- Cancelar un pedido `draft` en `created` o `confirmed` cambia `posStatus` a `cancel`.
- Cancelar un pedido `paid` conserva `paid`; no se sobrescribe.
- `delivered` no implica `paid`.

### API pública del módulo

```js
// back-end/domain/index.js
canTransition(from, to)                        // boolean
applyTransition(order, to, ctx)                // { order, event }
createOrder(input, ctx)                        // { order, event }
closePayment(order, ctx)                       // { order, event }
buildOrderItems(selection, catalog)            // OrderItem[]
orderTotals(items)                             // { subtotalCents, totalCents }
buildEvent(input)                              // OrderEvent
formatMoney(cents)                             // "Bs 145,00"
formatDateTime(iso)                            // "8/12/26, 2:00 p. m."
makeTraceId()                                  // "trace_<uuid>"
DomainError, ERROR_CODES, STATUS, POS_STATUS, EVENT_TYPE, MODULE, TRANSITIONS,
STATUS_LABELS, POS_LABELS, CATEGORIES
```

`ctx` de `applyTransition` recibe `{ actor, module, driverId?, drivers?, now?, traceId?, eventId? }`.

`input` de `createOrder` recibe `{ code, restaurant, customer, selection, catalog }`. `selection` es `[{ productId, quantity }]`; `status`, `posStatus` y `driverId` no se aceptan desde el cliente. El `code` lo aporta quien llama (Fase 3/4) y debe cumplir `^DOS-\d{4,}$`.

`ctx` de `createOrder` y `closePayment` recibe `{ now?, traceId?, eventId? }`. En `createOrder`, `actor` es el nombre del cliente y `module` es `customer`. En `closePayment`, `actor` y `module` son `POS`/`pos` por defecto y se pueden sobrescribir.

`now`, `traceId`, `eventId` son inyectables para pruebas deterministas; sin ellos se usa `new Date().toISOString()`, `makeTraceId()` y `crypto.randomUUID()`.

### Reglas de asignación y entrega

- `ready -> out_for_delivery` es la única operación de despacho; asigna `driverId` y cambia el estado en el mismo resultado.
- El driver objetivo se toma de `ctx.driverId`; si no viene, se usa `order.driverId`. Sin ninguno: `DRIVER_REQUIRED`.
- El driver debe existir en `ctx.drivers`: si no, `DRIVER_NOT_FOUND`. Si está inactivo: `DRIVER_INACTIVE`.
- Si el pedido ya tiene otro `driverId`, no se reasigna: `DRIVER_ALREADY_ASSIGNED`. Si coincide, se permite (acción “Marcar salida” del Driver).
- `out_for_delivery -> delivered` exige `ctx.driverId` igual a `order.driverId`. Sin asignado: `DRIVER_NOT_ASSIGNED`. Sin `ctx.driverId` o con otro driver: `DRIVER_MISMATCH`. Con un driver inactivo: `DRIVER_INACTIVE`.
- Al entregar se conserva `driverId`. Al cancelar también se conserva si existía.
- `ctx.drivers` es obligatorio en operaciones con driver. A diferencia del mock, el dominio del backend no omite la comprobación cuando la lista está vacía: una lista vacía produce `DRIVER_NOT_FOUND`.
- El evento de despacho y el de entrega guardan el `driverId` asignado. Los demás eventos lo dejan en `null`.
- El módulo no autentica: `driverId` identifica, no prueba identidad. La autenticación queda fuera de alcance.

### Matriz de operaciones y eventos

| Operación | Estado resultante | `posStatus` | Evento `type` | `from → to` | `actor` / `module` | `driverId` del evento |
|---|---|---|---|---|---|---|
| Crear pedido | `created` | `draft` | `created` | `null → created` | `customer.name` / `customer` | `null` |
| Confirmar | `confirmed` | sin cambio | `status_changed` | `created → confirmed` | `POS` / `pos` | `null` |
| Preparar | `preparing` | sin cambio | `status_changed` | `confirmed → preparing` | `POS` / `pos` | `null` |
| Marcar listo | `ready` | sin cambio | `status_changed` | `preparing → ready` | `POS` / `pos` | `null` |
| Asignar rider / marcar salida | `out_for_delivery` | sin cambio | `status_changed` | `ready → out_for_delivery` | `POS`/`pos` o `Driver`/`driver` | driver asignado |
| Marcar entregado | `delivered` | sin cambio | `status_changed` | `out_for_delivery → delivered` | `Driver` / `driver` | driver asignado |
| Cancelar | `cancelled` | `draft → cancel`; `paid` se conserva | `status_changed` | `created\|confirmed → cancelled` | `POS` / `pos` | `null` |
| Cerrar y pagar | `delivered` | `draft → paid` | `payment_closed` | `null → null` | `POS` / `pos` | `null` |
| Seed | estado del seed | `draft` | `seed` | `null → status` | `Sistema` / `system` | `null` |

Etiquetas de evento:

- `created`: `"Pedido creado"`.
- `status_changed`: `STATUS_LABELS[to]` (`Confirmado`, `Preparando`, `Listo`, `En ruta`, `Entregado`, `Cancelado`).
- `payment_closed`: `"Cerrado y pagado"`.
- `seed`: `STATUS_LABELS[to]`.

`actor` y `module` son obligatorios en `applyTransition`. La Fase 4 los aporta según el endpoint; el dominio no autentica.

### Catálogo de errores

| `code` | `statusCode` | Cuándo |
|---|---|---|
| `INVALID_TRANSITION` | 409 | El par `from → to` no está en `TRANSITIONS`, o el pedido no es un objeto válido. |
| `INVALID_EVENT_CONTEXT` | 400 | `actor`, `module`, `orderId`, estado o timestamp inválidos. |
| `INVALID_ORDER_CODE` | 400 | `code` no cumple `DOS-####`. |
| `INVALID_RESTAURANT` | 400 | Restaurante sin `id` o `branch`. |
| `DRIVER_REQUIRED` | 409 | Despacho sin driver objetivo. |
| `DRIVER_NOT_FOUND` | 409 | El driver no existe o la lista llegó vacía. |
| `DRIVER_INACTIVE` | 409 | El driver existe pero está inactivo. |
| `DRIVER_ALREADY_ASSIGNED` | 409 | El pedido ya tiene otro driver. |
| `DRIVER_NOT_ASSIGNED` | 409 | Entrega sin driver asignado. |
| `DRIVER_MISMATCH` | 409 | Entrega sin identificar al driver o con un driver distinto. |
| `PAYMENT_NOT_ALLOWED` | 409 | Cobro sin `delivered + draft`. |
| `CUSTOMER_DATA_REQUIRED` | 400 | Nombre, teléfono o dirección vacíos. |
| `EMPTY_ORDER` | 400 | Pedido sin ítems. |
| `INVALID_QUANTITY` | 400 | Cantidad no entera o menor que 1. |
| `DUPLICATE_ITEM` | 400 | `productId` repetido en la selección. |
| `PRODUCT_NOT_FOUND` | 400 | `productId` inexistente, catálogo ausente o producto sin nombre. |
| `PRODUCT_UNAVAILABLE` | 409 | Producto con `available: false`. |
| `INVALID_AMOUNT` | 400 | Importe no entero, negativo o línea manipulada. |

`DomainError` extiende `Error` con `code` y `statusCode`, para que el `globalErrorHandler` existente pueda responder sin traducción manual.

### Formato de importes y fechas

- `formatMoney(cents)`: divide entre 100, formatea con `Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB", minimumFractionDigits: 2, maximumFractionDigits: 2 })` y devuelve `Bs 145,00`.
- `formatDateTime(iso)`: formatea con `Intl.DateTimeFormat("es-BO", { dateStyle: "short", timeStyle: "short", timeZone: "America/La_Paz" })` y devuelve `8/12/26, 2:00 p. m.` para `2026-12-08T18:00:00.000Z`.
- El formato es solo presentación. La persistencia y la API usan centavos e ISO UTC.

## Plan de implementación

Cada paso deja `npm test` en verde y es commiteable por separado.

1. **Base de constantes y errores.** Añadir `"test": "node --test domain/__tests__/…"` con la lista explícita de archivos a `back-end/package.json`. Crear `domain/constants.js` (`STATUS`, `POS_STATUS`, `EVENT_TYPE`, `MODULE`, `CATEGORIES`, `TRANSITIONS`, `STATUS_LABELS`, `POS_LABELS`) y `domain/errors.js` (`DomainError`, `ERROR_CODES`). Crear `domain/__tests__/fixtures.js` y `helpers.js` con pedido, productos y drivers congelados. Pruebas en `constants.test.js`: 7 transiciones válidas, 42 inválidas, constantes congeladas y `DomainError` con código y `statusCode`.
2. **Formatos y trazas.** Crear `domain/format.js` con `formatMoney`, `formatDateTime`, `assertCents`, `assertIsoTimestamp`, `nowIso` y `makeTraceId`. Pruebas en `format.test.js`: `8500 → "Bs 85,00"`, `123456 → "Bs 1.234,56"`, fecha fija `8/12/26, 2:00 p. m.`, importes negativos o no enteros rechazados y patrón de `traceId`.
3. **Totales y snapshot.** Crear `domain/totals.js` con `buildOrderItems(selection, catalog)` y `orderTotals(items)`. Pruebas en `totals.test.js`: multiplicación por cantidad, copia de nombre y precio, cambio posterior del catálogo sin efecto sobre el snapshot, selección vacía, duplicados, producto inexistente o sin nombre, producto no disponible, cantidad inválida, precio no entero y línea manipulada.
4. **Eventos.** Crear `domain/events.js` con `buildEvent(input)`, etiquetas por tipo y validación de contexto. Pruebas en `events.test.js`: campos completos, `from`/`to` nulos o de estado, `timestamp` ISO, `traceId` con prefijo, `driverId`, etiquetas correctas y rechazo de `actor`/`module`/timestamp inválidos.
5. **Transiciones.** Crear `domain/transitions.js` con `canTransition` y `applyTransition(order, to, ctx)` devolviendo `{ order, event }`. Implementar reglas de driver, cancelación y `posStatus`. Pruebas en `transitions.test.js`: cada transición válida, los 42 pares inválidos, inmutabilidad de entrada, despacho atómico, driver inexistente/inactivo/ya asignado, entrega sin asignado o con otro driver, conservación de driver y reglas de `posStatus`.
6. **Crear pedido y cerrar pago.** Crear `domain/orders.js` con `createOrder(input, ctx)` y `closePayment(order, ctx)`. Pruebas en `orders.test.js`: pedido nace `created`/`draft`/sin driver, código y restaurante validados, snapshot y totales correctos, evento `created`, datos de cliente obligatorios, cobro solo desde `delivered + draft`, cobro desde otros estados rechazado y evento `payment_closed`.
7. **API pública y flujo completo.** Crear `domain/index.js` con las exportaciones del contrato. Añadir `flow.test.js`: crear → confirmar → preparar → listo → despachar → entregar → cobrar, verificando el orden y los campos de los 7 eventos. Verificar también la cancelación desde `created` y desde `confirmed`, y que una transición inválida no agregue eventos.
8. **Documentación.** Crear `back-end/DOMAIN.md` con entidades, relaciones, máquina de estados, matriz de eventos, formatos y catálogo de errores. Actualizar `back-end/README.md` (estructura, `npm test`, requisito Node ≥ 20.19) y enlazar `DOMAIN.md`. Ejecutar `npm test` sin MongoDB activo.

## Criterios de aceptación

- [x] `cd back-end && npm test` termina con 0 fallos y no necesita MongoDB, red ni variables de entorno.
- [x] `domain/constants.js` declara exactamente 7 transiciones válidas; los 42 pares restantes fallan con `INVALID_TRANSITION`.
- [x] Una transición inválida no muta el pedido de entrada ni crea evento; una prueba con `Object.freeze` profundo pasa.
- [x] Toda transición válida devuelve `{ order, event }` con exactamente un evento y `order.updatedAt === event.timestamp`.
- [x] El despacho exige `ready`, driver existente y activo; devuelve `out_for_delivery` con `driverId` y evento con el mismo `driverId`.
- [x] “Marcar salida” con el mismo driver asignado funciona; con otro driver falla con `DRIVER_ALREADY_ASSIGNED`.
- [x] `delivered` solo se alcanza desde `out_for_delivery`, con el driver asignado y activo; conserva `driverId` y el evento lo registra.
- [x] Cancelar en `created` o `confirmed` conserva el driver si existía.
- [x] Cancelar un pedido `draft` cambia `posStatus` a `cancel`; cancelar uno `paid` conserva `paid`.
- [x] Entregar un pedido `draft` no cambia `posStatus`.
- [x] `closePayment` solo funciona con `delivered + draft`, deja `paid` y genera `payment_closed`.
- [x] `createOrder` ignora cualquier `status`, `posStatus` o `driverId` enviado por el cliente.
- [x] `createOrder` exige `code` con formato `DOS-####` y un restaurante con `id` y `branch`.
- [x] Los `OrderItem` copian `name` y `unitPriceCents`; cambiar el catálogo después no altera ítems, subtotal ni total.
- [x] Todos los importes son enteros en centavos; `formatMoney(8500)` devuelve `Bs 85,00` y `formatMoney(123456)` devuelve `Bs 1.234,56`.
- [x] `formatDateTime("2026-12-08T18:00:00.000Z")` devuelve `8/12/26, 2:00 p. m.` de forma determinista.
- [x] Cada evento contiene `orderId`, `type`, `label`, `from`, `to`, `actor`, `module`, `timestamp` y `traceId`.
- [x] `makeTraceId()` devuelve una cadena que cumple `^trace_[0-9a-f-]{36}$`.
- [x] Todo error de dominio es una `DomainError` con `code` y `statusCode` 400 o 409.
- [x] `back-end/DOMAIN.md` documenta entidades, relaciones, transiciones, matriz de eventos, formatos y errores.
- [x] El diff de la fase solo contiene archivos bajo `back-end/`, `specs/` e `IMPLEMENTATION_PLAN.md`; ningún archivo de `front-end/` cambia.
- [x] No se añaden dependencias npm; `node --test` es el único runner.
- [x] Las 91 pruebas pasan con `npm test` en el Node 25 del proyecto.

## Decisiones tomadas y descartadas

- **Sí:** dominio nuevo en `back-end/domain/` con CommonJS puro. No hay workspace raíz y así la API tiene una fuente de verdad sin tocar React ni el build de Lovable.
- **No:** paquete compartido `shared/` consumido por frontend y backend ahora. Añade configuración de build y tsconfig, y arriesga la app conectada a Lovable en una fase de definición.
- **No:** duplicar reglas nuevas en el backend y unificar después. La duplicación es justo lo que la Fase 2 debía evitar.
- **Sí:** el frontend conserva hoy `delivery-model.ts`. Su migración al dominio ocurre en Fase 5 mediante la capa `services`, como ya prevé `AGENTS.md`.
- **Sí:** `node --test` con la lista explícita de archivos `domain/__tests__/*.test.js` en `package.json`. Node 25 lo incluye, no añade dependencias y corre CommonJS sin configuración. La lista explícita evita depender del soporte de globs, que no está garantizado en Node 20.19, y de que `node --test` recorra directorios en este entorno.
- **No:** Vitest o Jest en el backend. Añaden dependencias y configuración sin beneficio en esta fase.
- **Sí:** importes en centavos enteros. Elimina errores de coma flotante y es trivial de serializar.
- **No:** `Decimal128` de Mongoose. Añade ceremonia al dominio puro; los centavos ya son exactos.
- **Sí:** snapshot de nombre y precio solo en el dominio backend. La UI mock sigue resolviendo del catálogo hasta la Fase 5, tal como admite `AGENTS.md`.
- **Sí:** despacho como `status_changed` con `driverId` en el evento. Mantiene los 4 tipos actuales y evita duplicar eventos.
- **No:** tipos `dispatched` o `driver_assigned`. No aportan información que el evento de transición no tenga ya.
- **Sí:** `applyTransition` devuelve `{ order, event }` de forma atómica. Si la regla falla, se lanza antes de construir el evento.
- **Sí:** reloj, `traceId` y `eventId` inyectables, con valores por defecto de sistema. Permite pruebas deterministas sin mocks de tiempo globales.
- **Sí:** `DomainError` con `statusCode`. El `globalErrorHandler` existente ya lee esa propiedad; la Fase 4 solo tendrá que propagarla.
- **Sí:** `code` de negocio (`DOS-####`) separado del `_id` de Mongo y aportado por quien llama. Evita acoplar la API al ObjectId y conserva los IDs del frontend.
- **Sí:** `customer` anidado y `branch` como snapshot. Refleja el pedido como documento y evita depender del restaurante vivo.
- **Sí:** `closePayment` dentro del dominio. El store ya tiene una operación explícita de cierre; formalizarla evita que la Fase 4 la derive de `delivered`.
- **Sí:** `driverId` en los eventos de despacho y entrega. La ERP puede auditar quién sacó y quién entregó cada pedido.
- **Sí:** `totalCents === subtotalCents` mientras no existan impuestos ni envío. No se inventan cargos fuera del alcance.
- **No:** autenticación de driver en esta fase. `driverId` es una comprobación de negocio, no una credencial.
- **No:** seed en este spec. Se implementa en Fase 3 con estas reglas y `traceId` deterministas.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Divergencia entre `delivery-model.ts` y el dominio hasta la Fase 5 | `DOMAIN.md` documenta la correspondencia; las pruebas cubren ambos lados y la Fase 5 retira la duplicación. |
| Diferencias de ICU en el formato `es-BO` | Las pruebas usan el Node del proyecto y expresiones regulares; el formato solo afecta presentación, no persistencia. |
| Errores al convertir bolivianos a centavos en Fase 5 | Una sola función de conversión y validación de enteros; el dominio nunca acepta decimales. |
| Eventos que necesiten más campos (motivo, notas) | El esquema es aditivo; los eventos existentes no se editan ni se reinterpretan. |
| Uso del dominio con objetos sin validar (no hay TypeScript en backend) | Validación explícita en las funciones y typedefs JSDoc pendientes; la Fase 4 valida el payload HTTP antes de llamar. |
| El runner `node --test` cambia el descubrimiento de archivos | El script lista los archivos explícitamente y se documenta Node ≥ 20.19; los tests viven en `domain/__tests__/`. |

## Qué **no** está en este spec

- Modelos, esquemas, índices, conexión o seed de MongoDB.
- Rutas, controladores o servicios de Express.
- Cambios en el frontend, el store o la UI.
- Autenticación, autorización o roles.
- Impuestos, propinas, descuentos, envío o reembolsos.
- Realtime, WebSockets o sincronización multiusuario.
- Motivos de cancelación o notas de incidencia.
- Implementación del seed demo.

Cada uno, si llega, va en su propia fase o spec.
