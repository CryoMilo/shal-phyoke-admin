# Builds supabase/seed_demo.sql (local demo data) from two days of a production copy restored locally.
# Usage: export orders.json and lines.json with the two queries in LOG.md (2026-12-14), then
#   python3 -I scripts/seed/gen_demo.py <folder with the json> supabase/seed_demo.sql
# Keeps dishes, prices, times, order types and payments; every person, phone, address, count and expense is made up.
import json, uuid, random, sys
from datetime import datetime, timedelta
S = sys.argv[1]; OUT = sys.argv[2]
random.seed(14)
orders = json.load(open(f"{S}/orders.json")); lines = json.load(open(f"{S}/lines.json"))
U = lambda k: str(uuid.uuid5(uuid.NAMESPACE_URL, "shal-seed/" + k))
import re
ts = lambda s: datetime.fromisoformat(re.sub(r"\.(\d+)", lambda m: "." + m.group(1).ljust(6, "0")[:6], s))
bkk = lambda s: ts(s) + timedelta(hours=7) - ts(s).utcoffset()  # naive Bangkok wall time

staff = [  # made-up people only
    ("Ma Thida", "Kitchen", "1994-03-12", "2023-05-01"), ("Ko Min", "Front", "1998-07-21", "2024-01-15"),
    ("Ko Zaw", "Front", "1996-11-02", "2024-06-10"), ("Ma Hnin", "Kitchen", "1999-12-19", "2025-02-03"),
    ("Ko Aung", "Front", "2001-04-30", "2025-09-01")]
emp = {n: U("emp/" + n) for n, *_ in staff}
drivers = ["Ko Min", "Ko Zaw", "Ko Aung"]
first = ["Nan Su", "Aye Aye", "Khun Ploy", "Kyaw Kyaw", "Pim", "Nok", "Su Myat", "Htet Htet", "Win Win", "Ko Phyo",
         "Ma Ei", "Joe", "Anna", "Bee", "Mint", "Fon", "Thiri", "May", "Zin Mar", "Tun Tun", "Noon", "Phyu Phyu", "Kaung", "Sai"]
custs = []
for i, n in enumerate(first):
    custs.append({"id": U("cust/" + n), "name": n, "phone": "08%08d" % random.randint(10000000, 99999999),
                  "address": f"Soi {random.randint(1, 40)}, Building {'ABCDE'[i % 5]}, Room {random.randint(2, 30)}{random.randint(1, 20):02d}"})
weights = [1 / (i + 1) for i in range(len(custs))]  # a few regulars

out_orders, stats = [], {}
for o in orders:
    o = dict(o); h = bkk(o["created_at"]).hour
    has_name = o.pop("has_name"); o.pop("has_phone"); o.pop("has_addr")
    o["notes"] = None; o["created_by"] = None
    o["created_by_name"] = "Ko Min" if h < 15 else "Ko Zaw"
    o["customer_name"] = o["customer_phone"] = o["delivery_address"] = o["customer_id"] = None
    if has_name:
        c = random.choices(custs, weights)[0]
        o.update(customer_name=c["name"], customer_id=c["id"])
        if o["order_type"] == "delivery":
            o.update(customer_phone=c["phone"], delivery_address=c["address"])
        s = stats.setdefault(c["id"], {"n": 0, "spent": 0, "first": o["created_at"], "last": o["created_at"]})
        s["n"] += 1; s["spent"] += float(o["total_amount"]); s["last"] = o["created_at"]
    if o["cancel_reason"]:
        o["cancel_reason"] = "Customer changed their mind"
    o["cancelled_by_name"] = "Ko Zaw" if o["pos_order_status"] == "cancelled" else None
    out_orders.append(o)

