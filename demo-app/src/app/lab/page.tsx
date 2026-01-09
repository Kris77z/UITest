"use client";

import { useEffect, useMemo, useRef, useState } from "react";

type Option = { id: string; label: string };

const OPTIONS: Option[] = [
  { id: "alpha", label: "Alpha Team" },
  { id: "bravo", label: "Bravo Team" },
  { id: "charlie", label: "Charlie Team" },
  { id: "delta", label: "Delta Team" },
  { id: "echo", label: "Echo Team" },
];

const TABLE_ROWS = Array.from({ length: 18 }, (_, idx) => ({
  id: `row-${idx + 1}`,
  name: `Project ${idx + 1}`,
  owner: idx % 2 === 0 ? "Avery" : "Jordan",
  status: idx % 3 === 0 ? "Blocked" : idx % 3 === 1 ? "Active" : "Queued",
}));

const DRAG_ITEMS = [
  "Design review",
  "Implement API",
  "QA sweep",
  "Release prep",
  "Post-launch audit",
];

export default function LabPage() {
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [dropdownQuery, setDropdownQuery] = useState("");
  const [selectedOption, setSelectedOption] = useState<Option | null>(null);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const modalCloseRef = useRef<HTMLButtonElement | null>(null);

  const [tableQuery, setTableQuery] = useState("");
  const [page, setPage] = useState(1);
  const pageSize = 5;

  const [dragItems, setDragItems] = useState(DRAG_ITEMS);
  const dragIndexRef = useRef<number | null>(null);

  const filteredOptions = useMemo(() => {
    const q = dropdownQuery.trim().toLowerCase();
    return OPTIONS.filter((option) =>
      option.label.toLowerCase().includes(q)
    );
  }, [dropdownQuery]);

  const filteredRows = useMemo(() => {
    const q = tableQuery.trim().toLowerCase();
    if (!q) return TABLE_ROWS;
    return TABLE_ROWS.filter((row) =>
      `${row.name} ${row.owner} ${row.status}`.toLowerCase().includes(q)
    );
  }, [tableQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => {
    if (page > totalPages) {
      setPage(totalPages);
    }
  }, [page, totalPages]);

  useEffect(() => {
    if (isModalOpen) {
      modalCloseRef.current?.focus();
    }
  }, [isModalOpen]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (isModalOpen) setIsModalOpen(false);
        if (isDrawerOpen) setIsDrawerOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isModalOpen, isDrawerOpen]);

  const handleDrop = (index: number) => {
    const startIndex = dragIndexRef.current;
    if (startIndex === null || startIndex === index) return;
    const next = [...dragItems];
    const [removed] = next.splice(startIndex, 1);
    next.splice(index, 0, removed);
    setDragItems(next);
    dragIndexRef.current = null;
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-950 text-slate-100 px-6 py-10">
      <div className="max-w-6xl mx-auto space-y-8">
        <header className="space-y-2">
          <h1 className="text-3xl font-bold">Interaction Lab</h1>
          <p className="text-sm text-slate-400">
            Complex UI playground for dropdowns, dialogs, pagination, drag and
            drop, and accessibility checks.
          </p>
        </header>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Dropdown Search</h2>
            <p className="text-sm text-slate-400">
              Filter options and select a team.
            </p>
            <div className="relative">
              <button
                data-testid="dropdown-trigger"
                onClick={() => setDropdownOpen((prev) => !prev)}
                className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-3 text-left text-sm"
              >
                {selectedOption ? selectedOption.label : "Select a team"}
              </button>
              {dropdownOpen && (
                <div className="absolute mt-2 w-full rounded-lg border border-slate-700 bg-slate-950/90 p-3 shadow-xl z-10">
                  <input
                    data-testid="dropdown-search-input"
                    value={dropdownQuery}
                    onChange={(event) => setDropdownQuery(event.target.value)}
                    placeholder="Search team"
                    className="w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
                  />
                  <div className="mt-3 max-h-40 overflow-y-auto space-y-1">
                    {filteredOptions.length === 0 && (
                      <div
                        data-testid="dropdown-empty"
                        className="text-xs text-slate-500 px-2 py-2"
                      >
                        No results found
                      </div>
                    )}
                    {filteredOptions.map((option) => (
                      <button
                        key={option.id}
                        data-testid={`dropdown-option-${option.id}`}
                        onClick={() => {
                          setSelectedOption(option);
                          setDropdownOpen(false);
                        }}
                        className="w-full text-left rounded-md px-2 py-2 text-sm hover:bg-slate-800"
                      >
                        {option.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Modal + Drawer</h2>
            <p className="text-sm text-slate-400">
              Test overlay close, ESC close, and focus behavior.
            </p>
            <div className="flex gap-3">
              <button
                data-testid="modal-open"
                onClick={() => setIsModalOpen(true)}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium"
              >
                Open Modal
              </button>
              <button
                data-testid="drawer-open"
                onClick={() => setIsDrawerOpen(true)}
                className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-medium"
              >
                Open Drawer
              </button>
            </div>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
          <h2 className="text-lg font-semibold">Table + Pagination</h2>
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <input
              data-testid="table-search-input"
              value={tableQuery}
              onChange={(event) => setTableQuery(event.target.value)}
              placeholder="Search projects"
              className="rounded-lg border border-slate-700 bg-slate-950/60 px-4 py-2 text-sm"
            />
            <div className="text-xs text-slate-400">
              Page {page} of {totalPages}
            </div>
          </div>
          <div className="overflow-hidden rounded-xl border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-950/70 text-slate-400">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Owner</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {pagedRows.map((row) => (
                  <tr
                    key={row.id}
                    data-testid={`table-row-${row.id}`}
                    className="border-t border-slate-800"
                  >
                    <td className="px-4 py-3">{row.name}</td>
                    <td className="px-4 py-3">{row.owner}</td>
                    <td className="px-4 py-3">{row.status}</td>
                  </tr>
                ))}
                {pagedRows.length === 0 && (
                  <tr>
                    <td className="px-4 py-4 text-slate-500" colSpan={3}>
                      No results match your query.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between">
            <button
              data-testid="pagination-prev"
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={page === 1}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs disabled:opacity-40"
            >
              Previous
            </button>
            <div
              data-testid="pagination-indicator"
              className="text-xs text-slate-400"
            >
              Page {page} / {totalPages}
            </div>
            <button
              data-testid="pagination-next"
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={page === totalPages}
              className="rounded-lg border border-slate-700 px-3 py-2 text-xs disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Drag and Drop</h2>
            <p className="text-sm text-slate-400">
              Reorder items by dragging.
            </p>
            <ul className="space-y-2" data-testid="drag-list">
              {dragItems.map((item, index) => (
                <li
                  key={item}
                  data-testid={`drag-item-${index}`}
                  draggable
                  onDragStart={() => {
                    dragIndexRef.current = index;
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => handleDrop(index)}
                  className="rounded-lg border border-slate-700 bg-slate-950/70 px-3 py-2 text-sm cursor-move"
                >
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl border border-slate-800 bg-slate-900/60 p-6 space-y-4">
            <h2 className="text-lg font-semibold">Accessibility Checks</h2>
            <p className="text-sm text-slate-400">
              Validate labels, focus order, and live region updates.
            </p>
            <form
              data-testid="a11y-form"
              className="space-y-3"
              onSubmit={(event) => event.preventDefault()}
            >
              <label className="block text-xs text-slate-400" htmlFor="name">
                Name
              </label>
              <input
                id="name"
                data-testid="a11y-name"
                aria-label="Full name"
                className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm"
                placeholder="Jane Doe"
              />
              <label className="block text-xs text-slate-400" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                data-testid="a11y-email"
                type="email"
                aria-label="Email address"
                className="w-full rounded-lg border border-slate-700 bg-slate-950/60 px-3 py-2 text-sm"
                placeholder="jane@example.com"
              />
              <div className="flex items-center gap-3">
                <button
                  data-testid="a11y-submit"
                  className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-medium text-slate-900"
                >
                  Submit
                </button>
                <span
                  data-testid="a11y-status"
                  role="status"
                  aria-live="polite"
                  className="text-xs text-slate-400"
                >
                  Form is idle
                </span>
              </div>
            </form>
          </div>
        </section>
      </div>

      {isModalOpen && (
        <div
          data-testid="modal-overlay"
          className="fixed inset-0 bg-black/60 flex items-center justify-center z-40"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            data-testid="modal-panel"
            className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6"
            onClick={(event) => event.stopPropagation()}
          >
            <h3 className="text-lg font-semibold">Modal Confirmation</h3>
            <p className="text-sm text-slate-400 mt-2">
              Verify overlay close, ESC close, and focus placement.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                data-testid="modal-close"
                ref={modalCloseRef}
                onClick={() => setIsModalOpen(false)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {isDrawerOpen && (
        <div className="fixed inset-0 z-40">
          <div
            data-testid="drawer-overlay"
            className="absolute inset-0 bg-black/50"
            onClick={() => setIsDrawerOpen(false)}
          />
          <div
            data-testid="drawer-panel"
            className="absolute right-0 top-0 h-full w-full max-w-sm bg-slate-900 border-l border-slate-800 p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold">Activity Drawer</h3>
              <button
                data-testid="drawer-close"
                onClick={() => setIsDrawerOpen(false)}
                className="rounded-lg border border-slate-700 px-3 py-2 text-sm"
              >
                Close
              </button>
            </div>
            <p className="text-sm text-slate-400 mt-2">
              Verify drawer close on overlay or ESC.
            </p>
            <div className="mt-4 space-y-2 text-sm">
              <div className="rounded-lg border border-slate-800 p-3">
                Audit log entry #1
              </div>
              <div className="rounded-lg border border-slate-800 p-3">
                Audit log entry #2
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
