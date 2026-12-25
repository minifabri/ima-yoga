"use client";

import { useEffect, useRef, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, MoreHorizontal, Sparkles } from "lucide-react";
import { COLORS, withAlpha } from "./colors";
import { TitledModal } from "./ui";
import { toggleTheme, useTheme } from "./ThemeToggle";

export type MoreMenuItem = {
  key: string;
  label: string;
  icon: ComponentType<{ size?: number }>;
};
export type MoreMenuGroup = { label: string; items: MoreMenuItem[] };

type SharedProps = {
  groups: MoreMenuGroup[];
  activeKey: string;
  onSelect: (key: string) => void;
  badges?: Record<string, number>;
};

function Count({ n }: { n: number }) {
  return (
    <span className="flex items-center justify-center rounded-full" style={{ minWidth: 20, height: 20, padding: "0 5px", fontSize: 12, fontWeight: 700, background: COLORS.dangerFill, color: "#fff" }}>
      {n}
    </span>
  );
}

function GroupTitle({ children }: { children: ReactNode }) {
  return (
    <div className="px-2.5 pt-2 pb-1" style={{ fontSize: 12, fontWeight: 700, color: COLORS.inkSoft }}>
      {children}
    </div>
  );
}

// Voci di navigazione secondarie in un menu a tendina, raggruppate per
// argomento. Solo computer e tablet: sul telefono c'è MoreSheet.
export function MoreMenu({ groups, activeKey, onSelect, badges = {} }: SharedProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const activeItem = groups.flatMap((g) => g.items).find((i) => i.key === activeKey);
  const total = Object.values(badges).reduce((a, b) => a + b, 0);

  useEffect(() => {
    if (!open) return;
    function onDocClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDocClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: "relative" }}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="px-2.5 rounded-lg text-sm font-medium flex items-center gap-1.5 whitespace-nowrap"
        style={{
          minHeight: 42,
          background: activeItem ? COLORS.primaryFill : "transparent",
          color: activeItem ? "#fff" : COLORS.ink,
          border: `1px solid ${activeItem ? "transparent" : COLORS.border}`,
        }}
      >
        <MoreHorizontal size={15} /> Altro
        {total > 0 && <Count n={total} />}
        <ChevronDown size={13} style={{ transform: open ? "rotate(180deg)" : "none", transition: "transform .15s" }} />
      </button>

      {open && (
        <div
          className="absolute grid grid-cols-2 gap-x-2"
          style={{
            top: "calc(100% + 8px)",
            right: 0,
            width: 440,
            background: COLORS.card,
            border: `1px solid ${COLORS.border}`,
            borderRadius: 14,
            boxShadow: "0 16px 44px rgba(74,58,115,0.20)",
            zIndex: 40,
            padding: 8,
          }}
        >
          {groups.map((g) => (
            <div key={g.label}>
              <GroupTitle>{g.label}</GroupTitle>
              {g.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.key === activeKey;
                return (
                  <button
                    key={item.key}
                    onClick={() => {
                      onSelect(item.key);
                      setOpen(false);
                    }}
                    className="flex items-center gap-2 text-left rounded-lg w-full px-2.5"
                    style={{
                      minHeight: 40,
                      fontSize: 14,
                      fontWeight: isActive ? 600 : 500,
                      background: isActive ? withAlpha(COLORS.primary, 12) : "transparent",
                      color: isActive ? COLORS.primaryDark : COLORS.ink,
                    }}
                  >
                    <Icon size={15} /> <span className="flex-1">{item.label}</span>
                    {!!badges[item.key] && <Count n={badges[item.key]} />}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// Pannello "Altro" del telefono, aperto dalla barra in basso.
export function MoreSheet({ groups, activeKey, onSelect, badges = {}, onClose, footer }: SharedProps & { onClose: () => void; footer: ReactNode }) {
  const theme = useTheme();
  return (
    <TitledModal title="Altro" onClose={onClose} width={440}>
      <div className="flex flex-col gap-2 -mx-1">
        {groups.map((g) => (
          <div key={g.label}>
            <GroupTitle>{g.label}</GroupTitle>
            <div className="grid grid-cols-2 gap-1.5">
              {g.items.map((item) => {
                const Icon = item.icon;
                const isActive = item.key === activeKey;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelect(item.key)}
                    className="flex items-center gap-2 text-left rounded-xl px-2.5"
                    style={{ minHeight: 48, fontSize: 13.5, fontWeight: 600, lineHeight: 1.2, color: COLORS.ink, background: isActive ? withAlpha(COLORS.primary, 14) : COLORS.bg, border: `1px solid ${COLORS.border}` }}
                  >
                    <span className="flex-shrink-0" style={{ color: COLORS.primary }}>
                      <Icon size={17} />
                    </span>
                    <span className="flex-1 min-w-0">{item.label}</span>
                    {!!badges[item.key] && <Count n={badges[item.key]} />}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between gap-2 mt-2 pt-2 flex-wrap" style={{ borderTop: `1px solid ${COLORS.border}` }}>
          <Link href="/?anteprima=1" className="flex items-center gap-1.5 px-2 text-sm font-medium" style={{ minHeight: 40, color: COLORS.ink }}>
            <Sparkles size={15} /> Copertina
          </Link>
          <button type="button" onClick={toggleTheme} className="px-2 text-sm font-medium" style={{ minHeight: 40, color: COLORS.ink }}>
            {theme === "dark" ? "Tema chiaro" : "Tema scuro"}
          </button>
          {footer}
        </div>
      </div>
    </TitledModal>
  );
}
