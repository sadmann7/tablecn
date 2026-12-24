"use client";

import type { RowData } from "@tanstack/react-table";
import type { ChangeDetails } from "@ui-sdk/core";
import type { CalendarValue } from "@ui-sdk/core/calendar";
import type { CheckedState } from "@ui-sdk/core/checkbox";
import type { PopoverOpenChangeReason } from "@ui-sdk/core/popover";
import type { ExternalToast } from "sonner";

import { ownerDocument } from "@base-ui/utils/owner";
import { platform } from "@base-ui/utils/platform";
import { activeElement, contains, getTarget } from "@base-ui/utils/shadowDom";
import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { useStableCallback } from "@base-ui/utils/useStableCallback";
import { useTimeout } from "@base-ui/utils/useTimeout";
import { toISODate } from "@ui-sdk/core/date";
import {
  Listbox,
  ListboxItem,
  ListboxItemIndicator,
} from "@ui-sdk/react/listbox";
import { cn } from "cn";
import * as React from "react";
import { createPortal, flushSync } from "react-dom";
import { toast } from "sonner";

import type {
  ColumnSelectOption,
  DataGridCellProps,
  FileCellData,
  StopEditingOptions,
} from "@/lib/data-grid-types";

import { useBadgeOverflow } from "@/hooks/use-badge-overflow";
import { useDebouncedCallback } from "@/hooks/use-debounced-callback";
import {
  createFileObjectUrl,
  DEFAULT_CELL_EDITOR_PLACEMENT,
  execInsertText,
  formatDateForDisplay,
  formatFileSize,
  formatNumberForDisplay,
  getBooleanCellValue,
  getCalendarLocale,
  getCellEditorOrigin,
  getCellEditorPlacement,
  getCellFocusTarget,
  getCellKey,
  getColumnLabel,
  getColumnVariantOptions,
  getDateCellValue,
  getFileIcon,
  getFilesCellValue,
  getLineCount,
  getNumberCellValue,
  getOptionCellValue,
  getOptionsCellValue,
  getTextCellValue,
  getUrlHref,
  insertTextAtSelection,
  moveCaretToEdge,
  moveCaretToEnd,
  parseLocalDate,
  replaceEditableText,
  serializeCellValue,
} from "@/lib/data-grid-utils";
import { generateId } from "@/lib/id";
import {
  DataGridCell,
  useCellFormat,
  useCellValue,
} from "@/registry/bases/ui-sdk/components/data-grid/data-grid-cell";
import { Badge } from "@/registry/bases/ui-sdk/ui/badge";
import { Button } from "@/registry/bases/ui-sdk/ui/button";
import { Calendar } from "@/registry/bases/ui-sdk/ui/calendar";
import { Checkbox } from "@/registry/bases/ui-sdk/ui/checkbox";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/registry/bases/ui-sdk/ui/command";
import { Popover, PopoverContent } from "@/registry/bases/ui-sdk/ui/popover";
import { Skeleton } from "@/registry/bases/ui-sdk/ui/skeleton";
import { Switch } from "@/registry/bases/ui-sdk/ui/switch";
import { Textarea } from "@/registry/bases/ui-sdk/ui/textarea";
import { IconPlaceholder } from "@/registry/icons/icon-placeholder";

const UNTABBABLE_BUTTON = <button tabIndex={-1} />;

const CELL_EDITOR_CLASS_NAME =
  "absolute rounded-none p-0 ring-inset transition-none data-open:animate-none data-closed:animate-none";
const CELL_BADGE_CLASS_NAME = "mt-0.5 mb-px h-4.25 px-1.5 py-0";

export function ShortTextCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { onCommit, onCancel, textProps } = useEditableText(props);

  return (
    <DataGridCell<TData>
      {...props}
      onCommit={onCommit}
      onCancel={onCancel}
      commitOnEnter
    >
      <EditableText {...textProps} />
    </DataGridCell>
  );
}

export function LongTextCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const initialValue = getTextCellValue(useCellValue(cell));
  const { value, setDraftValue, clearDraft } = useCellDraft({
    key: initialValue,
    fallback: initialValue,
    enabled: isEditing,
  });
  const textareaRef = React.useRef<HTMLTextAreaElement>(null);
  const containerRef = React.useRef<HTMLDivElement>(null);

  const editStartValueRef = React.useRef(initialValue);
  const isCancelingRef = React.useRef(false);
  const wasEditingRef = React.useRef(false);

  React.useEffect(() => {
    if (isEditing && !wasEditingRef.current) {
      editStartValueRef.current = initialValue;
      isCancelingRef.current = false;
    }
    wasEditingRef.current = isEditing;
  }, [isEditing, initialValue]);

  const debouncedSave = useDebouncedCallback((newValue: string) => {
    if (!readOnly) {
      cell.setValue(newValue);
    }
  }, 300);

  const onSave = React.useCallback(
    (options?: StopEditingOptions) => {
      debouncedSave.cancel();
      if (isCancelingRef.current) {
        cell.table.stopEditing(options);
        return;
      }
      if (!readOnly && value !== initialValue) {
        cell.setValue(value);
      }
      clearDraft();
      cell.table.stopEditing(options);
    },
    [cell, value, initialValue, readOnly, debouncedSave, clearDraft],
  );

  const onCancel = React.useCallback(() => {
    debouncedSave.cancel();
    isCancelingRef.current = true;
    clearDraft();
    const editStartValue = editStartValueRef.current;
    if (!readOnly && getTextCellValue(cell.getValue()) !== editStartValue) {
      cell.setValue(editStartValue);
    }
    cell.table.stopEditing();
  }, [cell, readOnly, debouncedSave, clearDraft]);

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (open && !readOnly) {
        cell.startEditing();
      } else {
        onSave();
      }
    },
    [cell, readOnly, onSave],
  );

  const getInitialFocus = React.useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return null;

    textarea.focus({ preventScroll: true });
    const length = textarea.value.length;
    textarea.setSelectionRange(length, length);

    const pendingChar = getPendingChar(cell);
    if (pendingChar) {
      requestAnimationFrame(() => {
        const textarea = textareaRef.current;
        if (textarea && activeElement(ownerDocument(textarea)) === textarea) {
          insertTextAtSelection(textarea, pendingChar);
          textarea.scrollTop = textarea.scrollHeight;
        }
      });
    } else {
      textarea.scrollTop = textarea.scrollHeight;
    }
    return textarea;
  }, [cell]);

  const onBlur = React.useCallback(() => onSave(), [onSave]);

  const onChange = React.useCallback(
    (event: React.ChangeEvent<HTMLTextAreaElement>) => {
      const newValue = event.target.value;
      setDraftValue(newValue);
      debouncedSave(newValue);
    },
    [debouncedSave, setDraftValue],
  );

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      onCommit={onSave}
      onCancel={onCancel}
    >
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        containerRef={containerRef}
        className="w-100"
        onOpenChange={onOpenChange}
        initialFocus={getInitialFocus}
        overlap
      >
        <Textarea
          aria-label={getColumnLabel(cell.column)}
          placeholder="Enter text..."
          className="max-h-75 min-h-37.5 resize-none overflow-y-auto rounded-none border-0 px-2 pt-1.75 shadow-none focus-visible:ring-0 dark:bg-transparent"
          ref={textareaRef}
          value={value}
          onBlur={onBlur}
          onChange={onChange}
        />
      </CellEditorPopover>
      <span data-slot="data-grid-cell-content" dir="auto">
        {value}
      </span>
    </DataGridCell>
  );
}

