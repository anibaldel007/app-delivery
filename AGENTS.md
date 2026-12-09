# AGENTS.md — DeliveryOS

## Contexto y estado real
- Prioridades: requisitos del usuario > este archivo > `IMPLEMENTATION_PLAN.md` > convenciones existentes.
- Dos apps independientes, sin workspace raíz: `front-end/` y `back-end/`.
- `front-end/`: React 19 + TanStack Start (SSR, rutas por archivo), Tailwind v4 + shadcn/ui, un único store demo en React Context. La demo funciona 100% con mock + `localStorage`; todavía no hay capa de servicios ni llamadas a la API.
- `back-end/`: Express 5 + Mongoose en CommonJS. El código fuente solo incluye `app.js`, `config/` y `middlewares/globalErrorHandler.js`; `routes/`, `models/`, `services/` y `controllers/` están vacíos. No asumas endpoints, seed ni tests.
- `IMPLEMENTATION_PLAN.md` es la hoja de ruta, no el estado real: Fases 0 y 1 ya están marcadas; las fases 2–6 siguen pendientes. Verifica el código antes de planificar.
- `front-end/AGENTS.md` contiene reglas de Lovable y arquitectura frontend; respétalas.

## Comandos
Frontend (desde `front-end/`, usar npm):
- `npm run dev` → http://localhost:8080. El puerto 8080 lo fuerza `@lovable.dev/vite-tanstack-config` y `vite.config.ts` añade `strictPort`, así que falla si está ocupado. El backend acepta ese origen vía `CLIENT_ORIGIN`.
- `npm test` → Vitest (hoy: 3 archivos, 35 tests). Un test: `npx vitest run src/lib/delivery-model.test.ts`.
- `npm run lint` → 0 errores. Hoy hay 7 warnings preexistentes de `react-refresh` (el del store es esperado al exportar `useDelivery`); no los atribuyas a tu cambio.
- `npm run build` → Vite + Nitro (salida en `.output/`).
- No hay script de typecheck; `npx tsc --noEmit` pasa.
- `bun.lock` y `bunfig.toml` existen por Lovable, pero el README y el `node_modules` instalado usan npm. No mezcles gestores ni regeneres lockfiles sin pedirlo.

Backend (desde `back-end/`, npm):
- `npm run dev` (nodemon `app.js`) o `npm start`.
- Puerto por defecto `8000`; `clientOrigin` por defecto `http://localhost:8080` (ambos en `config/config.js`, sobreescribibles con `PORT` y `CLIENT_ORIGIN`). `MONGODB_URI` por defecto `mongodb://localhost:27017/anibaldel`.
- `.env` local contiene `PORT` y `MONGODB_URI`; no lo commitees ni muestres valores. Aún no hay `.env.example`, tests, lint ni seed.

## Frontend: cómo está cableado
- Rutas file-based en `src/routes/*.tsx`; `src/routeTree.gen.ts` es generado, no editar. No crear `src/pages/` ni convenciones Next/Remix.
- Las rutas solo declaran `createFileRoute` + `head()` y delegan en `components/delivery/shell.tsx`; la UI vive en `components/delivery/modules.tsx` y `landing.tsx`.
- `DeliveryProvider` (`src/components/delivery/store.tsx`) es el único store global, montado en `__root.tsx`. Mantiene productos, pedidos, drivers, carrito, eventos, autoplay, highlight y `loaded`; persiste en `localStorage` con clave `deliveryos-demo-v2` y valida el estado guardado antes de restaurarlo. Todos los módulos deben usar `useDelivery()`; no crear stores por módulo ni llamar `fetch` desde componentes.
- Reglas y tipos puros en `src/lib/delivery-model.ts`: `Status`, `transitions`, `labels`, `posLabels`, `money`, `formatTime`, `formatDateTime`, `cartTotal`, `transitionOrder`, `TransitionOptions` y el seed. Mantén ahí las transiciones y pruébalas; no dupliques la máquina de estados en componentes.
- El campo real del pedido es `status` (no `operationalStatus`); el estado de caja es `posStatus` (`draft|paid|cancel`). El plan usa otros nombres: mapea explícitamente al construir la API, no renombres a medias.
- Etiquetas/colores de estado: `labels` y `transitions` en `delivery-model.ts`; tokens y layout en `src/styles.css`. Usa los componentes shadcn de `src/components/ui` y `sonner` para toasts (ya montado en `__root.tsx`). No uses `alert/prompt/confirm`.
- TanStack Start SSR: `src/server.ts` y `src/start.ts` envuelven errores y CSRF. No agregues compresión ni externalices módulos; `vite.config.ts` ya incluye los plugins necesarios. Conserva `<Outlet />` en `__root.tsx`. El seed y `formatTime`/`formatDateTime` usan un reloj fijo (`2026-12-08T18:00:00.000Z`), la zona `America/La_Paz` y el locale `es-BO` para que servidor y cliente rendericen igual; no uses la hora actual en render.
- Alias `@/*` → `src/*` (tsconfig y vitest). Tests: `src/lib/delivery-model.test.ts` cubre transiciones/totales/seed/moneda; `src/components/delivery/store.test.tsx` cubre el store (creación, eventos, validaciones, persistencia y autoplay); `src/test/app-routing.test.tsx` solo hace match de rutas (no loaders/render). `src/test/setup.ts` stubs `scrollTo`/`matchMedia` y define un `localStorage` en memoria porque Node 22 expone uno incompleto.

