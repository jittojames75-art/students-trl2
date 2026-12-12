// Dynamic API base URL: Render provides a hostname; local development uses Django on port 8000.
const configuredApiUrl = (import.meta.env.VITE_API_URL || '').trim();
const apiOrigin = configuredApiUrl
  ? (/^https?:\/\//i.test(configuredApiUrl) ? configuredApiUrl : `https://${configuredApiUrl}`)
  : 'http://127.0.0.1:8000';
export const API_BASE_URL = `${apiOrigin.replace(/\/+$/, '').replace(/\/api$/i, '')}/api`;
export const BACKEND_ORIGIN = API_BASE_URL.replace(/\/api$/, '');

const authenticatedFetch = (url, options = {}) => {
  const token = localStorage.getItem('convosis_auth_token');
  const headers = new Headers(options.headers || {});
  if (token) headers.set('Authorization', `Token ${token}`);
  return window.fetch(url, { ...options, headers });
};
async function parseError(res, fallbackMessage) {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    return `${fallbackMessage} (API returned ${res.status} ${res.statusText || 'error'} instead of JSON.)`;
  }
  const err = await res.json().catch(() => ({}));
  return err.error || err.detail || fallbackMessage;
}

async function parseJsonResponse(res, fallbackMessage) {
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error(`${fallbackMessage} (API returned ${res.status} ${res.statusText || 'error'} instead of JSON.)`);
  }
  try {
    return await res.json();
  } catch {
    throw new Error(`${fallbackMessage} (API returned invalid JSON.)`);
  }
}

/**
 * Convosis Django REST API Client
 */
