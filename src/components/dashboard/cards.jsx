// The Dashboard's cards, copy and spacing as in the approved mockup (docs/overhaul/assets/dashboard-v1.html).
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  Ban,
  Banknote,
  ChevronRight,
} from "lucide-react";
import { formatBaht } from "../../utils/money";
import { deltaPct } from "../../utils/dashboardLogic";
import { Segmented } from "../ui/Segmented";
import { Sheet } from "../ui/Sheet";
import {
  DayColumns,
  DishBars,
  HourBars,
  NetBar,
  PaceChart,
  SalesLine,
  SplitBar,
  TallBar,
} from "./charts";

export const Card = ({ className = "", style, children }) => (
  <div
    className={`min-w-0 rounded-[14px] bg-base-100 p-4 shadow-card ${className}`}
    style={style}
  >
    {children}
  </div>
);

const Head = ({ title, children }) => (
  <div className="mb-1.5 flex items-center justify-between gap-2">
    <h2 className="text-[15px] font-semibold">{title}</h2>
    {children}
  </div>
);

const Mut = ({ className = "", children }) => (
  <span className={`text-[12.5px] text-muted ${className}`}>{children}</span>
);

const Delta = ({ pct }) => {
  if (pct == null)
    return <span className="text-[13px] font-semibold text-muted">—</span>;
  const up = pct >= 0;
  const Icon = up ? ArrowUp : ArrowDown;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md px-[7px] py-0.5 text-[13px] font-semibold ${up ? "bg-success/15 text-success-content" : "bg-error/15 text-error-content"}`}
    >
      <Icon size={12} strokeWidth={3} />
      {Math.abs(pct)}%
    </span>
  );
};

const clock = (h) =>
  `${Math.floor(h)}:${String(Math.round((h % 1) * 60)).padStart(2, "0")}`;

export const TodayCard = ({
  data,
  isToday,
  dayLabel,
  lastWeekLabel,
  nowHour,
  compact,
}) => (
  <Card className={isToday ? "lg:col-span-4" : "lg:col-span-6"}>
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <Mut>
          {isToday
            ? `Sales today, by ${clock(nowHour)}`
            : `Sales on ${dayLabel}`}
        </Mut>
        <div className="text-[42px] leading-[1.05] font-[650] tracking-[-0.03em] sm:text-5xl">
          {formatBaht(data.sales)}
        </div>
        <div className="mt-1.5">
          <Delta pct={deltaPct(data.sales, data.by_now_last_week)} />{" "}
          <Mut>
            vs {lastWeekLabel} ({formatBaht(data.by_now_last_week)})
          </Mut>
        </div>
      </div>
      <div className="flex gap-[22px]">
        {[
          ["Orders", data.orders],
          [
            "Average",
            data.orders
              ? formatBaht(Math.round(data.sales / data.orders))
              : "—",
          ],
          ["Deliveries", data.deliveries],
        ].map(([k, v]) => (
          <div key={k} className="flex flex-col">
            <Mut>{k}</Mut>
            <b className="text-[17px] font-semibold tabular-nums">{v}</b>
          </div>
        ))}
      </div>
    </div>
    <SalesLine
      today={data.hours.map((h) => h.today)}
      lastWeek={data.hours.map((h) => h.last_week)}
      nowHour={isToday ? nowHour : null}
      compact={compact}
    />
    <SplitBar
      parts={[
        { label: "Cash", value: Number(data.cash), color: "#1f1f1f" },
        { label: "QR", value: Number(data.qr), color: "#f5c518" },
      ]}
    />
  </Card>
);

const Row = ({ to, icon, tone, title, sub }) => {
  const Icon = icon;
  return (
    <Link
      to={to}
      className="flex items-center gap-[11px] border-t border-base-200 py-2.5 first:border-t-0"
    >
      <span
        className={`grid h-8 w-8 flex-none place-items-center rounded-[9px] ${tone === "red" ? "bg-error/15 text-error-content" : "bg-warning/25 text-warning-content"}`}
      >
        <Icon size={17} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{title}</span>
        <span className="block truncate text-[12.5px] text-muted">{sub}</span>
      </span>
      <ChevronRight size={16} className="flex-none text-base-300" />
    </Link>
  );
};

export const AttentionCard = ({ late, cashStatus, soldOut }) => {
  const cashOff = cashStatus === "short" || cashStatus === "over";
  const count = late.length + (cashOff ? 1 : 0) + (soldOut.length ? 1 : 0);
  return (
    <Card className="lg:col-span-2">
      <Head title="Needs attention">
        {count > 0 && (
          <span className="rounded-[10px] bg-warning/25 px-2 py-px text-xs font-semibold text-warning-content">
            {count}
          </span>
        )}
      </Head>
      {late.map((o) => (
        <Row
          key={o.id}
          to="/orders"
          icon={AlarmClock}
          tone="red"
          title="Delivery late"
          sub={[
            o.customer,
            `#${o.order_number}`,
            `${o.minutes} min, not out yet`,
          ]
            .filter(Boolean)
            .join(" · ")}
        />
      ))}
      {cashOff && (
        <Row
          to="/cash"
          icon={Banknote}
          title="Cash count gap"
          sub={`Today's count is ${cashStatus}`}
        />
      )}
      {soldOut.length > 0 && (
        <Row
          to="/regular-menu"
          icon={Ban}
          title="Sold out"
          sub={soldOut.join(", ")}
        />
      )}
      {count === 0 && <p className="py-2 text-sm text-muted">All clear</p>}
    </Card>
  );
};

