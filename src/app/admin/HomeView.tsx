"use client";

import { useEffect, useMemo, useState, type ComponentType, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarClock, Calendar as CalendarIcon, Check, ChevronRight, EyeOff, Pencil, Plus, Ticket, Users, Wallet } from "lucide-react";
import { COLORS, withAlpha } from "./colors";
import { TitledModal } from "./ui";
import { ClassPanel } from "./ClassPanel";
import { moreMenuGroups, useAdmin } from "./AdminShell";
import { ADMIN_ROUTE_BY_KEY } from "./routes";
import { DEFAULT_SHORTCUTS, saveShortcuts, useShortcuts } from "./shortcuts";
import { fetchEvents } from "./data";
import { dateKey, formatLune, isPastClass } from "./utils";
import { classTitle } from "@/lib/classTitle";
import { formatDateLong, formatDateShort } from "@/lib/dates";
import type { ClassItem, EventItem } from "./types";

type Shortcut = { key: string; label: string; icon: ComponentType<{ size?: number }>; href: string };

const SHORTCUTS: Shortcut[] = [
  { key: "new-class", label: "Nuova classe", icon: Plus, href: "/admin/calendario?nuova=1" },
  { key: "calendar", label: "Calendario", icon: CalendarIcon, href: ADMIN_ROUTE_BY_KEY.calendar },
  { key: "clients", label: "Clienti", icon: Users, href: ADMIN_ROUTE_BY_KEY.clients },
  { key: "payments", label: "Pagamenti", icon: Wallet, href: ADMIN_ROUTE_BY_KEY.payments },
  ...moreMenuGroups.flatMap((g) => g.items.map((i) => ({ ...i, href: ADMIN_ROUTE_BY_KEY[i.key] }))),
];
const SHORTCUT_BY_KEY = Object.fromEntries(SHORTCUTS.map((s) => [s.key, s]));

const headingStyle = { fontFamily: "var(--font-display)", fontSize: 21, fontWeight: 600, color: COLORS.heading } as const;
const cardStyle = { background: COLORS.card, border: `1px solid ${COLORS.border}` } as const;

function Stat({ value, label, href, color = COLORS.heading }: { value: string; label: string; href: string; color?: string }) {
  return (
    <Link href={href} className="rounded-2xl px-4 py-3" style={cardStyle}>
      <span className="block" style={{ fontSize: 23, fontWeight: 700, lineHeight: 1.2, color, fontVariantNumeric: "tabular-nums" }}>
        {value}
      </span>
      <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft, lineHeight: 1.35 }}>
        {label}
      </span>
    </Link>
  );
}

function Alert({ icon, children, onClick }: { icon: ReactNode; children: ReactNode; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex items-center gap-3 w-full text-left rounded-2xl px-4 py-2"
      style={{ minHeight: 54, color: COLORS.ink, background: withAlpha(COLORS.gold, 12), border: `1px solid ${withAlpha(COLORS.gold, 40)}` }}
    >
      <span className="flex-shrink-0" style={{ color: COLORS.goldText }}>
        {icon}
      </span>
      <span className="flex-1" style={{ fontSize: 14, fontWeight: 600 }}>
        {children}
      </span>
      <ChevronRight size={16} />
    </button>
  );
}

