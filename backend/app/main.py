from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import desc, func, select
from sqlalchemy.orm import Session

from app.database import SessionLocal, get_db, init_db
from app.models import AdaptationState, AutomationRule, Operation, Product, Store
from app.schemas import (
    PurchaseRequest,
    RuleCreateRequest,
    RuleUpdateRequest,
    SaleRequest,
    SimulateRequest,
    WithdrawRequest,
)
from app.seed import reset_database, seed_database
from app.services import game_service as svc


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    with SessionLocal() as db:
        seed_database(db)
    yield


app = FastAPI(title="От ларька до торговой сети API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/state")
def read_state(db: Session = Depends(get_db)):
    return svc.get_full_state(db)


@app.post("/api/operations/purchase")
def create_purchase(payload: PurchaseRequest, db: Session = Depends(get_db)):
    try:
        op = svc.purchase(db, payload.store_id, payload.product_id, payload.qty)
        db.commit()
        return {"operation_id": op.id, "total_amount": op.total_amount}
    except svc.BusinessError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/operations/sale")
def create_sale(payload: SaleRequest, db: Session = Depends(get_db)):
    try:
        op = svc.sale(db, payload.store_id, payload.product_id, payload.qty)
        auto_events = svc.run_automation_rules(db, op.day)
        db.commit()
        return {"operation_id": op.id, "total_amount": op.total_amount, "automation_events": auto_events}
    except svc.BusinessError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/game/withdraw")
def withdraw_cash(payload: WithdrawRequest, db: Session = Depends(get_db)):
    try:
        op = svc.withdraw(db, payload.amount)
        db.commit()
        return {"operation_id": op.id, "withdrawn": op.total_amount}
    except svc.BusinessError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/game/upgrade")
def upgrade_business(db: Session = Depends(get_db)):
    try:
        result = svc.upgrade_stage(db)
        db.commit()
        return result
    except svc.BusinessError as exc:
        db.rollback()
        raise HTTPException(status_code=400, detail=str(exc))


@app.post("/api/game/reset")
def reset_game(db: Session = Depends(get_db)):
    reset_database(db)
    return {"status": "reset_complete"}


@app.post("/api/simulate")
def simulate(payload: SimulateRequest, db: Session = Depends(get_db)):
    return svc.simulate_days(db, payload.days)


@app.get("/api/reconciliation")
def get_reconciliation(db: Session = Depends(get_db)):
    return svc.reconcile(db)


@app.get("/api/operations")
def list_operations(
        store_id: int | None = None,
        op_type: str | None = Query(default=None, alias="type"),
        source: str | None = None,
        q: str | None = None,
        limit: int = Query(default=50, ge=1, le=200),
        offset: int = Query(default=0, ge=0),
        db: Session = Depends(get_db),
):
    stmt = select(Operation)
    if store_id is not None:
        stmt = stmt.where(Operation.store_id == store_id)
    if op_type:
        stmt = stmt.where(Operation.type == op_type)
    if source:
        stmt = stmt.where(Operation.source == source)
    if q:
        stmt = stmt.where(Operation.note.ilike(f"%{q}%"))

    total = db.scalar(select(func.count()).select_from(stmt.subquery()))
    rows = db.scalars(stmt.order_by(desc(Operation.id)).offset(offset).limit(limit)).all()

    stores = {s.id: s.name for s in db.scalars(select(Store)).all()}
    products = {p.id: p.name for p in db.scalars(select(Product)).all()}

    return {
        "total": total,
        "items": [
            {
                "id": r.id,
                "day": r.day,
                "type": r.type,
                "source": r.source,
                "store_id": r.store_id,
                "store_name": stores.get(r.store_id),
                "product_id": r.product_id,
                "product_name": products.get(r.product_id),
                "qty": r.qty,
                "unit_price": r.unit_price,
                "total_amount": r.total_amount,
                "cash_delta": r.cash_delta,
                "owner_cash_delta": r.owner_cash_delta,
                "stock_delta": r.stock_delta,
                "note": r.note,
                "created_at": r.created_at,
            }
            for r in rows
        ],
    }


@app.get("/api/rules")
def list_rules(db: Session = Depends(get_db)):
    rules = db.scalars(select(AutomationRule).order_by(AutomationRule.id)).all()
    stores = {s.id: s.name for s in db.scalars(select(Store)).all()}
    products = {p.id: p.name for p in db.scalars(select(Product)).all()}
    return [
        {
            "id": r.id,
            "store_id": r.store_id,
            "store_name": stores.get(r.store_id),
            "product_id": r.product_id,
            "product_name": products.get(r.product_id),
            "min_threshold": r.min_threshold,
            "order_qty": r.order_qty,
            "is_enabled": r.is_enabled,
            "last_triggered_day": r.last_triggered_day,
        }
        for r in rules
    ]


@app.post("/api/rules")
def create_rule(payload: RuleCreateRequest, db: Session = Depends(get_db)):
    existing = db.scalar(
        select(AutomationRule).where(
            AutomationRule.store_id == payload.store_id,
            AutomationRule.product_id == payload.product_id,
            )
    )
    if existing:
        raise HTTPException(status_code=400, detail="Правило для этого магазина и товара уже существует.")
    rule = AutomationRule(**payload.model_dump())
    db.add(rule)
    db.commit()
    db.refresh(rule)
    return {"id": rule.id}


@app.patch("/api/rules/{rule_id}")
def update_rule(rule_id: int, payload: RuleUpdateRequest, db: Session = Depends(get_db)):
    rule = db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Правило не найдено.")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(rule, field, value)
    db.commit()
    return {"status": "updated"}


@app.delete("/api/rules/{rule_id}")
def delete_rule(rule_id: int, db: Session = Depends(get_db)):
    rule = db.get(AutomationRule, rule_id)
    if not rule:
        raise HTTPException(status_code=404, detail="Правило не найдено.")
    db.delete(rule)
    db.commit()
    return {"status": "deleted"}


@app.get("/api/adaptation")
def get_adaptation(db: Session = Depends(get_db)):
    states = db.scalars(select(AdaptationState).order_by(AdaptationState.product_id)).all()
    products = {p.id: p for p in db.scalars(select(Product)).all()}
    return [
        {
            "product_id": s.product_id,
            "product_name": products[s.product_id].name,
            "base_demand": products[s.product_id].base_demand,
            "demand_multiplier": s.demand_multiplier,
            "effective_demand": round(products[s.product_id].base_demand * s.demand_multiplier, 1),
            "sales_ema": s.sales_ema,
            "stockout_count": s.stockout_count,
            "last_reason": s.last_reason,
            "updated_day": s.updated_day,
        }
        for s in states
        if s.product_id in products
    ]


@app.post("/api/adaptation/reset")
def reset_adaptation_endpoint(db: Session = Depends(get_db)):
    svc.reset_adaptation(db)
    return {"status": "adaptation_reset"}
