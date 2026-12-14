from datetime import date, datetime, timedelta, timezone as datetime_timezone

from django.test import Client, TestCase, override_settings
from django.utils import timezone
from django.urls import reverse
from django.db import OperationalError
from django.core.exceptions import ValidationError
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from unittest.mock import patch

from .models import Persona, Visita


class DatosAdministradosVisiblesTests(TestCase):
    def setUp(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="revision"))
        self.persona = Persona.objects.create(
            rut="12345678-5",
            nombre="Ana",
            apellido="Pérez",
        )
        self.visita = Visita.objects.create(
            persona=self.persona,
            motivo_visita="Reunión con gerencia",
            fecha=date(2026, 10, 13),
            hora_entrada=timezone.make_aware(datetime(2026, 10, 13, 10, 30)),
        )

    def test_visita_creada_en_admin_aparece_en_listado_autorizado(self):
        response = self.client.get(reverse("visita_list"))

        self.assertContains(response, "Ana")
        self.assertContains(response, "Pérez")
        self.assertContains(response, "Reunión con gerencia")
        self.assertEqual(response["Cache-Control"], "max-age=0, no-cache, no-store, must-revalidate, private")

    def test_game_player_link_only_for_staff_in_evaluation(self):
        url = reverse("visita_list")
        player = "https://browsergames.ported2browser.app/games/hollow-knight/"
        with override_settings(EVALUATION_MODE=False):
            self.assertNotContains(self.client.get(url), player)
        with override_settings(EVALUATION_MODE=True):
            self.assertContains(self.client.get(url), player)
            reader = get_user_model().objects.create_user(username="consulta")
            reader.user_permissions.set(Permission.objects.filter(
                content_type__app_label="caso1_visitas", codename__in=["view_visita", "view_persona"],
            ))
            self.client.force_login(reader)
            self.assertNotContains(self.client.get(url), player)

    def test_people_admin_keeps_search_actions_and_main_navigation(self):
        url = reverse("admin:caso1_visitas_persona_changelist")
        response = self.client.get(url)
        self.assertContains(response, 'class="ha-personas-heading"')
        self.assertContains(response, "Aplicar")
        self.assertContains(response, "Elige una acción")
        self.assertContains(response, reverse("cliente_web"))
        self.assertContains(response, "12345678-5")
        filtered = self.client.get(url, {"q": "una persona que no existe"})
        self.assertContains(filtered, "No hay personas que coincidan con la búsqueda.")

    def test_cambios_de_persona_administrada_aparecen_en_detalle(self):
        self.persona.nombre = "Beatriz"
        self.persona.save(update_fields=["nombre"])

        response = self.client.get(
            reverse("visita_detail", kwargs={"pk": self.visita.pk})
        )

        self.assertContains(response, "Beatriz")
        self.assertNotContains(response, "Ana")

    def test_register_combines_search_and_visit_status(self):
        closed = Visita.objects.create(
            persona=self.persona, motivo_visita="Acceso finalizado",
            fecha=self.visita.fecha, hora_entrada=self.visita.hora_entrada,
            hora_salida=self.visita.hora_entrada + timedelta(hours=1),
        )
        url = reverse("visita_list")
        response = self.client.get(url, {"q": "Ana Pérez", "estado": "dentro"})
        self.assertEqual(list(response.context["object_list"]), [self.visita])
        response = self.client.get(url, {"q": "12.345.678-5", "estado": "cerrada"})
        self.assertEqual(list(response.context["object_list"]), [closed])
        self.assertContains(self.client.get(url, {"q": "ninguna"}), "No hay visitas que coincidan.")


