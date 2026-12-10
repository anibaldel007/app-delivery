# DeliveryOS — Implementation Plan

## 1. Objetivo

Continuar en OpenCode la aplicación DeliveryOS creada inicialmente con Lovable, conservar su interfaz útil y convertirla progresivamente en una aplicación **MERN**:

- React para el frontend.
- Node.js + Express para la API.
- MongoDB + Mongoose para persistencia.

El resultado debe permitir demostrar el ciclo completo de un pedido sin autenticación real ni integraciones externas.

## 2. Decisiones de arquitectura

| Tema | Decisión |
|---|---|
| Arquitectura final | MERN: React + Express + MongoDB |
| Interfaz existente | Partir del código generado por Lovable; inspeccionar antes de modificar |
| Estrategia | Primero estabilizar el modo mock, luego construir API y persistencia MERN |
| Estado frontend | Un solo store global compartido por todos los módulos |
| Store | Conservar el existente si está bien implementado; Zustand como opción para una implementación nueva |
| Persistencia demo | `localStorage` en modo mock |
| Persistencia final | MongoDB como fuente de verdad en modo API |
| Sincronización | Actualización inmediata de todas las vistas del mismo SPA mediante el store; WebSockets quedan fuera de alcance por ahora |
| Autenticación | No implementar en esta fase |
| Estado operativo | `created`, `confirmed`, `preparing`, `ready`, `out_for_delivery`, `delivered`, `cancelled` |
| Estado POS | `draft`, `paid`, `cancel`, separado del estado operativo |
| Moneda | Bolivianos (Bs), con manejo monetario que evite errores de coma flotante |
| Idioma UI | Español; conservar los identificadores técnicos de estado en el código |

**Importante:** el prompt inicial mencionaba Supabase como posible integración futura. La decisión más reciente del proyecto es MERN, por lo que este plan no contempla Supabase.

## 3. Reglas de negocio que no deben cambiar

### 3.1 Máquina de estados operativos

```text
created -> confirmed -> preparing -> ready -> out_for_delivery -> delivered
   |             |
   v             v
cancelled      cancelled
```

Transiciones permitidas:

| Estado actual | Estado siguiente | Acción |
|---|---|---|
| `created` | `confirmed` | Confirmar en POS |
| `created` | `cancelled` | Reportar incidencia/cancelar |
| `confirmed` | `preparing` | Iniciar preparación |
| `confirmed` | `cancelled` | Reportar incidencia/cancelar |
| `preparing` | `ready` | Marcar listo |
| `ready` | `out_for_delivery` | Asignar rider/salida |
| `out_for_delivery` | `delivered` | Marcar entregado |

Cualquier transición no incluida en la tabla debe rechazarse. Una operación inválida no puede mutar el pedido ni crear un evento exitoso.

### 3.2 Asignación y Driver

- La asignación desde POS requiere estado `ready` y un driver válido/activo.
- La acción POS **Asignar rider** asigna `driverId` y cambia el estado a `out_for_delivery` como una única operación.
- El Driver solo puede marcar entregado un pedido `out_for_delivery` que esté asignado al driver activo.
- La acción **Marcar salida** debe proteger la misma transición `ready` → `out_for_delivery` y solo es aplicable si el pedido ya tiene conductor asignado. No se debe permitir una segunda salida cuando ya está en ruta.
- El Driver lista pedidos del conductor activo y permite filtrarlos por pendientes, en ruta y completados.
- Para que el filtro y la incidencia se puedan probar con los datos demo, el seed puede incluir un pedido pendiente asignado al conductor. No crear una regla de asignación anticipada en la UI si no está solicitada.

### 3.3 Estado POS y cierre

