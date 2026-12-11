import { useEffect, useState } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { api } from '../api/client';
import type { AdaptationItem } from '../api/types';

interface Props {
    refreshKey: number;
    onResetComplete: () => void;
}

export function AdaptationTab({ refreshKey, onResetComplete }: Props) {
    const [items, setItems] = useState<AdaptationItem[]>([]);

    useEffect(() => {
        api.getAdaptation().then(setItems);
    }, [refreshKey]);

    const handleReset = async () => {
        await api.resetAdaptation();
        onResetComplete();
    };

    return (
        <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4">
                <div className="flex items-center gap-2.5">
                    <Sliders size={18} className="text-indigo-600" />
                    <div className="text-xs text-slate-700">
                        <b className="text-slate-900">Адаптация спроса (0.60x – 1.80x):</b> высокий темп продаж усиливает спрос (+0.08),
                        а пустые полки (дефицит) или застой снижают его (-0.05 / -0.04). Прошлые операции при этом не меняются.
                    </div>
                </div>
                <button
                    onClick={handleReset}
                    className="flex items-center gap-1.5 rounded-lg border border-indigo-300 bg-white px-3 py-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-600 hover:text-white"
                >
                    <RotateCcw size={14} /> Сбросить адаптацию
                </button>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {items.map((a) => (
                    <div key={a.product_id} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                        <div className="flex items-center justify-between">
                            <h3 className="font-bold text-slate-900">{a.product_name}</h3>
                            <span
                                className={`rounded-lg px-2.5 py-1 text-xs font-bold ${
                                    a.demand_multiplier > 1.02
                                        ? 'bg-emerald-100 text-emerald-700'
                                        : a.demand_multiplier < 0.98
                                            ? 'bg-rose-100 text-rose-700'
                                            : 'bg-slate-100 text-slate-700'
                                }`}
                            >
                {a.demand_multiplier.toFixed(2)}x
              </span>
                        </div>
                        <div className="mt-2 grid grid-cols-3 gap-2 text-xs text-slate-600">
                            <div>База: <b>{a.base_demand} шт/д</b></div>
                            <div>Текущий: <b>{a.effective_demand} шт/д</b></div>
                            <div>Дефицитов: <b>{a.stockout_count}</b></div>
                        </div>
                        <div className="mt-3 rounded-lg bg-slate-50 p-2.5 text-xs text-slate-600">
                            <span className="font-semibold text-slate-800">Последний сигнал (День {a.updated_day}):</span> {a.last_reason}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
