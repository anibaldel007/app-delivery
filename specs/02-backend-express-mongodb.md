# SPEC 02 — Backend Express, modelos Mongoose y seed idempotente

> **Estado:** Implemented
> **Depende de:** SPEC 01 (dominio MERN)
> **Fecha:** 2026-12-09
> **Objetivo:** Convertir el esqueleto de `back-end/` en una API mínima con modelos Mongoose para las cinco entidades del dominio, conexión por variables de entorno, seed idempotente, health check y manejo de 404, sin tocar el frontend ni implementar endpoints de negocio.

## Por qué este spec existe

El dominio puro de SPEC 01 ya define entidades, transiciones, eventos y totales, pero nada lo persiste. `back-end/` solo expone `GET /`, no tiene modelos ni datos demo, y el `globalErrorHandler` nunca se activa porque ninguna ruta lanza errores.

Sin esta fase, la Fase 4 improvisaría esquemas e índices, el seed no existiría y el frontend seguiría siendo la única fuente de datos demo. Este spec fija la persistencia y los datos iniciales para que la Fase 4 solo escriba rutas y servicios sobre una base estable.

## Alcance

**In:**

- Modelos Mongoose para Restaurant, Product, Driver, Order y OrderEvent en `back-end/models/`.
- `_id` igual al id de negocio en Restaurant, Product, Driver y OrderEvent; Order usa `code` único y `_id` ObjectId.
- Validaciones: enums desde `domain/constants.js`, requeridos, importes enteros en centavos y cantidades enteras.
- Índices: `code` único, estado y fecha, driver y estado, POS, eventos por pedido y `traceId` único.
- Módulo de datos demo en `back-end/seed/data.js` con la misma información que el seed del frontend, expresada en centavos.
- Runner `back-end/seed/index.js` y script `npm run seed`.
- Seed idempotente mediante `updateOne` con `$setOnInsert` y `upsert: true`; nunca borra documentos.
- Endpoint `GET /api/health` con estado de Mongo, `uptime` y `timestamp`.
- Middleware de rutas inexistentes que delega en `globalErrorHandler`.
- `express.json()` montado en `app.js`.
- `back-end/.env.example` con nombres y placeholders sin secretos; se retira `.env.template`.
- Pruebas de esquema con `validateSync()` y de forma del seed, sin MongoDB.
- Actualización de `back-end/README.md` con estructura, colecciones, comandos reales y limitaciones.

**Out of scope (para specs o fases posteriores):**

- Rutas de negocio de Fase 4: restaurantes, productos, drivers, pedidos, transiciones, despacho y eventos.
- Controladores, servicios HTTP y validación de payloads.
- Conexión del frontend a la API y capa `services` (Fase 5).
- Reset de la base de datos o endpoint que borre/trunque colecciones.
- Endpoint de seed por HTTP.
- Autenticación, autorización, roles y sesiones de driver.
- Migraciones, `mongodb-memory-server`, Docker o CI con Mongo.
- Tests de integración contra una base real.
- Paginación, filtros y ordenamiento de la API (Fase 4).
- Cambios en `front-end/`, en `domain/` o en `DOMAIN.md`.

## Modelo de datos

Convenciones:

- **Colecciones explícitas:** `restaurants`, `products`, `drivers`, `orders`, `order_events`.
- **Importes:** `Number` entero en centavos, `min: 0`, validación `Number.isInteger`. Nunca decimales.
- **Fechas:** `Date` en MongoDB. El seed convierte las cadenas ISO del dominio con `new Date(iso)`; la Fase 4 serializa de vuelta a ISO.
- **Sin `versionKey`:** todos los esquemas usan `versionKey: false`.
- **Sin `timestamps` automáticos en Order:** `createdAt` y `updatedAt` los aporta el dominio, no Mongoose.
- **Enums:** se importan de `domain/constants.js` (`STATUS`, `POS_STATUS`, `EVENT_TYPE`, `MODULE`, `CATEGORIES`) para no duplicar valores.
- **Referencias:** `restaurantId` y `driverId` usan `ref` a sus modelos. `OrderEvent.orderId` referencia `Order.code` (string), no un ObjectId, y por eso no declara `ref`.

