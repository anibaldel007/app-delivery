# DeliveryOS — Implementation Plan

## 1. Objetivo de este plan

Este documento organiza **únicamente el trabajo nuevo pendiente** para DeliveryOS: autenticación de administrador y repartidor, autorización por roles, plantilla administrativa y gestión de platos/productos y repartidores.

La auditoría inicial del proyecto, la estabilización de la aplicación existente y la conexión base entre React, Express y MongoDB ya forman parte del trabajo realizado. **No deben repetirse ni reconstruirse como fases nuevas.** El objetivo es ampliar la aplicación actual, reutilizando su código, arquitectura, conexión a la API y reglas de negocio.

La **Fase 7 — Verificación integral y preparación de demo** se mantiene como la última fase, tal como se solicita.

## 2. Estado de partida: trabajo ya realizado

Los siguientes elementos se consideran parte de la base existente y no son objetivos de reimplementación de este plan:

- [x] Auditoría del proyecto generado con Lovable.
- [x] Revisión y estabilización de la aplicación y su flujo principal existente.
- [x] Configuración de la arquitectura MERN utilizada por el proyecto.
- [x] Conexión base de React con Express y MongoDB.
- [x] Flujo principal de DeliveryOS existente: Customer, POS, Driver, Hub y ERP, según el estado actual del repositorio.

**Instrucción para OpenCode:** antes de cada cambio, inspecciona el código actual y reutiliza los modelos, servicios, rutas, middlewares, conexión a MongoDB, store y componentes que ya existan. No vuelvas a crear la conexión React–Express–MongoDB, no repitas la auditoría general ni reemplaces módulos funcionales. Si una funcionalidad ya está implementada, verifícala y márcala como existente; trabaja solo en las piezas que falten para completar el nuevo alcance.

## 3. Alcance nuevo

### Incluido

1. Login independiente para administrador y repartidor.
2. Autenticación real usando el backend MERN existente.
3. Autorización por roles aplicada en Express, no solo en la interfaz.
4. Plantilla administrativa reutilizable (Admin Layout).
5. Dashboard de administración.
6. Gestión CRUD de platos/productos.
7. Gestión CRUD de repartidores y sus cuentas de acceso.
8. Portal de driver protegido, limitado a los pedidos asignados al repartidor autenticado.
9. Integración de las pantallas nuevas con la API y los datos existentes.
10. Verificación integral al final.

### Fuera de alcance por ahora

- Login o registro de clientes.
- Registro público de administradores o repartidores.
- Pagos en línea, WhatsApp, mapas/GPS, geolocalización o integraciones externas.
- Supabase.
- WebSockets o sincronización multiusuario en tiempo real, salvo que ya exista y sea necesaria para conservar el comportamiento actual.
- Microservicios, colas o despliegue con Kubernetes.
- Reconstruir el frontend o el backend desde cero.
- Cambiar el flujo de pedidos ya implementado sin una necesidad demostrada.

## 4. Decisiones funcionales y de permisos

### 4.1 Roles

Se utilizarán dos roles:

- `admin`: administrador del restaurante, con acceso a la administración y a todos los módulos operativos existentes.
- `driver`: repartidor, con acceso únicamente a su portal y a los pedidos que tiene asignados.

No se permitirá que un usuario cambie su propio rol desde el frontend ni que se registre como administrador.

### 4.2 Matriz de acceso

| Recurso | Público/cliente | Admin | Driver |
|---|---:|---:|---:|
| Landing `/` | Sí | Sí | Sí |
| Menú y checkout `/customer` | Sí | Sí | Sí, vista pública |
| Login `/admin/login` | No | Sí | No |
| Panel `/admin/*` | No | Sí | No |
| Hub `/hub` | No | Sí | No |
| POS `/pos` | No | Sí | No |
| ERP `/erp` | No | Sí | No |
| Portal `/driver` | No | No | Sí, solo sus pedidos |
| Crear/editar/desactivar platos | No | Sí | No |
| Crear/editar/desactivar repartidores y cuentas | No | Sí | No |
| Consultar todos los pedidos | No | Sí | No |
| Actualizar entrega | No | Sí, respetando reglas de negocio | Sí, solo sus pedidos y acciones permitidas |

