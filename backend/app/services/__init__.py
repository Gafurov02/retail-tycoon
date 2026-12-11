import random
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session
from app.models import (
    AdaptationState,
    AutomationRule,
    BusinessStage,
    GameState,
    Inventory,
    Operation,
    OperationSource,
    OperationType,
    Product,
    Store,
    StoreType,
)

# Условия перехода между этапами (суммы в копейках)
STAGE_UPGRADES = {
    BusinessStage.KIOSK.value: {
        "next_stage": BusinessStage.STORE.value,
        "cost": 1_500_000,         # 15 000 ₽
        "min_revenue": 1_000_000,  # 10 000 ₽ накопленной выручки
        "title": "Открыть полноценный магазин",
        "benefits": "Спрос +25%, вместительный формат, аренда 900 ₽/день",
    },
    BusinessStage.STORE.value: {
        "next_stage": BusinessStage.CHAIN.value,
        "cost": 3_500_000,         # 35 000 ₽
        "min_revenue": 4_000_000,  # 40 000 ₽ накопленной выручки
        "title": "Выйти на уровень торговой сети",
        "benefits": "Открывается 2-й филиал «Магазин в центре» + общий учёт сети",
    },
}


class BusinessError(ValueError):
    """Ожидаемая бизнес-ошибка (нехватка денег, пустая полка и т.д.)."""


def _get_game(db: Session) -> GameState:
    game = db.get(GameState, 1)
    if not game:
        raise BusinessError("Игра не инициализирована.")
    return game


def _get_or_create_inventory(db: Session, store_id: int, product_id: int) -> Inventory:
    inv = db.scalar(
        select(Inventory).where(Inventory.store_id == store_id, Inventory.product_id == product_id)
    )
    if inv is None:
        inv = Inventory(store_id=store_id, product_id=product_id, quantity=0)
        db.add(inv)
        db.flush()
    return inv


def purchase(
        db: Session,
        store_id: int,
        product_id: int,
        qty: int,
        source: str = OperationSource.MANUAL.value,
        note: str = "",
) -> Operation:
    game = _get_game(db)
    store = db.get(Store, store_id)
    product = db.get(Product, product_id)
    if not store or not product:
        raise BusinessError("Магазин или товар не найден.")

    cost = qty * product.buy_price
    if game.business_cash < cost:
        shortage = (cost - game.business_cash) / 100
        raise BusinessError(
            f"Недостаточно средств в кассе бизнеса для закупки «{product.name}»: "
            f"нужно {cost / 100:.2f} ₽, доступно {game.business_cash / 100:.2f} ₽ (не хватает {shortage:.2f} ₽)."
        )

    inv = _get_or_create_inventory(db, store_id, product_id)
    game.business_cash -= cost
    inv.quantity += qty

    op = Operation(
        day=game.current_day,
        type=OperationType.PURCHASE.value,
        source=source,
        store_id=store.id,
        product_id=product.id,
        qty=qty,
        unit_price=product.buy_price,
        total_amount=cost,
        cash_delta=-cost,
        owner_cash_delta=0,
        stock_delta=qty,
        note=note or f"Закупка {qty} шт. «{product.name}»",
    )
    db.add(op)
    db.flush()
    return op


def sale(
        db: Session,
        store_id: int,
        product_id: int,
        qty: int,
        source: str = OperationSource.MANUAL.value,
        note: str = "",
) -> Operation:
    game = _get_game(db)
    store = db.get(Store, store_id)
    product = db.get(Product, product_id)
    if not store or not product:
        raise BusinessError("Магазин или товар не найден.")

    inv = _get_or_create_inventory(db, store_id, product_id)
    if inv.quantity < qty:
        raise BusinessError(
            f"Нельзя продать {qty} шт. «{product.name}» — на полке осталось только {inv.quantity} шт."
        )

    revenue = qty * product.sell_price
    game.business_cash += revenue
    inv.quantity -= qty

    op = Operation(
        day=game.current_day,
        type=OperationType.SALE.value,
        source=source,
        store_id=store.id,
        product_id=product.id,
        qty=qty,
        unit_price=product.sell_price,
        total_amount=revenue,
        cash_delta=revenue,
        owner_cash_delta=0,
        stock_delta=-qty,
        note=note or f"Продажа {qty} шт. «{product.name}»",
    )
    db.add(op)
    db.flush()
    return op


