"use client";

import { cn } from "cn";
import { CheckIcon, MinusIcon } from "lucide-react";
import {
  CheckboxButton,
  type CheckboxButtonProps,
  CheckboxField,
  type CheckboxFieldProps,
  composeRenderProps,
} from "react-aria-components";

function Checkbox({
  className,
  children,
  ...props
}: Omit<CheckboxFieldProps, "className" | "children"> &
  Pick<CheckboxButtonProps, "className" | "children">) {
  return (
    <CheckboxField className="contents" {...props}>
      <CheckboxButton
        data-slot="checkbox"
        className={cn(
          "peer relative flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-input transition-colors outline-none group-has-disabled/field:opacity-50 group-has-[:focus-visible]/field-label:ring-0 group-has-[:focus-visible]/field-label:not-data-checked:border-input after:absolute after:-inset-x-3 after:-inset-y-2 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 aria-invalid:aria-checked:border-primary data-focus-visible:border-ring data-focus-visible:ring-3 data-focus-visible:ring-ring/50 data-indeterminate:border-primary data-indeterminate:bg-primary data-indeterminate:text-primary-foreground data-invalid:border-destructive data-invalid:ring-3 data-invalid:ring-destructive/20 data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 dark:bg-input/30 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 dark:data-indeterminate:bg-primary dark:data-invalid:border-destructive/50 dark:data-invalid:ring-destructive/40 data-checked:border-primary data-checked:bg-primary data-checked:text-primary-foreground group-has-[:focus-visible]/field-label:data-checked:border-primary dark:data-checked:bg-primary data-selected:border-primary data-selected:bg-primary data-selected:text-primary-foreground data-invalid:data-selected:border-primary dark:data-selected:bg-primary",
          className,
        )}
      >
        {composeRenderProps(
          children,
          (children, { isSelected, isIndeterminate }) => (
            <>
              <span
                data-slot="checkbox-indicator"
                className="grid place-content-center text-current transition-none [&>svg]:size-3.5"
              >
                {isIndeterminate ? <MinusIcon /> : isSelected && <CheckIcon />}
              </span>
              {children}
            </>
          ),
        )}
      </CheckboxButton>
    </CheckboxField>
  );
}

export { Checkbox };