Los guards del frontend mejoran la experiencia de usuario, pero **la autorización real debe comprobarse en cada endpoint protegido de Express**.

### 4.3 Reglas que deben conservarse

- Mantener la máquina de estados de pedidos existente. No crear una segunda implementación ni permitir saltos o retrocesos.
- Mantener separados el estado operativo del pedido y el estado POS/contable.
- El administrador tiene privilegios administrativos completos sobre los recursos del restaurante, pero las operaciones de pedidos deben seguir las reglas de transición y quedar auditadas.
- Un driver solo puede consultar pedidos cuyo `driverId` esté relacionado con su perfil y solo puede ejecutar las acciones de entrega autorizadas.
- Desactivar un producto o driver no debe borrar físicamente su historial ni modificar pedidos anteriores.
- Las credenciales nunca se almacenan en texto plano ni en `localStorage`.
- No duplicar modelos, endpoints, servicios o conexiones que ya existan: ampliar los actuales.

## 5. Fases pendientes

Las fases siguientes describen el trabajo nuevo. Se deben abordar una por una, sin rehacer las tareas que aparecen como completadas en la sección 2.

### Fase 1 — Revisar el dominio existente y preparar roles/permisos

**Objetivo:** adaptar los modelos y reglas actuales para soportar los roles `admin` y `driver`, sin reconstruir la conexión ni las entidades existentes.

Tareas:

- [ ] Revisar los modelos, colecciones, rutas, servicios y middlewares que ya existen para usuarios, repartidores, productos y pedidos.
- [ ] Identificar qué campos y relaciones ya están implementados y cuáles faltan para soportar autenticación y permisos.
- [ ] Definir o ajustar el modelo de usuario para identificar de forma inequívoca el rol `admin` o `driver`.
- [ ] Relacionar cada perfil de repartidor con una cuenta de usuario, evitando duplicar datos de autenticación en el perfil Driver.
- [ ] Definir una matriz de permisos en backend para las operaciones de administrador y repartidor.
- [ ] Reutilizar los modelos y servicios existentes; crear solo los campos, índices o relaciones que falten.
- [ ] Mantener los identificadores y estados técnicos que utiliza actualmente la aplicación. No renombrar campos existentes sin una migración y justificación.
- [ ] Definir cómo se crea de forma segura la primera cuenta de administrador mediante seed/configuración privada.

**Criterio de aceptación:** el dominio existente permite distinguir usuarios administradores y repartidores y relacionar un driver con su cuenta. Los cambios necesarios están identificados y no se han duplicado entidades existentes.

### Fase 2 — Implementar autenticación y autorización en el backend

**Objetivo:** permitir el inicio y cierre de sesión de ambos roles con verificación real en Express.

Tareas:

- [ ] Revisar y reutilizar el sistema de autenticación existente, si ya hay partes implementadas.
- [ ] Implementar o completar login con credenciales para administradores y repartidores.
- [ ] Implementar o completar consulta de sesión actual (`me`) y logout.
- [ ] Guardar contraseñas mediante hash seguro; nunca almacenar ni registrar contraseñas en texto plano.
- [ ] Utilizar una sesión segura, preferentemente mediante cookie `HttpOnly`, con configuración adecuada de `Secure`, `SameSite`, CORS con credenciales y protección CSRF según el despliegue.
- [ ] Crear o completar middleware de autenticación y autorización por rol.
- [ ] Restringir las rutas administrativas al rol `admin`.
- [ ] Restringir las rutas de entregas al rol `driver` y comprobar la relación entre usuario y perfil Driver.
- [ ] Responder con `401` cuando no exista una sesión válida y `403` cuando el usuario autenticado no tenga permisos.
- [ ] Añadir validación de credenciales y limitación razonable de intentos de login.
- [ ] Crear o adaptar un seed idempotente para una cuenta admin inicial mediante variables de entorno; no incluir credenciales reales en el repositorio.
- [ ] No implementar registro público de usuarios.
- [ ] Añadir pruebas de autenticación y autorización para casos permitidos y denegados.