export function NumberCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const initialValue = getNumberCellValue(useCellValue(cell));
  const { value, setDraftValue, clearDraft } = useCellDraft({
    key: initialValue,
    fallback: String(initialValue ?? ""),
    enabled: isEditing,
  });
  const inputRef = React.useRef<HTMLInputElement>(null);
  const isCancelingRef = React.useRef(false);
  const prevIsEditingRef = React.useRef(false);

  const numberMeta = getColumnVariantOptions(cell.column, "number");
  const min = numberMeta?.min;
  const max = numberMeta?.max;
  const step = numberMeta?.step;
  const format = numberMeta?.format;
  const { locale } = useCellFormat(cell.table);
  const displayNumber = getNumberCellValue(value);
  const inputMode =
    min !== undefined && min >= 0
      ? Number.isInteger(min) && (step === undefined || Number.isInteger(step))
        ? "numeric"
        : "decimal"
      : undefined;

  const onSave = React.useCallback(
    (options?: StopEditingOptions) => {
      const numValue = value === "" ? null : Number(value);
      if (!readOnly && numValue !== initialValue) {
        cell.setValue(numValue);
      }
      clearDraft();
      cell.table.stopEditing(options);
    },
    [cell, initialValue, value, readOnly, clearDraft],
  );

  const onBlur = React.useCallback(() => {
    // Escape blurs too, and the typed value hasn't been cleared by then.
    if (isCancelingRef.current) {
      isCancelingRef.current = false;
      cell.table.stopEditing();
      return;
    }
    onSave();
  }, [cell, onSave]);

  const onChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setDraftValue(event.target.value);
    },
    [setDraftValue],
  );

  const onCancel = React.useCallback(() => {
    clearDraft();
    isCancelingRef.current = true;
    inputRef.current?.blur();
  }, [clearDraft]);

  const onInputKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      const edge = getInlineNavigationEdge(event);
      if (!edge) return;

      const isPageKey = event.key === "PageUp" || event.key === "PageDown";
      // Gecko keeps input selection private, so only block keys that scroll.
      if (platform.engine.gecko) {
        if (isPageKey || (platform.os.mac && !event.shiftKey)) {
          event.preventDefault();
          event.stopPropagation();
        }
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      const input = event.currentTarget;
      const selection = ownerDocument(input).getSelection();
      if (selection && typeof selection.modify === "function") {
        selection.modify(
          event.shiftKey ? "extend" : "move",
          edge === "start" ? "backward" : "forward",
          "lineboundary",
        );
      }
      input.scrollLeft =
        edge === "start"
          ? 0
          : getComputedStyle(input).direction === "rtl"
            ? -input.scrollWidth
            : input.scrollWidth;
    },
    [],
  );

  React.useEffect(() => {
    const wasEditing = prevIsEditingRef.current;
    prevIsEditingRef.current = isEditing;

    if (isEditing && !wasEditing && inputRef.current) {
      isCancelingRef.current = false;
      inputRef.current.focus();

      const pendingChar = getPendingChar(cell);
      if (pendingChar) {
        inputRef.current.select();
        if (!execInsertText(pendingChar)) {
          setDraftValue(pendingChar);
        }
      }
    }
  }, [cell, isEditing, setDraftValue]);

  return (
    <DataGridCell<TData>
      {...props}
      onCommit={onSave}
      onCancel={onCancel}
      commitOnEnter
    >
      {isEditing ? (
        <input
          aria-label={getColumnLabel(cell.column)}
          type="number"
          inputMode={inputMode}
          ref={inputRef}
          min={min}
          max={max}
          step={step}
          className="w-full [appearance:textfield] border-none bg-transparent p-0 outline-none [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
          defaultValue={value}
          onChange={onChange}
          onBlur={onBlur}
          onKeyDown={onInputKeyDown}
        />
      ) : (
        <span
          data-slot="data-grid-cell-content"
          dir="auto"
          className="tabular-nums"
        >
          {displayNumber === null
            ? ""
            : formatNumberForDisplay(displayNumber, format, locale)}
        </span>
      )}
    </DataGridCell>
  );
}

export function UrlCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { isEditing, isFocused } = props;
  const { value, onCommit, onCancel, textProps } = useEditableText({
    ...props,
    parse: parseUrlText,
  });

  const onWrapperKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        !isEditing &&
        isFocused &&
        event.key === "Enter" &&
        (event.ctrlKey || event.metaKey)
      ) {
        event.preventDefault();
        if (!value) return;
        const href = getUrlHref(value);
        if (href) {
          window.open(href, "_blank", "noopener,noreferrer");
        } else {
          toastDangerousUrl();
        }
      }
    },
    [isEditing, isFocused, value],
  );

  const onLinkClick = React.useCallback(
    (event: React.MouseEvent<HTMLAnchorElement>) => {
      if (isEditing) {
        event.preventDefault();
        return;
      }

      const href = getUrlHref(value);
      if (!href) {
        event.preventDefault();
        toastDangerousUrl();
        return;
      }

      event.stopPropagation();
    },
    [isEditing, value],
  );

  const displayValue = isEditing ? "" : value;
  const urlHref = displayValue ? getUrlHref(displayValue) : "";
  const isDangerousUrl = displayValue && !urlHref;

  return (
    <DataGridCell<TData>
      {...props}
      onCommit={onCommit}
      onCancel={onCancel}
      onKeyDown={onWrapperKeyDown}
      commitOnEnter
    >
      {!isEditing && displayValue ? (
        <div
          data-slot="data-grid-cell-content"
          dir="auto"
          className="size-full overflow-hidden"
        >
          <a
            data-focused={isFocused && !isDangerousUrl ? "" : undefined}
            data-invalid={isDangerousUrl ? "" : undefined}
            tabIndex={-1}
            href={urlHref}
            target="_blank"
            rel="noopener noreferrer"
            className="truncate text-primary underline decoration-primary/30 underline-offset-2 hover:decoration-primary/60 data-focused:text-foreground data-focused:decoration-foreground/50 data-focused:hover:decoration-foreground/70 data-invalid:cursor-not-allowed data-invalid:text-destructive data-invalid:decoration-destructive/50 data-invalid:hover:decoration-destructive/70"
            onClick={onLinkClick}
          >
            {displayValue}
          </a>
        </div>
      ) : (
        <EditableText {...textProps} />
      )}
    </DataGridCell>
  );
}

