from datetime import timedelta

from django.conf import settings
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from caso1_visitas.models import Persona, Visita


class Command(BaseCommand):
    help = "Prepara la cuenta y los registros ficticios del sitio de evaluación."

    @transaction.atomic
    def handle(self, *args, **options):
        if not settings.EVALUATION_MODE or not settings.EVALUATION_USERNAME or not settings.EVALUATION_PASSWORD:
            raise CommandError("Configura primero la instancia aislada de evaluación.")

        account, _ = get_user_model().objects.get_or_create(username=settings.EVALUATION_USERNAME)
        account.is_active = True
        account.is_staff = True
        account.is_superuser = False
        account.set_password(settings.EVALUATION_PASSWORD)
        account.save()
        account.user_permissions.set(
            Permission.objects.filter(
                content_type__app_label="caso1_visitas",
                content_type__model__in=["persona", "visita"],
            )
        )

        visitors = [
            ("12.345.678-5", "Elena", "Prueba"),
            ("11.111.111-1", "Bruno", "Prueba"),
            ("22.222.222-2", "Camila", "Prueba"),
        ]
        now = timezone.now().replace(second=0, microsecond=0)
        for index, (rut, nombre, apellido) in enumerate(visitors):
            persona, _ = Persona.objects.get_or_create(rut=rut, defaults={"nombre": nombre, "apellido": apellido})
            for day in range(index, 7, index + 1):
                start = now - timedelta(days=day, minutes=45)
                reason = f"Demostración · registro {index + 1}-{day + 1}"
                Visita.objects.get_or_create(
                    persona=persona,
                    motivo_visita=reason,
                    defaults={
                        "fecha": start.date(),
                        "hora_entrada": start,
                        "hora_salida": start + timedelta(minutes=20) if day else None,
                    },
                )
        self.stdout.write(self.style.SUCCESS("Cuenta y registros de evaluación preparados."))
