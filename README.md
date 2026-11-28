# Inkrp

Plataforma social personalizable y autoalojada.

## Funcionalidades

- **Autenticación:** registro e inicio de sesión con email o usuario, contraseñas hasheadas con bcrypt, sesión JWT en cookie HttpOnly de 7 días y cierre de sesión.
- **Espacio personal:** editor en `/space/edit` con 15 tipos de bloque reordenables, diseños de una, dos o tres columnas o lienzo libre, identidad, privacidad, tema, fondos (color, degradado, imagen o GIF), encuadre de avatar/portada/bloques, intereses predefinidos y personalizados.
- **Perfil público:** `/profile/:username`, libro de visitas y bloques multimedia. Las imágenes se suben a la API (JPEG, PNG, WebP o GIF de hasta 8 MB) y se sirven desde el volumen Docker.
- **Descubrimiento:** Home y Explorar con búsqueda, filtros por intereses, orden por recientes/seguidores/compatibilidad/aleatorio, paginación y recomendaciones por intereses compartidos.
- **Interacción social:** seguir y dejar de seguir, listas paginadas de seguidores y siguiendo, publicaciones propias, feed de cuentas seguidas, comentarios y libro de visitas.
- **Operación y seguridad:** Docker Compose (PostgreSQL + API + web con Nginx), migraciones Prisma, healthcheck con PostgreSQL, Helmet/CSP, CORS de origen exacto, límites de peticiones y validación de URLs, colores CSS y tamaños de configuración.
- **Aún no implementado:** `/discover`, `/messages` y `/settings` son pantallas de marcador de posición; `/communities` usa datos de ejemplo sin backend. No hay mensajería real, comunidades persistentes ni tiempo real (socket.io se inicializa pero no registra eventos). Los bloques `HeaderBlock`, `DividerBlock` y `CardBlock` ya se pueden añadir desde el editor, pero el renderizador público todavía no los muestra.

## Desarrollo local

Requisitos: Node.js 22+, npm 10+ y Docker.

```powershell
npm install
Copy-Item .env.example .env
Copy-Item apps/api/.env.example apps/api/.env
docker compose up -d postgres
npm run db:generate
npm run db:migrate
npm test
npm run dev
```

- Frontend: http://localhost:5173
- API: http://localhost:4000
- Health/readiness check (incluye PostgreSQL): http://localhost:4000/api/health

Antes de usarlo fuera de desarrollo, reemplaza `JWT_SECRET` en ambos archivos `.env` por una clave aleatoria de al menos 32 caracteres. Puedes generar una con Node.js:

```powershell
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

`POSTGRES_PASSWORD=inkrp_password` solo es un valor local de desarrollo. Para una instalación nueva, cámbialo en el `.env` raíz y usa la misma contraseña en `apps/api/.env` antes de iniciar PostgreSQL. Si el volumen de PostgreSQL ya existe, cambiar la variable no rota la contraseña almacenada: actualiza también el rol `inkrp` antes de cambiar `DATABASE_URL`.

Para acceder desde otro dispositivo de la red local, utiliza la dirección IP del computador:

```text
http://<ip-del-computador>:5173
```

Si accedes al servidor de desarrollo de Vite mediante un túnel, añade su hostname a `VITE_ALLOWED_HOSTS` en `.env` (separado por comas si hay varios).

## Docker completo

Para el perfil completo, configura `.env` en la raíz y sustituye `JWT_SECRET` y `POSTGRES_PASSWORD` antes de iniciar la base por primera vez. Las migraciones de producción usan `deploy`:

```powershell
docker compose --profile migrate run --build --rm migrate
docker compose --profile full up -d --build
```

La aplicación web se publica en el puerto 5173; PostgreSQL y la API solo enlazan a `127.0.0.1`. Los puertos de host se pueden cambiar con `WEB_PORT`, `API_PORT` y `POSTGRES_PORT`; `WEB_BIND_ADDRESS` permite limitar la web a `127.0.0.1` cuando se usa un túnel.

En el perfil Docker, `COOKIE_SECURE=false` permite usar HTTP en una red local. Para publicar detrás de un proxy HTTPS, configura `COOKIE_SECURE=true` y `CORS_ORIGIN` con el origen exacto del sitio. No expongas PostgreSQL ni uses HTTP en Internet.

### Prueba aislada con Cloudflare Tunnel

Usa un archivo local `.env.friends` con secretos aleatorios y únicos, además de `CORS_ORIGIN`, `COOKIE_SECURE`, `WEB_PORT=5174`, `API_PORT=4001`, `POSTGRES_PORT=5433` y `WEB_BIND_ADDRESS=127.0.0.1`. El archivo está excluido de Git. Los puertos alternativos evitan interferir con el entorno de desarrollo y el nombre del proyecto crea volúmenes separados.

```powershell
docker compose --env-file .env.friends -p inkrp-friends --profile migrate run --build --rm migrate
docker compose --env-file .env.friends -p inkrp-friends --profile full up -d --build
cloudflared tunnel --url http://localhost:5174 --no-autoupdate
```

Configura `CORS_ORIGIN` con el hostname HTTPS que indique Cloudflare y `COOKIE_SECURE=true` antes de iniciar la app. Los Quick Tunnels son temporales; si cambia el hostname, actualiza esas variables y recrea el contenedor `api`. Para detener los servicios sin borrar los datos, usa `docker compose --env-file .env.friends -p inkrp-friends --profile full down` (no agregues `-v` si deseas conservar la base y los archivos).

En esta ruta, Nginx pasa la IP de visitante de `CF-Connecting-IP` al API para que el límite de login se aplique por persona y no a todos los usuarios del túnel como si compartieran una IP.

## Autenticación

La Fase 3 incluye registro, inicio de sesión, sesión mediante cookie HttpOnly y cierre de sesión.

```powershell
Copy-Item apps/api/.env.example apps/api/.env
# Sustituye JWT_SECRET en apps/api/.env por una cadena aleatoria larga.
docker compose up -d postgres
npm run db:migrate
npm run dev
```

Rutas disponibles:

- http://localhost:5173/register
- http://localhost:5173/login
- http://localhost:4000/api/auth/me

## Perfiles personalizables

La Fase 4 incluye:

- Editor del espacio personal en `/space`.
- Bloques modulares configurables y reordenables en diseños de una, dos o tres columnas.
- Vista previa dinámica.
- Perfil público en `/profile/:username`.
- Intereses iniciales y intereses personalizados.
- Persistencia de identidad, privacidad, tema y bloques mediante Prisma.
- Fondos con color, imagen o GIF; encuadre ajustable para avatar, portada y bloques.
- Enlaces a imágenes con o sin `https://`, además de carga de JPEG, PNG, WebP y GIF de hasta 8 MB.

## Descubrimiento

La Fase 5 conecta Home y Explorar con perfiles públicos de PostgreSQL:

- Búsqueda por nombre, usuario, descripción o intereses.
- Filtros por intereses y orden por recientes, seguidores, compatibilidad o aleatorio.
- Paginación de resultados.
- Recomendaciones basadas en intereses compartidos y porcentaje de coincidencia.
- Los perfiles privados no aparecen en los resultados.

Aplica las migraciones antes de probarlo:

```powershell
docker compose up -d postgres
npm run db:migrate
```

## Interacción social

La Fase 6 habilita:

- Seguir y dejar de seguir perfiles públicos.
- Listas paginadas de seguidores y personas seguidas.
- Publicaciones propias y feed de las cuentas que sigues.
- Comentarios en publicaciones, con eliminación por su autor o por el autor de la publicación.
- Libro de visitas en perfiles públicos, con eliminación por quien escribió la entrada o por el dueño del perfil.

Las interacciones requieren iniciar sesión; los perfiles privados no aparecen en feeds ni listas públicas.

## Fase 7: operación y seguridad

- Los errores de API distinguen solicitudes inválidas, conflictos y falta de disponibilidad de PostgreSQL.
- El límite de intentos de login y registro es más estricto que el límite general de API.
- Los enlaces de perfil aceptan solo `http`/`https`; la URL no puede incluir credenciales.
- El servidor de producción exige `JWT_SECRET`, limita la confianza del proxy y no permite CORS comodín con cookies.
- Los bloques de perfil tienen límites de cantidad/tamaño y sus fondos se validan como colores CSS.
- Las imágenes cargadas se guardan en el volumen Docker `inkrp_api_uploads` y se sirven mediante la API.
- `npm test` ejecuta pruebas integradas de validación de URLs, fondos y secretos; `npm run build` valida frontend y API.
- El proyecto no incluye TLS propio; para acceso público usa un proxy HTTPS externo.

## Base de datos

PostgreSQL se almacena en el volumen `inkrp_postgres_data`.

```powershell
cmd /c "docker compose exec -T postgres pg_dump -U inkrp inkrp > backup.sql"
cmd /c "docker compose exec -T postgres psql -U inkrp -d inkrp < backup.sql"
```

`docker compose down` conserva el volumen de datos. No añadas `-v` salvo que quieras borrar la base de datos.