export function BooleanCell<TData extends RowData>(
  props: Omit<DataGridCellProps<TData>, "isEditing">,
) {
  const { cell, isFocused, readOnly } = props;
  const value = getBooleanCellValue(useCellValue(cell));
  const control =
    getColumnVariantOptions(cell.column, "boolean")?.control ?? "checkbox";
  const containerRef = React.useRef<HTMLDivElement>(null);
  const mouseDownStateRef = React.useRef<
    "focused" | "unfocused" | "dragged" | null
  >(null);

  const onCheckedChange = React.useCallback(
    (checked: CheckedState) => {
      if (readOnly) return;
      cell.setValue(checked === true);
    },
    [cell, readOnly],
  );

  const onWrapperKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (
        isFocused &&
        !readOnly &&
        (event.key === " " || event.key === "Enter")
      ) {
        event.preventDefault();
        event.stopPropagation();
        onCheckedChange(!value);
      }
    },
    [isFocused, value, onCheckedChange, readOnly],
  );

  const onWrapperMouseDown = React.useCallback(
    (event: React.MouseEvent) => {
      if (event.button !== 0) return;
      mouseDownStateRef.current =
        !event.ctrlKey &&
        !event.metaKey &&
        !event.shiftKey &&
        isFocused &&
        !cell.table.getHasCellRangeSelection() &&
        !cell.table.getHasRowSelection()
          ? "focused"
          : "unfocused";
    },
    [cell, isFocused],
  );

  const onWrapperMouseLeave = React.useCallback(() => {
    if (
      mouseDownStateRef.current === "focused" &&
      cell.table.getCellDragAnchor()
    ) {
      mouseDownStateRef.current = "dragged";
    }
  }, [cell]);

  const onWrapperClick = React.useCallback(
    (event: React.MouseEvent) => {
      const mouseDownState = mouseDownStateRef.current;
      mouseDownStateRef.current = null;
      if (readOnly || mouseDownState === "unfocused") return;
      if (mouseDownState === null && !isFocused) return;
      event.preventDefault();
      event.stopPropagation();
      if (mouseDownState !== "dragged") onCheckedChange(!value);
    },
    [isFocused, value, onCheckedChange, readOnly],
  );

  const onControlClick = React.useCallback((event: React.MouseEvent) => {
    event.stopPropagation();
  }, []);

  const onControlMouseDown = React.useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      event.stopPropagation();
      event.preventDefault();
      mouseDownStateRef.current = null;
      cell.table.clearRowSelection();
      cell.table.setFocusedCell(cell.row.id, cell.column.id);
      cell.table.setEditingCell(null);
      containerRef.current?.focus();
    },
    [cell],
  );

  const onControlDoubleClick = React.useCallback(
    (event: React.MouseEvent<HTMLElement>) => {
      event.stopPropagation();
    },
    [],
  );

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      isEditing={false}
      onMouseDown={onWrapperMouseDown}
      onMouseLeave={onWrapperMouseLeave}
      onClick={onWrapperClick}
      onKeyDown={onWrapperKeyDown}
      className="flex size-full justify-center"
    >
      {control === "switch" ? (
        <Switch
          aria-label={getColumnLabel(cell.column)}
          render={UNTABBABLE_BUTTON}
          size="sm"
          checked={value}
          onCheckedChange={onCheckedChange}
          onClick={onControlClick}
          onMouseDown={onControlMouseDown}
          onDoubleClick={onControlDoubleClick}
          disabled={readOnly}
        />
      ) : (
        <Checkbox
          aria-label={getColumnLabel(cell.column)}
          render={UNTABBABLE_BUTTON}
          className="border-primary"
          checked={value}
          onCheckedChange={onCheckedChange}
          onClick={onControlClick}
          onMouseDown={onControlMouseDown}
          onDoubleClick={onControlDoubleClick}
          disabled={readOnly}
        />
      )}
    </DataGridCell>
  );
}

const DataGridPopupContainerContext = React.createContext<HTMLElement | null>(
  null,
);
interface DataGridEditorLayerContextValue {
  element: HTMLElement | null;
  setIsEditorBehindPinned: (isBehind: boolean) => void;
}

const DataGridEditorLayerContext =
  React.createContext<DataGridEditorLayerContextValue | null>(null);

export { DataGridEditorLayerContext, DataGridPopupContainerContext };

export function useDataGridPopupContainer() {
  return React.useContext(DataGridPopupContainerContext) ?? undefined;
}

const NO_OPTIONS: ColumnSelectOption[] = [];
const CALENDAR_INITIAL_FOCUS = '[data-slot="calendar-day"][tabindex="0"]';

export function SelectCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const value = getOptionCellValue(useCellValue(cell));
  const containerRef = React.useRef<HTMLDivElement>(null);
  const listboxRef = React.useRef<HTMLDivElement>(null);
  const options =
    getColumnVariantOptions(cell.column, "select")?.options ?? NO_OPTIONS;

  const onValueChange = React.useCallback(
    (newValue: string | null) => {
      if (readOnly) return;
      if (newValue !== null) cell.setValue(newValue);
      cell.table.stopEditing();
    },
    [cell, readOnly],
  );

  const getInitialFocus = React.useCallback(
    () =>
      listboxRef.current?.querySelector<HTMLElement>('[tabindex="0"]') ??
      listboxRef.current,
    [],
  );

  const displayLabel = value ? getOptionLabel(options, value) : null;

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      onMouseDown={isEditing ? onEditingCellMouseDown : undefined}
    >
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        containerRef={containerRef}
        className="w-(--anchor-width) min-w-36"
        initialFocus={getInitialFocus}
      >
        <Listbox
          ref={listboxRef}
          aria-label={getColumnLabel(cell.column)}
          value={value ?? null}
          activation="manual"
          deselectable
          loop
          className="no-scrollbar max-h-72 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5 outline-none"
          onValueChange={onValueChange}
        >
          {options.map((option) => (
            <ListboxItem
              key={option.value}
              value={option.value}
              label={option.label}
              className="relative flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-hidden select-none data-highlighted:bg-muted data-highlighted:text-foreground"
            >
              <span>{option.label}</span>
              <ListboxItemIndicator className="ms-auto">
                <IconPlaceholder
                  lucide="CheckIcon"
                  tabler="IconCheck"
                  hugeicons="Tick02Icon"
                  phosphor="CheckIcon"
                  remixicon="RiCheckLine"
                  className="size-4"
                />
              </ListboxItemIndicator>
            </ListboxItem>
          ))}
        </Listbox>
      </CellEditorPopover>
      {displayLabel ? (
        <Badge
          data-slot="data-grid-cell-content"
          dir="auto"
          variant="secondary"
          className="mt-0.5 mb-px h-auto px-1.5 py-0 leading-3.75 whitespace-pre-wrap"
        >
          {displayLabel}
        </Badge>
      ) : null}
    </DataGridCell>
  );
}

