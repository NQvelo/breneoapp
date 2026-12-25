import { useMemo, useState } from "react";
import { CalendarDays } from "@/components/icons";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function parseDateValue(value: string): Date | undefined {
  const fullMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(value.trim());
  if (fullMatch) {
    const year = Number(fullMatch[1]);
    const monthIndex = Number(fullMatch[2]) - 1;
    const day = Number(fullMatch[3]);
    if (
      Number.isFinite(year) &&
      monthIndex >= 0 &&
      monthIndex <= 11 &&
      day >= 1 &&
      day <= 31
    ) {
      return new Date(year, monthIndex, day);
    }
  }
  const monthMatch = /^(\d{4})-(\d{2})$/.exec(value.trim());
  if (!monthMatch) return undefined;
  const year = Number(monthMatch[1]);
  const monthIndex = Number(monthMatch[2]) - 1;
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11) {
    return undefined;
  }
  return new Date(year, monthIndex, 1);
}

function toDateValue(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatDateLabel(value: string): string {
  const date = parseDateValue(value);
  if (!date) return value;
  return `${MONTH_LABELS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

type MonthYearPickerProps = {
  value: string;
  onChange: (nextValue: string) => void;
  disabled?: boolean;
  placeholder?: string;
};

export function MonthYearPicker({
  value,
  onChange,
  disabled = false,
  placeholder = "Select date",
}: MonthYearPickerProps) {
  const selectedDate = useMemo(() => parseDateValue(value), [value]);
  const [open, setOpen] = useState(false);

  const displayValue = value ? formatDateLabel(value) : placeholder;

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (disabled) return;
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          className={cn(
            "flex h-[3.2rem] w-full items-center justify-between rounded-md border border-input bg-input px-3 py-2 text-left text-base md:text-sm",
            "focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50",
            !value && "text-muted-foreground",
          )}
        >
          <span className="truncate">{displayValue}</span>
          <CalendarDays className="h-4 w-4 shrink-0 opacity-60" />
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[120] w-auto border-0 bg-transparent p-0 shadow-none pointer-events-auto"
      >
        <Calendar
          mode="single"
          selected={selectedDate}
          defaultMonth={selectedDate ?? new Date()}
          onSelect={(date) => {
            if (date) {
              onChange(toDateValue(date));
            }
            setOpen(false);
          }}
          className="shadow-xl"
        />
      </PopoverContent>
    </Popover>
  );
}
