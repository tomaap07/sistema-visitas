# Entrega y verificación ES03

Verificación del 12 de diciembre de 2026 basada en la guía ES03-TI3041. Las pruebas publicadas usan registros ficticios en una base independiente.

## Arquitectura y flujo

Cliente independiente HTML/JS + Bootstrap → fetch con JWT Bearer → routers y ModelViewSets de DRF → serializers y validaciones del dominio → ORM Django → PostgreSQL de Supabase. El cliente y la API de evaluación tienen despliegues distintos en Vercel. Las vistas tradicionales requieren una sesión Django y permisos.

El cliente resuelve el trabajo de recepción: registrar una persona, asociar visitas, consultar el historial, corregir datos, marcar salida y eliminar registros cuando los permisos lo permiten. Se ejecuta separado con un servidor HTTP estático y no accede directamente a Supabase.

## Matriz de indicadores

| Indicador | Implementación / evidencia | Alcance pendiente |
|---|---|---|
| DRF configurado | Aplicaciones, JWTAuthentication, IsAuthenticated por defecto; `core/settings.py` | Validación final del docente |
| Serializers/ViewSets coherentes | Dos modelos, serializers únicos y validación temporal tanto en POST como PATCH | Ninguno identificado en el flujo probado |
| Endpoints RESTful | `/api/personas/`, `/api/personas/{rut}/`, `/api/visitas/`, `/api/visitas/{id}/`, `/api/me/` | Ninguno identificado en el flujo probado |
| SimpleJWT | Obtención, refresh, rechazo de token inválido/vencido y cuenta inactiva; cliente renueva automáticamente | El cierre local no revoca tokens ya copiados |
| Funcionalidades de unidades previas | Se conservan vistas, formularios, validación de RUT y administración; pruebas existentes pasan | Se necesitan los criterios completos de ES01/ES02 para comprobar cobertura |
| Seguridad mínima de clases | Permisos por modelo, CSRF en formularios Django, secretos por entorno, cookies seguras y HTTPS en Vercel, RLS en Supabase | Las medidas específicas vistas en clases no se enumeran en este PDF |
| Políticas de acceso API | HTTP 401 sin token, HTTP 403 al escribir con la cuenta de consulta. Permisos `view/add/change/delete` por modelo y controles de interfaz adaptados | Dos cuentas de evaluación comprobadas |
| CORS seguro | Preflight con `Authorization` y origen controlado. El nuevo cliente autorizado sólo se comunica con evaluación | Rechazo de un origen ajeno comprobado en el despliegue |
| Cliente JWT/Bearer | Cliente independiente en `static/cliente/`, ambos CRUD, búsqueda, gestión de errores, carga y UI responsive con Bootstrap | Comprobado en escritorio y en móvil de 390 px |
| Código y documentación | Separación de API, serializers, rutas, cliente, pruebas y configuración de ejemplo sin secretos | Mantener sincronizado el repositorio del cliente al modificar sus archivos |
| Video explicativo | Se grabó una demostración narrada con capturas de los sitios desplegados. Guion disponible en `docs/GUION_VIDEO.md` | Adjuntar el MP4 al enviar la entrega académica |
| URL pública y CRUD | Cliente y API publicados en orígenes distintos. CRUD completo de personas y visitas comprobado desde el navegador | Los registros temporales fueron eliminados |

## URLs de entrega

- Backend: https://github.com/tomaap07/sistema-visitas
- Cliente externo de evaluación: https://hallow-agenda-cliente-es03.vercel.app/
- API de evaluación: https://hallow-agenda-evaluacion.vercel.app/api/
- Sitio: https://sistema-visitas-kohl.vercel.app/visitas/
- Cliente de producción: https://sistema-visitas-cliente.vercel.app/
- API de producción: https://sistema-visitas-kohl.vercel.app/api/
- Cliente independiente: https://github.com/tomaap07/sistema-visitas-cliente

## Endpoints y códigos esperados

| Ruta | Métodos | Resultado |
|---|---|---|
| `/api/token/` | POST username/password | 200 access/refresh; 401 credenciales inválidas |
| `/api/token/refresh/` | POST refresh | 200 access; 401 inválido/vencido |
| `/api/me/` | GET Bearer | 200 usuario y permisos; 401 sin JWT |
| `/api/personas/` | GET, POST | 200 lista; 201 alta |
| `/api/personas/{rut}/` | GET, PUT, PATCH, DELETE | 200 lectura/actualización; 204 borrado; 409 si tiene visitas |
| `/api/visitas/` | GET, POST | 200 lista; 201 alta |
| `/api/visitas/{id}/` | GET, PUT, PATCH, DELETE | 200 lectura/actualización; 204 borrado |

