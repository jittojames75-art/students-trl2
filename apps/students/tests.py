from rest_framework import status
from rest_framework.test import APITestCase


class StudentFeedbackAPITests(APITestCase):
    def test_feedback_crud_respond_and_summary(self):
        create_payload = {
            'student_name': 'Aarav Nair',
            'student_email': 'aarav@example.com',
            'program_title': 'Data Science and AI',
            'category': 'instructor',
            'overall_rating': 5,
            'instructor_rating': 5,
            'curriculum_rating': 4,
            'support_rating': 5,
            'title': 'Excellent mentoring',
            'comments': 'Clear explanations and practical lab exercises.',
            'suggestions': 'More weekend doubt-clearing clinics.',
            'is_anonymous': False,
        }
        res = self.client.post('/api/feedback/', create_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        fb_id = res.data['id']
        self.assertEqual(res.data['sentiment'], 'positive')
        self.assertEqual(res.data['status'], 'new')

        list_res = self.client.get('/api/feedback/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 1)

        respond_res = self.client.post(
            f'/api/feedback/{fb_id}/respond/',
            {'admin_response': 'Thank you! Added weekly clinics.', 'status': 'actioned', 'responded_by': 'Admin'},
            format='json',
        )
        self.assertEqual(respond_res.status_code, status.HTTP_200_OK)
        self.assertEqual(respond_res.data['status'], 'actioned')
        self.assertEqual(respond_res.data['admin_response'], 'Thank you! Added weekly clinics.')

        summary_res = self.client.get('/api/feedback/summary/')
        self.assertEqual(summary_res.status_code, status.HTTP_200_OK)
        self.assertEqual(summary_res.data['total'], 1)
        self.assertEqual(summary_res.data['avg_overall'], 5.0)

        del_res = self.client.delete(f'/api/feedback/{fb_id}/')
        self.assertEqual(del_res.status_code, status.HTTP_204_NO_CONTENT)


class AcademyLifecycleAPITests(APITestCase):
    def test_program_student_payment_fee_adjustment_attendance_and_reminders(self):
        # 1. Create Program (verifies Decimal GST & installment calculation)
        prog_res = self.client.post(
            '/api/programs/',
            {
                'title': 'Full Stack Engineering',
                'type': 'course',
                'category': 'Software',
                'base_fee': '15000.00',
                'gst_percent': '18.00',
                'gst_amount': '0.00',
                'full_amount': '0.00',
                'installment_months': 3,
                'installment_amount': '0.00',
            },
            format='json',
        )
        self.assertEqual(prog_res.status_code, status.HTTP_201_CREATED)
        program_id = prog_res.data['id']
        self.assertEqual(float(prog_res.data['gst_amount']), 2700.0)
        self.assertEqual(float(prog_res.data['full_amount']), 17700.0)
        self.assertEqual(float(prog_res.data['installment_amount']), 5900.0)

        # 2. Create Student with 3 Installments
        stu_res = self.client.post(
            '/api/students/',
            {
                'student_id': 'STU-9001',
                'name': 'Meera Krishnan',
                'email': 'meera@example.com',
                'phone': '+91 9876500001',
                'program': program_id,
                'program_title': 'Full Stack Engineering',
                'program_type': 'course',
                'enrollment_date': '2026-12-08',
                'payment_mode': 'installment',
                'total_fee': '17700.00',
                'paid_amount': '0.00',
                'remaining_balance': '17700.00',
                'installments': [
                    {'month': 1, 'title': 'Month 1', 'amount': 5900, 'dueDate': '2026-12-08', 'status': 'pending'},
                    {'month': 2, 'title': 'Month 2', 'amount': 5900, 'dueDate': '2027-01-07', 'status': 'pending'},
                    {'month': 3, 'title': 'Month 3', 'amount': 5900, 'dueDate': '2027-02-06', 'status': 'pending'},
                ],
            },
            format='json',
        )
        self.assertEqual(stu_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(len(stu_res.data['installments']), 3)
        inst1_id = stu_res.data['installments'][0]['id']

        # 3. Record Payment (and ensure duplicate payment on same installment is rejected)
        pay_res = self.client.post(
            '/api/students/STU-9001/record-payment/',
            {'installment_id': inst1_id, 'payment_method': 'UPI / QR'},
            format='json',
        )
        self.assertEqual(pay_res.status_code, status.HTTP_200_OK)
        self.assertEqual(float(pay_res.data['student']['paid_amount']), 5900.0)
        self.assertEqual(float(pay_res.data['student']['remaining_balance']), 11800.0)

        dup_pay_res = self.client.post(
            '/api/students/STU-9001/record-payment/',
            {'installment_id': inst1_id, 'payment_method': 'UPI / QR'},
            format='json',
        )
        self.assertEqual(dup_pay_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Adjust Fee (verifies float/Decimal compatibility)
        adj_res = self.client.post(
            '/api/students/STU-9001/adjust-fee/',
            {'total_fee': 15900, 'remaining_balance': 10000, 'installments': []},
            format='json',
        )
        self.assertEqual(adj_res.status_code, status.HTTP_200_OK)
        self.assertEqual(float(adj_res.data['student']['total_fee']), 15900.0)
        self.assertEqual(float(adj_res.data['student']['remaining_balance']), 10000.0)

        # 4b. Patch student enrollment_date (customizable admission date)
        patch_res = self.client.patch(
            '/api/students/STU-9001/',
            {'enrollment_date': '2026-11-15'},
            format='json',
        )
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        self.assertEqual(patch_res.data['enrollment_date'], '2026-11-15')

        # 4c. Edit all fees & installments + add extension installment
        full_edit_res = self.client.post(
            '/api/students/STU-9001/adjust-fee/',
            {
                'total_fee': 20900,
                'paid_amount': 5900,
                'remaining_balance': 15000,
                'replace_installments': True,
                'installments': [
                    {'id': inst1_id, 'month': 1, 'title': 'Month 1 Edited', 'amount': 5900, 'dueDate': '2026-12-08', 'status': 'paid'},
                    {'month': 2, 'title': 'Month 2 Custom', 'amount': 10000, 'dueDate': '2027-01-10', 'status': 'pending'},
                    {'month': 3, 'title': 'Extension (+1 Mo)', 'amount': 5000, 'dueDate': '2027-02-15', 'status': 'pending'},
                ],
            },
            format='json',
        )
        self.assertEqual(full_edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(full_edit_res.data['student']['installments']), 3)
        self.assertEqual(full_edit_res.data['student']['installments'][0]['title'], 'Month 1 Edited')
        self.assertEqual(float(full_edit_res.data['student']['installments'][2]['amount']), 5000.0)

        # 4d. Extend program duration & fees via PATCH
        ext_prog_res = self.client.patch(
            f'/api/programs/{program_id}/',
            {'duration': '6 Months', 'installment_months': 4},
            format='json',
        )
        self.assertEqual(ext_prog_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ext_prog_res.data['duration'], '6 Months')

        # 5. Bulk Mark Attendance & Query Filter
        att_res = self.client.post(
            '/api/attendance/bulk-mark/',
            {
                'records': [
                    {'date': '2026-12-08', 'student_id': 'STU-9001', 'program_id': program_id, 'status': 'present'}
                ]
            },
            format='json',
        )
        self.assertEqual(att_res.status_code, status.HTTP_200_OK)
        self.assertEqual(att_res.data['count'], 1)

        att_list = self.client.get('/api/attendance/?date=2026-12-08')
        self.assertEqual(att_list.status_code, status.HTTP_200_OK)
        self.assertEqual(len(att_list.data), 1)

        # 6. Trigger Due Reminders
        rem_res = self.client.post('/api/trigger-due-reminders/', {}, format='json')
        self.assertEqual(rem_res.status_code, status.HTTP_200_OK)
        self.assertEqual(rem_res.data['count'], 1)