## Backend: qué hay y qué falta
- `app.js` carga dotenv, conecta Mongo, habilita CORS para `config.clientOrigin` (lista separada por comas), monta el error handler global y expone `GET /`.
- `config/config.js` congela `port` (8000), `databaseURI`, `nodeEnv` y `clientOrigin` (8080); `config/database.js` termina el proceso si falla la conexión.
- `middlewares/globalErrorHandler.js` responde JSON `{status, message, errorStack}`; el stack solo se incluye en desarrollo.
- Al implementar: controladores delgados, lógica en `services/`, modelos Mongoose con validación/índices, seed idempotente y `.env.example`. Mantén el origen CORS sincronizado con el puerto del frontend. No expongas un endpoint que escriba estados arbitrarios.

## Invariantes de dominio (no simplificar)
- `status`: `created → confirmed → preparing → ready → out_for_delivery → delivered`; `created|confirmed → cancelled`. Sin saltos, retrocesos ni cambios desde terminales. Una transición inválida no muta el pedido ni crea evento de éxito.
- `posStatus` es independiente: todo pedido nuevo nace `draft`; solo una acción explícita de cobro/cierre lo pasa a `paid`; cancelar un `draft` puede pasar a `cancel`. Nunca derives `paid` de `delivered`. “Cerrado” es agrupación visual de `delivered|cancelled`, no un estado almacenado.
- Asignar rider: requiere `ready` y driver existente/activo; asigna `driverId` y pasa a `out_for_delivery` en una sola operación. “Marcar salida” del Driver aplica la misma transición y no debe duplicarla si ya está en ruta. “Marcar entregado” solo desde `out_for_delivery` y por el driver asignado.
- Cancelación solo desde `created|confirmed`.
- El pedido guarda snapshot de productos (nombre/precio al comprar), subtotal/total, `driverId` cuando aplica y timestamps. El mock actual resuelve nombre/precio desde el catálogo; al persistir en Mongo, guarda el snapshot.
- Cada creación/transición/asignación válida agrega un evento append-only con `orderId`, `type`, etiqueta, `from`/`to` cuando aplique, `actor`, `module`, timestamp ISO y `traceId` mock único. No edites/borres eventos; las transiciones rechazadas solo muestran toast.
- Dinero: el mock usa `money()` con `Intl.NumberFormat("es-BO", { style: "currency", currency: "BOB", minimumFractionDigits: 2, maximumFractionDigits: 2 })` → `Bs 85,00`. No cambies moneda, formato ni totales sin confirmar.
- Seed actual: La Milpa (Roma Norte, CDMX), 12 productos en 5 categorías, `driver_01` Luis y 4 pedidos en `created`, `confirmed`, `ready` y `out_for_delivery`; el driver está asignado a los tres últimos. Todos nacen con `posStatus: draft`. Mantén `delivery-model.test.ts` en sync si cambias el seed.
- Reset vuelve al seed y detiene autoplay. Autoplay avanza pedidos demo cada 3.5 s; no debe duplicar intervalos y debe detenerse al desactivar/desmontar. No lo apliques a datos reales.