export function MultiSelectCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, width, rowHeight, isEditing, readOnly } = props;
  const rowId = cell.row.id;
  const columnId = cell.column.id;
  const rawValue = useCellValue(cell);
  const cellValue = React.useMemo(
    () => getOptionsCellValue(rawValue),
    [rawValue],
  );

  const cellKey = getCellKey(rowId, columnId);

  const {
    value: selectedValues,
    setDraftValue: setDraftValues,
    clearDraft,
  } = useCellDraft({ key: cellValue, fallback: cellValue });
  const {
    value: searchValue,
    setDraftValue: onSearchValueChange,
    clearDraft: clearSearch,
  } = useCellDraft({ key: cellKey, fallback: "" });
  if (!isEditing && searchValue) clearSearch();

  const containerRef = React.useRef<HTMLDivElement>(null);
  const inputRef = React.useRef<HTMLInputElement>(null);
  const options =
    getColumnVariantOptions(cell.column, "multi-select")?.options ?? NO_OPTIONS;

  const commitValues = React.useCallback(
    (newValues: string[]) => {
      setDraftValues(newValues);
      queueMicrotask(() => {
        cell.setValue(newValues);
        clearDraft();
        inputRef.current?.focus({ preventScroll: true });
      });
    },
    [cell, setDraftValues, clearDraft],
  );

  const onValueChange = React.useCallback(
    (value: string) => {
      if (readOnly) return;
      commitValues(
        selectedValues.includes(value)
          ? selectedValues.filter((v) => v !== value)
          : [...selectedValues, value],
      );
      clearSearch();
    },
    [readOnly, commitValues, selectedValues, clearSearch],
  );

  const removeValue = React.useCallback(
    (valueToRemove: string, event?: React.MouseEvent) => {
      if (readOnly) return;
      event?.stopPropagation();
      event?.preventDefault();
      commitValues(selectedValues.filter((v) => v !== valueToRemove));
    },
    [readOnly, commitValues, selectedValues],
  );

  const clearAll = React.useCallback(() => {
    if (readOnly) return;
    clearDraft();
    cell.setValue([]);
    queueMicrotask(() => inputRef.current?.focus({ preventScroll: true }));
  }, [cell, readOnly, clearDraft]);

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) clearSearch();
      setCellEditing(cell, open, readOnly);
    },
    [cell, readOnly, clearSearch],
  );

  const getInitialFocus = React.useCallback(() => inputRef.current, []);

  const onCommit = React.useCallback(
    (options?: StopEditingOptions) => {
      clearSearch();
      cell.table.stopEditing(options);
    },
    [cell, clearSearch],
  );

  const onCancel = React.useCallback(() => {
    clearDraft();
    clearSearch();
    cell.table.stopEditing();
  }, [cell, clearDraft, clearSearch]);

  const onInputKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLInputElement>) => {
      if (event.key === "Backspace" && searchValue === "") {
        event.preventDefault();
        if (selectedValues.length > 0) {
          commitValues(selectedValues.slice(0, -1));
        } else {
          queueMicrotask(() =>
            inputRef.current?.focus({ preventScroll: true }),
          );
        }
      }
    },
    [searchValue, selectedValues, commitValues],
  );

  const displayLabels = selectedValues
    .map((value) => getOptionLabel(options, value))
    .filter(Boolean);

  const selectedValuesSet = React.useMemo(
    () => new Set(selectedValues),
    [selectedValues],
  );

  const lineCount = getLineCount(rowHeight);

  const { visibleItems: visibleLabels, hiddenCount: hiddenBadgeCount } =
    useBadgeOverflow({
      items: displayLabels,
      getLabel: (label) => label,
      containerWidth: width,
      lineCount,
    });

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      onCommit={onCommit}
      onCancel={onCancel}
    >
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        containerRef={containerRef}
        className="w-75 min-w-(--anchor-width)"
        onOpenChange={onOpenChange}
        initialFocus={getInitialFocus}
        overlap
      >
        <Command
          query={searchValue}
          onQueryChange={onSearchValueChange}
          className="bg-transparent p-px **:data-[slot=command-input-wrapper]:min-w-16 **:data-[slot=command-input-wrapper]:flex-1 **:data-[slot=command-input-wrapper]:p-0 **:data-[slot=input-group]:h-auto! **:data-[slot=input-group]:rounded-none! **:data-[slot=input-group]:border-none **:data-[slot=input-group]:bg-transparent **:data-[slot=input-group-addon]:hidden **:data-[slot=input-group]:dark:bg-transparent"
        >
          <div className="flex flex-wrap items-center gap-1 border-b px-3.5 py-2 has-data-[slot=badge]:px-1.75">
            {selectedValues.map((value) => {
              const label = getOptionLabel(options, value);

              return (
                <Badge
                  key={value}
                  variant="secondary"
                  className="gap-1 px-1.5 py-px"
                >
                  {label}
                  <button
                    aria-label={`Remove ${label}`}
                    type="button"
                    onClick={(event) => removeValue(value, event)}
                    onPointerDown={(event) => {
                      event.preventDefault();
                      event.stopPropagation();
                    }}
                  >
                    <IconPlaceholder
                      lucide="X"
                      tabler="IconX"
                      hugeicons="Cancel01Icon"
                      phosphor="XIcon"
                      remixicon="RiCloseLine"
                      className="size-3"
                    />
                  </button>
                </Badge>
              );
            })}
            <CommandInput
              aria-label={`Search ${getColumnLabel(cell.column)}`}
              ref={inputRef}
              onKeyDown={onInputKeyDown}
              placeholder={selectedValues.length > 0 ? undefined : "Search..."}
              className="p-0! placeholder:text-muted-foreground pointer-coarse:text-base"
            />
          </div>
          <CommandEmpty className="not-data-[empty]:py-0">
            No options found.
          </CommandEmpty>
          <CommandList className="max-h-full">
            <CommandGroup className="max-h-75 scroll-py-1.5 overflow-x-hidden overflow-y-auto p-1.5">
              {options.map((option) => {
                const isSelected = selectedValuesSet.has(option.value);

                return (
                  <CommandItem
                    key={option.value}
                    value={option.label}
                    onSelect={() => onValueChange(option.value)}
                    data-checked={isSelected}
                  >
                    <span>{option.label}</span>
                  </CommandItem>
                );
              })}
            </CommandGroup>
            {selectedValues.length > 0 && (
              <>
                <CommandSeparator />
                <CommandGroup className="p-1.5">
                  <CommandItem
                    onSelect={clearAll}
                    className="justify-center text-muted-foreground"
                  >
                    Clear all
                  </CommandItem>
                </CommandGroup>
              </>
            )}
          </CommandList>
        </Command>
      </CellEditorPopover>
      {displayLabels.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-1 overflow-hidden">
          {visibleLabels.map((label, index) => (
            <Badge
              key={selectedValues[index]}
              variant="secondary"
              className={cn(
                CELL_BADGE_CLASS_NAME,
                "max-w-full",
                hiddenBadgeCount > 0 &&
                  index === visibleLabels.length - 1 &&
                  "max-w-[calc(100%-2.75rem)]",
              )}
            >
              <span dir="auto" className="truncate">
                {label}
              </span>
            </Badge>
          ))}
          {hiddenBadgeCount > 0 && <OverflowBadge count={hiddenBadgeCount} />}
        </div>
      ) : null}
    </DataGridCell>
  );
}

export function DateCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, isEditing, readOnly } = props;
  const cellValue = useCellValue(cell);
  const value = getDateCellValue(cellValue);
  const cellFormat = useCellFormat(cell.table);
  const calendarLocale = getCalendarLocale(cellFormat.locale);
  const containerRef = React.useRef<HTMLDivElement>(null);
  const date = parseLocalDate(value);
  const isInvalidDate = value !== "" && !date;
  const selectedDate = toISODate(date) ?? null;

  const onDateSelect = React.useCallback(
    (date: CalendarValue) => {
      if (readOnly) return;
      if (typeof date === "string") cell.setValue(date);
      cell.table.stopEditing();
    },
    [cell, readOnly],
  );

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      onMouseDown={isEditing ? onEditingCellMouseDown : undefined}
    >
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        containerRef={containerRef}
        className="w-auto"
        initialFocus={CALENDAR_INITIAL_FOCUS}
      >
        <Calendar
          captionLayout="dropdown"
          monthFormat="short"
          locale={calendarLocale.lang}
          mode="single"
          value={selectedDate}
          deselectable
          onValueChange={onDateSelect}
        />
      </CellEditorPopover>
      <span
        data-slot="data-grid-cell-content"
        dir="auto"
        data-invalid={isInvalidDate ? "" : undefined}
        className="data-invalid:text-destructive"
      >
        {formatDateForDisplay(cellValue, cellFormat)}
      </span>
    </DataGridCell>
  );
}

