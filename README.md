# Hallow Agenda · ES03 y ES04

Sistema de recepción basado en el proyecto de [BenjaminLeiva14](https://github.com/BenjaminLeiva14/ti3041-p2-c3-2026p-Evaluacion3), revisión `0ae7953`, integrado con el diseño de sistema-visitas. Se conservan las vistas tradicionales y el administrador, y se completa una API DRF con un cliente independiente JWT.

ES04 añade un tablero de recepción con ocupación en vivo, una sala 3D interactiva con un personaje por visita activa y un gráfico diario para comparar entradas y cierres. Se usó IA generativa para apoyar la implementación, las pruebas y los materiales de entrega.

## Entrega

- [Sitio publicado](https://sistema-visitas-kohl.vercel.app/visitas/)
- [Cliente web JWT](https://sistema-visitas-kohl.vercel.app/cliente/)
- [Cliente externo de evaluación ES03](https://hallow-agenda-cliente-es03.vercel.app/)
- [API de evaluación ES03](https://hallow-agenda-evaluacion.vercel.app/api/)
- [API pública (requiere Bearer para datos)](https://sistema-visitas-kohl.vercel.app/api/)
- [Repositorio del cliente](https://github.com/tomaap07/sistema-visitas-cliente)
- [Entrega técnica ES04 y pruebas](docs/ES04_ENTREGA.md)
- [Informe breve de valor](docs/ES04_VALOR.md)
- [Administrador de evaluación con acceso rápido](https://hallow-agenda-evaluacion.vercel.app/admin/login/)
- [Revisión completa de los 12 indicadores, endpoints y seguridad](docs/ES03_ENTREGA.md)
- [Guion para la demostración](docs/GUION_VIDEO.md)

## Ejecutar

Crear un entorno virtual Python, instalar `requirements.txt` y configurar `.env` usando `.env.example`. Usar un SECRET_KEY aleatorio y una DATABASE_URL PostgreSQL de desarrollo. Mantener DEBUG desactivado en producción. Se acepta también la configuración heredada `host`, `port`, `database`, `user` y `password`.

Revisar y respaldar la base de destino antes de `python manage.py migrate`. Las migraciones originales usan PostgreSQL y no se ejecutan durante el build. Crear la cuenta con `python manage.py createsuperuser` y ejecutar `python manage.py runserver`.

El cliente vive en `static/cliente/` y se sirve también mediante `/cliente/`. Para ejecutarlo en otro origen: `python -m http.server 5500 --bind 127.0.0.1 --directory static/cliente`, configurar `apiBase` en `static/cliente/config.js` y abrir http://127.0.0.1:5500/ . Más instrucciones en [README del cliente](static/cliente/README.md).

Dentro del sitio, el registro, el panel y la administración comparten la sesión Django. Los usuarios autorizados para administración pueden entrar desde el panel. El panel solicita a `POST /cliente/sesion/` un JWT de acceso mediante la sesión y un token CSRF. El cliente publicado en otro origen sigue iniciando sesión mediante `/api/token/`.

## Pruebas

`python manage.py test --settings=core.test_settings`

La configuración aislada utiliza SQLite y crea el esquema final de los modelos. El conjunto cubre JWT, permisos, CORS, CRUD, registro privado y cambios de ocupación y de hora de entrada que actualizan la escena.

## Seguridad y operación

La API exige JWT y permisos `view/add/change/delete` por modelo. CORS permite solo los orígenes explícitos de `CORS_ALLOWED_ORIGINS`. Tokens en memoria en el cliente, sin claves Supabase. El backend usa la conexión PostgreSQL privada. El acceso directo a las tablas Django mediante los roles anon/authenticated de Supabase está cerrado con RLS y revocación de permisos.

Si la base no responde, la API devuelve JSON 503 y el sitio una página de reintento; no se simula un guardado exitoso ni se sustituye por una base temporal. Comprobar el registro antes de repetir una escritura que falló por red.

Los requisitos de ES01/ES02 y de seguridad de clases que la pauta ES03 no detalla requieren contraste con sus instrucciones. El video de demostración se adjunta a la entrega académica.

### Asistente IA de recepción

Disponible desde Administración → Asistente IA. Configura GROQ_API_KEY en el entorno del backend y, opcionalmente, GROQ_MODEL. El asistente envía a Groq el mensaje y estadísticas agregadas de los últimos siete días. Las consultas de nombres y visitas se resuelven en Django. Las altas y eliminaciones se revisan y confirman en los formularios existentes de Administración.
