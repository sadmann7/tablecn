"use client";

import * as DrawerPrimitive from "@ui-sdk/react/drawer";
import { cn } from "cn";
import * as React from "react";

type SwipeDirection = "down" | "up" | "left" | "right";

const sideBySwipeDirection = {
  down: "bottom",
  up: "top",
  left: "left",
  right: "right",
} as const;

type DrawerContextProps = {
  modal: React.ComponentProps<typeof DrawerPrimitive.Drawer>["modal"];
  showSwipeHandle: boolean;
};

const DrawerContext = React.createContext<DrawerContextProps | null>(null);

function useDrawer() {
  const context = React.useContext(DrawerContext);

  if (!context) {
    throw new Error("useDrawer must be used within a Drawer.");
  }

  return context;
}

function Drawer({
  modal = true,
  showSwipeHandle = false,
  swipeDirection = "down",
  side,
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.Drawer> & {
  showSwipeHandle?: boolean;
  swipeDirection?: SwipeDirection;
}) {
  const contextValue = React.useMemo(
    () => ({ modal, showSwipeHandle }),
    [modal, showSwipeHandle],
  );

  return (
    <DrawerContext value={contextValue}>
      <DrawerPrimitive.Drawer
        modal={modal}
        side={side ?? sideBySwipeDirection[swipeDirection]}
        {...props}
      />
    </DrawerContext>
  );
}

function DrawerTrigger({
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.DrawerTrigger>) {
  return <DrawerPrimitive.DrawerTrigger {...props} />;
}

function DrawerPortal({ children }: { children?: React.ReactNode }) {
  return children;
}

function DrawerClose({
  ...props
}: React.ComponentProps<typeof DrawerPrimitive.DrawerClose>) {
  return <DrawerPrimitive.DrawerClose {...props} />;
}

function DrawerOverlay({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitive.DrawerBackdrop>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DrawerPrimitive.DrawerBackdrop
      className={cn(
        "fixed inset-0 z-50 min-h-dvh bg-black/10 select-none supports-backdrop-filter:backdrop-blur-xs",
        className,
      )}
      {...props}
    />
  );
}

function DrawerSwipeHandle({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-swipe-handle"
      aria-hidden="true"
      className={cn(
        "relative z-10 flex shrink-0 cursor-grab group-data-[side=bottom]/drawer-content:h-3 group-data-[side=bottom]/drawer-content:w-full group-data-[side=bottom]/drawer-content:items-end group-data-[side=bottom]/drawer-content:justify-center group-data-[side=left]/drawer-content:order-last group-data-[side=left]/drawer-content:h-full group-data-[side=left]/drawer-content:w-3 group-data-[side=left]/drawer-content:items-center group-data-[side=left]/drawer-content:justify-start group-data-[side=right]/drawer-content:h-full group-data-[side=right]/drawer-content:w-3 group-data-[side=right]/drawer-content:items-center group-data-[side=right]/drawer-content:justify-end group-data-[side=top]/drawer-content:order-last group-data-[side=top]/drawer-content:h-3 group-data-[side=top]/drawer-content:w-full group-data-[side=top]/drawer-content:items-start group-data-[side=top]/drawer-content:justify-center after:block after:shrink-0 after:rounded-full after:bg-muted group-data-[side=bottom]/drawer-content:after:h-1 group-data-[side=bottom]/drawer-content:after:w-24 group-data-[side=left]/drawer-content:after:h-24 group-data-[side=left]/drawer-content:after:w-1 group-data-[side=right]/drawer-content:after:h-24 group-data-[side=right]/drawer-content:after:w-1 group-data-[side=top]/drawer-content:after:h-1 group-data-[side=top]/drawer-content:after:w-24 active:cursor-grabbing",
        className,
      )}
      {...props}
    />
  );
}

function DrawerContent({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitive.DrawerContent>,
  "className" | "children"
> & {
  className?: string;
  children?: React.ReactNode;
}) {
  const { modal, showSwipeHandle } = useDrawer();

  return (
    <DrawerPortal>
      {modal === true && <DrawerOverlay />}
      <DrawerPrimitive.DrawerContent
        className={cn(
          "group/drawer-content flex min-h-0 flex-col bg-popover text-sm text-popover-foreground outline-none data-[side=bottom]:max-h-[calc(100dvh-6rem)] data-[side=bottom]:w-full data-[side=bottom]:rounded-t-xl data-[side=bottom]:border-t data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:flex-row data-[side=left]:rounded-e-xl data-[side=left]:border-e data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:flex-row data-[side=right]:rounded-s-xl data-[side=right]:border-s data-[side=top]:max-h-[calc(100dvh-6rem)] data-[side=top]:w-full data-[side=top]:rounded-b-xl data-[side=top]:border-b data-[side=left]:sm:w-96 data-[side=right]:sm:w-96",
          className,
        )}
        {...props}
      >
        {showSwipeHandle && <DrawerSwipeHandle />}
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden overscroll-contain rounded-[inherit] select-text group-data-dragging/drawer-content:select-none">
          {children}
        </div>
      </DrawerPrimitive.DrawerContent>
    </DrawerPortal>
  );
}

function DrawerHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-header"
      className={cn(
        "flex shrink-0 flex-col gap-0.5 p-4 pb-0 group-data-[side=bottom]/drawer-content:text-center group-data-[side=top]/drawer-content:text-center md:gap-0.5 md:text-start",
        className,
      )}
      {...props}
    />
  );
}

function DrawerFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="drawer-footer"
      className={cn("mt-auto flex shrink-0 flex-col gap-2 p-4 pt-0", className)}
      {...props}
    />
  );
}

function DrawerTitle({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitive.DrawerTitle>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DrawerPrimitive.DrawerTitle
      className={cn(
        "font-heading text-base font-medium text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function DrawerDescription({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DrawerPrimitive.DrawerDescription>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DrawerPrimitive.DrawerDescription
      className={cn("text-sm text-balance text-muted-foreground", className)}
      {...props}
    />
  );
}

export {
  Drawer,
  DrawerPortal,
  DrawerOverlay,
  DrawerSwipeHandle,
  DrawerTrigger,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerFooter,
  DrawerTitle,
  DrawerDescription,
};
