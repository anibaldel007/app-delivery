# SPEC 05 — Usuarios, roles y permisos

> **Estado:** Implemented
> **Depende de:** SPEC 02 (backend, modelos y seed), SPEC 03 (API REST y reglas), SPEC 04 (conexión del frontend)
> **Fecha:** 2026-12-11
> **Objetivo:** añadir identidad (usuario + credenciales) y autorización declarativa al backend existente sin duplicar `Driver` ni tocar pedidos, estados o dinero.

## Por qué este spec existe

Hoy `OrderEvent.actor` y `.module` los manda el cliente en el body y todos los endpoints son públicos (`AGENTS.md`). La Fase 7 (autenticación) necesita algo sobre lo que autenticar: una entidad de usuario, un hash de contraseña y una matriz que diga qué rol puede hacer qué. Este spec entrega exactamente eso y nada más: modelo, hashing, permisos, seed del primer admin y documentación. No hay login, sesiones ni middleware de autorización todavía.

Estado verificado al escribir el spec:

- `models/Driver.js`: `_id`, `restaurantId`, `name`, `active`; índice `{ restaurantId, active }`. No tiene email, teléfono ni credenciales.
- No existe `models/User.js` ni colección `users`; `models/index.js` exporta cinco modelos.
- `back-end/package.json` no tiene dependencias de autenticación (`bcrypt`, `jsonwebtoken`, `passport`…); solo `cors`, `dotenv`, `express`, `mongoose`.
- `seed/index.js` hace upserts con `$setOnInsert` sobre restaurante, productos, driver, pedidos y eventos; reloj fijo y sin `Date.now()`.
- `package.json` → `npm test` usa una **lista explícita** de archivos; un test nuevo no corre si no se agrega ahí.
- `domain/index.js` reexporta `constants`, `errors`, `format`, `totals`, `events`, `transitions`, `orders`.
- `DOMAIN.md` declara la autenticación fuera de alcance del módulo puro.

## Alcance

**In:**

- `models/User.js` con email único normalizado, `passwordHash`, `role`, `active`, `driverId` y timestamps.
- Índice único en `email` e índice único **parcial** en `driverId` (un driver ↔ máximo una cuenta).
- `Driver.phone` opcional (perfil del portal de reparto), sin duplicar nombre, email ni credenciales.
- `ROLES` / `USER_ROLES` en `domain/constants.js`.
- `domain/permissions.js` con recursos, acciones, matriz y `can(role, resource, action)`.
- Utilidad de hashing con `node:crypto` (`scrypt`), sin dependencias nuevas.
- `services/serializers.js` → `serializeUser()` que nunca expone `passwordHash`.
- Seed del primer admin desde `ADMIN_EMAIL` / `ADMIN_PASSWORD`, idempotente y no destructivo.
- `.env.example` con las dos variables vacías y comentadas.
- `DOMAIN.md` y `back-end/README.md` actualizados.
- Pruebas de modelo, matriz, hashing, serializer y seed.
- `IMPLEMENTATION_PLAN.md` (Fase 6) marcado solo al verificar todo.

**Out of scope (specs 06+):**

- Login, logout, JWT/sesiones, cookies, middleware `requireAuth` / `requireRole`.
- Endpoints `/api/auth/*` o `/api/users` de cualquier tipo.
- Cambio/recuperación de contraseña, bloqueo por intentos, MFA.
- CRUD de usuarios o de drivers desde la API.
- Portal del repartidor, Admin Layout, pantallas de login (fases 8–10).
- Múltiples administradores por seed o cuentas demo de drivers.
- Cambios en pedidos, estados, POS, totales, eventos o frontend.
- Migración a Supabase, OAuth, proveedores externos.

## Modelo de datos y contrato

```js
// back-end/models/User.js
const userSchema = new Schema(
  {
    _id: { type: String, required: true },                 // 'user_admin', 'user_driver_01'
    email: { type: String, required: true, lowercase: true, trim: true, match: EMAIL_PATTERN },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: USER_ROLES, required: true },
    active: { type: Boolean, default: true },
    driverId: { type: String, ref: 'Driver', default: null },
  },
  { versionKey: false, timestamps: true, collection: 'users' },
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index(
  { driverId: 1 },
  { unique: true, partialFilterExpression: { driverId: { $type: 'string' } } },
);
```

