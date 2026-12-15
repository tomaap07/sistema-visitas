from datetime import datetime, timedelta, timezone
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.db import OperationalError
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from .models import Persona, Visita


class ReceptionDashboardTests(APITestCase):
    url = "/api/recepcion/"
    now = datetime(2026, 12, 13, 1, 0, tzinfo=timezone.utc)

    @classmethod
    def setUpTestData(cls):
        cls.viewer = get_user_model().objects.create_user(username="recepcion")
        permission = Permission.objects.get(codename="view_visita", content_type__app_label="caso1_visitas")
        cls.viewer.user_permissions.add(permission)
        cls.no_permission = get_user_model().objects.create_user(username="sin-permiso")
        cls.person = Persona.objects.create(rut="12345678-5", nombre="Ana", apellido="Pérez")

    def authenticate(self, user):
        access = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {access}")

    def make_visit(self, age=0, closed=False):
        start = self.now - timedelta(days=age, minutes=30 if closed else 0)
        return Visita.objects.create(
            persona=self.person,
            motivo_visita="Reunión",
            fecha=start.date(),
            hora_entrada=start,
            hora_salida=start + timedelta(minutes=15) if closed else None,
        )

    def test_rejects_anonymous_and_accounts_without_visit_permissions(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        self.authenticate(self.no_permission)
        self.assertEqual(self.client.get(self.url).status_code, 403)

    def test_groups_dates_in_santiago_and_counts_older_open_visits(self):
        self.authenticate(self.viewer)
        active = self.make_visit()
        self.make_visit(closed=True)
        older = self.make_visit(age=9)
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        self.assertIn("no-store", response["Cache-Control"])
        data = response.json()
        self.assertEqual(data["inside"], 2)
        self.assertEqual(len(data["daily"]), 7)
        self.assertEqual(data["daily"][-1], {"date": "2026-12-12", "entries": 2, "closed": 1})
        self.assertEqual(data["active_visits"], [
            {"id": older.pk, "entered_at": older.hora_entrada.isoformat(), "reason": "Reunión"},
            {"id": active.pk, "entered_at": active.hora_entrada.isoformat(), "reason": "Reunión"},
        ])
        self.assertNotContains(response, "12345678-5")
        self.assertNotContains(response, "Ana")

    def test_active_visit_shows_name_with_person_permission(self):
        self.viewer.user_permissions.add(Permission.objects.get(
            codename="view_persona", content_type__app_label="caso1_visitas",
        ))
        self.authenticate(self.viewer)
        self.make_visit()
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            response = self.client.get(self.url)
        self.assertEqual(response.json()["active_visits"][0]["name"], "Ana Pérez")
        self.assertNotContains(response, self.person.rut)

    def test_active_visits_change_revision_without_changing_daily_totals(self):
        self.authenticate(self.viewer)
        visit = self.make_visit()
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            first = self.client.get(self.url).json()
            visit.hora_entrada -= timedelta(minutes=5)
            visit.save(update_fields=["hora_entrada"])
            changed = self.client.get(self.url, {"since": first["revision"]}).json()
        self.assertEqual(first["daily"], changed["daily"])
        self.assertEqual(first["inside"], changed["inside"])
        self.assertNotEqual(first["active_visits"], changed["active_visits"])
        self.assertNotEqual(first["revision"], changed["revision"])

    def test_validates_period_and_cursor_and_allows_independent_client(self):
        self.authenticate(self.viewer)
        origin = "https://sistema-visitas-cliente.vercel.app"
        for params in ({"days": 3}, {"since": "invalid"}):
            response = self.client.get(self.url, params, HTTP_ORIGIN=origin)
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response["Access-Control-Allow-Origin"], origin)
        self.assertEqual(len(self.client.get(self.url, {"days": 30}).json()["daily"]), 30)

    def test_idle_poll_and_live_change_after_new_visit_or_checkout(self):
        self.authenticate(self.viewer)
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            cursor = self.client.get(self.url).json()["revision"]
            with patch("caso1_visitas.dashboard.WAIT_SECONDS", 0):
                self.assertEqual(self.client.get(self.url, {"since": cursor}).status_code, 204)
            visit = self.make_visit()
            created = self.client.get(self.url, {"since": cursor}).json()
            self.assertEqual(created["inside"], 1)
            visit.hora_salida = self.now
            visit.save(update_fields=["hora_salida"])
            closed = self.client.get(self.url, {"since": created["revision"]}).json()
            self.assertEqual(closed["inside"], 0)
            self.assertEqual(closed["active_visits"], [])
            self.assertEqual(closed["daily"][-1]["closed"], 1)

    def test_scheduled_visit_enters_and_leaves_at_its_times_without_writes(self):
        self.authenticate(self.viewer)
        visit = self.make_visit()
        visit.hora_entrada = self.now + timedelta(minutes=1)
        visit.hora_salida = self.now + timedelta(minutes=2)
        visit.save(update_fields=["hora_entrada", "hora_salida"])
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            before = self.client.get(self.url).json()
        self.assertEqual(before["inside"], 0)
        self.assertEqual(before["daily"][-1]["entries"], 0)
        with patch("caso1_visitas.dashboard.timezone.now", return_value=visit.hora_entrada):
            inside = self.client.get(self.url, {"since": before["revision"]}).json()
        self.assertEqual(inside["inside"], 1)
        self.assertEqual(inside["active_visits"], [{
            "id": visit.pk, "entered_at": visit.hora_entrada.isoformat(),
            "scheduled_exit_at": visit.hora_salida.isoformat(), "reason": "Reunión",
        }])
        with patch("caso1_visitas.dashboard.timezone.now", return_value=visit.hora_salida):
            after = self.client.get(self.url, {"since": inside["revision"]}).json()
        self.assertEqual(after["inside"], 0)
        self.assertEqual(after["daily"][-1]["closed"], 1)

    def test_database_failure_returns_retryable_response(self):
        self.authenticate(self.viewer)
        with patch("caso1_visitas.dashboard.snapshot", side_effect=OperationalError("offline")):
            response = self.client.get(self.url)
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response["Retry-After"], "30")

    def test_history_paginates_completed_visits_and_limits_person_data(self):
        url = self.url + "historial/"
        self.assertEqual(self.client.get(url).status_code, 401)
        self.authenticate(self.no_permission)
        self.assertEqual(self.client.get(url).status_code, 403)
        self.authenticate(self.viewer)
        ended = [self.make_visit(age=day, closed=True) for day in range(18)]
        self.make_visit()
        scheduled = self.make_visit()
        scheduled.hora_salida = self.now + timedelta(hours=1)
        scheduled.save(update_fields=["hora_salida"])
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            first = self.client.get(url)
            second = self.client.get(url, {"page": 2})
        self.assertEqual(first.status_code, 200)
        self.assertIn("no-store", first["Cache-Control"])
        self.assertEqual(first.json()["count"], 18)
        self.assertEqual(len(first.json()["results"]), 16)
        self.assertEqual([row["id"] for row in second.json()["results"]], [v.pk for v in ended[16:]])
        self.assertEqual(first.json()["results"][0]["name"], "")
        self.viewer.user_permissions.add(Permission.objects.get(
            codename="view_persona", content_type__app_label="caso1_visitas",
        ))
        with patch("caso1_visitas.dashboard.timezone.now", return_value=self.now):
            named = self.client.get(url)
        self.assertEqual(named.json()["results"][0]["name"], "Ana Pérez")
        self.assertNotContains(named, self.person.rut)