## Alcance y convenciones
- Conserva las rutas `/`, `/hub`, `/customer`, `/pos`, `/driver`, `/erp` y la UI de Lovable; no la rediseñes ni reemplaces sin justificación técnica.
- Fuera de alcance salvo pedido explícito: auth/roles reales, WhatsApp/pagos/mapas/geo, Supabase, WebSockets o sincronización multiusuario, microservicios/colas/K8s. No agregues features por iniciativa propia; propone y espera.
- Etiquetas de UI en español; identificadores técnicos de estado en inglés. Datos demo centralizados en el seed, no dispersos en componentes.
- Backend es CommonJS; frontend es ESM/TypeScript. Conserva cada estilo; no conviertas uno al otro.
- Frontend está conectado a Lovable: no reescribas historial publicado (force push/rebase/amend/squash) y mantén la rama conectada funcionando. No edites archivos generados ni pongas secretos en el repo (detalle en `front-end/AGENTS.md`).

## Skills instaladas
Cárgalas con la herramienta `skill` solo cuando el pedido encaje; no las invoques “por si acaso”. Las del repo viven en `.agents/skills/` y están fijadas en `skills-lock.json` (no las edites a mano: se reinstalan desde su fuente). Las de usuario viven en `~/.config/opencode/skills/`; el resto las provee OpenCode o el MCP configurado.
- `spec`: diseña un spec guiado antes de escribir código. Nunca implementa: pregunta, define alcance/criterios y guarda `specs/NN-slug.md` en estado `Draft` con la plantilla `.agents/skills/spec/template.md`. No marcar `Approved` por iniciativa propia.
- `spec-impl`: implementa paso a paso un spec con estado `Approved`; se niega con cualquier otro estado. Crea la rama `spec-NN-slug` según `specs/.spec-config.yml` (`AutoCreateBranch`, `AutoCommitSteps`) y pausa tras cada paso. No empieces a implementar con `/spec-impl` si el spec sigue en `Draft`.
- `mongodb-query-optimizer`: solo cuando el usuario pida optimizar consultas o índices de Mongo en `back-end/`. No para CRUD normal.
- `context7-mcp` (+ MCP `context7`): documentación vigente de librerías y APIs (TanStack Start, React 19, Mongoose, Express 5, Tailwind...). Úsala antes de escribir código o afirmar detalles de una librería; no para conceptos generales ni para código que ya está en el repo.
- `opencode`: dudas sobre configurar, extender o depurar OpenCode (agentes, MCP, SDK, CLI).
- `report`: abrir un issue de OpenCode con diagnósticos cuando se detecte un bug del propio harness.
- `find-skills`: buscar o instalar skills nuevas cuando falte una capacidad.
- Fuera de alcance en este repo: `supabase` y `supabase-postgres-best-practices` (no usamos Supabase), `hyperframes*` (10 skills) y `media-use` (video/audio/multimedia; este repo no produce video).

## Flujo de specs
- Un spec en `specs/` es el contrato previo a implementar: alcance explícito (in y out), modelo de datos, plan numerado, criterios de aceptación verificables y decisiones tomadas/descartadas.
- `specs/` aún no existe; se crea con el primer `/spec`. Numeración secuencial `NN-slug.md` y specs en español, como el resto del repo.
- `Draft` → revisión humana → `Approved` (lo cambia la persona, no el agente) → `/spec-impl` → `Implemented`.
- `/spec` no escribe código y `/spec-impl` no se salta pasos ni implementa fuera del alcance del spec; si aparece algo nuevo, va a otro spec.

## Verificación y cierre
- Cambios pequeños y verificables. Tras tocar frontend: `npm test` y `npm run lint`; si tocas rutas/build: `npm run build`. Usa `npx tsc --noEmit` si necesitas typecheck.
- Actualiza `IMPLEMENTATION_PLAN.md` solo para tareas realmente completas; no marques parciales. Reporta limitaciones no verificadas.
- El backend aún no tiene tests: si agregas reglas ahí, crea pruebas; no confíes solo en la validación de la UI.
