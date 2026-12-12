"""
URL configuration for Convosis Technologies Private Limited backend.
"""
from django.contrib import admin
from django.urls import path, include
from django.db import connection
from rest_framework import routers
from rest_framework.decorators import api_view
from rest_framework.response import Response

# Import ViewSets
from apps.programs.views import ProgramViewSet, ModuleViewSet, SubModuleViewSet
from apps.students.views import StudentViewSet, InstallmentViewSet, PaymentReceiptViewSet, StudentFeedbackViewSet
from apps.attendance.views import AttendanceRecordViewSet
from apps.communications.views import EmailTemplateViewSet, EmailLogViewSet, TriggerReminderAPIView
from apps.core.views import UserViewSet, OrganizationViewSet, RegisterView, LoginView, LogoutView, AdminStatsView, SharedDataView


@api_view(['GET'])
def api_root_status(request):
    """Root health & directory endpoint for Convosis Django REST backend."""
    base_url = request.build_absolute_uri('/').rstrip('/')
    return Response({
        'service': 'Convosis Technologies Private Limited - Academy Backend',
        'status': 'online',
        'database_vendor': connection.vendor,
        'endpoints': {
            'api_root': f'{base_url}/api/',
            'admin': f'{base_url}/admin/',
            'admin_stats': f'{base_url}/api/admin/stats/',
            'organizations_current': f'{base_url}/api/organizations/current/',
            'programs': f'{base_url}/api/programs/',
            'students': f'{base_url}/api/students/',
            'attendance': f'{base_url}/api/attendance/',
            'feedback': f'{base_url}/api/feedback/',
            'auth_login': f'{base_url}/api/auth/login/',
            'auth_register': f'{base_url}/api/auth/register/',
        },
    })

router = routers.DefaultRouter()
router.register(r'organizations', OrganizationViewSet, basename='organization')
router.register(r'programs', ProgramViewSet, basename='program')
router.register(r'modules', ModuleViewSet, basename='module')
router.register(r'submodules', SubModuleViewSet, basename='submodule')
router.register(r'students', StudentViewSet, basename='student')
router.register(r'installments', InstallmentViewSet, basename='installment')
router.register(r'receipts', PaymentReceiptViewSet, basename='receipt')
router.register(r'feedback', StudentFeedbackViewSet, basename='feedback')
router.register(r'attendance', AttendanceRecordViewSet, basename='attendance')
router.register(r'templates', EmailTemplateViewSet, basename='template')
router.register(r'email-logs', EmailLogViewSet, basename='email-log')
router.register(r'users', UserViewSet, basename='user')

urlpatterns = [
    path('', api_root_status, name='api-root-status'),
    path('admin/', admin.site.urls),
    path('api/', include(router.urls)),
    path('api/auth/register/', RegisterView.as_view(), name='api-register'),
    path('api/auth/login/', LoginView.as_view(), name='api-login'),
    path('api/auth/logout/', LogoutView.as_view(), name='api-logout'),
    path('api/admin/stats/', AdminStatsView.as_view(), name='admin-stats'),
    path('api/shared-data/', SharedDataView.as_view(), name='shared-data'),
    path('api/trigger-due-reminders/', TriggerReminderAPIView.as_view(), name='trigger-reminders'),
]
