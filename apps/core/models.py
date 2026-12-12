from django.db import models
from django.contrib.auth import get_user_model
import uuid

User = get_user_model()

class Organization(models.Model):
    owner = models.ForeignKey(User, related_name='owned_organizations', on_delete=models.CASCADE, null=True, blank=True)
    name = models.CharField(max_length=255, default='Convosis Technologies Private Limited')
    org_number = models.CharField(max_length=64, unique=True, db_index=True)
    legal_name = models.CharField(max_length=255, blank=True, default='Convosis Technologies Private Limited')
    cin_number = models.CharField(max_length=64, blank=True, default='U72900KA2026PTC184920')
    tax_id = models.CharField(max_length=64, blank=True, default='GSTIN29AAACC1234D1Z5')
    email = models.EmailField(blank=True, default='contact@convosis.com')
    phone = models.CharField(max_length=50, blank=True, default='+91 (800) 584-TECH')
    address = models.TextField(blank=True, default='Innovation Hub, Cyber City, Bangalore, India')
    currency = models.CharField(max_length=10, default='₹')
    currency_code = models.CharField(max_length=10, default='INR')
    subname = models.CharField(max_length=255, blank=True, default='Technical Training & Internship Division')
    tagline = models.CharField(max_length=255, blank=True, default='Bridging Industry & Engineering Excellence')
    website = models.URLField(blank=True, default='https://convosis.com')
    customizations = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"{self.name} [{self.org_number}]"

    @classmethod
    def generate_unique_number(cls):
        while True:
            code = f"CV-ORG-{uuid.uuid4().hex[:6].upper()}"
            if not cls.objects.filter(org_number=code).exists():
                return code


class UserProfile(models.Model):
    user = models.OneToOneField(User, related_name='profile', on_delete=models.CASCADE)
    organization = models.ForeignKey(Organization, related_name='members', on_delete=models.SET_NULL, null=True, blank=True)
    role = models.CharField(max_length=64, default='Staff')
    phone = models.CharField(max_length=50, blank=True, default='')

    def __str__(self):
        return f"{self.user.username} ({self.role})"


class SharedRecord(models.Model):
    """Lossless storage for frontend records not represented by relational models."""
    organization_key = models.CharField(max_length=64, default='default', db_index=True)
    owner = models.ForeignKey(User, related_name='shared_records', on_delete=models.CASCADE, null=True, blank=True)
    collection = models.CharField(max_length=64, db_index=True)
    record_id = models.CharField(max_length=255)
    data = models.JSONField(default=dict)
    is_deleted = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['organization_key', 'collection', 'record_id'], name='unique_shared_record')
        ]
        ordering = ['collection', 'record_id']

    def __str__(self):
        return f"{self.organization_key}/{self.collection}/{self.record_id}"


class OwnedModel(models.Model):
    """Common owner boundary for account-private application data."""
    owner = models.ForeignKey(User, related_name='%(app_label)s_%(class)s_records', on_delete=models.CASCADE, null=True, blank=True, db_index=True)

    class Meta:
        abstract = True


class OwnedViewSetMixin:
    """Restrict list/detail lookups and assign ownership exclusively server-side."""
    def get_queryset(self):
        return super().get_queryset().filter(owner=self.request.user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)
