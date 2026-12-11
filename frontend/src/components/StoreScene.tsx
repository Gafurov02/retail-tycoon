import { useState } from 'react';
import { PackagePlus, ShoppingBag, Sparkles, Store } from 'lucide-react';
import { formatRub } from '../api/client';
import type { GameStateResponse } from '../api/types';

interface Props {
    state: GameStateResponse;
    busy: boolean;
    events: string[];
    onPurchase: (storeId: number, productId: number, qty: number) => void;
    onSale: (storeId: number, productId: number, qty: number) => void;
}

export function StoreScene({ state, busy, events, onPurchase, onSale }: Props) {
    const [activeStoreId, setActiveStoreId] = useState<number>(state.stores[0]?.id ?? 1);
    const currentStore = state.stores.find((s) => s.id === activeStoreId) ?? state.stores[0];

    if (!currentStore) return null;

    const revenueProgress = state.next_upgrade
        ? Math.min(100, Math.round((state.kpis.revenue / state.next_upgrade.min_revenue) * 100))
        : 100;

    return (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Левая часть: визуал магазина и полки */}
            <div className="space-y-4 lg:col-span-8">
                {/* Переключатель филиалов */}
                {state.stores.length > 1 && (
                    <div className="flex flex-wrap gap-2">
                        {state.stores.map((s) => (
                            <button
                                key={s.id}
                                onClick={() => setActiveStoreId(s.id)}
                                className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-sm font-semibold transition ${
                                    s.id === currentStore.id
                                        ? 'border-indigo-500 bg-indigo-600 text-white shadow-sm'
                                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                                }`}
                            >
                                <Store size={15} /> {s.name}
                            </button>
                        ))}
                    </div>
                )}

                {/* Карточка-витрина текущего этапа */}
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                    <div className="bg-gradient-to-r from-indigo-600 via-indigo-500 to-blue-500 p-5 text-white">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <div className="text-xs font-medium uppercase tracking-wider text-indigo-100">
                                    Торговая точка • Аренда {formatRub(currentStore.rent_per_day)}/день
                                </div>
                                <h2 className="mt-0.5 text-xl font-bold">{currentStore.name}</h2>
                            </div>
                            <div className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-medium backdrop-blur">
                                Выручка всего: <span className="font-bold">{formatRub(state.kpis.revenue)}</span>
                            </div>
                        </div>

                        {state.next_upgrade && (
                            <div className="mt-4 rounded-xl bg-black/15 p-3 text-xs">
                                <div className="flex justify-between font-medium">
                                    <span>Цель: {state.next_upgrade.title}</span>
                                    <span>
                    {formatRub(state.kpis.revenue)} / {formatRub(state.next_upgrade.min_revenue)}
                  </span>
                                </div>
                                <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/20">
                                    <div
                                        className="h-full rounded-full bg-amber-300 transition-all duration-300"
                                        style={{ width: `${revenueProgress}%` }}
                                    />
                                </div>
                                <div className="mt-1 text-[11px] text-indigo-100">
                                    Стоимость перехода: {formatRub(state.next_upgrade.cost)} • {state.next_upgrade.benefits}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Полки с товарами */}
                    <div className="grid grid-cols-1 gap-4 p-5 sm:grid-cols-2">
                        {currentStore.inventory.map((item) => {
                            const fillPct = Math.min(100, Math.round((item.quantity / 30) * 100));
                            const barColor =
                                item.quantity === 0
                                    ? 'bg-rose-500'
                                    : item.quantity <= 8
                                        ? 'bg-amber-400'
                                        : 'bg-emerald-500';

                            return (
                                <div
                                    key={item.product_id}
                                    className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-indigo-300"
                                >
                                    <div>
                                        <div className="flex items-start justify-between gap-2">
                                            <div>
                                                <span className="text-[11px] font-medium text-slate-400">{item.category}</span>
                                                <h3 className="font-bold text-slate-900">{item.name}</h3>
                                            </div>
                                            <span
                                                title="Текущий множитель адаптации спроса"
                                                className={`rounded-md px-2 py-0.5 text-xs font-semibold ${
                                                    item.demand_multiplier > 1.02
                                                        ? 'bg-emerald-100 text-emerald-700'
                                                        : item.demand_multiplier < 0.98
                                                            ? 'bg-rose-100 text-rose-700'
                                                            : 'bg-slate-200 text-slate-600'
                                                }`}
                                            >
                        Спрос {item.demand_multiplier.toFixed(2)}x
                      </span>
                                        </div>

                                        <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                                            <span>Закуп: {formatRub(item.buy_price)}</span>
                                            <span>Продажа: {formatRub(item.sell_price)}</span>
                                        </div>

                                        <div className="mt-3">
                                            <div className="flex justify-between text-xs font-semibold">
                        <span className={item.quantity === 0 ? 'text-rose-600' : 'text-slate-700'}>
                          {item.quantity === 0 ? 'Пустая полка!' : `На полке: ${item.quantity} шт.`}
                        </span>
                                            </div>
                                            <div className="mt-1 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                                                <div className={`h-full transition-all ${barColor}`} style={{ width: `${fillPct}%` }} />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="mt-4 flex gap-2">
                                        <button
                                            disabled={busy}
                                            onClick={() => onPurchase(currentStore.id, item.product_id, 10)}
                                            className="flex flex-1 items-center justify-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 disabled:opacity-50"
                                        >
                                            <PackagePlus size={14} /> +10 шт.
                                        </button>
                                        <button
                                            disabled={busy || item.quantity === 0}
                                            onClick={() => onSale(currentStore.id, item.product_id, 1)}
                                            className="flex flex-1 items-center justify-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:bg-slate-300 disabled:cursor-not-allowed"
                                        >
                                            <ShoppingBag size={14} /> Продать 1
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Правая часть: живая лента событий */}
            <div className="lg:col-span-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                    <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                        <Sparkles size={16} className="text-indigo-600" />
                        <h3 className="font-bold text-slate-900">Лента событий</h3>
                    </div>
                    {events.length === 0 ? (
                        <p className="py-8 text-center text-xs text-slate-400">
                            Проведите закупку, продажу или нажмите «+1д / +5д» сверху, чтобы увидеть поток покупателей и работу автоматики.
                        </p>
                    ) : (
                        <ul className="mt-3 max-h-[460px] space-y-2 overflow-y-auto pr-1 text-xs">
                            {events.map((msg, idx) => (
                                <li key={idx} className="rounded-lg border border-slate-100 bg-slate-50 p-2.5 text-slate-700">
                                    {msg}
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            </div>
        </div>
    );
}
