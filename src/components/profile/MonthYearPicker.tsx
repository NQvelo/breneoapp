import { useMemo, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { CalendarDays } from "@/components/icons";
import { GlassCloseButton } from "@/components/ui/glass-close-button";
import { cn } from "@/lib/utils";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useMobile } from "@/hooks/use-mobile";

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
  const isMobile = useMobile();
  const selectedDate = useMemo(() => parseDateValue(value), [value]);
  const [open, setOpen] = useState(false);

  const displayValue = value ? formatDateLabel(value) : placeholder;

  const triggerButton = (
    <button
      type="button"
      disabled={disabled}
      onClick={isMobile ? () => setOpen(true) : undefined}
      className={cn(
        "flex h-[3.2rem] w-full items-center justify-between rounded-md border border-input bg-input px-3 py-2 text-left text-base md:text-sm",
        "focus:outline-none focus:ring-0 disabled:cursor-not-allowed disabled:opacity-50",
        !value && "text-muted-foreground",
      )}
    >
      <span className="truncate">{displayValue}</span>
      <CalendarDays className="h-4 w-4 shrink-0 opacity-60" />
    </button>
  );

  const calendarNode = (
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
      className={isMobile ? "w-full max-w-[340px] border-0 shadow-none" : "shadow-xl"}
    />
  );

  if (isMobile) {
    return (
      <>
        {triggerButton}
        <DialogPrimitive.Root
          open={open}
          onOpenChange={(nextOpen) => {
            if (disabled) return;
            setOpen(nextOpen);
          }}
        >
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
            <DialogPrimitive.Content
              aria-describedby={undefined}
              className="fixed inset-x-0 bottom-0 z-[121] flex flex-col items-center rounded-t-[32px] bg-white px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-4 shadow-xl outline-none dark:bg-[#1e1e1e] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom"
            >
              <div className="mb-3 flex w-full max-w-[340px] items-center justify-between px-1">
                <DialogPrimitive.Title className="text-base font-semibold text-foreground">
                  {placeholder}
                </DialogPrimitive.Title>
                <DialogPrimitive.Close asChild>
                  <GlassCloseButton className="!h-9 !w-9" />
                </DialogPrimitive.Close>
              </div>
              {calendarNode}
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </>
    );
  }

  return (
    <Popover
      modal
      open={open}
      onOpenChange={(nextOpen) => {
        if (disabled) return;
        setOpen(nextOpen);
      }}
    >
      <PopoverTrigger asChild>{triggerButton}</PopoverTrigger>
      <PopoverContent
        align="start"
        className="z-[120] w-auto border-0 bg-transparent p-0 shadow-none pointer-events-auto"
      >
        {calendarNode}
      </PopoverContent>
    </Popover>
  );
}
