# GradeX Front

Aplicación React 19 + Vite 8 + PWA para el acceso y los espacios de trabajo de GradeX.

## Requisitos

- Node.js 24.x (compatible con Vite 8, Vitest 5 y jsdom 31).
- Backend GradeX disponible en `http://localhost:5048` para desarrollo.

## Instalación

```powershell
npm ci
```

## Configuración

La URL del API se toma de `VITE_API_URL`. Si no se define, se usa `/api` y Vite
redirige las solicitudes al backend local durante el desarrollo.

```powershell
Copy-Item .env.example .env.local
```

Para un frontend y un API en orígenes distintos, define la URL completa y revisa
`Cors:AllowedOrigins` en el backend. En ese escenario también debe habilitarse
`Sesion:CrossSite` para que las cookies se emitan con `SameSite=None; Secure`.
No incluyas secretos en variables `VITE_`: son públicas en el bundle.

## Comandos

```powershell
npm run dev
npm run lint
npm test
npm run build
npm run preview
npx playwright install chromium
npm run test:coverage
npm run test:e2e
```

`npm test` ejecuta con Vitest las pruebas deterministas de validación, formato, errores HTTP, componentes React y rutas protegidas, en jsdom con React Testing Library. `npm run test:components` filtra las pruebas de componentes. `npm run test:coverage` instrumenta todo el frontend con V8 y genera `coverage/lcov.info`, `coverage/coverage-summary.json` y el resumen en texto. El umbral no está fijado: el porcentaje real se consulta en el artefacto, no se declara manualmente. El CI publica `coverage/` como artefacto.

`npm run test:e2e` conserva Playwright y construye la PWA, levanta el backend de integración y Chromium real, y recorre registro, login, nueva evaluación, bloqueo de categoría de un borrador, reemplazo de evidencia, asignación administrativa, evaluación, evidencia adicional, dictamen, certificado con QR, verificación pública, Mis certificados, perfil, cambio de contraseña, protección de rutas, navegación por roles, notificaciones y reanudación de borradores. Las capturas quedan en `test-results/`, excluido de Git. El backend se busca en `../GradeX-back` o en la ruta indicada por `GRADEX_BACK_DIR`. El E2E local desactiva Pwned Passwords y eleva los límites de rate limiting solo en el proceso de prueba para que el recorrido sea determinista.

## Rutas de la aplicación

- `/` landing pública.
- `/login` y `/registro`.
- `/app` resumen de sesión.
- `/app/evaluaciones/nueva` flujo guiado de producto y evidencia.
- `/app/solicitudes` listado real del propietario.
- `/app/solicitudes/:id` detalle, seguimiento, evaluación y evidencia privada.
- `/app/certificados` certificados emitidos, calificación, especialidad, QR y verificación.
- `/app/notificaciones` avisos de cambios, evidencia y certificados.
- `/app/perfil` edición de nombre, preferencias de aviso y contraseña.
- `/app/especialista` asignaciones del especialista autenticado.
- `/app/especialista/asignaciones/:id` evaluación por criterios, dictamen y certificado.
- `/app/administracion` asignaciones, especialistas y catálogo.
- `/verificar` y `/verificar/:token` verificación pública de certificados.
- `/app/sin-permiso` y ruta 404.

La navegación del solicitante se limita a Resumen, Nueva evaluación, Mis solicitudes, Perfil y Cerrar sesión. Los roles sin módulos implementados solo ven Resumen, Perfil y Cerrar sesión.

## Sesión, reapertura y cookies

- La sesión viaja únicamente en una cookie `HttpOnly`, `Secure` en producción, `SameSite=Strict` y con CSRF por cabecera. No se guardan JWT ni tokens de sesión en `localStorage` o `sessionStorage`.
- Recargar la página, navegar dentro de la aplicación y abrir otra pestaña del mismo contexto conservan la sesión. Varias pestañas comparten la misma cookie y el servidor mantiene una sola sesión revocable.
- La cookie de sesión se emite sin `Expires` ni `Max-Age`: es una cookie de contexto. Al cerrar el navegador y abrir un contexto nuevo, el navegador debe descartarla y GradeX vuelve a exigir autenticación. El servidor además vence la sesión según `Sesion:DuracionMinutos`.
- Cerrar sesión elimina la sesión en el servidor y borra la cookie. Las demás pestañas pierden acceso en la siguiente llamada al API. No se usa `beforeunload` ni `sendBeacon` para cerrar sesión.
- Limitaciones inevitables del navegador: la restauración de pestañas, la reapertura de una PWA instalada y algunos modos de suspensión pueden conservar cookies de contexto; en esos casos la sesión sigue siendo válida hasta el vencimiento del servidor o hasta cerrar sesión. GradeX no puede forzar el borrado de cookies de un contexto que el sistema operativo mantiene vivo.
- No existe recuperación de contraseña por correo. El cambio de contraseña se realiza únicamente desde `/app/perfil` con la sesión autenticada.

## Navegación responsive y archivos