# In-house deliveries go out in pairs on made-up staff trips.
trips = []
inhouse = [o for o in out_orders if o["order_type"] == "delivery" and o["delivery_provider"] in ("in_house", None) and o["pos_order_status"] != "cancelled"]
for i in range(0, len(inhouse), 2):
    pair = inhouse[i:i + 2]; who = drivers[(i // 2) % 3]; tid = U("trip/" + pair[0]["id"])
    trips.append({"id": tid, "employee_id": emp[who], "trip_fee": 20, "order_count": len(pair), "notes": None,
                  "created_at": pair[0]["out_for_delivery_at"] or pair[0]["created_at"]})
    for o in pair:
        o.update(delivery_trip_id=tid, delivered_by_name=who)

def notes(amount):  # greedy by note; leftover stays as coins
    d = {}
    for n in (1000, 500, 100, 50, 20):
        if amount >= n: d[str(n)], amount = int(amount // n), amount % n
    return d

BAG = {"500": 2, "100": 10, "50": 2, "20": 5}
cash, expenses = [], []
for day, short in (("2026-12-11", 200), ("2026-12-12", 0)):
    exp = [("Vegetables", 270, "cash_drawer", "10:05"), ("chicken egg", 150, "cash_drawer", "11:20"), ("Ice", 80, "cash_drawer", "16:40"),
           ("Gas", 460, "admin_transfer", "09:15"), ("Pork", 650, "admin_transfer", "08:50")]
    for desc, amt, by, t in exp:
        expenses.append({"id": U(f"exp/{day}/{desc}"), "date": day, "category": "Gas" if desc == "Gas" else "Ingredients",
                         "description": desc, "amount": amt, "paid_by": by, "recorded_by_name": "Ma Thida",
                         "created_at": f"{day}T{t}:00+07:00"})
    def taken(lo, hi):
        sales = sum(float(o["total_amount"]) for o in out_orders if o["payment_method"] == "cash" and o["payment_status"] == "paid"
                    and o["paid_at"] and lo <= bkk(o["paid_at"]).strftime("%H:%M") < hi and bkk(o["paid_at"]).strftime("%Y-%m-%d") == day)
        spent = sum(a for d_, a, b, t in exp if b == "cash_drawer" and lo <= t < hi)
        return sales - spent
    cash.append({"id": U(f"cash/{day}/open"), "day": day, "kind": "opening", "change_bag": 2200, "income": 0, "bag_notes": BAG,
                 "drawer_notes": None, "bag_target": 2200, "created_by_name": "Ko Min", "created_at": f"{day}T08:40:00+07:00"})
    for kind_t, lo, hi, who, s in (("15:05", "00:00", "15:05", "Ko Min", 0), ("21:25", "15:05", "23:59", "Ko Zaw", short)):
        d = notes(max(taken(lo, hi) - s, 0)); total = sum(int(k) * v for k, v in d.items())
        cash.append({"id": U(f"cash/{day}/{kind_t}"), "day": day, "kind": "close", "change_bag": 2200, "income": total, "bag_notes": BAG,
                     "drawer_notes": d, "bag_target": 2200, "created_by_name": who, "created_at": f"{day}T{kind_t}:00+07:00"})

customers = [{"id": c["id"], "name": c["name"], "phone": c["phone"], "delivery_address": c["address"], "total_orders": s["n"],
              "total_spent": s["spent"], "first_order_at": s["first"], "last_order_at": s["last"], "created_at": s["first"], "updated_at": s["last"]}
             for c in custs if (s := stats.get(c["id"]))]
employees = [{"id": emp[n], "name": n, "phone": "08000000%02d" % i, "position": p, "daily_rate": 400, "is_active": True,
              "birthday": b, "hire_date": hd, "shift_start": "08:30", "shift_end": "20:30"} for i, (n, p, b, hd) in enumerate(staff, 1)]

j = lambda rows: json.dumps(rows, ensure_ascii=False)
ins = lambda t, rows: f"insert into public.{t} select * from jsonb_populate_recordset(null::public.{t}, $json${j(rows)}$json$);\n"
with open(OUT, "w") as f:
    f.write("""-- Demo data for the local stack only (generated by scripts/seed/gen_demo.py; never runs on production).
-- Two real days of orders from production (11-12 Dec 2026: dishes, prices, times, order types, payment methods),
-- moved to the two days before the reset. Every person, phone, address, count and expense here is made up.
set session_replication_role = replica; -- rows come complete: skip numbering, paid stamps and customer sync triggers

""")
    for t, rows in (("employees", employees), ("customers", customers), ("delivery_trips", trips), ("orders", out_orders),
                    ("order_lines", lines), ("daily_expenses", expenses), ("cash_records", cash)):
        f.write(ins(t, rows))
    f.write("""
set session_replication_role = origin;

-- Move the two days to the day before yesterday and yesterday (Bangkok), whenever the reset runs.
do $$
declare
  s interval := (((now() at time zone 'Asia/Bangkok')::date - 1) - date '2026-12-12') * interval '1 day';
begin
  update public.orders set created_at = created_at + s, updated_at = updated_at + s, ready_at = ready_at + s,
    out_for_delivery_at = out_for_delivery_at + s, closed_at = closed_at + s, delivered_at = delivered_at + s, paid_at = paid_at + s,
    order_number = 'ORD-' || to_char((created_at + s) at time zone 'Asia/Bangkok', 'YYYYMMDD') || '-' || right(order_number, 3);
  update public.delivery_trips set created_at = created_at + s;
  update public.customers set first_order_at = first_order_at + s, last_order_at = last_order_at + s, created_at = created_at + s, updated_at = updated_at + s;
  update public.daily_expenses set date = (date + s)::date, created_at = created_at + s;
  update public.cash_records set day = (day + s)::date, created_at = created_at + s;
end;
$$;
""")
print(len(employees), len(customers), len(trips), len(out_orders), len(lines), len(expenses), len(cash))
