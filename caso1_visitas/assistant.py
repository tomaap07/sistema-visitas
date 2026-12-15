"""Staff-only reception assistant. Writes use the existing Django admin forms."""

import json
import logging
import os
import re
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from django import forms
from django.contrib import admin
from django.contrib.admin.utils import quote
from django.core import signing
from django.core.exceptions import PermissionDenied
from django.db.models import Value
from django.db.models.functions import Concat
from django.shortcuts import redirect, render
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.cache import never_cache
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from django.views.decorators.clickjacking import xframe_options_sameorigin
from django.views.decorators.http import require_http_methods

from .dashboard import SANTIAGO, snapshot
from .models import Persona, Visita


logger = logging.getLogger(__name__)


class AssistantForm(forms.Form):
    message = forms.CharField(
        label="Mensaje", max_length=500,
        widget=forms.Textarea(attrs={"rows": 3, "placeholder": "Resume las visitas de los últimos 7 días"}),
    )


def groq_intent(key, message, stats, recent_messages=()):
    instructions = (
        "Eres un asistente conversacional general en español, con acceso a funciones de recepción. Devuelve exclusivamente un objeto JSON "
        "con action, person, reason y answer, todos cadenas. Acciones válidas: "
        "summary, active, people, visits, add_person, add_visit, delete_person, help. "
        "Para summary, responde en español usando solo las cifras de los últimos 7 días suministradas. "
        "Para las demás acciones extrae el nombre completo en person y el motivo en reason si existen. "
        "Para help responde directamente con una respuesta útil: saludos, preguntas generales, redacción, explicaciones o código. No remitas todo a recepción. "
        "Usa los mensajes anteriores para interpretar referencias, pero actúa solo sobre el último. "
        "Usa las cifras incluidas solo para preguntas sobre recepción. No afirmes que navegaste, ejecutaste código o guardaste registros."
    )
    messages = [{"role": "system", "content": instructions + "\nEstadísticas: " + json.dumps(stats)}]
    for turn in [*recent_messages, {"message": message}]:
        text = re.sub(r"\b[\d.]{7,12}-?[\dkK]\b", "[identificador omitido]", turn["message"])
        messages.append({"role": "user", "content": text})
        if turn.get("general"):
            answer = re.sub(r"\b[\d.]{7,12}-?[\dkK]\b", "[identificador omitido]", turn["reply"])[:2000]
            messages.append({
                "role": "assistant",
                "content": json.dumps({"action": "help", "person": "", "reason": "", "answer": answer}),
            })
    payload = {
        "model": os.getenv("GROQ_MODEL", "openai/gpt-oss-20b"),
        "response_format": {"type": "json_object"},
        "temperature": 0.1,
        "max_completion_tokens": 2048,
        "messages": messages,
    }
    if payload["model"] in {"openai/gpt-oss-20b", "openai/gpt-oss-120b"}:
        payload["reasoning_effort"] = "low"
    request = Request(
        "https://api.groq.com/openai/v1/chat/completions", data=json.dumps(payload).encode(),
        headers={
            "Authorization": f"Bearer {key}", "Content-Type": "application/json",
            "User-Agent": "HallowAgenda/1.0", "Accept": "application/json",
        },
    )
    with urlopen(request, timeout=8) as response:
        data = json.load(response)
    result = json.loads(data["choices"][0]["message"]["content"])
    if not isinstance(result, dict) or any(
        not isinstance(result.get(field), str) for field in ("action", "person", "reason", "answer")
    ):
        raise ValueError("Invalid assistant response")
    return result


def prepare_reply(user, intent):
    action = intent["action"]
    if not user.is_staff and action not in {"help", "summary"}:
        return "Tu acceso es de consulta. Puedo explicar el funcionamiento de la página o resumir la actividad general.", [], []
    name = intent["person"].strip()[:100]
    people = Persona.objects.annotate(full_name=Concat("nombre", Value(" "), "apellido"))
    matches = people.filter(full_name__icontains=name).order_by("apellido", "nombre") if name else people.none()
    if action in {"summary", "help"}:
        return intent["answer"].strip()[:5500] or "Puedo consultar personas y visitas o preparar un registro. ¿Qué necesitas?", [], []

    if action == "people":
        return "Personas del registro (hasta 15).", [
            p.nombre_completo for p in (matches if name else people.order_by("apellido"))[:15]
        ], []

    if action in {"active", "visits"}:
        visits = Visita.objects.select_related("persona").order_by("-hora_entrada")
        if action == "active":
            visits = visits.filter(Visita.presentes_en(timezone.now()))
        if name:
            visits = visits.filter(persona__in=matches)
        rows = [
            f"{v.persona.nombre_completo} · {v.motivo_visita} · "
            f"{timezone.localtime(v.hora_entrada, SANTIAGO):%d/%m/%Y %H:%M} · {v.estado_recepcion}"
            for v in visits[:15]
        ]
        return "Visitas encontradas (hasta 15)." if rows else "No encontré visitas para esa consulta.", rows, []

    actions = {
        "add_person": ("add_persona", "persona_add", "Revisar y registrar persona"),
        "add_visit": ("add_visita", "visita_add", "Revisar y registrar visita"),
        "delete_person": ("delete_persona", "persona_delete", "Revisar eliminación"),
    }
    if action not in actions:
        raise ValueError("Unsupported action")
    permission, route, label = actions[action]
    if not user.is_staff or not user.has_perm("caso1_visitas." + permission):
        return "Tu cuenta no tiene permiso para esta operación.", [], []
    args, fields = [], {}
    if action == "add_person":
        parts = name.split(maxsplit=1)
        if len(parts) == 2:
            fields.update(nombre=parts[0], apellido=parts[1])
    else:
        candidates = list(matches[:2])
        if len(candidates) != 1:
            return "Escribe el nombre completo de una persona que pueda identificar de forma única.", [], []
        person = candidates[0]
        if action == "delete_person":
            args = [quote(person.pk)]
        else:
            now = timezone.localtime(timezone.now(), SANTIAGO)
            fields.update(persona=person.pk, motivo_visita=intent["reason"][:320], fecha=now.date())
    url = reverse("admin:caso1_visitas_" + route, args=args)
    if fields:
        url += "?" + urlencode(fields)
    return "Revisa los datos en Administración y confirma allí la operación.", [], [(url, label)]


