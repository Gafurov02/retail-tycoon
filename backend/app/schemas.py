from datetime import datetime
from pydantic import BaseModel, Field


class PurchaseRequest(BaseModel):
    store_id: int
    product_id: int
    qty: int = Field(gt=0)


class SaleRequest(BaseModel):
    store_id: int
    product_id: int
    qty: int = Field(gt=0)


class WithdrawRequest(BaseModel):
    amount: int = Field(gt=0, description="Сумма в копейках")


class SimulateRequest(BaseModel):
    days: int = Field(ge=1, le=30, default=1)


class RuleCreateRequest(BaseModel):
    store_id: int
    product_id: int
    min_threshold: int = Field(ge=0)
    order_qty: int = Field(gt=0)
    is_enabled: bool = True


class RuleUpdateRequest(BaseModel):
    min_threshold: int | None = Field(default=None, ge=0)
    order_qty: int | None = Field(default=None, gt=0)
    is_enabled: bool | None = None


class OperationOut(BaseModel):
    id: int
    day: int
    type: str
    source: str
    store_id: int | None
    store_name: str | None
    product_id: int | None
    product_name: str | None
    qty: int
    unit_price: int
    total_amount: int
    cash_delta: int
    owner_cash_delta: int
    stock_delta: int
    note: str
    created_at: datetime
