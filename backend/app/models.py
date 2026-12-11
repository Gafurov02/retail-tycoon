from datetime import datetime, timezone
from enum import Enum
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class BusinessStage(str, Enum):
    KIOSK = "kiosk"
    STORE = "store"
    CHAIN = "chain"


class StoreType(str, Enum):
    KIOSK = "kiosk"
    STORE = "store"
    HUB = "hub"


class OperationType(str, Enum):
    PURCHASE = "purchase"
    SALE = "sale"
    WITHDRAWAL = "withdrawal"
    RENT = "rent"
    UPGRADE = "upgrade"


class OperationSource(str, Enum):
    MANUAL = "manual"
    AUTO_RULE = "auto_rule"
    SIMULATION = "simulation"
    SYSTEM = "system"


class GameState(Base):
    __tablename__ = "game_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    stage: Mapped[str] = mapped_column(String(20), default=BusinessStage.KIOSK.value, nullable=False)
    current_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    # Все денежные значения в копейках (100 = 1.00 ₽)
    initial_cash: Mapped[int] = mapped_column(Integer, default=1_500_000, nullable=False)
    business_cash: Mapped[int] = mapped_column(Integer, default=1_500_000, nullable=False)
    owner_cash: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )

    __table_args__ = (
        CheckConstraint("business_cash >= 0", name="ck_game_state_business_cash_non_negative"),
        CheckConstraint("owner_cash >= 0", name="ck_game_state_owner_cash_non_negative"),
    )


class Store(Base):
    __tablename__ = "stores"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    type: Mapped[str] = mapped_column(String(20), default=StoreType.KIOSK.value, nullable=False)
    opened_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    rent_per_day: Mapped[int] = mapped_column(Integer, default=50_000, nullable=False)  # 500 ₽/день
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    inventory_items: Mapped[list["Inventory"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )
    operations: Mapped[list["Operation"]] = relationship(back_populates="store")
    automation_rules: Mapped[list["AutomationRule"]] = relationship(
        back_populates="store", cascade="all, delete-orphan"
    )


class Product(Base):
    __tablename__ = "products"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    sku: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    category: Mapped[str] = mapped_column(String(50), nullable=False)
    buy_price: Mapped[int] = mapped_column(Integer, nullable=False)   # в копейках
    sell_price: Mapped[int] = mapped_column(Integer, nullable=False)  # в копейках
    base_demand: Mapped[int] = mapped_column(Integer, default=5, nullable=False)  # ожидаемых шт/день

    inventory_items: Mapped[list["Inventory"]] = relationship(back_populates="product")
    adaptation: Mapped["AdaptationState | None"] = relationship(
        back_populates="product", uselist=False, cascade="all, delete-orphan"
    )

    __table_args__ = (
        CheckConstraint("buy_price > 0", name="ck_product_buy_price_positive"),
        CheckConstraint("sell_price > 0", name="ck_product_sell_price_positive"),
    )


class Inventory(Base):
    __tablename__ = "inventory"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    quantity: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    store: Mapped["Store"] = relationship(back_populates="inventory_items")
    product: Mapped["Product"] = relationship(back_populates="inventory_items")

    __table_args__ = (
        UniqueConstraint("store_id", "product_id", name="uq_inventory_store_product"),
        CheckConstraint("quantity >= 0", name="ck_inventory_quantity_non_negative"),
    )


class Operation(Base):
    __tablename__ = "operations"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    day: Mapped[int] = mapped_column(Integer, nullable=False, index=True)
    type: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    source: Mapped[str] = mapped_column(String(20), default=OperationSource.MANUAL.value, nullable=False, index=True)

    store_id: Mapped[int | None] = mapped_column(ForeignKey("stores.id", ondelete="SET NULL"), nullable=True, index=True)
    product_id: Mapped[int | None] = mapped_column(ForeignKey("products.id", ondelete="SET NULL"), nullable=True, index=True)

    qty: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unit_price: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    total_amount: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # Знаковые дельты для прямой сверки:
    # cash_delta > 0 при продаже, < 0 при закупке/аренде/выводе/апгрейде
    cash_delta: Mapped[int] = mapped_column(Integer, nullable=False)
    # owner_cash_delta > 0 при выводе средств владельцу
    owner_cash_delta: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    # stock_delta > 0 при закупке, < 0 при продаже
    stock_delta: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    note: Mapped[str] = mapped_column(String(255), default="", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    store: Mapped["Store | None"] = relationship(back_populates="operations")
    product: Mapped["Product | None"] = relationship()


class AutomationRule(Base):
    __tablename__ = "automation_rules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    store_id: Mapped[int] = mapped_column(ForeignKey("stores.id", ondelete="CASCADE"), nullable=False)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), nullable=False)

    min_threshold: Mapped[int] = mapped_column(Integer, nullable=False)
    order_qty: Mapped[int] = mapped_column(Integer, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_triggered_day: Mapped[int | None] = mapped_column(Integer, nullable=True)

    store: Mapped["Store"] = relationship(back_populates="automation_rules")
    product: Mapped["Product"] = relationship()

    __table_args__ = (
        UniqueConstraint("store_id", "product_id", name="uq_rule_store_product"),
        CheckConstraint("min_threshold >= 0", name="ck_rule_threshold_non_negative"),
        CheckConstraint("order_qty > 0", name="ck_rule_order_qty_positive"),
    )


class AdaptationState(Base):
    __tablename__ = "adaptation_state"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    product_id: Mapped[int] = mapped_column(
        ForeignKey("products.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    demand_multiplier: Mapped[float] = mapped_column(Float, default=1.0, nullable=False)
    sales_ema: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    stockout_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    last_reason: Mapped[str] = mapped_column(
        String(255), default="Начальный базовый спрос (без накопленных данных)", nullable=False
    )
    updated_day: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    product: Mapped["Product"] = relationship(back_populates="adaptation")

    __table_args__ = (
        CheckConstraint("demand_multiplier >= 0.6 AND demand_multiplier <= 1.8", name="ck_adaptation_bounds"),
    )