- Todos los pedidos nuevos comienzan con `posStatus: draft`.
- No inferir `paid` a partir de estados de entrega; debe existir una confirmación de pago explícita antes de utilizarlo.
- Si un pedido en `draft` se cancela, puede pasar a `cancel`; no sobrescribir un pedido `paid` con `cancel` automáticamente.
- “Cerrados” es una agrupación visual del POS para estados terminales (`delivered` y `cancelled`). No agregar un estado operativo `closed`.
- El timeline puede mostrar “Entregado” y luego “Cerrado” como hitos de presentación/auditoría sin cambiar el valor almacenado `delivered`.

## 4. Fases de implementación

Las fases deben ejecutarse en orden. No intentes completar todo en una sola modificación. Antes de comenzar cada fase, revisa el estado real del repositorio y ajusta las tareas a lo que ya esté implementado.

### Fase 0 — Auditoría del proyecto Lovable

**Objetivo:** entender qué existe antes de modificarlo.

Tareas:

- [x] Revisar estructura de carpetas y archivos.
- [x] Leer `package.json`, lockfile y scripts.
- [x] Identificar Vite/React, router, librería de UI, estilos, iconos y sistema de toast.
- [x] Identificar store actual y cómo se comparten los pedidos entre rutas.
- [x] Revisar las seis rutas obligatorias.
- [x] Localizar mocks, datos iniciales, localStorage y autoplay.
- [x] Detectar dependencias o referencias a Supabase, APIs, autenticación u otros servicios que no correspondan al alcance.
- [x] Ejecutar la aplicación y build/lint existentes si es posible.
- [x] Anotar problemas encontrados y proponer la mínima corrección necesaria.

**Entregable:** diagnóstico breve con estructura actual, funcionalidades existentes, problemas y cambios recomendados. No rediseñar ni migrar todavía.

**Criterio de aceptación:** se entiende cómo arranca el proyecto, dónde vive el estado y qué partes del prompt original están implementadas o faltan.

### Fase 1 — Estabilizar el frontend y el flujo mock

**Objetivo:** conseguir que la experiencia completa funcione con datos mock antes de integrar MongoDB.

Tareas:

- [x] Mantener las rutas `/`, `/hub`, `/customer`, `/pos`, `/driver` y `/erp`.
- [x] Consolidar el estado global en un único store.
- [x] Centralizar datos seed, estados, transiciones, etiquetas y colores.
- [x] Garantizar persistencia del modo demo en localStorage.
- [x] Implementar Reset para recuperar el seed inicial.
- [x] Verificar que Customer crea pedidos visibles inmediatamente en POS, Hub y ERP.
- [x] Verificar que las transiciones desde POS se reflejan en Hub, Driver y ERP sin recargar.
- [x] Verificar filtros y acciones del Driver.
- [x] Verificar tabla administrativa y timeline de auditoría.
- [x] Verificar autoplay: start/stop, intervalos, resaltado del módulo y respeto de las transiciones.
- [x] Adaptar el Hub a tabs en móvil y paneles simultáneos en desktop.
- [x] Añadir estados de carga, vacío y error donde correspondan.

**Criterio de aceptación:** todo el flujo de demo funciona en una sola sesión de la SPA, se conserva al recargar y Reset devuelve exactamente los datos iniciales.

### Fase 2 — Definir y probar el dominio MERN

**Objetivo:** dejar las reglas y entidades preparadas para que la API no duplique lógica improvisada.

Tareas:

- [x] Definir entidades: Restaurant, Product, Driver, Order y OrderEvent.
- [x] Definir los campos y relaciones mínimos de cada entidad.
- [x] Mantener los productos de un pedido como snapshot del nombre y precio al momento de la compra.
- [x] Definir la máquina de estados y sus transiciones permitidas.
- [x] Definir la regla de asignación de conductor y entrega.
- [x] Definir qué eventos se registran en cada operación válida.
- [x] Definir formato de importes y fechas.
- [x] Crear pruebas unitarias para transiciones, totales y eventos.

**Criterio de aceptación:** las reglas de dominio están documentadas y cubiertas por pruebas independientes de los componentes React.