export const MonthCard = ({
  month,
  estimate,
  overheadsPaid,
  overheadsEstimate,
  monthName,
  rangeLabel,
}) => {
  const delta = deltaPct(month.sales, month.prev_sales);
  const profitSoFar = month.sales - month.expenses - overheadsPaid;
  const loss = estimate?.profit < 0;
  const stats = [
    [
      "Sales",
      month.sales,
      delta == null
        ? "nothing last month to compare"
        : `${delta >= 0 ? "↑" : "↓"} ${Math.abs(delta)}% on last month by this date`,
    ],
    [
      "Daily expenses",
      month.expenses,
      `about ${formatBaht(month.open_so_far ? Math.round(month.expenses / month.open_so_far) : 0)} a shop day`,
    ],
    [
      "Overheads paid",
      overheadsPaid,
      `of ${formatBaht(overheadsEstimate)} estimate`,
    ],
    ["Profit so far", profitSoFar, "sales − expenses − overheads"],
  ];
  return (
    <Card className="lg:col-span-6">
      <Head title={`${monthName} so far`}>
        <Mut>{rangeLabel}</Mut>
      </Head>
      <div className="grid grid-cols-2 gap-x-3.5 gap-y-3 lg:grid-cols-4">
        {stats.map(([k, v, sub]) => (
          <div key={k} className="flex flex-col gap-0.5">
            <Mut>{k}</Mut>
            <b className="text-xl font-semibold tracking-[-0.01em] tabular-nums">
              {formatBaht(v)}
            </b>
            <Mut>{sub}</Mut>
          </div>
        ))}
      </div>
      {!estimate ? (
        <p className="mt-3.5 border-t border-base-200 pt-3.5 text-[12.5px] text-muted">
          The {monthName} profit estimate starts after the first shop day is
          over.
        </p>
      ) : (
        <div className="mt-3.5 border-t border-base-200 pt-3.5">
          <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
            <div>
              <Mut>
                Estimated profit for {monthName}
                {estimate.rough ? " (rough)" : ""}
              </Mut>
              <div>
                <b
                  className={`text-[30px] font-semibold tracking-[-0.02em] tabular-nums ${loss ? "text-error-content" : "text-success-content"}`}
                >
                  {formatBaht(estimate.profit)}
                </b>{" "}
                <Mut>{Math.round(estimate.margin * 10) / 10}% of sales</Mut>
              </div>
            </div>
            <Mut>
              on estimated sales of{" "}
              <b className="text-base-content tabular-nums">
                {formatBaht(estimate.sales)}
              </b>
            </Mut>
          </div>
          <TallBar
            sales={estimate.sales}
            overheads={estimate.overheads}
            expenses={estimate.expenses}
            profit={estimate.profit}
          />
          <p className="mt-1.5 text-[12.5px] text-muted">
            Sales and daily expenses at this month's pace over{" "}
            {month.open_in_month} shop days; overheads at their on-pace figure
            from the card below.
          </p>
        </div>
      )}
    </Card>
  );
};

