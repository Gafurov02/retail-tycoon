import { useEffect, useState } from 'react';
import { Bot, Plus, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { AutomationRule, StoreData } from '../api/types';

interface Props {
    stores: StoreData[];
    refreshKey: number;
    onNotify: (msg: string) => void;
}

export function AutomationTab({ stores, refreshKey, onNotify }: Props) {
    const [rules, setRules] = useState<AutomationRule[]>([]);
    const [storeId, setStoreId] = useState(stores[0]?.id ?? 1);
    const [productId, setProductId] = useState(stores[0]?.inventory[0]?.product_id ?? 1);
    const [minThreshold, setMinThreshold] = useState(8);
    const [orderQty, setOrderQty] = useState(20);

    const loadRules = () => api.getRules().then(setRules);

    useEffect(() => {
        loadRules();
    }, [refreshKey]);

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        try {
            await api.createRule({ store_id: storeId, product_id: productId, min_threshold: minThreshold, order_qty: orderQty });
            onNotify('Правило автозакупки создано');
            loadRules();
        } catch (err) {
            onNotify((err as Error).message);
        }
    };

    const toggleRule = async (r: AutomationRule) => {
        await api.updateRule(r.id, { is_enabled: !r.is_enabled });
        loadRules();
    };

    const removeRule = async (id: number) => {
        await api.deleteRule(id);
        loadRules();
    };

    const products = stores[0]?.inventory ?? [];

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <form onSubmit={handleCreate} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-4">
                <div className="flex items-center gap-2 font-bold text-slate-900">
                    <Plus size={18} className="text-indigo-600" /> Новое правило автозакупки
                </div>
                <div className="space-y-3 text-xs">
                    <label className="block">
                        <span className="font-medium text-slate-600">Магазин</span>
                        <select value={storeId} onChange={(e) => setStoreId(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 p-2">
                            {stores.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                        </select>
                    </label>
                    <label className="block">
                        <span className="font-medium text-slate-600">Товар</span>
                        <select value={productId} onChange={(e) => setProductId(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 p-2">
                            {products.map((p) => <option key={p.product_id} value={p.product_id}>{p.name}</option>)}
                        </select>
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                        <label className="block">
                            <span className="font-medium text-slate-600">Если остаток ≤</span>
                            <input type="number" min="0" value={minThreshold} onChange={(e) => setMinThreshold(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
                        </label>
                        <label className="block">
                            <span className="font-medium text-slate-600">Закупить (шт.)</span>
                            <input type="number" min="1" value={orderQty} onChange={(e) => setOrderQty(Number(e.target.value))} className="mt-1 w-full rounded-lg border border-slate-200 p-2" />
                        </label>
                    </div>
                    <button type="submit" className="w-full rounded-lg bg-indigo-600 py-2.5 font-semibold text-white hover:bg-indigo-700">
                        Добавить правило
                    </button>
                </div>
            </form>

            <div className="space-y-3 lg:col-span-8">
                {rules.map((r) => (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex items-center gap-3">
                            <div className={`rounded-xl p-2.5 ${r.is_enabled ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-400'}`}>
                                <Bot size={18} />
                            </div>
                            <div>
                                <div className="text-sm font-bold text-slate-900">
                                    {r.product_name} <span className="font-normal text-slate-500">({r.store_name})</span>
                                </div>
                                <div className="text-xs text-slate-600">
                                    Если остаток ≤ <b>{r.min_threshold} шт.</b> → автоматически закупить <b>{r.order_qty} шт.</b>
                                    {r.last_triggered_day && ` • Последний запуск: День ${r.last_triggered_day}`}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => toggleRule(r)}
                                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                                    r.is_enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-500'
                                }`}
                            >
                                {r.is_enabled ? 'Активно' : 'Выключено'}
                            </button>
                            <button onClick={() => removeRule(r.id)} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-600">
                                <Trash2 size={15} />
                            </button>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
