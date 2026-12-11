"use client";

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxSeparator,
  ComboboxStatus,
  ComboboxTrigger,
} from "@ui-sdk/react/combobox";
import { cn } from "cn";
import * as React from "react";

import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

type FacetedSelectedValue<Multiple extends boolean> = Multiple extends true
  ? string[]
  : string;

interface FacetedOption {
  label: string;
  value: string;
}

type FacetedItemSelect = (value: string) => void;

interface FacetedContextValue {
  values: string[];
  labels: Map<string, string>;
  multiple: boolean;
  trigger: HTMLButtonElement | null;
  setTrigger: (trigger: HTMLButtonElement | null) => void;
  itemSelects: Map<string, FacetedItemSelect>;
  announcement: string;
  inputLabel: string | undefined;
  setInputLabel: (label: string | undefined) => void;
  onItemPress: (value: string) => void;
  onContentKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => void;
}

const CLEAR_VALUE = "\u0000faceted-clear";

const FacetedContext = React.createContext<FacetedContextValue | null>(null);

function useFacetedContext(name: string) {
  const context = React.useContext(FacetedContext);
  if (!context) {
    throw new Error(`\`${name}\` must be used within \`Faceted\`.`);
  }
  return context;
}

function getSelectedValues(value: string | string[] | null | undefined) {
  if (Array.isArray(value)) return value;
  return value ? [value] : [];
}

function renderSlot(slot: string) {
  return (props: React.ComponentProps<"div">) => (
    <div {...props} data-slot={slot} />
  );
}

interface FacetedProps<Multiple extends boolean = false> {
  value?: FacetedSelectedValue<Multiple>;
  defaultValue?: FacetedSelectedValue<Multiple>;
  onValueChange?: (value: FacetedSelectedValue<Multiple> | undefined) => void;
  open?: boolean;
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  items?: FacetedOption[];
  multiple?: Multiple;
  children?: React.ReactNode;
}

function Faceted<Multiple extends boolean = false>({
  value,
  defaultValue,
  onValueChange,
  open,
  defaultOpen,
  onOpenChange,
  items,
  multiple = false as Multiple,
  children,
}: FacetedProps<Multiple>) {
  const [hasControlledValue, setHasControlledValue] = React.useState(
    value !== undefined,
  );
  if (value !== undefined && !hasControlledValue) setHasControlledValue(true);
  const isValueControlled = hasControlledValue || value !== undefined;
  const [uncontrolledValue, setUncontrolledValue] = React.useState<
    string | string[] | undefined
  >(defaultValue);
  const [query, setQuery] = React.useState("");
  const [trigger, setTrigger] = React.useState<HTMLButtonElement | null>(null);
  const [itemSelects] = React.useState(
    () => new Map<string, FacetedItemSelect>(),
  );
  const [announcement, setAnnouncement] = React.useState("");
  const [inputLabel, setInputLabel] = React.useState<string>();
  const highlightedRef = React.useRef<string | null>(null);

  const values = getSelectedValues(
    isValueControlled ? value : uncontrolledValue,
  );
  const labels = new Map(items?.map((item) => [item.value, item.label]));

  function commitValues(nextValues: string[]) {
    const next = multiple ? nextValues : nextValues[0];
    onValueChange?.(next as FacetedSelectedValue<Multiple> | undefined);
    if (!isValueControlled) setUncontrolledValue(next);
  }

  function onComboboxValueChange(next: string | string[] | null) {
    const nextValues = getSelectedValues(next);
    if (nextValues.includes(CLEAR_VALUE)) {
      itemSelects.get(CLEAR_VALUE)?.(CLEAR_VALUE);
      commitValues([]);
      return;
    }

    const [changed, ...rest] = [
      ...nextValues.filter((item) => !values.includes(item)),
      ...values.filter((item) => !nextValues.includes(item)),
    ];
    const itemSelect =
      changed !== undefined && rest.length === 0
        ? itemSelects.get(changed)
        : undefined;

    if (changed !== undefined && itemSelect) {
      itemSelect(changed);
      return;
    }
    commitValues(nextValues);
    if (multiple && changed !== undefined && rest.length === 0) {
      setAnnouncement(
        `${labels.get(changed) ?? changed} ${nextValues.includes(changed) ? "selected" : "not selected"}`,
      );
    }
  }

  function onItemPress(itemValue: string) {
    if (!multiple && values[0] === itemValue) commitValues([]);
  }

  function onContentKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "Enter" || highlightedRef.current === null) return;
    onItemPress(highlightedRef.current);
  }

  const comboboxProps = {
    itemToLabel: (item: string) => labels.get(item) ?? item,
    query,
    onQueryChange: setQuery,
    autoHighlight: "always" as const,
    onHighlight: (highlighted: string | null) => {
      highlightedRef.current = highlighted;
    },
    open,
    defaultOpen,
    onOpenChange: (nextOpen: boolean) => {
      if (nextOpen) setQuery("");
      setAnnouncement("");
      onOpenChange?.(nextOpen);
    },
    onOpenChangeComplete: (nextOpen: boolean) => {
      if (!nextOpen) trigger?.focus();
    },
  };

  return (
    <FacetedContext
      value={{
        values,
        labels,
        multiple,
        trigger,
        setTrigger,
        itemSelects,
        announcement,
        inputLabel,
        setInputLabel,
        onItemPress,
        onContentKeyDown,
      }}
    >
      {multiple ? (
        <Combobox
          multiple
          value={values}
          onValueChange={onComboboxValueChange}
          {...comboboxProps}
        >
          {children}
        </Combobox>
      ) : (
        <Combobox
          value={values[0] ?? null}
          onValueChange={onComboboxValueChange}
          {...comboboxProps}
        >
          {children}
        </Combobox>
      )}
    </FacetedContext>
  );
}

