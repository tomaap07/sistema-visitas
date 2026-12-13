"""Verify the ES04 deployment over HTTPS without writing visit data."""

import getpass
import json
import sys
import time
from urllib.error import HTTPError
from urllib.parse import urlparse
from urllib.request import Request, urlopen


def main():
    base = sys.argv[1].rstrip("/") if len(sys.argv) == 2 else ""
    if urlparse(base).scheme != "https":
        raise SystemExit("Uso: python docs/probar_es04.py https://host.vercel.app")
    username = input("Usuario: ")
    password = getpass.getpass("Contraseña: ")

    def fetch(path, *, payload=None, token=None, origin=None):
        headers = {"Accept": "application/json"}
        if token:
            headers["Authorization"] = "Bearer " + token
        if origin:
            headers["Origin"] = origin
        if payload:
            headers["Content-Type"] = "application/json"
        req = Request(base + path, data=json.dumps(payload).encode() if payload else None, headers=headers)
        try:
            response = urlopen(req, timeout=30)
        except HTTPError as error:
            response = error
        with response:
            body = response.read()
            return response.status, json.loads(body) if body else None, response.headers

    status, tokens, _ = fetch("/api/token/", payload={"username": username, "password": password})
    if status != 200:
        raise SystemExit(f"Inicio de sesión fallido: HTTP {status}")
    access = tokens["access"]
    status, _, _ = fetch("/api/token/refresh/", payload={"refresh": tokens["refresh"]})
    assert status == 200, status
    print("JWT y renovación: HTTP 200")

    path = "/api/recepcion/"
    anonymous, _, _ = fetch(path)
    assert anonymous == 401, anonymous
    bad_cursor, _, _ = fetch(path + "?since=invalid", token=access)
    assert bad_cursor == 400, bad_cursor
    print("Recepción en vivo: HTTP 401 sin JWT y HTTP 400 con revisión inválida")

    status, snapshot, headers = fetch(path + "?days=7", token=access)
    assert status == 200 and "no-store" in headers["Cache-Control"], status
    assert len(snapshot["daily"]) == 7
    assert snapshot["inside"] >= 0
    start = time.monotonic()
    status, changed, _ = fetch(path + "?days=7&since=" + snapshot["revision"], token=access)
    assert status == 204 or (status == 200 and changed["revision"] != snapshot["revision"]), status
    print(f"Recepción en vivo: HTTP {status} con revisión anterior ({time.monotonic()-start:.1f}s)")

    status, data, _ = fetch(path + "?days=30", token=access)
    assert status == 200 and len(data["daily"]) == 30, status
    assert all(set(row) == {"date", "entries", "closed"} and 0 <= row["closed"] <= row["entries"] for row in data["daily"])
    invalid_period, _, _ = fetch(path + "?days=3", token=access)
    assert invalid_period == 400, invalid_period
    print("Gráfico: HTTP 200 con 30 días y HTTP 400 con período inválido")

    if urlparse(base).hostname == "sistema-visitas-kohl.vercel.app":
        client = "https://sistema-visitas-cliente.vercel.app"
        status, _, headers = fetch(path, token=access, origin=client)
        assert status == 200 and headers["Access-Control-Allow-Origin"] == client
        print("Cliente externo: origen CORS autorizado")


if __name__ == "__main__":
    main()