// The saved pace card, unchanged.
export const PaceCard = ({
  pace,
  dayLabel,
  monthLabel,
  daysInMonth,
  today,
  isToday = true,
}) => (
  <Card>
    <div className="flex items-baseline justify-between gap-2">
      <div>
        <div className="text-[12.5px] text-muted">Spent by {dayLabel}</div>
        <div className="text-[30px] font-semibold tracking-[-0.02em] tabular-nums">
          {formatBaht(pace.spentBy)}
        </div>
      </div>
      <div className="text-right">
        <div className="text-[12.5px] text-muted">On pace for</div>
        <div className="text-xl font-semibold tabular-nums">
          {formatBaht(pace.onPace)}
        </div>
        <div className="text-[12.5px] text-muted">
          estimate {formatBaht(pace.estimate)}
        </div>
      </div>
    </div>
    <PaceChart
      points={pace.points}
      estimate={pace.estimate}
      onPace={pace.onPace}
      daysInMonth={daysInMonth}
      today={today}
      monthLabel={monthLabel}
      todayLabel={isToday ? "today" : dayLabel}
    />
    <div className="mt-3 grid grid-cols-3 gap-3.5">
      {pace.sectors.map((s) => (
        <div key={s.name}>
          <div className="text-[12.5px] text-muted">{s.name}</div>
          <b className="tabular-nums">{formatBaht(s.paid)}</b>{" "}
          <span className="text-[12.5px] text-muted">
            / {Number(s.estimate).toLocaleString("en-US")}
          </span>
        </div>
      ))}
    </div>
  </Card>
);

// The saved Coming up card, unchanged.
export const ComingUpCard = ({ rows }) => (
  <Card className="!px-4 !py-3">
    <h2 className="mb-1 text-[15px] font-semibold">Coming up</h2>
    {rows.map((r) => {
      const d = r.date ? new Date(`${r.date}T00:00:00`) : null;
      return (
        <div
          key={`${r.name}${r.date}`}
          className="flex items-center gap-3 border-t border-[#ebebeb] py-2.5"
        >
          <div className="w-[38px] text-center text-[11px] leading-[1.1] text-muted">
            {d ? (
              <>
                {d.toLocaleDateString("en-GB", { weekday: "short" })}
                <b className="block text-[17px] text-base-content">
                  {d.getDate()}
                </b>
              </>
            ) : (
              "—"
            )}
          </div>
          <div className="flex-1">
            {r.unpaid && (
              <span className="mr-[5px] inline-block h-[7px] w-[7px] rounded-full bg-[#e5604f] align-[1px]" />
            )}
            {r.name}
            <div className="text-[12.5px] text-muted">{r.sub}</div>
          </div>
          <span className={`tabular-nums ${r.unpaid ? "" : "text-muted"}`}>
            {formatBaht(r.amount)}
          </span>
        </div>
      );
    })}
  </Card>
);

export const HoursCard = ({
  hours,
  nowHour,
  usualLabel,
  compact,
  isToday = true,
  dayLabel,
}) => {
  const best = hours.reduce((a, b) => (b.today > a.today ? b : a), hours[0]);
  return (
    <Card className="lg:col-span-3">
      <Head title={isToday ? "Today by hour" : "By hour"}>
        <div className="flex gap-3.5 text-[12.5px] text-muted">
          <span>
            <i className="mr-[5px] inline-block h-2.5 w-2.5 rounded-[3px] bg-[#1f1f1f] align-[-1px]" />
            {isToday ? "Today" : dayLabel}
          </span>
          <span>
            <i className="mr-[5px] inline-block h-0.5 w-3.5 rounded-sm bg-[#9a9a9a] align-[3px]" />
            {usualLabel}
          </span>
        </div>
      </Head>
      <HourBars hours={hours} nowHour={nowHour} compact={compact} />
      <p className="mt-1.5 text-[12.5px] text-muted">
        {best.today > 0
          ? `Busiest${isToday ? " so far" : ""} ${best.h}:00 (${formatBaht(best.today)}). `
          : ""}
        {usualLabel}: average of the last 4.
      </p>
    </Card>
  );
};

