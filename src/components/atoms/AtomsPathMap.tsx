import { useEffect, useRef } from "react";
import type { AtomPathItem } from "@/api/atoms";
import { AtomPathNode } from "./AtomPathNode";
import { cn } from "@/lib/utils";

function findScrollParent(node: HTMLElement): HTMLElement | null {
  let parent = node.parentElement;
  while (parent) {
    const { overflowY } = getComputedStyle(parent);
    if (
      (overflowY === "auto" || overflowY === "scroll") &&
      parent.scrollHeight > parent.clientHeight
    ) {
      return parent;
    }
    parent = parent.parentElement;
  }
  return null;
}

interface AtomsPathMapProps {
  atoms: AtomPathItem[];
  statusLabels: {
    completed: string;
    available: string;
    locked: string;
  };
  onSelectAtom: (atom: AtomPathItem) => void;
  className?: string;
}

export function AtomsPathMap({
  atoms,
  statusLabels,
  onSelectAtom,
  className,
}: AtomsPathMapProps) {
  const availableNodeRef = useRef<HTMLButtonElement>(null);
  const didAutoScrollRef = useRef(false);

  useEffect(() => {
    const scrollAvailableNodeIntoView = () => {
      if (
        didAutoScrollRef.current ||
        !window.matchMedia("(max-width: 1023px)").matches
      ) {
        return;
      }

      const node = availableNodeRef.current;
      if (!node) return;

      const scrollParent = findScrollParent(node);
      if (scrollParent) {
        scrollParent.scrollTop +=
          node.getBoundingClientRect().top -
          scrollParent.getBoundingClientRect().top;
      } else {
        node.scrollIntoView({ block: "start" });
      }
      didAutoScrollRef.current = true;
    };

    scrollAvailableNodeIntoView();
    window.addEventListener("resize", scrollAvailableNodeIntoView);
    return () => window.removeEventListener("resize", scrollAvailableNodeIntoView);
  }, [atoms]);

  return (
    <div className={cn("relative mx-auto w-full max-w-xl py-4", className)}>
      <div className="flex flex-col">
        {atoms.map((atom, index) => {
          const alignment = index % 4;

          return (
            <div
              key={`${atom.id}-${atom.sequence_order}`}
              className="flex min-h-[160px] items-center"
            >
              <div
                className={cn(
                  "flex w-full",
                  alignment === 0 && "justify-end pr-2 sm:pr-6",
                  alignment === 1 &&
                    "justify-center -translate-x-2 sm:-translate-x-8",
                  alignment === 2 && "justify-start pl-2 sm:pl-6",
                  alignment === 3 &&
                    "justify-center translate-x-2 sm:translate-x-8",
                )}
              >
                <AtomPathNode
                  atom={atom}
                  statusLabels={statusLabels}
                  nodeRef={
                    atom.status === "available" ? availableNodeRef : undefined
                  }
                  onClick={() => {
                    if (atom.status !== "locked") {
                      onSelectAtom(atom);
                    }
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