### Restaurant (`models/Restaurant.js`)

```js
{
  _id: "rest_01",            // String, requerido
  name: "La Milpa",          // String, requerido, trim
  branch: "Roma Norte",      // String, requerido, trim
  city: "Sucre",              // String, requerido, trim
  initials: "LM",            // String, requerido, trim, maxlength 4
  currency: "BOB",           // enum ["BOB"]
  timeZone: "America/La_Paz",
  active: true,              // Boolean, default true
}
```

Sin índices adicionales: `_id` ya es único.

### Product (`models/Product.js`)

```js
{
  _id: "p2",                    // String, requerido
  restaurantId: "rest_01",      // String, ref "Restaurant", requerido
  name: "Tacos de birria",      // String, requerido, trim
  description: "Tres tacos, consomé y salsa de la casa",
  category: "Platos fuertes",   // enum CATEGORIES
  priceCents: 14500,            // entero, min 0
  photo: 1,                     // entero, min 0
  available: true,              // Boolean, default true
}
```

Índice: `{ restaurantId: 1, category: 1 }`.

### Driver (`models/Driver.js`)

```js
{
  _id: "driver_01",             // String, requerido
  restaurantId: "rest_01",      // String, ref "Restaurant", requerido
  name: "Luis",                 // String, requerido, trim
  active: true,                 // Boolean, default true
}
```

Índice: `{ restaurantId: 1, active: 1 }`.

### Order (`models/Order.js`)

```js
{
  _id: ObjectId,                // interno, no se expone
  code: "DOS-1041",             // String, requerido, unique, match /^DOS-\d{4,}$/
  restaurantId: "rest_01",      // String, ref "Restaurant", requerido
  branch: "Roma Norte",         // String, requerido
  customer: {
    name: "María González",     // requerido, trim
    phone: "555 010 2020",      // requerido, trim
    address: "Colima 145, Roma Norte", // requerido, trim
  },
  items: [/* OrderItem */],     // al menos 1
  subtotalCents: 32500,         // entero, min 0
  totalCents: 32500,            // entero, min 0
  status: "created",            // enum STATUS
  posStatus: "draft",           // enum POS_STATUS
  driverId: null,               // String, ref "Driver", default null
  createdAt: Date,              // requerido
  updatedAt: Date,              // requerido
}
```

`OrderItem` es un subschema con `_id: false`:

```js
{
  productId: "p2",              // String, requerido
  name: "Tacos de birria",      // String, requerido, trim
  unitPriceCents: 14500,        // entero, min 0
  quantity: 2,                  // entero, min 1
  lineTotalCents: 29000,        // entero, min 0
}
```

Validación adicional: `items` debe tener al menos un elemento.

Índices: `{ code: 1 }` único, `{ status: 1, updatedAt: -1 }`, `{ driverId: 1, status: 1 }`, `{ posStatus: 1 }`.

### OrderEvent (`models/OrderEvent.js`)

```js
{
  _id: "00000000-0000-4000-8000-000000001041", // String, id del evento de dominio
  orderId: "DOS-1041",          // String, requerido; referencia Order.code
  type: "seed",                 // enum EVENT_TYPE
  label: "Nuevo",               // String, requerido
  from: null,                   // enum [null, ...STATUS], default null
  to: "created",                // enum [null, ...STATUS], default null
  actor: "Sistema",             // String, requerido
  module: "customer",           // enum MODULE
  timestamp: Date,              // requerido
  traceId: "trace_00000000-0000-4000-8000-000000001041", // requerido, unique
  driverId: null,               // String, default null
}
```

Índices: `{ orderId: 1, timestamp: 1 }` y `{ traceId: 1 }` único.

### Datos del seed (`seed/data.js`)

Reloj fijo: `DEMO_CLOCK = "2026-12-08T18:00:00.000Z"`. Ningún documento usa `Date.now()` ni `crypto.randomUUID()`.

**Restaurante:**

| `_id` | name | branch | city | initials | currency | timeZone | active |
|---|---|---|---|---|---|---|---|
| `rest_01` | La Milpa | Roma Norte | CDMX | LM | BOB | America/La_Paz | true |

