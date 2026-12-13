"""Authenticated live reception counters and daily visit statistics."""

import hashlib
import json
import re
from datetime import datetime, time, timedelta
from time import monotonic, sleep
from zoneinfo import ZoneInfo

from django.db import close_old_connections
from django.db.models import Count, Q
from django.db.models.functions import TruncDate
from django.utils import timezone
from django.utils.cache import add_never_cache_headers
from rest_framework.exceptions import ValidationError
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from .api import ReceptionPermissions
from .models import Visita

SANTIAGO = ZoneInfo("America/Santiago")
PERIODS = {"7": 7, "14": 14, "30": 30}
WAIT_SECONDS = 8
CHECK_SECONDS = 2


def snapshot(days):
    today = timezone.localdate(timezone=SANTIAGO)
    first = today - timedelta(days=days - 1)
    start = datetime.combine(first, time.min, tzinfo=SANTIAGO)
    end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=SANTIAGO)
    in_range = Q(hora_entrada__gte=start, hora_entrada__lt=end)
    open_visit = Q(hora_salida__isnull=True)
    groups = (
        Visita.objects.filter(in_range | open_visit)
        .annotate(day=TruncDate("hora_entrada", tzinfo=SANTIAGO))
        .values("day")
        .annotate(entries=Count("pk", filter=in_range), inside=Count("pk", filter=open_visit))
        .order_by()
    )
    by_day = {row["day"]: row for row in groups}
    daily = []
    for offset in range(days):
        day = first + timedelta(days=offset)
        counts = by_day.get(day, {"entries": 0, "inside": 0})
        daily.append({
            "date": day.isoformat(),
            "entries": counts["entries"],
            "closed": counts["entries"] - counts["inside"],
        })
    payload = {"inside": sum(row["inside"] for row in by_day.values()), "daily": daily}
    payload["revision"] = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    return payload


class ReceptionDashboard(APIView):
    queryset = Visita.objects.all()
    permission_classes = [ReceptionPermissions]
    renderer_classes = [JSONRenderer]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        add_never_cache_headers(response)
        return response

    def get(self, request):
        days = PERIODS.get(request.query_params.get("days", "7"))
        if days is None:
            raise ValidationError({"days": "Selecciona 7, 14 o 30 días."})
        since = request.query_params.get("since")
        if since is not None and not re.fullmatch(r"[a-f0-9]{64}", since):
            raise ValidationError({"since": "La revisión del tablero no es válida."})

        deadline = monotonic() + WAIT_SECONDS
        while True:
            payload = snapshot(days)
            if payload["revision"] != since:
                return Response(payload)
            remaining = deadline - monotonic()
            if remaining <= 0:
                return Response(status=204)
            # Release the transaction-pool connection while the subscriber waits.
            close_old_connections()
            sleep(min(CHECK_SECONDS, remaining))