@never_cache
@xframe_options_sameorigin
@require_http_methods(["GET", "POST"])
def reception_assistant(request):
    if not request.user.has_perms(("caso1_visitas.view_persona", "caso1_visitas.view_visita")):
        raise PermissionDenied
    key = os.getenv("GROQ_API_KEY", "").strip()
    in_panel = request.GET.get("panel") == "1"
    thread = request.session.get("reception_assistant_thread", [])
    if request.method == "POST" and "reset" in request.POST:
        request.session.pop("reception_assistant_thread", None)
        return redirect(request.path + ("?panel=1" if in_panel else ""))
    form = AssistantForm(request.POST if request.method == "POST" else None)
    context = {**admin.site.each_context(request), "title": "Asistente de recepción", "form": form,
               "configured": bool(key), "thread": thread, "in_panel": in_panel,
               "assistant_base": "admin/reception_assistant_panel.html" if in_panel else "admin/base_site.html"}
    if key and form.is_valid():
        message = form.cleaned_data["message"]
        answer, turn = assistant_answer(request.user, key, message, thread)
        context.update(answer)
        if turn:
            context.update(message=message, form=AssistantForm())
            request.session["reception_assistant_thread"] = [*thread[-5:], turn]
    return render(request, "admin/reception_assistant.html", context)


def assistant_answer(user, key, message, thread):
    greeting = re.sub(r"[^\w\s]", "", message.casefold()).strip()
    general = greeting in {"hola", "holaa", "buenas", "buenos días", "buenas tardes", "buenas noches"}
    try:
        if general:
            suggestion = ("Puedo consultar el registro o preparar una visita." if user.is_staff else
                          "Puedo ayudarte a usar el panel o explicar sus datos generales.")
            reply, rows, links = f"¡Hola, {user.get_username()}! ¿En qué te ayudo? {suggestion}", [], []
        else:
            data = snapshot(7, False)
            stats = {"inside": data["inside"], "daily": data["daily"]}
            if not user.is_staff:
                stats["access"] = (
                    "Solo consulta agregada y ayuda de la página. El panel tiene un registro de lectura, "
                    "gráficos de recepción y una sala 3D con historial. No prometas altas, cambios ni borrados."
                )
            intent = groq_intent(key, message, stats, thread[-4:])
            general = intent["action"] == "help"
            reply, rows, links = prepare_reply(user, intent)
        return {"reply": reply, "rows": rows, "links": links}, {
            "message": message, "reply": reply, "general": general,
        }
    except HTTPError as error:
        logger.warning("Groq devolvió HTTP %s", error.code)
        message = ("Se alcanzó el límite de consultas. Vuelve a intentar en unos minutos."
                   if error.code == 429 else "Groq no pudo procesar la consulta. Revisa la configuración.")
    except (URLError, TimeoutError):
        message = "La IA no respondió a tiempo. Vuelve a intentar."
    except (ValueError, TypeError, KeyError, IndexError):
        message = "La IA devolvió una respuesta inválida. Prueba reformulando el mensaje."
    return {"error": message}, None


@never_cache
@api_view(["POST"])
@permission_classes([IsAuthenticated])
def reception_assistant_api(request):
    if not request.user.has_perms(("caso1_visitas.view_persona", "caso1_visitas.view_visita")):
        return Response({"detail": "Tu cuenta no tiene acceso al asistente."}, status=403)
    form = AssistantForm(request.data)
    if not form.is_valid():
        return Response({"detail": "Escribe un mensaje de hasta 500 caracteres."}, status=400)
    key = os.getenv("GROQ_API_KEY", "").strip()
    if not key:
        return Response({"detail": "El asistente requiere configurar la clave de Groq en el servidor."}, status=503)
    thread = []
    token = request.data.get("conversation")
    if isinstance(token, str) and len(token) <= 40000:
        try:
            state = signing.loads(token, salt="reception-assistant", max_age=3600)
            if state["user"] == request.user.pk:
                thread = state["thread"]
        except signing.BadSignature:
            pass
    answer, turn = assistant_answer(request.user, key, form.cleaned_data["message"], thread)
    if turn is None:
        return Response({"detail": answer["error"]}, status=502)
    answer["conversation"] = signing.dumps(
        {"user": request.user.pk, "thread": [*thread[-4:], turn]}, salt="reception-assistant", compress=True,
    )
    return Response(answer)