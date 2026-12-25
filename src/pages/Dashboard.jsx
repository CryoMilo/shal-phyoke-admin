// The Dashboard (docs/overhaul/2026-12-19-dashboard-design.md): today, what needs you, the month and the charts.
import { useMemo, useState } from "react";
import { addDays, format, getDaysInMonth, parseISO } from "date-fns";
import { Calendar, ChevronLeft, ChevronRight, RefreshCw } from "lucide-react";
import { useDashboardDay, useDiscounts, useDishSales } from "../queries/dashboard";
import { useOverheadMonth } from "../queries/overheads";
import { useCashRange, useCashSettings } from "../queries/cash";
import { overheadMonth } from "../utils/overheadLogic";
import { cashDay, dayStatus, splitByDay } from "../utils/cashLogic";
import {
  comingUp,
  estimateBase,
  monthEstimate,
  pace,
} from "../utils/dashboardLogic";
import { toBangkokDateString } from "../utils/dateUtils";
import { useMediaQuery, WIDE } from "../hooks/useMediaQuery";
import { CalendarGrid } from "../components/ui/DatePicker";
import { ErrorState } from "../components/ui/ErrorState";
import { Sheet } from "../components/ui/Sheet";
import { TopBarAction } from "../components/shell/TopBarAction";
import {
  AttentionCard,
  ComingUpCard,
  DaysCard,
  DeliveriesCard,
  DiscountsCard,
  DishesCard,
  HoursCard,
  MonthCard,
  PaceCard,
  TodayCard,
} from "../components/dashboard";

const shift = (day, n) => format(addDays(parseISO(day), n), "yyyy-MM-dd");

// The time in Bangkok as hours, e.g. 19.67 for 19:40.
const bangkokHour = (now) => {
  const [h, m] = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Bangkok",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
    .format(now)
    .split(":")
    .map(Number);
  return h + m / 60;
};

const Skeleton = ({ className }) => (
  <div className={`skeleton h-56 rounded-[14px] ${className}`} />
);

