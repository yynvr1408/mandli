from __future__ import annotations

from datetime import timedelta
from decimal import Decimal
from typing import List, Tuple

from sqlalchemy import delete, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.security import DEFAULT_OWNER_ID, DEFAULT_SHOP_ID
from app.models.entities import (
    Customer,
    GroupOrder,
    IncomingPaymentEvent,
    InventoryMovement,
    Item,
    OtpChallenge,
    PaymentAccount,
    Reminder,
    Shop,
    ShopAuthSession,
    ShopDialectAlias,
    Supplier,
    SupplierQuote,
    SyncOperation,
    Transaction,
    TransactionItem,
    TransactionRevision,
    VoiceContextSession,
    new_uuid,
    utc_now,
)

# 15 realistic demo customers (including Ramesh first)
DEMO_CUSTOMERS = [
    ("Ramesh", "+91 98480 11223", "Regular morning groceries"),
    ("Suresh Reddy", "+91 98490 22334", "Monthly staple account"),
    ("Lakshmi Devi", "+91 97012 33445", "Dairy & vegetables"),
    ("Anil Kumar", "+91 99851 44556", "Hostel supplies"),
    ("Meena Kumari", "+91 98660 55667", "Weekly household provisions"),
    ("Venkatesh Rao", "+91 94401 66778", "Tea stall owner"),
    ("Priya Sharma", "+91 98485 77889", "Bakery ingredients"),
    ("Kiran Babu", "+91 91770 88990", "Monthly ration"),
    ("Srinivas Goud", "+91 90001 99001", "Bulk rice & oil"),
    ("Padma Rani", "+91 98852 10112", "Evening snack items"),
    ("Mahesh Yadav", "+91 99123 21223", "Auto driver - daily milk"),
    ("Farida Begum", "+91 97004 32334", "Spices & dry fruits"),
    ("Naveen Gupta", "+91 98492 43445", "Tiffin center account"),
    ("Swathi Reddy", "+91 96520 54556", "Family grocery khata"),
    ("Harish Chandra", "+91 94902 65667", "Construction site canteen"),
]

# 40 kirana products: (name, category, unit, opening_stock, reorder_level, default_price_paise)
DEMO_ITEMS: List[Tuple[str, str, str, str, str, int]] = [
    ("Sona Masoori Rice", "Grains & Staples", "kg", "18", "20", 6000),
    ("Basmati Rice", "Grains & Staples", "kg", "14", "10", 11000),
    ("Wheat Flour (Atta)", "Grains & Staples", "kg", "25", "10", 4800),
    ("Toor Dal", "Pulses & Dal", "kg", "9", "10", 14500),
    ("Moong Dal", "Pulses & Dal", "kg", "15", "8", 12000),
    ("Chana Dal", "Pulses & Dal", "kg", "18", "8", 9200),
    ("Urad Dal", "Pulses & Dal", "kg", "12", "6", 13500),
    ("Refined Sugar", "Grains & Staples", "kg", "22", "10", 4500),
    ("Jaggery (Gur)", "Grains & Staples", "kg", "11", "5", 6500),
    ("Iodized Salt", "Spices & Masala", "packet", "32", "12", 2500),
    ("Sunflower Cooking Oil", "Oils & Ghee", "l", "6", "10", 14500),
    ("Groundnut Oil", "Oils & Ghee", "l", "9", "6", 17500),
    ("Cow Ghee", "Oils & Ghee", "bottle", "7", "4", 32000),
    ("Mustard Oil", "Oils & Ghee", "l", "11", "5", 16000),
    ("Fresh Milk", "Dairy & Beverages", "l", "16", "15", 5800),
    ("Curd Cup", "Dairy & Beverages", "pcs", "20", "10", 3000),
    ("Tea Powder", "Dairy & Beverages", "packet", "14", "8", 12500),
    ("Instant Coffee", "Dairy & Beverages", "packet", "10", "5", 9500),
    ("Parle-G Biscuits", "Snacks & Biscuits", "packet", "8", "15", 1000),
    ("Marie Gold Biscuits", "Snacks & Biscuits", "packet", "24", "10", 2500),
    ("Good Day Butter", "Snacks & Biscuits", "packet", "19", "8", 2000),
    ("Instant Noodles", "Snacks & Biscuits", "packet", "30", "12", 1400),
    ("Potato Chips", "Snacks & Biscuits", "packet", "26", "10", 2000),
    ("Roasted Peanuts", "Snacks & Biscuits", "packet", "15", "6", 3500),
    ("Turmeric Powder", "Spices & Masala", "packet", "18", "8", 4000),
    ("Red Chilli Powder", "Spices & Masala", "packet", "12", "8", 6500),
    ("Coriander Powder", "Spices & Masala", "packet", "16", "6", 4500),
    ("Cumin Seeds (Jeera)", "Spices & Masala", "packet", "9", "5", 8500),
    ("Mustard Seeds", "Spices & Masala", "packet", "14", "5", 3500),
    ("Garam Masala", "Spices & Masala", "packet", "15", "6", 5500),
    ("Poha (Flattened Rice)", "Grains & Staples", "kg", "17", "6", 5200),
    ("Suji / Rava", "Grains & Staples", "kg", "14", "6", 5000),
    ("Besan (Gram Flour)", "Grains & Staples", "kg", "12", "6", 9000),
    ("Bath Soap", "Personal & Home Care", "pcs", "28", "12", 3800),
    ("Detergent Powder", "Personal & Home Care", "packet", "7", "10", 11000),
    ("Dishwash Bar", "Personal & Home Care", "pcs", "22", "10", 2000),
    ("Toothpaste", "Personal & Home Care", "pcs", "16", "8", 6500),
    ("Hair Oil", "Personal & Home Care", "bottle", "11", "5", 9000),
    ("Tamarind", "Spices & Masala", "kg", "9", "4", 14000),
    ("Assorted Groceries", "Grains & Staples", "pcs", "50", "5", 10000),
]


