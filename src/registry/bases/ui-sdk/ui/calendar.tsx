"use client";

import {
  CalendarDay as CalendarDayPrimitive,
  CalendarGrid,
  CalendarHeading,
  CalendarMonthSelect,
  CalendarNext,
  CalendarPrevious,
  Calendar as CalendarPrimitive,
  type CalendarValue,
  CalendarWeekday,
  CalendarWeekdays,
  CalendarWeeks,
  CalendarYearSelect,
  createCalendarController,
} from "@ui-sdk/react/calendar";
import { cn } from "cn";
import {
  ChevronDownIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
} from "lucide-react";
import * as React from "react";

import { type Button, buttonVariants } from "@/registry/bases/ui-sdk/ui/button";

interface DateRange {
  from: Date | undefined;
  to?: Date | undefined;
}

type CalendarSelection =
  | {
      mode?: "single";
      selected?: Date;
      onSelect?: (date: Date | undefined) => void;
    }
  | {
      mode: "multiple";
      selected?: Date[];
      onSelect?: (dates: Date[] | undefined) => void;
    }
  | {
      mode: "range";
      selected?: DateRange;
      onSelect?: (range: DateRange | undefined) => void;
    };

type CalendarProps = Omit<
  React.ComponentProps<typeof CalendarPrimitive>,
  | "mode"
  | "value"
  | "defaultValue"
  | "onValueChange"
  | "month"
  | "defaultMonth"
  | "onMonthChange"
  | "min"
  | "max"
  | "today"
  | "months"
  | "onSelect"
  | "children"
> &
  CalendarSelection & {
    month?: Date;
    defaultMonth?: Date;
    onMonthChange?: (month: Date) => void;
    min?: Date;
    max?: Date;
    today?: Date;
    numberOfMonths?: number;
    required?: boolean;
    autoFocus?: boolean;
    captionLayout?: "label" | "dropdown";
    buttonVariant?: React.ComponentProps<typeof Button>["variant"];
  };

