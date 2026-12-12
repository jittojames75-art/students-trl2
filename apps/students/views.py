from decimal import Decimal
from decimal import InvalidOperation
import uuid
from rest_framework import viewsets, filters, status, serializers
from rest_framework.decorators import action
from rest_framework.response import Response
from django.db import transaction
from django.db.models import Avg
from django.utils import timezone
from .models import Student, Installment, PaymentReceipt, StudentFeedback
from .serializers import (
    StudentSerializer,
    InstallmentSerializer,
    PaymentReceiptSerializer,
    StudentFeedbackSerializer,
)
from datetime import date
from apps.core.models import OwnedViewSetMixin


def _to_decimal(val, default='0'):
    if val is None or val == '':
        return Decimal(default)
    try:
        value = Decimal(str(val))
    except (InvalidOperation, TypeError, ValueError):
        raise serializers.ValidationError('Amount must be a valid decimal number.')
    if not value.is_finite() or value < 0:
        raise serializers.ValidationError('Amount must be a finite, non-negative number.')
    return value


class InstallmentInputSerializer(serializers.Serializer):
    month = serializers.IntegerField(min_value=1, default=1)
    title = serializers.CharField(max_length=150, required=False, allow_blank=True)
    amount = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=Decimal('0'), default=Decimal('0'))
    due_date = serializers.DateField(required=False, default=timezone.localdate)
    status = serializers.ChoiceField(choices=Installment.STATUS_CHOICES, default='pending')
    paid_date = serializers.DateField(required=False, allow_null=True)
    transaction_ref = serializers.CharField(max_length=100, required=False, allow_null=True, allow_blank=True)
    payment_method = serializers.CharField(max_length=100, required=False, allow_null=True, allow_blank=True)
    note = serializers.CharField(required=False, allow_blank=True, default='')