def seed_demo_data(db: Session, *, shop_id: str = DEFAULT_SHOP_ID, reset: bool = False) -> Shop:
    """Populate 30 days of reconciled, clearly labelled simulated demo Kirana data."""
    existing = db.get(Shop, shop_id)
    if existing is not None:
        if not reset:
            return existing
        # Clean delete of shop workspace in explicit FK-safe order for both SQLite and PostgreSQL
        db.execute(delete(IncomingPaymentEvent).where(IncomingPaymentEvent.shop_id == shop_id))
        db.execute(delete(PaymentAccount).where(PaymentAccount.shop_id == shop_id))
        db.execute(delete(ShopDialectAlias).where(ShopDialectAlias.shop_id == shop_id))
        db.execute(delete(VoiceContextSession).where(VoiceContextSession.shop_id == shop_id))
        db.execute(delete(SyncOperation).where(SyncOperation.shop_id == shop_id))
        db.execute(delete(GroupOrder).where(GroupOrder.shop_id == shop_id))
        db.execute(delete(SupplierQuote).where(SupplierQuote.shop_id == shop_id))
        db.execute(delete(Reminder).where(Reminder.shop_id == shop_id))
        db.execute(delete(InventoryMovement).where(InventoryMovement.shop_id == shop_id))
        tx_ids_subq = select(Transaction.id).where(Transaction.shop_id == shop_id)
        db.execute(delete(TransactionRevision).where(TransactionRevision.transaction_id.in_(tx_ids_subq)))
        db.execute(delete(TransactionItem).where(TransactionItem.transaction_id.in_(tx_ids_subq)))
        db.execute(delete(Transaction).where(Transaction.shop_id == shop_id))
        db.execute(delete(OtpChallenge).where(OtpChallenge.shop_id == shop_id))
        db.execute(delete(ShopAuthSession).where(ShopAuthSession.shop_id == shop_id))
        db.execute(delete(Item).where(Item.shop_id == shop_id))
        db.execute(delete(Customer).where(Customer.shop_id == shop_id))
        db.execute(delete(Supplier).where(Supplier.shop_id == shop_id))
        db.execute(delete(Shop).where(Shop.id == shop_id))
        db.commit()

    now = utc_now()
    shop = Shop(
        id=shop_id,
        name="Sri Lakshmi Kirana & General Store (Demo)",
        business_type="kirana",
        owner_id=DEFAULT_OWNER_ID,
        default_language="en-IN",
        currency="INR",
        created_at=now - timedelta(days=35),
    )
    db.add(shop)
    # Flush shop first so SQLite & PostgreSQL see parent shops.id before child rows
    db.flush()

    customers: List[Customer] = []
    for idx, (name, phone, notes) in enumerate(DEMO_CUSTOMERS):
        cust = Customer(
            id=new_uuid(),
            shop_id=shop.id,
            name=name,
            phone=phone,
            notes=notes,
            is_simulated=True,
            created_at=now - timedelta(days=34 - min(idx, 20)),
        )
        db.add(cust)
        customers.append(cust)

    sup_a = Supplier(
        id=new_uuid(),
        shop_id=shop.id,
        name="Sri Balaji Wholesale Mart",
        contact="+91 98480 00111 (Begum Bazar)",
        is_simulated=True,
        created_at=now - timedelta(days=34),
    )
    sup_b = Supplier(
        id=new_uuid(),
        shop_id=shop.id,
        name="Deccan Agro Distributors",
        contact="+91 98490 00222 (Malakpet Mandi)",
        is_simulated=True,
        created_at=now - timedelta(days=34),
    )
    db.add_all([sup_a, sup_b])

    items: List[Item] = []
    opening_movements: List[InventoryMovement] = []
    for name, cat, unit, open_qty, reorder, price_paise in DEMO_ITEMS:
        qty = Decimal(open_qty)
        item = Item(
            id=new_uuid(),
            shop_id=shop.id,
            name=name,
            category=cat,
            unit=unit,
            stock_quantity=qty,
            reorder_level=Decimal(reorder),
            default_price_paise=price_paise,
            is_simulated=True,
            created_at=now - timedelta(days=34),
        )
        db.add(item)
        opening_movements.append(
            InventoryMovement(
                id=new_uuid(),
                shop_id=shop.id,
                item_id=item.id,
                transaction_id=None,
                movement_type="opening",
                quantity_delta=qty,
                reason="Simulated opening stock (30-day history baseline)",
                is_simulated=True,
                created_at=now - timedelta(days=31),
            )
        )
        items.append(item)

    # Flush customers, suppliers, and items together in 1 round-trip before child FKs
    db.flush()
    db.add_all(opening_movements)

    item_by_name = {it.name: it for it in items}
    cust_by_name = {c.name: c for c in customers}
    pending_tx_children: list[object] = []

    def add_sim_tx(
        *,
        op_id: str,
        tx_type: str,
        days_ago: int,
        hours_offset: int = 10,
        customer: Customer | None = None,
        supplier: Supplier | None = None,
        item: Item | None = None,
        qty: Decimal | None = None,
        unit_price_paise: int | None = None,
        total_paise: int | None = None,
        payment_method: str = "cash",
        utterance: str = "",
        language: str = "en-IN",
        notes: str | None = None,
    ) -> None:
        ts = now - timedelta(days=days_ago)
        ts = ts.replace(hour=hours_offset % 24, minute=15, second=0, microsecond=0)
        if ts > now:
            # Never seed sample transactions in the future relative to wall-clock time.
            ts = now - timedelta(minutes=max(5, 45 - (hours_offset % 40)))
        if item and qty is not None:
            u_price = unit_price_paise if unit_price_paise is not None else item.default_price_paise
            calc_total = int((qty * Decimal(u_price)).to_integral_value()) if total_paise is None else total_paise
        else:
            u_price = 0
            calc_total = int(total_paise or 0)

        tx = Transaction(
            id=new_uuid(),
            operation_id=op_id,
            shop_id=shop.id,
            type=tx_type,
            customer_id=customer.id if customer else None,
            supplier_id=supplier.id if supplier else None,
            status="committed",
            total_amount_paise=calc_total,
            payment_method="credit" if tx_type == "credit_sale" else payment_method,
            raw_utterance=utterance,
            language=language,
            source_mode="simulated_seed",
            notes=notes,
            is_simulated=True,
            created_at=ts,
            committed_at=ts,
            device_id="seed-generator",
        )
        db.add(tx)

        if item and qty is not None:
            pending_tx_children.append(
                TransactionItem(
                    id=new_uuid(),
                    transaction_id=tx.id,
                    item_id=item.id,
                    item_name=item.name,
                    quantity=qty,
                    unit=item.unit,
                    unit_price_paise=u_price,
                    total_amount_paise=calc_total,
                )
            )
            delta = qty if tx_type == "purchase" else (-qty if tx_type in ("sale", "credit_sale") else Decimal("0"))
            if delta != Decimal("0"):
                item.stock_quantity = item.stock_quantity + delta
                pending_tx_children.append(
                    InventoryMovement(
                        id=new_uuid(),
                        shop_id=shop.id,
                        item_id=item.id,
                        transaction_id=tx.id,
                        movement_type=tx_type,
                        quantity_delta=delta,
                        reason=f"Simulated {tx_type}",
                        is_simulated=True,
                        created_at=ts,
                    )
                )

    # 30 days of historical purchases, sales, credit sales, repayments, expenses
    # Carefully keep stock positive and leave realistic low-stock items & ranked debtors!
    historical_schedule = [
        # Purchases from wholesalers (restocks)
        ("sim-p-01", "purchase", 28, sup_a, "Sona Masoori Rice", Decimal("30"), 5200, None, "Added 30 kg Sona Masoori Rice"),
        ("sim-p-02", "purchase", 25, sup_b, "Sunflower Cooking Oil", Decimal("18"), 13000, None, "Added 18 litres Sunflower Oil"),
        ("sim-p-03", "purchase", 20, sup_a, "Refined Sugar", Decimal("25"), 4000, None, "Added 25 kg Sugar"),
        ("sim-p-04", "purchase", 15, sup_b, "Parle-G Biscuits", Decimal("40"), 850, None, "Added 40 packets Parle-G"),
        ("sim-p-05", "purchase", 10, sup_a, "Wheat Flour (Atta)", Decimal("20"), 4200, None, "Added 20 kg Atta"),
        ("sim-p-06", "purchase", 6, sup_b, "Toor Dal", Decimal("15"), 13000, None, "Added 15 kg Toor Dal"),
    ]
    for op_id, tx_type, days_ago, sup, item_name, qty, u_price, tot, utt in historical_schedule:
        add_sim_tx(
            op_id=op_id,
            tx_type=tx_type,
            days_ago=days_ago,
            hours_offset=9,
            supplier=sup,
            item=item_by_name[item_name],
            qty=qty,
            unit_price_paise=u_price,
            total_paise=tot,
            utterance=utt,
        )

    # Historical daily sales across 29 days -> 1 day ago
    sales_items = [
        ("Sona Masoori Rice", Decimal("2"), "en-IN"),
        ("Sunflower Cooking Oil", Decimal("1"), "te-IN"),
        ("Refined Sugar", Decimal("2"), "hi-IN"),
        ("Parle-G Biscuits", Decimal("3"), "en-IN"),
        ("Fresh Milk", Decimal("2"), "te-IN"),
        ("Toor Dal", Decimal("1"), "hi-IN"),
        ("Wheat Flour (Atta)", Decimal("2"), "en-IN"),
        ("Tea Powder", Decimal("1"), "en-IN"),
    ]
    for day in range(29, 0, -1):
        item_name, qty, lang = sales_items[day % len(sales_items)]
        it = item_by_name[item_name]
        if it.stock_quantity > qty + Decimal("2"):
            add_sim_tx(
                op_id=f"sim-s-{day:02d}",
                tx_type="sale",
                days_ago=day,
                hours_offset=11 + (day % 7),
                item=it,
                qty=qty,
                payment_method="upi" if day % 2 == 0 else "cash",
                utterance=f"Sold {qty} {it.unit} {it.name}",
                language=lang,
            )

    # Today's sales & expenses so Dashboard has meaningful day-0 figures
    add_sim_tx(
        op_id="sim-today-s1",
        tx_type="sale",
        days_ago=0,
        hours_offset=8,
        item=item_by_name["Sona Masoori Rice"],
        qty=Decimal("4"),
        unit_price_paise=6000,
        payment_method="cash",
        utterance="Sold 4 kg Sona Masoori Rice for 240 rupees",
        language="en-IN",
    )
    add_sim_tx(
        op_id="sim-today-s2",
        tx_type="sale",
        days_ago=0,
        hours_offset=9,
        item=item_by_name["Parle-G Biscuits"],
        qty=Decimal("6"),
        unit_price_paise=1000,
        payment_method="upi",
        utterance="Sold 6 packets Parle-G Biscuits for 60 rupees",
        language="en-IN",
    )
    add_sim_tx(
        op_id="sim-today-e1",
        tx_type="expense",
        days_ago=0,
        hours_offset=10,
        total_paise=18000,
        payment_method="cash",
        utterance="Paid 180 rupees for shop electricity and ice",
        notes="Shop utility & ice",
    )

    # Historical expenses across month
    for idx, (day, amt, note) in enumerate(
        [(24, 25000, "Tempo transport"), (18, 12000, "Packaging bags"), (11, 30000, "Shop helper tea & cleaning"), (4, 22000, "Delivery fuel")]
    ):
        add_sim_tx(
            op_id=f"sim-exp-{idx+1}",
            tx_type="expense",
            days_ago=day,
            hours_offset=17,
            total_paise=amt,
            notes=note,
            utterance=f"Spent {amt // 100} on {note}",
        )

    # Credit sales & repayments creating clear realistic Udhaar ranking
    # Top debtor: Srinivas Goud (₹2,400), Ramesh (₹1,350), Suresh Reddy (₹950), Anil Kumar (₹950 - older/newer tie), etc.
    credit_records = [
        ("sim-cr-1", "credit_sale", 19, "Srinivas Goud", 240000, "Srinivas Goud took 2400 groceries on credit"),
        ("sim-cr-2", "credit_sale", 16, "Ramesh", 185000, "Ramesh took 1850 groceries on credit"),
        ("sim-rp-1", "repayment", 9, "Ramesh", 50000, "Ramesh paid 500"),
        ("sim-cr-3", "credit_sale", 14, "Suresh Reddy", 95000, "Suresh Reddy took 950 groceries on credit"),
        ("sim-cr-4", "credit_sale", 8, "Anil Kumar", 95000, "Anil Kumar took 950 groceries on credit"),
        ("sim-cr-5", "credit_sale", 12, "Venkatesh Rao", 110000, "Venkatesh Rao took 1100 tea and sugar on credit"),
        ("sim-rp-2", "repayment", 5, "Venkatesh Rao", 40000, "Venkatesh Rao paid 400"),
        ("sim-cr-6", "credit_sale", 7, "Naveen Gupta", 68000, "Naveen Gupta took 680 oil and dal on credit"),
        ("sim-cr-7", "credit_sale", 5, "Lakshmi Devi", 42000, "Lakshmi Devi took 420 milk and groceries on credit"),
    ]
    for op_id, tx_type, days_ago, cust_name, amt, utt in credit_records:
        add_sim_tx(
            op_id=op_id,
            tx_type=tx_type,
            days_ago=days_ago,
            hours_offset=14,
            customer=cust_by_name[cust_name],
            total_paise=amt,
            utterance=utt,
        )

    # Flush all Transaction rows before inserting TransactionItem / InventoryMovement FKs
    db.flush()
    if pending_tx_children:
        db.add_all(pending_tx_children)

    # Seed one sample draft reminder (status='draft', never sent)
    db.add(
        Reminder(
            shop_id=shop.id,
            customer_id=cust_by_name["Srinivas Goud"].id,
            draft_text="Namaste Srinivas Goud, friendly payment reminder from Sri Lakshmi Kirana: your pending balance is ₹2,400. Please settle at your convenience.",
            language="en-IN",
            status="draft",
            is_simulated=True,
        )
    )

    # Simulated wholesaler quotes & Group Buying Opportunities (20 simulated nearby shops)
    quote_specs = [
        (sup_a, "Sona Masoori Rice", "kg", 250, 5600, 4850),
        (sup_b, "Sunflower Cooking Oil", "l", 180, 13800, 12100),
        (sup_a, "Toor Dal", "kg", 150, 13600, 11900),
        (sup_b, "Parle-G Biscuits", "packet", 400, 900, 740),
        (sup_a, "Detergent Powder", "packet", 120, 10200, 8800),
    ]
    for sup, item_name, unit, slab, indiv_p, group_p in quote_specs:
        it = item_by_name[item_name]
        db.add(
            SupplierQuote(
                shop_id=shop.id,
                supplier_id=sup.id,
                item_id=it.id,
                item_name=item_name,
                unit=unit,
                quantity_slab=slab,
                individual_price_paise=indiv_p,
                price_paise=group_p,
                is_simulated=True,
            )
        )

    nearby_shop_names = [
        "Sri Sai Kirana", "Annapurna Mart", "Balaji Traders", "Nirmala Stores",
        "Ganesh General Store", "Kaveri Provisions", "Metro Corner Shop", "Venkata Sai Mart",
        "Padmavathi Kirana", "Ravi Teja Stores", "Surya Supermarket", "Lakshmi Narayana Traders",
        "Bharathi Stores", "Kiran Provision Hub", "Shiva Shakthi Kirana", "Omkar Traders",
        "Nagarjuna Mart", "Gayatri Provisions", "Srinidhi General",
    ]
    group_specs = [
        ("Sona Masoori Rice", Decimal("25"), Decimal("280"), 5600, 4850),
        ("Sunflower Cooking Oil", Decimal("20"), Decimal("200"), 13800, 12100),
        ("Toor Dal", Decimal("15"), Decimal("165"), 13600, 11900),
        ("Parle-G Biscuits", Decimal("40"), Decimal("440"), 900, 740),
    ]
    for item_name, your_qty, pooled_qty, indiv_p, group_p in group_specs:
        it = item_by_name[item_name]
        participants = [
            {
                "shop_code": "SHOP-00",
                "shop_name": "Your Shop (Sri Lakshmi Kirana Demo)",
                "distance_km": 0.0,
                "requested_quantity": str(your_qty),
                "approval_status": "pending",
                "is_simulated": True,
            }
        ]
        per_neighbor = (pooled_qty - your_qty) / Decimal(len(nearby_shop_names))
        per_neighbor_int = max(Decimal("1"), per_neighbor.quantize(Decimal("1")))
        for i, n_name in enumerate(nearby_shop_names, start=1):
            participants.append(
                {
                    "shop_code": f"SHOP-{i:02d}",
                    "shop_name": n_name,
                    "distance_km": round(0.3 + i * 0.18, 2),
                    "requested_quantity": str(per_neighbor_int),
                    "approval_status": "approved" if i % 4 != 0 else "pending",
                    "is_simulated": True,
                }
            )
        savings = int(((your_qty * Decimal(indiv_p)) - (your_qty * Decimal(group_p))).to_integral_value())
        db.add(
            GroupOrder(
                shop_id=shop.id,
                item_id=it.id,
                item_name=it.name,
                unit=it.unit,
                requested_quantity=your_qty,
                pooled_quantity=pooled_qty,
                individual_price_paise=indiv_p,
                quoted_price_paise=group_p,
                estimated_savings_paise=savings,
                participating_shops_json=participants,
                status="simulated_draft",
                is_simulated=True,
            )
        )

    # Seed default UPI Sound Outbox link + 1 pending incoming notification
    db.add(
        PaymentAccount(
            shop_id=shop.id,
            provider="All UPI Apps",
            bank_name="",
            account_masked="",
            upi_id="srilakshmi.kirana@ybl",
            soundbox_enabled=True,
            soundbox_language="en-IN",
            is_simulated=True,
        )
    )
    db.add(
        IncomingPaymentEvent(
            shop_id=shop.id,
            utr_reference="UTR4332901827",
            provider="PhonePe",
            payer_name="Ramesh",
            payer_vpa="ramesh@ybl",
            amount_paise=50000,
            matched_customer_id=cust_by_name["Ramesh"].id,
            status="pending_review",
            is_simulated=True,
            received_at=now - timedelta(minutes=12),
        )
    )

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing_after = db.get(Shop, shop_id)
        if existing_after is not None:
            return existing_after
        raise
    return db.get(Shop, shop_id) or shop
