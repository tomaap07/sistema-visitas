from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.test import TestCase
from django.urls import reverse

from .models import Persona


class ReceptionAssistantTests(TestCase):
    def setUp(self):
        self.url = reverse("reception_assistant")
        self.staff = get_user_model().objects.create_user(username="recepcion-ia", is_staff=True)
        self.staff.user_permissions.add(*Permission.objects.filter(
            content_type__app_label="caso1_visitas",
            codename__in=("view_persona", "view_visita", "delete_persona"),
        ))

    def test_requires_reception_permissions(self):
        self.assertEqual(self.client.get(self.url).status_code, 302)
        self.client.force_login(get_user_model().objects.create_user(username="staff", is_staff=True))
        self.assertEqual(self.client.get(self.url).status_code, 403)

    @patch.dict("os.environ", {"GROQ_API_KEY": "test"})
    @patch("caso1_visitas.assistant.groq_intent")
    def test_prepares_deletion_without_mutation(self, groq):
        person = Persona.objects.create(rut="123456785", nombre="Ana", apellido="Pérez")
        groq.return_value = {"action": "delete_person", "person": "Ana Pérez", "reason": "", "answer": ""}
        self.client.force_login(self.staff)
        response = self.client.post(self.url, {"message": "Borra a Ana Pérez"})
        self.assertContains(response, reverse("admin:caso1_visitas_persona_delete", args=[person.pk]))
        self.assertTrue(Persona.objects.filter(pk=person.pk).exists())
        self.assertIn("daily", groq.call_args.args[2])

    @patch.dict("os.environ", {"GROQ_API_KEY": "test"})
    @patch("caso1_visitas.assistant.groq_intent")
    def test_greeting_and_follow_up(self, groq):
        groq.return_value = {"action": "help", "person": "", "reason": "", "answer": "Una explicación breve."}
        self.client.force_login(self.staff)
        first = self.client.post(self.url, {"message": "¡Hola!"})
        self.assertContains(first, "¡Hola, recepcion-ia!")
        groq.assert_not_called()
        follow_up = self.client.post(self.url, {"message": "Explícame qué es un eclipse"})
        self.assertContains(follow_up, "Una explicación breve.")
        self.assertEqual(groq.call_args.args[3][0]["message"], "¡Hola!")
        self.client.post(self.url, {"reset": "1"})
        self.assertNotContains(self.client.get(self.url), "Una explicación breve.")

    @patch.dict("os.environ", {"GROQ_API_KEY": "test"})
    @patch("caso1_visitas.assistant.groq_intent")
    def test_external_reader_cannot_prepare_mutations_even_with_model_output(self, groq):
        from rest_framework_simplejwt.tokens import AccessToken

        reader = get_user_model().objects.create_user(username="cliente-ia")
        reader.user_permissions.set(self.staff.user_permissions.all())
        person = Persona.objects.create(rut="123456785", nombre="Ana", apellido="Pérez")
        url = reverse("reception_assistant_api")
        self.assertEqual(self.client.post(url, {"message": "Hola"}).status_code, 401)
        groq.return_value = {"action": "delete_person", "person": "Ana Pérez", "reason": "", "answer": ""}
        data = {"message": "Borra a Ana Pérez"}
        response = self.client.post(url, data, HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(reader)}")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["links"], [])
        self.assertEqual(response.json()["rows"], [])
        self.assertIn("Tu acceso es de consulta", response.json()["reply"])
        response = self.client.post(url, data, HTTP_AUTHORIZATION=f"Bearer {AccessToken.for_user(self.staff)}")
        self.assertTrue(response.json()["links"])
        self.assertTrue(Persona.objects.filter(pk=person.pk).exists())