Reglas de integridad, en un hook `pre('validate')` (los validadores de ruta no ven `role` de forma fiable):

| `role` | `driverId` | Resultado |
|---|---|---|
| `admin` | `null` | válido |
| `admin` | string | error `admin-no-driver` |
| `driver` | string no vacío | válido |
| `driver` | `null` | error `driver-requiere-driver` |

Decisiones de esquema:

- `lowercase: true` y `trim: true` normalizan en el `set`, así que el índice único compara siempre la misma forma. El seed además normaliza antes de hashear/buscar.
- `passwordHash` con `select: false`: nunca sale en una consulta normal; Fase 7 deberá usar `.select('+passwordHash')` explícitamente.
- Índice parcial con `$type: 'string'` en lugar de `unique` simple: con un índice único normal todos los admins compartirían `driverId: null` y solo cabría uno.
- `timestamps: true` produce `createdAt`/`updatedAt` como `Date`, igual que `Order`; el serializer los emite ISO.
- No se agrega `restaurantId` a `User`: el alcance es un restaurante y el driver ya lo aporta. Multi-sucursal queda para otro spec.

`Driver` cambia en un solo campo:

```js
phone: { type: String, trim: true, default: null },   // opcional, E.164 o texto libre
```

Constantes de autorización:

```js
// back-end/domain/constants.js
const ROLES = Object.freeze({ ADMIN: 'admin', DRIVER: 'driver' });
const USER_ROLES = Object.freeze(Object.values(ROLES));
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PASSWORD_MIN_LENGTH = 8;
```

```js
// back-end/domain/permissions.js
const RESOURCE = Object.freeze({
  ORDERS: 'orders', PRODUCTS: 'products', DRIVERS: 'drivers',
  USERS: 'users', EVENTS: 'events', RESTAURANT: 'restaurant',
});
const ACTION = Object.freeze({
  READ: 'read', CREATE: 'create', UPDATE: 'update', DELETE: 'delete',
  TRANSITION: 'transition', DISPATCH: 'dispatch', DELIVER: 'deliver', PAY: 'pay',
});

// Matriz canónica. Cada arreglo se congela; `can` tolera recurso/acción/rol desconocidos → false.
const PERMISSIONS = Object.freeze({ /* ... */ });

function can(role, resource, action) {
  const roles = PERMISSIONS[resource]?.[action];
  return USER_ROLES.includes(role) && Array.isArray(roles) && roles.includes(role);
}
```

| Recurso | Acción | `admin` | `driver` |
|---|---|:--:|:--:|
| `orders` | `read` | ✅ | ✅ (solo los propios) |
| `orders` | `create` | ✅ | — |
| `orders` | `transition` (confirmar/preparar/listo/cancelar) | ✅ | — |
| `orders` | `dispatch` | ✅ | — |
| `orders` | `deliver` | — | ✅ |
| `orders` | `pay` | ✅ | — |
| `products` | `read` / `create` / `update` / `delete` | ✅ / ✅ / ✅ / ✅ | — |
| `drivers` | `read` | ✅ | — |
| `drivers` | `create` / `update` | ✅ | — |
| `users` | `read` / `create` / `update` | ✅ / ✅ / ✅ | — |
| `events` | `read` | ✅ | — |
| `restaurant` | `read` | ✅ | ✅ |
| `restaurant` | `update` | ✅ | — |

La matriz responde “¿este rol puede esta acción sobre este recurso?”. **No** implementa scoping por fila: que `driver` pueda `orders:read` no significa leer todos los pedidos; el filtro `driverId === session.driverId` corresponde a Fase 7 y queda escrito como invariante en `DOMAIN.md`.

`passwordHash` usa un formato versionado, sin dependencias:

```text
scrypt$16384$8$1$<saltBase64>$<keyBase64>
```

