# ClubYa - Deploy en Render + Supabase + Cloudinary

## 1) Preparar Supabase
1. Crea un proyecto en Supabase.
2. Abre `SQL Editor`.
3. Ejecuta el contenido de `backend/supabase-schema.sql`.
4. En `Project Settings > API` copia:
   - `Project URL` -> `SUPABASE_URL`
   - `service_role` key -> `SUPABASE_SERVICE_ROLE_KEY`

## 2) Preparar Cloudinary
1. Crea cuenta en Cloudinary.
2. En el dashboard copia:
   - `Cloud name` -> `CLOUDINARY_CLOUD_NAME`
   - `API Key` -> `CLOUDINARY_API_KEY`
   - `API Secret` -> `CLOUDINARY_API_SECRET`

## 3) Probar local antes de deploy
1. Copia `.env.example` a `.env`.
2. Completa todas las variables.
3. Instala dependencias:
   - `npm install`
4. Arranca:
   - `npm start`
5. Abre:
   - `http://localhost:4000`

## 4) Subir código a GitHub
1. Crea repo en GitHub.
2. Sube el proyecto (sin `node_modules` ni `.env`).

## 5) Crear Web Service en Render
1. En Render: `New +` -> `Web Service`.
2. Conecta tu repo de GitHub.
3. Configuración sugerida:
   - `Runtime`: Node
   - `Build Command`: `npm install`
   - `Start Command`: `npm start`
4. En `Environment Variables` agrega:
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CLOUDINARY_CLOUD_NAME`
   - `CLOUDINARY_API_KEY`
   - `CLOUDINARY_API_SECRET`
   - `NODE_VERSION` (opcional, por ejemplo `20`)
5. Deploy.

## 6) Verificación rápida post deploy
1. Abre tu URL de Render.
2. Registra un usuario.
3. Edita perfil y sube avatar.
4. Crea publicación con imagen y con video.
5. Revisa en Cloudinary que aparezcan carpetas:
   - `clubya/avatars`
   - `clubya/posts`
6. Revisa en Supabase tablas:
   - `users`
   - `posts`
   - `contacts`

## 7) Notas importantes
- El backend actual mantiene auth simple con `bcrypt` en tabla `users` (no usa Supabase Auth).
- No guardes `SUPABASE_SERVICE_ROLE_KEY` en frontend ni en repositorio.
- Si luego separas frontend y backend en dominios distintos, tendrás que ajustar CORS.
