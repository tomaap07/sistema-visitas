# Comprobaciones HTTP de ES03

Usar la instancia de evaluación y las cuentas de demostración facilitadas en la entrega. En Git Bash, ejecutar estas solicitudes sobre datos de prueba. Los ejemplos con token requieren un JWT copiado de la respuesta de `POST /api/token/` o guardado temporalmente en el editor HTTP. Las URLs de detalle se completan con un identificador de una visita de prueba.

```bash
api='https://hallow-agenda-evaluacion.vercel.app'
origin='https://hallow-agenda-cliente-es03.vercel.app'

# Sin sesión: debe devolver 401.
curl -i -H 'Accept: application/json' "$api/api/visitas/"

# CORS: el origen permitido recibe Access-Control-Allow-Origin.
curl -i -X OPTIONS "$api/api/visitas/" \
  -H "Origin: $origin" \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'

# Origen ajeno: la respuesta carece de Access-Control-Allow-Origin.
curl -i -X OPTIONS "$api/api/visitas/" \
  -H 'Origin: https://example.org' \
  -H 'Access-Control-Request-Method: GET' \
  -H 'Access-Control-Request-Headers: authorization'

# Usar sólo el token de consulta. GET de detalle devuelve 200 y PATCH devuelve 403.
read -rsp 'JWT de solo lectura: ' LECTURA_ACCESS; echo
read -rp 'ID de una visita de prueba: ' VISITA_ID
curl -i -H "Authorization: Bearer $LECTURA_ACCESS" "$api/api/visitas/$VISITA_ID/"
curl -i -X PATCH "$api/api/visitas/$VISITA_ID/" \
  -H "Authorization: Bearer $LECTURA_ACCESS" \
  -H 'Content-Type: application/json' \
  --data '{"motivo_visita":"Verificar permiso de edición"}'
unset LECTURA_ACCESS VISITA_ID
```

Para probar el CRUD con una cuenta operadora, usar el [cliente ES03](https://hallow-agenda-cliente-es03.vercel.app/). Crear una persona ficticia, registrar su visita, editar la salida y eliminar primero la visita y luego la persona.
