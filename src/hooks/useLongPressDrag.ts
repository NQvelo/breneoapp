import { useCallback, useEffect, useRef, useState } from "react";
import type { DragEvent, MouseEvent, TouchEvent } from "react";

const LONG_PRESS_DELAY_MS = 400;
const MOVE_CANCEL_THRESHOLD_PX = 10;

interface GrabOffset {
  x: number;
  y: number;
  left: number;
  top: number;
}

interface DropPosition {
  columnId: string;
  beforeId: string | null;
}

function getDropPosition(
  column: HTMLElement,
  itemId: string,
  clientY: number,
  columnId: string,
): DropPosition {
  const cards = Array.from(
    column.querySelectorAll<HTMLElement>("[data-management-item]"),
  ).filter((card) => card.dataset.managementItem !== itemId);
  const beforeCard = cards.find((card) => {
    const bounds = card.getBoundingClientRect();
    return clientY < bounds.top + bounds.height / 2;
  });

  return {
    columnId,
    beforeId: beforeCard?.dataset.managementItem ?? null,
  };
}

export function useLongPressDrag(
  enabled: boolean,
  onDrop: (itemId: string, columnId: string, beforeId: string | null) => void,
) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [nativeDraggingId, setNativeDraggingId] = useState<string | null>(null);
  const [dropPosition, setDropPosition] = useState<DropPosition | null>(null);
  const [draggedHeight, setDraggedHeight] = useState<number | null>(null);
  const nativePreviewRef = useRef<HTMLElement | null>(null);
  const touchPreviewRef = useRef<HTMLElement | null>(null);
  const nativeDraggingIdRef = useRef<string | null>(null);
  const draggingIdRef = useRef<string | null>(null);
  const dropPositionRef = useRef<DropPosition | null>(null);
  const startPointRef = useRef<{ x: number; y: number } | null>(null);
  const grabOffsetRef = useRef<GrabOffset | null>(null);
  const latestTouchRef = useRef<{ x: number; y: number } | null>(null);
  const touchMoveFrameRef = useRef<number | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clickResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const suppressClickRef = useRef(false);
  const onDropRef = useRef(onDrop);
  onDropRef.current = onDrop;

  const clearLongPressTimer = useCallback(() => {
    if (longPressTimerRef.current) {
      clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  }, []);

  const updateDropPosition = useCallback((position: DropPosition | null) => {
    const previous = dropPositionRef.current;
    if (
      previous?.columnId === position?.columnId &&
      previous?.beforeId === position?.beforeId
    ) {
      return;
    }
    dropPositionRef.current = position;
    setDropPosition(position);
  }, []);

  const updateTouchDropPosition = useCallback(
    (clientX: number, clientY: number, itemId: string) => {
      const column = document
        .elementFromPoint(clientX, clientY)
        ?.closest<HTMLElement>("[data-management-column]");
      const columnId = column?.dataset.managementColumn;
      if (!column || !columnId) {
        updateDropPosition(null);
        return;
      }

      updateDropPosition(
        getDropPosition(column, itemId, clientY, columnId),
      );
    },
    [updateDropPosition],
  );

  const onTouchStart = useCallback(
    (event: TouchEvent<HTMLElement>, itemId: string) => {
      if (!enabled || event.touches.length !== 1) return;
      if ((event.target as Element).closest("button, a, input, textarea, select")) {
        return;
      }

      const touch = event.touches[0];
      const bounds = event.currentTarget.getBoundingClientRect();
      const draggedElement = event.currentTarget;
      const initialPosition = {
        left: bounds.left,
        top: bounds.top,
        width: bounds.width,
        height: bounds.height,
      };
      const sourceColumn = event.currentTarget
        .closest<HTMLElement>("[data-management-column]")
        ?.dataset.managementColumn;
      startPointRef.current = { x: touch.clientX, y: touch.clientY };
      grabOffsetRef.current = {
        x: touch.clientX - bounds.left,
        y: touch.clientY - bounds.top,
        left: bounds.left,
        top: bounds.top,
      };
      clearLongPressTimer();
      longPressTimerRef.current = setTimeout(() => {
        draggingIdRef.current = itemId;
        setDraggingId(itemId);
        setDraggedHeight(initialPosition.height);
        const preview = draggedElement.cloneNode(true) as HTMLElement;
        Object.assign(preview.style, {
          position: "fixed",
          left: `${initialPosition.left}px`,
          top: `${initialPosition.top}px`,
          width: `${initialPosition.width}px`,
          margin: "0",
          zIndex: "1000",
          pointerEvents: "none",
          willChange: "transform",
          transform: "scale(1.015)",
          transformOrigin: `${grabOffsetRef.current?.x ?? 0}px ${grabOffsetRef.current?.y ?? 0}px`,
          boxShadow: "0 8px 20px rgba(15, 23, 42, 0.18)",
        });
        preview.setAttribute("aria-hidden", "true");
        document.body.appendChild(preview);
        touchPreviewRef.current = preview;
        const column = document
          .elementFromPoint(touch.clientX, touch.clientY)
          ?.closest<HTMLElement>("[data-management-column]");
        if (column && sourceColumn) {
          updateDropPosition(
            getDropPosition(column, itemId, touch.clientY, sourceColumn),
          );
        }
      }, LONG_PRESS_DELAY_MS);
    },
    [clearLongPressTimer, enabled, updateDropPosition],
  );

  const onTouchMove = useCallback(
    (event: TouchEvent<HTMLElement>) => {
      const startPoint = startPointRef.current;
      if (!startPoint || draggingIdRef.current || event.touches.length !== 1) {
        return;
      }

      const touch = event.touches[0];
      const distance = Math.hypot(
        touch.clientX - startPoint.x,
        touch.clientY - startPoint.y,
      );
      if (distance > MOVE_CANCEL_THRESHOLD_PX) clearLongPressTimer();
    },
    [clearLongPressTimer],
  );

  const onTouchEnd = useCallback(() => {
    clearLongPressTimer();
    startPointRef.current = null;
  }, [clearLongPressTimer]);

  const onClickCapture = useCallback((event: MouseEvent<HTMLElement>) => {
    if (!suppressClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressClickRef.current = false;
    if (clickResetTimerRef.current) {
      clearTimeout(clickResetTimerRef.current);
      clickResetTimerRef.current = null;
    }
  }, []);

  const onNativeDragStart = useCallback(
    (event: DragEvent<HTMLElement>, itemId: string) => {
      const { currentTarget, dataTransfer } = event;
      const bounds = currentTarget.getBoundingClientRect();
      const preview = currentTarget.cloneNode(true) as HTMLElement;
      const offsetX = event.clientX - bounds.left;
      const offsetY = event.clientY - bounds.top;

      Object.assign(preview.style, {
        position: "fixed",
        left: "-10000px",
        top: "-10000px",
        width: `${bounds.width}px`,
        margin: "0",
        opacity: "0.98",
        transform: "scale(1.015)",
        transformOrigin: `${offsetX}px ${offsetY}px`,
        boxShadow: "0 8px 20px rgba(15, 23, 42, 0.18)",
        pointerEvents: "none",
      });
      preview.setAttribute("aria-hidden", "true");
      document.body.appendChild(preview);
      nativePreviewRef.current = preview;
      nativeDraggingIdRef.current = itemId;
      setDraggedHeight(bounds.height);

      dataTransfer.effectAllowed = "move";
      dataTransfer.setData("text/plain", itemId);
      dataTransfer.setDragImage(preview, offsetX, offsetY);
      setNativeDraggingId(itemId);
    },
    [],
  );

  const onNativeDragOver = useCallback(
    (event: DragEvent<HTMLElement>, columnId: string) => {
      const itemId = nativeDraggingIdRef.current;
      if (!itemId) return;
      updateDropPosition(
        getDropPosition(event.currentTarget, itemId, event.clientY, columnId),
      );
    },
    [updateDropPosition],
  );

  const onNativeDragEnd = useCallback(() => {
    nativePreviewRef.current?.remove();
    nativePreviewRef.current = null;
    nativeDraggingIdRef.current = null;
    setNativeDraggingId(null);
    setDraggedHeight(null);
    updateDropPosition(null);
  }, [updateDropPosition]);

  useEffect(() => {
    if (!draggingId) return;

    const handleTouchMove = (event: globalThis.TouchEvent) => {
      if (event.touches.length !== 1) return;
      event.preventDefault();
      const touch = event.touches[0];
      latestTouchRef.current = { x: touch.clientX, y: touch.clientY };
      if (touchMoveFrameRef.current === null) {
        touchMoveFrameRef.current = requestAnimationFrame(() => {
          touchMoveFrameRef.current = null;
          const point = latestTouchRef.current;
          const grabOffset = grabOffsetRef.current;
          const preview = touchPreviewRef.current;
          if (!point || !grabOffset) return;
          if (preview) {
            const left = point.x - grabOffset.x;
            const top = point.y - grabOffset.y;
            preview.style.transform =
              `translate3d(${left - grabOffset.left}px, ${top - grabOffset.top}px, 0) scale(1.015)`;
          }
          updateTouchDropPosition(
            point.x,
            point.y,
            draggingIdRef.current ?? "",
          );
        });
      }
    };

    const finishDrag = (shouldDrop: boolean) => {
      const itemId = draggingIdRef.current;
      const position = dropPositionRef.current;
      if (shouldDrop && itemId && position) {
        onDropRef.current(itemId, position.columnId, position.beforeId);
        suppressClickRef.current = true;
        clickResetTimerRef.current = setTimeout(() => {
          suppressClickRef.current = false;
          clickResetTimerRef.current = null;
        }, 600);
      }
      draggingIdRef.current = null;
      dropPositionRef.current = null;
      startPointRef.current = null;
      grabOffsetRef.current = null;
      setDraggingId(null);
      setDraggedHeight(null);
      setDropPosition(null);
      latestTouchRef.current = null;
      if (touchMoveFrameRef.current !== null) {
        cancelAnimationFrame(touchMoveFrameRef.current);
        touchMoveFrameRef.current = null;
      }
      touchPreviewRef.current?.remove();
      touchPreviewRef.current = null;
    };

    const handleTouchEnd = () => finishDrag(true);
    const handleTouchCancel = () => finishDrag(false);

    document.addEventListener("touchmove", handleTouchMove, { passive: false });
    document.addEventListener("touchend", handleTouchEnd);
    document.addEventListener("touchcancel", handleTouchCancel);
    return () => {
      document.removeEventListener("touchmove", handleTouchMove);
      document.removeEventListener("touchend", handleTouchEnd);
      document.removeEventListener("touchcancel", handleTouchCancel);
    };
  }, [draggingId, updateTouchDropPosition]);

  useEffect(
    () => () => {
      clearLongPressTimer();
      if (clickResetTimerRef.current) clearTimeout(clickResetTimerRef.current);
      nativePreviewRef.current?.remove();
      touchPreviewRef.current?.remove();
      if (touchMoveFrameRef.current !== null) {
        cancelAnimationFrame(touchMoveFrameRef.current);
      }
    },
    [clearLongPressTimer],
  );

  return {
    draggingId,
    nativeDraggingId,
    dropPosition,
    draggedHeight,
    onTouchStart,
    onTouchMove,
    onTouchEnd,
    onClickCapture,
    onNativeDragStart,
    onNativeDragOver,
    onNativeDragEnd,
  };
}
