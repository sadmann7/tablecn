import type * as React from "react";

interface ControlGroupProps {
  label: string;
  children: React.ReactNode;
}

export function ControlGroup({ label, children }: ControlGroupProps) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}