`hashPassword(plain, { salt })` usa `crypto.scryptSync(plain, salt, 64, { N: 16384, r: 8, p: 1 })`; `verifyPassword(plain, stored)` parsea los parámetros guardados, recalcula y compara con `timingSafeEqual` (longitudes distintas → `false`; formato inválido → `false`, sin lanzar). Así la Fase 7 puede subir el coste sin invalidar hashes viejos.

Contrato del seed:

| `ADMIN_EMAIL` | `ADMIN_PASSWORD` | Resultado |
|---|---|---|
| vacío | vacío | se omite el admin con log `Admin no creado: define ADMIN_EMAIL y ADMIN_PASSWORD`; exit 0 |
| definido | vacío | error claro indicando la variable faltante; exit 1 |
| vacío | definido | error claro indicando la variable faltante; exit 1 |
| definido inválido | cualquiera | error `ADMIN_EMAIL inválido` |
| definido | < 8 caracteres | error `ADMIN_PASSWORD debe tener al menos 8 caracteres` |
| válidos | válidos | `updateOne({ _id: 'user_admin' }, { $setOnInsert: {...} }, { upsert: true })` |

- Filtro por `_id: 'user_admin'`: re-ejecutar el seed **nunca** reescribe email, rol, contraseña ni `updatedAt`. Primer arranque gana; cambiar la contraseña será un comando explícito de otra fase.
- Antes del upsert se hace `await User.init()` para que el índice único exista antes de la escritura.
- La contraseña no se recorta (no se altera en silencio) y nunca se imprime; el resumen solo dice `users: matched=…, upserted=…`.
- Sin `ADMIN_*`, el seed actual sigue funcionando igual (restaurante, 12 productos, 1 driver, 4 pedidos, eventos).

## Plan de implementación

Cada paso deja `npm test` en verde y es commiteable por separado.

1. **Constantes y matriz.** En `domain/constants.js` añadir `ROLES`, `USER_ROLES`, `EMAIL_PATTERN`, `PASSWORD_MIN_LENGTH`. Crear `domain/permissions.js` con `RESOURCE`, `ACTION`, `PERMISSIONS`, `rolesFor(resource, action)` y `can(...)`; exportar todo desde `domain/index.js`. Añadir `domain/__tests__/permissions.test.js` al script de `package.json`.
2. **Pruebas de la matriz.** Recorrer todas las celdas recurso × acción × rol y comparar con la tabla del spec; verificar inmutabilidad (`Object.isFrozen` en el objeto y en cada arreglo), que solo aparecen roles/recursos/acciones declarados y que entradas desconocidas devuelven `false` sin lanzar.
3. **Hashing.** Crear `services/passwords.js` con `hashPassword`, `verifyPassword` y `PASSWORD_HASH_PREFIX`. Añadir `services/__tests__/passwords.test.js`: ida y vuelta, dos hashes de la misma contraseña difieren (salt aleatorio), contraseña incorrecta `false`, hash malformado `false` sin excepción, hash no contiene la contraseña en claro.
4. **Modelo `User`.** Crear `models/User.js` con esquema, índices y hook de coherencia `role`/`driverId`; exportarlo en `models/index.js`. Actualizar el test “Los cinco esquemas usan `versionKey: false`” a seis y añadir `models/__tests__/user.test.js` al script: documento válido admin y driver, `active` por defecto `true`, email a minúsculas con `trim`, rol inválido, admin con `driverId`, driver sin `driverId`, `passwordHash` obligatorio, `select: false`, índice único de email e índice único parcial de `driverId`.
5. **`Driver.phone`.** Añadir el campo opcional, poner teléfono demo a Luis en `seed/data.js`, incluirlo en `serializeDriver` y actualizar `models.test.js` (driver válido con y sin teléfono) y `serializers.test.js` (`deepEqual` del driver). Verificar que el frontend no cambia: los adaptadores ignoran campos nuevos.
6. **Serializer de usuario.** Añadir `serializeUser` en `services/serializers.js` (`id`, `email`, `role`, `active`, `driverId`, `createdAt`, `updatedAt`; nunca `passwordHash`) y su prueba, incluida la de un documento que sí trae el hash.
7. **Seed del admin.** Crear `seed/admin.js` puro: `resolveAdminInput(env)` (skip/fail/válido), `buildAdminUpsert({ email, password, hashPassword })` → `{ filter, update, options }` con `$setOnInsert` y sin texto plano. Integrar en `seed/index.js` (llamar `User.init()`, ejecutar antes o después del resto, sumar `users` al resumen) y añadir `seed/__tests__/admin-user.test.js` al script: los seis escenarios de la tabla, email normalizado, `role: 'admin'`, `driverId: null`, `active: true`, hash verificable, filtro por `_id`, update sin `$set`.
8. **Entorno y documentación.** Añadir a `back-end/.env.example` `ADMIN_EMAIL=` y `ADMIN_PASSWORD=` con comentarios (sin valores). En `DOMAIN.md`: entidad `User`, tabla de roles, matriz de permisos, relación `User N—1 Driver` (“máximo una cuenta por driver”), formato de hash, normalización de email y la nota de scoping. En `back-end/README.md`: cómo crear el primer admin, idempotencia y qué pasa si faltan las variables. Actualizar `IMPLEMENTATION_PLAN.md` (Fase 6) solo al cerrar la verificación.
9. **Verificación manual.** `npm test`; `npm run seed` sin variables (skip, exit 0) y con variables dos veces (segunda: `users: matched=1, upserted=0`); contar `users` en Mongo, comprobar prefijo `scrypt$` y que no hay texto plano; `GET /api/health` y los endpoints de pedidos siguen igual; `git diff --stat` limitado a `back-end/`, `specs/` y `IMPLEMENTATION_PLAN.md`.

