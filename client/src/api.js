const isMentorSubpath = typeof window !== 'undefined' && /^\/mentor(\/|$)/i.test(window.location.pathname);
const API_BASE = isMentorSubpath ? '/mentor/api' : '/api';

let getAuthToken = async () => null;

async function authFetch(url, options = {}) {
    const token = await getAuthToken();
    return fetch(url, {
        ...options,
        headers: {
            ...(options.headers || {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {})
        }
    });
}

async function handleResponse(res, fallbackErrorMsg) {
    if (!res.ok) {
        let errData = {};
        try { errData = await res.json(); } catch { /* ignore non-JSON error body */ }
        const err = new Error(errData.error || fallbackErrorMsg);
        err.status = res.status;
        err.code = errData.code;
        if (errData.rateLimit) err.rateLimit = errData.rateLimit;
        if (errData.banInfo) err.banInfo = errData.banInfo;
        throw err;
    }
    return res.json();
}

export const api = {
    setTokenGetter(fn) { getAuthToken = fn; },

    async checkHealth() {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        try {
            const res = await fetch(`${API_BASE}/health`, {
                cache: 'no-store',
                signal: controller.signal
            });
            if (!res.ok) return false;
            const data = await res.json();
            return Boolean(data?.ok);
        } catch {
            return false;
        } finally {
            clearTimeout(timer);
        }
    },

    async getTermsStatus() {
        const res = await authFetch(`${API_BASE}/terms-status`);
        return handleResponse(res, 'Failed to verify Terms & Conditions status');
    },

    async acceptTerms() {
        const res = await authFetch(`${API_BASE}/accept-terms`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        return handleResponse(res, 'Failed to accept Terms & Conditions');
    },

    async getThreads() {
        const res = await authFetch(`${API_BASE}/threads`);
        return handleResponse(res, 'Failed to fetch conversations');
    },

    async createThread(title = 'New Conversation') {
        const res = await authFetch(`${API_BASE}/threads`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title })
        });
        return handleResponse(res, 'Failed to create conversation');
    },

    async loadThread(threadId, { signal } = {}) {
        const res = await authFetch(`${API_BASE}/threads/${threadId}/load`, { signal });
        return handleResponse(res, 'Failed to load conversation');
    },

    async renameThread(threadId, title) {
        const res = await authFetch(`${API_BASE}/threads/${threadId}/title`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title })
        });
        return handleResponse(res, 'Failed to rename conversation');
    },

    async saveThreadNotes(threadId, notes) {
        const res = await authFetch(`${API_BASE}/threads/${threadId}/notes`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ notes })
        });
        return handleResponse(res, 'Failed to save notes');
    },

    async deleteThread(threadId) {
        const res = await authFetch(`${API_BASE}/threads/${threadId}`, { method: 'DELETE' });
        return handleResponse(res, 'Failed to delete conversation');
    },

    async sendChat(threadId, text, onEvent, { signal } = {}) {
        const res = await authFetch(`${API_BASE}/chat`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Accept': 'text/event-stream'
            },
            body: JSON.stringify({ threadId, userInput: text }),
            signal
        });

        if (!res.ok) {
            let errData = {};
            try { errData = await res.json(); } catch { /* ignore non-JSON error body */ }
            const err = new Error(errData.error || 'Failed to send message');
            err.status = res.status;
            err.code = errData.code;
            err.rateLimit = errData.rateLimit || null;
            err.banInfo = errData.banInfo || null;
            throw err;
        }

        const reader = res.body.getReader();
        const decoder = new TextDecoder('utf-8');
        let buffer = '';

        const processSseLine = (line) => {
            if (!line.trim().startsWith('data:')) return;
            try {
                const jsonStr = line.replace(/^data:\s*/, '').trim();
                if (jsonStr) {
                    const data = JSON.parse(jsonStr);
                    onEvent(data);
                }
            } catch (e) {
                console.error('Error parsing SSE data chunk:', e, line);
            }
        };

        while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true });
            const lines = buffer.split('\n');
            buffer = lines.pop();

            for (const line of lines) {
                processSseLine(line);
            }
        }

        buffer += decoder.decode();
        if (buffer) {
            for (const line of buffer.split('\n')) {
                processSseLine(line);
            }
        }
    },

    async getProfile() {
        const res = await authFetch(`${API_BASE}/profile`);
        return handleResponse(res, 'Failed to load Brother profile');
    },

    async updateProfile(profile) {
        const res = await authFetch(`${API_BASE}/profile`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(profile)
        });
        return handleResponse(res, 'Failed to save Brother profile');
    },

    async getSettings() {
        const res = await authFetch(`${API_BASE}/settings`);
        return handleResponse(res, 'Failed to load Mentor style settings');
    },

    async updateSettings(sliders) {
        const res = await authFetch(`${API_BASE}/settings`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(sliders)
        });
        return handleResponse(res, 'Failed to save Mentor style settings');
    },

    async getAchievements() {
        const res = await authFetch(`${API_BASE}/achievements`);
        return handleResponse(res, 'Failed to load Achievements and Masonic Passport');
    },

    async updatePassportItem(payload) {
        const res = await authFetch(`${API_BASE}/achievements/passport/item`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return handleResponse(res, 'Failed to update Masonic Passport activity');
    },

    async updatePassportMeta(payload) {
        const res = await authFetch(`${API_BASE}/achievements/passport/meta`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return handleResponse(res, 'Failed to save Masonic Passport details');
    },

    async openLiberalArtsLesson({ artKey, stageKey }) {
        const res = await authFetch(`${API_BASE}/achievements/liberal-arts/open-lesson`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ artKey, stageKey })
        });
        return handleResponse(res, 'Failed to open Liberal Arts lesson');
    },

    async openThreeDegreesLesson({ degreeKey, unitKey }) {
        const res = await authFetch(`${API_BASE}/achievements/three-degrees/open-lesson`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ degreeKey, unitKey })
        });
        return handleResponse(res, 'Failed to open Three Degrees lesson');
    },

    async getAwards() {
        const res = await authFetch(`${API_BASE}/awards`);
        return handleResponse(res, 'Failed to load awards and milestones');
    },

    async resolveAward(payload) {
        const res = await authFetch(`${API_BASE}/awards/resolve`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return handleResponse(res, 'Failed to resolve award');
    },

    async getCalendar() {
        const res = await authFetch(`${API_BASE}/calendar`);
        return handleResponse(res, 'Failed to load Masonic Calendar');
    },

    async getAdminModeration() {
        const res = await authFetch(`${API_BASE}/admin/moderation`);
        return handleResponse(res, 'Failed to fetch moderation logs');
    },

    async setAdminUserBanStatus(payload) {
        const res = await authFetch(`${API_BASE}/admin/ban-status`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return handleResponse(res, 'Failed to update user ban status');
    },

    async getAdminLibrary() {
        const res = await authFetch(`${API_BASE}/admin/library`);
        return handleResponse(res, 'Failed to fetch knowledge library status');
    },

    async syncAdminLibrary({ force = false } = {}) {
        const res = await authFetch(`${API_BASE}/admin/library/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ force: Boolean(force) })
        });
        return handleResponse(res, 'Failed to sync knowledge library');
    },

    async getBillingStatus() {
        const res = await authFetch(`${API_BASE}/billing/status`);
        return handleResponse(res, 'Failed to load subscription & quota status');
    },

    async createBillingCheckout(payload) {
        const res = await authFetch(`${API_BASE}/billing/checkout`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
        return handleResponse(res, 'Failed to start checkout session');
    },

    async createBillingPortal() {
        const res = await authFetch(`${API_BASE}/billing/portal`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        return handleResponse(res, 'Failed to open customer billing portal');
    },

    async syncBillingStatus() {
        const res = await authFetch(`${API_BASE}/billing/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' }
        });
        return handleResponse(res, 'Failed to sync subscription status');
    }
};
