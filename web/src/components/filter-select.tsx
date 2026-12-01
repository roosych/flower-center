"use client";

import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** A compact filter in a list toolbar: its options, the label of the current one in the trigger. */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
  className,
}: {
  /** Names the filter for screen readers. */
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(next) => next !== null && onChange(String(next))}>
      <SelectTrigger className={cn("w-44 bg-card", className)} aria-label={label}>
        <SelectValue>{(current: string) => options.find((option) => option.value === current)?.label ?? current}</SelectValue>
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {options.map((option) => (
            <SelectItem key={option.value} value={option.value}>
              {option.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}