export const DaysCard = ({ days, compact }) => (
  <Card className="lg:col-span-3">
    <Head title="Last 2 weeks">
      <Mut>Closed days show —</Mut>
    </Head>
    <DayColumns days={days} compact={compact} />
  </Card>
);

const DishTable = ({ title, rows }) => (
  <section className="mt-4">
    <div className="flex gap-3 pb-1.5 text-[12.5px] text-muted">
      <h3 className="flex-1 font-semibold text-base-content">{title}</h3>
      <span className="w-12 text-right">Sold</span>
      <span className="w-20 text-right">Sales</span>
    </div>
    <ul>
      {rows.map((r) => (
        <li
          key={r.name}
          className={`flex gap-3 border-t border-base-200 py-2 text-sm tabular-nums ${r.quantity ? "" : "text-muted"}`}
        >
          <span className="min-w-0 flex-1">
            {r.name}
            {r.inSets > 0 && (
              <span className="block text-[12.5px] text-muted">
                {r.inSets} in sets
              </span>
            )}
          </span>
          <b className="w-12 text-right font-semibold">{r.quantity}</b>
          <span className="w-20 text-right">
            {formatBaht(Math.round(r.sales))}
          </span>
        </li>
      ))}
    </ul>
  </section>
);

// sales: the query for the chosen range, { dishes, extras }. The card and its pop-up share the range.
export const DishesCard = ({
  sales,
  range,
  onRange,
  isToday = true,
  dayLabel,
  rangeLabel,
}) => {
  const [open, setOpen] = useState(false);
  const { dishes = [], extras = [] } = sales.data ?? {};
  const top = dishes.filter((d) => d.quantity > 0).slice(0, 5);
  const ranges = [
    { value: "today", label: isToday ? "Today" : dayLabel },
    { value: "week", label: isToday ? "This week" : "That week" },
  ];
  const empty = (
    <p className="py-2 text-sm text-muted">
      {sales.isError
        ? "Couldn't load the dishes. Refresh to try again."
        : sales.isPending
          ? "Loading…"
          : "Nothing sold yet"}
    </p>
  );
  return (
    <Card className="lg:col-span-3">
      <Head title="Top dishes">
        <div className="flex gap-[3px] rounded-lg bg-base-200 p-[3px]">
          {ranges.map(({ value, label }) => (
            <button
              key={value}
              type="button"
              onClick={() => onRange(value)}
              className={`rounded-md px-2.5 py-1 text-[12.5px] ${range === value ? "bg-primary font-semibold text-primary-content" : "text-muted"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </Head>
      {top.length ? <DishBars dishes={top} /> : empty}
      {dishes.length > 0 && (
        <button
          type="button"
          className="press mt-1.5 min-h-11 w-full rounded-field text-sm font-semibold hover:bg-base-200"
          onClick={() => setOpen(true)}
        >
          See more
        </button>
      )}
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title="All menu sales"
        description={rangeLabel}
      >
        <Segmented options={ranges} value={range} onChange={onRange} />
        {dishes.length ? <DishTable title="Dishes" rows={dishes} /> : empty}
        {extras.length > 0 && <DishTable title="Extras" rows={extras} />}
        {dishes.length > 0 && (
          <p className="mt-3 text-[12.5px] text-muted">
            Finished orders only. Items inside sets are counted; their money is
            on the set.
          </p>
        )}
      </Sheet>
    </Card>
  );
};

export const DeliveriesCard = ({
  delivery,
  month,
  isToday = true,
  dayLabel,
}) => {
  const bolt = delivery.bolt_fees - delivery.bolt_rides;
  const home = delivery.home_fees - delivery.home_paid;
  const sign = (v) => `${v > 0 ? "+" : ""}${formatBaht(v)}`;
  return (
    <Card>
      <Head title={isToday ? "Deliveries today" : `Deliveries on ${dayLabel}`}>
        <Mut>fees charged − what the trip cost</Mut>
      </Head>
      <div className="grid grid-cols-2 gap-4">
        <div className="text-right">
          <Mut>Bolt · {delivery.bolt_count} orders</Mut>
          <b
            className={`block text-xl font-semibold tabular-nums ${bolt < 0 ? "text-error-content" : "text-success-content"}`}
          >
            {sign(bolt)}
          </b>
        </div>
        <div>
          <Mut>
            In-house · {delivery.home_count} orders, {delivery.home_trips} trips
          </Mut>
          <b
            className={`block text-xl font-semibold tabular-nums ${home < 0 ? "text-error-content" : "text-success-content"}`}
          >
            {sign(home)}
          </b>
        </div>
      </div>
      <NetBar bolt={bolt} home={home} />
      <div className="grid grid-cols-2 gap-4">
        <Mut className="text-right">
          fees {formatBaht(delivery.bolt_fees)} · rides{" "}
          {formatBaht(delivery.bolt_rides)}
        </Mut>
        <Mut>
          fees {formatBaht(delivery.home_fees)} · trip pay{" "}
          {formatBaht(delivery.home_paid)}
        </Mut>
      </div>
      <p className="mt-2.5 border-t border-base-200 pt-2.5 text-[12.5px] text-muted">
        This month: Bolt {sign(month.bolt_net)} · In-house{" "}
        {sign(month.home_net)}
      </p>
    </Card>
  );
};

const DISCOUNT_ROWS = [
  ["Discounts", "discounts", "discount_total", "order"],
  ["Stamp coupons", "stamps", "stamp_total"],
  ["Gift coupons", "gifts", "gift_total"],
];

// discounts: the query, { day, month }. Sales are already after these.
export const DiscountsCard = ({
  discounts,
  isToday = true,
  dayLabel,
  monthName,
}) => {
  const spans = discounts.data && [discounts.data.day, discounts.data.month];
  const cell = "py-2 pl-3 text-right align-top tabular-nums";
  return (
    <Card>
      <Head title="Discounts and coupons">
        <Mut>already off the sales</Mut>
      </Head>
      {!spans ? (
        <p className="py-2 text-sm text-muted">
          {discounts.isError
            ? "Couldn't load the discounts. Refresh to try again."
            : "Loading…"}
        </p>
      ) : (
        <table aria-label="Discounts and coupons" className="w-full text-sm">
          <thead>
            <tr className="text-[12.5px] text-muted">
              <td />
              <th className="pb-1.5 text-right font-normal">
                {isToday ? "Today" : dayLabel}
              </th>
              <th className="pb-1.5 text-right font-normal">{monthName}</th>
            </tr>
          </thead>
          <tbody>
            {DISCOUNT_ROWS.map(([label, count, total, unit]) => (
              <tr key={label} className="border-t border-base-200">
                <th scope="row" className="py-2 text-left align-top font-normal">
                  {label}
                </th>
                {spans.map((s, i) => (
                  <td key={i} className={cell}>
                    <b className="block font-semibold">
                      {formatBaht(s[total])}
                    </b>
                    <Mut>
                      {s[count]}{" "}
                      {unit ? `${unit}${s[count] === 1 ? "" : "s"}` : "used"}
                    </Mut>
                  </td>
                ))}
              </tr>
            ))}
            <tr className="border-t border-base-300 font-semibold">
              <th scope="row" className="py-2 text-left">
                Total
              </th>
              {spans.map((s, i) => (
                <td key={i} className={cell}>
                  {formatBaht(
                    DISCOUNT_ROWS.reduce((t, [, , k]) => t + Number(s[k]), 0),
                  )}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      )}
    </Card>
  );
};
