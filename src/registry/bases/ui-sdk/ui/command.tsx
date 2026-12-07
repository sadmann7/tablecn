"use client";

import {
  CommandEmpty as CommandEmptyPrimitive,
  CommandGroupLabel as CommandGroupLabelPrimitive,
  CommandGroup as CommandGroupPrimitive,
  CommandInput as CommandInputPrimitive,
  CommandItem as CommandItemPrimitive,
  CommandList as CommandListPrimitive,
  Command as CommandPrimitive,
  CommandSeparator as CommandSeparatorPrimitive,
  createCommandController,
} from "@ui-sdk/react/command";
import { cn } from "cn";
import { CheckIcon, SearchIcon } from "lucide-react";
import * as React from "react";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/registry/bases/ui-sdk/ui/dialog";
import {
  InputGroup,
  InputGroupAddon,
} from "@/registry/bases/ui-sdk/ui/input-group";

interface CommandInputContextValue {
  setInputValue: (value: string | undefined) => void;
  setOnInputValueChange: (
    onValueChange: ((value: string) => void) | undefined,
  ) => void;
}

const CommandInputContext =
  React.createContext<CommandInputContextValue | null>(null);

interface CommandProps extends React.ComponentProps<typeof CommandPrimitive> {
  shouldFilter?: boolean;
}

function Command({
  className,
  shouldFilter,
  filter,
  loop = false,
  query: queryProp,
  defaultQuery = "",
  onQueryChange,
  controller: controllerProp,
  onKeyDown,
  ...props
}: CommandProps) {
  const [inputValue, setInputValue] = React.useState<string>();
  const [uncontrolledQuery, setUncontrolledQuery] =
    React.useState(defaultQuery);
  const onInputValueChangeRef =
    React.useRef<(value: string) => void>(undefined);

  function setOnInputValueChange(
    onValueChange: ((value: string) => void) | undefined,
  ) {
    onInputValueChangeRef.current = onValueChange;
  }
  const [ownController] = React.useState(createCommandController);
  const controller = controllerProp ?? ownController;

  function onRootKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.target !== event.currentTarget) return;

    if (event.key === "Enter") {
      event.preventDefault();
      controller.run();
      return;
    }

    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>(
        "[role=option][data-value]",
      ),
    ).filter(
      (item) =>
        !item.closest("[hidden]") &&
        item.getAttribute("aria-disabled") !== "true",
    );
    const index = items.findIndex(
      (item) => item.dataset.value === controller.getValue(),
    );
    const nextIndex = getNextIndex(event.key, index, items.length, loop);
    const nextValue =
      nextIndex === undefined ? undefined : items[nextIndex]?.dataset.value;
    if (nextValue === undefined) return;

    event.preventDefault();
    controller.setValue(nextValue);
  }

  return (
    <CommandInputContext value={{ setInputValue, setOnInputValueChange }}>
      <CommandPrimitive
        data-slot="command"
        className={cn(
          "flex size-full flex-col overflow-hidden rounded-xl! bg-popover p-1 text-popover-foreground",
          className,
        )}
        filter={shouldFilter === false ? false : filter}
        loop={loop}
        query={inputValue ?? queryProp ?? uncontrolledQuery}
        onQueryChange={(query, details) => {
          setUncontrolledQuery(query);
          onInputValueChangeRef.current?.(query);
          onQueryChange?.(query, details);
        }}
        controller={controller}
        onKeyDown={onRootKeyDown}
        {...props}
      />
    </CommandInputContext>
  );
}

function getNextIndex(
  key: string,
  index: number,
  count: number,
  loop: boolean,
) {
  if (count === 0) return undefined;
  const last = count - 1;

  switch (key) {
    case "ArrowDown":
      if (index < last) return index + 1;
      return loop || index === -1 ? 0 : last;
    case "ArrowUp":
      if (index > 0) return index - 1;
      return loop || index === -1 ? last : 0;
    case "Home":
      return 0;
    case "End":
      return last;
    default:
      return undefined;
  }
}

function CommandDialog({
  title = "Command Palette",
  description = "Search for a command to run...",
  children,
  className,
  showCloseButton = false,
  ...props
}: Omit<React.ComponentProps<typeof Dialog>, "children"> & {
  title?: string;
  description?: string;
  className?: string;
  showCloseButton?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog {...props}>
      <DialogHeader className="sr-only">
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      <DialogContent
        className={cn(
          "top-1/3 translate-y-0 overflow-hidden rounded-xl! p-0",
          className,
        )}
        showCloseButton={showCloseButton}
      >
        {children}
      </DialogContent>
    </Dialog>
  );
}