## Criterios de aceptación

- [ ] `User` valida un admin (`driverId: null`) y un driver (`driverId` string); rechaza admin con driver, driver sin driver y rol fuera de `admin|driver`.
- [ ] El email se guarda en minúsculas y sin espacios; el índice `{ email: 1 }` es único.
- [ ] El índice `{ driverId: 1 }` es único y parcial: dos admins conviven, dos cuentas con el mismo `driverId` no.
- [ ] `passwordHash` es obligatorio, tiene `select: false` y `serializeUser` nunca lo devuelve.
- [ ] `can()` acierta las 2 × (acciones declaradas) combinaciones de la tabla, es inmutable y devuelve `false` con entradas desconocidas.
- [ ] `Driver` conserva `_id`, `restaurantId`, `name` y `active`; solo suma `phone` opcional. No hay email, nombre ni credenciales duplicadas en `Driver`.
- [ ] Con `ADMIN_EMAIL`/`ADMIN_PASSWORD` válidos, `npm run seed` crea exactamente un admin; repetirlo no cambia el documento ni la contraseña.
- [ ] Sin variables, el seed no crea usuarios, no falla y conserva los datos demo (1 restaurante, 12 productos, 1 driver, 4 pedidos).
- [ ] Con una sola variable, email inválido o contraseña corta, el seed falla con un mensaje que nombra el problema y sin escribir en Mongo.
- [ ] `.env.example` documenta las dos variables sin valores ni credenciales reales.
- [ ] `DOMAIN.md` y `back-end/README.md` describen modelo, relación, matriz, hash y seed.
- [ ] `cd back-end && npm test` pasa con los archivos nuevos incluidos en el script; ningún endpoint ni respuesta de la API cambia.
- [ ] El diff de la fase solo toca `back-end/`, `specs/` e `IMPLEMENTATION_PLAN.md`; cero cambios en `front-end/`.

## Decisiones tomadas y descartadas