function Calendar({
  className,
  mode = "single",
  selected,
  onSelect,
  month,
  defaultMonth,
  onMonthChange,
  min,
  max,
  today,
  numberOfMonths = 1,
  required = false,
  autoFocus = false,
  showOutsideDays = true,
  captionLayout = "label",
  buttonVariant = "ghost",
  weekdayFormat = "two-letter",
  monthFormat = captionLayout === "dropdown" ? "short" : undefined,
  controller: controllerProp,
  onAnchorChange,
  ...props
}: CalendarProps) {
  const [uncontrolledValue, setUncontrolledValue] =
    React.useState<CalendarValue>(null);
  const [ownController] = React.useState(createCalendarController);
  const controller = controllerProp ?? ownController;

  React.useEffect(() => {
    if (!autoFocus) return;
    const frame = requestAnimationFrame(() => controller.focus());
    return () => cancelAnimationFrame(frame);
  }, [autoFocus, controller]);

  function onRangeStart(
    anchor: string | null,
    details: Parameters<NonNullable<typeof onAnchorChange>>[1],
  ) {
    onAnchorChange?.(anchor, details);
    if (mode !== "range" || anchor === null || details.canceled) return;
    const date = fromISODate(anchor);
    (onSelect as (range: DateRange | undefined) => void)?.({
      from: date,
      to: date,
    });
  }

  function onValueChange(value: CalendarValue) {
    setUncontrolledValue(value);
    if (mode === "range") {
      const [from, to] = Array.isArray(value) ? value : [];
      (onSelect as (range: DateRange | undefined) => void)?.(
        from
          ? { from: fromISODate(from), to: to ? fromISODate(to) : undefined }
          : undefined,
      );
    } else if (mode === "multiple") {
      (onSelect as (dates: Date[] | undefined) => void)?.(
        Array.isArray(value) ? value.map(fromISODate) : undefined,
      );
    } else {
      (onSelect as (date: Date | undefined) => void)?.(
        typeof value === "string" ? fromISODate(value) : undefined,
      );
    }
  }

  return (
    <CalendarPrimitive
      data-slot="calendar"
      mode={mode}
      value={
        selected === undefined
          ? uncontrolledValue
          : toCalendarValue(mode, selected)
      }
      onValueChange={onValueChange}
      onAnchorChange={onRangeStart}
      month={month && getIsValidDate(month) ? toISOMonth(month) : undefined}
      defaultMonth={
        defaultMonth && getIsValidDate(defaultMonth)
          ? toISOMonth(defaultMonth)
          : undefined
      }
      onMonthChange={
        onMonthChange
          ? (nextMonth) => onMonthChange(fromISODate(`${nextMonth}-01`))
          : undefined
      }
      min={min ? toISODate(min) : undefined}
      max={max ? toISODate(max) : undefined}
      today={today ? toISODate(today) : undefined}
      months={numberOfMonths}
      deselectable={!required}
      showOutsideDays={showOutsideDays}
      weekdayFormat={weekdayFormat}
      monthFormat={monthFormat}
      controller={controller}
      className={cn(
        "group/calendar w-fit bg-background p-2 [--cell-radius:var(--radius-md)] [--cell-size:--spacing(7)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
        className,
      )}
      {...props}
    >
      <div className="relative flex flex-col gap-4 md:flex-row">
        <div className="absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1">
          <CalendarPrevious
            className={cn(
              buttonVariants({ variant: buttonVariant }),
              "z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50",
            )}
          >
            <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          </CalendarPrevious>
          <CalendarNext
            className={cn(
              buttonVariants({ variant: buttonVariant }),
              "z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50",
            )}
          >
            <ChevronRightIcon className="size-4 rtl:rotate-180" />
          </CalendarNext>
        </div>
        {Array.from({ length: numberOfMonths }, (_, offset) => (
          <CalendarMonth
            key={offset}
            offset={offset}
            numberOfMonths={numberOfMonths}
            captionLayout={captionLayout}
          />
        ))}
      </div>
    </CalendarPrimitive>
  );
}

function CalendarMonth({
  offset,
  numberOfMonths,
  captionLayout,
}: {
  offset: number;
  numberOfMonths: number;
  captionLayout: "label" | "dropdown";
}) {
  return (
    <CalendarGrid offset={offset} className="w-full border-collapse">
      {(grid) => (
        <>
          <caption className="mb-4">
            <div className="flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)">
              {captionLayout === "dropdown" && offset === 0 ? (
                <span className="flex h-(--cell-size) w-full items-center justify-center gap-1.5 text-sm font-medium">
                  <CalendarDropdown kind="month" />
                  <CalendarDropdown kind="year" />
                </span>
              ) : offset === 0 ? (
                <CalendarHeading
                  className={cn(
                    "text-sm font-medium select-none",
                    numberOfMonths > 1 && "sr-only",
                  )}
                />
              ) : null}
              {numberOfMonths > 1 && captionLayout === "label" && (
                <span
                  aria-hidden="true"
                  className="text-sm font-medium select-none"
                >
                  {grid.label}
                </span>
              )}
            </div>
          </caption>
          <CalendarWeekdays className="[&>tr]:flex">
            {(index) => (
              <CalendarWeekday
                index={index}
                className="flex-1 rounded-(--cell-radius) text-[0.8rem] font-normal text-muted-foreground select-none"
              />
            )}
          </CalendarWeekdays>
          <CalendarWeeks className="[&>tr]:mt-2 [&>tr]:flex [&>tr]:w-full [&>tr>td]:flex-1">
            {(cell) => <CalendarDayButton value={cell.date} />}
          </CalendarWeeks>
        </>
      )}
    </CalendarGrid>
  );
}

