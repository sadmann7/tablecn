"use client";

import { useIsHydrated } from "@base-ui/utils/hydration";
import { useMergedRefs } from "@base-ui/utils/useMergedRefs";
import {
  type Active,
  type Announcements,
  closestCenter,
  closestCorners,
  defaultDropAnimationSideEffects,
  DndContext,
  type DndContextProps,
  type DragEndEvent,
  type DraggableAttributes,
  type DraggableSyntheticListeners,
  DragOverlay,
  type DragStartEvent,
  type DropAnimation,
  KeyboardSensor,
  type KeyboardSensorOptions,
  MouseSensor,
  type Over,
  type ScreenReaderInstructions,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  restrictToHorizontalAxis,
  restrictToParentElement,
  restrictToVerticalAxis,
} from "@dnd-kit/modifiers";
import {
  arrayMove,
  horizontalListSortingStrategy,
  SortableContext,
  type SortableContextProps,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS, isKeyboardEvent } from "@dnd-kit/utilities";
import { bindPersistentLayer } from "@ui-sdk/core";
import {
  mergeProps,
  renderElement,
  type RenderProp,
} from "@ui-sdk/react/primitive";
import { cn } from "cn";
import * as React from "react";
import * as ReactDOM from "react-dom";

const orientationConfig = {
  vertical: {
    modifiers: [restrictToVerticalAxis, restrictToParentElement],
    strategy: verticalListSortingStrategy,
    collisionDetection: closestCenter,
  },
  horizontal: {
    modifiers: [restrictToHorizontalAxis, restrictToParentElement],
    strategy: horizontalListSortingStrategy,
    collisionDetection: closestCenter,
  },
  mixed: {
    modifiers: [restrictToParentElement],
    strategy: undefined,
    collisionDetection: closestCorners,
  },
};

const orientationKeys = {
  vertical: "up and down arrow keys",
  horizontal: "left and right arrow keys",
  mixed: "arrow keys",
};

const ROOT_NAME = "Sortable";
const CONTENT_NAME = "SortableContent";
const ITEM_NAME = "SortableItem";
const ITEM_HANDLE_NAME = "SortableItemHandle";
const OVERLAY_NAME = "SortableOverlay";

interface SortableRootContextValue<T> {
  id: string;
  items: UniqueIdentifier[];
  modifiers: DndContextProps["modifiers"];
  strategy: SortableContextProps["strategy"];
  activeId: UniqueIdentifier | null;
  setActiveId: (id: UniqueIdentifier | null) => void;
  getItemValue: (item: T) => UniqueIdentifier;
  flatCursor: boolean;
}

const SortableRootContext =
  React.createContext<SortableRootContextValue<unknown> | null>(null);

function useSortableContext(consumerName: string) {
  const context = React.useContext(SortableRootContext);
  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ROOT_NAME}\``);
  }
  return context;
}

interface GetItemValue<T> {
  /**
   * Callback that returns a unique identifier for each sortable item. Required for array of objects.
   * @example getItemValue={(item) => item.id}
   */
  getItemValue: (item: T) => UniqueIdentifier;
}

type SortableProps<T> = DndContextProps &
  (T extends object ? GetItemValue<T> : Partial<GetItemValue<T>>) & {
    value: T[];
    onValueChange?: (items: T[]) => void;
    onMove?: (
      event: DragEndEvent & { activeIndex: number; overIndex: number },
    ) => void;
    strategy?: SortableContextProps["strategy"];
    orientation?: "horizontal" | "vertical" | "mixed";
    flatCursor?: boolean;
    getItemLabel?: (item: T) => string;
  };

