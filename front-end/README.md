# Pixel-Perfect Replica

Implement exactly the screenshot and nothing else

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/368ec45a-a097-457c-a1a8-caa12b41f24a).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Modos de datos

El store global (`src/components/delivery/store.tsx`) puede leer de dos fuentes. La API es el modo por defecto; el demo con `localStorage` queda detrás de un flag explícito.

| Modo | Cómo se activa | Fuente de verdad | Persistencia |
|---|---|---|---|
| **API** | Sin variable (runtime normal) o `VITE_DATA_SOURCE=api` | Express + MongoDB (`back-end/`) | MongoDB; el carrito vive en memoria |
| **Mock / demo** | `VITE_DATA_SOURCE=mock` (o tests con `MODE=test`) | Seed de `src/lib/delivery-model.ts` | `localStorage`, clave `deliveryos-demo-v2` |

En modo API no se escribe ni se lee `deliveryos-demo-v2`, no se muestran Reset ni Autoplay y el pedido guarda el snapshot de nombre/precio que devuelve el backend.

### Variables de entorno

Se leen en build/dev desde `import.meta.env`. Crea `front-end/.env.local` (ignorado por git) a partir de `.env.example`:

| Variable | Por defecto | Uso |
|---|---|---|
| `VITE_DATA_SOURCE` | `api` fuera de tests, `mock` en tests | `api` o `mock` |
| `VITE_API_URL` | `http://localhost:8000` | URL base de Express, sin barra final |

Para volver al demo:

```sh
# front-end/.env.local
VITE_DATA_SOURCE=mock
```

### Orden de arranque

1. MongoDB escuchando en `mongodb://localhost:27017`.
2. `cd back-end && npm run seed` (idempotente; crea 1 restaurante, 12 productos, 1 driver, 4 pedidos y 4 eventos).
3. `cd back-end && npm run dev` → `http://localhost:8000`.
4. `cd front-end && npm run dev` → `http://localhost:8080`.

El frontend fija el puerto 8080 y el backend permite ese origen mediante `CLIENT_ORIGIN`. La píldora del topbar muestra `Conectando…`, `API en línea` o `Sin conexión`; **Reintentar** recarga catálogo, drivers, pedidos y eventos sin recargar la SPA. Recuperar el foco de la ventana también resincroniza pedidos y eventos (sin polling).

### Verificación rápida

```sh
cd front-end
npm test        # modelo, adaptadores, servicios y store mock + API
npm run lint
npx tsc --noEmit
npm run build

cd ../back-end
npm test        # dominio, modelos, seed, servicios y controladores
```

En modo API, DevTools → Application no debe mostrar `deliveryos-demo-v2`. En modo mock, el seed, Reset, Autoplay y `localStorage` siguen funcionando como antes.

