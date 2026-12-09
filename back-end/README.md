# DeliveryOS — Backend

API REST de DeliveryOS, construida con **Node.js + Express 5 + MongoDB/Mongoose** en CommonJS. Forma parte del proyecto MERN junto a [`front-end/`](../front-end), una SPA React 19 con TanStack Start que actualmente funciona en modo mock con `localStorage`.

> [!IMPORTANT]
> Este backend es un **esqueleto inicial**. Hoy solo expone `GET /`; los directorios `routes/`, `models/`, `services/` y `controllers/` están creados pero vacíos. No hay seed ni endpoints de negocio todavía. El dominio puro ya está implementado y probado en [`domain/`](./domain) (Fase 2). La hoja de ruta completa está en [`IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md) (Fases 3 y 4).

## Stack

| Pieza | Versión / nota |
|---|---|
| Express | 5.3 |
| Mongoose | 9.13 (requiere Node `>= 20.19.0`) |
| MongoDB | Local por defecto en `mongodb://localhost:27017/anibaldel` |
| Variables de entorno | `dotenv` |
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
```

## Variables de entorno

Crea un archivo `.env` en `back-end/` (está en `.gitignore`; no lo commitees). Todas las variables son opcionales porque `config/config.js` define valores por defecto:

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
| `NODE_ENV` | `development` | Entorno; en `development` se incluye el stack en los errores |
| `CLIENT_ORIGIN` | `http://localhost:8080` | Orígenes permitidos por CORS, separados por comas. El frontend corre en el puerto 8080 |

> Aún no existe `.env.example`. Si agregas variables nuevas, documéntalas aquí y crea ese archivo con nombres y valores de ejemplo, sin secretos.

## Scripts

| Comando | Descripción |
|---|---|
| `npm run dev` | Arranca `app.js` con `nodemon` (recarga automática) |
| `npm start` | Arranca `app.js` con `node` |
| `npm test` | Ejecuta las pruebas de `domain/` con `node --test`; no requiere MongoDB |

No hay scripts de lint ni build en el backend.

## Estructura

```text
back-end/
├── app.js                     # Punto de entrada: CORS, conexión a Mongo, GET /, error handler y listen
├── config/
│   ├── config.js              # Configuración congelada desde process.env y valores por defecto
│   └── database.js            # Conexión a MongoDB; termina el proceso (exit 1) si falla
├── middlewares/
│   └── globalErrorHandler.js  # Respuesta JSON de errores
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
├── DOMAIN.md                  # Contrato de entidades, reglas y eventos
├── routes/                    # (vacío) Rutas de la API
├── controllers/               # (vacío) Controladores delgados
├── services/                  # (vacío) Lógica de negocio
├── models/                    # (vacío) Modelos Mongoose
├── .env                       # Local, no versionado
├── .gitignore
├── package.json
└── package-lock.json
```

## Comportamiento actual del servidor

1. Carga `.env` con `dotenv` al iniciar.
2. En entornos distintos de `production`, configura los DNS `8.8.8.8` y `1.1.1.1` antes de conectar.
3. Conecta a MongoDB con `connectDB()`. Si la conexión falla, registra el error y ejecuta `process.exit(1)`.
4. Habilita CORS con `credentials: true` para cada origen de `CLIENT_ORIGIN` (lista separada por comas).
5. Responde `GET /` con `{ "message": "Hello, World POS server!" }`.
6. Monta `globalErrorHandler` al final, que devuelve:

   ```json
   { "status": 500, "message": "…", "errorStack": "…" }
   ```

   Toma `err.statusCode` si existe (por defecto `500`) y solo incluye `errorStack` cuando `NODE_ENV === "development"`.

## Dominio

Las reglas viven en `back-end/domain/` y se documentan en [`DOMAIN.md`](./DOMAIN.md). Resumen:

- `created → confirmed → preparing → ready → out_for_delivery → delivered`; cancelación solo desde `created` y `confirmed`.
- `posStatus` (`draft | paid | cancel`) es independiente; `delivered` no implica `paid`.
- El despacho exige `ready` + driver existente y activo, y asigna driver y estado en una sola operación.
- Cada operación válida genera un evento append-only con `from`/`to`, `actor`, `module`, timestamp ISO y `traceId`.
- Dinero en centavos; fechas ISO UTC; el formato `es-BO` / `America/La_Paz` es solo presentación.
- Los errores son `DomainError` con `code` y `statusCode` (400/409).

`npm test` corre las pruebas del dominio sin MongoDB.

## Endpoints

| Método | Ruta | Estado | Descripción |
|---|---|---|---|
| `GET` | `/` | Implementado | Mensaje de bienvenida / verificación básica |

Endpoints previstos en el plan (Fases 3 y 4), **todavía no implementados**:

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/health` | Health check |
| `GET` | `/api/products` | Catálogo |
| `GET` | `/api/drivers` | Repartidores |
| `GET` | `/api/orders` | Pedidos |
| `POST` | `/api/orders` | Crear pedido |
| `PATCH` | `/api/orders/:id/transition` | Ejecutar una transición válida |
| `PATCH` | `/api/orders/:id/dispatch` | Asignar driver y despachar un pedido listo |
| `GET` | `/api/events` | Auditoría |

## Convenciones al implementar

- **CommonJS**: `require` / `module.exports`; no convertir el backend a ESM.
- **Controladores delgados** y lógica de negocio en `services/`.
- **Modelos Mongoose** con validaciones e índices; seed idempotente para la demo.
- **Errores** con `statusCode` para que `globalErrorHandler` responda el código correcto. Añadir un manejador de rutas inexistentes (`404`) junto al de errores.
- **CORS**: mantén `CLIENT_ORIGIN` sincronizado con el puerto real del frontend (8080).
- **Reglas de dominio** (fuente: [`AGENTS.md`](../AGENTS.md)):
  - `status`: `created → confirmed → preparing → ready → out_for_delivery → delivered`; desde `created` o `confirmed` se puede pasar a `cancelled`. Sin saltos, retrocesos ni cambios desde estados terminales.
  - `posStatus` es independiente (`draft | paid | cancel`). Todo pedido nace `draft`; nunca derives `paid` de `delivered`.
  - Asignar rider exige `ready` y un driver válido/activo, y cambia a `out_for_delivery` en una sola operación.
  - Cada operación válida genera un evento append-only con `orderId`, `type`, `from`/`to`, `actor`, `module`, timestamp ISO y `traceId`.
  - No expongas un endpoint que permita escribir estados arbitrarios sin validar la transición.

## Limitaciones conocidas

- Solo existe `GET /`; no hay rutas de negocio, modelos ni seed.
- El dominio ya tiene 91 pruebas con `node --test`, pero aún no hay modelos ni endpoints que lo usen.
- No hay `express.json()` montado todavía: al añadir endpoints `POST`/`PATCH` que reciban JSON, hay que registrarlo.
- No hay scripts de lint, typecheck ni `.env.example`.
- No hay manejador de rutas `404`; una ruta inexistente cae sin respuesta controlada hasta que se añada.
- `package.json` declara `"main": "index.js"`, pero el punto de entrada real es `app.js` (los scripts así lo indican).
- El frontend aún no consume esta API: la integración corresponde a la Fase 5 y sustituirá gradualmente el modo mock.

## Solución de problemas

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Error connecting to MongoDB` y el proceso termina | MongoDB no está corriendo o `MONGODB_URI` es incorrecto | Inicia MongoDB o ajusta la URI en `.env` |
| `EADDRINUSE: address already in use :::8000` | Otro proceso usa el puerto 8000 | Detén ese proceso o cambia `PORT` |
| El navegador bloquea la petición por CORS | El origen del frontend no está en `CLIENT_ORIGIN` | Añade el origen exacto (esquema, host y puerto), separando varios con comas |
| Errores de conexión por DNS en redes restrictivas | `app.js` fuerza DNS públicos fuera de producción | Define `NODE_ENV=production` o ajusta esa configuración |

## Referencias

- Plan de implementación: [`../IMPLEMENTATION_PLAN.md`](../IMPLEMENTATION_PLAN.md)
- Contrato de dominio: [`DOMAIN.md`](./DOMAIN.md)
- Reglas del repositorio y del dominio: [`../AGENTS.md`](../AGENTS.md)
- Frontend: [`../front-end/README.md`](../front-end/README.md)
