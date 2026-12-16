"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { Task } from "./task-constants";

export type BoardColumn = {
  key: string;
  label: string;
  /** Colour of the dot next to the column name. */
  accent: string;
  tasks: Task[];
  /** Whether a card may be dropped here (e.g. nothing can be dropped into "Vėluoja"). */
  droppable: boolean;
  /** Shown in the empty column, so it says what dropping there would do. */
  hint?: string;
  /** The "+" in the header — a new task already set up for this column. */
  onAdd?: () => void;
};

// A column renders this many cards before asking; hundreds of cards at once
// make dragging stutter.
const COLUMN_PAGE_SIZE = 40;
const COLLAPSED_STORAGE_KEY = "tasks-board-collapsed";

function readCollapsed(): string[] {
  try {
    const raw = window.localStorage.getItem(COLLAPSED_STORAGE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((v): v is string => typeof v === "string") : [];
  } catch {
    return [];
  }
}

function writeCollapsed(keys: string[]) {
  try {
    window.localStorage.setItem(COLLAPSED_STORAGE_KEY, JSON.stringify(keys));
  } catch {
    // Private window or blocked storage — collapsing still works for this visit.
  }
}

// A kanban board: one scrolling column per group, cards dragged between them.
// What a drop means (new day, done, another type...) is up to the caller.
export function TaskBoard({
  columns,
  onDropTask,
  renderCard,
}: {
  columns: BoardColumn[];
  onDropTask: (task: Task, columnKey: string) => void;
  renderCard: (task: Task) => ReactNode;
}) {
  const [dragged, setDragged] = useState<{ task: Task; from: string } | null>(null);
  const [overColumn, setOverColumn] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState<string[]>([]);
  const [limits, setLimits] = useState<Record<string, number>>({});

  // Remembered per browser; read after mount so the server render matches.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of a browser-only preference
    setCollapsed(readCollapsed());
  }, []);

  function toggleCollapsed(key: string) {
    setCollapsed((prev) => {
      const next = prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
      writeCollapsed(next);
      return next;
    });
  }

  function endDrag() {
    setDragged(null);
    setOverColumn(null);
  }

  return (
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:h-full sm:snap-none sm:px-0">
      {columns.map((column) => {
        const isCollapsed = collapsed.includes(column.key);
        const canDropHere = dragged !== null && column.droppable && dragged.from !== column.key;
        const isOver = canDropHere && overColumn === column.key;

        const dropProps = {
          onDragOver: (e: React.DragEvent) => {
            if (!canDropHere) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            if (overColumn !== column.key) setOverColumn(column.key);
          },
          onDragLeave: (e: React.DragEvent) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOverColumn(null);
          },
          onDrop: (e: React.DragEvent) => {
            e.preventDefault();
            if (dragged && canDropHere) onDropTask(dragged.task, column.key);
            endDrag();
          },
        };

        if (isCollapsed) {
          return (
            <div
              key={column.key}
              {...dropProps}
              className={`flex w-10 shrink-0 snap-start flex-col items-center gap-2 rounded-xl border py-2 transition-colors ${
                isOver ? "border-navy-400 bg-navy-100" : "border-navy-900/[0.06] bg-navy-50/70"
              }`}
            >
              <button
                type="button"
                onClick={() => toggleCollapsed(column.key)}
                title="Išskleisti stulpelį"
                aria-label={`Išskleisti stulpelį „${column.label}“`}
                className="flex h-6 w-6 items-center justify-center rounded-md text-xs text-navy-950/45 hover:bg-white hover:text-navy-950"
              >
                ⇤⇥
              </button>
              <button
                type="button"
                onClick={() => toggleCollapsed(column.key)}
                className="flex flex-1 items-start gap-2 text-sm font-semibold whitespace-nowrap text-navy-950/75 [writing-mode:vertical-rl]"
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: column.accent }} />
                {column.label}
                <span className="font-normal text-navy-950/40">{column.tasks.length}</span>
              </button>
            </div>
          );
        }

        const limit = limits[column.key] ?? COLUMN_PAGE_SIZE;
        const shown = column.tasks.slice(0, limit);
        const hidden = column.tasks.length - shown.length;

        return (
          <section
            key={column.key}
            {...dropProps}
            aria-label={column.label}
            className={`flex w-[85vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border transition-colors sm:min-h-0 sm:w-[272px] ${
              isOver
                ? "border-navy-400 bg-navy-100/70"
                : canDropHere
                  ? "border-dashed border-navy-300 bg-navy-50/70"
                  : "border-navy-900/[0.06] bg-navy-50/70"
            }`}
          >
            <header className="flex shrink-0 items-center gap-1.5 px-2.5 pt-2.5 pb-2">
              <button
                type="button"
                onClick={() => toggleCollapsed(column.key)}
                title="Suskleisti stulpelį"
                aria-label={`Suskleisti stulpelį „${column.label}“`}
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-[11px] text-navy-950/35 hover:bg-white hover:text-navy-950"
              >
                ⇥⇤
              </button>
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: column.accent }} />
              <h2 className="min-w-0 truncate text-sm font-semibold text-navy-950">{column.label}</h2>
              <span className="text-xs text-navy-950/40">{column.tasks.length}</span>
              {column.onAdd && (
                <button
                  type="button"
                  onClick={column.onAdd}
                  title="Nauja užduotis šiame stulpelyje"
                  aria-label={`Nauja užduotis: ${column.label}`}
                  className="ml-auto flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-base leading-none text-navy-950/45 hover:bg-white hover:text-navy-950"
                >
                  +
                </button>
              )}
            </header>

            <div className="flex flex-col gap-2 px-2 pb-2 sm:min-h-0 sm:flex-1 sm:overflow-y-auto">
              {shown.map((task) => (
                <div
                  key={task.id}
                  draggable
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("text/plain", task.id);
                    setDragged({ task, from: column.key });
                  }}
                  onDragEnd={endDrag}
                  className={dragged?.task.id === task.id ? "opacity-40" : ""}
                >
                  {renderCard(task)}
                </div>
              ))}

              {hidden > 0 && (
                <button
                  type="button"
                  onClick={() => setLimits((prev) => ({ ...prev, [column.key]: limit + COLUMN_PAGE_SIZE }))}
                  className="rounded-lg py-1.5 text-xs font-medium text-navy-950/55 hover:bg-white hover:text-navy-950"
                >
                  Rodyti daugiau ({hidden})
                </button>
              )}

              {column.tasks.length === 0 && (
                <p className="rounded-lg border border-dashed border-navy-900/10 px-3 py-4 text-center text-xs text-navy-950/35">
                  {canDropHere && column.hint ? column.hint : "Tuščia"}
                </p>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}