### Fase 3 — Crear el backend Express y MongoDB

**Objetivo:** montar una API pequeña, organizada y comprobable.

Tareas:

- [x] Crear o completar el servidor Express sin alterar innecesariamente el frontend.
- [x] Configurar conexión MongoDB mediante variables de entorno.
- [x] Crear `.env.example` con nombres de variables, sin valores secretos.
- [x] Añadir middleware de errores y manejo de rutas inexistentes.
- [x] Crear modelos Mongoose para Restaurant, Product, Driver, Order y OrderEvent.
- [x] Añadir validaciones e índices necesarios.
- [x] Implementar seed idempotente para la demo.
- [x] Crear endpoint de health check.
- [x] Documentar comandos reales de desarrollo y seed según los scripts implementados.

**Criterio de aceptación:** el servidor arranca, se conecta a MongoDB y el seed se puede ejecutar varias veces sin duplicar los datos demo.

### Fase 4 — Implementar API REST y reglas de negocio

**Objetivo:** centralizar la persistencia y validación de operaciones en el backend.

Endpoints orientativos (ajustar nombres a las convenciones existentes):

| Método | Ruta | Uso |
|---|---|---|
| `GET` | `/api/health` | Verificar servidor |
| `GET` | `/api/restaurants` | Consultar restaurante/sucursal |
| `GET` | `/api/products` | Consultar catálogo |
| `GET` | `/api/drivers` | Consultar repartidores |
| `GET` | `/api/orders` | Consultar pedidos, con filtros simples si hacen falta |
| `POST` | `/api/orders` | Crear pedido |
| `PATCH` | `/api/orders/:code/transition` | Ejecutar una transición válida |
| `PATCH` | `/api/orders/:code/dispatch` | Asignar driver y despachar pedido listo |
| `PATCH` | `/api/orders/:code/payment` | Cobrar un pedido entregado |
| `GET` | `/api/events` | Consultar auditoría |

Tareas:

- [x] Mantener controladores delgados y lógica de negocio en servicios.
- [x] Validar entradas y comprobar que los recursos existan.
- [x] Rechazar transiciones inválidas con un error de conflicto comprensible.
- [x] Comprobar que el driver asignado sea válido y esté activo.
- [x] Comprobar que solo el driver asignado pueda completar la entrega.
- [x] Guardar cambios del pedido y su evento de auditoría de forma consistente.
- [x] Generar `traceId` para cada operación relevante.
- [x] Evitar endpoints que permitan al cliente escribir cualquier estado sin validación.
- [x] Probar los casos válidos, inválidos y de recursos inexistentes.

**Criterio de aceptación:** la API hace cumplir la máquina de estados aunque se invoque sin pasar por la interfaz.

### Fase 5 — Conectar React con Express/MongoDB

**Objetivo:** reemplazar la fuente mock por la API sin rehacer la interfaz.

Tareas:

- [ ] Crear una capa `services` para las llamadas HTTP.
- [ ] Configurar URL base mediante variable de entorno del frontend.
- [ ] Crear un adaptador para que los componentes sigan consumiendo el store global.
- [ ] Cargar catálogo, drivers y pedidos desde la API.
- [ ] Enviar creación de pedidos y acciones POS/Driver al backend.
- [ ] Actualizar el store con las respuestas confirmadas por la API.
- [ ] Manejar errores de red, validación y conflictos con toasts.
- [ ] Evitar que localStorage sobrescriba la información del backend.
- [ ] Mantener el modo demo/reset de forma controlada para desarrollo.
- [ ] Comprobar que los seis módulos muestran los mismos datos persistidos.

**Criterio de aceptación:** crear y avanzar un pedido persiste en MongoDB y se refleja en todos los módulos del frontend sin recargar la SPA.

### Fase 6 — Verificación integral y preparación de demo

**Objetivo:** comprobar el sistema de extremo a extremo.

