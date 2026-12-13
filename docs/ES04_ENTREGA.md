# Evaluación Sumativa 4

Recepción puede supervisar las visitas que siguen abiertas y revisar la actividad de los últimos 7, 14 o 30 días. El tablero reutiliza el inicio de sesión JWT y el CRUD de personas y visitas de ES03.

## Accesos

- [Registro publicado](https://sistema-visitas-kohl.vercel.app/visitas/)
- [Cliente JWT publicado con el backend](https://sistema-visitas-kohl.vercel.app/cliente/)
- [Cliente externo](https://sistema-visitas-cliente.vercel.app/)
- [Administración de evaluación](https://hallow-agenda-evaluacion.vercel.app/admin/login/)
- [Cliente JWT de evaluación](https://hallow-agenda-evaluacion.vercel.app/cliente/)
- [Repositorio del cliente](https://github.com/tomaap07/sistema-visitas-cliente)

Desde la administración de producción, **Usar credenciales de acceso rápido** abre el formulario de evaluación con los campos completos. En la administración de evaluación, el mismo botón completa los campos en la página. Esa cuenta de muestra también sirve en el cliente de evaluación. Los datos de la instancia de evaluación son ficticios y editables para el ejercicio.

## Arquitectura

```mermaid
flowchart LR
  R[Recepción] -->|Usuario y contraseña| C[Cliente web]
  C -->|JWT Bearer y HTTPS| A
  R -->|Sesión y CSRF| G[Django Admin]
  subgraph V[Vercel]
    A[Django REST Framework]
    G
  end
  A -->|CRUD o consulta agregada| P[(PostgreSQL · Supabase)]
  G -->|Cambios autorizados| P
  A -->|JSON agregado o 204| C
  C --> D[Indicador en vivo y gráfico interactivo]
```

La evaluación ejecuta el mismo código en un proyecto Vercel con nombre, clave de firma, rol y base PostgreSQL independientes. El rol de evaluación carece de permisos sobre las tablas de usuarios y visitas de producción.

## Integraciones

1. **Recepción en vivo.** Un alta, salida, baja o edición relevante cambia la revisión agregada que recibe todo cliente activo con permiso `view_visita`. El cliente espera hasta ocho segundos por petición y renueva la consulta automáticamente. Django consulta cada dos segundos mientras espera un cambio. Al desconectarse, el cliente muestra el error, conserva la última lectura y reintenta con espera progresiva o con **Reconectar**. Se suspende en pestañas ocultas.
2. **Gráfico diario.** Las barras se generan a partir de la API y se pueden explorar con puntero, toque o teclado. El gráfico permite elegir período y métrica y seleccionar una fecha para mostrar ambos valores. Una visita cerrada se atribuye a su día de entrada en `America/Santiago`. El indicador incluye las visitas abiertas anteriores al período mostrado.

Se eligió HTTP long polling como alternativa a WebSockets para el alojamiento Django en Vercel. El gráfico usa HTML, CSS y botones nativos como alternativa ligera y accesible a una biblioteca de gráficos. Ninguna de las dos funciones depende de los efectos del fondo.

## Contrato HTTP

| Método y URL | Resultado |
| --- | --- |
| `POST /api/token/` y `POST /api/token/refresh/` | Obtención y renovación de JWT |
| `GET /api/me/` | Identidad y permisos del cliente |
| `/api/personas/` y `/api/visitas/` | CRUD protegido por permiso de modelo |
| `GET /api/recepcion/?days=7` | `200` con `inside`, `daily` y `revision` |
| `GET /api/recepcion/?days=7&since={revision}` | `200` cuando cambia el agregado o `204` tras la espera |
| `GET /api/recepcion/?days=6` | `400` con validación de período |
| `GET /api/recepcion/` sin JWT o sin permiso | `401` o `403`, respectivamente |
| Error de conexión con la base | `503` y `Retry-After` |

`daily` contiene filas con `date`, `entries` y `closed`. El endpoint agregado no incluye nombres, RUT ni motivos. La respuesta usa `Cache-Control: no-store`. El cliente externo requiere una coincidencia explícita en `CORS_ALLOWED_ORIGINS`; las peticiones usan JWT en el encabezado y el administrador, sesión con CSRF.

## Ejecución y pruebas

1. Instalar dependencias y copiar `.env.example` a `.env`. Proveer `DATABASE_URL` de desarrollo y `SECRET_KEY` propia. Ejecutar `python manage.py migrate` y `python manage.py createsuperuser`.
2. Ejecutar `python manage.py runserver` y abrir `/cliente/`. Para el cliente en otro origen, usar la configuración descrita en su README.
3. Ejecutar `python manage.py test --settings=core.test_settings`. El conjunto de pruebas usa una base SQLite aislada.
4. Ejecutar `python docs/probar_es04.py https://sistema-visitas-kohl.vercel.app`. La herramienta solicita la cuenta interactivamente y prueba la lectura del tablero, espera sin cambios, filtros y errores sin editar registros. También acepta la URL de evaluación.
   Para ejecutar cada caso por separado, usar la [colección curl](ES04_CURL.md).
5. En evaluación, abrir el cliente y el administrador en paralelo. Crear una visita para una persona de prueba y registrar su salida. Observar el indicador desde la pestaña del cliente y alternar la métrica. Verificar el estado de reconexión al restablecer la red.

Para reproducir la instancia de evaluación, crear una base PostgreSQL nueva llamada `hallow_evaluacion_es04` con un rol propio. Configurar `EVALUATION_MODE=true`, `EVALUATION_USERNAME` y `EVALUATION_PASSWORD` sólo en ese entorno. Ejecutar `python manage.py migrate` y `python manage.py preparar_evaluacion`. Las claves de base y de firma se configuran como secretos en Vercel.

## Evidencias verificadas

- 29 pruebas automatizadas de Django pasaron, incluidas autenticación, permisos, CORS, CRUD y tablero.
- En producción, JWT y renovación devolvieron HTTP 200. El gráfico de 30 días devolvió HTTP 200 y un período inválido devolvió HTTP 400. Sin JWT se obtuvo HTTP 401 y una consulta en espera sin cambios devolvió HTTP 204.
- En evaluación, el navegador confirmó el inicio de sesión con el botón rápido y comprobó que una entrada y su salida actualizaron el indicador sin recargar. La prueba usó registros ficticios e hizo limpieza del registro temporal.
- El cliente independiente se probó con su origen publicado. Al cortar la red mostró el estado de desconexión y recuperó el tablero al volver a conectarse.

Capturas de la instancia de evaluación. Los datos visibles son ficticios.

- [Formulario de acceso rápido](evidencia/Acceso_rapido_ES04.webp)
- [Tablero de escritorio](evidencia/Tablero_ES04.webp)
- [Tablero móvil](evidencia/Tablero_movil_ES04.webp)