En recursos protegidos: 401 sin token válido, 403 sin permiso, 404 inexistente, 400 validación, 503 fallo temporal de la base. Los errores de base responden JSON en la API, HTML de reintento en el sitio, y `Retry-After: 30`.

El RUT es la clave de Persona y no se modifica al editar. Los RUT duplicados o con dígito incorrecto se rechazan. Entrada anterior a la fecha solicitada o salida anterior a la entrada se rechazan, incluidas actualizaciones parciales. Primero se registra una persona; después se crea su visita. No se elimina una persona con visitas asociadas.

## Permisos

En Administración → Usuarios/Grupos, asignar los permisos de `Recepción y visitas`. Una cuenta operadora necesita `view/add/change/delete` de Persona y Visita; una cuenta de consulta solo `view`. `is_staff` solo es necesario para acceder al administrador, no para utilizar el cliente. Un superusuario tiene todos los permisos. No se cambiaron permisos de las cuentas existentes durante las pruebas locales.

El listado y las fichas tradicionales requieren inicio de sesión y permisos de lectura de Persona y Visita. El formulario de alta también exige permisos para crear la visita y crear o editar la persona que vincula. La sesión web se protege con CSRF. Las peticiones de datos del cliente independiente requieren JWT.

Para recrear una cuenta de consulta exclusivamente en la base de evaluación, definir `EVALUATION_USERNAME` y `EVALUATION_PASSWORD` para esa cuenta en un proceso local que apunte a la base de evaluación y ejecutar `python manage.py preparar_evaluacion --solo-lectura`. La cuenta recibe únicamente los permisos `view_persona` y `view_visita`. Las credenciales para el ejercicio se comparten en la entrega.

## Ejecutar y probar

1. Python 3.12 o superior compatible con las dependencias de `requirements.txt`.
2. Crear y activar un entorno virtual; `pip install -r requirements.txt`.
3. Copiar `.env.example` a `.env` y configurar una base PostgreSQL de desarrollo y un SECRET_KEY aleatorio. No usar credenciales de producción para pruebas destructivas.
4. Revisar la base de destino y respaldarla antes de `python manage.py migrate`; la historia original contiene SQL específico de PostgreSQL. No se ejecutan migraciones durante el build.
5. `python manage.py createsuperuser`, después `python manage.py runserver`.
6. Cliente externo: seguir `static/cliente/README.md` (puerto 5500).
7. Pruebas aisladas: `python manage.py test --settings=core.test_settings`. SQLite crea el esquema final sin ejecutar las migraciones PostgreSQL originales.

Pasaron 32 pruebas automatizadas de Django. Cubren reglas del dominio, ambos CRUD, dependencias al borrar, JWT, renovación y expiración, cuentas inactivas, permisos, CORS, registro privado y caída simulada de la base. La prueba de caída escribe un error esperado en el log.

En los dos sitios publicados se comprobó el inicio de sesión, renovación de JWT, CRUD de persona y visita y rechazo de escritura para la cuenta de solo lectura. También se probó el preflight desde el dominio autorizado y desde un origen ajeno, además del listado, ficha y alta privados de producción. La configuración usa acceso de 10 minutos y renovación de 8 horas.

- [Comprobaciones reproducibles con curl](ES03_HTTP.md)
- [Registro de la ejecución](evidencia-es03/verificacion.txt)
- [Cliente independiente](evidencia-es03/01-cliente.webp)
- [Detalle de la visita creada desde el cliente](evidencia-es03/03-visita.webp)
- [Cuenta de consulta](evidencia-es03/05-solo-lectura.webp)
- [Cliente móvil](evidencia-es03/07-movil.webp)
- [Inicio de sesión del registro de producción](evidencia-es03/08-registro-privado.webp)

## Supabase

El 12-12-2026 se aplicó `ops/secure_django_tables.sql` a la base de producción y a la de evaluación. Se comprobaron 12 tablas Django y de visitas con RLS habilitado en cada base y cero permisos de consulta o escritura para los roles Supabase `anon` y `authenticated`. El rol PostgreSQL usado por el backend pudo consultar las visitas en ambos entornos.

## Referencias técnicas

- [DRF: serializers](https://www.django-rest-framework.org/api-guide/serializers/)
- [DRF: permisos por modelo](https://www.django-rest-framework.org/api-guide/permissions/)
- [SimpleJWT](https://django-rest-framework-simplejwt.readthedocs.io/en/latest/getting_started.html)
- [django-cors-headers](https://github.com/adamchainz/django-cors-headers)
- [Bootstrap](https://getbootstrap.com/docs/5.3/getting-started/introduction/)
- [Supabase: seguridad de API](https://supabase.com/docs/guides/api/securing-your-api)
