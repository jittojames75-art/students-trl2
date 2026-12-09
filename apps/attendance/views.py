from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.response import Response
from .models import AttendanceRecord
from .serializers import AttendanceRecordSerializer

class AttendanceRecordViewSet(viewsets.ModelViewSet):
    queryset = AttendanceRecord.objects.all().select_related('student', 'program')
    serializer_class = AttendanceRecordSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        date_param = self.request.query_params.get('date')
        status_param = self.request.query_params.get('status')
        program_param = self.request.query_params.get('program')
        student_param = self.request.query_params.get('student')
        if date_param:
            qs = qs.filter(date=date_param)
        if status_param:
            qs = qs.filter(status=status_param)
        if program_param:
            qs = qs.filter(program_id=program_param)
        if student_param:
            qs = qs.filter(student_id=student_param)
        return qs

    @action(detail=False, methods=['post'], url_path='bulk-mark')
    def bulk_mark(self, request):
        records_data = request.data.get('records', [])
        if not isinstance(records_data, list):
            return Response({'error': 'records must be a list'}, status=status.HTTP_400_BAD_REQUEST)
        saved = []
        for r in records_data:
            if not isinstance(r, dict) or not r.get('date') or not r.get('student_id'):
                continue
            obj, _ = AttendanceRecord.objects.update_or_create(
                date=r['date'],
                student_id=r['student_id'],
                defaults={'status': r.get('status', 'present'), 'program_id': r.get('program_id')}
            )
            saved.append(obj)
        return Response({
            'message': f'Updated {len(saved)} attendance records',
            'count': len(saved),
            'records': AttendanceRecordSerializer(saved, many=True).data
        })

