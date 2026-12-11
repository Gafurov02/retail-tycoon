import { useCallback, useEffect, useState } from 'react';
import { api, formatRub } from './api/client';
import type { GameStateResponse } from './api/types';
import { TopHud } from './components/TopHud';
import { StoreScene } from './components/StoreScene';
import { OperationsTab } from './components/OperationsTab';
import { AutomationTab } from './components/AutomationTab';
import { AdaptationTab } from './components/AdaptationTab';

type Tab = 'store' | 'operations' | 'automation' | 'adaptation';

export default function App() {
  const [state, setState] = useState<GameStateResponse | null>(null);
  const [tab, setTab] = useState<Tab>('store');
  const [busy, setBusy] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [events, setEvents] = useState<string[]>([]);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const notify = (text: string, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 4000);
  };

  const pushEvents = (newMsgs: string[]) => {
    setEvents((prev) => [...newMsgs, ...prev].slice(0, 40));
  };

  const refresh = useCallback(async () => {
    const data = await api.getState();
    setState(data);
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    refresh().catch((e) => notify(e.message, true));
  }, [refresh]);

  const runAction = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
      await refresh();
    } catch (err) {
      notify((err as Error).message, true);
    } finally {
      setBusy(false);
    }
  };

  if (!state) {
    return <div className="flex min-h-screen items-center justify-center text-slate-500">Загрузка магазина...</div>;
  }

  return (
      <div className="min-h-screen bg-slate-100 text-slate-900">
        <TopHud
            state={state}
            busy={busy}
            onSimulate={(days) =>
                runAction(async () => {
                  const res = await api.simulate(days);
                  const summary = `Прошло ${days} дн.: ${res.sales_operations} продаж на ${formatRub(res.revenue)}, аренда ${formatRub(res.rent_paid)}`;
                  pushEvents([summary, ...res.automation_events.map((e) => e.message)]);
                  notify(summary);
                })
            }
            onWithdraw={(amount) =>
                runAction(async () => {
                  await api.withdraw(amount);
                  pushEvents([`День ${state.game.current_day}: Выведено владельцу ${formatRub(amount)}`]);
                  notify(`Переведено в личные средства: ${formatRub(amount)}`);
                })
            }
            onUpgrade={() =>
                runAction(async () => {
                  const res = await api.upgrade();
                  pushEvents([`Бизнес расширен до уровня: ${res.new_stage}!`]);
                  notify('Поздравляем! Бизнес вышел на новый этап.');
                })
            }
            onReset={() =>
                runAction(async () => {
                  await api.resetGame();
                  setEvents([]);
                  notify('Игра сброшена к стартовому ларьку.');
                })
            }
        />

        {toast && (
            <div
                className={`fixed bottom-5 right-5 z-50 max-w-md rounded-xl px-4 py-3 text-xs font-semibold text-white shadow-lg ${
                    toast.isError ? 'bg-rose-600' : 'bg-slate-900'
                }`}
            >
              {toast.text}
            </div>
        )}

        <main className="mx-auto max-w-7xl px-4 py-6">
          <div className="mb-6 flex flex-wrap gap-2">
            {(
                [
                  ['store', 'Магазин'],
                  ['operations', 'Операции и сверка'],
                  ['automation', 'Автоматизация'],
                  ['adaptation', 'Адаптация спроса'],
                ] as const
            ).map(([id, label]) => (
                <button
                    key={id}
                    onClick={() => setTab(id)}
                    className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
                        tab === id
                            ? 'bg-slate-900 text-white shadow-sm'
                            : 'bg-white text-slate-600 hover:bg-slate-200/70'
                    }`}
                >
                  {label}
                </button>
            ))}
          </div>

          {tab === 'store' && (
              <StoreScene
                  state={state}
                  busy={busy}
                  events={events}
                  onPurchase={(storeId, productId, qty) =>
                      runAction(async () => {
                        const res = await api.purchase(storeId, productId, qty);
                        pushEvents([`День ${state.game.current_day}: Закупка ${qty} шт. на ${formatRub(res.total_amount)}`]);
                      })
                  }
                  onSale={(storeId, productId, qty) =>
                      runAction(async () => {
                        const res = await api.sale(storeId, productId, qty);
                        pushEvents([
                          `День ${state.game.current_day}: Продажа ${qty} шт. на +${formatRub(res.total_amount)}`,
                          ...res.automation_events.map((e) => e.message),
                        ]);
                      })
                  }
              />
          )}

          {tab === 'operations' && <OperationsTab stores={state.stores} refreshKey={refreshKey} />}

          {tab === 'automation' && (
              <AutomationTab stores={state.stores} refreshKey={refreshKey} onNotify={(m) => notify(m)} />
          )}

          {tab === 'adaptation' && (
              <AdaptationTab
                  refreshKey={refreshKey}
                  onResetComplete={() => {
                    notify('Параметры адаптации сброшены к 1.00x');
                    refresh();
                  }}
              />
          )}
        </main>
      </div>
  );
}