export function FileCell<TData extends RowData>(
  props: DataGridCellProps<TData>,
) {
  const { cell, width, rowHeight, isEditing, readOnly } = props;

  const labelId = React.useId();
  const descriptionId = React.useId();

  const rowId = cell.row.id;
  const columnId = cell.column.id;
  const cellKey = getCellKey(rowId, columnId);
  const rawValue = useCellValue(cell);
  const cellValue = React.useMemo(
    () => getFilesCellValue(rawValue),
    [rawValue],
  );

  const fileMeta = getColumnVariantOptions(cell.column, "file");
  const maxFileSize = fileMeta?.maxFileSize ?? 10 * 1024 * 1024;
  const maxFiles = fileMeta?.maxFiles ?? 10;
  const accept = fileMeta?.accept;
  const multiple = fileMeta?.multiple ?? false;

  const {
    value: uploadingFiles,
    setDraftValue: setUploadingFiles,
    clearDraft: clearUploadingFiles,
  } = useCellDraft<FileCellData[] | null>({ key: cellKey, fallback: null });
  const [deletingIds, setDeletingIds] = React.useState<Set<string>>(new Set());
  const {
    value: error,
    setDraftValue: setError,
    clearDraft: clearError,
  } = useCellDraft<string | null>({ key: cellValue, fallback: null });
  const errorTimeout = useTimeout();

  const files = React.useMemo(
    () => (uploadingFiles ? [...cellValue, ...uploadingFiles] : cellValue),
    [cellValue, uploadingFiles],
  );
  const uploadingIds = React.useMemo(
    () => new Set(uploadingFiles?.map((file) => file.id)),
    [uploadingFiles],
  );
  const isPending = uploadingFiles !== null || deletingIds.size > 0;

  const acceptedTypes = React.useMemo(
    () => (accept ? accept.split(",").map((t) => t.trim()) : null),
    [accept],
  );

  const flashError = React.useCallback(
    (message: string, toastOptions?: ExternalToast) => {
      setError(message);
      toast(message, toastOptions);
      errorTimeout.start(2000, clearError);
    },
    [setError, clearError, errorTimeout],
  );

  const addFiles = React.useCallback(
    async (newFiles: File[]) => {
      if (readOnly || isPending || newFiles.length === 0) return;
      clearError();

      if (maxFiles && cellValue.length + newFiles.length > maxFiles) {
        flashError(`Maximum ${maxFiles} files allowed`);
        return;
      }

      const accepted: { file: File; data: FileCellData }[] = [];
      const rejected: { name: string; reason: string }[] = [];

      for (const file of newFiles) {
        const reason = validateFile(file, maxFileSize, acceptedTypes);
        if (reason) {
          rejected.push({ name: file.name, reason });
          continue;
        }
        accepted.push({
          file,
          data: {
            id: generateId(),
            name: file.name,
            size: file.size,
            type: file.type,
            url: undefined,
          },
        });
      }

      const firstRejected = rejected[0];
      if (firstRejected) {
        const truncatedName =
          firstRejected.name.length > 20
            ? `${firstRejected.name.slice(0, 20)}...`
            : firstRejected.name;

        flashError(firstRejected.reason, {
          description:
            rejected.length === 1
              ? `"${truncatedName}" has been rejected`
              : `"${truncatedName}" and ${rejected.length - 1} more rejected`,
        });
      }

      if (accepted.length === 0) return;

      setUploadingFiles(accepted.map(({ data }) => data));

      let uploadedFiles: FileCellData[];

      if (cell.table.options.uploadFiles) {
        try {
          uploadedFiles = await cell.table.options.uploadFiles({
            files: accepted.map(({ file }) => file),
            rowId,
            columnId,
          });
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : `Failed to upload ${accepted.length} file${accepted.length !== 1 ? "s" : ""}`,
          );
          clearUploadingFiles();
          return;
        }
      } else {
        uploadedFiles = accepted.map(({ file, data }) => ({
          ...data,
          url: createFileObjectUrl(cell.table, file),
        }));
      }

      cell.setValue([
        ...getFilesCellValue(cell.getValue()),
        ...uploadedFiles.filter((file) => file.url !== undefined),
      ]);
      clearUploadingFiles();
    },
    [
      cell,
      cellValue,
      maxFiles,
      maxFileSize,
      acceptedTypes,
      flashError,
      rowId,
      columnId,
      readOnly,
      isPending,
      clearError,
      setUploadingFiles,
      clearUploadingFiles,
    ],
  );

  const deleteFiles = React.useCallback(
    async (fileIds: string[]) => {
      if (readOnly || isPending) return;
      clearError();

      const filesToDelete = cellValue.filter((file) =>
        fileIds.includes(file.id),
      );
      if (filesToDelete.length === 0) return;

      const idsToDelete = new Set(filesToDelete.map((file) => file.id));
      setDeletingIds(idsToDelete);

      if (cell.table.options.deleteFiles) {
        try {
          await cell.table.options.deleteFiles({
            fileIds: [...idsToDelete],
            rowId,
            columnId,
          });
        } catch (error) {
          toast.error(
            error instanceof Error
              ? error.message
              : filesToDelete.length === 1
                ? `Failed to delete ${filesToDelete[0]?.name}`
                : "Failed to delete files",
          );
          setDeletingIds(new Set());
          return;
        }
      }

      cell.setValue(
        getFilesCellValue(cell.getValue()).filter(
          (file) => !idsToDelete.has(file.id),
        ),
      );
      setDeletingIds(new Set());
    },
    [cell, cellValue, rowId, columnId, readOnly, isPending, clearError],
  );

  const containerRef = React.useRef<HTMLDivElement>(null);
  const fileInputRef = React.useRef<HTMLInputElement>(null);
  const dropzoneRef = React.useRef<HTMLDivElement>(null);

  const onDropFiles = React.useCallback(
    (droppedFiles: File[]) => void addFiles(droppedFiles),
    [addFiles],
  );

  const { isDragActive: isDraggingOver, dropTargetProps: cellDropProps } =
    useFileDropTarget(onDropFiles);
  const { isDragActive: isDragging, dropTargetProps: dropzoneDropProps } =
    useFileDropTarget(onDropFiles);

  const onDropzoneClick = React.useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const onDropzoneKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onDropzoneClick();
      }
    },
    [onDropzoneClick],
  );

  const onFileInputChange = React.useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      const selectedFiles = Array.from(event.target.files ?? []);
      void addFiles(selectedFiles);
      event.target.value = "";
    },
    [addFiles],
  );

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      clearError();
      setCellEditing(cell, open, readOnly);
    },
    [cell, readOnly, clearError],
  );

  const onEditorKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "Escape") event.stopPropagation();
    },
    [],
  );

  const getInitialFocus = React.useCallback(() => dropzoneRef.current, []);

  const onCancel = React.useCallback(() => {
    clearError();
    cell.table.stopEditing();
  }, [cell, clearError]);

  const onWrapperKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (isEditing && event.key === " ") {
        event.preventDefault();
        onDropzoneClick();
      }
    },
    [isEditing, onDropzoneClick],
  );

  const lineCount = getLineCount(rowHeight);

  const { visibleItems: visibleFiles, hiddenCount: hiddenFileCount } =
    useBadgeOverflow({
      items: files,
      getLabel: (file) => file.name,
      containerWidth: width,
      lineCount,
      cacheKeyPrefix: "file",
      iconSize: 12,
      maxWidth: 100,
    });

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      {...cellDropProps}
      onCancel={onCancel}
      onKeyDown={onWrapperKeyDown}
      className={cn({
        "ring-1 ring-primary/80 ring-inset": isDraggingOver,
      })}
    >
      <CellEditorPopover
        cell={cell}
        open={isEditing}
        readOnly={readOnly}
        containerRef={containerRef}
        className="w-100"
        onOpenChange={onOpenChange}
        initialFocus={getInitialFocus}
        onKeyDown={onEditorKeyDown}
        overlap
      >
        <div className="flex flex-col gap-2 p-3">
          <span id={labelId} className="sr-only">
            File upload
          </span>
          <div
            role="region"
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            aria-invalid={!!error}
            aria-disabled={isPending}
            data-dragging={isDragging ? "" : undefined}
            data-invalid={error ? "" : undefined}
            data-disabled={isPending ? "" : undefined}
            tabIndex={isDragging || isPending ? -1 : 0}
            className="flex cursor-pointer flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed p-6 transition-colors outline-none hover:bg-accent/30 focus-visible:border-ring/50 data-dragging:border-primary/30 data-dragging:bg-accent/30 data-invalid:border-destructive data-invalid:ring-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50"
            ref={dropzoneRef}
            onClick={onDropzoneClick}
            {...dropzoneDropProps}
            onKeyDown={onDropzoneKeyDown}
          >
            <IconPlaceholder
              lucide="Upload"
              tabler="IconCloudUpload"
              hugeicons="CloudUploadIcon"
              phosphor="CloudArrowUpIcon"
              remixicon="RiUploadCloudLine"
              className="size-8 text-muted-foreground"
            />
            <div className="text-center text-sm">
              <p className="font-medium">
                {isDragging ? "Drop files here" : "Drag files here"}
              </p>
              <p className="text-xs text-muted-foreground">
                or click to browse
              </p>
            </div>
            <p id={descriptionId} className="text-xs text-muted-foreground">
              {maxFileSize
                ? `Max size: ${formatFileSize(maxFileSize)}${maxFiles ? ` • Max ${maxFiles} files` : ""}`
                : maxFiles
                  ? `Max ${maxFiles} files`
                  : "Select files to upload"}
            </p>
          </div>
          <input
            type="file"
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
            multiple={multiple}
            accept={accept}
            className="sr-only"
            ref={fileInputRef}
            onChange={onFileInputChange}
          />
          {files.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-muted-foreground">
                  {files.length} {files.length === 1 ? "file" : "files"}
                </p>
                <Button
                  type="button"
                  variant="ghost"
                  className="h-6 text-xs text-muted-foreground"
                  onClick={() =>
                    void deleteFiles(cellValue.map((file) => file.id))
                  }
                  disabled={isPending}
                >
                  Clear all
                </Button>
              </div>
              <div className="max-h-50 space-y-1 overflow-y-auto">
                {files.map((file) => {
                  const FileIcon = getFileIcon(file.type);
                  const isFileUploading = uploadingIds.has(file.id);
                  const isFileDeleting = deletingIds.has(file.id);
                  const isFilePending = isFileUploading || isFileDeleting;

                  return (
                    <div
                      key={file.id}
                      data-pending={isFilePending ? "" : undefined}
                      className="flex items-center gap-2 rounded-md border bg-muted/50 px-2 py-1.5 data-pending:opacity-60"
                    >
                      {FileIcon && (
                        <FileIcon className="size-4 shrink-0 text-muted-foreground" />
                      )}
                      <div className="flex-1 overflow-hidden">
                        <p className="truncate text-sm">{file.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {isFileUploading
                            ? "Uploading..."
                            : isFileDeleting
                              ? "Deleting..."
                              : formatFileSize(file.size)}
                        </p>
                      </div>
                      <Button
                        aria-label={`Remove ${file.name}`}
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="size-5 rounded-sm"
                        onClick={() => void deleteFiles([file.id])}
                        disabled={isPending}
                      >
                        <IconPlaceholder
                          lucide="X"
                          tabler="IconX"
                          hugeicons="Cancel01Icon"
                          phosphor="XIcon"
                          remixicon="RiCloseLine"
                          className="size-3"
                        />
                      </Button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </CellEditorPopover>
      {isDraggingOver ? (
        <div className="flex items-center justify-center gap-2 text-sm text-primary">
          <IconPlaceholder
            lucide="Upload"
            tabler="IconCloudUpload"
            hugeicons="CloudUploadIcon"
            phosphor="CloudArrowUpIcon"
            remixicon="RiUploadCloudLine"
            className="size-4"
          />
          <span>Drop files here</span>
        </div>
      ) : files.length > 0 ? (
        <div className="flex flex-wrap items-center gap-x-1 overflow-hidden">
          {visibleFiles.map((file) => {
            const isUploading = uploadingIds.has(file.id);

            if (isUploading) {
              return (
                <Skeleton
                  key={file.id}
                  className="mt-0.5 mb-px h-4.25 shrink-0 px-1.5"
                  style={{
                    width: `${Math.min(file.name.length * 8 + 30, 100)}px`,
                  }}
                />
              );
            }

            const FileIcon = getFileIcon(file.type);

            return (
              <Badge
                key={file.id}
                variant="secondary"
                className={cn(CELL_BADGE_CLASS_NAME, "gap-1")}
              >
                {FileIcon && <FileIcon className="size-3 shrink-0" />}
                <span dir="auto" className="max-w-25 truncate">
                  {file.name}
                </span>
              </Badge>
            );
          })}
          {hiddenFileCount > 0 && <OverflowBadge count={hiddenFileCount} />}
        </div>
      ) : null}
    </DataGridCell>
  );
}

interface EditorCellProps<
  TData extends RowData,
> extends DataGridCellProps<TData> {
  children?: React.ReactNode;
}

export function EditorCell<TData extends RowData>({
  children,
  ...props
}: EditorCellProps<TData>) {
  const { cell, isEditing, readOnly } = props;
  const meta = cell.column.columnDef.meta;
  const Editor = meta?.editor;
  const value = useCellValue(cell);
  const pendingDraft = isEditing ? cell.table.getEditingDraft() : null;
  const {
    value: draftValue,
    setDraftValue,
    clearDraft,
  } = useCellDraft<unknown>({
    key: value,
    fallback: pendingDraft ? pendingDraft.value : value,
    enabled: isEditing,
  });
  const containerRef = React.useRef<HTMLDivElement>(null);

  const onValueChange = React.useCallback(
    (newValue: unknown) => {
      cell.table.setEditingDraft(newValue);
      setDraftValue(newValue);
    },
    [cell, setDraftValue],
  );

  const onCommit = React.useCallback(() => {
    cell.table.stopEditing();
  }, [cell]);

  const onCancel = React.useCallback(() => {
    cell.table.discardEditingDraft();
    clearDraft();
    cell.table.stopEditing();
  }, [cell, clearDraft]);

  const onOpenChange = React.useCallback(
    (open: boolean, reason: PopoverOpenChangeReason) => {
      if (!open && reason === "escape-key") {
        onCancel();
      } else {
        setCellEditing(cell, open, readOnly);
      }
    },
    [cell, readOnly, onCancel],
  );

  return (
    <DataGridCell<TData>
      {...props}
      ref={containerRef}
      onCancel={onCancel}
      onMouseDown={isEditing ? onEditingCellMouseDown : undefined}
    >
      {Editor ? (
        <CellEditorPopover
          cell={cell}
          open={isEditing}
          readOnly={readOnly}
          containerRef={containerRef}
          className="min-w-(--anchor-width)"
          onOpenChange={onOpenChange}
          onKeyDown={onCellEditorKeyDown}
        >
          <Editor
            value={draftValue}
            pendingChar={isEditing ? getPendingChar(cell) : null}
            onValueChange={onValueChange}
            onCommit={onCommit}
            onCancel={onCancel}
          />
        </CellEditorPopover>
      ) : null}
      {children ?? (
        <span data-slot="data-grid-cell-content" dir="auto">
          {serializeCellValue(value, meta)}
        </span>
      )}
    </DataGridCell>
  );
}

interface CellEditorStyle extends React.CSSProperties {
  top: number;
  left: number;
  maxWidth?: number;
  "--anchor-width": string;
}

interface CellEditorPopoverProps<TData extends RowData> extends Omit<
  React.ComponentProps<typeof PopoverContent>,
  | "side"
  | "align"
  | "alignOffset"
  | "sideOffset"
  | "anchor"
  | "container"
  | "inline"
  | "style"
> {
  cell: DataGridCellProps<TData>["cell"];
  open: boolean;
  readOnly: boolean;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onOpenChange?: (open: boolean, reason: PopoverOpenChangeReason) => void;
  overlap?: boolean;
}

function CellEditorPopover<TData extends RowData>({
  cell,
  open,
  readOnly,
  containerRef,
  onOpenChange,
  overlap,
  className,
  onKeyDown,
  ...props
}: CellEditorPopoverProps<TData>) {
  const onEditorOpenChange = useStableCallback(
    (nextOpen: boolean, reason: PopoverOpenChangeReason) => {
      if (onOpenChange) {
        onOpenChange(nextOpen, reason);
      } else {
        setCellEditing(cell, nextOpen, readOnly);
      }
    },
  );

  const { onPopoverOpenChange, onFinalFocus } = useCellEditorDismiss({
    containerRef,
    onOpenChange: onEditorOpenChange,
  });

  const editorLayer = React.use(DataGridEditorLayerContext)?.element;
  const [editorStyle, setEditor] = useCellEditorPosition(containerRef, overlap);

  const onEditorKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      onKeyDown?.(event);
      // The cell commits on Tab, so the popover must not close on it first.
      if (event.key === "Tab") event.preventDefault();
    },
    [onKeyDown],
  );

  return (
    <Popover open={open} onOpenChange={onPopoverOpenChange}>
      {editorLayer &&
        createPortal(
          <PopoverContent
            ref={setEditor}
            aria-label={getColumnLabel(cell.column)}
            data-grid-cell-editor=""
            inline
            style={editorStyle}
            className={cn(
              CELL_EDITOR_CLASS_NAME,
              overlap && "shadow-none ring-ring",
              className,
            )}
            finalFocus={onFinalFocus}
            onKeyDown={onEditorKeyDown}
            {...props}
          />,
          editorLayer,
        )}
    </Popover>
  );
}

interface OverflowBadgeProps {
  count: number;
}

function OverflowBadge({ count }: OverflowBadgeProps) {
  return (
    <Badge
      variant="outline"
      dir="ltr"
      className={cn(CELL_BADGE_CLASS_NAME, "text-muted-foreground")}
    >
      +{count}
    </Badge>
  );
}

interface UseEditableTextOptions<
  TData extends RowData,
> extends DataGridCellProps<TData> {
  parse?: (text: string) => string | null;
}

function useEditableText<TData extends RowData>({
  cell,
  isEditing,
  readOnly,
  parse = parsePlainText,
}: UseEditableTextOptions<TData>) {
  const initialValue = getTextCellValue(useCellValue(cell));
  const { value, setDraftValue, clearDraft } = useCellDraft({
    key: initialValue,
    fallback: initialValue,
    enabled: isEditing,
  });
  const textRef = React.useRef<HTMLDivElement>(null);
  const prevIsEditingRef = React.useRef(false);

  useIsoLayoutEffect(() => {
    const element = textRef.current;
    if (!isEditing && element && element.textContent !== initialValue) {
      element.textContent = initialValue;
    }
  }, [initialValue, isEditing]);

  React.useEffect(() => {
    const wasEditing = prevIsEditingRef.current;
    prevIsEditingRef.current = isEditing;
    const element = textRef.current;
    if (!element) return;

    if (isEditing && !wasEditing) {
      element.focus();

      if (!element.textContent && value) {
        element.textContent = value;
      }

      const pendingChar = getPendingChar(cell);
      if (pendingChar) {
        replaceEditableText(element, pendingChar);
      } else if (element.textContent) {
        moveCaretToEnd(element);
      }
    } else if (!isEditing && wasEditing) {
      element.scrollLeft = 0;
    }
  }, [cell, isEditing, value]);

  const onSave = React.useCallback(
    (options?: StopEditingOptions) => {
      const value = parse(textRef.current?.textContent ?? "");
      if (!readOnly && value !== parse(initialValue)) {
        cell.setValue(value);
      }
      clearDraft();
      cell.table.stopEditing(options);
    },
    [cell, parse, initialValue, readOnly, clearDraft],
  );

  const onBlur = React.useCallback(() => onSave(), [onSave]);

  const onInput = React.useCallback(
    (event: React.InputEvent<HTMLDivElement>) => {
      setDraftValue(event.currentTarget.textContent ?? "");
    },
    [setDraftValue],
  );

  const onCancel = React.useCallback(() => {
    clearDraft();
    const element = textRef.current;
    if (!element) return;
    // Blurring saves the DOM text, so the typed text is undone first.
    element.textContent = initialValue;
    element.blur();
  }, [initialValue, clearDraft]);

  const onKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (!isEditing) return;
      const edge = getInlineNavigationEdge(event);
      if (!edge) return;
      event.preventDefault();
      event.stopPropagation();
      moveCaretToEdge(event.currentTarget, edge, event.shiftKey);
    },
    [isEditing],
  );

  return {
    value,
    onCommit: onSave,
    onCancel,
    textProps: {
      ref: textRef,
      isEditing,
      label: getColumnLabel(cell.column),
      value,
      onBlur,
      onInput,
      onKeyDown,
    },
  };
}

