# Valor de las integraciones de Hallow Agenda

## Problema y usuarios

Recepción necesita saber cuántas visitas siguen abiertas después de que alguien registra una entrada o una salida desde otro equipo. La coordinación también necesita comparar actividad por fecha para revisar jornadas con mayor demanda.

## Decisión y forma de comprobarla

| Integración | Valor | Evidencia |
| --- | --- | --- |
| Recepción en vivo | El indicador cambia al registrarse la entrada o salida desde el administrador y permite detectar visitas pendientes. | Dos pestañas con la misma instancia de evaluación y la prueba de espera incluida en `probar_es04.py`. |
| Gráfico por día de entrada | Permite comparar entradas y cierres, cambiar el período entre 7, 14 y 30 días y seleccionar un día por teclado o toque. | Comparar el gráfico y el detalle del día con la respuesta de `GET /api/recepcion/`. |

La aplicación reutiliza Django REST, PostgreSQL en Supabase y el despliegue en Vercel. El cliente genera barras con HTML y CSS para mantener el peso bajo. Django calcula las cifras en una consulta agregada. La respuesta contiene totales y fechas y se entrega sólo a usuarios autorizados para consultar visitas.

## Límites y costos

No se añadió un proveedor de mensajería ni una biblioteca gráfica externa. La solución consume ejecución de funciones Vercel y consultas de Supabase, que se descuentan de los límites del plan de alojamiento. El cliente abre una sola petición por pestaña visible y deja de consultar cuando ésta queda oculta. La actualización normalmente se detecta en el siguiente ciclo de dos segundos más la latencia de red. Una visita cerrada se cuenta en el día en que entró, de modo que el gráfico sirve para comparar cohortes de entradas.

Si aumenta el número de monitores simultáneos, medir la frecuencia real de consultas y adoptar notificaciones por eventos con autorización privada. La instancia de evaluación comparte el proyecto de Supabase como infraestructura y tiene su propia base PostgreSQL, identidad de conexión y clave de firma.