class StudentViewSet(OwnedViewSetMixin, viewsets.ModelViewSet):
    queryset = Student.objects.all().prefetch_related('installments')
    serializer_class = StudentSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['name', 'email', 'student_id', 'program_title']

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        installments_data = request.data.get('installments', [])
        if not isinstance(installments_data, list):
            return Response({'installments': ['Expected a list of installments.']}, status=status.HTTP_400_BAD_REQUEST)
        validated_installments = []
        for index, item in enumerate(installments_data):
            if not isinstance(item, dict):
                return Response({'installments': {index: ['Each installment must be an object.']}}, status=status.HTTP_400_BAD_REQUEST)
            normalized = dict(item)
            for alias, field in (
                ('dueDate', 'due_date'), ('paidDate', 'paid_date'),
                ('transactionRef', 'transaction_ref'), ('method', 'payment_method'),
            ):
                if alias in normalized and field not in normalized:
                    normalized[field] = normalized[alias]
                normalized.pop(alias, None)
            item_serializer = InstallmentInputSerializer(data=normalized)
            if not item_serializer.is_valid():
                return Response({'installments': {index: item_serializer.errors}}, status=status.HTTP_400_BAD_REQUEST)
            validated_installments.append(item_serializer.validated_data)

        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        student = serializer.save(owner=request.user)

        # Create installments if provided
        for inst in validated_installments:
            month = inst.get('month', 1)
            installment = Installment.objects.create(
                student=student,
                owner=request.user,
                month=month,
                title=inst.get('title') or f'Month {month} Installment',
                **{key: value for key, value in inst.items() if key not in ('month', 'title')},
            )
            if installment.status == 'paid':
                receipt_number = installment.transaction_ref or (
                    f'RCPT-{uuid.uuid4().hex[:12].upper()}'
                )
                if PaymentReceipt.objects.filter(receipt_number=receipt_number).exists():
                    receipt_number = f'{receipt_number}-{uuid.uuid4().hex[:6].upper()}'
                PaymentReceipt.objects.create(
                    receipt_number=receipt_number,
                    student=student,
                    owner=request.user,
                    installment=installment,
                    amount=installment.amount,
                    payment_date=installment.paid_date or installment.due_date,
                    payment_method=installment.payment_method or 'Online Card',
                    remaining_balance=student.remaining_balance,
                )

        headers = self.get_success_headers(serializer.data)
        return Response(StudentSerializer(student).data, status=status.HTTP_201_CREATED, headers=headers)

    @action(detail=True, methods=['post'], url_path='record-payment')
    @transaction.atomic
    def record_payment(self, request, pk=None):
        try:
            student = Student.objects.select_for_update().get(pk=pk, owner=request.user)
        except Student.DoesNotExist:
            return Response({'detail': 'Not found.'}, status=status.HTTP_404_NOT_FOUND)
        installment_id = request.data.get('installment_id')
        payment_method = request.data.get('payment_method', 'Online Card')
        transaction_ref = (
            request.data.get('transaction_ref')
            or f"TXN-{timezone.now().strftime('%Y%m%d%H%M%S')}-{uuid.uuid4().hex[:4].upper()}"
        )
        note = request.data.get('note', '')
        custom_amount = request.data.get('custom_amount')

        installment = None
        if installment_id is not None:
            try:
                installment = student.installments.select_for_update().get(id=installment_id)
            except Installment.DoesNotExist:
                return Response({'error': 'Installment not found'}, status=status.HTTP_404_NOT_FOUND)
        else:
            installment = student.installments.exclude(status='paid').first()
            if not installment:
                return Response({'error': 'No pending installment found'}, status=status.HTTP_404_NOT_FOUND)

        if installment.status == 'paid':
            return Response({'error': 'Installment is already paid'}, status=status.HTTP_400_BAD_REQUEST)

        paid_val = _to_decimal(custom_amount) if custom_amount is not None else _to_decimal(installment.amount)
        if paid_val <= 0:
            return Response({'error': 'Payment amount must be greater than zero'}, status=status.HTTP_400_BAD_REQUEST)
        if paid_val > _to_decimal(student.remaining_balance):
            return Response({'error': 'Payment amount exceeds the remaining balance'}, status=status.HTTP_400_BAD_REQUEST)

        # Ensure unique receipt number even if caller reuses a ref
        if PaymentReceipt.objects.filter(receipt_number=transaction_ref).exists():
            transaction_ref = f"{transaction_ref}-{uuid.uuid4().hex[:4].upper()}"

        installment.status = 'paid'
        installment.paid_date = date.today()
        installment.transaction_ref = transaction_ref
        installment.payment_method = payment_method
        installment.note = note
        installment.save()

        # Update student totals safely with Decimal
        student.paid_amount = _to_decimal(student.paid_amount) + paid_val
        student.remaining_balance = max(Decimal('0'), _to_decimal(student.total_fee) - student.paid_amount)
        if student.remaining_balance == Decimal('0'):
            student.installments.exclude(status='paid').update(
                status='paid',
                paid_date=date.today(),
                payment_method=payment_method,
            )
        student.save()

        # Create Receipt
        receipt = PaymentReceipt.objects.create(
            owner=request.user,
            receipt_number=transaction_ref,
            student=student,
            installment=installment,
            amount=paid_val,
            payment_date=date.today(),
            payment_method=payment_method,
            remaining_balance=student.remaining_balance
        )

        refreshed_student = Student.objects.prefetch_related('installments').get(pk=student.pk, owner=request.user)
        return Response({
            'message': 'Payment settled and receipt generated',
            'receipt': PaymentReceiptSerializer(receipt).data,
            'student': StudentSerializer(refreshed_student).data
        })

    @action(detail=True, methods=['post'], url_path='adjust-fee')
    @transaction.atomic
    def adjust_fee(self, request, pk=None):
        student = self.get_object()
        new_total_fee = request.data.get('total_fee')
        new_paid_amount = request.data.get('paid_amount')
        new_remaining_balance = request.data.get('remaining_balance')
        installments_data = request.data.get('installments', [])
        replace_installments = bool(request.data.get('replace_installments', False))
        if not isinstance(installments_data, list):
            return Response({'error': 'installments must be a list'}, status=status.HTTP_400_BAD_REQUEST)
        for index, inst_data in enumerate(installments_data):
            if not isinstance(inst_data, dict):
                return Response({'installments': {index: ['Each installment must be an object.']}}, status=status.HTTP_400_BAD_REQUEST)
            if 'amount' in inst_data:
                _to_decimal(inst_data['amount'])
            if 'status' in inst_data and inst_data['status'] not in dict(Installment.STATUS_CHOICES):
                return Response(
                    {'installments': {index: {'status': ['Invalid installment status.']}}},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        if new_total_fee is not None:
            student.total_fee = max(Decimal('0'), _to_decimal(new_total_fee))
        if new_paid_amount is not None:
            student.paid_amount = max(Decimal('0'), _to_decimal(new_paid_amount))
        if new_remaining_balance is not None:
            student.remaining_balance = max(Decimal('0'), _to_decimal(new_remaining_balance))
        else:
            student.remaining_balance = max(Decimal('0'), _to_decimal(student.total_fee) - _to_decimal(student.paid_amount))
        student.save()

        kept_ids = []
        for idx, inst_data in enumerate(installments_data):
            inst_id = inst_data.get('id')
            inst = None
            if isinstance(inst_id, int) or (isinstance(inst_id, str) and inst_id.isdigit()):
                inst = student.installments.filter(id=int(inst_id)).first()

            due_val = inst_data.get('dueDate') or inst_data.get('due_date') or date.today()
            paid_val = inst_data.get('paidDate') if 'paidDate' in inst_data else inst_data.get('paid_date')
            if paid_val == '':
                paid_val = None

            if inst is not None:
                if 'amount' in inst_data:
                    inst.amount = _to_decimal(inst_data['amount'])
                if 'status' in inst_data:
                    inst.status = inst_data['status']
                if 'title' in inst_data:
                    inst.title = inst_data['title']
                if 'month' in inst_data:
                    inst.month = int(inst_data['month'] or (idx + 1))
                if 'dueDate' in inst_data or 'due_date' in inst_data:
                    inst.due_date = due_val
                if 'paidDate' in inst_data or 'paid_date' in inst_data:
                    inst.paid_date = paid_val
                if 'method' in inst_data or 'payment_method' in inst_data:
                    inst.payment_method = inst_data.get('method') or inst_data.get('payment_method') or None
                if 'note' in inst_data:
                    inst.note = inst_data.get('note', '')
                inst.save()
                kept_ids.append(inst.id)
            elif replace_installments:
                created_inst = Installment.objects.create(
                    owner=request.user,
                    student=student,
                    month=int(inst_data.get('month') or (idx + 1)),
                    title=inst_data.get('title') or f"Month {idx + 1} Installment",
                    amount=_to_decimal(inst_data.get('amount', 0)),
                    due_date=due_val,
                    status=inst_data.get('status', 'pending'),
                    paid_date=paid_val,
                    transaction_ref=inst_data.get('transactionRef') or inst_data.get('transaction_ref') or None,
                    payment_method=inst_data.get('method') or inst_data.get('payment_method') or None,
                    note=inst_data.get('note', ''),
                )
                kept_ids.append(created_inst.id)

        if replace_installments:
            student.installments.exclude(id__in=kept_ids).delete()

        refreshed_student = Student.objects.prefetch_related('installments').get(pk=student.pk, owner=request.user)
        return Response({
            'message': 'Fee and due amount adjusted successfully',
            'student': StudentSerializer(refreshed_student).data
        })


class InstallmentViewSet(OwnedViewSetMixin, viewsets.ModelViewSet):
    queryset = Installment.objects.all()
    serializer_class = InstallmentSerializer


class PaymentReceiptViewSet(OwnedViewSetMixin, viewsets.ModelViewSet):
    queryset = PaymentReceipt.objects.all().select_related('student')
    serializer_class = PaymentReceiptSerializer


class StudentFeedbackViewSet(OwnedViewSetMixin, viewsets.ModelViewSet):
    queryset = StudentFeedback.objects.all().select_related('student')
    serializer_class = StudentFeedbackSerializer
    filter_backends = [filters.SearchFilter]
    search_fields = ['student_name', 'student_email', 'program_title', 'title', 'comments']

    def get_queryset(self):
        qs = super().get_queryset()
        category = self.request.query_params.get('category')
        fb_status = self.request.query_params.get('status')
        sentiment = self.request.query_params.get('sentiment')
        student_id = self.request.query_params.get('student_id')
        if category and category != 'all':
            qs = qs.filter(category=category)
        if fb_status and fb_status != 'all':
            qs = qs.filter(status=fb_status)
        if sentiment and sentiment != 'all':
            qs = qs.filter(sentiment=sentiment)
        if student_id:
            qs = qs.filter(student_id=student_id)
        return qs

    def create(self, request, *args, **kwargs):
        data = request.data.copy()
        overall = serializers.IntegerField(min_value=1, max_value=5).run_validation(
            data.get('overall_rating', 5) or 5
        )
        if not data.get('sentiment'):
            if overall >= 4:
                data['sentiment'] = 'positive'
            elif overall == 3:
                data['sentiment'] = 'neutral'
            else:
                data['sentiment'] = 'needs_attention'
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    @action(detail=True, methods=['post'])
    def respond(self, request, pk=None):
        feedback = self.get_object()
        new_status = request.data.get('status', 'reviewed')
        if new_status not in dict(StudentFeedback.STATUS_CHOICES):
            return Response({'status': ['Invalid feedback status.']}, status=status.HTTP_400_BAD_REQUEST)
        feedback.admin_response = request.data.get('admin_response', feedback.admin_response)
        feedback.status = new_status
        feedback.responded_by = request.data.get('responded_by', 'Admin')
        feedback.responded_at = timezone.now()
        feedback.save()
        return Response(StudentFeedbackSerializer(feedback).data)

    @action(detail=False, methods=['get'])
    def summary(self, request):
        qs = self.get_queryset()
        total = qs.count()
        agg = qs.aggregate(
            avg_overall=Avg('overall_rating'),
            avg_instructor=Avg('instructor_rating'),
            avg_curriculum=Avg('curriculum_rating'),
            avg_support=Avg('support_rating'),
        )
        return Response({
            'total': total,
            'avg_overall': round(agg['avg_overall'] or 0, 2),
            'avg_instructor': round(agg['avg_instructor'] or 0, 2),
            'avg_curriculum': round(agg['avg_curriculum'] or 0, 2),
            'avg_support': round(agg['avg_support'] or 0, 2),
            'positive_count': qs.filter(sentiment='positive').count(),
            'needs_attention_count': qs.filter(sentiment='needs_attention').count(),
            'pending_count': qs.filter(status='new').count(),
        })


