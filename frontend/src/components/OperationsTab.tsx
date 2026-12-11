import { useEffect, useState } from 'react';
import { CheckCircle2, AlertTriangle, Search } from 'lucide-react';
import { api, formatRub } from '../api/client';
import type { OperationItem, ReconciliationResponse, StoreData } from '../api/types';

interface Props {
    stores: StoreData[];
    refreshKey: number;
}

const TYPE_LABEL: Record<string, string> = {
    sale: 'Продажа',
    purchase: 'Закупка',
    rent: 'Аренда',
    withdrawal: 'Вывод владельцу',
    upgrade: 'Расширение',
};

const SOURCE_BADGE: Record<string, string> = {
    manual: 'bg-slate-100 text-slate-700',
    simulation: 'bg-blue-100 text-blue-700',
    auto_rule: 'bg-purple-100 text-purple-700',
    system: 'bg-amber-100 text-amber-700',
};

export function OperationsTab({ stores, refreshKey }: Props) {
    const [ops, setOps] = useState<OperationItem[]>([]);
    const [total, setTotal] = useState(0);
    const [rec, setRec] = useState<ReconciliationResponse | null>(null);

    const [storeId, setStoreId] = useState('');
    const [opType, setOpType] = useState('');
    const [source, setSource] = useState('');
    const [q, setQ] = useState('');

    useEffect(() => {
        api
            .getOperations({ store_id: storeId || undefined, type: opType || undefined, source: source || undefined, q, limit: 100 })
            .then((res) => {
                setOps(res.items);
                setTotal(res.total);
            });
        api.getReconciliation().then(setRec);
    }, [storeId, opType, source, q, refreshKey]);

    return (
        <div className="space-y-5">
            {/* Карточка сверки итогов */}
            {rec && (
                <div
                    className={`rounded-2xl border p-5 ${
                        rec.is_balanced ? 'border-emerald-200 bg-emerald-50/70' : 'border-rose-300 bg-rose-50'
                    }`}
                >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 font-bold text-slate-900">
                            {rec.is_balanced ? (
                                <CheckCircle2 className="text-emerald-600" size={20} />
                            ) : (
                                <AlertTriangle className="text-rose-600" size={20} />
                            )}
                            <span>
                Сверка итогов с журналом операций: {rec.is_balanced ? 'Сходится до копейки' : 'Найдено расхождение'}
              </span>
                        </div>
                        <span className="text-xs text-slate-600">
              Стартовый капитал: {formatRub(rec.initial_cash)}
            </span>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-5">
                        <div className="rounded-xl bg-white p-3 shadow-xs">
                            <div className="text-slate-500">Выручка</div>
                            <div className="mt-0.5 font-bold text-emerald-700">+{formatRub(rec.breakdown.revenue)}</div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-xs">
                            <div className="text-slate-500">Закупки</div>
                            <div className="mt-0.5 font-bold text-rose-700">-{formatRub(rec.breakdown.purchases)}</div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-xs">
                            <div className="text-slate-500">Аренда</div>
                            <div className="mt-0.5 font-bold text-rose-700">-{formatRub(rec.breakdown.rent)}</div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-xs">
                            <div className="text-slate-500">Выведено себе</div>
                            <div className="mt-0.5 font-bold text-indigo-700">{formatRub(rec.breakdown.withdrawals)}</div>
                        </div>
                        <div className="rounded-xl bg-white p-3 shadow-xs">
                            <div className="text-slate-500">Касса по журналу</div>
                            <div className="mt-0.5 font-bold text-slate-900">{formatRub(rec.expected_business_cash)}</div>
                        </div>
                    </div>
                </div>
            )}

            {/* Фильтры */}
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4">
                <div className="relative flex-1 min-w-[200px]">
                    <Search size={15} className="absolute left-3 top-2.5 text-slate-400" />
                    <input
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Поиск по комментарию..."
                        className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-xs"
                    />
                </div>
                <select value={storeId} onChange={(e) => setStoreId(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <option value="">Все магазины</option>
                    {stores.map((s) => (
                        <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                </select>
                <select value={opType} onChange={(e) => setOpType(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <option value="">Все типы</option>
                    <option value="sale">Продажи</option>
                    <option value="purchase">Закупки</option>
                    <option value="rent">Аренда</option>
                    <option value="withdrawal">Вывод владельцу</option>
                    <option value="upgrade">Расширение</option>
                </select>
                <select value={source} onChange={(e) => setSource(e.target.value)} className="rounded-lg border border-slate-200 px-3 py-2 text-xs">
                    <option value="">Все источники</option>
                    <option value="manual">Ручная</option>
                    <option value="simulation">Симуляция</option>
                    <option value="auto_rule">Автоправило</option>
                    <option value="system">Система</option>
                </select>
                <span className="text-xs text-slate-500">Найдено: {total}</span>
            </div>

            {/* Таблица */}
            <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
                <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-200 bg-slate-50 text-slate-600">
                    <tr>
                        <th className="px-4 py-3">День</th>
                        <th className="px-4 py-3">Тип</th>
                        <th className="px-4 py-3">Источник</th>
                        <th className="px-4 py-3">Магазин / Товар</th>
                        <th className="px-4 py-3 text-right">Остаток Δ</th>
                        <th className="px-4 py-3 text-right">Касса Δ</th>
                        <th className="px-4 py-3">Комментарий</th>
                    </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                    {ops.map((op) => (
                        <tr key={op.id} className="hover:bg-slate-50/80">
                            <td className="px-4 py-2.5 font-semibold text-slate-700">#{op.day}</td>
                            <td className="px-4 py-2.5 font-medium">{TYPE_LABEL[op.type] ?? op.type}</td>
                            <td className="px-4 py-2.5">
                  <span className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${SOURCE_BADGE[op.source] ?? ''}`}>
                    {op.source}
                  </span>
                            </td>
                            <td className="px-4 py-2.5 text-slate-600">
                                {op.store_name || '—'} {op.product_name ? `• ${op.product_name}` : ''}
                            </td>
                            <td className="px-4 py-2.5 text-right font-mono">
                                {op.stock_delta !== 0 ? (op.stock_delta > 0 ? `+${op.stock_delta}` : op.stock_delta) : '—'}
                            </td>
                            <td className={`px-4 py-2.5 text-right font-mono font-semibold ${op.cash_delta >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {op.cash_delta >= 0 ? `+${formatRub(op.cash_delta)}` : formatRub(op.cash_delta)}
                            </td>
                            <td className="px-4 py-2.5 text-slate-500">{op.note}</td>
                        </tr>
                    ))}
                    </tbody>
                </table>
            </div>
        </div>
    );
}
