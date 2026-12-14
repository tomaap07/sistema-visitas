# Cliente web de recepción · ES03

Cliente independiente HTML/JavaScript que permite a una persona de recepción administrar identidades y visitas desde una interfaz responsive. Consume exclusivamente la API REST Django mediante `fetch`; no conecta directamente con Supabase ni usa sesiones de Django.

- [Cliente publicado para ES03](https://hallow-agenda-cliente-es03.vercel.app/) y [API de evaluación en otro origen](https://hallow-agenda-evaluacion.vercel.app/api/). Usa datos de prueba y cuentas con roles de recepción y consulta.
- [Cliente de producción](https://sistema-visitas-cliente.vercel.app/) y [API de producción](https://sistema-visitas-kohl.vercel.app/api/).

## Ejecutar

1. Tener Python 3 instalado.
2. Desde esta carpeta: `python -m http.server 5500 --bind 127.0.0.1`.
3. Abrir http://127.0.0.1:5500/ . No abrir `index.html` mediante `file://`.
4. Ingresar con una cuenta Django activa que tenga los permisos de los modelos `persona` y `visita`.

Por defecto, `config.js` apunta a https://sistema-visitas-kohl.vercel.app . Para desarrollar con una API local, cambiar únicamente `apiBase` por `http://127.0.0.1:8000`. El backend permite explícitamente los orígenes `http://localhost:5500` y `http://127.0.0.1:5500`; otros requieren ajustar `CORS_ALLOWED_ORIGINS` en el servidor. Un puerto distinto es otro origen.

También se publica integrado en https://sistema-visitas-kohl.vercel.app/cliente/ . En `/static/cliente/` utiliza la API del mismo origen, por lo que las vistas previas de Vercel también funcionan sin cambiar el archivo de configuración.

## Flujo y seguridad

- `POST /api/token/`: obtener access y refresh con usuario/contraseña.
- `Authorization: Bearer <access>` en todas las solicitudes protegidas.
- `GET /api/me/`: obtener identidad y permisos para adaptar los controles.
- CRUD de `/api/personas/` y `/api/visitas/`; detalle, búsqueda local y edición mediante PATCH.
- Si una petición recibe 401, renueva con `POST /api/token/refresh/` y reintenta una vez. Las solicitudes concurrentes comparten una renovación.
- Tokens en memoria, nunca en localStorage ni archivos. La contraseña se borra del formulario al autenticar. Recargar requiere iniciar sesión otra vez.
- Cerrar sesión elimina los tokens del cliente. No revoca un token ya copiado: access dura 10 minutos y refresh 8 horas. Las cuentas inactivas dejan de tener acceso.
- Los datos se insertan mediante `textContent`, sin interpretar HTML del servidor. Cada operación verifica permisos también en el backend.
- Si falla la red, consultar el registro antes de repetir una escritura para evitar duplicados.
- Las eliminaciones requieren confirmación; no se puede eliminar una persona con visitas asociadas (409).

## Interfaz y dependencias

Bootstrap 5.3.8 (CSS, licencia MIT) se sirve localmente. Se utilizan tablas responsivas, indicadores de carga, diálogos nativos accesibles, estados vacíos, mensajes de validación y soporte de movimiento reducido. No requiere Node ni compilación.

## Recepción 3D · ES04

El panel utiliza `active_visits` de `GET /api/recepcion/` para mostrar un Caballero por visita activa. La cámara se controla con puntero, toque o botones. Se puede seleccionar un personaje en la escena o desde la lista de visitas para consultar la hora de entrada en Chile y el tiempo transcurrido. Cada escenario tiene 16 puestos. Al llenarse aparece **Ir al siguiente escenario**. Las altas ocupan el primer escenario con espacio y las visitas que siguen abiertas mantienen su escenario durante la sesión.

La escena carga bajo demanda con Three.js 0.187.0, distribuido con su [licencia MIT](vendor/LICENSE-three.txt). El Caballero usa [RiggedModel.glb de Plewr](https://plewr.itch.io/3d-hollow-knight-character-model), identificado como CC0 en su ficha. La sala combina suelo, muros y pilares del [Modular Dungeon Kit de Kenney](https://opengameart.org/content/modular-dungeon-kit) con un portal diseñado para Hallow Agenda. Las piezas de Kenney se incluyen con su [licencia CC0](modelos/mazmorra/LICENSE-kenney.txt). Si WebGL no está disponible, la lista mantiene accesible la ficha de cada visita. Una caída de la API conserva la última lectura y activa el aviso de reconexión.

`ambient/` contiene escenario original de Silksong, lluvia animada, criaturas decorativas, cursor y favicon del Caballero. El reproductor ofrece música de Hollow Knight y Needoline de Silksong, volumen y controles de efectos. Los recursos se alojan localmente y el usuario confirmó su autorización; las atribuciones completas están en `docs/ASSET_MANIFEST.md` del backend. La música puede requerir la primera interacción del usuario por las políticas del navegador.

Backend: https://github.com/tomaap07/sistema-visitas
Documentación de endpoints y validación: `docs/ES03_ENTREGA.md` en el backend.