export const ConvosisApi = {
  async getSharedData(organization = 'default') {
    const res = await authenticatedFetch(`${API_BASE_URL}/shared-data/?organization=${encodeURIComponent(organization)}`);
    if (!res.ok) throw new Error('Failed to load shared database data');
    return res.json();
  },

  async saveSharedData(organization, collections) {
    const res = await authenticatedFetch(`${API_BASE_URL}/shared-data/`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organization, collections })
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to save shared database data'));
    return res.json();
  },

  async deleteSharedRecord(organization, collection, id) {
    const res = await authenticatedFetch(`${API_BASE_URL}/shared-data/`, {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organization, collection, id })
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to remove shared record'));
    return res.json();
  },

  // Check backend server status
  async checkHealth() {
    try {
      const response = await authenticatedFetch(`${API_BASE_URL}/programs/`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      return { connected: response.ok, status: response.status };
    } catch (err) {
      return { connected: false, error: err.message };
    }
  },

  // Organization Management (Unique Org Number)
  async getOrganization() {
    const res = await authenticatedFetch(`${API_BASE_URL}/organizations/current/`);
    if (!res.ok) throw new Error('Failed to fetch organization');
    return res.json();
  },

  async verifyOrgNumber(number) {
    const res = await authenticatedFetch(`${API_BASE_URL}/organizations/verify_number/?number=${encodeURIComponent(number)}`);
    if (!res.ok) throw new Error('Failed to verify organization number');
    return res.json();
  },

  async updateOrganization(orgId, orgData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/organizations/${orgId}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orgData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.org_number?.[0] || err.detail || 'Failed to update organization');
    }
    return res.json();
  },

  // Authentication & Multi-User Support
  async login(username, password) {
    const res = await authenticatedFetch(`${API_BASE_URL}/auth/login/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await parseJsonResponse(res, 'Login failed.');
    if (!res.ok) {
      const msg = data.non_field_errors?.[0] || data.detail || 'Login failed. Invalid credentials.';
      throw new Error(msg);
    }
    localStorage.setItem('convosis_auth_token', data.token);
    return data;
  },

  async register(userData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/auth/register/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(userData)
    });
    const data = await parseJsonResponse(res, 'Registration failed.');
    if (!res.ok) {
      const msg = data.username?.[0] || data.email?.[0] || data.password?.[0] || 'Registration failed.';
      throw new Error(msg);
    }
    localStorage.setItem('convosis_auth_token', data.token);
    return data;
  },

  async logout() {
    return authenticatedFetch(`${API_BASE_URL}/auth/logout/`, { method: 'POST' });
  },

  async getUsers() {
    const res = await authenticatedFetch(`${API_BASE_URL}/users/`);
    if (!res.ok) throw new Error('Failed to fetch users');
    return res.json();
  },

  async deleteUser(userId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/users/${userId}/`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Failed to delete user');
    }
    return true;
  },

  async getAdminStats() {
    const res = await authenticatedFetch(`${API_BASE_URL}/admin/stats/`);
    if (!res.ok) throw new Error('Failed to fetch admin stats');
    return res.json();
  },

  // Programs (Courses & Internships)
  async getPrograms() {
    const res = await authenticatedFetch(`${API_BASE_URL}/programs/`);
    if (!res.ok) throw new Error('Failed to fetch programs');
    return res.json();
  },

  async createProgram(programData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/programs/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(programData)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to create program');
    }
    return res.json();
  },

  async updateProgram(programId, programData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/programs/${programId}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(programData)
    });
    if (!res.ok) {
      throw new Error(await parseError(res, 'Failed to update program'));
    }
    return res.json();
  },

  async deleteProgram(programId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/programs/${programId}/`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      throw new Error('Failed to delete program');
    }
    return true;
  },

  async createModule(programId, moduleData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/modules/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ program: programId, ...moduleData })
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create module'));
    return res.json();
  },

  async deleteModule(moduleId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/modules/${moduleId}/`, {
      method: 'DELETE'
    });
    return res.ok;
  },

  async createSubmodule(moduleId, subData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/submodules/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ module: moduleId, ...subData })
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create submodule'));
    return res.json();
  },

  async deleteSubmodule(submoduleId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/submodules/${submoduleId}/`, {
      method: 'DELETE'
    });
    return res.ok;
  },

  // Students & Admissions
  async getStudents() {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/`);
    if (!res.ok) throw new Error('Failed to fetch students');
    return res.json();
  },

  async createStudent(studentData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(studentData)
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to create student'));
    return res.json();
  },

  async updateStudent(studentId, studentData) {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/${studentId}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(studentData)
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to update student'));
    return res.json();
  },

  async deleteStudent(studentId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/${studentId}/`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      throw new Error('Failed to delete candidate record');
    }
    return true;
  },

  // Fees & Installments
  async recordPayment(studentId, payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/${studentId}/record-payment/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to record payment'));
    return res.json();
  },

  async adjustFee(studentId, payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/students/${studentId}/adjust-fee/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to adjust fee'));
    return res.json();
  },

  // Attendance
  async recordAttendanceBulk(payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/attendance/bulk-mark/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to record attendance'));
    return res.json();
  },

  // Email Reminders
  async triggerDueReminders() {
    const res = await authenticatedFetch(`${API_BASE_URL}/trigger-due-reminders/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    if (!res.ok) throw new Error(await parseError(res, 'Failed to trigger due reminders'));
    return res.json();
  },

  // Student Feedback
  async getFeedbacks() {
    const res = await authenticatedFetch(`${API_BASE_URL}/feedback/`);
    if (!res.ok) throw new Error('Failed to fetch student feedback');
    return res.json();
  },

  async createFeedback(payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/feedback/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.detail || 'Failed to submit feedback');
    }
    return res.json();
  },

  async respondToFeedback(feedbackId, payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/feedback/${feedbackId}/respond/`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to save feedback response');
    return res.json();
  },

  async updateFeedback(feedbackId, payload) {
    const res = await authenticatedFetch(`${API_BASE_URL}/feedback/${feedbackId}/`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!res.ok) throw new Error('Failed to update feedback');
    return res.json();
  },

  async deleteFeedback(feedbackId) {
    const res = await authenticatedFetch(`${API_BASE_URL}/feedback/${feedbackId}/`, {
      method: 'DELETE'
    });
    if (!res.ok) throw new Error('Failed to delete feedback');
    return true;
  }
};
