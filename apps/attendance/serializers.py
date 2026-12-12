from rest_framework import serializers
from .models import AttendanceRecord

class AttendanceRecordSerializer(serializers.ModelSerializer):
    student_name = serializers.ReadOnlyField(source='student.name')

    class Meta:
        model = AttendanceRecord
        fields = '__all__'
        read_only_fields = ['owner']

    def validate_student(self, value):
        request = self.context.get('request')
        if request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid student.')
        return value

    def validate_program(self, value):
        request = self.context.get('request')
        if value is not None and request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid program.')
        return value