function Sortable<T>(props: SortableProps<T>) {
  const {
    value,
    onValueChange,
    collisionDetection,
    modifiers,
    strategy,
    onMove,
    orientation = "vertical",
    flatCursor = false,
    getItemValue: getItemValueProp,
    getItemLabel: getItemLabelProp,
    accessibility,
    onDragStart: onDragStartProp,
    onDragEnd: onDragEndProp,
    onDragCancel: onDragCancelProp,
    ...sortableProps
  } = props;

  const id = React.useId();
  const [activeId, setActiveId] = React.useState<UniqueIdentifier | null>(null);
  const isKeyboardDragRef = React.useRef(false);
  const overIndexRef = React.useRef<number | undefined>(undefined);

  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: { distance: 4 },
    }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, keyboardSensorOptions),
  );
  const config = React.useMemo(
    () => orientationConfig[orientation],
    [orientation],
  );

  const getItemValue = React.useCallback(
    (item: T): UniqueIdentifier => {
      if (typeof item === "object" && !getItemValueProp) {
        throw new Error(
          "`getItemValue` is required when using array of objects",
        );
      }
      return getItemValueProp
        ? getItemValueProp(item)
        : (item as UniqueIdentifier);
    },
    [getItemValueProp],
  );

  const items = React.useMemo(() => {
    return value.map((item) => getItemValue(item));
  }, [value, getItemValue]);

  const onDragStart = React.useCallback(
    (event: DragStartEvent) => {
      onDragStartProp?.(event);

      isKeyboardDragRef.current = isKeyboardEvent(event.activatorEvent);
      setActiveId(event.active.id);
    },
    [onDragStartProp],
  );

  const onDragEnd = React.useCallback(
    (event: DragEndEvent) => {
      onDragEndProp?.(event);
      setActiveId(null);

      const { active, over } = event;
      if (!over || active.id === over.id) return;

      const activeIndex = value.findIndex(
        (item) => getItemValue(item) === active.id,
      );
      const overIndex = value.findIndex(
        (item) => getItemValue(item) === over.id,
      );
      if (activeIndex === -1 || overIndex === -1) return;

      if (onMove) {
        onMove({ ...event, activeIndex, overIndex });
      } else {
        onValueChange?.(arrayMove(value, activeIndex, overIndex));
      }
    },
    [value, onValueChange, onMove, getItemValue, onDragEndProp],
  );

  const onDragCancel = React.useCallback(
    (event: DragEndEvent) => {
      onDragCancelProp?.(event);
      setActiveId(null);
    },
    [onDragCancelProp],
  );

  const announcements: Announcements = React.useMemo(() => {
    const total = value.length;

    function getLabel(id: UniqueIdentifier) {
      const item = value.find((item) => getItemValue(item) === id);
      if (item === undefined || !getItemLabelProp) return String(id);
      return getItemLabelProp(item);
    }

    function getIndex(entry: Active | Over | null): number | undefined {
      return entry?.data.current?.sortable?.index;
    }

    return {
      onDragStart({ active }) {
        const index = getIndex(active) ?? 0;
        overIndexRef.current = index;
        const message = `Grabbed ${getLabel(active.id)}, position ${index + 1} of ${total}.`;
        if (!isKeyboardDragRef.current) return message;
        return `${message} Use the ${orientationKeys[orientation]} to move it, Space or Enter to drop it, or Escape to cancel.`;
      },
      onDragOver({ active, over }) {
        const overIndex = getIndex(over);
        if (overIndex === overIndexRef.current) return undefined;
        overIndexRef.current = overIndex;
        if (overIndex === undefined) {
          return `${getLabel(active.id)} is outside the list.`;
        }
        return `${getLabel(active.id)}, position ${overIndex + 1} of ${total}.`;
      },
      onDragEnd({ active, over }) {
        const overIndex = getIndex(over);
        if (overIndex === undefined) {
          return `Dropped ${getLabel(active.id)}. It stays at position ${(getIndex(active) ?? 0) + 1} of ${total}.`;
        }
        return `Dropped ${getLabel(active.id)} at position ${overIndex + 1} of ${total}.`;
      },
      onDragCancel({ active }) {
        return `Cancelled. ${getLabel(active.id)} is back at position ${(getIndex(active) ?? 0) + 1} of ${total}.`;
      },
    };
  }, [value, getItemValue, getItemLabelProp, orientation]);

  const screenReaderInstructions: ScreenReaderInstructions = React.useMemo(
    () => ({
      draggable: `To pick up an item, press Space or Enter. Use the ${orientationKeys[orientation]} to move it, Space or Enter to drop it, or Escape to cancel.`,
    }),
    [orientation],
  );

  const contextValue = React.useMemo(
    () => ({
      id,
      items,
      modifiers: modifiers ?? config.modifiers,
      strategy: strategy ?? config.strategy,
      activeId,
      setActiveId,
      getItemValue,
      flatCursor,
    }),
    [
      id,
      items,
      modifiers,
      strategy,
      config.modifiers,
      config.strategy,
      activeId,
      getItemValue,
      flatCursor,
    ],
  );

  return (
    <SortableRootContext.Provider
      value={contextValue as SortableRootContextValue<unknown>}
    >
      <DndContext
        collisionDetection={collisionDetection ?? config.collisionDetection}
        modifiers={modifiers ?? config.modifiers}
        sensors={sensors}
        {...sortableProps}
        id={id}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={onDragCancel}
        accessibility={{
          announcements,
          screenReaderInstructions,
          ...accessibility,
        }}
      />
    </SortableRootContext.Provider>
  );
}

