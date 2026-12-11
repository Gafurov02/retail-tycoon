export interface InventoryItem {
    product_id: number;
    sku: string;
    name: string;
    category: string;
    buy_price: number;
    sell_price: number;
    quantity: number;
    demand_multiplier: number;
}

export interface StoreData {
    id: number;
    name: string;
    type: 'kiosk' | 'store' | 'hub';
    opened_day: number;
    rent_per_day: number;
    inventory: InventoryItem[];
}

export interface NextUpgrade {
    next_stage: string;
    cost: number;
    min_revenue: number;
    title: string;
    benefits: string;
}

export interface GameStateResponse {
    game: {
        stage: 'kiosk' | 'store' | 'chain';
        current_day: number;
        business_cash: number;
        owner_cash: number;
        initial_cash: number;
    };
    next_upgrade: NextUpgrade | null;
    kpis: {
        revenue: number;
        purchases: number;
        rent: number;
        upgrades: number;
        withdrawals: number;
    };
    is_balanced: boolean;
    stores: StoreData[];
}

export interface OperationItem {
    id: number;
    day: number;
    type: 'purchase' | 'sale' | 'withdrawal' | 'rent' | 'upgrade';
    source: 'manual' | 'auto_rule' | 'simulation' | 'system';
    store_id: number | null;
    store_name: string | null;
    product_id: number | null;
    product_name: string | null;
    qty: number;
    unit_price: number;
    total_amount: number;
    cash_delta: number;
    owner_cash_delta: number;
    stock_delta: number;
    note: string;
    created_at: string;
}

export interface ReconciliationResponse {
    is_balanced: boolean;
    initial_cash: number;
    business_cash: number;
    expected_business_cash: number;
    owner_cash: number;
    expected_owner_cash: number;
    breakdown: {
        revenue: number;
        purchases: number;
        rent: number;
        upgrades: number;
        withdrawals: number;
    };
    stock_mismatches: Array<{
        store_id: number;
        product_id: number;
        inventory_qty: number;
        ledger_qty: number;
    }>;
}

export interface AutomationRule {
    id: number;
    store_id: number;
    store_name: string;
    product_id: number;
    product_name: string;
    min_threshold: number;
    order_qty: number;
    is_enabled: boolean;
    last_triggered_day: number | null;
}

export interface AutomationEvent {
    day: number;
    status: 'triggered' | 'skipped';
    rule_id: number;
    message: string;
}

export interface AdaptationItem {
    product_id: number;
    product_name: string;
    base_demand: number;
    demand_multiplier: number;
    effective_demand: number;
    sales_ema: number;
    stockout_count: number;
    last_reason: string;
    updated_day: number;
}
