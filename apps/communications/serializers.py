from rest_framework import serializers
from .models import EmailTemplate, EmailLog

class EmailTemplateSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailTemplate
        fields = '__all__'
        read_only_fields = ['owner']


class EmailLogSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmailLog
        fields = '__all__'
        read_only_fields = ['owner']

    def validate_student(self, value):
        request = self.context.get('request')
        if value is not None and request and value.owner_id != request.user.id:
            raise serializers.ValidationError('Invalid student.')
        return value