- Desde 961 px se conserva el menú lateral de escritorio. Instalar y cambiar tema comparten fila; el perfil queda debajo.
- Hasta 960 px la navegación principal se convierte en una barra inferior fija solo de iconos, con `aria-label`, `aria-current`, foco visible y `env(safe-area-inset-bottom)`. Las opciones se calculan por rol y un especialista pendiente no ve accesos operativos.
- Tema, instalación PWA y cierre de sesión siguen disponibles en el encabezado compacto y en `/app/perfil`; el tema se controla desde el encabezado/sidebar y la instalación y el cierre de sesión desde el perfil.
- La paginación usa flechas compactas con `aria-label="Anterior"` y `aria-label="Siguiente"`; el indicador de página y total permanece visible.
- Los nombres de evidencia y documentos se truncan visualmente, conservan el nombre original completo en `title` y nunca deben provocar scroll horizontal. No se altera el nombre almacenado.

## Servidor de producción Node 24

`server.mjs` sirve `dist` con fallback SPA, tipos MIME correctos, caché para assets y cabeceras de seguridad. También actúa como proxy same-origin de `/api` hacia `BACKEND_ORIGIN` (por defecto, el App Service verificado `https://gradex-api-bxbrgzbvf8bxa6h8.westus-01.azurewebsites.net`). La conexión saliente se construye únicamente con el protocolo, hostname y puerto validados de `BACKEND_ORIGIN`; la solicitud del cliente solo aporta método, ruta API, query string, cuerpo y cabeceras legítimas. El proxy rechaza destinos absolutos, protocol-relative, rutas fuera de `/api`, separadores codificados y no sigue redirecciones. Elimina los encabezados hop-by-hop conocidos y los declarados dinámicamente en `Connection`, tanto en solicitudes como en respuestas; los campos críticos declarados hop-by-hop no se conservan. Regenera `X-Forwarded-For` y `X-Forwarded-Proto`, y no propaga `X-Forwarded-Host` porque GradeX-back no lo consume. Las query strings codificadas se conservan; el backslash literal se rechaza por política. `BACKEND_ORIGIN` debe usar HTTPS fuera de loopback. HTTP solo se admite en loopback con `NODE_ENV=development` o `NODE_ENV=test`; producción, un entorno desconocido o la ausencia de `NODE_ENV` rechazan HTTP, incluso en loopback. Esto evita exponer una URL de API distinta en el navegador y mantiene cookies/CSRF en el mismo origen.

```powershell
$env:BACKEND_ORIGIN = 'https://gradex-api-bxbrgzbvf8bxa6h8.westus-01.azurewebsites.net'
$env:PORT = '8080'
node server.mjs
```

Para un backend HTTP local de desarrollo:

```powershell
$env:NODE_ENV = 'development'
$env:BACKEND_ORIGIN = 'http://127.0.0.1:5048'
$env:PORT = '8080'
node server.mjs
```

El workflow `.github/workflows/develop_gradex-front.yml` ejecuta lint, pruebas con cobertura, auditoría de dependencias, build y verificación del React real en `push` y `pull_request` de `main`, `develop`, `release` y `feature/**`. La publicación a producción solo se habilita mediante `workflow_dispatch` desde `main` con la confirmación `DEPLOY`, después de que `Build and verify` termine correctamente y con la aprobación del environment `production`. Un `push` a `main` ejecuta CI, pero no publica. En `develop`, `release` y ramas feature solo se ejecuta CI; una ejecución manual con `DEPLOY` fuera de `main` falla explícitamente. El job de despliegue vuelve a comprobar la referencia y que el commit pertenezca a `main`. Empaca `dist`, `server.mjs` y `deploy/package.json`, despliega el ZIP en `gradex-front` y configura el inicio con `node server.mjs`. No se debe usar `vite preview` como servidor definitivo.

## Política de ramas y publicación

- `develop`: integración y pruebas. Nunca despliega.
- `release`: preparación y validación de la versión. Nunca despliega.
- `main`: única rama autorizada para publicar en producción. El despliegue es siempre manual: `workflow_dispatch` desde `main` con confirmación `DEPLOY`, después de que `Build and verify` haya pasado.
- `feature/**`: CI aislado. Nunca despliega.

El environment `production` debe configurarse con política de rama `main`, revisores obligatorios y, si el repositorio lo permite, impedir la autoaprobación. El workflow ya referencia ese environment; sin las reglas configuradas, la aprobación humana no se aplica. Al pasar a un environment, la credencial federada de Azure debe usar el sujeto `repo:Jessui630/GradeX-front:environment:production`; si la app registration solo tiene un sujeto de rama, `azure/login` fallará hasta que un administrador lo actualice. El job de despliegue solo acepta `workflow_dispatch` desde `main`; un `push`, `workflow_run` u otro evento no cumple la condición y no despliega. `.github/workflows/build.yml` es un flujo heredado de la rama `Sprint1`: solo ejecuta lint, pruebas, auditoría y build, no despliega.

Opciones de protección disponibles en un repositorio público como este:

