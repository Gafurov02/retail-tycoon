import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import Session, sessionmaker

from app.database import Base
from app.models import (
    AdaptationState,
    GameState,
    Inventory,
    Operation,
    OperationSource,
    Product,
    Store,
)
from app.seed import seed_database
from app.services import game_service as svc


@pytest.fixture()
def db() -> Session:
    """Создаёт чистую БД в памяти с начальным сидером для каждого теста."""
    engine = create_engine("sqlite:///:memory:", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    session = TestingSession()
    seed_database(session)
    try:
        yield session
    finally:
        session.close()
        engine.dispose()


def test_cannot_sell_more_than_stock(db: Session):
    """Нельзя продать товар, которого нет или меньше запрошенного количества."""
    store = db.scalar(select(Store))
    product = db.scalar(select(Product).where(Product.sku == "COFFEE"))
    inv = db.scalar(
        select(Inventory).where(Inventory.store_id == store.id, Inventory.product_id == product.id)
    )
    initial_qty = inv.quantity

    with pytest.raises(svc.BusinessError, match="осталось только"):
        svc.sale(db, store.id, product.id, initial_qty + 1)

    # Остаток и сверка не пострадали
    assert inv.quantity == initial_qty
    assert svc.reconcile(db)["is_balanced"] is True


def test_cannot_purchase_without_enough_cash(db: Session):
    """При нехватке денег в кассе бизнеса закупка отклоняется с понятной ошибкой."""
    game = db.get(GameState, 1)
    store = db.scalar(select(Store))
    product = db.scalar(select(Product).where(Product.sku == "SANDWICH"))

    # Пытаемся купить партию заведомо дороже всей кассы
    too_many = (game.business_cash // product.buy_price) + 10
    cash_before = game.business_cash

    with pytest.raises(svc.BusinessError, match="Недостаточно средств"):
        svc.purchase(db, store.id, product.id, too_many)

    assert game.business_cash == cash_before
    assert svc.reconcile(db)["is_balanced"] is True


def test_owner_withdrawal_is_separate_from_business_cash(db: Session):
    """Личные деньги владельца учитываются отдельно от кассы бизнеса и сходятся со сверкой."""
    game = db.get(GameState, 1)
    cash_before = game.business_cash
    withdraw_amount = 200_000  # 2 000 ₽

    svc.withdraw(db, withdraw_amount)
    db.commit()

    assert game.business_cash == cash_before - withdraw_amount
    assert game.owner_cash == withdraw_amount

    rec = svc.reconcile(db)
    assert rec["is_balanced"] is True
    assert rec["owner_cash"] == withdraw_amount
    assert rec["breakdown"]["withdrawals"] == withdraw_amount


def test_automation_rule_triggers_on_low_stock(db: Session):
    """Правило автозакупки срабатывает, когда остаток падает до порога, и пишет операцию auto_rule."""
    store = db.scalar(select(Store))
    coffee = db.scalar(select(Product).where(Product.sku == "COFFEE"))
    inv = db.scalar(
        select(Inventory).where(Inventory.store_id == store.id, Inventory.product_id == coffee.id)
    )

    # В сидере у COFFEE остаток 20, порог автоправила <= 8, заказ 20 шт.
    # Продаём 12 шт., чтобы остаток стал ровно 8
    svc.sale(db, store.id, coffee.id, 12)
    assert inv.quantity == 8

    events = svc.run_automation_rules(db, day=1)
    db.commit()

    assert len(events) == 1
    assert events[0]["status"] == "triggered"
    assert inv.quantity == 28  # 8 + 20 закупленных автоматически

    auto_op = db.scalar(select(Operation).where(Operation.source == OperationSource.AUTO_RULE.value))
    assert auto_op is not None
    assert auto_op.qty == 20
    assert svc.reconcile(db)["is_balanced"] is True


def test_simulation_adaptation_and_reset_keep_ledger_balanced(db: Session):
    """Симуляция меняет множители спроса, сверка сходится, а сброс адаптации не трогает прошлые операции."""
    ops_before = db.scalars(select(Operation)).all()
    sim_result = svc.simulate_days(db, days=7)

    assert sim_result["simulated_days"] == 7
    assert sim_result["current_day"] == 8

    # Проверяем, что хотя бы у одного товара адаптация сдвинулась с 1.0
    adaptations = db.scalars(select(AdaptationState)).all()
    assert any(a.demand_multiplier != 1.0 for a in adaptations)

    ops_after_sim = len(db.scalars(select(Operation)).all())
    assert ops_after_sim > len(ops_before)

    # Сбрасываем адаптацию и проверяем, что множители вернулись к 1.0, а журнал не изменился
    svc.reset_adaptation(db)
    for a in db.scalars(select(AdaptationState)).all():
        assert a.demand_multiplier == 1.0

    assert len(db.scalars(select(Operation)).all()) == ops_after_sim

    rec = svc.reconcile(db)
    assert rec["is_balanced"] is True
    assert rec["stock_mismatches"] == []
