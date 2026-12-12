# DeliveryOS — Backend

API REST de DeliveryOS, construida con **Node.js + Express 5 + MongoDB/Mongoose** en CommonJS. Forma parte del proyecto MERN junto a [`front-end/`](../front-end), una SPA React 19 con TanStack Start que actualmente funciona en modo mock con `localStorage`.

> [!IMPORTANT]
> Este backend expone la **API REST de negocio** (Fase 4): catálogo de solo lectura, pedidos, transiciones, despacho, cobro y auditoría. El frontend sigue funcionando en modo mock con `localStorage`; conectarlo a esta API es la Fase 5. El dominio puro está implementado y probado en [`domain/`](./domain) y su contrato completo en [`DOMAIN.md`](./DOMAIN.md). La hoja de ruta está en [`IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md).

## Stack

| Pieza | Versión / nota |
|---|---|
| Express | 5.3 |
| Mongoose | 9.13 (requiere Node `>= 20.19.0`) |
| MongoDB | Local por defecto en `mongodb://localhost:27017/anibaldel` |
| Variables de entorno | `dotenv` + `.env.example` |
| CORS | `cors`, con credenciales y orígenes configurables |
| Recarga en desarrollo | `nodemon` |
| Pruebas | `node:test` (nativo, sin dependencias extra) |

## Requisitos

- Node.js `>= 20.19.0` (lo exige Mongoose 9).
- npm.
- Una instancia de MongoDB accesible (local o remota).

## Instalación y arranque

```sh
cd back-end
npm install
cp .env.example .env   # ajusta MONGODB_URI y el resto de variables
npm run seed           # crea los datos demo (idempotente)
npm run dev
```

El servidor escucha en `http://localhost:8000` por defecto. Para producción:

```sh
npm start
```

Comprueba que responde:

```sh
curl http://localhost:8000/
# {"message":"Hello, World POS server!"}

curl http://localhost:8000/api/health
# {"status":"ok","db":"connected","uptime":1.23,"timestamp":"..."}
```

## Variables de entorno

Copia `.env.example` a `.env` (`.env` está en `.gitignore`; no lo commitees). Todas las variables tienen valores por defecto en `config/config.js`:

```dotenv
PORT=8000
MONGODB_URI=mongodb://localhost:27017/anibaldel
NODE_ENV=development
CLIENT_ORIGIN=http://localhost:8080
ADMIN_EMAIL=
ADMIN_PASSWORD=
```

| Variable | Por defecto | Uso |
|---|---|---|
| `PORT` | `8000` | Puerto HTTP del servidor |
| `MONGODB_URI` | `mongodb://localhost:27017/anibaldel` | Cadena de conexión de Mongoose |
| `NODE_ENV` | `development` | Entorno; en `development` se incluye el stack en los errores y se usan DNS públicos |
| `CLIENT_ORIGIN` | `http://localhost:8080` | Orígenes permitidos por CORS, separados por comas. El frontend corre en el puerto 8080 |
| `ADMIN_EMAIL` | vacío | Email del primer admin; solo lo usa `npm run seed` |
| `ADMIN_PASSWORD` | vacío | Contraseña del primer admin (mínimo 8 caracteres); solo la usa `npm run seed` |

`.env.example` contiene solo placeholders; no incluyas credenciales reales en archivos versionados.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Arranca `app.js` con `nodemon` (recarga automática) |
| `npm start` | Arranca `app.js` con `node` |
| `npm run seed` | Conecta, siembra los datos demo, imprime el resumen y desconecta |
| `npm test` | Ejecuta las pruebas de `domain/`, `models/`, `seed/`, `services/` y `controllers/` con `node --test`; no requiere MongoDB ni red |

No hay scripts de lint ni build en el backend.

## Estructura

```text
back-end/
├── app.js                     # Punto de entrada: CORS, JSON, GET /, health, 404, error handler y listen
├── config/
│   ├── config.js              # Configuración congelada desde process.env y valores por defecto
│   └── database.js            # Conexión a MongoDB; termina el proceso (exit 1) si falla
├── middlewares/
│   ├── asyncHandler.js        # Envuelve controladores async y delega errores en next
│   ├── globalErrorHandler.js  # Respuesta JSON de errores con code y traceId
│   ├── notFound.js            # Genera un 404 con code NOT_FOUND
│   └── requestTrace.js        # Asigna req.traceId y la cabecera X-Trace-Id
├── routes/
│   ├── catalog.js             # GET /api/restaurants, /api/products, /api/drivers
│   ├── events.js              # GET /api/events
│   ├── health.js              # GET /api/health (200/503 según Mongo)
│   └── orders.js              # GET/POST /api/orders y PATCH de mutaciones
├── models/                    # Modelos Mongoose
│   ├── fieldTypes.js          # Campos enteros y de centavos reutilizables
│   ├── Restaurant.js
│   ├── Product.js
│   ├── Driver.js
│   ├── Order.js               # Incluye el subschema OrderItem
│   ├── OrderEvent.js
│   ├── User.js                # Identidad: email único, hash, rol y driverId
│   ├── index.js               # Exporta los seis modelos
│   └── __tests__/models.test.js
├── seed/
│   ├── data.js                # Datos demo deterministas (reloj fijo, centavos)
│   ├── admin.js               # resolveAdminInput() y buildAdminUpsert() puros
│   ├── index.js               # seedDatabase() y CLI `npm run seed`
│   └── __tests__/seed-data.test.js, admin-user.test.js
├── domain/                    # Reglas de negocio puras y sus pruebas
│   ├── constants.js           # Estados, transiciones, etiquetas y categorías
│   ├── errors.js              # DomainError y catálogo de códigos
│   ├── format.js              # Importes, fechas y traceId
│   ├── totals.js              # Snapshot de ítems y totales en centavos
│   ├── events.js              # Construcción de eventos append-only
│   ├── transitions.js         # Máquina de estados y reglas de driver
│   ├── orders.js              # Creación de pedidos y cierre de pago
│   ├── permissions.js         # Matriz declarativa rol × recurso × acción
│   ├── index.js               # API pública del dominio
│   └── __tests__/             # Pruebas con node:test
├── controllers/               # Controladores delgados: params/body/query → servicio → respuesta
│   ├── catalog-controller.js
│   ├── events-controller.js
│   ├── orders-controller.js
│   └── __tests__/controllers.test.js
├── services/
│   ├── api-error.js           # Error HTTP con statusCode y code
│   ├── catalog-service.js     # Lecturas de restaurantes, productos y drivers
│   ├── events-service.js      # Lectura de auditoría
│   ├── order-code.js          # nextOrderCode(codes) puro
│   ├── orders-service.js      # Creación, transición, despacho, cobro y listado
│   ├── passwords.js           # hashPassword/verifyPassword con scrypt
│   ├── repositories.js        # Implementación Mongoose con .lean()
│   ├── serializers.js         # Date → ISO, _id → id y forma pública
│   ├── validation.js          # Parseo y validación de bodies y query strings
│   └── __tests__/             # Pruebas con repos falsos
├── DOMAIN.md                  # Contrato de entidades, reglas y eventos
├── .env.example               # Plantilla sin secretos
├── .env                       # Local, no versionado
├── .gitignore
├── package.json
└── package-lock.json
```

## Colecciones

Los modelos usan colecciones explícitas, `versionKey: false` y enums importados de `domain/constants.js`.

| Colección | Modelo | `_id` | Índices |
|---|---|---|---|
| `restaurants` | `Restaurant` | id de negocio (`rest_01`) | `_id` |
| `products` | `Product` | id de negocio (`p1`…) | `{ restaurantId: 1, category: 1 }` |
| `drivers` | `Driver` | id de negocio (`driver_01`) | `{ restaurantId: 1, active: 1 }` |
| `users` | `User` | id de negocio (`user_admin`) | `{ email: 1 }` único, `{ driverId: 1 }` único parcial |
| `orders` | `Order` | ObjectId interno; `code` único (`DOS-####`) | `{ code: 1 }` único, `{ status: 1, updatedAt: -1 }`, `{ driverId: 1, status: 1 }`, `{ posStatus: 1 }` |
| `order_events` | `OrderEvent` | id del evento (UUID) | `{ orderId: 1, timestamp: 1 }`, `{ traceId: 1 }` único |

Detalles de validación:

- Importes como `Number` entero en centavos (`min: 0`, `Number.isInteger`).
- Cantidades enteras `>= 1`.
- `Order.items` exige al menos un ítem y guarda el snapshot de nombre y precio.
- `OrderEvent.orderId` referencia lógicamente a `Order.code` (string), sin `foreign key` de Mongo.
- `User.email` es único y se normaliza a minúsculas con `trim`; `passwordHash` es `select: false`.
- `User.driverId` usa índice único parcial: varios admins con `null` conviven y un driver tiene como máximo una cuenta.
- Fechas `Date` en MongoDB; la conversión ISO ↔ `Date` vive en el seed y en `services/serializers.js`.

## Seed de datos demo

`npm run seed` siembra **1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos** —y, si defines `ADMIN_EMAIL`/`ADMIN_PASSWORD`, **1 usuario admin**— con el mismo contenido que el mock del frontend (La Milpa, Roma Norte, CDMX) y precios en centavos.

```text
Resumen del seed:
  restaurants: matched=1, upserted=0
  products: matched=12, upserted=0
  drivers: matched=1, upserted=0
  orders: matched=4, upserted=0
  events: matched=4, upserted=0
  users: matched=0, upserted=0
```

Características:

- **Idempotente:** usa `bulkWrite` con `$setOnInsert` y `upsert: true`. La segunda ejecución deja `upserted=0`.
- **No destructivo:** nunca usa `$set`, `replaceOne`, `deleteMany`, `drop` ni borra documentos. Un pedido creado o avanzado por la aplicación no se pisa.
- **Determinista:** reloj fijo (`2026-12-08T18:00:00.000Z`), ids y `traceId` fijos; no usa `Date.now()` ni `randomUUID()`.
- **Manual:** el arranque del servidor **no** siembra. No existe endpoint HTTP de seed ni flag `SEED_ON_START`.

### Primer admin

El seed puede crear un administrador desde `.env` (opcional):

```dotenv
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=una-contraseña-de-8-o-más
```

- Ambas variables vacías: no crea usuarios e imprime
  `Admin no creado: define ADMIN_EMAIL y ADMIN_PASSWORD`; el resto del seed funciona igual.
- Solo una variable, email inválido o contraseña de menos de 8 caracteres: el seed falla con un
  mensaje que nombra el problema y **sin escribir en Mongo**.
- Con valores válidos: crea `user_admin` con `role: admin`, `driverId: null` y la contraseña
  hasheada con `scrypt`. El upsert usa `_id` fijo y `$setOnInsert`: repetir el seed no cambia email,
  rol, contraseña ni `updatedAt`. Cambiar `ADMIN_EMAIL` después del primer seed **no** renombra al
  admin; la rotación de credenciales será un comando explícito de otra fase.
- El seed nunca imprime la contraseña ni el hash. Requiere `await User.init()` antes del upsert para
  que el índice único de email exista.

> [!NOTE]
> Al usar `$setOnInsert`, los cambios futuros en `seed/data.js` **no** se propagan a documentos que ya existen. Para refrescar un dato demo hay que borrar ese documento a mano o esperar un spec de reset; el seed no trunca la base.

> [!NOTE]
> Los índices se crean automáticamente en local (`autoIndex`). En un entorno con `autoIndex`
> desactivado hay que ejecutar `Model.syncIndexes()` o `Model.createIndexes()` una vez (por ejemplo
> `User.createIndexes()`) antes de sembrar el admin.

## Endpoints

| Método | Ruta | Éxito | Uso |
|---|---|---|---|
| `GET` | `/` | 200 | Mensaje de bienvenida / verificación básica |
| `GET` | `/api/health` | 200 / 503 | Estado del servidor y de la conexión a Mongo |
| `GET` | `/api/restaurants` | 200 `Restaurant[]` | Consultar sucursales |
| `GET` | `/api/products` | 200 `Product[]` | Catálogo |
| `GET` | `/api/drivers` | 200 `Driver[]` | Repartidores |
| `GET` | `/api/orders` | 200 `Order[]` | Pedidos, con filtros |
| `POST` | `/api/orders` | 201 `{ order, event }` | Crear pedido |
| `PATCH` | `/api/orders/:code/transition` | 200 `{ order, event }` | Cambiar estado |
| `PATCH` | `/api/orders/:code/dispatch` | 200 `{ order, event }` | Asignar driver y salir |
| `PATCH` | `/api/orders/:code/payment` | 200 `{ order, event }` | Cobrar pedido entregado |
| `GET` | `/api/events` | 200 `OrderEvent[]` | Auditoría |

Convenciones de la API:

- **Identificador de pedido:** `code` (`DOS-####`); el `_id` ObjectId nunca se expone.
- **Identificador de catálogo:** `_id` se serializa como `id`.
- **Importes:** enteros en centavos (`subtotalCents`, `totalCents`, `unitPriceCents`, `lineTotalCents`). La API nunca devuelve `Bs 325,00`.
- **Fechas:** `createdAt`, `updatedAt` y `timestamp` como ISO 8601, no como `Date`.
- **Listas:** array plano, sin envelope. **Mutaciones:** `{ order, event }`.
- **Trace:** cada petición recibe un `traceId`, se copia al evento de auditoría y se devuelve en la cabecera `X-Trace-Id` y en los errores.
- **Cuerpos estrictos:** se rechazan con 400 las claves `code`, `status`, `posStatus`, `items`, `_id` y `totalCents`.

`GET /api/health` responde `200` cuando `mongoose.connection.readyState === 1` y `503` en caso contrario. Usa la hora real de la petición (no el reloj demo):

```json
// 200
{ "status": "ok", "db": "connected", "uptime": 12.34, "timestamp": "2026-12-09T12:00:00.000Z" }

// 503
{ "status": "degraded", "db": "disconnected", "uptime": 12.34, "timestamp": "2026-12-09T12:00:00.000Z" }
```

### Catálogo (solo lectura)

```sh
curl http://localhost:8000/api/restaurants
curl http://localhost:8000/api/products?category=Bebidas\&available=true
curl http://localhost:8000/api/drivers?active=true
```

Con el seed: 1 restaurante, 12 productos y 1 driver, todos con `id` en lugar de `_id`.

### Pedidos

```sh
# Listado con filtros opcionales
curl "http://localhost:8000/api/orders?status=ready&limit=50"
curl "http://localhost:8000/api/orders?posStatus=draft&driverId=driver_01"

# Crear pedido: el backend genera code, status y posStatus
curl -X POST http://localhost:8000/api/orders \
  -H "Content-Type: application/json" \
  -d '{
    "restaurantId": "rest_01",
    "customer": { "name": "María González", "phone": "555 010 2020", "address": "Colima 145, Roma Norte" },
    "selection": [{ "productId": "p2", "quantity": 2 }, { "productId": "p5", "quantity": 1 }],
    "actor": "María González"
  }'
```

- `restaurantId`, `customer` y `selection` son obligatorios; `actor` es opcional y por defecto es `customer.name`.
- `selection` exige al menos un ítem, `productId` string, `quantity` entero ≥ 1 y sin productos repetidos.
- El backend carga restaurante y productos y llama a `createOrder` del dominio con `{ id, name, priceCents, available }`.
- `nextOrderCode()` toma el mayor sufijo numérico de los códigos existentes y suma 1 (base `DOS-1001`; con el seed, el primero es `DOS-1045`). Ante `E11000` reintenta hasta 3 veces y luego responde 409 `CODE_CONFLICT`.
- El pedido nace `status: "created"`, `posStatus: "draft"`, `driverId: null`; `createdAt`/`updatedAt` los fija el servidor.
- La respuesta 201 incluye `Location: /api/orders/DOS-1045`. Si falla el evento, se elimina el pedido recién creado y se responde 500 `AUDIT_WRITE_FAILED`.

```sh
# Transición de estado
curl -X PATCH http://localhost:8000/api/orders/DOS-1041/transition \
  -H "Content-Type: application/json" \
  -d '{ "to": "confirmed", "module": "pos", "actor": "POS" }'

# Despacho: asigna driver y pasa a out_for_delivery en una sola escritura
curl -X PATCH http://localhost:8000/api/orders/DOS-1043/dispatch \
  -H "Content-Type: application/json" \
  -d '{ "driverId": "driver_01", "module": "pos", "actor": "POS" }'

# Cobro: solo desde delivered + draft
curl -X PATCH http://localhost:8000/api/orders/DOS-1044/payment \
  -H "Content-Type: application/json" \
  -d '{ "module": "pos", "actor": "POS" }'
```

`/transition`:

- `to` es obligatorio y debe pertenecer a `STATUSES`. `module` es opcional (`pos` por defecto) y debe pertenecer a `MODULES`. `actor` es opcional (`POS`, `Driver`, `Cliente` o `Sistema` según el módulo).
- `driverId` solo se acepta (y es obligatorio) cuando `to = "delivered"`.
- `to = "out_for_delivery"` responde 409 `DISPATCH_REQUIRED`; `paid`, `draft` y `cancel` responden 400 `INVALID_PAYLOAD` (el `posStatus` no se escribe por esta ruta).
- El destino se valida contra la matriz de `TRANSITIONS`: `created → delivered` es 409 `INVALID_TRANSITION` aunque el módulo sea correcto.

Whitelist de módulo por destino:

| `to` | Módulos permitidos |
|---|---|
| `confirmed` | `pos` |
| `preparing` | `pos` |
| `ready` | `pos` |
| `cancelled` | `pos`, `customer`, `driver` |
| `delivered` | `driver` |

Un módulo fuera de la lista responde 403 `MODULE_NOT_ALLOWED`.

`/dispatch`:

- Requiere un pedido en `ready`; `driverId` es obligatorio y `module` acepta `pos` o `driver`.
- Driver inexistente → 404 `DRIVER_NOT_FOUND`; `active: false` → 409 `DRIVER_INACTIVE`.
- `applyTransition` asigna `driverId` y cambia a `out_for_delivery` en una sola escritura. Un pedido ya en ruta responde 409 `INVALID_TRANSITION` sin generar otro evento.

`/payment`:

- Solo válido para `status: "delivered"` y `posStatus: "draft"`; cualquier otro caso es 409 `PAYMENT_NOT_ALLOWED`.
- `closePayment` deja `posStatus: "paid"` y un evento `payment_closed` con `from: null`, `to: null`.
- El único módulo permitido es `pos`; otro módulo responde 403 `MODULE_NOT_ALLOWED`.
- Un pedido `paid` o `cancel` no se puede volver a cobrar.

### Filtros y límites

| Ruta | Filtros | Orden | Límite |
|---|---|---|---|
| `/api/orders` | `status`, `posStatus`, `driverId`, `restaurantId` | `createdAt` desc | 100 por defecto, 1–200 |
| `/api/events` | `orderId`, `type`, `module`, `traceId` | `timestamp` desc | 200 por defecto, 1–500 |
| `/api/products` | `category`, `available`, `restaurantId` | `_id` asc | sin límite |
| `/api/drivers` | `active`, `restaurantId` | `_id` asc | sin límite |
| `/api/restaurants` | `active` | `_id` asc | sin límite |

- Un enum inválido o un `limit` no entero fuera de rango responde 400 `INVALID_PAYLOAD`.
- `available` y `active` solo aceptan `true` / `false`.

### Auditoría

```sh
curl "http://localhost:8000/api/events?orderId=DOS-1041"
curl "http://localhost:8000/api/events?type=status_changed&limit=100"
curl "http://localhost:8000/api/events?traceId=trace_2a1c9e77-5b4a-4f6e-9d1c-3a8f0b7e6d21"
```

Cada evento es append-only e incluye `id`, `orderId`, `type`, `label`, `from`/`to` cuando aplica, `actor`, `module`, `timestamp`, `traceId` y `driverId`.

### Errores

Toda respuesta de error contiene `status`, `code`, `message` y `traceId`; `errorStack` solo aparece con `NODE_ENV=development`. La cabecera `X-Trace-Id` está presente también en las respuestas correctas.

```json
// 409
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

Cualquier ruta inexistente responde con el JSON del `globalErrorHandler`:

```json
// GET /api/desconocida → 404
{
  "status": 404,
  "code": "NOT_FOUND",
  "message": "Ruta no encontrada: GET /api/desconocida",
  "traceId": "trace_…",
  "errorStack": "…" // solo en development
}
```

### Consistencia pedido + evento

El `mongod` del demo es standalone, así que no se usan transacciones:

1. El servicio valida el payload y carga el pedido por `code` (inexistente → 404).
2. Llama al dominio con `{ actor, module, drivers, driverId, now: nowIso(), traceId }`.
3. Escribe el pedido con compare-and-set por `status` leído. Si no matchea, responde 409 `ORDER_CHANGED` y no crea evento.
4. Inserta el evento de auditoría.
5. Si el evento falla, restaura `status`, `posStatus`, `driverId` y `updatedAt` previos y responde 500 `AUDIT_WRITE_FAILED`.

La creación sigue el mismo patrón: insertar pedido, insertar evento y, si el evento falla, borrar el pedido recién creado. La compensación no es atómica (el proceso podría caer entre ambos pasos); se documenta como limitación del demo de un solo proceso.

### Serialización

`services/serializers.js` es el único lugar que convierte `Date` a ISO y `_id` a `id`; los controladores nunca devuelven documentos sin serializar.

```json
{
  "code": "DOS-1044",
  "restaurantId": "rest_01",
  "branch": "Roma Norte",
  "customer": { "name": "Diego Ramírez", "phone": "555 010 2020", "address": "Orizaba 120, Roma Norte" },
  "items": [
    { "productId": "p2", "name": "Tacos de birria", "unitPriceCents": 14500, "quantity": 2, "lineTotalCents": 29000 }
  ],
  "subtotalCents": 29000,
  "totalCents": 29000,
  "status": "out_for_delivery",
  "posStatus": "draft",
  "driverId": "driver_01",
  "createdAt": "2026-12-08T17:54:00.000Z",
  "updatedAt": "2026-12-08T17:54:00.000Z"
}
```

## Comportamiento del servidor

1. Carga `.env` con `dotenv` al iniciar.
2. En entornos distintos de `production`, configura los DNS `8.8.8.8` y `1.1.1.1` antes de conectar (necesario para resolver SRV de Atlas en algunas redes).
3. Conecta a MongoDB con `connectDB()`. Si la conexión falla, registra el error y ejecuta `process.exit(1)`.
4. Habilita CORS con `credentials: true` para cada origen de `CLIENT_ORIGIN` (lista separada por comas).
5. Monta `express.json()`.
6. Responde `GET /` con `{ "message": "Hello, World POS server!" }`.
7. Monta `GET /api/health`.
8. Añade `requestTrace`, que asigna `req.traceId` y la cabecera `X-Trace-Id` a cada petición.
9. Monta `/api/orders`, `/api/events` y el router de catálogo en `/api`.
10. Cualquier ruta no reconocida pasa por `notFound`, que crea un `Error` con `statusCode = 404` y `code = "NOT_FOUND"`.
11. Los controladores async se envuelven con `asyncHandler`, que delega cualquier rechazo en `next`.
12. `globalErrorHandler` responde `{ status, code, message, traceId, errorStack }`, tomando `err.statusCode` (por defecto `500`) e incluyendo `errorStack` solo en `development`.

`npm run seed` replica el ajuste de DNS del paso 2 para poder conectarse desde la CLI.

## Dominio

Las reglas viven en `back-end/domain/` y se documentan en [`DOMAIN.md`](./DOMAIN.md). Resumen:

- `created → confirmed → preparing → ready → out_for_delivery → delivered`; cancelación solo desde `created` y `confirmed`.
- `posStatus` (`draft | paid | cancel`) es independiente; `delivered` no implica `paid`.
- El despacho exige `ready` + driver existente y activo, y asigna driver y estado en una sola operación.
- Cada operación válida genera un evento append-only con `from`/`to`, `actor`, `module`, timestamp ISO y `traceId`.
- Dinero en centavos; fechas ISO UTC; el formato `es-BO` / `America/La_Paz` es solo presentación.
- Los errores son `DomainError` con `code` y `statusCode` (400/409).

`npm test` corre las pruebas del dominio, los modelos, el seed, los servicios y los controladores sin MongoDB ni red.

## Convenciones al implementar

- **CommonJS**: `require` / `module.exports`; no convertir el backend a ESM.
- **Controladores delgados** y lógica de negocio en `services/`.
- **Modelos Mongoose** con validaciones e índices; seed idempotente para la demo.
- **Errores** con `statusCode` para que `globalErrorHandler` responda el código correcto.
- **CORS**: mantén `CLIENT_ORIGIN` sincronizado con el puerto real del frontend (8080).
- **Reglas de dominio** (fuente: [`AGENTS.md`](../AGENTS.md)):
  - `status`: `created → confirmed → preparing → ready → out_for_delivery → delivered`; desde `created` o `confirmed` se puede pasar a `cancelled`. Sin saltos, retrocesos ni cambios desde estados terminales.
  - `posStatus` es independiente (`draft | paid | cancel`). Todo pedido nace `draft`; nunca derives `paid` de `delivered`.
  - Asignar rider exige `ready` y un driver válido/activo, y cambia a `out_for_delivery` en una sola operación.
  - Cada operación válida genera un evento append-only con `orderId`, `type`, `from`/`to`, `actor`, `module`, timestamp ISO y `traceId`.
  - No expongas un endpoint que permita escribir estados arbitrarios sin validar la transición.

## Limitaciones conocidas

- El frontend aún no consume esta API: la integración corresponde a la Fase 5 y sustituirá gradualmente el modo mock.
- El seed no propaga cambios de `seed/data.js` a documentos existentes y no existe reset ni seed por HTTP.
- Los índices únicos fallan si la colección ya contiene duplicados; en una base con datos previos hay que limpiarlos antes.
- La consistencia pedido + evento usa compare-and-set y compensación, no transacciones; la compensación no es atómica si el proceso cae entre la escritura del pedido y la del evento.
- No hay pruebas de integración automatizadas contra MongoDB real; los servicios y controladores usan fakes y la API se verifica a mano con los `curl` de este README.
- `connectDB` termina el proceso si Mongo no está disponible al arrancar; el `503` de `/api/health` solo cubre una caída posterior.
- `validateSync()` (usado por los tests de esquema) está deprecado en Mongoose 9 y emite warnings; funciona en la versión instalada.
- `package.json` declara `"main": "index.js"`, pero el punto de entrada real es `app.js` (los scripts así lo indican).
- No hay autenticación ni autorización activas: cualquier cliente puede llamar a la API y `actor`/`module` son declarativos. Ya existen `User` y la matriz `can()`, pero todavía no hay login ni middleware que las aplique.
- `User` valida la coherencia `role`/`driverId` en `pre('validate')`: solo corre con `validate()`/`save()`. `updateOne` no ejecuta hooks, así que el seed escribe el documento completo con `$setOnInsert` y los futuros endpoints deben usar `save()` o validar antes.
- El backend fuerza DNS públicos fuera de producción; en redes que los bloqueen hay que ajustar `NODE_ENV` o la configuración.

## Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Error connecting to MongoDB` y el proceso termina | MongoDB no está corriendo o `MONGODB_URI` es incorrecto | Inicia MongoDB o ajusta la URI en `.env` |
| `querySrv ECONNREFUSED` al conectar a Atlas | El resolver DNS local rechaza registros SRV | Usa `NODE_ENV=development` (fuerza DNS públicos) o configura DNS válidos |
| `EADDRINUSE: address already in use :::8000` | Otro proceso usa el puerto 8000 | Detén ese proceso o cambia `PORT` |
| El navegador bloquea la petición por CORS | El origen del frontend no está en `CLIENT_ORIGIN` | Añade el origen exacto (esquema, host y puerto), separando varios con comas |
| `npm run seed` no actualiza un dato demo | `$setOnInsert` no pisa documentos existentes | Borra a mano el documento y vuelve a sembrar |
| Duplicate key al crear índices | Ya hay duplicados en la colección | Limpia los duplicados antes de que Mongoose cree el índice |

## Referencias

- Plan de implementación: [`../IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md)
- Contrato de dominio: [`DOMAIN.md`](./DOMAIN.md)
- Reglas del repositorio y del dominio: [`../AGENTS.md`](../AGENTS.md)
- Frontend: [`../front-end/README.md`](../front-end/README.md)
