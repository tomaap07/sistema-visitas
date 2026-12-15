# Dependencias del panel administrativo y sus mensajes.
from django.contrib import admin
from django.contrib import messages
from django.core.exceptions import ValidationError
from django import forms
from django.db.models import Count
from django.utils import timezone

from .models import Persona, Visita
from .validators import normalizar_rut, validar_nombre


# Identidad visible en el encabezado y el título del panel administrativo.
admin.site.site_header = "Recepción & visitas"
admin.site.site_title = "Recepción & visitas"
admin.site.index_title = "Panel de control de visitas"
admin.site.enable_nav_sidebar = False


# Acción masiva para registrar la salida de visitas pendientes.
@admin.action(permissions=["change"], description="Marcar salida de las visitas seleccionadas")
def marcar_salida(modeladmin, request, queryset):
    now = timezone.now()
    actualizadas = queryset.filter(Visita.presentes_en(now)).update(hora_salida=now)

    if actualizadas:
        modeladmin.message_user(
            request,
            f"Se marcó la salida de {actualizadas} visita(s).",
            messages.SUCCESS,
        )
    else:
        modeladmin.message_user(
            request,
            "Las visitas seleccionadas ya cerraron o todavía no han entrado.",
            messages.WARNING,
        )


# Formulario administrativo con las mismas reglas de nombres.
class PersonaAdminForm(forms.ModelForm):
    nombre = forms.CharField(
        max_length=50,
        strip=False,
        validators=[validar_nombre],
    )
    apellido = forms.CharField(
        max_length=50,
        strip=False,
        validators=[validar_nombre],
    )

    class Meta:
        model = Persona
        fields = "__all__"


class ReceptionModelAdmin(admin.ModelAdmin):
    def get_action_choices(self, request, default_choices=None, **kwargs):
        if default_choices is None:
            default_choices = [("", "Elige una acción")]
        return super().get_action_choices(request, default_choices, **kwargs)


# Administración de personas, búsquedas y cantidad de visitas.
@admin.register(Persona)
class PersonaAdmin(ReceptionModelAdmin):
    form = PersonaAdminForm
    search_help_text = "Nombre, apellido o RUT"
    change_list_template = "admin/personas_change_list.html"
    list_display = ("rut", "nombre_completo", "cantidad_visitas") # muestra la lista con las variables ingresadas
    search_fields = ("rut", "nombre", "apellido") # Busqueda por rut, nombre y apellido
    ordering = ("rut",) # Ordena por rut
    list_per_page = 25

    def get_queryset(self, request):
        return super().get_queryset(request).annotate(visitas_total=Count("visitas"))

    # El RUT no cambia después de crear una persona relacionada.
    def get_readonly_fields(self, request, obj=None):
        # El RUT identifica a la persona y no debe cambiarse después de crearla.
        return ("rut",) if obj else ()

    @admin.display(description="Visitas", ordering="visitas_total")
    def cantidad_visitas(self, obj):
        return obj.visitas_total

    @admin.display(description="Nombre completo")
    def nombre_completo(self, obj):
        return obj.nombre_completo


# Administración de visitas, filtros, búsqueda y acciones masivas.
@admin.register(Visita)
class VisitaAdmin(ReceptionModelAdmin):
    change_list_template = "admin/visitas_change_list.html"
    list_display = ("nombre", "rut", "motivo_visita", "fecha", "hora_entrada", "hora_salida", "estado",
    )
    search_fields = ("persona__nombre", "persona__rut", "motivo_visita")
    search_help_text = "Persona, RUT o motivo"
    list_filter = ("fecha",)
    date_hierarchy = "fecha"
    ordering = ("-fecha", "-hora_entrada")
    list_per_page = 25
    actions = (marcar_salida,)
    list_select_related = ("persona",)
    autocomplete_fields = ("persona",)

    def get_readonly_fields(self, request, obj=None):
        return ()

    # Permite buscar por RUT incluso con puntos o sin guion.
    def get_search_results(self, request, queryset, search_term):
        queryset, use_distinct = super().get_search_results(
            request,
            queryset,
            search_term,
        )
        try:
            rut = normalizar_rut(search_term)
        except ValidationError:
            return queryset, use_distinct

        return (
            queryset | self.model.objects.filter(persona__rut=rut),
            use_distinct,
        )

    # Muestra visualmente si la persona continúa dentro del recinto.
    @admin.display(description="Estado", ordering="hora_salida")
    def estado(self, obj):
        return obj.estado_recepcion
