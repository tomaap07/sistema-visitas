# Guion de demostración ES03

1. **Problema y arquitectura (30 s).** Explicar el registro de recepción: personas identificadas por RUT, visitas con entrada y salida. Mostrar cliente → JWT/DRF → ORM → Supabase, desplegado en Vercel. Identificar el trabajo original de ambos integrantes.
2. **Autenticación (40 s).** Abrir la URL publicada del cliente. Mostrar que un GET sin token devuelve 401. Iniciar sesión sin mostrar la contraseña. Explicar access de 10 minutos, refresh de 8 horas y cabecera Bearer. Nunca publicar el token completo en el video.
3. **CRUD (90 s).** Crear una persona ficticia con RUT válido; consultarla, editar su nombre; crear su visita; verla y modificar la salida. Mostrar búsqueda y móvil. Usar únicamente datos de evaluación.
4. **Validación (40 s).** Intentar guardar salida anterior a entrada: mostrar error 400 y que el registro no cambia. Explicar RUT único y dígito verificador. Intentar eliminar persona con visita: conflicto 409. Borrar primero la visita de prueba y luego la persona de prueba.
5. **Seguridad y CORS (50 s).** Mostrar la cuenta de solo consulta y el rechazo HTTP 403. Abrir el cliente publicado hacia la API de evaluación en otro dominio. Mostrar el preflight del origen permitido y el resultado desde un origen ajeno. Explicar la protección por sesión de las vistas tradicionales y la restricción de acceso a las tablas de Supabase.
6. **Calidad y continuidad (40 s).** Mostrar las 32 pruebas, el README, ambos repositorios y las URLs publicadas. Cerrar sesión. Consultar las pautas de ES01, ES02 y de clases si el docente solicita detalles adicionales.

La demostración debe reflejar acciones reales. No mostrar secretos de Vercel/Supabase, hashes de contraseñas, tokens ni datos de visitantes reales. Revisar el video antes de entregarlo y añadir los nombres de los integrantes según las instrucciones del docente.
