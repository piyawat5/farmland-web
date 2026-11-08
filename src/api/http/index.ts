import type { ApiClient } from '../contract'
import { baseURL, http } from './client'

// ตัวจริง — ยิง backend ตาม API.md
const get = async <T>(url: string, params?: object) => (await http.get<T>(url, { params })).data
const post = async <T>(url: string, body?: unknown) => (await http.post<T>(url, body ?? {})).data
const patch = async <T>(url: string, body: unknown) => (await http.patch<T>(url, body)).data
const put = async <T>(url: string, body: unknown) => (await http.put<T>(url, body)).data
const del = async (url: string) => {
  await http.delete(url)
}

export const httpApi: ApiClient = {
  isDemo: false,

  auth: {
    login: (email, password) => post('/auth/login', { email, password }),
    register: (input) => post('/auth/register', input),
    logout: async (refreshToken) => {
      await post('/auth/logout', refreshToken ? { refreshToken } : {}).catch(() => undefined)
    },
    me: () => get('/auth/me'),
    updateProfile: (input) => patch('/auth/me', input),
    updatePrefs: (p) => patch('/auth/me/prefs', p),
    changePassword: async (input) => {
      await post('/auth/me/password', input)
    },
    providers: async () => (await get<{ providers: Awaited<ReturnType<ApiClient['auth']['providers']>> }>('/auth/providers')).providers,
    oauthStartUrl: (provider) => `${baseURL}/auth/oauth/${provider}/start`,
  },

  billing: {
    shop: () => get('/public/shop'),
    plans: () => get('/billing/plans'),
    me: () => get('/billing/me'),
    createSlip: (input) => post('/billing/slips', input),
  },

  uploads: {
    image: async (file, kind) => {
      const form = new FormData()
      form.append('image', file)
      const { data } = await http.post('/uploads/image', form, {
        params: { kind },
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      return data
    },
  },

  attention: {
    list: async () => (await get<{ items: Awaited<ReturnType<ApiClient['attention']['list']>> }>('/attention')).items,
  },

  admin: {
    overview: () => get('/admin/overview'),
    users: (q) => get('/admin/users', q),
    user: (id) => get(`/admin/users/${id}`),
    updateUser: (id, input) => patch(`/admin/users/${id}`, input),
    grant: (userId, input) => post(`/admin/users/${userId}/subscriptions`, input),
    revoke: (id) => post(`/admin/subscriptions/${id}/revoke`),
    slips: (q) => get('/admin/slips', q),
    approveSlip: (id, note) => post(`/admin/slips/${id}/approve`, { note: note ?? null }),
    rejectSlip: (id, reason) => post(`/admin/slips/${id}/reject`, { reason }),
    plans: () => get('/admin/plans'),
    createPlan: (input) => post('/admin/plans', input),
    updatePlan: (id, input) => patch(`/admin/plans/${id}`, input),
    deletePlan: (id) => del(`/admin/plans/${id}`),
    settings: () => get('/admin/settings'),
    updateSettings: (input) => put('/admin/settings', input),
  },
}
