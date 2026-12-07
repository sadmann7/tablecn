"use client";

import * as DialogPrimitive from "@ui-sdk/react/dialog";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import * as React from "react";

import { buttonVariants } from "@/registry/bases/ui-sdk/ui/button";

function Dialog({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.Dialog>) {
  return <DialogPrimitive.Dialog {...props} />;
}

function DialogTrigger({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogTrigger>) {
  return <DialogPrimitive.DialogTrigger {...props} />;
}

function DialogPortal({ children }: { children?: React.ReactNode }) {
  return children;
}

function DialogClose({
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogClose>) {
  return <DialogPrimitive.DialogClose {...props} />;
}

function DialogOverlay({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitive.DialogBackdrop>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DialogPrimitive.DialogBackdrop
      className={cn(
        "fixed inset-0 isolate z-50 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
        className,
      )}
      {...props}
    />
  );
}

type DialogContentPrimitiveProps = React.ComponentProps<
  typeof DialogPrimitive.DialogContent
>;

function DialogContent({
  className,
  children,
  initialFocus,
  showCloseButton = true,
  ...props
}: Omit<
  DialogContentPrimitiveProps,
  "className" | "children" | "initialFocus"
> & {
  className?: string;
  children?: React.ReactNode;
  initialFocus?:
    | Exclude<DialogContentPrimitiveProps["initialFocus"], () => unknown>
    | (() => HTMLElement | boolean | null | undefined);
  showCloseButton?: boolean;
}) {
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.DialogContent
        initialFocus={
          typeof initialFocus === "function"
            ? () => {
                const target = initialFocus();
                if (target instanceof HTMLElement) return target;
                return document.activeElement instanceof HTMLElement
                  ? document.activeElement
                  : null;
              }
            : initialFocus
        }
        className={cn(
          "fixed start-1/2 top-1/2 z-50 grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 rounded-xl bg-popover p-4 text-sm text-popover-foreground ring-1 ring-foreground/10 duration-100 outline-none sm:max-w-sm rtl:translate-x-1/2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95",
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.DialogClose
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "absolute end-2 top-2",
            )}
          >
            <XIcon />
            <span className="sr-only">Close</span>
          </DialogPrimitive.DialogClose>
        )}
      </DialogPrimitive.DialogContent>
    </DialogPortal>
  );
}

function DialogHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="dialog-header"
      className={cn("flex flex-col gap-2", className)}
      {...props}
    />
  );
}

function DialogFooter({
  className,
  showCloseButton = false,
  children,
  ...props
}: React.ComponentProps<"div"> & {
  showCloseButton?: boolean;
}) {
  return (
    <div
      data-slot="dialog-footer"
      className={cn(
        "-mx-4 -mb-4 flex flex-col-reverse gap-2 rounded-b-xl border-t bg-muted/50 p-4 sm:flex-row sm:justify-end",
        className,
      )}
      {...props}
    >
      {children}
      {showCloseButton && (
        <DialogPrimitive.DialogClose
          className={buttonVariants({ variant: "outline" })}
        >
          Close
        </DialogPrimitive.DialogClose>
      )}
    </div>
  );
}

function DialogTitle({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitive.DialogTitle>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DialogPrimitive.DialogTitle
      className={cn(
        "font-heading text-base leading-none font-medium",
        className,
      )}
      {...props}
    />
  );
}

function DialogDescription({
  className,
  ...props
}: Omit<
  React.ComponentProps<typeof DialogPrimitive.DialogDescription>,
  "className"
> & {
  className?: string;
}) {
  return (
    <DialogPrimitive.DialogDescription
      className={cn(
        "text-sm text-muted-foreground *:[a]:underline *:[a]:underline-offset-3 *:[a]:hover:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogOverlay,
  DialogPortal,
  DialogTitle,
  DialogTrigger,
};