export const Dashboard = () => {
  const today = toBangkokDateString(new Date());
  const [day, setDay] = useState(today);
  const [picking, setPicking] = useState(false);
  const [dishRange, setDishRange] = useState("week");
  const compact = !useMediaQuery(WIDE);
  const isToday = day === today;
  const monthStart = `${day.slice(0, 8)}01`;

  const q = useDashboardDay(day);
  const dishFrom = dishRange === "week" ? shift(day, -6) : day;
  const dishes = useDishSales(dishFrom, day);
  const discounts = useDiscounts(day);
  const overheads = useOverheadMonth(monthStart);
  const cash = useCashRange(day, day);
  const cashSettings = useCashSettings();

  const m = useMemo(
    () =>
      overheads.data
        ? overheadMonth({
            ...overheads.data,
            finished: monthStart < `${today.slice(0, 8)}01`,
          })
        : null,
    [overheads.data, monthStart, today],
  );
  const cashStatus = useMemo(() => {
    const v = cash.data ? splitByDay(cash.data)[day] : null;
    return v?.records.length
      ? dayStatus(cashDay({ ...v, settings: cashSettings.data }))
      : "none";
  }, [cash.data, cashSettings.data, day]);

  const d = q.data;
  const date = parseISO(day);
  const label = format(date, "EEE d MMM");
  const nowHour = bangkokHour(new Date());
  const weekday = format(date, "EEEE");
  const p = m && pace({ month: m, day });
  const estimate =
    d && m
      ? monthEstimate({
          ...estimateBase(d),
          openInMonth: d.month.open_in_month,
          overheads: m.total,
        })
      : null;

  const refresh = () =>
    [q, dishes, discounts, overheads, cash].forEach((x) => x.refetch?.());

  return (
    <div>
      <div className="mb-3.5 flex items-center gap-3.5">
        <div className="flex w-full items-center justify-between gap-1 rounded-[10px] bg-base-100 px-1.5 py-2 text-sm font-semibold shadow-sm md:w-auto">
          <button
            type="button"
            aria-label="Previous day"
            className="press px-2 text-muted"
            onClick={() => setDay(shift(day, -1))}
          >
            <ChevronLeft className="size-4" aria-hidden />
          </button>
          <button
            type="button"
            aria-label={`Pick a date, ${label}`}
            className="press flex items-center gap-1.5 px-1"
            onClick={() => setPicking(true)}
          >
            <Calendar className="size-4 text-muted" aria-hidden />
            {isToday ? `Today · ${label}` : label}
          </button>
          <button
            type="button"
            aria-label="Next day"
            className="press px-2 text-muted disabled:opacity-30"
            disabled={isToday}
            onClick={() => setDay(shift(day, 1))}
          >
            <ChevronRight className="size-4" aria-hidden />
          </button>
        </div>
        <Sheet open={picking} onOpenChange={setPicking} title="Pick a date">
          <div className="pb-2">
            <CalendarGrid
              selected={day}
              mode="date"
              allowed={(k) => k <= today}
              onPick={(k) => {
                setPicking(false);
                setDay(k);
              }}
            />
          </div>
        </Sheet>
        <TopBarAction>
          <button
            type="button"
            aria-label="Refresh"
            className="press p-2"
            onClick={refresh}
          >
            <RefreshCw className="size-5" aria-hidden />
          </button>
        </TopBarAction>
      </div>

      {q.isError ? (
        <ErrorState title="Couldn't load the Dashboard" onRetry={q.refetch} />
      ) : (
        <div className="grid gap-3 lg:grid-cols-6 lg:gap-3.5">
          {d ? (
            <TodayCard
              data={d}
              isToday={isToday}
              dayLabel={label}
              lastWeekLabel={
                isToday
                  ? `last ${weekday} at this time`
                  : format(addDays(date, -7), "EEE d MMM")
              }
              nowHour={nowHour}
              compact={compact}
            />
          ) : (
            <Skeleton className="lg:col-span-4" />
          )}
          {isToday &&
            (d ? (
              <AttentionCard
                late={d.late}
                cashStatus={cashStatus}
                soldOut={d.sold_out}
              />
            ) : (
              <Skeleton className="lg:col-span-2" />
            ))}
          {overheads.isError ? (
            <div className="lg:col-span-6">
              <ErrorState
                title="Couldn't load the overheads"
                onRetry={overheads.refetch}
              />
            </div>
          ) : d && m ? (
            <MonthCard
              month={{
                ...d.month,
                sales: Number(d.month.sales),
                expenses: Number(d.month.expenses),
                prev_sales: Number(d.month.prev_sales),
              }}
              estimate={estimate}
              overheadsPaid={p.spentBy}
              overheadsEstimate={p.estimate}
              monthName={format(date, "MMMM")}
              rangeLabel={`1–${date.getDate()} ${format(date, "MMM")} · ${d.month.open_so_far} shop days`}
            />
          ) : (
            <Skeleton className="lg:col-span-6" />
          )}
          {!overheads.isError && (
            <div className="grid gap-3 lg:col-span-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] lg:gap-3.5">
              {p ? (
                <>
                  <PaceCard
                    pace={p}
                    isToday={isToday}
                    dayLabel={format(date, "d MMM")}
                    monthLabel={format(date, "MMM")}
                    daysInMonth={getDaysInMonth(date)}
                    today={date.getDate()}
                  />
                  <ComingUpCard rows={comingUp({ month: m, day })} />
                </>
              ) : (
                <>
                  <Skeleton />
                  <Skeleton />
                </>
              )}
            </div>
          )}
          {d ? (
            <>
              <HoursCard
                hours={d.hours}
                nowHour={isToday ? nowHour : null}
                usualLabel={`Usual ${weekday}`}
                compact={compact}
                isToday={isToday}
                dayLabel={label}
              />
              <DaysCard days={d.days} compact={compact} />
              <DishesCard
                sales={dishes}
                range={dishRange}
                onRange={setDishRange}
                isToday={isToday}
                dayLabel={label}
                rangeLabel={
                  dishRange === "week"
                    ? `${format(parseISO(dishFrom), "d MMM")} – ${format(date, "d MMM")}`
                    : label
                }
              />
              <div className="grid content-start gap-3 lg:col-span-3 lg:gap-3.5">
                <DeliveriesCard
                  delivery={d.delivery}
                  month={d.month}
                  isToday={isToday}
                  dayLabel={label}
                />
                <DiscountsCard
                  discounts={discounts}
                  isToday={isToday}
                  dayLabel={label}
                  monthName={format(date, "MMMM")}
                />
              </div>
            </>
          ) : (
            [0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="lg:col-span-3" />
            ))
          )}
        </div>
      )}
    </div>
  );
};

export default Dashboard;
