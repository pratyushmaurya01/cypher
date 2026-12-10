from cypher.insights.orm_extractor import extract_orm_models
from cypher.insights.repository_behavior import build_behavior


def build(tmp_path, files):
    for name, source in files.items():
        path = tmp_path / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(source, encoding="utf-8")
    return build_behavior(files, {"endpoints": [], **extract_orm_models(tmp_path)})


def test_django_template_crud_follows_includes_guards_and_service_calls(tmp_path):
    result = build(tmp_path, {
        "project/settings.py": 'ROOT_URLCONF = "project.urls"\nAUTH_USER_MODEL = "accounts.Member"\n',
        "project/urls.py": 'from django.urls import path, include\nurlpatterns = [path("work/", include("notes.urls"))]\n',
        "accounts/models.py": 'from django.contrib.auth.models import AbstractUser\nclass Member(AbstractUser):\n    pass\n',
        "notes/urls.py": 'from django.urls import path\nfrom . import views\napp_name = "notes"\n'
                         'urlpatterns = [path("new/", views.create_note, name="create"), '
                         'path("<int:pk>/edit/", views.update_note, name="update")]\n',
        "notes/views.py": 'from django.shortcuts import render, redirect\n'
                          'from django.contrib.auth.decorators import login_required\n'
                          'from . import services\n'
                          '@login_required\ndef create_note(request):\n  if request.method == "POST":\n'
                          '    services.create()\n    return redirect("notes:list")\n'
                          '  return render(request, "notes/create.html")\n'
                          '@login_required\ndef update_note(request, pk):\n  if request.method == "POST":\n'
                          '    services.update(pk)\n    return redirect("notes:list")\n'
                          '  return render(request, "notes/edit.html")\n',
        "notes/models.py": 'from django.db import models\nfrom django.conf import settings\n'
                           'class Note(models.Model):\n'
                           '  owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE)\n',
        "notes/services.py": 'from .models import Note\ndef create():\n    Note.objects.create()\n'
                             'def update(pk):\n    Note.objects.filter(pk=pk).update(title="Updated")\n',
        "notes/templates/notes/create.html": '<form method="post" action="{% url \'notes:create\' %}"></form>\n',
        "notes/templates/notes/edit.html": '<form method="post" action="{% url \'notes:update\' pk %}"></form>\n',
    })
    by_request = {(item["method"], item["path"]): item for item in result["actions"]}
    create = by_request["POST", "/work/new/"]
    reading = by_request["GET", "/work/new/"]
    update = by_request["POST", "/work/<int:pk>/edit/"]
    assert create["label"] == "Create note"
    assert update["label"] == "Update note"
    assert reading["label"] == "Open note form"
    assert not reading["operations"]
    assert {item["operation"] for item in update["operations"]} == {"UPDATE", "READ"}
    assert create["operations"][0]["source"]["file_path"] == "notes/services.py"
    assert create["ui"][0]["file_path"] == "notes/templates/notes/create.html"
    assert all(item["feature_id"] == create["feature_id"] for item in (update,))
    assert [item["label"] for item in result["actors"]] == ["Signed-in user"]
    relation, = result["schema"]["relations"]
    assert (relation["from_table"], relation["to_table"], relation["cardinality"]) == (
        "tbl:notes_note", "tbl:accounts_member", "many_to_one",
    )


def test_hospital_drf_generics_show_roles_http_methods_and_relationships(tmp_path):
    result = build(tmp_path, {
        "urls.py": 'from django.urls import include, path\nfrom hospital.urls import router\n'
                   'urlpatterns = [path("clinic/", include(router.urls))]\n',
        "hospital/urls.py": 'from rest_framework.routers import DefaultRouter\nfrom .views import AppointmentViewSet\n'
                            'router = DefaultRouter()\nrouter.register("appointments", AppointmentViewSet)\n',
        "common/models.py": 'from django.db import models\nclass TimeStamped(models.Model):\n'
                            '    created_at = models.DateTimeField()\n    class Meta:\n        abstract = True\n',
        "hospital/models.py": 'from django.db import models\nfrom common.models import TimeStamped\n'
                              'class Patient(models.Model):\n    record_id = models.UUIDField(primary_key=True)\n'
                              'class Appointment(TimeStamped):\n'
                              '    patient = models.ForeignKey(Patient, on_delete=models.CASCADE)\n',
        "hospital/views.py": 'from rest_framework.viewsets import ModelViewSet\n'
                             'from rest_framework.permissions import IsAuthenticated\n'
                             'from rest_framework.decorators import action\n'
                             'from django.contrib.auth.decorators import user_passes_test\n'
                             'from .models import Appointment\nfrom .permissions import IsDoctor\n'
                             'class AppointmentViewSet(ModelViewSet):\n'
                             '    queryset = Appointment.objects.all()\n    permission_classes = [IsAuthenticated]\n'
                             '    def get_permissions(self):\n        if self.action in ("confirm",):\n'
                             '            return [IsDoctor()]\n        return super().get_permissions()\n'
                             '    @action(detail=True, methods=["post"])\n'
                             '    def confirm(self, request, pk):\n        return Appointment.objects.filter(pk=pk).update()\n'
                             '    @user_passes_test(lambda user: user.groups.filter(name="Receptionist").exists())\n'
                             '    def create(self, request):\n        return Appointment.objects.create()\n',
        "hospital/permissions.py": 'from rest_framework.permissions import BasePermission\n'
                                   'class RolePermission(BasePermission):\n'
                                   '    def has_permission(self, request, view):\n'
                                   '        return bool(request.user.is_authenticated and request.user.role == self.role)\n'
                                   'class IsDoctor(RolePermission):\n    role = "Doctor"\n',
    })
    by_request = {(item["method"], item["path"]): item for item in result["actions"]}
    assert len(by_request) == 7
    create = by_request["POST", "/clinic/appointments/"]
    delete = by_request["DELETE", "/clinic/appointments/<pk>/"]
    update = by_request["PATCH", "/clinic/appointments/<pk>/"]
    assert create["label"] == "Create appointment"
    assert create["operations"][0]["operation"] == "CREATE"
    assert update["operations"][0]["operation"] == "UPDATE"
    assert delete["operations"][0]["inferred"]
    receptionist = next(item for item in result["actors"] if item["label"] == "Receptionist")
    assert create["actor_ids"] == [receptionist["id"]]
    assert receptionist["id"] not in delete["actor_ids"]
    assert result["schema"]["relations"][0]["to_field"] == "record_id"
    doctor = next(item for item in result["actors"] if item["label"] == "Doctor")
    confirm = by_request["POST", "/clinic/appointments/<pk>/confirm/"]
    assert confirm["actor_ids"] == [doctor["id"]]
    assert confirm["label"] == "Confirm appointment"
    assert next(item for item in result["schema"]["tables"] if item["model_class"] == "Appointment")["fields"][1]["name"] == "created_at"
    assert not any(item["model_class"] == "TimeStamped" for item in result["schema"]["tables"])