Tareas:

- [ ] Recorrer el flujo completo desde Customer hasta Driver.
- [ ] Probar cancelación desde `created` y `confirmed`.
- [ ] Intentar transiciones inválidas y comprobar que no alteran datos.
- [ ] Verificar independencia entre `operationalStatus` y `posStatus`.
- [ ] Verificar eventos y `traceId` en ERP.
- [ ] Verificar Reset y seed en entorno demo.
- [ ] Probar las rutas en desktop y móvil.
- [ ] Ejecutar lint, tests y build.
- [ ] Documentar instalación, variables de entorno y comandos de ejecución.
- [ ] Registrar limitaciones conocidas sin ocultarlas.

**Criterio de aceptación:** la demo es reproducible desde una instalación limpia siguiendo el README y los flujos principales pasan las pruebas.

## 5. Datos iniciales sugeridos

Los datos definitivos deben centralizarse en un archivo seed, no repartirse entre componentes.

### Restaurante

- `restaurantId`: `rest_01`
- Nombre: `La Milpa` (restaurante mexicano mock).
- Sucursal: `Roma Norte`, `CDMX`.

### Driver

- `driverId`: `driver_01`
- Nombre: `Luis`
- Estado: activo.

### Catálogo

12 productos distribuidos entre:

- Entradas.
- Platos fuertes.
- Bebidas.
- Postres.
- Para llevar.

Cada producto incluye identificador, nombre, descripción breve, categoría, precio, imagen mock estable y disponibilidad.

### Pedidos

4 pedidos demo con estados variados:

- Uno `created`.
- Uno `confirmed`.
- Uno `ready`.
- Uno `out_for_delivery`.

El Driver se asigna en el seed a los pedidos `confirmed`, `ready` y `out_for_delivery` para poder probar incidencias, salida y entrega en la vista Driver. Todos nacen con `posStatus: draft`. Los eventos iniciales incluyen `from`/`to`, `actor`, `módulo` y `traceId`. Los IDs y datos son claramente ficticios.

## 6. Contrato funcional mínimo de pantallas

### Landing `/`

- Hero: “Sistema operativo para restaurantes con delivery”.
- Subtítulo que presente Menu, POS y Driver.
- Arquitectura visual: App Cliente, POS/Operación, Driver App, Gateway mock y Odoo ERP mock.
- Beneficios: multi-sucursal, trazabilidad, roles y bajo costo operativo.

### Hub `/hub`

- Desktop: tres paneles simultáneos, Cliente/Menu, POS y Driver.
- Mobile: tabs para cambiar de panel.
- Barra superior con nombre del restaurante y navegación a Customer, POS, Driver y ERP.
- Timeline: Pedido creado, Confirmado, Preparando, Listo, En ruta, Entregado y Cerrado.
- Reflejar cambios del store de forma inmediata.

### Customer `/customer`

- Categorías: Entradas, Platos fuertes, Bebidas, Postres y Para llevar.
- Cards de producto con imagen mock, nombre, precio y acción Agregar.
- Carrito con items, subtotal, total y datos de cliente: nombre, teléfono y dirección.
- Crear pedido con estado operativo inicial `created` y POS `draft`.
- Confirmación visible al crear.

### POS `/pos`

- Columnas: Nuevos, Preparando, Listos para entregar y Cerrados.
- Tarjetas con ID, cliente, sucursal, items, total y hora.
- Acciones: Confirmar, Preparar, Marcar listo y Asignar rider.
- Selector de repartidor.
- No permitir acciones que no correspondan al estado actual.

### Driver `/driver`

- Lista del driver activo (`driver_01`, Luis).
- Filtros: Pendientes, En ruta y Completados.
- Mostrar cliente, teléfono, dirección, total y sucursal.
- Acciones: Marcar salida cuando corresponda, Marcar entregado y Reportar incidencia desde `created`/`confirmed`.
- Badges de estado con etiquetas y colores centralizados.

