"""Authenticated live reception counters and daily visit statistics."""

import hashlib
import json
import re
from datetime import datetime, time, timedelta
from time import monotonic, sleep
from zoneinfo import ZoneInfo

from django.db import close_old_connections
from django.db.models import Case, Count, F, Q, When
from django.db.models.functions import TruncDate
from django.utils import timezone
from django.utils.cache import add_never_cache_headers
from rest_framework.exceptions import ValidationError
from rest_framework.pagination import PageNumberPagination
from rest_framework.renderers import JSONRenderer
from rest_framework.response import Response
from rest_framework.views import APIView

from .api import ReceptionPermissions
from .models import Visita

SANTIAGO = ZoneInfo("America/Santiago")
PERIODS = {"7": 7, "14": 14, "30": 30}
WAIT_SECONDS = 8
CHECK_SECONDS = 2


def snapshot(days, may_view_names):
    now = timezone.now()
    today = timezone.localdate(now, timezone=SANTIAGO)
    first = today - timedelta(days=days - 1)
    start = datetime.combine(first, time.min, tzinfo=SANTIAGO)
    end = datetime.combine(today + timedelta(days=1), time.min, tzinfo=SANTIAGO)
    in_range = Q(hora_entrada__gte=start, hora_entrada__lt=end, hora_entrada__lte=now)
    open_visit = Visita.presentes_en(now)
    # Keep open visits distinct and group only closed visits by day. Both
    # views then use one database snapshot even during a concurrent checkout.
    details = {"reason": Case(When(open_visit, then=F("motivo_visita")))}
    if may_view_names:
        details.update({
            "first_name": Case(When(open_visit, then=F("persona__nombre"))),
            "last_name": Case(When(open_visit, then=F("persona__apellido"))),
        })
    groups = (
        Visita.objects.filter(in_range | open_visit)
        .annotate(
            day=TruncDate("hora_entrada", tzinfo=SANTIAGO),
            active_id=Case(When(open_visit, then=F("pk"))),
            entered_at=Case(When(open_visit, then=F("hora_entrada"))),
            scheduled_exit=Case(When(open_visit, then=F("hora_salida"))),
        )
        .annotate(**details)
        .values("day", "active_id", "entered_at", "scheduled_exit", *details)
        .annotate(entries=Count("pk", filter=in_range))
        .order_by()
    )
    daily = {
        first + timedelta(days=offset): {"entries": 0, "closed": 0}
        for offset in range(days)
    }
    active_visits = []
    for row in groups:
        day = row["day"]
        is_open = row["active_id"] is not None
        if is_open:
            visit = {
                "id": row["active_id"],
                "entered_at": row["entered_at"].isoformat(),
                "reason": row["reason"],
            }
            if may_view_names:
                visit["name"] = f"{row['first_name']} {row['last_name']}"
            if row["scheduled_exit"] is not None:
                visit["scheduled_exit_at"] = row["scheduled_exit"].isoformat()
            active_visits.append(visit)
        if day in daily:
            daily[day]["entries"] += row["entries"]
            if not is_open:
                daily[day]["closed"] += row["entries"]
    active_visits.sort(key=lambda visit: (visit["entered_at"], visit["id"]))
    payload = {
        "inside": len(active_visits),
        "daily": [{"date": day.isoformat(), **counts} for day, counts in daily.items()],
        "active_visits": active_visits,
    }
    payload["revision"] = hashlib.sha256(json.dumps(payload, sort_keys=True).encode()).hexdigest()
    return payload


class ReceptionView(APIView):
    queryset = Visita.objects.all()
    permission_classes = [ReceptionPermissions]
    renderer_classes = [JSONRenderer]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        add_never_cache_headers(response)
        return response


class ReceptionDashboard(ReceptionView):
    def get(self, request):
        days = PERIODS.get(request.query_params.get("days", "7"))
        if days is None:
            raise ValidationError({"days": "Selecciona 7, 14 o 30 días."})
        since = request.query_params.get("since")
        if since is not None and not re.fullmatch(r"[a-f0-9]{64}", since):
            raise ValidationError({"since": "La revisión del tablero no es válida."})

        may_view_names = request.user.has_perm("caso1_visitas.view_persona")
        deadline = monotonic() + WAIT_SECONDS
        while True:
            payload = snapshot(days, may_view_names)
            if payload["revision"] != since:
                return Response(payload)
            remaining = deadline - monotonic()
            if remaining <= 0:
                return Response(status=204)
            # Release the transaction-pool connection while the subscriber waits.
            close_old_connections()
            sleep(min(CHECK_SECONDS, remaining))


class ReceptionHistory(ReceptionView):
    def get(self, request):
        records = self.queryset.filter(hora_salida__lte=timezone.now()).select_related("persona")
        records = records.order_by("-hora_salida", "-pk")
        pagination = PageNumberPagination()
        pagination.page_size = 16
        may_view_names = request.user.has_perm("caso1_visitas.view_persona")
        rows = []
        for visit in pagination.paginate_queryset(records, request, view=self):
            rows.append({
                "id": visit.pk,
                "entered_at": visit.hora_entrada.isoformat(),
                "exited_at": visit.hora_salida.isoformat(),
                "reason": visit.motivo_visita,
                "name": visit.persona.nombre_completo if may_view_names else "",
            })
        return pagination.get_paginated_response(rows)