- **Deployment branch policy**: permitir únicamente `main`.
- **Required reviewers**: hasta seis personas o equipos; la aprobación se solicita antes del job `deploy`.
- **Prevent self-review**: impedir que quien solicita la ejecución apruebe su propio despliegue, si la organización lo permite.
- **Wait timer**: retraso opcional antes de la aprobación.
- **Admin bypass**: deshabilitarlo cuando la política del repositorio lo permita.
- **Branch protection/ruleset de `main`**: PR obligatorio, revisiones y status checks de `Build and verify`/SonarCloud antes de fusionar.

La configuración actual del environment y de las ramas debe revisarse en GitHub; este repositorio no la modifica automáticamente.

## Integración con el API

- `POST /api/cuentas`: registro público de solicitantes y especialistas; nunca crea administradores.
- `GET /api/sesiones/csrf`: prepara el token CSRF de la solicitud.
- `POST /api/sesiones`: inicia sesión y establece la cookie HttpOnly.
- `GET /api/sesiones/actual`: consulta la sesión y los roles confirmados.
- `DELETE /api/sesiones/actual`: invalida la sesión en el servidor.
- `GET /api/catalogo/categorias`: categorías activas del catálogo.
- `GET /api/catalogo/categorias/{id}/marcas`: marcas disponibles para la categoría.
- `GET /api/catalogo/categorias/{id}/requisitos`: campos y evidencias requeridas.
- `POST /api/solicitudes`: crea un borrador idempotente.
- `POST /api/solicitudes/{id}/evidencias`: sube una imagen multipart.
- `POST /api/solicitudes/{id}/enviar`: valida requisitos y cambia a Pendiente de asignación.
- `GET /api/solicitudes` y `GET /api/solicitudes/{id}`: consulta del propietario.

Las solicitudes usan `credentials: 'include'`. La contraseña nunca se guarda en
`localStorage`, `sessionStorage` ni en la URL. Las imágenes se solicitan como blob autenticado y no se cachean en la PWA. Los errores del API se presentan como mensajes comprensibles sin mostrar detalles internos.

## SonarQube Cloud y cobertura

El repositorio está vinculado a SonarQube Cloud (SonarCloud) mediante la integración de GitHub. La primera ejecución autorizada validó OIDC y la importación de LCOV, pero el Quality Gate quedó en `ERROR` porque el nuevo Analysis Scope analizó todo el proyecto e incluyó tests/E2E en las métricas de cobertura. Este repositorio corrige ese alcance con `sonar.coverage.exclusions`, conservando el análisis estático de los tests.

`npm run test:coverage` genera un LCOV real en `coverage/lcov.info` y el CI normal lo publica como artefacto. El workflow manual `.github/workflows/sonar.yml` mantiene el hardening:

- Solo admite `workflow_dispatch`. Un paso de guarda siempre se ejecuta y falla si la referencia no es `refs/heads/develop`, si el evento no es manual o si no se marca la confirmación `automatic_analysis_disabled`.
- Borra `coverage/` antes de las pruebas, ejecuta la suite Vitest completa y valida el LCOV con `node scripts/validate-lcov.mjs`.
- Autentica con `SonarSource/sonarqube-auth-action@v1` mediante OIDC. La organización y el proyecto se verifican después del intercambio; `export-env` es `false` y `SONAR_TOKEN` se inyecta exclusivamente en el paso del scanner. **No se usa `secrets.SONAR_TOKEN` ni se crean tokens permanentes.**
- Verifica `sonar.projectKey`, `sonar.organization`, `sonar.javascript.lcov.reportPaths` y `sonar.coverage.exclusions`, y rechaza las propiedades `sonar.sources`, `sonar.tests` y `sonar.test.inclusions`, que el nuevo Analysis Scope ignora. `sonar.qualitygate.wait=true` y `sonar.qualitygate.timeout=300` hacen que un Quality Gate en `ERROR`, un fallo de autenticación, un error del scanner o un timeout terminen el job con error, sin `continue-on-error`.
- No tiene triggers `push`/`pull_request` ni job de despliegue.

El comando operativo es:

```powershell
gh workflow run sonar.yml --repo Jessui630/GradeX-front --ref develop -F automatic_analysis_disabled=true
```

Con GitHub CLI 2.103.3, el envío `--json` de un booleano falla antes de crear el run; `-F` conserva el input `boolean` obligatorio y su default `false`. La ejecución remota sigue siendo manual y el umbral remoto del 80% no se modifica desde este repositorio.

Los E2E usan `sqlcmd` contra `GradeX_IntegrationTests` para preparar roles, especialistas, criterios y un certificado no auténtico, y limpian solicitudes previas antes de ejecutarse. `sprint1-solicitante.spec.js` cubre el flujo base; `sprint2-sprint3.spec.js` cubre asignación, evaluación, evidencia adicional, certificado con QR, Mis certificados y perfil; `sprint3-cierre-funcional.spec.js` cubre protección de rutas, separación de roles, notificaciones y reanudación de borradores; `certificate-results.spec.js` verifica que un certificado con dictamen `NO_AUTENTICO` no se presente como auténtico. No se ejecutan en el CI hospedado porque requieren SQL Server LocalDB; se ejecutan localmente con `npm run test:e2e`.

El helper E2E usa una ruta absoluta de `sqlcmd` (o `SQLCMD_PATH`) y no resuelve el ejecutable por `PATH`.
