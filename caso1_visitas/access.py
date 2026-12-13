from urllib.parse import urlencode

from django.conf import settings
from django.contrib.admin.forms import AdminAuthenticationForm
from django.contrib.auth.decorators import login_required
from django.contrib.auth.views import LoginView
from django.http import JsonResponse
from django.shortcuts import redirect
from django.urls import reverse
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from django.views.decorators.http import require_POST
from rest_framework_simplejwt.tokens import AccessToken


class ReceptionLogin(LoginView):
    template_name = "visita/acceso.html"
    next_page = "visita_list"
    admin_entry = False

    def get_form_class(self):
        return AdminAuthenticationForm if self.admin_entry else super().get_form_class()

    def evaluation_link(self):
        target = reverse("admin:login" if self.admin_entry else "visita_login")
        query = {"acceso": "rapido"}
        if not self.admin_entry and self.get_redirect_url() == reverse("cliente_web"):
            query["next"] = reverse("cliente_web")
        return settings.EVALUATION_URL + target + "?" + urlencode(query)

    def get_context_data(self, **kwargs):
        context = super().get_context_data(**kwargs)
        context["admin_entry"] = self.admin_entry
        if settings.EVALUATION_MODE:
            context["evaluation_credentials"] = {
                "username": settings.EVALUATION_USERNAME,
                "password": settings.EVALUATION_PASSWORD,
            }
        else:
            context["evaluation_link"] = self.evaluation_link()
        return context

    def form_invalid(self, form):
        # Keep the familiar demo entry point while authenticating only in the demo.
        if not settings.EVALUATION_MODE and self.request.POST.get("username", "").strip() == "Tomas":
            return redirect(self.evaluation_link())
        return super().form_invalid(form)


@never_cache
@ensure_csrf_cookie
@login_required(login_url="visita_login")
def reception_client(request):
    return redirect("/static/cliente/index.html")


@never_cache
@require_POST
@csrf_protect
def reception_session(request):
    if not request.user.is_authenticated or not request.user.is_active:
        return JsonResponse({"detail": "Inicia sesión para abrir el panel."}, status=401)
    return JsonResponse({"access": str(AccessToken.for_user(request.user))})