def withdraw(db: Session, amount: int) -> Operation:
    game = _get_game(db)
    if game.business_cash < amount:
        raise BusinessError(
            f"В кассе бизнеса только {game.business_cash / 100:.2f} ₽ — нельзя вывести {amount / 100:.2f} ₽."
        )

    game.business_cash -= amount
    game.owner_cash += amount

    op = Operation(
        day=game.current_day,
        type=OperationType.WITHDRAWAL.value,
        source=OperationSource.MANUAL.value,
        store_id=None,
        product_id=None,
        qty=0,
        unit_price=0,
        total_amount=amount,
        cash_delta=-amount,
        owner_cash_delta=amount,
        stock_delta=0,
        note="Вывод прибыли владельцу",
    )
    db.add(op)
    db.flush()
    return op


def upgrade_stage(db: Session) -> dict:
    game = _get_game(db)
    cfg = STAGE_UPGRADES.get(game.stage)
    if not cfg:
        raise BusinessError("Вы уже достигли максимального этапа — Торговая сеть.")

    total_revenue = db.scalar(
        select(func.coalesce(func.sum(Operation.total_amount), 0)).where(
            Operation.type == OperationType.SALE.value
        )
    )
    if total_revenue < cfg["min_revenue"]:
        raise BusinessError(
            f"Для перехода нужна накопленная выручка {cfg['min_revenue'] / 100:.2f} ₽ "
            f"(сейчас {total_revenue / 100:.2f} ₽)."
        )
    if game.business_cash < cfg["cost"]:
        raise BusinessError(
            f"Недостаточно денег в кассе: нужно {cfg['cost'] / 100:.2f} ₽, "
            f"доступно {game.business_cash / 100:.2f} ₽."
        )

    game.business_cash -= cfg["cost"]
    game.stage = cfg["next_stage"]

    op = Operation(
        day=game.current_day,
        type=OperationType.UPGRADE.value,
        source=OperationSource.MANUAL.value,
        total_amount=cfg["cost"],
        cash_delta=-cfg["cost"],
        owner_cash_delta=0,
        stock_delta=0,
        note=f"Расширение бизнеса: {cfg['title']}",
    )
    db.add(op)

    if game.stage == BusinessStage.STORE.value:
        first_store = db.scalar(select(Store).order_by(Store.id))
        if first_store:
            first_store.name = "Магазин у метро"
            first_store.type = StoreType.STORE.value
            first_store.rent_per_day = 90_000  # 900 ₽/день

    elif game.stage == BusinessStage.CHAIN.value:
        branch = Store(
            name="Филиал в центре",
            type=StoreType.STORE.value,
            opened_day=game.current_day,
            rent_per_day=120_000,  # 1 200 ₽/день
            is_active=True,
        )
        db.add(branch)
        db.flush()
        for product in db.scalars(select(Product)).all():
            db.add(Inventory(store_id=branch.id, product_id=product.id, quantity=0))

    db.flush()
    return {"new_stage": game.stage, "cost": cfg["cost"]}


def run_automation_rules(db: Session, day: int) -> list[dict]:
    """Проверяет активные правила автозакупки и возвращает лог срабатываний."""
    events: list[dict] = []
    rules = db.scalars(select(AutomationRule).where(AutomationRule.is_enabled.is_(True))).all()

    for rule in rules:
        inv = _get_or_create_inventory(db, rule.store_id, rule.product_id)
        if inv.quantity > rule.min_threshold:
            continue

        product = db.get(Product, rule.product_id)
        store = db.get(Store, rule.store_id)
        if not product or not store:
            continue

        try:
            op = purchase(
                db,
                store_id=rule.store_id,
                product_id=rule.product_id,
                qty=rule.order_qty,
                source=OperationSource.AUTO_RULE.value,
                note=f"Автоправило #{rule.id}: остаток ({inv.quantity}) <= порога ({rule.min_threshold})",
            )
            rule.last_triggered_day = day
            events.append({
                "day": day,
                "status": "triggered",
                "rule_id": rule.id,
                "message": f"День {day}: Автозакупка {rule.order_qty} шт. «{product.name}» для «{store.name}» на {op.total_amount / 100:.2f} ₽",
            })
        except BusinessError as exc:
            events.append({
                "day": day,
                "status": "skipped",
                "rule_id": rule.id,
                "message": f"День {day}: Автоправило #{rule.id} пропущено — {exc}",
            })

    return events