### ERP `/erp`

- Tabla: `order_id`, `restaurant_id`, `customer_name`, `total`, `status_operativo`, `status_pos`, `driver` y `updated_at`.
- Auditoría con timestamp y `trace_id`.
- Mostrar claramente la separación entre estado operativo y estado POS.

## 7. Riesgos y puntos que requieren cuidado

1. **Código de Lovable desconocido:** el plan debe ajustarse después de inspeccionar el repositorio; no asumir que usa Vite, Zustand o React Router hasta comprobarlo.
2. **Doble fuente de verdad:** al activar la API, MongoDB debe ser la fuente de verdad; localStorage no puede competir con ella.
3. **Estados inconsistentes:** las transiciones deben validarse en Express y reflejarse en el frontend desde una única configuración de dominio.
4. **Asignación y salida duplicadas:** POS y Driver pueden iniciar el despacho. Ambas acciones deben compartir la misma regla y no duplicar eventos ni transiciones.
5. **Estado de caja distinto del delivery:** no derivar `paid` de `delivered`, ni sobrescribir un pago por una cancelación operativa sin una regla aprobada.
6. **Autoplay:** debe operar solo sobre pedidos de demo y detenerse al desactivarse o al desmontar la vista; evitar múltiples intervalos.
7. **Reset:** en modo API no debe truncar o borrar toda la base de datos.

## 8. Orden recomendado de trabajo en OpenCode

Usa este orden de prompts/tareas para que OpenCode no intente modificar demasiadas cosas a la vez:

1. “Lee `AGENTS.md` e `IMPLEMENTATION_PLAN.md`. Ejecuta únicamente la Fase 0. No modifiques código todavía; inspecciona el proyecto y entrega el diagnóstico”.
2. Revisa el diagnóstico y aprueba el enfoque.
3. “Implementa únicamente la Fase 1. Conserva el diseño actual y trabaja sobre el modo mock. Ejecuta las pruebas y actualiza el plan”.
4. “Implementa la Fase 2 con reglas de dominio y pruebas, sin integrar MongoDB todavía”.
5. “Implementa la Fase 3: backend Express y conexión MongoDB, seed idempotente y health check”.
6. “Implementa la Fase 4: API y validaciones de negocio”.
7. “Implementa la Fase 5: conecta la UI existente con la API mediante services y el store global”.
8. “Ejecuta la Fase 6, corrige los problemas y documenta cómo correr el proyecto”.

No avances automáticamente a la siguiente fase si la fase actual tiene fallos importantes o decisiones pendientes.

## 9. Estado del plan

- [x] Fase 0 — Auditoría del proyecto Lovable.
- [x] Fase 1 — Estabilizar frontend y flujo mock.
- [x] Fase 2 — Definir y probar dominio MERN.
- [x] Fase 3 — Backend Express y MongoDB.
- [x] Fase 4 — API REST y reglas de negocio.
- [ ] Fase 5 — Integración React con API.
- [ ] Fase 6 — Verificación integral y demo.

**Estado real:** Fases 0, 1, 2, 3 y 4 completadas. El frontend (Puerto 8080, SSR con TanStack Start) sigue en modo mock. El backend (Puerto 8000, Express 5 + Mongoose) tiene los cinco modelos Mongoose, seed idempotente (1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos), `npm run seed`, `GET /api/health` y la API REST de negocio: catálogo de solo lectura, creación y consulta de pedidos, transiciones, despacho, cobro y auditoría, con validación de payloads, `traceId` por petición, compare-and-set y compensación pedido + evento. `npm test` cubre dominio, modelos, seed, servicios y controladores con 216 pruebas de `node --test`, sin MongoDB ni red. La carga de datos desde la API y los estados de carga/error de red corresponden a la Fase 5; este documento sigue siendo una hoja de ruta y no implica que las fases 5–6 estén implementadas.