function parsePlainText(text: string) {
  return text;
}

function parseUrlText(text: string) {
  return text.trim() || null;
}

interface EditableTextProps extends React.ComponentProps<"div"> {
  isEditing: boolean;
  label: string;
  value: string;
}

function EditableText({
  isEditing,
  label,
  value,
  className,
  ...props
}: EditableTextProps) {
  return (
    <div
      role={isEditing ? "textbox" : undefined}
      aria-label={isEditing ? label : undefined}
      data-slot="data-grid-cell-content"
      dir="auto"
      contentEditable={isEditing}
      tabIndex={-1}
      suppressContentEditableWarning
      {...props}
      className={cn(
        "size-full overflow-hidden outline-none",
        {
          "whitespace-nowrap **:inline **:whitespace-nowrap [&_br]:hidden":
            isEditing,
        },
        className,
      )}
    >
      {isEditing ? "" : value}
    </div>
  );
}

interface UseCellDraftOptions<TValue> {
  key: unknown;
  fallback: TValue;
  enabled?: boolean;
}

function useCellDraft<TValue>({
  key,
  fallback,
  enabled = true,
}: UseCellDraftOptions<TValue>) {
  const [draft, setDraft] = React.useState<{
    key: unknown;
    value: TValue;
  } | null>(null);
  const value =
    enabled && draft !== null && draft.key === key ? draft.value : fallback;

  const setDraftValue = React.useCallback(
    (newValue: TValue) => setDraft({ key, value: newValue }),
    [key],
  );

  const clearDraft = React.useCallback(() => setDraft(null), []);

  return { value, setDraftValue, clearDraft };
}