- **Sí:** `User` como única entidad de identidad, con `driverId` opcional hacia `Driver`. Evita duplicar nombre/email y mantiene `Driver` como perfil operativo.
- **Sí:** índice único **parcial** en `driverId`. Es la única forma de permitir varios admins con `driverId: null` y garantizar “máximo una cuenta por driver”.
- **Sí:** `passwordHash` con `select: false`. Defense in depth antes de que exista cualquier endpoint de usuarios.
- **Sí:** `scrypt` de `node:crypto`. Cero dependencias, sin binarios nativos en Windows, parámetros versionados en el hash.
- **No:** `bcrypt`/`bcryptjs`. Añade dependencia y build para una funcionalidad que el runtime ya cubre.
- **Sí:** `timestamps: true`. Coincide con `Order` y evita mantener dos fechas a mano.
- **Sí:** `Driver.phone` opcional ahora. El portal del repartidor lo necesita y agregarlo después obliga a otra migración de datos.
- **No:** más campos en `Driver` (email, password, userId). Duplicaría identidad y rompería la normalización.
- **Sí:** matriz declarativa en `domain/`, sin Express ni sesión. Se prueba sola y Fase 7 solo la consulta.
- **No:** meter autorización en rutas ahora. Sin sesión no hay rol que comprobar; hacerlo daría una falsa sensación de seguridad.
- **Sí:** admin con `_id` fijo `user_admin`, upsert por `_id` con `$setOnInsert`. Idempotente y sin sorpresas al cambiar `ADMIN_EMAIL`.
- **No:** upsert por email. Si cambia el email del entorno, un filtro por email crearía un segundo admin o chocaría con `_id`.
- **No:** rehashear/actualizar la contraseña en cada seed. Pisaría cambios legítimos; la rotación va en un comando/spec propio.
- **Sí:** fallar si solo una de las dos variables está definida. Un typo en el `.env` no debe terminar en “admin no creado” silencioso.
- **Sí:** seed sin `ADMIN_*` solo omite al admin. No se rompe el flujo de demo que documenta `AGENTS.md`.
- **Sí:** mínimo 8 caracteres y email con patrón simple. Es una barrera mínima, no una política de contraseñas completa.
- **No:** cuentas demo de drivers en el seed. Las creará el CRUD de repartidores en Fase 9/10; inventarlas aquí fija contraseñas en el repo.
- **Sí:** `serializeUser` ahora. Ocho líneas que impiden filtrar el hash cuando Fase 7 abra el primer endpoint.
- **No:** endpoints de usuarios o `restaurantId` en `User`. Fuera de alcance y sin consumidor todavía.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| `passwordHash: select: false` y Fase 7 olvida `+passwordHash` → login siempre falla | Documentado en `DOMAIN.md` y en el JSDoc del modelo. |
| `scrypt` con N=16384 tarda ~50–100 ms por hash | Es el coste buscado; solo ocurre en seed y login, nunca por request de pedidos. |
| El hook `role`/`driverId` se ejecuta en `updateOne` sin validación de documento | El seed escribe el documento completo con `$setOnInsert`; los futuros endpoints deben usar `save()` o validar antes. |
| Índice único parcial no creado todavía al hacer el primer upsert | `await User.init()` antes del upsert en el seed. |
| `autoIndex` desactivado en algún entorno (producción) | Documentar `syncIndexes`/`createIndexes` en README; en local `autoIndex` sigue activo. |
| Cambiar `ADMIN_EMAIL` tras el primer seed no hace nada y confunde | Mensaje del seed distingue `created` de `kept` y README lo explica. |
| `phone` nuevo rompe `deepEqual` de serializers | Actualizar la prueba en el mismo paso 5; el frontend ignora el campo. |
| Alguien asume que `can()` ya protege la API | Nota explícita: sin middleware de sesión, la matriz es solo declarativa. |
| `USER_ROLES` congelado pero arreglos de la matriz mutables | Congelar cada arreglo y probar `Object.isFrozen` en el test de la matriz. |
| Tests nuevos no corren por la lista explícita de `npm test` | Cada paso agrega su archivo al script; verificación final cuenta archivos ejecutados. |
| Foto del admin en el repo por `.env` commiteado | `.env.example` vacío; `.env` ya está ignorado. El seed nunca imprime la contraseña. |

## Qué **no** está en este spec

- Autenticación, JWT, sesiones, cookies, `requireAuth`, `requireRole`.
- Endpoints nuevos o cambios en los existentes; ninguna respuesta de la API cambia.
- CRUD de usuarios o drivers, portal del repartidor, Admin Layout o pantallas de login.
- Rotación de contraseña, invitaciones, recuperación, bloqueo por intentos o MFA.
- Scoping por fila o multi-restaurante.
- Cambios en pedidos, POS, totales, eventos o frontend.
- Supabase, OAuth o proveedores externos.

Cada uno, si llega, va en su propio spec (el primero es la Fase 7).