class ConexionBaseDeDatosTests(TestCase):
    def test_unavailable_database_returns_a_recoverable_page(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="recepcion"))
        with patch('caso1_visitas.views.Visita.objects.select_related', side_effect=OperationalError('offline')):
            response = self.client.get(reverse('visita_list'))
        self.assertEqual(response.status_code, 503)
        self.assertContains(response, 'Volver a intentar', status_code=503)
        self.assertEqual(response['Retry-After'], '30')

    def test_create_and_view_a_visit(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="recepcion"))
        response = self.client.post(reverse('visita_create'), {
            'nombre': 'Ana',
            'apellido': 'Perez',
            'rut': '12345678-5',
            'motivo_visita': 'Reunion',
            'fecha': '2026-10-13',
            'hora_entrada': '2026-10-13T10:30',
        })
        self.assertRedirects(response, reverse('visita_list'))
        visita = Visita.objects.get()
        self.assertContains(self.client.get(reverse('visita_detail', args=[visita.pk])), 'Reunion')

    def test_register_combines_date_with_time_only_input(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="recepcion"))
        url = reverse("visita_create")
        self.assertContains(self.client.get(url), 'type="time"')
        response = self.client.post(url, {
            "nombre": "Ana", "apellido": "Perez", "rut": "12345678-5",
            "motivo_visita": "Reunion", "fecha": "2026-10-13", "hora_entrada": "10:30",
        })
        self.assertRedirects(response, reverse("visita_list"))
        entered = timezone.localtime(Visita.objects.get().hora_entrada)
        self.assertEqual(entered.isoformat(timespec="minutes"), "2026-10-13T10:30-03:00")

    def test_admin_and_api_pages_render(self):
        admin = get_user_model().objects.create_superuser(username='adminprueba', password='prueba')
        self.client.force_login(admin)
        for url in ['/admin/', '/admin/caso1_visitas/', '/api/', '/api/auth/', '/api/token/', '/api/token/refresh/']:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url, HTTP_ACCEPT='text/html').status_code, 200)

    def test_ambience_is_available_on_public_admin_and_browsable_api(self):
        urls = ['/visitas/acceso/', '/admin/login/', '/api/visitas/']
        for url in urls:
            with self.subTest(url=url):
                response = self.client.get(url, HTTP_ACCEPT='text/html')
                self.assertIn(response.status_code, (200, 401))
                self.assertContains(response, 'js/reproductor.js', status_code=response.status_code)
                self.assertContains(response, 'js/escenario.js', status_code=response.status_code)
                self.assertContains(response, 'ambiente-hallownest.mp3', status_code=response.status_code)

    def test_dashboard_shows_real_counts(self):
        user = get_user_model().objects.create_superuser(username='gestor', password='ClaveLargaSegura123!')
        person = Persona.objects.create(rut='12345678-5', nombre='Ana', apellido='Perez')
        Visita.objects.create(persona=person, motivo_visita='Reunion', fecha=timezone.localdate(), hora_entrada=timezone.now())
        self.client.force_login(user)
        response = self.client.get('/admin/')
        summary = response.context['resumen_admin']
        self.assertEqual(summary['visitas']['total'], 1)
        self.assertEqual(summary['visitas']['hoy'], 1)
        self.assertEqual(summary['visitas']['activas'], 1)
        self.assertEqual(summary['visitas']['finalizadas'], 0)
        self.assertEqual(summary['personas'], 1)
        self.assertContains(response, 'Ana Perez')

    def test_dashboard_does_not_expose_stats_without_permissions(self):
        user = get_user_model().objects.create_user(username='limitado', password='ClaveLargaSegura123!', is_staff=True)
        self.client.force_login(user)
        response = self.client.get('/admin/')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.context['resumen_admin'], {})
        self.assertNotContains(response, 'Visitas recientes')

    def test_dashboard_limits_summary_to_authorized_model(self):
        user = get_user_model().objects.create_user(username='personas', password='ClaveLargaSegura123!', is_staff=True)
        user.user_permissions.add(Permission.objects.get(content_type__app_label='caso1_visitas', codename='view_persona'))
        Persona.objects.create(rut='12345678-5', nombre='Ana', apellido='Perez')
        self.client.force_login(user)
        response = self.client.get('/admin/')
        self.assertEqual(response.context['resumen_admin']['personas'], 1)
        self.assertNotIn('visitas', response.context['resumen_admin'])
        self.assertNotContains(response, 'Visitas recientes')

    def test_admin_action_and_jwt_access(self):
        user = get_user_model().objects.create_superuser(username='gestor', password='ClaveLargaSegura123!')
        person = Persona.objects.create(rut='12345678-5', nombre='Ana', apellido='Perez')
        visit = Visita.objects.create(persona=person, motivo_visita='Reunion', fecha=timezone.localdate(), hora_entrada=timezone.now())
        future = Visita.objects.create(persona=person, motivo_visita='Futura', fecha=timezone.localdate(), hora_entrada=timezone.now() + timedelta(hours=1))
        self.client.force_login(user)
        response = self.client.post('/admin/caso1_visitas/visita/', {'action':'marcar_salida', '_selected_action':[visit.pk, future.pk]})
        self.assertEqual(response.status_code, 302)
        visit.refresh_from_db()
        self.assertIsNotNone(visit.hora_salida)
        future.refresh_from_db()
        self.assertIsNone(future.hora_salida)
        token_response = self.client.post('/api/token/', data={'username':'gestor','password':'ClaveLargaSegura123!'}, content_type='application/json')
        self.assertEqual(token_response.status_code, 200)
        token = token_response.json()['access']
        response = self.client.get('/api/visitas/', HTTP_AUTHORIZATION='Bearer ' + token)
        self.assertEqual(response.status_code, 200)

    def test_admin_view_only_cannot_register_departures(self):
        user = get_user_model().objects.create_user(username='admin-lectura', is_staff=True)
        user.user_permissions.add(Permission.objects.get(content_type__app_label='caso1_visitas', codename='view_visita'))
        self.client.force_login(user)
        person = Persona.objects.create(rut='12345678-5', nombre='Ana', apellido='Perez')
        visit = Visita.objects.create(persona=person, motivo_visita='Prueba', fecha=timezone.localdate(), hora_entrada=timezone.now())
        self.assertNotContains(self.client.get('/admin/caso1_visitas/visita/'), 'Marcar salida de las visitas seleccionadas')
        self.client.post('/admin/caso1_visitas/visita/', {'action':'marcar_salida', '_selected_action':[visit.pk]})
        visit.refresh_from_db()
        self.assertIsNone(visit.hora_salida)

    def test_visit_date_validation_uses_santiago_day(self):
        visit = Visita(fecha=date(2026, 12, 13), hora_entrada=datetime(2026, 12, 13, 1, tzinfo=datetime_timezone.utc))
        with self.assertRaises(ValidationError) as error:
            visit.clean()
        self.assertIn('hora_entrada', error.exception.message_dict)

    def test_previous_utc_record_can_still_be_updated(self):
        person = Persona.objects.create(rut='12345678-5', nombre='Ana', apellido='Perez')
        visit = Visita.objects.create(
            persona=person, fecha=date(2026, 12, 13),
            hora_entrada=datetime(2026, 12, 13, 1, tzinfo=datetime_timezone.utc),
            motivo_visita='Registro anterior',
        )
        visit.motivo_visita = 'Motivo corregido'
        visit.clean()
        visit.hora_entrada += timedelta(minutes=15)
        with self.assertRaises(ValidationError):
            visit.clean()

    def test_login_password_change_and_logout(self):
        user = get_user_model().objects.create_superuser(username='adminlocal', password='ClaveInicialSegura123!')
        self.assertTrue(self.client.login(username='adminlocal', password='ClaveInicialSegura123!'))
        self.assertEqual(self.client.get('/admin/password_change/').status_code, 200)
        response = self.client.post('/admin/password_change/', {
            'old_password':'ClaveInicialSegura123!',
            'new_password1':'OtraClaveSegura456!',
            'new_password2':'OtraClaveSegura456!',
        })
        self.assertEqual(response.status_code, 302)
        user.refresh_from_db()
        self.assertTrue(user.check_password('OtraClaveSegura456!'))
        self.assertEqual(self.client.post('/admin/logout/').status_code, 200)
        self.assertEqual(self.client.get('/admin/').status_code, 302)

    def test_rut_validation_and_public_edit_restriction(self):
        self.client.force_login(get_user_model().objects.create_superuser(username="recepcion"))
        response = self.client.post(reverse('visita_create'), {
            'nombre':'Ana', 'apellido':'Perez', 'rut':'12345678-0',
            'motivo_visita':'Reunion', 'fecha':'2026-11-16', 'hora_entrada':'2026-11-16T12:00',
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, 'dígito verificador')
        self.assertFalse(Visita.objects.exists())
        self.assertEqual(self.client.get('/visitas/1/editar/').status_code, 403)


class PermisosRegistroTests(TestCase):
    def test_anonymous_users_cannot_access_list_detail_or_creation(self):
        for url in ['/visitas/', '/visitas/1/', '/visitas/nuevo/']:
            with self.subTest(url=url):
                response = self.client.get(url)
                self.assertRedirects(response, '/visitas/acceso/?next=' + url)
                self.assertIn('no-store', response['Cache-Control'])

    def test_view_permissions_without_admin_access_allow_reading_but_not_creating(self):
        user = get_user_model().objects.create_user(username='consulta', password='LecturaSegura123!')
        view_permissions = Permission.objects.filter(
            content_type__app_label='caso1_visitas',
            codename__in=['view_persona', 'view_visita'],
        )
        user.user_permissions.set(view_permissions)
        response = self.client.post(reverse('visita_login'), {
            'username': 'consulta',
            'password': 'LecturaSegura123!',
            'next': '/visitas/',
        })
        self.assertRedirects(response, reverse('visita_list'))
        self.assertEqual(self.client.get(reverse('visita_create')).status_code, 403)
        self.assertEqual(self.client.post(reverse('visita_create'), {}).status_code, 403)
        self.assertRedirects(self.client.post(reverse('visita_logout')), reverse('visita_login'))

    def test_account_without_permissions_cannot_read_records(self):
        user = get_user_model().objects.create_user(username='sin-permisos')
        self.client.force_login(user)
        self.assertEqual(self.client.get(reverse('visita_list')).status_code, 403)
        self.assertEqual(self.client.get(reverse('visita_detail', args=[1])).status_code, 403)


class ReceptionAccessTests(TestCase):
    def test_session_panel_requires_login_and_csrf_and_accepts_bearer_api(self):
        client = Client(enforce_csrf_checks=True)
        panel_url = reverse('cliente_web')
        token_url = reverse('cliente_session')
        self.assertRedirects(client.get(panel_url), '/visitas/acceso/?next=/cliente/')
        user = get_user_model().objects.create_user(username='consulta')
        client.force_login(user)
        self.assertRedirects(client.get(panel_url), '/static/cliente/index.html', fetch_redirect_response=False)
        csrf = client.cookies['csrftoken'].value
        self.assertEqual(client.post(token_url).status_code, 403)
        self.assertEqual(client.get(token_url).status_code, 405)
        response = client.post(token_url, HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200)
        self.assertIn('no-store', response['Cache-Control'])
        self.assertNotIn('refresh', response.json())
        identity = client.get('/api/me/', HTTP_AUTHORIZATION='Bearer ' + response.json()['access'])
        self.assertEqual(identity.json()['username'], 'consulta')
        client.post(reverse('visita_logout'), HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(client.post(token_url, HTTP_X_CSRFTOKEN=csrf).status_code, 401)

    def test_demo_shortcut_from_production_uses_only_the_evaluation_origin(self):
        url = reverse('visita_login') + '?next=/cliente/'
        response = self.client.get(url)
        self.assertContains(response, 'Usar credenciales de acceso rápido')
        self.assertNotContains(response, 'evaluation-credentials')
        response = self.client.post(url, {'username': 'Tomas', 'password': 'ejemplo', 'next': '/cliente/'})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.url, 'https://hallow-agenda-evaluacion.vercel.app/visitas/acceso/?acceso=rapido&next=%2Fcliente%2F')

    @override_settings(EVALUATION_MODE=True, EVALUATION_USERNAME='Tomas', EVALUATION_PASSWORD='Demo')
    def test_demo_login_unified_but_admin_still_requires_staff(self):
        get_user_model().objects.create_user(username='consulta', password='Prueba123!')
        login_url = reverse('admin:login')
        self.assertContains(self.client.get(login_url), 'evaluation-credentials')
        response = self.client.post(login_url, {'username': 'consulta', 'password': 'Prueba123!', 'next': '/admin/'})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('_auth_user_id', self.client.session)