const SortableContentContext = React.createContext<boolean>(false);

interface SortableContentProps extends React.ComponentProps<"div"> {
  render?: RenderProp<{ slot: string }>;
  strategy?: SortableContextProps["strategy"];
  children: React.ReactNode;
  withoutSlot?: boolean;
}

function SortableContent(props: SortableContentProps) {
  const {
    strategy: strategyProp,
    withoutSlot,
    children,
    className,
    render,
    ...contentProps
  } = props;

  const context = useSortableContext(CONTENT_NAME);

  return (
    <SortableContentContext.Provider value={true}>
      <SortableContext
        items={context.items}
        strategy={strategyProp ?? context.strategy}
      >
        {withoutSlot
          ? children
          : renderElement(
              "div",
              mergeProps(
                { "data-slot": "sortable-content", className, children },
                contentProps,
              ),
              render,
              { slot: "sortable-content" },
            )}
      </SortableContext>
    </SortableContentContext.Provider>
  );
}

interface SortableItemContextValue {
  id: string;
  attributes: DraggableAttributes;
  listeners: DraggableSyntheticListeners | undefined;
  setActivatorNodeRef: (node: HTMLElement | null) => void;
  isDragging?: boolean;
  disabled?: boolean;
}

const SortableItemContext =
  React.createContext<SortableItemContextValue | null>(null);

function useSortableItemContext(consumerName: string) {
  const context = React.useContext(SortableItemContext);
  if (!context) {
    throw new Error(`\`${consumerName}\` must be used within \`${ITEM_NAME}\``);
  }
  return context;
}

interface SortableItemState {
  slot: string;
  disabled: boolean;
  dragging: boolean;
}

interface SortableItemProps extends React.ComponentProps<"div"> {
  render?: RenderProp<SortableItemState>;
  value: UniqueIdentifier;
  asHandle?: boolean;
  disabled?: boolean;
}

function SortableItem(props: SortableItemProps) {
  const {
    value,
    style,
    asHandle,
    disabled,
    className,
    render,
    ref,
    id: idProp,
    ...itemProps
  } = props;

  const inSortableContent = React.useContext(SortableContentContext);
  const inSortableOverlay = React.useContext(SortableOverlayContext);

  if (!inSortableContent && !inSortableOverlay) {
    throw new Error(
      `\`${ITEM_NAME}\` must be used within \`${CONTENT_NAME}\` or \`${OVERLAY_NAME}\``,
    );
  }

  if (value === "") {
    throw new Error(`\`${ITEM_NAME}\` value cannot be an empty string`);
  }

  const context = useSortableContext(ITEM_NAME);
  const instanceId = React.useId();
  const id = idProp ?? instanceId;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: value, disabled });

  const onNodeRefChange = React.useCallback(
    (node: HTMLElement | null) => {
      setNodeRef(node);
      if (asHandle && !disabled) setActivatorNodeRef(node);
    },
    [disabled, asHandle, setNodeRef, setActivatorNodeRef],
  );

  const composedRef = useMergedRefs(ref, onNodeRefChange);

  const composedStyle = React.useMemo<React.CSSProperties>(() => {
    return {
      transform: CSS.Translate.toString(transform),
      transition,
      ...style,
    };
  }, [transform, transition, style]);

  const itemContext = React.useMemo<SortableItemContextValue>(
    () => ({
      id,
      attributes,
      listeners,
      setActivatorNodeRef,
      isDragging,
      disabled,
    }),
    [id, attributes, listeners, setActivatorNodeRef, isDragging, disabled],
  );

  const handleProps =
    asHandle && !disabled ? { ...attributes, ...listeners } : undefined;

  const element = renderElement(
    "div",
    mergeProps(
      {
        "data-slot": "sortable-item",
        "data-disabled": disabled ? "" : undefined,
        "data-dragging": isDragging ? "" : undefined,
        id,
        ref: composedRef,
        style: composedStyle,
        className: cn(
          "focus-visible:ring-1 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:outline-hidden",
          {
            "touch-none select-none": asHandle,
            "cursor-default": context.flatCursor,
            "data-dragging:cursor-grabbing": !context.flatCursor,
            "cursor-grab": !isDragging && asHandle && !context.flatCursor,
            "opacity-50": isDragging,
            "pointer-events-none opacity-50": disabled,
          },
          className,
        ),
      },
      itemProps,
      handleProps ?? {},
    ),
    render,
    { slot: "sortable-item", disabled: !!disabled, dragging: isDragging },
  );

  return (
    <SortableItemContext.Provider value={itemContext}>
      {element}
    </SortableItemContext.Provider>
  );
}

