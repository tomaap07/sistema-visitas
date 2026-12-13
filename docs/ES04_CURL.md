# Pruebas del tablero con curl

Importar primero la cuenta usando `python docs/probar_es04.py` para una verificación completa sin imprimir credenciales. Para repetir solicitudes sueltas con curl, disponer de un token de acceso de `POST /api/token/` en la variable local `HALLOW_ACCESS`. Usar un cliente autorizado y mantener el token fuera del repositorio.

Los ejemplos usan Git Bash. También se pueden ejecutar con `curl.exe` en PowerShell y la sintaxis de variables correspondiente.

```bash
base=https://hallow-agenda-evaluacion.vercel.app

# Gráfico disponible durante un período válido. Debe devolver HTTP 200.
curl -sS -i -H "Authorization: Bearer $HALLOW_ACCESS" "$base/api/recepcion/?days=14"

# Validación del período. Debe devolver HTTP 400.
curl -sS -i -H "Authorization: Bearer $HALLOW_ACCESS" "$base/api/recepcion/?days=2"

# Recepción en vivo. Tomar el campo revision devuelto por la primera solicitud.
# Con la misma revisión, el servidor devuelve HTTP 204 si no hay cambios en la espera.
curl -sS -i -H "Authorization: Bearer $HALLOW_ACCESS" \
  "$base/api/recepcion/?days=14&since=$HALLOW_REVISION"

# Sin JWT, la suscripción queda bloqueada con HTTP 401.
curl -sS -i "$base/api/recepcion/"
```

Para observar un HTTP 200 con nueva revisión, abrir el administrador y registrar una entrada o salida mientras la petición con revisión está esperando. Los cambios sólo deben hacerse en la instancia de evaluación.