function FacetedTrigger({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxTrigger>) {
  const { setTrigger } = useFacetedContext("FacetedTrigger");

  return (
    <ComboboxTrigger
      ref={setTrigger}
      className={cn(
        "justify-between text-left has-[>[data-slot=faceted-value]]:transition-[color,background-color,border-color,box-shadow] has-[>[data-slot=faceted-value]>[data-slot=faceted-badge-list]]:pl-1",
        className,
      )}
      {...props}
    />
  );
}

interface FacetedValueProps {
  placeholder?: React.ReactNode;
  children?: React.ReactNode | ((selected: FacetedOption[]) => React.ReactNode);
}

function FacetedValue({
  placeholder = "Select options...",
  children,
}: FacetedValueProps) {
  const { values, labels, multiple } = useFacetedContext("FacetedValue");
  const selectedItems = values.map((value) => ({
    value,
    label: labels.get(value) ?? value,
  }));

  if (typeof children === "function") return children(selectedItems);
  if (children != null) return children;

  const selected = multiple && values.length > 2 ? [] : selectedItems;
  const [item] = selected;

  return (
    <span
      data-slot="faceted-value"
      className={cn(
        "flex w-full min-w-0 items-center gap-1",
        values.length === 0 && "text-muted-foreground",
      )}
    >
      {multiple && values.length > 0 ? (
        <FacetedBadgeList className="min-w-0 flex-nowrap">
          {values.length > 2 ? (
            <FacetedBadge>
              <bdi>{values.length} selected</bdi>
            </FacetedBadge>
          ) : (
            selected.map((selectedItem) => (
              <FacetedBadge key={selectedItem.value}>
                <bdi className="truncate">{selectedItem.label}</bdi>
              </FacetedBadge>
            ))
          )}
        </FacetedBadgeList>
      ) : (
        <bdi className="truncate">{item ? item.label : placeholder}</bdi>
      )}
      <IconPlaceholder
        lucide="ChevronDown"
        tabler="IconChevronDown"
        hugeicons="ArrowDown01Icon"
        phosphor="CaretDownIcon"
        remixicon="RiArrowDownSLine"
        className="ml-auto size-4 shrink-0 text-muted-foreground"
      />
    </span>
  );
}

function FacetedBadgeList({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="faceted-badge-list"
      className={cn(
        "flex w-max max-w-full flex-wrap items-center gap-1",
        className,
      )}
      {...props}
    />
  );
}

function FacetedBadge({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="faceted-badge"
      className={cn(
        "flex h-[calc(--spacing(5.25))] w-fit max-w-full min-w-0 items-center justify-center gap-1 rounded-sm bg-input/60 px-1.5 text-xs font-medium whitespace-nowrap text-foreground [&_svg]:pointer-events-none [&_svg]:size-3 [&_svg]:shrink-0",
        className,
      )}
      {...props}
    />
  );
}

function FacetedContent({
  className,
  align = "start",
  sideOffset = 4,
  onKeyDown,
  children,
  "aria-label": ariaLabel,
  ...props
}: Omit<React.ComponentProps<typeof ComboboxContent>, "children"> & {
  children?: React.ReactNode;
}) {
  const { trigger, announcement, inputLabel, onContentKeyDown } =
    useFacetedContext("FacetedContent");

  return (
    <ComboboxContent
      anchor={trigger}
      align={align}
      sideOffset={sideOffset}
      render={(contentProps) => (
        <div
          {...contentProps}
          role="dialog"
          aria-label={ariaLabel ?? inputLabel}
          data-slot="faceted-content"
        />
      )}
      className={cn(
        "cn-menu-target cn-menu-translucent z-50 flex w-50 origin-(--transform-origin) flex-col overflow-hidden rounded-xl border-0 bg-popover p-0.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden transition-[opacity,scale] duration-100 [--list-height:var(--available-height)] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        onContentKeyDown(event);
      }}
      {...props}
    >
      {children}
      <span aria-live="polite" className="sr-only">
        {announcement}
      </span>
    </ComboboxContent>
  );
}

interface FacetedInputProps extends React.ComponentProps<typeof ComboboxInput> {
  variant?: "default" | "line";
}

function FacetedInput({
  variant = "default",
  className,
  ...props
}: FacetedInputProps) {
  const { setInputLabel } = useFacetedContext("FacetedInput");
  const isLine = variant === "line";
  const label = props["aria-label"] ?? props.placeholder;

  React.useLayoutEffect(() => {
    setInputLabel(label);
    return () => setInputLabel(undefined);
  }, [setInputLabel, label]);

  return (
    <div
      data-slot="faceted-input-wrapper"
      data-variant={isLine ? "line" : undefined}
      className={
        isLine
          ? "-mx-0.5 -mt-0.5 mb-0.5 flex h-9 items-center gap-2 border-b px-3.5"
          : "p-1 pb-0"
      }
    >
      <div
        className={cn(
          "flex size-full min-w-0 items-center",
          !isLine &&
            "h-8 gap-1.5 rounded-lg border border-input/30 bg-input/30 ps-2",
          isLine && "gap-2",
        )}
      >
        <IconPlaceholder
          lucide="SearchIcon"
          tabler="IconSearch"
          hugeicons="Search01Icon"
          phosphor="MagnifyingGlassIcon"
          remixicon="RiSearchLine"
          className={cn(
            "size-4 shrink-0",
            isLine ? "text-muted-foreground" : "opacity-50",
          )}
        />
        <ComboboxInput
          autoFocus
          aria-label={label}
          render={(inputProps) => (
            <input {...inputProps} data-slot="faceted-input" />
          )}
          className={cn(
            "h-full w-full min-w-0 bg-transparent text-sm outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
      </div>
    </div>
  );
}

function FacetedList({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxList>) {
  return (
    <ComboboxList
      render={renderSlot("faceted-list")}
      className={cn(
        "no-scrollbar max-h-[min(--spacing(72),var(--list-height))] scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
        className,
      )}
      {...props}
    />
  );
}

function FacetedEmpty({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxEmpty>) {
  return (
    <ComboboxEmpty
      render={renderSlot("faceted-empty")}
      className={cn("py-6 text-center text-sm not-data-empty:py-0", className)}
      {...props}
    />
  );
}

function FacetedLoading({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxStatus>) {
  return (
    <ComboboxStatus
      render={renderSlot("faceted-loading")}
      className={cn(
        "py-6 text-center text-sm text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function FacetedGroup({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxGroup>) {
  return (
    <ComboboxGroup
      render={renderSlot("faceted-group")}
      className={cn("overflow-hidden p-1 text-foreground", className)}
      {...props}
    />
  );
}

const facetedItemClassName =
  "group/faceted-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-muted data-highlighted:text-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-highlighted:*:[svg]:text-foreground";

interface FacetedItemProps extends Omit<
  React.ComponentProps<typeof ComboboxItem<string>>,
  "value" | "onSelect"
> {
  value: string;
  onSelect?: (value: string) => void;
}

function FacetedItem({
  value,
  label,
  keywords,
  onSelect,
  onClick,
  className,
  ...props
}: FacetedItemProps) {
  const { labels, itemSelects, onItemPress } = useFacetedContext("FacetedItem");

  React.useLayoutEffect(() => {
    if (!onSelect) return;
    itemSelects.set(value, onSelect);
    return () => {
      itemSelects.delete(value);
    };
  }, [itemSelects, value, onSelect]);

  return (
    <ComboboxItem
      value={value}
      label={label ?? labels.get(value)}
      keywords={[value, ...(keywords ?? [])]}
      render={renderSlot("faceted-item")}
      className={cn(facetedItemClassName, className)}
      onClick={(event) => {
        onClick?.(event);
        onItemPress(value);
      }}
      {...props}
    />
  );
}

function FacetedItemIndicator({
  className,
  children,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="faceted-item-indicator"
      className={cn(
        "ml-auto grid place-items-center *:col-start-1 *:row-start-1",
        className,
      )}
      {...props}
    >
      {children != null && (
        <span className="font-mono text-xs group-data-[selected]/faceted-item:invisible">
          <span className="sr-only">, </span>
          {children}
        </span>
      )}
      <IconPlaceholder
        lucide="Check"
        tabler="IconCheck"
        hugeicons="Tick02Icon"
        phosphor="CheckIcon"
        remixicon="RiCheckLine"
        className="invisible group-data-[selected]/faceted-item:visible"
      />
    </span>
  );
}

function FacetedClear({
  className,
  children = "Clear",
  onSelect,
  ...props
}: Omit<FacetedItemProps, "value">) {
  const { values, itemSelects } = useFacetedContext("FacetedClear");

  React.useLayoutEffect(() => {
    if (!onSelect) return;
    itemSelects.set(CLEAR_VALUE, onSelect);
    return () => {
      itemSelects.delete(CLEAR_VALUE);
    };
  }, [itemSelects, onSelect]);

  if (values.length === 0) return null;

  return (
    <>
      <FacetedSeparator />
      <FacetedGroup>
        <ComboboxItem
          value={CLEAR_VALUE}
          label={typeof children === "string" ? children : "Clear"}
          render={renderSlot("faceted-clear")}
          className={cn(
            facetedItemClassName,
            "justify-center text-center",
            className,
          )}
          {...props}
        >
          {children}
        </ComboboxItem>
      </FacetedGroup>
    </>
  );
}

function FacetedSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ComboboxSeparator>) {
  return (
    <ComboboxSeparator
      aria-hidden="true"
      render={renderSlot("faceted-separator")}
      className={cn("mx-0 my-0.5 h-px w-full bg-border", className)}
      {...props}
    />
  );
}

export {
  Faceted,
  FacetedBadge,
  FacetedBadgeList,
  FacetedClear,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedLoading,
  FacetedSeparator,
  FacetedTrigger,
  FacetedValue,
};