interface UseCellEditorDismissOptions {
  containerRef: React.RefObject<HTMLDivElement | null>;
  onOpenChange: (open: boolean, reason: PopoverOpenChangeReason) => void;
}

function useCellEditorPosition(
  anchorRef: React.RefObject<HTMLElement | null>,
  overlap = false,
) {
  const setIsEditorBehindPinned = React.use(
    DataGridEditorLayerContext,
  )?.setIsEditorBehindPinned;
  const [editor, setEditor] = React.useState<HTMLElement | null>(null);
  const [style, setStyle] = React.useState<CellEditorStyle>();

  useIsoLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (!editor || !anchor) return;
    // The editor renders in a layer beside the rows, so the cell claims it.
    anchor.setAttribute("aria-owns", editor.id);

    const grid = anchor.closest<HTMLElement>('[role="grid"]');
    let origin: ReturnType<typeof getCellEditorOrigin>;
    let placement = DEFAULT_CELL_EDITOR_PLACEMENT;
    const position = () => {
      const origin = editor.offsetParent?.getBoundingClientRect();
      if (!origin) return;
      const { side, alignOffset, maxWidth } = placement;
      const rect = anchor.getBoundingClientRect();
      const cell = new DOMRect(
        rect.left + anchor.clientLeft,
        rect.top + anchor.clientTop,
        anchor.clientWidth,
        anchor.clientHeight,
      );
      const isRtl = getComputedStyle(anchor).direction === "rtl";
      const top =
        side === "bottom"
          ? overlap
            ? cell.top
            : cell.bottom
          : (overlap ? cell.bottom : cell.top) - editor.offsetHeight;
      const left = isRtl
        ? cell.right - alignOffset - editor.offsetWidth
        : cell.left + alignOffset;
      const next: CellEditorStyle = {
        top: Math.round(top - origin.top),
        left: Math.round(left - origin.left),
        maxWidth,
        "--anchor-width": `${cell.width}px`,
      };
      setStyle((prev) =>
        prev?.top === next.top &&
        prev.left === next.left &&
        prev.maxWidth === next.maxWidth &&
        prev["--anchor-width"] === next["--anchor-width"]
          ? prev
          : next,
      );
    };
    const place = () => {
      placement = getCellEditorPlacement({
        anchor,
        editor,
        overlap,
        origin,
      });
      setIsEditorBehindPinned?.(placement.isBehindPinned);
      position();
    };

    place();
    const resizeObserver = new ResizeObserver(() => {
      origin = getCellEditorOrigin(grid, origin);
      place();
    });
    resizeObserver.observe(editor);
    resizeObserver.observe(anchor);
    // Rows and columns move the cell through style changes, not resizes.
    const mutationObserver = new MutationObserver(position);
    const row = anchor.closest('[data-slot="data-grid-row"]');
    if (row) {
      mutationObserver.observe(row, {
        attributes: true,
        attributeFilter: ["style"],
        subtree: true,
      });
    }
    // Pinned cells stay put while the layer scrolls with the rows.
    const onScroll = () => flushSync(position);
    grid?.addEventListener("scroll", onScroll, { passive: true });
    if (grid) resizeObserver.observe(grid);
    return () => {
      resizeObserver.disconnect();
      mutationObserver.disconnect();
      grid?.removeEventListener("scroll", onScroll);
      anchor.removeAttribute("aria-owns");
      setIsEditorBehindPinned?.(false);
    };
  }, [anchorRef, editor, overlap, setIsEditorBehindPinned]);

  return [style, setEditor] as const;
}

