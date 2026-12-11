import type {
    AdaptationItem,
    AutomationEvent,
    AutomationRule,
    GameStateResponse,
    OperationItem,
    ReconciliationResponse,
} from './types';

export const formatRub = (kopecks: number): string =>
    `${(kopecks / 100).toLocaleString('ru-RU', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })} ₽`;

async function request<T>(url: string, options?: RequestInit): Promise<T> {
    const res = await fetch(url, {
        headers: { 'Content-Type': 'application/json' },
        ...options,
    });
    if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: 'Ошибка сервера' }));
        throw new Error(err.detail || `HTTP ${res.status}`);
    }
    return res.json();
}

export const api = {
    getState: () => request<GameStateResponse>('/api/state'),

    purchase: (store_id: number, product_id: number, qty: number) =>
        request<{ operation_id: number; total_amount: number }>('/api/operations/purchase', {
            method: 'POST',
            body: JSON.stringify({ store_id, product_id, qty }),
        }),

    sale: (store_id: number, product_id: number, qty: number) =>
        request<{ operation_id: number; total_amount: number; automation_events: AutomationEvent[] }>(
            '/api/operations/sale',
            { method: 'POST', body: JSON.stringify({ store_id, product_id, qty }) }
        ),

    withdraw: (amount: number) =>
        request<{ operation_id: number; withdrawn: number }>('/api/game/withdraw', {
            method: 'POST',
            body: JSON.stringify({ amount }),
        }),

    upgrade: () =>
        request<{ new_stage: string; cost: number }>('/api/game/upgrade', { method: 'POST' }),

    resetGame: () => request<{ status: string }>('/api/game/reset', { method: 'POST' }),

    simulate: (days: number) =>
        request<{
            simulated_days: number;
            current_day: number;
            sales_operations: number;
            revenue: number;
            rent_paid: number;
            automation_events: AutomationEvent[];
        }>('/api/simulate', { method: 'POST', body: JSON.stringify({ days }) }),

    getReconciliation: () => request<ReconciliationResponse>('/api/reconciliation'),

    getOperations: (params: Record<string, string | number | undefined>) => {
        const qs = new URLSearchParams();
        Object.entries(params).forEach(([k, v]) => {
            if (v !== undefined && v !== '') qs.set(k, String(v));
        });
        return request<{ total: number; items: OperationItem[] }>(`/api/operations?${qs.toString()}`);
    },

    getRules: () => request<AutomationRule[]>('/api/rules'),

    createRule: (payload: {
        store_id: number;
        product_id: number;
        min_threshold: number;
        order_qty: number;
    }) => request<{ id: number }>('/api/rules', { method: 'POST', body: JSON.stringify(payload) }),

    updateRule: (id: number, payload: Partial<AutomationRule>) =>
        request<{ status: string }>(`/api/rules/${id}`, {
            method: 'PATCH',
            body: JSON.stringify(payload),
        }),

    deleteRule: (id: number) =>
        request<{ status: string }>(`/api/rules/${id}`, { method: 'DELETE' }),

    getAdaptation: () => request<AdaptationItem[]>('/api/adaptation'),

    resetAdaptation: () =>
        request<{ status: string }>('/api/adaptation/reset', { method: 'POST' }),
};
