"use client";

import * as PopoverPrimitive from "@ui-sdk/react/popover";
import { cn } from "cn";
import * as React from "react";

type FocusTarget<T> =
  | T
  | boolean
  | React.RefObject<HTMLElement | null>
  | (() => HTMLElement | boolean | null | undefined | void);

type SideOffset =
  | number
  | ((data: { anchor: { width: number; height: number } }) => number);

const PopoverAnchorContext =
  React.createContext<React.RefObject<HTMLElement | null> | null>(null);

function getActiveElement() {
  const element = document.activeElement;
  return element instanceof HTMLElement ? element : null;
}

function toFocusTarget<T extends string>(
  target: FocusTarget<T> | undefined,
  onTrue: T,
  onFalse: T,
): T | (() => HTMLElement | null) | undefined {
  if (target === undefined) return undefined;
  if (target === true) return onTrue;
  if (target === false) return onFalse;
  if (typeof target === "string") return target;
  if (typeof target === "function") {
    return () => {
      const result = target();
      if (result === false) return getActiveElement();
      return result instanceof HTMLElement ? result : null;
    };
  }
  return () => target.current;
}

function getOffsetAnchor(
  anchorRef: React.RefObject<HTMLElement | null>,
  side: PopoverPrimitive.PopoverContentProps["side"],
  sideOffset: Exclude<SideOffset, number>,
) {
  return {
    getBoundingClientRect() {
      const rect = anchorRef.current?.getBoundingClientRect() ?? new DOMRect();
      const offset = sideOffset({
        anchor: { width: rect.width, height: rect.height },
      });
      const isVertical = side === "top" || side === "bottom";
      const isBefore = side === "top" || side === "left";
      const width = isVertical ? rect.width : Math.max(0, rect.width + offset);
      const height = isVertical
        ? Math.max(0, rect.height + offset)
        : rect.height;
      return {
        x: !isVertical && isBefore ? rect.right - width : rect.x,
        y: isVertical && isBefore ? rect.bottom - height : rect.y,
        width,
        height,
      };
    },
  };
}

function Popover({
  children,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Popover>) {
  const anchorRef = React.useRef<HTMLElement | null>(null);

  return (
    <PopoverPrimitive.Popover {...props}>
      <PopoverAnchorContext.Provider value={anchorRef}>
        {children}
      </PopoverAnchorContext.Provider>
    </PopoverPrimitive.Popover>
  );
}

function PopoverTrigger({
  ref,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.PopoverTrigger>) {
  const anchorRef = React.useContext(PopoverAnchorContext);

  const composedRef = React.useCallback(
    (node: HTMLButtonElement | null) => {
      if (anchorRef) anchorRef.current = node;
      if (typeof ref === "function") return ref(node);
      if (ref) ref.current = node;
    },
    [anchorRef, ref],
  );

  return <PopoverPrimitive.PopoverTrigger ref={composedRef} {...props} />;
}

function PopoverContent({
  className,
  align = "center",
  alignOffset = 0,
  side = "bottom",
  sideOffset = 4,
  anchor,
  initialFocus,
  finalFocus,
  ...props
}: Omit<
  React.ComponentProps<typeof PopoverPrimitive.PopoverContent>,
  "className" | "sideOffset" | "initialFocus" | "finalFocus"
> & {
  className?: string;
  sideOffset?: SideOffset;
  initialFocus?: FocusTarget<PopoverPrimitive.PopoverInitialFocus & string>;
  finalFocus?: FocusTarget<PopoverPrimitive.PopoverFinalFocus & string>;
}) {
  const anchorRef = React.useContext(PopoverAnchorContext);

  const offsetAnchor = React.useMemo(
    () =>
      typeof sideOffset === "function" && anchorRef
        ? getOffsetAnchor(anchorRef, side, sideOffset)
        : undefined,
    [anchorRef, side, sideOffset],
  );

  return (
    <PopoverPrimitive.PopoverContent
      align={align}
      alignOffset={alignOffset}
      side={side}
      sideOffset={typeof sideOffset === "number" ? sideOffset : 0}
      anchor={anchor ?? offsetAnchor}
      initialFocus={toFocusTarget(initialFocus, "auto", "none")}
      finalFocus={toFocusTarget(finalFocus, "trigger", "none")}
      className={cn(
        "z-50 flex w-72 origin-(--transform-origin) flex-col gap-2.5 rounded-lg bg-popover p-2.5 text-sm text-popover-foreground shadow-md ring-1 ring-foreground/10 outline-hidden duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=inline-end]:slide-in-from-start-2 data-[side=inline-start]:slide-in-from-end-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
        className,
      )}
      {...props}
    />
  );
}

function PopoverHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="popover-header"
      className={cn("flex flex-col gap-0.5 text-sm", className)}
      {...props}
    />
  );
}

function PopoverTitle({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof PopoverPrimitive.PopoverTitle>,
  "className"
> & {
  className?: string;
}) {
  return (
    <PopoverPrimitive.PopoverTitle
      className={cn("font-medium", className)}
      {...props}
    />
  );
}

function PopoverDescription({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof PopoverPrimitive.PopoverDescription>,
  "className"
> & {
  className?: string;
}) {
  return (
    <PopoverPrimitive.PopoverDescription
      className={cn("text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Popover,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
};
