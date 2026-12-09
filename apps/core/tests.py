from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.core.models import Organization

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
