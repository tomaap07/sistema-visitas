"""
URL configuration for core project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.contrib import admin
from django.contrib.auth.decorators import login_required
from django.conf import settings
from django.http import HttpResponseForbidden
from django.urls import include, path
from django.views.generic import RedirectView

from caso1_visitas.api import router
from caso1_visitas.assistant import reception_assistant, reception_assistant_api
from caso1_visitas.access import ReceptionLogin, reception_client, reception_session
from caso1_visitas.dashboard import ReceptionDashboard, ReceptionHistory
from caso1_visitas.api_views import api_auth, api_home, token_obtain, token_refresh, current_user

def fixed_demo_password(request):
    return HttpResponseForbidden('Esta instancia de evaluación usa una cuenta de demostración fija.')


urlpatterns = [
    path('', RedirectView.as_view(pattern_name='visita_list', permanent=False)),
    path('admin/login/', ReceptionLogin.as_view(admin_entry=True, next_page='admin:index')),
    path('admin/asistente/', admin.site.admin_view(reception_assistant), name='reception_assistant'),
    path('admin/', admin.site.urls),
    path('asistente/', login_required(reception_assistant, login_url='visita_login'), name='site_assistant'),
    path('cliente/', reception_client, name='cliente_web'),
    path('cliente/sesion/', reception_session, name='cliente_session'),
    path('', include('caso1_visitas.urls')),
    path("api/auth/", api_auth, name="api_auth"),
    path("api/auth/", include("rest_framework.urls")),

    path("api/", api_home, name="api_home"),
    path("api/me/", current_user, name="api_current_user"),
    path("api/asistente/", reception_assistant_api, name="reception_assistant_api"),
    path("api/recepcion/", ReceptionDashboard.as_view(), name="api_recepcion"),
    path("api/recepcion/historial/", ReceptionHistory.as_view(), name="api_recepcion_historial"),
    path("api/", include(router.urls)), 

    path("api/token/", token_obtain, name="token_obtain_pair"),
    path("api/token/refresh/", token_refresh, name="token_refresh"),
]

if settings.EVALUATION_MODE:
    urlpatterns.insert(0, path('admin/password_change/', fixed_demo_password))