function ShortcutsModal({ selected, onClose }: { selected: string[]; onClose: () => void }) {
  return (
    <TitledModal title="Le tue scorciatoie" onClose={onClose}>
      <p className="mb-3" style={{ fontSize: 14, color: COLORS.inkSoft }}>
        Tocca quelle che vuoi in Home, compaiono nell&apos;ordine in cui le scegli. Valgono solo su questo dispositivo.
      </p>
      <div className="flex flex-col">
        {SHORTCUTS.map((s) => {
          const on = selected.includes(s.key);
          return (
            <button
              key={s.key}
              type="button"
              role="checkbox"
              aria-checked={on}
              onClick={() => saveShortcuts(on ? selected.filter((k) => k !== s.key) : [...selected, s.key])}
              className="flex items-center gap-3 px-2 text-left rounded-lg"
              style={{ minHeight: 46, fontSize: 15, fontWeight: on ? 600 : 400, color: COLORS.ink }}
            >
              <s.icon size={17} />
              <span className="flex-1">{s.label}</span>
              <span
                className="flex items-center justify-center rounded-md"
                style={{ width: 24, height: 24, color: "#fff", background: on ? COLORS.primaryFill : "transparent", border: `1.5px solid ${on ? COLORS.primaryFill : COLORS.inkSoft}` }}
              >
                {on && <Check size={15} />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 mt-4">
        <button type="button" onClick={() => saveShortcuts(DEFAULT_SHORTCUTS)} className="text-sm font-semibold underline" style={{ minHeight: 44, color: COLORS.primaryDark }}>
          Ripristina
        </button>
        <button type="button" onClick={onClose} className="px-5 rounded-lg text-sm font-semibold text-white" style={{ minHeight: 44, background: COLORS.primaryFill }}>
          Fatto
        </button>
      </div>
    </TitledModal>
  );
}

// Home del gestionale: cosa aspetta una risposta, i numeri dei prossimi giorni,
// le scorciatoie scelte da Bibi e la prossima classe con chi viene.
export function HomeView() {
  const router = useRouter();
  const { supabase, classes, typeById, overdue, pendingRequests } = useAdmin();
  const keys = useShortcuts();
  const [editing, setEditing] = useState(false);
  const [events, setEvents] = useState<EventItem[]>([]);
  const today = dateKey(new Date());

  useEffect(() => {
    let cancelled = false;
    fetchEvents(supabase)
      .then((list) => !cancelled && setEvents(list))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [supabase]);

  const upcoming = useMemo(
    () => classes.filter((c) => c.date >= today).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)),
    [classes, today]
  );
  // La classe di oggi resta visibile anche a classe finita: è il momento in
  // cui si segnano i pagamenti. Se oggi non c'è niente, si mostra la prossima.
  const todays = upcoming.filter((c) => c.date === today);
  const nextDate = upcoming.find((c) => c.date > today)?.date;
  const shown = todays.length > 0 ? todays : upcoming.filter((c) => c.date === nextDate);
  const rest = upcoming.filter((c) => !shown.includes(c)).slice(0, 4);

  const limit = new Date();
  limit.setDate(limit.getDate() + 6);
  const week = upcoming.filter((c) => c.date <= dateKey(limit) && c.published && !isPastClass(c.date, c.time));
  const group = week.filter((c) => !c.isIndividual);
  const enrolled = week.reduce((n, c) => n + c.clientIds.length, 0);
  const free = group.reduce((n, c) => n + Math.max(0, c.capacity - c.clientIds.length), 0);
  const drafts = upcoming.filter((c) => !c.published);
  const nextEvent = events.filter((e) => !e.archived && !isPastClass(e.date, e.time)).sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time))[0];

  const shortcuts = keys.map((k) => SHORTCUT_BY_KEY[k]).filter(Boolean);
  const open = (c: ClassItem) => router.push(`/admin/calendario?data=${c.date}&classe=${c.id}`);

  return (
    <div className="flex flex-col gap-6">
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 28, fontWeight: 600, color: COLORS.heading, lineHeight: 1.15 }}>{formatDateLong(today)}</h1>

      {(pendingRequests > 0 || drafts.length > 0) && (
        <div className="flex flex-col gap-2">
          {pendingRequests > 0 && (
            <Alert icon={<CalendarClock size={18} />} onClick={() => router.push("/admin/lezioni-individuali")}>
              {pendingRequests === 1 ? "1 richiesta di classe individuale in attesa" : `${pendingRequests} richieste di classe individuale in attesa`}
            </Alert>
          )}
          {drafts.length > 0 && (
            <Alert icon={<EyeOff size={18} />} onClick={() => router.push(`/admin/calendario?data=${drafts[0].date}`)}>
              {drafts.length === 1 ? "1 classe ancora in bozza" : `${drafts.length} classi ancora in bozza`}
            </Alert>
          )}
        </div>
      )}

      <section>
        <h2 className="mb-2" style={headingStyle}>
          In breve
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
          <Stat value={String(week.length)} label={week.length === 1 ? "classe nei prossimi 7 giorni" : "classi nei prossimi 7 giorni"} href="/admin/calendario" />
          <Stat value={String(enrolled)} label={enrolled === 1 ? "prenotazione" : "prenotazioni"} href="/admin/calendario" />
          <Stat value={String(free)} label={free === 1 ? "posto libero" : "posti liberi"} href="/admin/calendario" />
          <Stat
            value={formatLune(overdue.total)}
            label={overdue.clientCount === 0 ? "nessun arretrato" : `da incassare, ${overdue.clientCount} ${overdue.clientCount === 1 ? "cliente" : "clienti"}`}
            href="/admin/pagamenti"
            color={overdue.clientCount > 0 ? COLORS.danger : COLORS.success}
          />
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between mb-1">
          <h2 style={headingStyle}>Scorciatoie</h2>
          <button type="button" onClick={() => setEditing(true)} className="flex items-center gap-1.5 text-sm font-semibold" style={{ minHeight: 44, color: COLORS.primaryDark }}>
            <Pencil size={14} /> Scegli
          </button>
        </div>
        {shortcuts.length === 0 ? (
          <p style={{ fontSize: 14, color: COLORS.inkSoft }}>Tocca Scegli per aggiungere le pagine che apri più spesso.</p>
        ) : (
          <div className="grid grid-cols-3 md:grid-cols-6 gap-2.5">
            {shortcuts.map((s) => {
              const badge = s.key === "individual-requests" ? pendingRequests : s.key === "payments" ? overdue.clientCount : 0;
              return (
                <Link key={s.key} href={s.href} className="relative flex flex-col items-center justify-center gap-2 rounded-2xl px-1.5 py-3 text-center" style={{ ...cardStyle, minHeight: 96 }}>
                  <span className="flex items-center justify-center rounded-full" style={{ width: 40, height: 40, background: s.key === "new-class" ? COLORS.primaryFill : COLORS.subtle, color: s.key === "new-class" ? "#fff" : COLORS.primaryDark }}>
                    <s.icon size={19} />
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.2, color: COLORS.ink }}>{s.label}</span>
                  {badge > 0 && (
                    <span className="absolute flex items-center justify-center rounded-full" style={{ top: 8, right: 8, minWidth: 20, height: 20, padding: "0 5px", fontSize: 12, fontWeight: 700, background: COLORS.dangerFill, color: "#fff" }}>
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid md:grid-cols-2 gap-6 items-start">
        <section className="flex flex-col gap-3 min-w-0">
          <h2 style={headingStyle}>{todays.length > 0 ? "Oggi in classe" : nextDate ? `Prossima classe, ${formatDateLong(nextDate).toLowerCase()}` : "Prossima classe"}</h2>
          {shown.length === 0 && <p style={{ fontSize: 14, color: COLORS.inkSoft }}>Non ci sono classi in programma.</p>}
          {shown.map((c) => (
            <ClassPanel key={c.id} c={c} onOpen={() => open(c)} />
          ))}
        </section>

        {(rest.length > 0 || nextEvent) && (
          <section className="flex flex-col gap-3 min-w-0">
            <h2 style={headingStyle}>Poi</h2>
            <div className="rounded-2xl overflow-hidden" style={cardStyle}>
              {rest.map((c, i) => (
                <button key={c.id} type="button" onClick={() => open(c)} className="flex items-center gap-3 w-full text-left px-4" style={{ minHeight: 56, borderTop: i > 0 ? `1px solid ${COLORS.border}` : "none" }}>
                  <span className="flex-shrink-0 rounded-full" style={{ width: 9, height: 9, background: (!c.isIndividual && c.typeId && typeById[c.typeId]?.color) || COLORS.primary }} />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate" style={{ fontSize: 14, fontWeight: 600 }}>
                      {classTitle(c.isIndividual, c.typeId, typeById)}
                    </span>
                    <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                      {formatDateShort(c.date)}, {c.time}
                    </span>
                  </span>
                  {!c.isIndividual && (
                    <span style={{ fontSize: 13, fontWeight: 600, color: COLORS.inkSoft, fontVariantNumeric: "tabular-nums" }}>
                      {c.clientIds.length}/{c.capacity || "∞"}
                    </span>
                  )}
                  <ChevronRight size={16} color={COLORS.inkSoft} />
                </button>
              ))}
              {nextEvent && (
                <Link href="/admin/eventi" className="flex items-center gap-3 px-4" style={{ minHeight: 56, background: withAlpha(COLORS.gold, 10), borderTop: rest.length > 0 ? `1px solid ${COLORS.border}` : "none" }}>
                  <Ticket size={16} color={COLORS.goldText} className="flex-shrink-0" />
                  <span className="flex-1 min-w-0">
                    <span className="block truncate" style={{ fontSize: 14, fontWeight: 600 }}>
                      {nextEvent.name}
                    </span>
                    <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                      Evento, {formatDateShort(nextEvent.date)}, {nextEvent.time}
                    </span>
                  </span>
                  <ChevronRight size={16} color={COLORS.inkSoft} />
                </Link>
              )}
            </div>
          </section>
        )}
      </div>

      {editing && <ShortcutsModal selected={keys.filter((k) => SHORTCUT_BY_KEY[k])} onClose={() => setEditing(false)} />}
    </div>
  );
}