function useCellEditorDismiss({
  containerRef,
  onOpenChange,
}: UseCellEditorDismissOptions) {
  const onPopoverOpenChange = React.useCallback(
    (open: boolean, details: ChangeDetails<PopoverOpenChangeReason>) => {
      const target = details.event ? getTarget(details.event) : null;
      if (
        details.reason === "outside-press" &&
        target instanceof Element &&
        contains(containerRef.current, target)
      ) {
        details.cancel();
        return;
      }
      onOpenChange(open, details.reason);
    },
    [containerRef, onOpenChange],
  );

  const onFinalFocus = React.useCallback(() => {
    const container = containerRef.current;
    const grid = container?.closest('[role="grid"]');
    const active = activeElement(ownerDocument(container));
    if (active !== ownerDocument(container).body && contains(grid, active)) {
      return active instanceof HTMLElement ? active : null;
    }
    const focusedCell = grid?.querySelector<HTMLElement>(
      '[data-slot="data-grid-cell"][data-focused]',
    );
    return focusedCell ? getCellFocusTarget(focusedCell) : container;
  }, [containerRef]);

  return { onPopoverOpenChange, onFinalFocus };
}

function setCellEditing<TData extends RowData>(
  cell: DataGridCellProps<TData>["cell"],
  open: boolean,
  readOnly: boolean,
) {
  if (open && !readOnly) {
    cell.startEditing();
  } else {
    cell.table.stopEditing();
  }
}

function getPendingChar<TData extends RowData>(
  cell: DataGridCellProps<TData>["cell"],
) {
  return cell.table.getEditingCell()?.pendingChar ?? null;
}

function onEditingCellMouseDown(event: React.MouseEvent) {
  if (
    event.target instanceof Element &&
    contains(event.currentTarget, event.target)
  ) {
    event.preventDefault();
  }
}

function onCellEditorKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
  if (event.key === "Tab" || event.key === "Enter") event.stopPropagation();
}

function getInlineNavigationEdge(
  event: React.KeyboardEvent,
): "start" | "end" | null {
  if (event.nativeEvent.isComposing || event.altKey) return null;
  if (event.key === "Home") return "start";
  if (event.key === "End") return "end";
  if (event.ctrlKey || event.metaKey) return null;
  if (event.key === "PageUp") return "start";
  if (event.key === "PageDown") return "end";
  return null;
}

function getOptionLabel(options: ColumnSelectOption[], value: string) {
  return options.find((option) => option.value === value)?.label ?? value;
}

function validateFile(
  file: File,
  maxFileSize: number,
  acceptedTypes: string[] | null,
): string | null {
  if (maxFileSize && file.size > maxFileSize) {
    return `File size exceeds ${formatFileSize(maxFileSize)}`;
  }
  if (acceptedTypes) {
    const fileExtension = `.${file.name.split(".").pop()}`;
    const isAccepted = acceptedTypes.some((type) => {
      if (type.endsWith("/*")) {
        const baseType = type.slice(0, -2);
        return file.type.startsWith(`${baseType}/`);
      }
      if (type.startsWith(".")) {
        return fileExtension.toLowerCase() === type.toLowerCase();
      }
      return file.type === type;
    });
    if (!isAccepted) {
      return "File type not accepted";
    }
  }
  return null;
}

function useFileDropTarget(onDropFiles: (files: File[]) => void) {
  const [isDragActive, setIsDragActive] = React.useState(false);

  const onDragEnter = React.useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (event.dataTransfer.types.includes("Files")) {
      setIsDragActive(true);
    }
  }, []);

  const onDragLeave = React.useCallback((event: React.DragEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (getIsDragLeaving(event)) setIsDragActive(false);
  }, []);

  const onDrop = React.useCallback(
    (event: React.DragEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setIsDragActive(false);

      const droppedFiles = Array.from(event.dataTransfer.files);
      if (droppedFiles.length > 0) {
        onDropFiles(droppedFiles);
      }
    },
    [onDropFiles],
  );

  return {
    isDragActive,
    dropTargetProps: {
      onDragEnter,
      onDragLeave,
      onDragOver: onFileDragOver,
      onDrop,
    },
  };
}

function getIsDragLeaving(event: React.DragEvent) {
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.clientX;
  const y = event.clientY;
  return x <= rect.left || x >= rect.right || y <= rect.top || y >= rect.bottom;
}

function onFileDragOver(event: React.DragEvent) {
  event.preventDefault();
  event.stopPropagation();
}

function toastDangerousUrl() {
  toast.error("Invalid URL", {
    description:
      "URL contains a dangerous protocol (javascript:, data:, vbscript:, or file:)",
  });
}