**Productos** (12, precios en centavos):

| `_id` | name | category | priceCents | photo |
|---|---|---|---|---|
| `p1` | Guacamole de la casa | Entradas | 8500 | 0 |
| `p2` | Tacos de birria | Platos fuertes | 14500 | 1 |
| `p3` | Enchiladas rojas | Platos fuertes | 13500 | 2 |
| `p4` | Burrito norteño | Para llevar | 12500 | 3 |
| `p5` | Agua de jamaica | Bebidas | 3500 | 4 |
| `p6` | Churros con chocolate | Postres | 6500 | 5 |
| `p7` | Nachos mexicanos | Entradas | 9500 | 0 |
| `p8` | Tacos de carne asada | Platos fuertes | 14000 | 1 |
| `p9` | Enchiladas de queso | Platos fuertes | 12000 | 2 |
| `p10` | Burrito vegetariano | Para llevar | 11000 | 3 |
| `p11` | Agua de frutos rojos | Bebidas | 4000 | 4 |
| `p12` | Churros tradicionales | Postres | 5000 | 5 |

Todos con `restaurantId: "rest_01"` y `available: true`. Descripciones idénticas a `front-end/src/lib/delivery-model.ts`.

**Driver:** `{ _id: "driver_01", restaurantId: "rest_01", name: "Luis", active: true }`.

**Pedidos** (4, todos `restaurantId: "rest_01"`, `branch: "Roma Norte"`, `posStatus: "draft"`, ítems `p2 × 2` + `p5 × 1`, `subtotalCents: 32500`, `totalCents: 32500`):

| code | status | customer.name | customer.address | driverId | createdAt = updatedAt |
|---|---|---|---|---|---|
| `DOS-1041` | created | María González | Colima 145, Roma Norte | `null` | `2026-12-08T17:42:00.000Z` |
| `DOS-1042` | confirmed | Carlos Mendoza | Durango 88, Roma Norte | `driver_01` | `2026-12-08T17:46:00.000Z` |
| `DOS-1043` | ready | Ana López | Córdoba 72, Roma Norte | `driver_01` | `2026-12-08T17:50:00.000Z` |
| `DOS-1044` | out_for_delivery | Diego Ramírez | Orizaba 120, Roma Norte | `driver_01` | `2026-12-08T17:54:00.000Z` |

Teléfono de los cuatro: `555 010 2020`. El pedido en `created` no tiene driver; los otros tres sí, igual que el seed mock.

**Eventos** (uno por pedido, tipo `seed`):

| `_id` | orderId | from | to | module | timestamp |
|---|---|---|---|---|---|
| `00000000-0000-4000-8000-000000001041` | `DOS-1041` | `null` | `created` | customer | `2026-12-08T17:42:00.000Z` |
| `00000000-0000-4000-8000-000000001042` | `DOS-1042` | `null` | `confirmed` | pos | `2026-12-08T17:46:00.000Z` |
| `00000000-0000-4000-8000-000000001043` | `DOS-1043` | `null` | `ready` | pos | `2026-12-08T17:50:00.000Z` |
| `00000000-0000-4000-8000-000000001044` | `DOS-1044` | `null` | `out_for_delivery` | driver | `2026-12-08T17:54:00.000Z` |

Los cuatro eventos usan `actor: "Sistema"`, `driverId: null`, `label` igual a `STATUS_LABELS[to]` y `traceId` con el patrón `trace_<uuid>` (`trace_00000000-0000-4000-8000-00000000104N`), válido para `makeTraceId()`.

### Seed idempotente

- `seedDatabase()` en `seed/index.js` recorre cada colección con `bulkWrite`.
- Catálogo y eventos: filtro por `_id`, `{ $setOnInsert: doc }`, `{ upsert: true }`.
- Pedidos: filtro por `{ code }`, `{ $setOnInsert: doc }`, `{ upsert: true }`.
- Nunca usa `deleteMany`, `drop`, `replaceOne` ni `$set` sobre documentos existentes.
- Devuelve un resumen `{ restaurants, products, drivers, orders, events }` con `matched` y `upserted` por colección.
- La ejecución CLI conecta, siembra, imprime el resumen, desconecta y termina con código 0. Ante error, imprime el error y termina con código 1.

