import { useState } from 'react';
import { Building2, Calendar, FastForward, RotateCcw, Store, TrendingUp, Wallet } from 'lucide-react';
import { formatRub } from '../api/client';
import type { GameStateResponse } from '../api/types';

interface Props {
    state: GameStateResponse;
    busy: boolean;
    onSimulate: (days: number) => void;
    onWithdraw: (amountKopecks: number) => void;
    onUpgrade: () => void;
    onReset: () => void;
}

const STAGE_LABEL: Record<string, { name: string; color: string }> = {
    kiosk: { name: 'Ларёк', color: 'bg-amber-100 text-amber-800 border-amber-300' },
    store: { name: 'Магазин', color: 'bg-blue-100 text-blue-800 border-blue-300' },
    chain: { name: 'Торговая сеть', color: 'bg-emerald-100 text-emerald-800 border-emerald-300' },
};

export function TopHud({ state, busy, onSimulate, onWithdraw, onUpgrade, onReset }: Props) {
    const [withdrawRub, setWithdrawRub] = useState('1000');
    const [showWithdraw, setShowWithdraw] = useState(false);

    const stageInfo = STAGE_LABEL[state.game.stage] || STAGE_LABEL.kiosk;
    const canUpgrade =
        state.next_upgrade !== null &&
        state.game.business_cash >= state.next_upgrade.cost &&
        state.kpis.revenue >= state.next_upgrade.min_revenue;

    const handleWithdrawSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const val = Math.round(Number(withdrawRub) * 100);
        if (val > 0) {
            onWithdraw(val);
            setShowWithdraw(false);
        }
    };

    return (
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
            <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
                        {state.game.stage === 'chain' ? <Building2 size={20} /> : <Store size={20} />}
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-base font-bold text-slate-900">От ларька до сети</h1>
                            <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${stageInfo.color}`}>
                {stageInfo.name}
              </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-slate-500">
                            <Calendar size={13} /> День {state.game.current_day} • Точек: {state.stores.length}
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5">
                        <div className="text-[11px] font-medium text-slate-500">Касса бизнеса</div>
                        <div className="text-sm font-bold text-slate-900">{formatRub(state.game.business_cash)}</div>
                    </div>

                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5">
                        <div className="flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                            <Wallet size={12} /> Личные деньги
                        </div>
                        <div className="text-sm font-bold text-emerald-900">{formatRub(state.game.owner_cash)}</div>
                    </div>

                    <button
                        onClick={() => setShowWithdraw((v) => !v)}
                        disabled={busy}
                        className="rounded-lg border border-emerald-300 bg-white px-2.5 py-2 text-xs font-semibold text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                    >
                        Вывести себе
                    </button>

                    <div className="flex items-center rounded-lg border border-indigo-200 bg-indigo-50 p-0.5">
                        {[1, 5, 15].map((d) => (
                            <button
                                key={d}
                                disabled={busy}
                                onClick={() => onSimulate(d)}
                                className="flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-600 hover:text-white disabled:opacity-50"
                            >
                                <FastForward size={12} /> +{d}д
                            </button>
                        ))}
                    </div>

                    {state.next_upgrade && (
                        <button
                            onClick={onUpgrade}
                            disabled={busy || !canUpgrade}
                            title={
                                canUpgrade
                                    ? state.next_upgrade.benefits
                                    : `Нужно: касса ${formatRub(state.next_upgrade.cost)} и выручка ${formatRub(state.next_upgrade.min_revenue)}`
                            }
                            className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition ${
                                canUpgrade
                                    ? 'bg-amber-500 text-white shadow-sm hover:bg-amber-600'
                                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                            }`}
                        >
                            <TrendingUp size={14} /> Расширить
                        </button>
                    )}

                    <button
                        onClick={onReset}
                        disabled={busy}
                        title="Сбросить игру к стартовому ларьку"
                        className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                    >
                        <RotateCcw size={15} />
                    </button>
                </div>
            </div>

            {showWithdraw && (
                <form
                    onSubmit={handleWithdrawSubmit}
                    className="mx-auto flex max-w-7xl items-center justify-end gap-2 border-t border-slate-100 bg-emerald-50/50 px-4 py-2"
                >
                    <span className="text-xs text-slate-600">Забрать из кассы бизнеса (₽):</span>
                    <input
                        type="number"
                        min="1"
                        step="100"
                        value={withdrawRub}
                        onChange={(e) => setWithdrawRub(e.target.value)}
                        className="w-28 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs"
                    />
                    <button
                        type="submit"
                        className="rounded-md bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                        Перевести
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowWithdraw(false)}
                        className="text-xs text-slate-500 hover:text-slate-700"
                    >
                        Отмена
                    </button>
                </form>
            )}
        </header>
    );
}
