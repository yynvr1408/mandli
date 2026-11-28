from __future__ import annotations

from datetime import datetime
from typing import List

from pydantic import BaseModel


class SimulatedShopParticipation(BaseModel):
    shop_code: str
    shop_name: str
    distance_km: float
    requested_quantity: str
    approval_status: str
    is_simulated: bool = True


class SimulatedWholesalerQuoteOut(BaseModel):
    id: str
    wholesaler_name: str
    item_name: str
    unit: str
    quantity_slab: int
    individual_price_paise: int
    group_price_paise: int
    savings_per_unit_paise: int
    is_simulated: bool = True


class GroupBuyingOpportunityOut(BaseModel):
    id: str
    item_name: str
    unit: str
    your_current_stock: str
    your_reorder_level: str
    your_requested_quantity: str
    pooled_quantity: str
    individual_unit_price_paise: int
    group_unit_price_paise: int
    individual_total_paise: int
    group_total_paise: int
    estimated_savings_paise: int
    wholesaler_name: str
    participating_shops: List[SimulatedShopParticipation]
    all_shops_approved: bool
    status: str
    is_simulated: bool = True
    disclaimer: str
    created_at: datetime


class GroupBuyingOverviewOut(BaseModel):
    shop_id: str
    simulated_shops_count: int
    simulated_wholesalers_count: int
    is_simulated: bool = True
    disclaimer: str
    wholesaler_quotes: List[SimulatedWholesalerQuoteOut]
    opportunities: List[GroupBuyingOpportunityOut]