### Health y 404

`GET /api/health` responde según `mongoose.connection.readyState === 1`:

```js
// 200
{ status: "ok", db: "connected", uptime: 12.34, timestamp: "2026-12-09T12:00:00.000Z" }
// 503
{ status: "degraded", db: "disconnected", uptime: 12.34, timestamp: "..." }
```

`uptime` es `process.uptime()` en segundos. El `timestamp` es la hora real de la petición, no el reloj demo.

Rutas inexistentes: un middleware final sin path crea `Error("Ruta no encontrada: <METHOD> <originalUrl>")` con `statusCode = 404` y llama a `next(error)`. El `globalErrorHandler` responde el JSON existente `{ status, message, errorStack }`.

Orden en `app.js`: CORS → `express.json()` → `GET /` → `/api/health` → `notFound` → `globalErrorHandler` → `app.listen`.

## Plan de implementación

Cada paso deja `npm start` ejecutable y es commiteable por separado.

1. **Variables de entorno.** Crear `back-end/.env.example` con `PORT=8000`, `MONGODB_URI=mongodb://localhost:27017/anibaldel`, `NODE_ENV=development` y `CLIENT_ORIGIN=http://localhost:8080`. Eliminar `back-end/.env.template`. Verificar que `back-end/.env` no cambia y sigue ignorado por git.
2. **Modelos de catálogo.** Crear `models/fieldTypes.js` con el campo reutilizable de centavos (entero, `min: 0`), y `models/Restaurant.js`, `models/Product.js` y `models/Driver.js` con los esquemas, enums e índices del modelo de datos. Crear `models/index.js` que exporte los tres.
3. **Modelo Order.** Crear `models/Order.js` con el subschema `OrderItem` (`_id: false`), validación de al menos un ítem, enum de `STATUS`/`POS_STATUS`, índices y `code` único. Añadirlo a `models/index.js`. Ejecutar `node -e "require('./models')"` desde `back-end/` sin errores.
4. **Modelo OrderEvent.** Crear `models/OrderEvent.js` con `_id` String, enums que incluyen `null` en `from`/`to`, índices por pedido y `traceId` único. Añadirlo a `models/index.js`.
5. **Pruebas de esquema.** Crear `models/__tests__/models.test.js` con `validateSync()` y `schema.indexes()`, sin conexión. Añadir el archivo al script `test` de `package.json`.
6. **Datos demo.** Crear `seed/data.js` con las constantes de reloj, restaurante, 12 productos, driver, 4 pedidos y 4 eventos. Crear `seed/__tests__/seed-data.test.js` (forma, unicidad, centavos, estados, asignación de driver, totales y trazas). Añadirlo al script `test`.
7. **Runner del seed.** Crear `seed/index.js` con `seedDatabase()` y el bloque CLI (`require.main === module`). Añadir `"seed": "node seed/index.js"` a `package.json`. Verificar `npm run seed` dos veces contra Mongo.
8. **Health y 404.** Crear `routes/health.js` y `middlewares/notFound.js`. Montar `express.json()`, el router en `/api/health` y el 404 antes del `globalErrorHandler` en `app.js`, sin cambiar el arranque ni el `GET /`.
9. **Documentación.** Actualizar `back-end/README.md`: estructura nueva, tabla de colecciones, `.env.example`, `npm run seed`, `GET /api/health` (200/503), 404, carácter idempotente y no destructivo del seed, y limitaciones conocidas. Mantener el enlace a `DOMAIN.md`.

## Criterios de aceptación