**Criterio de aceptación:** admin y driver pueden autenticarse; las sesiones pueden consultarse y cerrarse; los endpoints protegidos rechazan accesos sin sesión o con rol incorrecto.

### Fase 3 — Crear login y protección de rutas en React

**Objetivo:** incorporar las pantallas de acceso y conectar el estado de sesión del frontend con la autenticación real.

Tareas:

- [ ] Crear `/admin/login` con formulario de email/usuario y contraseña.
- [ ] Crear `/driver/login` con formulario sencillo y optimizado para móvil.
- [ ] Reutilizar componentes y validaciones visuales cuando sea conveniente, manteniendo la identidad de cada portal.
- [ ] Conectar ambos formularios con el endpoint de login existente.
- [ ] Recuperar el usuario y rol de la sesión al cargar o refrescar la aplicación.
- [ ] Implementar protección de rutas según rol: admin en `/admin/*`, `/hub`, `/pos` y `/erp`; driver únicamente en `/driver`.
- [ ] Mantener públicas `/`, `/customer` y la creación de pedidos como checkout invitado.
- [ ] Redirigir al admin autenticado al dashboard y al driver autenticado a su portal.
- [ ] Si un usuario intenta entrar por el login del rol equivocado, mostrar un mensaje claro y no conceder permisos.
- [ ] Implementar logout y limpiar el estado de sesión del frontend.
- [ ] No guardar contraseñas ni tokens de sesión en `localStorage`; utilizar el mecanismo de sesión seguro del backend.
- [ ] Manejar estados de carga, credenciales incorrectas, sesión expirada y errores de red con mensajes/toasts coherentes.

**Criterio de aceptación:** las dos pantallas de login funcionan contra el backend; las rutas privadas redirigen o deniegan acceso según el rol y las rutas públicas continúan funcionando.

### Fase 4 — Crear la plantilla administrativa y el dashboard

**Objetivo:** proporcionar una estructura administrativa propia, consistente y reutilizable para todos los módulos de administración.

Tareas:

- [ ] Crear `/admin` como redirección a `/admin/dashboard` para usuarios administradores autenticados.
- [ ] Crear un `AdminLayout` reutilizable para todas las páginas `/admin/*`.
- [ ] Incluir sidebar con identidad del restaurante y navegación a Dashboard, Pedidos, Platos/Productos y Repartidores.
- [ ] Incluir topbar con título o breadcrumb, usuario autenticado, indicador del rol Admin y acción de cerrar sesión.
- [ ] Incluir área principal para renderizar el contenido de cada sección.
- [ ] En móvil, convertir el sidebar en drawer o menú accesible y adaptable.
- [ ] Reutilizar componentes UI existentes para tablas, formularios, diálogos, confirmaciones, badges, toasts y estados de carga/vacío/error.
- [ ] Crear `/admin/dashboard` con indicadores basados en datos reales disponibles: pedidos del día, pedidos pendientes, pedidos en ruta, ventas registradas y cantidad de productos/repartidores activos.
- [ ] Indicar de forma clara cualquier dato que todavía sea mock o no esté disponible en la API.
- [ ] Crear `/admin/orders` como acceso administrativo a la vista global de pedidos, reutilizando la lógica y componentes actuales en lugar de duplicarlos.
- [ ] Incluir acceso desde el menú Admin a Hub, POS y ERP, si esos módulos ya están implementados.

**Criterio de aceptación:** el administrador accede a un panel con plantilla consistente y responsive; puede navegar entre las secciones administrativas y los módulos existentes sin duplicar su implementación.

### Fase 5 — Implementar gestión de platos/productos

**Objetivo:** permitir que el administrador gestione el catálogo desde el panel y que los cambios se reflejen en el menú del cliente.

Tareas:

- [ ] Revisar y reutilizar el modelo, servicio y endpoints actuales de productos.
- [ ] Implementar o completar `/admin/products`.
- [ ] Mostrar listado de productos con búsqueda y filtros por categoría y disponibilidad.
- [ ] Implementar creación de platos/productos.
- [ ] Implementar edición de platos/productos.
- [ ] Implementar activación/desactivación o cambio de disponibilidad.
- [ ] Incluir los campos necesarios: nombre, descripción, categoría, precio en Bs, imagen (URL o mecanismo ya disponible) y disponibilidad.
- [ ] Mantener las categorías del proyecto: Entradas, Platos fuertes, Bebidas, Postres y Para llevar, permitiendo adaptar el catálogo sin cambiar la estructura innecesariamente.
- [ ] Validar campos requeridos y precios válidos en frontend y backend.
- [ ] Restringir todas las operaciones de escritura al rol `admin` en Express.
- [ ] Hacer que Customer consulte y muestre los productos activos; los productos desactivados no deben estar disponibles para pedidos nuevos.
- [ ] Conservar snapshots de nombre y precio en pedidos existentes; editar un producto no debe cambiar pedidos históricos.
- [ ] Registrar eventos de auditoría para creación, edición y desactivación de productos, sin guardar información sensible.

**Criterio de aceptación:** el administrador puede crear, consultar, editar y desactivar productos desde el panel; los cambios se guardan en MongoDB y se reflejan en el catálogo del cliente sin alterar pedidos anteriores.

### Fase 6 — Implementar gestión de repartidores y completar el portal Driver

**Objetivo:** permitir que el administrador gestione conductores y cuentas de acceso, mientras cada repartidor opera únicamente sus entregas asignadas.

Tareas:

- [ ] Revisar y reutilizar los modelos, servicios y endpoints de drivers/pedidos ya existentes.
- [ ] Implementar o completar `/admin/drivers` con listado, búsqueda y filtros por estado.
- [ ] Permitir crear un perfil de repartidor y su cuenta de acceso asociada en una operación consistente.
- [ ] Solicitar los datos de perfil necesarios y las credenciales iniciales o mecanismo seguro de establecimiento de contraseña.
- [ ] Permitir editar los datos del repartidor.
- [ ] Permitir activar/desactivar repartidores; no borrar físicamente perfiles asociados a pedidos históricos.
- [ ] Impedir nuevas asignaciones a repartidores inactivos.
- [ ] Restringir la consulta y edición de perfiles/cuentas al rol `admin`.
- [ ] Completar `/driver/login` y `/driver` para identificar al repartidor autenticado, sin seleccionar manualmente un driver demo cuando exista sesión real.
- [ ] Mostrar en el portal Driver únicamente los pedidos asignados al perfil del usuario autenticado.
- [ ] Mantener los filtros de pedidos pendientes, en ruta y completados, de acuerdo con los estados reales existentes.
- [ ] Permitir únicamente las acciones de entrega autorizadas para el pedido asignado, respetando la máquina de estados actual.
- [ ] No permitir que un driver cambie la asignación, consulte pedidos de otro driver ni ejecute operaciones administrativas.
- [ ] Mantener los cambios y eventos de entrega en el historial existente de pedidos.
- [ ] Registrar auditoría de creación, edición y desactivación de drivers, sin almacenar contraseñas ni tokens.

**Criterio de aceptación:** el administrador puede crear y mantener repartidores y sus cuentas; un repartidor puede iniciar sesión, ver únicamente sus pedidos y completar las acciones autorizadas. La desactivación impide nuevos accesos/asignaciones sin borrar el historial.

## 6. Fase 7 — Verificación integral y preparación de demo

**Esta fase se mantiene al final y solo comienza cuando las fases 1 a 6 estén completadas.**

**Objetivo:** validar el sistema completo, sus permisos, los módulos existentes y las nuevas funciones administrativas antes de preparar la demostración.

Tareas:

- [ ] Verificar que las funciones existentes de Customer, POS, Hub, Driver y ERP continúan funcionando después de los cambios.
- [ ] Probar login válido e inválido de admin y driver.
- [ ] Probar logout, recuperación de sesión y sesión expirada.
- [ ] Verificar que las rutas admin están bloqueadas para clientes y drivers.
- [ ] Verificar que el driver no puede consultar ni modificar pedidos de otro repartidor, incluso llamando directamente a la API.
- [ ] Verificar que las operaciones administrativas devuelven `403` para el rol driver.
- [ ] Probar creación, edición y desactivación de platos/productos.
- [ ] Verificar que Customer solo permita comprar productos activos y que los pedidos históricos mantengan su snapshot.
- [ ] Probar creación de driver y cuenta asociada, edición y desactivación.
- [ ] Verificar que un driver inactivo no pueda iniciar sesión ni recibir nuevas asignaciones.
- [ ] Recorrer el ciclo completo de pedido con los roles correspondientes.
- [ ] Verificar que las transiciones inválidas no alteren el pedido ni creen eventos exitosos.
- [ ] Verificar que las operaciones administrativas y de entrega dejan auditoría adecuada.
- [ ] Comprobar que no se registran contraseñas, cookies ni tokens en logs o eventos.
- [ ] Probar interfaz desktop y móvil, incluidos los formularios de login y el Admin Layout.
- [ ] Ejecutar las pruebas existentes y añadir/ejecutar las pruebas de frontend y backend necesarias.
- [ ] Ejecutar lint, typecheck y build según los scripts reales de cada aplicación.
- [ ] Actualizar README y documentación solo para los cambios realmente implementados.
- [ ] Documentar variables de entorno necesarias sin incluir secretos.
- [ ] Preparar cuentas y datos de demostración seguros, evitando credenciales incrustadas en el repositorio.
- [ ] Registrar limitaciones conocidas y resultados de verificación.

**Criterio de aceptación:** los flujos existentes y las nuevas funciones de autenticación/administración pasan las pruebas; las autorizaciones se aplican en backend; la demo puede reproducirse siguiendo la documentación actualizada.

## 7. Datos y reglas para mantener

Los datos iniciales y las reglas de negocio existentes deben conservarse. Antes de modificar seeds, nombres de campos o estados, comprobar el código actual.

- Mantener el restaurante, catálogo, driver y pedidos demo actuales salvo que se solicite expresamente cambiarlos.
- Mantener los campos de estado realmente utilizados por el proyecto. No introducir nombres alternativos como `operationalStatus` si el campo actual es `status`.
- Mantener separado el estado operativo del estado POS.
- Mantener snapshots de productos en pedidos históricos.
- No usar datos demo como credenciales reales.
- No ejecutar resets destructivos en MongoDB para restaurar datos de demostración.

## 8. Forma de trabajo en OpenCode

- Leer `AGENTS.md` antes de realizar cambios.
- No ejecutar nuevamente la auditoría inicial ni la configuración de conexión MERN.
- Antes de cada fase, revisar el estado real del código y localizar qué elementos ya existen.
- Presentar un breve plan de cambios para la fase solicitada antes de modificar archivos.
- Trabajar en cambios pequeños y coherentes; no intentar implementar todas las fases en un solo prompt.
- Reutilizar componentes, modelos, servicios, middlewares y endpoints existentes siempre que sea posible.
- No duplicar reglas de negocio entre frontend y backend; Express debe hacer cumplir la autorización y las reglas críticas.
- Ejecutar comprobaciones relevantes después de cada fase y corregir regresiones antes de avanzar.
- Marcar tareas como completadas únicamente cuando estén implementadas y verificadas en el repositorio.
- Si una fase ya está completa, documentar brevemente la evidencia y continuar con la siguiente pendiente, sin reimplementarla.

## 9. Estado del plan

### Base completada (no repetir)

- [x] Auditoría del proyecto Lovable.
- [x] Estabilización de la aplicación y del flujo principal existente.
- [x] Configuración MERN utilizada actualmente.
- [x] Conexión base React–Express–MongoDB.

### Trabajo nuevo pendiente

- [ ] Fase 1 — Revisar el dominio existente y preparar roles/permisos.
- [ ] Fase 2 — Implementar autenticación y autorización en el backend.
- [ ] Fase 3 — Crear login y protección de rutas en React.
- [ ] Fase 4 — Crear la plantilla administrativa y el dashboard.
- [ ] Fase 5 — Implementar gestión de platos/productos.
- [ ] Fase 6 — Implementar gestión de repartidores y completar el portal Driver.
- [ ] **Fase 7 — Verificación integral y preparación de demo.**

**Nota de estado:** las tareas de la base completada se han marcado según lo indicado por el usuario. OpenCode debe verificar el código actual y no repetirlas. Las fases nuevas se mantienen pendientes hasta que cada una se implemente y compruebe.
