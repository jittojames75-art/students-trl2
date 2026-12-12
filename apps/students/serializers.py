from rest_framework import serializers
from .models import Student, Installment, PaymentReceipt, StudentFeedback

class InstallmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Installment
        fields = '__all__'
        read_only_fields = ['owner']

    def validate_student(self, value):
        request = self.context.get('request')
        if request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid student.')
        return value


class PaymentReceiptSerializer(serializers.ModelSerializer):
    student_name = serializers.ReadOnlyField(source='student.name')
    student_email = serializers.ReadOnlyField(source='student.email')

    class Meta:
        model = PaymentReceipt
        fields = '__all__'
        read_only_fields = ['owner']

    def validate_student(self, value):
        request = self.context.get('request')
        if request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid student.')
        return value

    def validate_installment(self, value):
        request = self.context.get('request')
        if value is not None and request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid installment.')
        return value


class StudentSerializer(serializers.ModelSerializer):
    installments = InstallmentSerializer(many=True, read_only=True)

    class Meta:
        model = Student
        fields = '__all__'
        read_only_fields = ['owner']

    def validate_program(self, value):
        request = self.context.get('request')
        if value is not None and request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid program.')
        return value


class StudentFeedbackSerializer(serializers.ModelSerializer):
    student_ref = serializers.CharField(source='student.student_id', read_only=True)
    overall_rating = serializers.IntegerField(min_value=1, max_value=5)
    instructor_rating = serializers.IntegerField(min_value=1, max_value=5)
    curriculum_rating = serializers.IntegerField(min_value=1, max_value=5)
    support_rating = serializers.IntegerField(min_value=1, max_value=5)

    class Meta:
        model = StudentFeedback
        fields = [
            'id', 'student', 'student_ref', 'student_name', 'student_email',
            'program_title', 'category', 'overall_rating', 'instructor_rating',
            'curriculum_rating', 'support_rating', 'title', 'comments',
            'suggestions', 'sentiment', 'status', 'is_anonymous',
            'admin_response', 'responded_by', 'responded_at',
            'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'owner', 'created_at', 'updated_at']

    def validate_student(self, value):
        request = self.context.get('request')
        if value is not None and request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid student.')
        return value