- [ ] `cd back-end && npm start` arranca en el puerto configurado, conecta a MongoDB y muestra el host conectado.
- [ ] `GET /` sigue respondiendo `{ "message": "Hello, World POS server!" }`.
- [ ] Con Mongo conectado, `GET /api/health` responde 200 con `status: "ok"` y `db: "connected"`.
- [ ] Si la conexión de Mongo se pierde después del arranque, `GET /api/health` responde 503 con `status: "degraded"` y `db: "disconnected"`.
- [ ] `GET /api/desconocida` responde 404 con el JSON `{ status, message, errorStack }` del handler global y un `message` que incluye método y ruta.
- [ ] `npm run seed` termina con código 0, imprime el resumen y deja 1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos.
- [ ] Ejecutar `npm run seed` una segunda vez deja los mismos documentos, el mismo `updatedAt` y un resumen con 0 inserciones nuevas.
- [ ] El seed no borra ni modifica pedidos creados por la aplicación (verificable creando un documento extra y re-ejecutando).
- [ ] `Order.code` tiene índice único y rechaza duplicados y códigos fuera de `^DOS-\d{4,}$`.
- [ ] Un `Order` sin ítems, con `status` desconocido, con `posStatus` desconocido o con `totalCents` decimal no valida.
- [ ] Un `Product` con categoría fuera de `CATEGORIES` o `priceCents` no entero no valida.
- [ ] Un `OrderEvent` con `type` desconocido, `traceId` ausente o `module` desconocido no valida.
- [ ] Los índices declarados existen en `schema.indexes()`: `code` único, `status + updatedAt`, `driverId + status`, `posStatus`, `orderId + timestamp` y `traceId` único.
- [ ] Los 4 pedidos del seed tienen `posStatus: "draft"`, ítems `p2 × 2` + `p5 × 1`, `subtotalCents = totalCents = 32500` y snapshot de nombre/precio coherente con el catálogo.
- [ ] Solo `DOS-1042`, `DOS-1043` y `DOS-1044` tienen `driverId: "driver_01"`; `DOS-1041` tiene `null`.
- [ ] Los 4 eventos del seed tienen `type: "seed"`, `from: null`, `to` igual al estado del pedido, `timestamp` igual al `updatedAt` y `traceId` con patrón `^trace_[0-9a-f-]{36}$`.
- [ ] `npm test` pasa sin MongoDB, red ni variables de entorno, incluyendo los tests nuevos.
- [ ] `.env.example` contiene solo placeholders y no hay credenciales ni valores reales en archivos versionados.
- [ ] El diff de la fase solo toca `back-end/`, `specs/` e `IMPLEMENTATION_PLAN.md`; ningún archivo de `front-end/` cambia.
- [ ] No se añaden dependencias npm.

## Decisiones tomadas y descartadas