interface SortableItemHandleProps extends React.ComponentProps<"button"> {
  render?: RenderProp<SortableItemState>;
}

function SortableItemHandle(props: SortableItemHandleProps) {
  const { disabled, className, render, ref, ...itemHandleProps } = props;

  const context = useSortableContext(ITEM_HANDLE_NAME);
  const itemContext = useSortableItemContext(ITEM_HANDLE_NAME);

  const isDisabled = disabled ?? itemContext.disabled;

  const { setActivatorNodeRef } = itemContext;

  const onActivatorNodeRef = React.useCallback(
    (node: HTMLElement | null) => {
      if (isDisabled) return;
      setActivatorNodeRef(node);
    },
    [isDisabled, setActivatorNodeRef],
  );

  const composedRef = useMergedRefs(ref, onActivatorNodeRef);

  const handleProps = isDisabled
    ? undefined
    : { ...itemContext.attributes, ...itemContext.listeners };

  return renderElement(
    "button",
    mergeProps(
      {
        "data-slot": "sortable-item-handle",
        "data-disabled": isDisabled ? "" : undefined,
        "data-dragging": itemContext.isDragging ? "" : undefined,
        type: "button",
        "aria-controls": itemContext.id,
        ref: composedRef,
        disabled: isDisabled,
        className: cn(
          "select-none disabled:pointer-events-none disabled:opacity-50",
          context.flatCursor
            ? "cursor-default"
            : "cursor-grab data-dragging:cursor-grabbing",
          className,
        ),
      },
      itemHandleProps,
      handleProps ?? {},
    ),
    render,
    {
      slot: "sortable-item-handle",
      disabled: !!isDisabled,
      dragging: !!itemContext.isDragging,
    },
  );
}

const SortableOverlayContext = React.createContext(false);

const dropAnimation: DropAnimation = {
  sideEffects: defaultDropAnimationSideEffects({
    styles: {
      active: {
        opacity: "0.4",
      },
    },
  }),
};

// CSS media queries can't turn off motion that starts from a script.
function getPrefersReducedMotion() {
  return (
    typeof matchMedia === "function" &&
    matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

const keyboardSensorOptions: KeyboardSensorOptions = {
  coordinateGetter: sortableKeyboardCoordinates,
  get scrollBehavior() {
    return getPrefersReducedMotion() ? "auto" : "smooth";
  },
};

interface SortableOverlayProps extends Omit<
  React.ComponentProps<typeof DragOverlay>,
  "children"
> {
  container?: Element | DocumentFragment | null;
  children?:
    | ((params: { value: UniqueIdentifier }) => React.ReactNode)
    | React.ReactNode;
}

function SortableOverlay(props: SortableOverlayProps) {
  const { container: containerProp, children, ...overlayProps } = props;

  const context = useSortableContext(OVERLAY_NAME);

  const mounted = useIsHydrated();
  const isDragging = context.activeId !== null;

  const onLayerRef = React.useCallback(
    (node: HTMLDivElement | null) => {
      if (!node?.showPopover) return;
      node.showPopover();
      const release = bindPersistentLayer(node);
      return () => {
        release();
        node.hidePopover();
      };
    },
    // oxlint-disable-next-line react-hooks/exhaustive-deps -- reshowing on each drag raises the layer above popups opened since.
    [isDragging],
  );

  const container =
    containerProp ?? (mounted ? globalThis.document?.body : null);

  if (!container) return null;

  return ReactDOM.createPortal(
    <div
      ref={onLayerRef}
      popover="manual"
      data-slot="sortable-overlay"
      className="inset-auto m-0 size-0 overflow-visible border-0 bg-transparent p-0"
    >
      <DragOverlay
        dropAnimation={getPrefersReducedMotion() ? null : dropAnimation}
        modifiers={context.modifiers}
        className={cn(!context.flatCursor && "cursor-grabbing")}
        {...overlayProps}
      >
        <SortableOverlayContext.Provider value={true}>
          {context.activeId
            ? typeof children === "function"
              ? children({ value: context.activeId })
              : children
            : null}
        </SortableOverlayContext.Provider>
      </DragOverlay>
    </div>,
    container,
  );
}

export {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
  type SortableProps,
};
