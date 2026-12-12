import { apiClient } from './client'

export const userApi = {
  getMe: () => apiClient.get('/users/me/').then((r) => r.data),
  updateMe: (data) => apiClient.patch('/users/me/', data).then((r) => r.data),
  // Axios needs `{ data: ... }` explicitly for a DELETE body -- passing the
  // payload directly would be read as request config, not sent at all.
  deleteMe: (password) => apiClient.delete('/users/me/', { data: { password } }).then((r) => r.data),
  uploadAvatar: (file) => {
    const form = new FormData()
    form.append('avatar', file)
    return apiClient.post('/users/me/avatar/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data)
  },
  getUsers: (params) => apiClient.get('/users/', { params }).then((r) => r.data),
  getUser: (id) => apiClient.get(`/users/${id}/`).then((r) => r.data),
  updateUser: (id, data) => apiClient.patch(`/users/${id}/`, data).then((r) => r.data),
  deleteUser: (id) => apiClient.delete(`/users/${id}/`).then((r) => r.data),
  adminCreateUser: (data) => apiClient.post('/users/admin/create/', data).then((r) => r.data),
  getStaff: (params) => apiClient.get('/users/admin/staff/', { params }).then((r) => r.data),
  changeStaffRole: (id, role) => apiClient.post(`/users/admin/staff/${id}/role/`, { role }).then((r) => r.data),

  getMyVerification: () => apiClient.get('/users/verification/me/').then((r) => r.data),
  submitVerification: (data) => {
    const form = new FormData()
    Object.entries(data).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, v)
    })
    return apiClient.post('/users/verification/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data)
  },
  getVerifications: (params) => apiClient.get('/users/admin/verifications/', { params }).then((r) => r.data),
  reviewVerification: (id, action, reason) =>
    apiClient.post(`/users/admin/verifications/${id}/${action}/`, reason ? { reason } : {}).then((r) => r.data),

  getMyOrganizationVerification: (organizationId) =>
    apiClient.get('/users/organization-verification/me/', { params: { organization_id: organizationId } }).then((r) => r.data),
  submitOrganizationVerification: (data) => {
    const form = new FormData()
    Object.entries(data).forEach(([k, v]) => {
      if (v !== undefined && v !== null) form.append(k, v)
    })
    return apiClient.post('/users/organization-verification/', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }).then((r) => r.data)
  },
  getOrganizationVerifications: (params) => apiClient.get('/users/admin/organization-verifications/', { params }).then((r) => r.data),
  reviewOrganizationVerification: (id, action, reason) =>
    apiClient.post(`/users/admin/organization-verifications/${id}/${action}/`, reason ? { reason } : {}).then((r) => r.data),

  getMyOrganizationChangeRequests: () => apiClient.get('/users/organization-change-requests/mine/').then((r) => r.data),
  submitOrganizationChangeRequest: (data) => apiClient.post('/users/organization-change-requests/', data).then((r) => r.data),
  cancelOrganizationChangeRequest: (id) =>
    apiClient.post(`/users/organization-change-requests/${id}/cancel/`).then((r) => r.data),
  confirmRecoveryEmailChange: (token) =>
    apiClient.post('/users/organization-change-requests/confirm-recovery-email/', { token }).then((r) => r.data),
  getOrganizationChangeRequests: (params) => apiClient.get('/users/admin/organization-change-requests/', { params }).then((r) => r.data),
  reviewOrganizationChangeRequest: (id, action, reason) =>
    apiClient.post(`/users/admin/organization-change-requests/${id}/${action}/`, reason ? { reason } : {}).then((r) => r.data),

  getFundraisers: (params) => apiClient.get('/users/fundraisers/', { params }).then((r) => r.data),
  getFundraiser: (id) => apiClient.get(`/users/fundraisers/${id}/`).then((r) => r.data),
}
