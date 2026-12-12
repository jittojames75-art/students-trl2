from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.core.models import Organization, SharedRecord
from apps.students.models import Student
from datetime import date

User = get_user_model()


class CoreEndpointsAndAuthTests(APITestCase):
    def test_root_endpoint_returns_200_with_endpoints(self):
        res = self.client.get('/', HTTP_ACCEPT='application/json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], 'online')
        self.assertIn('endpoints', res.data)
        self.assertIn('api_root', res.data['endpoints'])

    def test_register_and_login_with_duplicate_email_handling(self):
        reg_res = self.client.post(
            '/api/auth/register/',
            {
                'username': 'faculty1',
                'email': 'shared@convosis.com',
                'password': 'password123',
                'full_name': 'Faculty One',
                'role': 'Admin',
                'org_number': 'CV-ORG-TEST1',
                'org_name': 'Test Academy',
            },
            format='json',
        )
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(reg_res.data['user']['organization_number'], 'CV-ORG-TEST1')

        # Second user with same email must not break email login lookup
        User.objects.create_user(
            username='faculty2',
            email='shared@convosis.com',
            password='password123',
        )
        login_res = self.client.post(
            '/api/auth/login/',
            {'username': 'shared@convosis.com', 'password': 'password123'},
            format='json',
        )
        self.assertEqual(login_res.status_code, status.HTTP_200_OK)
        self.assertEqual(login_res.data['user']['username'], 'faculty1')

    def test_organization_current_and_verify_number(self):
        cur_res = self.client.get('/api/organizations/current/')
        self.assertEqual(cur_res.status_code, status.HTTP_200_OK)
        org_num = cur_res.data['org_number']

        taken_res = self.client.get(f'/api/organizations/verify_number/?number={org_num}')
        self.assertEqual(taken_res.status_code, status.HTTP_200_OK)
        self.assertFalse(taken_res.data['is_unique'])

        free_res = self.client.get('/api/organizations/verify_number/?number=CV-ORG-UNIQUE99')
        self.assertEqual(free_res.status_code, status.HTTP_200_OK)
        self.assertTrue(free_res.data['is_unique'])

    def test_admin_stats_endpoint(self):
        res = self.client.get('/api/admin/stats/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('total_programs', res.data)
        self.assertIn('total_students', res.data)
        self.assertIn('total_collected', res.data)


class MultiAccountIsolationTests(APITestCase):
    def create_account(self, username):
        response = self.client.post('/api/auth/register/', {
            'username': username,
            'email': f'{username}@example.test',
            'password': 'Complex-pass-912',
            'full_name': username,
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        return response.data

    def test_three_accounts_are_isolated_and_idor_is_hidden(self):
        user_a = self.create_account('user_a')
        user_b = self.create_account('user_b')
        user_c = self.create_account('user_c')
        a = User.objects.get(username='user_a')
        student = Student.objects.create(
            owner=a, student_id='PRIVATE-A-1', name='Private A Student',
            email='private-a@example.test', enrollment_date=date(2026, 1, 1),
        )
        SharedRecord.objects.create(
            owner=a, organization_key=str(a.pk), collection='students',
            record_id='private-file', data={'id': 'private-file', 'name': 'A-only document'},
        )
        for account in (user_b, user_c):
            self.client.credentials(HTTP_AUTHORIZATION=f"Token {account['token']}")
            self.assertEqual(self.client.get('/api/students/').data, [])
            self.assertEqual(self.client.get(f'/api/students/{student.pk}/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(self.client.get('/api/students/?search=Private').data, [])
            self.assertEqual(self.client.patch(f'/api/students/{student.pk}/', {'name': 'stolen'}, format='json').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(self.client.delete(f'/api/students/{student.pk}/').status_code, status.HTTP_404_NOT_FOUND)
            self.assertEqual(self.client.get('/api/shared-data/').data['collections']['students'], [])
            self.assertEqual(self.client.get('/api/shared-data/').data['collections']['students'], [])
            self.assertEqual(self.client.get('/api/admin/stats/').data['total_students'], 0)

        self.client.credentials(HTTP_AUTHORIZATION=f"Token {user_a['token']}")
        self.assertEqual(self.client.get('/api/students/').data[0]['name'], 'Private A Student')
        self.assertEqual(self.client.get('/api/shared-data/').data['collections']['students'][0]['name'], 'A-only document')

    def test_private_api_requires_authentication_and_registration_does_not_escalate(self):
        self.assertEqual(self.client.get('/api/students/').status_code, status.HTTP_401_UNAUTHORIZED)
        response = self.client.post('/api/auth/register/', {
            'username': 'ordinary', 'email': 'ordinary@example.test',
            'password': 'Complex-pass-912', 'role': 'Super Admin',
        }, format='json')
        user = User.objects.get(username='ordinary')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertFalse(user.is_staff)
        self.assertFalse(user.is_superuser)