interface CommandInputProps extends Omit<
  React.ComponentProps<typeof CommandInputPrimitive>,
  "value" | "defaultValue"
> {
  value?: string;
  onValueChange?: (value: string) => void;
}

function CommandInput({
  className,
  value,
  onValueChange,
  ...props
}: CommandInputProps) {
  const context = React.useContext(CommandInputContext);
  const setInputValue = context?.setInputValue;
  const setOnInputValueChange = context?.setOnInputValueChange;

  React.useLayoutEffect(() => {
    setInputValue?.(value);
    return () => setInputValue?.(undefined);
  }, [setInputValue, value]);

  React.useLayoutEffect(() => {
    setOnInputValueChange?.(onValueChange);
    return () => setOnInputValueChange?.(undefined);
  }, [setOnInputValueChange, onValueChange]);

  return (
    <div data-slot="command-input-wrapper" className="p-1 pb-0">
      <InputGroup className="h-8! rounded-lg! border-input/30 bg-input/30 shadow-none! *:data-[slot=input-group-addon]:ps-2!">
        <CommandInputPrimitive
          aria-label={props["aria-labelledby"] ? undefined : props.placeholder}
          data-slot="command-input"
          className={cn(
            "w-full text-sm outline-hidden disabled:cursor-not-allowed disabled:opacity-50",
            className,
          )}
          {...props}
        />
        <InputGroupAddon>
          <SearchIcon className="size-4 shrink-0 opacity-50" />
        </InputGroupAddon>
      </InputGroup>
    </div>
  );
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandListPrimitive>) {
  return (
    <CommandListPrimitive
      data-slot="command-list"
      className={cn(
        "no-scrollbar max-h-72 scroll-py-1 overflow-x-hidden overflow-y-auto outline-none",
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandEmptyPrimitive>) {
  return (
    <CommandEmptyPrimitive
      data-slot="command-empty"
      className={cn("py-6 text-center text-sm not-data-empty:py-0", className)}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  heading,
  children,
  ...props
}: Omit<React.ComponentProps<typeof CommandGroupPrimitive>, "children"> & {
  heading?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <CommandGroupPrimitive
      data-slot="command-group"
      className={cn("overflow-hidden p-1 text-foreground", className)}
      {...props}
    >
      {heading != null && (
        <CommandGroupLabelPrimitive className="px-2 py-1.5 text-xs font-medium text-muted-foreground">
          {heading}
        </CommandGroupLabelPrimitive>
      )}
      {children}
    </CommandGroupPrimitive>
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandSeparatorPrimitive>) {
  return (
    <CommandSeparatorPrimitive
      data-slot="command-separator"
      className={cn("-mx-1 h-px bg-border", className)}
      {...props}
    />
  );
}

interface CommandItemProps extends Omit<
  React.ComponentProps<typeof CommandItemPrimitive>,
  "onSelect" | "children"
> {
  onSelect?: (value: string) => void;
  children?: React.ReactNode;
}

function CommandItem({
  className,
  children,
  value,
  keywords,
  onSelect,
  ...props
}: CommandItemProps) {
  return (
    <CommandItemPrimitive
      data-slot="command-item"
      data-value={value}
      value={value}
      keywords={value ? [value, ...(keywords ?? [])] : keywords}
      onSelect={onSelect ? () => onSelect(value ?? "") : undefined}
      className={cn(
        "group/command-item relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none in-data-[slot=dialog-content]:rounded-lg! data-highlighted:bg-muted data-highlighted:text-foreground data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-highlighted:*:[svg]:text-foreground",
        className,
      )}
      {...props}
    >
      {children}
      <CheckIcon className="ms-auto opacity-0 group-has-data-[slot=command-shortcut]/command-item:hidden group-data-[checked=true]/command-item:opacity-100" />
    </CommandItemPrimitive>
  );
}

function CommandShortcut({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="command-shortcut"
      className={cn(
        "ms-auto text-xs tracking-widest text-muted-foreground group-data-highlighted/command-item:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Command,
  CommandDialog,
  CommandInput,
  CommandList,
  CommandEmpty,
  CommandGroup,
  CommandItem,
  CommandShortcut,
  CommandSeparator,
};