def _update_adaptation(db: Session, day: int, day_sales: dict[int, int], day_stockouts: dict[int, int]) -> None:
    """Адаптирует множитель спроса на основе продаж и дефицита (не меняет прошлые операции)."""
    states = db.scalars(select(AdaptationState)).all()
    for state in states:
        product = db.get(Product, state.product_id)
        if not product:
            continue

        sold = day_sales.get(product.id, 0)
        stockouts = day_stockouts.get(product.id, 0)
        state.sales_ema = round(0.7 * state.sales_ema + 0.3 * sold, 2)
        state.stockout_count += stockouts

        old_mult = state.demand_multiplier
        new_mult = old_mult
        reason = state.last_reason

        if stockouts > 0:
            new_mult = max(0.6, round(old_mult - 0.05, 2))
            reason = f"День {day}: дефицит ({stockouts} упущенных покупок) снизил спрос"
        elif sold >= max(1, int(product.base_demand * 0.85)):
            new_mult = min(1.8, round(old_mult + 0.08, 2))
            reason = f"День {day}: высокий темп продаж ({sold} шт.) усилил интерес покупателей"
        elif sold == 0:
            new_mult = max(0.6, round(old_mult - 0.04, 2))
            reason = f"День {day}: отсутствие продаж снизило интерес к товару"

        if new_mult != old_mult:
            state.demand_multiplier = new_mult
            state.last_reason = reason
            state.updated_day = day


def simulate_days(db: Session, days: int) -> dict:
    """Генерирует поток операций за N игровых дней, списывает аренду, запускает автоправила и адаптацию."""
    game = _get_game(db)
    stores = db.scalars(select(Store).where(Store.is_active.is_(True))).all()
    products = db.scalars(select(Product)).all()

    stage_bonus = 1.0 if game.stage == BusinessStage.KIOSK.value else 1.25
    total_sales_ops = 0
    total_revenue = 0
    total_rent = 0
    all_events: list[dict] = []

    for _ in range(days):
        game.current_day += 1
        day = game.current_day
        day_sales: dict[int, int] = {}
        day_stockouts: dict[int, int] = {}

        # 1. Спрос и продажи по каждому магазину и товару
        for store in stores:
            for product in products:
                inv = _get_or_create_inventory(db, store.id, product.id)
                adapt = db.scalar(select(AdaptationState).where(AdaptationState.product_id == product.id))
                mult = adapt.demand_multiplier if adapt else 1.0

                expected = product.base_demand * mult * stage_bonus
                desired_qty = max(0, int(round(random.gauss(expected, max(1.0, expected * 0.25)))))
                if desired_qty == 0:
                    continue

                if inv.quantity == 0:
                    day_stockouts[product.id] = day_stockouts.get(product.id, 0) + desired_qty
                    continue

                actual_qty = min(inv.quantity, desired_qty)
                if actual_qty < desired_qty:
                    day_stockouts[product.id] = day_stockouts.get(product.id, 0) + (desired_qty - actual_qty)

                op = sale(
                    db,
                    store_id=store.id,
                    product_id=product.id,
                    qty=actual_qty,
                    source=OperationSource.SIMULATION.value,
                    note=f"Покупатели в «{store.name}»",
                )
                total_sales_ops += 1
                total_revenue += op.total_amount
                day_sales[product.id] = day_sales.get(product.id, 0) + actual_qty

            # 2. Ежедневная аренда точки (списываем не уходя в отрицательную кассу)
            rent = min(store.rent_per_day, game.business_cash)
            if rent > 0:
                game.business_cash -= rent
                total_rent += rent
                db.add(
                    Operation(
                        day=day,
                        type=OperationType.RENT.value,
                        source=OperationSource.SIMULATION.value,
                        store_id=store.id,
                        total_amount=rent,
                        cash_delta=-rent,
                        owner_cash_delta=0,
                        stock_delta=0,
                        note=f"Аренда «{store.name}» за день {day}",
                    )
                )

        # 3. Автоправила и адаптация в конце дня
        all_events.extend(run_automation_rules(db, day))
        _update_adaptation(db, day, day_sales, day_stockouts)

    db.commit()
    return {
        "simulated_days": days,
        "current_day": game.current_day,
        "sales_operations": total_sales_ops,
        "revenue": total_revenue,
        "rent_paid": total_rent,
        "automation_events": all_events[-20:],
    }


