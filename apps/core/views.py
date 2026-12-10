from rest_framework import status, views, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from django.db import transaction
from .models import SharedRecord
from django.contrib.auth import get_user_model
from django.db.models import Sum
from apps.core.models import Organization, UserProfile
from apps.core.serializers import OrganizationSerializer, UserSerializer, RegisterSerializer, LoginSerializer, get_primary_organization
from apps.programs.models import Program
from apps.students.models import Student, Installment, PaymentReceipt
from apps.attendance.models import AttendanceRecord
import uuid

User = get_user_model()


class SharedDataView(APIView):
    """Read and merge frontend state without deleting any stored records."""
    COLLECTIONS = {
        'courses', 'internships', 'dualPrograms', 'students', 'emailTemplates',
        'emailLogs', 'attendanceRecords', 'settings', 'organization',
        'studentFeedbacks', 'companyLogo', 'companySignature',
    }

    def get(self, request):
        organization_key = request.query_params.get('organization', 'default')[:64]
        records = SharedRecord.objects.filter(organization_key=organization_key, is_deleted=False)
        data = {name: [] for name in self.COLLECTIONS}
        for record in records:
            data.setdefault(record.collection, []).append(record.data)
        # Single-value settings are represented as singleton records.
        for name in ('settings', 'organization', 'companyLogo', 'companySignature'):
            values = data.get(name, [])
            data[name] = values[-1] if values else None
        return Response({'collections': data})

    def put(self, request):
        organization_key = str(request.data.get('organization', 'default'))[:64]
        collections = request.data.get('collections', {})
        if not isinstance(collections, dict):
            return Response({'detail': 'collections must be an object'}, status=status.HTTP_400_BAD_REQUEST)
        saved = 0
        with transaction.atomic():
            for name, value in collections.items():
                if name not in self.COLLECTIONS or value is None:
                    continue
                items = value if isinstance(value, list) else [value]
                for index, item in enumerate(items):
                    if not isinstance(item, dict):
                        item = {'value': item}
                    record_id = str(item.get('id') or item.get('studentId') or f'{name}-{index}')
                    SharedRecord.objects.update_or_create(
                        organization_key=organization_key,
                        collection=name,
                        record_id=record_id,
                        # Do not revive tombstones from a stale browser snapshot.
                        defaults={'data': item},
                    )
                    saved += 1
        return Response({'saved': saved})

    def delete(self, request):
        organization_key = str(request.data.get('organization', 'default'))[:64]
        collection = request.data.get('collection')
        record_id = str(request.data.get('id', ''))
        if collection not in self.COLLECTIONS or not record_id:
            return Response({'detail': 'A valid collection and id are required'}, status=status.HTTP_400_BAD_REQUEST)
        changed = SharedRecord.objects.filter(
            organization_key=organization_key, collection=collection, record_id=record_id,
        ).update(is_deleted=True)
        return Response({'deleted': changed})

class OrganizationViewSet(viewsets.ModelViewSet):
    queryset = Organization.objects.all().order_by('-created_at')
    serializer_class = OrganizationSerializer

    @action(detail=False, methods=['get'])
    def verify_number(self, request):
        """Check if an organization number is already in use or available"""
        number = request.query_params.get('number', '').strip()
        if not number:
            return Response({"error": "number query parameter required"}, status=status.HTTP_400_BAD_REQUEST)
        
        exists = Organization.objects.filter(org_number__iexact=number).exists()
        return Response({
            "org_number": number,
            "exists": exists,
            "is_unique": not exists,
            "message": "Organization number already taken" if exists else "Organization number is unique and available"
        })

    @action(detail=False, methods=['get'])
    def current(self, request):
        """Retrieve the primary active organization"""
        org = get_primary_organization()
        return Response(OrganizationSerializer(org).data)


class RegisterView(views.APIView):
    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.save()
            user_data = UserSerializer(user).data
            organization = user.profile.organization
            return Response({
                "message": "User registered successfully",
                "user": user_data,
                "organization": OrganizationSerializer(organization).data,
                "token": str(uuid.uuid4())
            }, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class LoginView(views.APIView):
    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        if serializer.is_valid():
            user = serializer.validated_data['user']
            organization = get_primary_organization()
            profile, _ = UserProfile.objects.get_or_create(
                user=user,
                defaults={
                    'organization': organization,
                    'role': 'Super Admin' if user.is_superuser else ('Admin / Faculty' if user.is_staff else 'Staff'),
                },
            )
            if profile.organization_id is None:
                profile.organization = organization
                profile.save(update_fields=['organization'])
            organization = profile.organization
            user_data = UserSerializer(user).data

            return Response({
                "message": "Login successful",
                "user": user_data,
                "organization": OrganizationSerializer(organization).data,
                "token": str(uuid.uuid4())
            }, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class UserViewSet(viewsets.ModelViewSet):
    queryset = User.objects.all().order_by('-date_joined')
    serializer_class = UserSerializer

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        # Protect primary admin root account
        if instance.username.lower() == 'admin' and User.objects.filter(is_superuser=True).count() <= 1:
            return Response({"error": "Cannot delete the primary Super Admin root account."}, status=status.HTTP_400_BAD_REQUEST)
        username = instance.username
        self.perform_destroy(instance)
        return Response({"message": f"User '{username}' was deleted successfully."}, status=status.HTTP_200_OK)


class AdminStatsView(views.APIView):
    def get(self, request):
        total_programs = Program.objects.count()
        total_students = Student.objects.count()
        total_installments = Installment.objects.count()
        paid_installments = Installment.objects.filter(status='paid').count()
        overdue_installments = Installment.objects.filter(status='overdue').count()
        
        # Receipts capture custom/partial amounts. Also include historical
        # paid installments (such as admission-time payments) with no receipt.
        receipt_total = PaymentReceipt.objects.aggregate(total=Sum('amount'))['total'] or 0
        unreceipted_total = Installment.objects.filter(
            status='paid', receipts__isnull=True
        ).aggregate(total=Sum('amount'))['total'] or 0
        total_collected = receipt_total + unreceipted_total
        
        total_pending = Student.objects.aggregate(total=Sum('remaining_balance'))['total'] or 0

        total_users = User.objects.count()
        org = Organization.objects.first()
        
        return Response({
            "total_programs": total_programs,
            "total_students": total_students,
            "total_installments": total_installments,
            "paid_installments": paid_installments,
            "overdue_installments": overdue_installments,
            "total_collected": float(total_collected),
            "total_pending": float(total_pending),
            "total_users": total_users,
            "system_status": "Healthy (PostgreSQL/SQLite Online)",
            "organization": org.name if org else "Convosis Technologies Private Limited",
            "org_number": org.org_number if org else "CV-ORG-2026"
        })