function CalendarDropdown({ kind }: { kind: "month" | "year" }) {
  const Select = kind === "month" ? CalendarMonthSelect : CalendarYearSelect;

  return (
    <Select
      aria-label={kind === "month" ? "Month" : "Year"}
      className="absolute inset-0 bg-popover opacity-0"
      render={(props, state) => (
        <span className="relative rounded-(--cell-radius)">
          <select {...props} />
          <span
            aria-hidden="true"
            className="flex items-center gap-1 rounded-(--cell-radius) text-sm font-medium select-none [&>svg]:size-3.5 [&>svg]:text-muted-foreground"
          >
            {state.options.find((option) => option.value === state.value)
              ?.label ?? state.value}
            <ChevronDownIcon className="size-4" />
          </span>
        </span>
      )}
    />
  );
}

function CalendarDayButton({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CalendarDayPrimitive>) {
  return (
    <CalendarDayPrimitive
      className={cn(
        "group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center outline-none select-none",
        "[&:first-child[data-selected]>span]:rounded-s-(--cell-radius) [&:last-child[data-selected]>span]:rounded-e-(--cell-radius)",
        "data-today:rounded-(--cell-radius) data-today:bg-muted data-today:text-foreground data-today:data-[selected]:rounded-none",
        "data-range-start:isolate data-range-start:z-0 data-range-start:rounded-s-(--cell-radius) data-range-start:bg-muted data-range-start:after:absolute data-range-start:after:inset-y-0 data-range-start:after:end-0 data-range-start:after:w-4 data-range-start:after:bg-muted",
        "data-range-middle:rounded-none",
        "data-range-end:isolate data-range-end:z-0 data-range-end:rounded-e-(--cell-radius) data-range-end:bg-muted data-range-end:after:absolute data-range-end:after:inset-y-0 data-range-end:after:start-0 data-range-end:after:w-4 data-range-end:after:bg-muted",
        "data-outside:text-muted-foreground",
        "data-disabled:text-muted-foreground data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => {
        const isMiddle = state.inRange && !state.rangeStart && !state.rangeEnd;

        return (
          <span
            data-selected-single={
              state.selected &&
              !state.rangeStart &&
              !state.rangeEnd &&
              !state.inRange
            }
            data-range-start={state.rangeStart}
            data-range-end={state.rangeEnd}
            data-range-middle={isMiddle}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-focus-visible/day:relative group-focus-visible/day:z-10 group-focus-visible/day:border-ring group-focus-visible/day:ring-[3px] group-focus-visible/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-e-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-muted data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-s-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-foreground [&>span]:text-xs [&>span]:opacity-70",
            )}
          >
            {typeof children === "function"
              ? children(state)
              : (children ?? state.label)}
          </span>
        );
      }}
    </CalendarDayPrimitive>
  );
}

function toCalendarValue(
  mode: "single" | "multiple" | "range",
  selected: Date | Date[] | DateRange,
): CalendarValue {
  if (mode === "range") {
    if (selected instanceof Date || Array.isArray(selected)) return null;
    const from = selected.from ?? selected.to;
    const to = selected.to ?? selected.from;
    return from && to && getIsValidDate(from) && getIsValidDate(to)
      ? [toISODate(from), toISODate(to)]
      : null;
  }
  if (mode === "multiple") {
    return Array.isArray(selected)
      ? selected.filter(getIsValidDate).map(toISODate)
      : [];
  }
  return selected instanceof Date && getIsValidDate(selected)
    ? toISODate(selected)
    : null;
}

function getIsValidDate(date: Date) {
  return !Number.isNaN(date.getTime());
}

function toISODate(date: Date) {
  return `${toISOMonth(date)}-${String(date.getDate()).padStart(2, "0")}`;
}

function toISOMonth(date: Date) {
  return `${String(date.getFullYear()).padStart(4, "0")}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function fromISODate(value: string) {
  const [year = 0, month = 1, day = 1] = value.split("-").map(Number);
  const date = new Date(year, month - 1, day);
  date.setFullYear(year);
  return date;
}

export { Calendar, CalendarDayButton, type DateRange };