- **Sí:** `_id` con el id de negocio en Restaurant, Product, Driver y OrderEvent. El seed es un upsert directo, no hay campos duplicados y los ids del dominio coinciden con los documentos.
- **Sí:** Order con `_id` ObjectId y `code` único. `DOS-####` es el identificador visible y los eventos ya lo referencian; no se fuerza como `_id` de Mongo.
- **No:** `_id` ObjectId más un campo `id` único en todas las entidades. Duplica índices y obliga a mapear en cada consulta.
- **Sí:** colecciones explícitas, incluida `order_events`. Evita el plural automático `orderevents` y hace legible la auditoría.
- **Sí:** `versionKey: false` y `timestamps: false` en Order. El dominio es dueño de `createdAt`/`updatedAt` y de la semántica de las transiciones.
- **Sí:** enums importados de `domain/constants.js`. Una sola lista de estados, tipos de evento, módulos y categorías.
- **Sí:** importes como `Number` entero en centavos con validación. Coherente con SPEC 01 y sin `Decimal128`.
- **Sí:** fechas `Date` en Mongo. Es el tipo nativo de Mongoose; la conversión ISO ↔ `Date` se concentra en seed y Fase 4.
- **Sí:** un único evento `seed` por pedido, con `from: null`, fechas fijas y trazas deterministas. Replica el seed actual y permite auditar sin inventar historia.
- **Sí:** `$setOnInsert` con `upsert: true`. Re-ejecutar el seed no reescribe pedidos que el usuario avanzó y cumple idempotencia estricta.
- **No:** `$set` en el seed. Restauraría datos demo pero pisaría el estado de la demo en cada ejecución.
- **No:** borrar colecciones o documentos huérfanos. El plan prohíbe que el seed trunque la base.
- **Sí:** módulo de datos propio en `back-end/seed/data.js`. El backend no puede importar el TS del frontend y la Fase 5 migrará la UI.
- **No:** leer el seed desde `front-end/src/lib/delivery-model.ts`. Acopla el backend al build de Lovable y requiere compilar TS.
- **Sí:** `npm run seed` como script manual que conecta, siembra, resume y desconecta. El arranque del servidor no siembra.
- **No:** seed automático al arrancar ni flag `SEED_ON_START`. Mantiene el arranque predecible y separa datos de proceso.
- **Sí:** `GET /api/health` con `readyState` y 503 cuando Mongo no está conectado. Útil para la demo y para la Fase 5.
- **Sí:** 404 delegado al `globalErrorHandler` con `statusCode: 404`. Conserva un único formato de error.
- **No:** `app.all("*")` para el 404. Express 5 usa `path-to-regexp` v8 y exige wildcards con nombre; un middleware sin path evita ese problema.
- **Sí:** `express.json()` ya en esta fase. El health no lo necesita, pero la Fase 4 lo usará y no altera el comportamiento actual.
- **Sí:** tests de esquema con `validateSync()` y de forma del seed con `node --test`. Verifican la mitad comprobable sin Mongo y no añaden dependencias.
- **No:** `mongodb-memory-server` o tests de integración obligatorios. Añaden peso y fragilidad; la conexión y la idempotencia se verifican a mano y se documentan.
- **Sí:** `.env.example` con placeholders y retirada de `.env.template`. Una sola plantilla versionada y `.env` intacto.
- **No:** copiar los valores reales de `.env` a `.env.example`. Expondría credenciales.
- **Sí:** el seed asigna `driver_01` a `confirmed`, `ready` y `out_for_delivery`, y lo deja nulo en `created`. Reproduce el seed mock y permite probar la vista Driver en Fase 5.
- **No:** cadena histórica completa de eventos en el seed. Inventaría un pasado que el dominio no exige y duplicaría la matriz de SPEC 01.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| `connectDB` llama a `process.exit(1)` si Mongo no está disponible al arrancar | Se documenta como requisito de Fase 3. El 503 solo cubre una caída posterior; mover la política de arranque queda para una fase posterior. |
| `$setOnInsert` no propaga cambios futuros del seed a bases existentes | Se documenta en README. Actualizar datos demo exige borrar esos documentos a mano o esperar un spec de reset. |
| Índices únicos fallan si ya hay duplicados en la colección | El seed hace upsert por `_id`/`code`; en una base con datos previos hay que limpiar duplicados antes de crear el índice. |
| `enum` con `null` en `from`/`to` se comporta distinto según la versión de Mongoose | Se incluye `null` explícitamente en el enum y se prueba con `validateSync()` en la versión instalada (Mongoose 9.13). |
| Divergencia entre el seed del backend y el del frontend hasta la Fase 5 | Los tests del seed fijan ids, precios, estados y totales; la Fase 5 migra la UI a la API. |
| `Order._id` ObjectId y `OrderEvent.orderId` como código sin FK | La Fase 4 valida la existencia del pedido en el servicio antes de insertar eventos; Mongo no impone la relación. |
| Fechas `Date` en Mongo y cadenas ISO en el dominio | Conversión concentrada en seed y en el futuro mapeo de Fase 4; no se mezclan tipos en la API. |
| El `.env` local contiene la URI real | Sigue en `.gitignore`; solo se versiona `.env.example` con placeholders. |
| El seed requiere un Mongo accesible y los tests no | `npm test` no toca Mongo; la verificación manual del seed se documenta con el comando exacto. |

## Qué **no** está en este spec

- Endpoints de restaurantes, productos, drivers, pedidos, transiciones, despacho o eventos.
- Validación de payloads HTTP y mapeo de `DomainError` a respuestas (Fase 4).
- Conexión del frontend a la API y retirada del mock (Fase 5).
- Reset de base de datos o seed por HTTP.
- Autenticación, autorización y roles.
- Migraciones, Docker, CI con MongoDB o `mongodb-memory-server`.
- Cambios en `front-end/`, `back-end/domain/` o `DOMAIN.md`.

Cada uno, si llega, va en su propia fase o spec.
