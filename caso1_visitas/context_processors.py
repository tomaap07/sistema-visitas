"""Small, permission-aware summary for the administration landing page."""
from django.conf import settings
from django.db.models import Count, Q
from django.urls import reverse
from django.utils import timezone

from .models import Persona, Visita


def enlace_juego_evaluacion(request):
    return {"mostrar_juego_evaluacion": settings.EVALUATION_MODE and request.user.is_staff}


def resumen_admin(request):
    if request.path != reverse('admin:index') or not request.user.is_authenticated or not request.user.is_staff:
        return {}

    summary = {}
    if request.user.has_perm('caso1_visitas.view_visita') or request.user.has_perm('caso1_visitas.change_visita'):
        now = timezone.now()
        summary['visitas'] = Visita.objects.aggregate(
            total=Count('pk'),
            hoy=Count('pk', filter=Q(fecha=timezone.localdate())),
            activas=Count('pk', filter=Visita.presentes_en(now)),
            finalizadas=Count('pk', filter=Q(hora_salida__lte=now)),
        )
        summary['recientes'] = list(
            Visita.objects.select_related('persona').order_by('-hora_entrada')[:5]
        )
    if request.user.has_perm('caso1_visitas.view_persona') or request.user.has_perm('caso1_visitas.change_persona'):
        summary['personas'] = Persona.objects.count()
    return {'resumen_admin': summary}
