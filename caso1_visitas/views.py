# Dependencias de Django y componentes de la aplicación.
from django.core.exceptions import PermissionDenied
from django.contrib import messages
from django.contrib.auth.decorators import login_required, permission_required
from django.core.paginator import Paginator
from django.db import transaction
from django.db.models import Q, Value
from django.db.models.functions import Concat
from django.shortcuts import render, get_object_or_404, redirect
from django.utils import timezone
from django.views.decorators.cache import never_cache
from .models import Visita
from .forms import VisitaForm

from django.views.decorators.csrf import csrf_protect


VIEW_REGISTER = ('caso1_visitas.view_visita', 'caso1_visitas.view_persona')
REGISTER_VISIT = (*VIEW_REGISTER, 'caso1_visitas.add_visita', 'caso1_visitas.add_persona', 'caso1_visitas.change_persona')


# El listado y las fichas muestran datos de ambos modelos.
@never_cache
@login_required(login_url='visita_login')
@permission_required(VIEW_REGISTER, raise_exception=True)
def visita_list(request):
    visitas = Visita.objects.select_related("persona").order_by(
        "-fecha",
        "-hora_entrada",
        "-pk",
    )
    query = request.GET.get("q", "").strip()[:100]
    status = request.GET.get("estado", "")
    if status not in {"dentro", "cerrada"}:
        status = ""
    if query:
        visits_by_name = Concat("persona__nombre", Value(" "), "persona__apellido")
        rut = query.replace(".", "").replace(" ", "")
        visits_by_query = Q(visitante__icontains=query) | Q(motivo_visita__icontains=query)
        if rut:
            visits_by_query |= Q(persona__rut__icontains=rut)
        visitas = visitas.alias(visitante=visits_by_name).filter(visits_by_query)
    if status == "dentro":
        visitas = visitas.filter(Visita.presentes_en(timezone.now()))
    elif status == "cerrada":
        visitas = visitas.filter(hora_salida__lte=timezone.now())
    paginator = Paginator(visitas, 10)
    page_obj = paginator.get_page(request.GET.get("page"))
    return render(
        request,
        "visita/lista_visita.html",
        {
            "object_list": page_obj,
            "page_obj": page_obj,
            "total_visitas": paginator.count,
            "query": query,
            "status": status,
            "can_register_visit": request.user.has_perms(REGISTER_VISIT),
        },
    )


# Ficha detallada de una visita registrada.
@never_cache
@login_required(login_url='visita_login')
@permission_required(VIEW_REGISTER, raise_exception=True)
def visita_detail(request, pk):
    visita = get_object_or_404(
        Visita.objects.select_related("persona"),
        pk=pk,
    )
    return render(request, 'visita/detalle_visita.html', {'object': visita})


# El formulario también puede añadir o actualizar a la persona asociada.
@never_cache
@login_required(login_url='visita_login')
@permission_required(REGISTER_VISIT, raise_exception=True)
@csrf_protect
def visita_create(request):
    if request.method == 'POST':
        form = VisitaForm(request.POST)
        if form.is_valid():
            with transaction.atomic():
                form.save()
            messages.success(
                request,
                "La visita se registró correctamente.",
            )
            return redirect('visita_list')
        messages.error(
            request,
            "No se pudo registrar la visita. Revisa los campos marcados.",
        )
    else:
        form = VisitaForm()
    return render(request, 'visita/formulario_visita.html', {'form': form})


# La edición pública está bloqueada; el Admin conserva esta capacidad.
@csrf_protect
def visita_update(request, pk):
    raise PermissionDenied("Las visitas no se pueden editar después de registrarse.")


# La eliminación pública está bloqueada; solo se permite desde Django Admin.
@csrf_protect
def visita_delete(request, pk):
    raise PermissionDenied(
        "Los registros solo pueden eliminarse desde el panel de administración."
    )