def reset_adaptation(db: Session) -> None:
    game = _get_game(db)
    for state in db.scalars(select(AdaptationState)).all():
        product = db.get(Product, state.product_id)
        state.demand_multiplier = 1.0
        state.sales_ema = float(product.base_demand if product else 5)
        state.stockout_count = 0
        state.last_reason = "Параметры адаптации сброшены к базовым значениям"
        state.updated_day = game.current_day
    db.commit()


def reconcile(db: Session) -> dict:
    """Сверка итогов: пересчитывает кассу, личные деньги и остатки строго по журналу операций."""
    game = _get_game(db)

    sum_cash_delta = db.scalar(select(func.coalesce(func.sum(Operation.cash_delta), 0)))
    sum_owner_delta = db.scalar(select(func.coalesce(func.sum(Operation.owner_cash_delta), 0)))

    expected_business_cash = game.initial_cash + sum_cash_delta
    expected_owner_cash = sum_owner_delta

    # Разбивка по типам операций
    rows = db.execute(
        select(Operation.type, func.coalesce(func.sum(Operation.total_amount), 0)).group_by(Operation.type)
    ).all()
    by_type = {op_type: total for op_type, total in rows}

    # Сверка остатков по каждой паре (store_id, product_id)
    stock_mismatches = []
    for inv in db.scalars(select(Inventory)).all():
        ledger_qty = db.scalar(
            select(func.coalesce(func.sum(Operation.stock_delta), 0)).where(
                Operation.store_id == inv.store_id, Operation.product_id == inv.product_id
            )
        )
        if ledger_qty != inv.quantity:
            stock_mismatches.append({
                "store_id": inv.store_id,
                "product_id": inv.product_id,
                "inventory_qty": inv.quantity,
                "ledger_qty": ledger_qty,
            })

    is_balanced = (
            expected_business_cash == game.business_cash
            and expected_owner_cash == game.owner_cash
            and len(stock_mismatches) == 0
    )

    return {
        "is_balanced": is_balanced,
        "initial_cash": game.initial_cash,
        "business_cash": game.business_cash,
        "expected_business_cash": expected_business_cash,
        "owner_cash": game.owner_cash,
        "expected_owner_cash": expected_owner_cash,
        "breakdown": {
            "revenue": by_type.get(OperationType.SALE.value, 0),
            "purchases": by_type.get(OperationType.PURCHASE.value, 0),
            "rent": by_type.get(OperationType.RENT.value, 0),
            "upgrades": by_type.get(OperationType.UPGRADE.value, 0),
            "withdrawals": by_type.get(OperationType.WITHDRAWAL.value, 0),
        },
        "stock_mismatches": stock_mismatches,
    }


def get_full_state(db: Session) -> dict:
    game = _get_game(db)
    stores = db.scalars(select(Store).order_by(Store.id)).all()
    products = db.scalars(select(Product).order_by(Product.id)).all()
    inventories = db.scalars(select(Inventory)).all()
    adaptations = {a.product_id: a for a in db.scalars(select(AdaptationState)).all()}

    inv_map = {(i.store_id, i.product_id): i.quantity for i in inventories}
    rec = reconcile(db)
    next_upgrade = STAGE_UPGRADES.get(game.stage)

    return {
        "game": {
            "stage": game.stage,
            "current_day": game.current_day,
            "business_cash": game.business_cash,
            "owner_cash": game.owner_cash,
            "initial_cash": game.initial_cash,
        },
        "next_upgrade": next_upgrade,
        "kpis": rec["breakdown"],
        "is_balanced": rec["is_balanced"],
        "stores": [
            {
                "id": s.id,
                "name": s.name,
                "type": s.type,
                "opened_day": s.opened_day,
                "rent_per_day": s.rent_per_day,
                "inventory": [
                    {
                        "product_id": p.id,
                        "sku": p.sku,
                        "name": p.name,
                        "category": p.category,
                        "buy_price": p.buy_price,
                        "sell_price": p.sell_price,
                        "quantity": inv_map.get((s.id, p.id), 0),
                        "demand_multiplier": adaptations[p.id].demand_multiplier if p.id in adaptations else 1.0,
                    }
                    for p in products
                ],
            }
            for s in stores
        ],
    }
