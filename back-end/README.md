# DeliveryOS — Backend

API REST de DeliveryOS, construida con **Node.js + Express 5 + MongoDB/Mongoose** en CommonJS. Forma parte del proyecto MERN junto a [`front-end/`](../front-end), una SPA React 19 con TanStack Start que actualmente funciona en modo mock con `localStorage`.

> [!IMPORTANT]
> Este backend ya tiene **modelos Mongoose, seed idempotente, health check y manejo de rutas 404**, pero **todavía no expone endpoints de negocio**. Los directorios `controllers/` y `services/` siguen reservados para la Fase 4. El dominio puro está implementado y probado en [`domain/`](./domain) y el contrato completo en [`DOMAIN.md`](./DOMAIN.md). La hoja de ruta está en [`IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md).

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
```

| Variable | Por defecto | Uso |
|---|---|---|
| `PORT` | `8000` | Puerto HTTP del servidor |
| `MONGODB_URI` | `mongodb://localhost:27017/anibaldel` | Cadena de conexión de Mongoose |
| `NODE_ENV` | `development` | Entorno; en `development` se incluye el stack en los errores y se usan DNS públicos |
| `CLIENT_ORIGIN` | `http://localhost:8080` | Orígenes permitidos por CORS, separados por comas. El frontend corre en el puerto 8080 |

`.env.example` contiene solo placeholders; no incluyas credenciales reales en archivos versionados.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Arranca `app.js` con `nodemon` (recarga automática) |
| `npm start` | Arranca `app.js` con `node` |
| `npm run seed` | Conecta, siembra los datos demo, imprime el resumen y desconecta |
| `npm test` | Ejecuta las pruebas de `domain/`, `models/` y `seed/` con `node --test`; no requiere MongoDB |

No hay scripts de lint ni build en el backend.

## Estructura

```text
back-end/
├── app.js                     # Punto de entrada: CORS, JSON, GET /, health, 404, error handler y listen
├── config/
│   ├── config.js              # Configuración congelada desde process.env y valores por defecto
│   └── database.js            # Conexión a MongoDB; termina el proceso (exit 1) si falla
├── middlewares/
│   ├── globalErrorHandler.js  # Respuesta JSON de errores
│   └── notFound.js            # Genera un 404 y delega en el error handler
├── routes/
│   └── health.js              # GET /api/health (200/503 según Mongo)
├── models/                    # Modelos Mongoose
│   ├── fieldTypes.js          # Campos enteros y de centavos reutilizables
│   ├── Restaurant.js
│   ├── Product.js
│   ├── Driver.js
│   ├── Order.js               # Incluye el subschema OrderItem
│   ├── OrderEvent.js
│   ├── index.js               # Exporta los cinco modelos
│   └── __tests__/models.test.js
├── seed/
│   ├── data.js                # Datos demo deterministas (reloj fijo, centavos)
│   ├── index.js               # seedDatabase() y CLI `npm run seed`
│   └── __tests__/seed-data.test.js
├── domain/                    # Reglas de negocio puras y sus pruebas
│   ├── constants.js           # Estados, transiciones, etiquetas y categorías
│   ├── errors.js              # DomainError y catálogo de códigos
│   ├── format.js              # Importes, fechas y traceId
│   ├── totals.js              # Snapshot de ítems y totales en centavos
│   ├── events.js              # Construcción de eventos append-only
│   ├── transitions.js         # Máquina de estados y reglas de driver
│   ├── orders.js              # Creación de pedidos y cierre de pago
│   ├── index.js               # API pública del dominio
│   └── __tests__/             # Pruebas con node:test
├── controllers/               # (vacío) Controladores para la Fase 4
├── services/                  # (vacío) Lógica de negocio para la Fase 4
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
| `orders` | `Order` | ObjectId interno; `code` único (`DOS-####`) | `{ code: 1 }` único, `{ status: 1, updatedAt: -1 }`, `{ driverId: 1, status: 1 }`, `{ posStatus: 1 }` |
| `order_events` | `OrderEvent` | id del evento (UUID) | `{ orderId: 1, timestamp: 1 }`, `{ traceId: 1 }` único |

Detalles de validación:

- Importes como `Number` entero en centavos (`min: 0`, `Number.isInteger`).
- Cantidades enteras `>= 1`.
- `Order.items` exige al menos un ítem y guarda el snapshot de nombre y precio.
- `OrderEvent.orderId` referencia lógicamente a `Order.code` (string), sin `foreign key` de Mongo.
- Fechas `Date` en MongoDB; la conversión ISO ↔ `Date` vive en el seed y, en la Fase 4, en el mapeo de la API.

## Seed de datos demo

`npm run seed` siembra **1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos**, con el mismo contenido que el mock del frontend (La Milpa, Roma Norte, CDMX) y precios en centavos.

```text
Resumen del seed:
  restaurants: matched=1, upserted=0
  products: matched=12, upserted=0
  drivers: matched=1, upserted=0
  orders: matched=4, upserted=0
  events: matched=4, upserted=0
```

Características:

- **Idempotente:** usa `bulkWrite` con `$setOnInsert` y `upsert: true`. La segunda ejecución deja `upserted=0`.
- **No destructivo:** nunca usa `$set`, `replaceOne`, `deleteMany`, `drop` ni borra documentos. Un pedido creado o avanzado por la aplicación no se pisa.
- **Determinista:** reloj fijo (`2026-12-08T18:00:00.000Z`), ids y `traceId` fijos; no usa `Date.now()` ni `randomUUID()`.
- **Manual:** el arranque del servidor **no** siembra. No existe endpoint HTTP de seed ni flag `SEED_ON_START`.

> [!NOTE]
> Al usar `$setOnInsert`, los cambios futuros en `seed/data.js` **no** se propagan a documentos que ya existen. Para refrescar un dato demo hay que borrar ese documento a mano o esperar un spec de reset; el seed no trunca la base.

## Endpoints

| Método | Ruta | Estado | Descripción |
|---|---|---|---|
| `GET` | `/` | Implementado | Mensaje de bienvenida / verificación básica |
| `GET` | `/api/health` | Implementado | Estado del servidor y de la conexión a Mongo |

`GET /api/health` responde `200` cuando `mongoose.connection.readyState === 1` y `503` en caso contrario. Usa la hora real de la petición (no el reloj demo):

```json
// 200
{ "status": "ok", "db": "connected", "uptime": 12.34, "timestamp": "2026-12-09T12:00:00.000Z" }

// 503
{ "status": "degraded", "db": "disconnected", "uptime": 12.34, "timestamp": "2026-12-09T12:00:00.000Z" }
```

Cualquier ruta inexistente responde con el JSON del `globalErrorHandler`:

```json
// GET /api/desconocida → 404
{
  "status": 404,
  "message": "Ruta no encontrada: GET /api/desconocida",
  "errorStack": "…" // solo en development
}
```

Endpoints previstos para la Fase 4, **todavía no implementados**:

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/products` | Catálogo |
| `GET` | `/api/drivers` | Repartidores |
| `GET` | `/api/orders` | Pedidos |
| `POST` | `/api/orders` | Crear pedido |
| `PATCH` | `/api/orders/:id/transition` | Ejecutar una transición válida |
| `PATCH` | `/api/orders/:id/dispatch` | Asignar driver y despachar un pedido listo |
| `GET` | `/api/events` | Auditoría |

## Comportamiento del servidor

1. Carga `.env` con `dotenv` al iniciar.
2. En entornos distintos de `production`, configura los DNS `8.8.8.8` y `1.1.1.1` antes de conectar (necesario para resolver SRV de Atlas en algunas redes).
3. Conecta a MongoDB con `connectDB()`. Si la conexión falla, registra el error y ejecuta `process.exit(1)`.
4. Habilita CORS con `credentials: true` para cada origen de `CLIENT_ORIGIN` (lista separada por comas).
5. Monta `express.json()`.
6. Responde `GET /` con `{ "message": "Hello, World POS server!" }`.
7. Monta `GET /api/health`.
8. Cualquier ruta no reconocida pasa por `notFound`, que crea un `Error` con `statusCode = 404`.
9. `globalErrorHandler` responde `{ status, message, errorStack }`, tomando `err.statusCode` (por defecto `500`) e incluyendo `errorStack` solo en `development`.

`npm run seed` replica el ajuste de DNS del paso 2 para poder conectarse desde la CLI.

## Dominio

Las reglas viven en `back-end/domain/` y se documentan en [`DOMAIN.md`](./DOMAIN.md). Resumen:

- `created → confirmed → preparing → ready → out_for_delivery → delivered`; cancelación solo desde `created` y `confirmed`.
- `posStatus` (`draft | paid | cancel`) es independiente; `delivered` no implica `paid`.
- El despacho exige `ready` + driver existente y activo, y asigna driver y estado en una sola operación.
- Cada operación válida genera un evento append-only con `from`/`to`, `actor`, `module`, timestamp ISO y `traceId`.
- Dinero en centavos; fechas ISO UTC; el formato `es-BO` / `America/La_Paz` es solo presentación.
- Los errores son `DomainError` con `code` y `statusCode` (400/409).

`npm test` corre las pruebas del dominio, de los modelos y del seed sin MongoDB.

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

- Solo están implementados `GET /` y `GET /api/health`; no hay endpoints de negocio (Fase 4).
- El frontend aún no consume esta API: la integración corresponde a la Fase 5 y sustituirá gradualmente el modo mock.
- El seed no propaga cambios de `seed/data.js` a documentos existentes y no existe reset ni seed por HTTP.
- Los índices únicos fallan si la colección ya contiene duplicados; en una base con datos previos hay que limpiarlos antes.
- No hay pruebas de integración contra MongoDB real; la conexión y la idempotencia del seed se verifican a mano.
- `connectDB` termina el proceso si Mongo no está disponible al arrancar; el `503` de `/api/health` solo cubre una caída posterior.
- `validateSync()` (usado por los tests de esquema) está deprecado en Mongoose 9 y emite warnings; funciona en la versión instalada.
- `package.json` declara `"main": "index.js"`, pero el punto de entrada real es `app.js` (los scripts así lo indican).
- No hay autenticación, autorización ni roles.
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
