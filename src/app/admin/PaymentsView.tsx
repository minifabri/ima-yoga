"use client";

import { useEffect, useMemo, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { Wallet, PackagePlus, Moon, User, CheckSquare, Square, Check, Trash2, Plus, Pencil, Ticket, AlertCircle, CalendarClock } from "lucide-react";
import { Badge, ConfirmDialog, Field, Tabs, inputStyle } from "./ui";
import { formatDateShort, formatDay } from "@/lib/dates";
import { COLORS, withAlpha } from "./colors";
import { classTitle } from "@/lib/classTitle";
import { daysSince, formatLune, isPastClass, owedAmount } from "./utils";
import { fetchAllEventBookings, fetchEvents, markEventBookingPaid } from "./data";
import type { ClassItem, ClassType, ClientItem, EventBookingItem, EventItem, LedgerEntry, PackageWithUsage, Settings } from "./types";

export function PaymentsView({
  supabase,
  clients,
  classes,
  packages,
  ledger,
  typeById,
  defaults,
  onUpsertClient,
  onSellPackage,
  onRecordPackagePayment,
  onUpdatePackageDetails,
  onDeletePackage,
  onAddLedgerEntry,
  onDeleteLedgerEntry,
  onMarkClassPaymentPaid,
}: {
  supabase: SupabaseClient;
  clients: ClientItem[];
  classes: ClassItem[];
  packages: PackageWithUsage[];
  ledger: LedgerEntry[];
  typeById: Record<string, ClassType>;
  defaults: Settings;
  onUpsertClient: (client: ClientItem) => void;
  onSellPackage: (args: { clientId: string; paidAmount: number; linkClassIds: string[] }) => void;
  onRecordPackagePayment: (packageId: string, amount: number) => void;
  onUpdatePackageDetails: (id: string, patch: Partial<{ date: string; manualAdjustment: number; paidAmount: number }>) => void;
  onDeletePackage: (id: string) => void;
  onAddLedgerEntry: (args: { clientId: string; kind: "debt" | "credit"; amount: number; note: string }) => void;
  onDeleteLedgerEntry: (id: string) => void;
  onMarkClassPaymentPaid: (classId: string, clientId: string) => void;
}) {
  const [tab, setTab] = useState<"due" | "packages" | "events" | "ledger">("due");
  const [confirmDeletePkg, setConfirmDeletePkg] = useState<PackageWithUsage | null>(null);
  const [confirmSettle, setConfirmSettle] = useState<LedgerEntry | null>(null);
  const [expandedClientId, setExpandedClientId] = useState<string | null>(null);
  const [sellOpen, setSellOpen] = useState(false);
  const [sellQuery, setSellQuery] = useState("");
  const [sellClientId, setSellClientId] = useState<string | null>(null);
  const [sellPaid, setSellPaid] = useState("");
  const [linkSelected, setLinkSelected] = useState<Set<string>>(() => new Set());
  const [payAmounts, setPayAmounts] = useState<Record<string, string>>({});
  const [editingPkgId, setEditingPkgId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{ date: string; used: number; paidAmount: number }>({ date: "", used: 0, paidAmount: 0 });
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [ledgerClientId, setLedgerClientId] = useState<string | null>(null);
  const [ledgerKind, setLedgerKind] = useState<"debt" | "credit">("debt");
  const [ledgerAmount, setLedgerAmount] = useState("");
  const [ledgerNote, setLedgerNote] = useState("");

  const [events, setEvents] = useState<EventItem[]>([]);
  const [eventBookings, setEventBookings] = useState<EventBookingItem[]>([]);
  const [eventsError, setEventsError] = useState(false);
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([fetchEvents(supabase), fetchAllEventBookings(supabase)])
      .then(([ev, bookings]) => {
        setEvents(ev);
        setEventBookings(bookings);
      })
      .catch(() => setEventsError(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clientById = useMemo(() => Object.fromEntries(clients.map((c) => [c.id, c])), [clients]);

  const eventById = useMemo(() => Object.fromEntries(events.map((e) => [e.id, e])), [events]);

  const eventPaymentGroups = useMemo(() => {
    const map: Record<string, { paid: number; owed: number; bookings: EventBookingItem[] }> = {};
    eventBookings.forEach((b) => {
      if (b.status !== "booked") return;
      if (!map[b.eventId]) map[b.eventId] = { paid: 0, owed: 0, bookings: [] };
      const amount = b.price * (b.plusOne ? 2 : 1);
      if (b.paymentStatus === "paid") map[b.eventId].paid += amount;
      else map[b.eventId].owed += amount;
      map[b.eventId].bookings.push(b);
    });
    return Object.entries(map)
      .map(([eventId, v]) => ({ eventId, event: eventById[eventId], ...v }))
      .filter((g) => g.event)
      .sort((a, b) => {
        if (a.owed !== b.owed) return b.owed - a.owed;
        return (b.event?.date || "").localeCompare(a.event?.date || "");
      });
  }, [eventBookings, eventById]);

  function toggleEventBookingPaid(booking: EventBookingItem) {
    const paid = booking.paymentStatus !== "paid";
    setEventBookings((cur) => cur.map((b) => (b.id === booking.id ? { ...b, paymentStatus: paid ? "paid" : "unpaid" } : b)));
    markEventBookingPaid(supabase, booking.id, paid).catch(() => {
      setEventBookings((cur) => cur.map((b) => (b.id === booking.id ? { ...b, paymentStatus: booking.paymentStatus } : b)));
    });
  }

  type OutstandingItem = { classId: string; date: string; time: string; typeId: string | null; isIndividual: boolean; owed: number; status: string };

  // Da riscuotere, diviso tra arretrati (lezioni già svolte) e lezioni ancora
  // in programma: i primi vanno sollecitati, i secondi sono normali.
  const outstandingByClient = useMemo(() => {
    const map: Record<string, { overdueTotal: number; upcomingTotal: number; overdue: OutstandingItem[]; upcoming: OutstandingItem[] }> = {};
    classes.forEach((c) => {
      const past = isPastClass(c.date, c.time);
      Object.entries(c.payments || {}).forEach(([clientId, pay]) => {
        const owed = owedAmount(pay);
        if (owed <= 0) return;
        if (!map[clientId]) map[clientId] = { overdueTotal: 0, upcomingTotal: 0, overdue: [], upcoming: [] };
        const item = { classId: c.id, date: c.date, time: c.time, typeId: c.typeId, isIndividual: c.isIndividual, owed, status: pay.status };
        if (past) {
          map[clientId].overdueTotal += owed;
          map[clientId].overdue.push(item);
        } else {
          map[clientId].upcomingTotal += owed;
          map[clientId].upcoming.push(item);
        }
      });
    });
    Object.values(map).forEach((v) => {
      v.overdue.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      v.upcoming.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
    });
    return map;
  }, [classes]);

  const outstandingList = Object.entries(outstandingByClient)
    .map(([clientId, v]) => ({ clientId, name: clientById[clientId]?.name || "Cliente", ...v }))
    .sort((a, b) => b.overdueTotal - a.overdueTotal || b.upcomingTotal - a.upcomingTotal || a.name.localeCompare(b.name));
  const overdueClients = outstandingList.filter((o) => o.overdueTotal > 0);
  const overdueGrandTotal = overdueClients.reduce((sum, o) => sum + o.overdueTotal, 0);
  const overdueClassCount = overdueClients.reduce((sum, o) => sum + o.overdue.length, 0);

  function renderOutstandingItem(it: OutstandingItem, clientId: string, overdue: boolean) {
    const days = overdue ? daysSince(it.date) : 0;
    return (
      <div
        key={it.classId}
        className="flex items-center justify-between gap-2 py-1.5 pl-2.5 flex-wrap"
        style={{ fontSize: 12.5, borderLeft: `3px solid ${overdue ? COLORS.danger : COLORS.border}` }}
      >
        <span style={{ color: overdue ? COLORS.ink : COLORS.inkSoft }}>
          {formatDateShort(it.date)}{it.time && `, ${it.time}`} · {classTitle(it.isIndividual, it.typeId, typeById)} ·{" "}
          <span style={{ color: overdue ? COLORS.danger : COLORS.inkSoft, fontWeight: 600 }}>{formatLune(it.owed)}</span>
          {it.status === "partial" && <span style={{ color: COLORS.inkSoft }}> (parziale)</span>}
          {overdue && (
            <span style={{ fontSize: 11, color: COLORS.danger }}> · {days === 0 ? "oggi" : days === 1 ? "da 1 giorno" : `da ${days} giorni`}</span>
          )}
        </span>
        <button onClick={() => onMarkClassPaymentPaid(it.classId, clientId)} className="flex items-center gap-1.5 px-3 rounded-lg font-semibold" style={{ minHeight: 40, color: COLORS.primaryDark, fontSize: 13, border: `1px solid ${withAlpha(COLORS.primary, 45)}` }}>
          <Check size={14} /> Segna pagato
        </button>
      </div>
    );
  }

  const linkedByPackage = useMemo(() => {
    const map: Record<string, { date: string; time: string; typeId: string | null; isIndividual: boolean }[]> = {};
    classes.forEach((c) => {
      Object.entries(c.payments || {}).forEach(([, pay]) => {
        if (pay.status === "package" && pay.packageId) {
          (map[pay.packageId] = map[pay.packageId] || []).push({ date: c.date, time: c.time, typeId: c.typeId, isIndividual: c.isIndividual });
        }
      });
    });
    Object.values(map).forEach((list) => list.sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || ""))));
    return map;
  }, [classes]);

  const sortedPackages = [...packages].sort((a, b) => b.date.localeCompare(a.date));
  const sellSuggestions = sellQuery.trim() ? clients.filter((c) => c.name.toLowerCase().includes(sellQuery.trim().toLowerCase())).slice(0, 6) : [];
  const ledgerSuggestions = ledgerQuery.trim() ? clients.filter((c) => c.name.toLowerCase().includes(ledgerQuery.trim().toLowerCase())).slice(0, 6) : [];

  const linkableClasses = sellClientId
    ? classes
        .filter((c) => c.clientIds.includes(sellClientId) && c.typeId && typeById[c.typeId]?.packageEligible && !["package", "gift"].includes(c.payments?.[sellClientId]?.status ?? ""))
        .sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")))
    : [];

  function toggleLink(classId: string) {
    setLinkSelected((cur) => {
      const next = new Set(cur);
      if (next.has(classId)) next.delete(classId);
      else next.add(classId);
      return next;
    });
  }

  function confirmSell() {
    let clientId = sellClientId;
    if (!clientId && sellQuery.trim()) {
      const client: ClientItem = { id: crypto.randomUUID(), name: sellQuery.trim(), phone: "", notes: "", disabled: false, hasAccount: false };
      onUpsertClient(client);
      clientId = client.id;
    }
    if (!clientId) return;
    onSellPackage({ clientId, paidAmount: sellPaid === "" ? defaults.packagePrice : Number(sellPaid) || 0, linkClassIds: Array.from(linkSelected) });
    setSellOpen(false);
    setSellQuery("");
    setSellClientId(null);
    setSellPaid("");
    setLinkSelected(new Set());
  }

  function startEditPkg(p: PackageWithUsage) {
    setEditingPkgId(p.id);
    setEditDraft({ date: p.date, used: p.usedCount, paidAmount: p.paidAmount });
  }
  function saveEditPkg(p: PackageWithUsage) {
    const desiredUsed = Math.max(0, Math.min(p.size, Number(editDraft.used) || 0));
    const manualAdjustment = desiredUsed - p.autoUsed;
    onUpdatePackageDetails(p.id, {
      date: editDraft.date,
      manualAdjustment,
      paidAmount: Math.max(0, Math.min(p.price, Number(editDraft.paidAmount) || 0)),
    });
    setEditingPkgId(null);
  }

  function confirmLedger() {
    let clientId = ledgerClientId;
    if (!clientId && ledgerQuery.trim()) {
      const client: ClientItem = { id: crypto.randomUUID(), name: ledgerQuery.trim(), phone: "", notes: "", disabled: false, hasAccount: false };
      onUpsertClient(client);
      clientId = client.id;
    }
    if (!clientId || !ledgerAmount) return;
    onAddLedgerEntry({ clientId, kind: ledgerKind, amount: Number(ledgerAmount) || 0, note: ledgerNote });
    setLedgerOpen(false);
    setLedgerQuery("");
    setLedgerClientId(null);
    setLedgerAmount("");
    setLedgerNote("");
  }

  const packagesOwed = packages.filter((p) => p.price > p.paidAmount).length;
  const eventsOwed = eventPaymentGroups.filter((g) => g.owed > 0).length;

  return (
    <div>
      <h1 className="mb-3" style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 600, color: COLORS.heading }}>
        Pagamenti
      </h1>
      <div className="mb-5">
        <Tabs
          label="Tipo di pagamento"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "due", label: "Classi", count: overdueClients.length, alert: true },
            { key: "packages", label: "Pacchetti", count: packagesOwed },
            { key: "events", label: "Eventi", count: eventsOwed },
            { key: "ledger", label: "Saldi", count: ledger.length },
          ]}
        />
      </div>

      <div className="mb-6" hidden={tab !== "due"}>
        <div className="flex items-center gap-2 mb-2">
          <Wallet size={16} color={COLORS.heading} />
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Da riscuotere per le classi</div>
        </div>
        {overdueClients.length > 0 && (
          <div
            className="mb-3 flex items-start gap-2.5 rounded-xl px-3.5 py-3"
            style={{ background: withAlpha(COLORS.danger, 8), border: `1px solid ${withAlpha(COLORS.danger, 30)}` }}
          >
            <AlertCircle size={17} color={COLORS.danger} className="flex-shrink-0" style={{ marginTop: 1 }} />
            <div style={{ fontSize: 12.5, color: COLORS.ink }}>
              <div style={{ fontWeight: 700, color: COLORS.danger }}>
                Pagamenti arretrati, {formatLune(overdueGrandTotal)}
              </div>
              {overdueClassCount} {overdueClassCount === 1 ? "classe già svolta" : "classi già svolte"} da saldare, {overdueClients.length}{" "}
              {overdueClients.length === 1 ? "cliente" : "clienti"}. I clienti con l&apos;app vedono un promemoria discreto nella loro area.
            </div>
          </div>
        )}
        {outstandingList.length === 0 ? (
          <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="px-1">
            Tutti in regola, nessun pagamento in sospeso.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {outstandingList.map((o) => {
              const isOpen = expandedClientId === o.clientId;
              const hasOverdue = o.overdueTotal > 0;
              return (
                <div
                  key={o.clientId}
                  className="rounded-xl overflow-hidden"
                  style={{
                    background: COLORS.card,
                    border: `1px solid ${hasOverdue ? withAlpha(COLORS.danger, 35) : COLORS.border}`,
                    borderLeft: `4px solid ${hasOverdue ? COLORS.danger : COLORS.border}`,
                  }}
                >
                  <button onClick={() => setExpandedClientId(isOpen ? null : o.clientId)} className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left flex-wrap">
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{o.name}</span>
                    <span className="flex items-center gap-1.5 flex-wrap">
                      {hasOverdue && <Badge color={COLORS.danger}>Arretrato {formatLune(o.overdueTotal)}</Badge>}
                      {o.upcomingTotal > 0 && <Badge color={COLORS.inkSoft}>In programma {formatLune(o.upcomingTotal)}</Badge>}
                    </span>
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 pt-1" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                      {o.overdue.length > 0 && (
                        <div className="mt-2">
                          <div className="flex items-center gap-1.5 mb-1" style={{ fontSize: 11, fontWeight: 700, color: COLORS.danger, textTransform: "uppercase", letterSpacing: 0.6 }}>
                            <AlertCircle size={12} /> Classi già svolte
                          </div>
                          <div className="flex flex-col gap-1">{o.overdue.map((it) => renderOutstandingItem(it, o.clientId, true))}</div>
                        </div>
                      )}
                      {o.upcoming.length > 0 && (
                        <div className="mt-2.5">
                          <div className="flex items-center gap-1.5 mb-1" style={{ fontSize: 11, fontWeight: 700, color: COLORS.inkSoft, textTransform: "uppercase", letterSpacing: 0.6 }}>
                            <CalendarClock size={12} /> Classi in programma
                          </div>
                          <div className="flex flex-col gap-1">{o.upcoming.map((it) => renderOutstandingItem(it, o.clientId, false))}</div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mb-6" hidden={tab !== "events"}>
        <div className="flex items-center gap-2 mb-2">
          <Ticket size={16} color={COLORS.heading} />
          <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Eventi</div>
        </div>
        {eventsError && (
          <div className="mb-2 flex items-center gap-1.5 px-1" style={{ fontSize: 12, color: COLORS.danger }}>
            <AlertCircle size={13} /> Errore nel caricamento dei pagamenti eventi.
          </div>
        )}
        {eventPaymentGroups.length === 0 ? (
          <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="px-1">
            Nessuna prenotazione a eventi ancora.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {eventPaymentGroups.map((g) => {
              const isOpen = expandedEventId === g.eventId;
              return (
                <div key={g.eventId} className="rounded-xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                  <button onClick={() => setExpandedEventId(isOpen ? null : g.eventId)} className="w-full flex items-center justify-between px-4 py-3 text-left gap-2 flex-wrap">
                    <div>
                      <span style={{ fontSize: 14, fontWeight: 600 }}>{g.event!.name}</span>
                      <span style={{ fontSize: 12, color: COLORS.inkSoft }}> · {formatDateShort(g.event!.date)}</span>
                    </div>
                    {g.owed > 0 ? (
                      isPastClass(g.event!.date, g.event!.time) ? (
                        <Badge color={COLORS.danger}>Arretrato {formatLune(g.owed)}</Badge>
                      ) : (
                        <Badge color={COLORS.inkSoft}>{formatLune(g.owed)} da riscuotere</Badge>
                      )
                    ) : (
                      <Badge color={COLORS.success}>Saldato · {formatLune(g.paid)}</Badge>
                    )}
                  </button>
                  {isOpen && (
                    <div className="px-4 pb-3 flex flex-col gap-1.5" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                      {g.bookings.map((b) => (
                        <div key={b.id} className="flex items-center justify-between gap-2 pt-2.5 flex-wrap" style={{ fontSize: 12.5 }}>
                          <span>
                            {b.displayName}
                            {b.plusOne && " (+1)"} —{" "}
                            <span style={{ fontWeight: 600 }}>{formatLune(b.price * (b.plusOne ? 2 : 1))}</span>
                          </span>
                          <button
                            onClick={() => toggleEventBookingPaid(b)}
                            className="flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-lg"
                            style={{
                              color: b.paymentStatus === "paid" ? COLORS.success : COLORS.danger,
                              border: `1px solid ${withAlpha(b.paymentStatus === "paid" ? COLORS.success : COLORS.danger, 33)}`,
                              background: withAlpha(b.paymentStatus === "paid" ? COLORS.success : COLORS.danger, 8),
                            }}
                          >
                            <Check size={12} /> {b.paymentStatus === "paid" ? "Pagato" : "Da pagare"}
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="mb-6" hidden={tab !== "packages"}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <PackagePlus size={16} color={COLORS.heading} />
            <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Pacchetti</div>
          </div>
          <button onClick={() => setSellOpen((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg text-white" style={{ background: COLORS.primaryFill }}>
            <Plus size={14} /> Vendi pacchetto
          </button>
        </div>

        {sellOpen && (
          <div className="mb-3 p-3 rounded-xl" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="relative">
                <input
                  value={sellClientId ? clientById[sellClientId]?.name || "" : sellQuery}
                  onChange={(e) => {
                    setSellClientId(null);
                    setSellQuery(e.target.value);
                    setLinkSelected(new Set());
                  }}
                  placeholder="Cerca o aggiungi cliente…"
                  style={inputStyle}
                />
                {sellQuery.trim() && !sellClientId && (
                  <div className="absolute left-0 right-0 mt-1 overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(74,58,115,0.14)", zIndex: 10 }}>
                    {sellSuggestions.map((c) => (
                      <button
                        key={c.id}
                        onClick={() => {
                          setSellClientId(c.id);
                          setSellQuery("");
                        }}
                        className="w-full text-left px-3 py-2 flex items-center gap-2"
                        style={{ fontSize: 13 }}
                      >
                        <User size={13} color={COLORS.inkSoft} /> {c.name}
                      </button>
                    ))}
                    <div className="px-3 py-1.5" style={{ fontSize: 12, color: COLORS.inkSoft }}>
                      Oppure invio come nuovo cliente
                    </div>
                  </div>
                )}
              </div>
              <input type="number" min={0} value={sellPaid} onChange={(e) => setSellPaid(e.target.value)} placeholder={`Pagato ora (lune, def. ${defaults.packagePrice})`} style={inputStyle} />
            </div>

            {sellClientId && linkableClasses.length > 0 && (
              <div className="mb-2 p-2 rounded-lg" style={{ background: COLORS.subtle }}>
                <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft }} className="mb-1.5">
                  Classi già prenotate da collegare a questo pacchetto (facoltativo)
                </div>
                <div className="flex flex-col gap-1">
                  {linkableClasses.map((c) => {
                    const sel = linkSelected.has(c.id);
                    return (
                      <button key={c.id} onClick={() => toggleLink(c.id)} className="flex items-center gap-1.5 text-left" style={{ fontSize: 12 }}>
                        {sel ? <CheckSquare size={13} color={COLORS.primary} /> : <Square size={13} color={COLORS.inkSoft} />}
                        {formatDateShort(c.date)}{c.time && `, ${c.time}`} · {classTitle(c.isIndividual, c.typeId, typeById)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-between">
              <span style={{ fontSize: 12, color: COLORS.inkSoft }}>
                {defaults.packageSize} classi · {formatLune(defaults.packagePrice)}
              </span>
              <button onClick={confirmSell} className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white" style={{ background: COLORS.primaryFill }}>
                Registra
              </button>
            </div>
          </div>
        )}

        {sortedPackages.length === 0 ? (
          <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="px-1">
            Nessun pacchetto venduto ancora.
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            {sortedPackages.map((p) => {
              const debt = p.price - p.paidAmount;
              const isEditing = editingPkgId === p.id;
              const linked = linkedByPackage[p.id] || [];
              const futureReserved = Math.max(0, p.reservedTotal - p.usedCount);
              return (
                <div key={p.id} className="p-3 rounded-xl" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                  <div className="flex items-center justify-between mb-1">
                    <span style={{ fontSize: 13.5, fontWeight: 600 }}>{clientById[p.clientId]?.name || "Cliente"}</span>
                    <div className="flex items-center" style={{ margin: "-8px -10px -8px 0" }}>
                      <button onClick={() => (isEditing ? setEditingPkgId(null) : startEditPkg(p))} className="flex items-center justify-center" style={{ width: 40, height: 40, color: COLORS.primaryDark }} title="Modifica pacchetto" aria-label="Modifica pacchetto">
                        <Pencil size={16} />
                      </button>
                      <button onClick={() => setConfirmDeletePkg(p)} className="flex items-center justify-center" style={{ width: 40, height: 40, color: COLORS.inkSoft }} title="Elimina pacchetto" aria-label="Elimina pacchetto">
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mb-2 p-2 rounded-lg" style={{ background: COLORS.subtle }}>
                      <div className="grid grid-cols-3 gap-2 mb-2">
                        <Field label="Data acquisto">
                          <input type="date" value={editDraft.date} onChange={(e) => setEditDraft((d) => ({ ...d, date: e.target.value }))} style={{ ...inputStyle, fontSize: 12 }} />
                        </Field>
                        <Field label={`Classi svolte (su ${p.size})`}>
                          <input
                            type="number"
                            min={0}
                            max={p.size}
                            value={editDraft.used}
                            onChange={(e) => setEditDraft((d) => ({ ...d, used: Number(e.target.value) }))}
                            style={{ ...inputStyle, fontSize: 12 }}
                          />
                        </Field>
                        <Field label="Pagato (lune)">
                          <input
                            type="number"
                            min={0}
                            max={p.price}
                            value={editDraft.paidAmount}
                            onChange={(e) => setEditDraft((d) => ({ ...d, paidAmount: Number(e.target.value) }))}
                            style={{ ...inputStyle, fontSize: 12 }}
                          />
                        </Field>
                      </div>
                      <div style={{ fontSize: 11, color: COLORS.inkSoft }} className="mb-2">
                        Calcolato in automatico dalle classi prenotate, {p.autoUsed} svolte finora. Cambia il numero solo per correggere classi fatte prima di usare l&apos;app.
                      </div>
                      <div className="flex justify-end gap-2">
                        <button onClick={() => setEditingPkgId(null)} className="px-2.5 py-1 rounded-md text-xs font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
                          Annulla
                        </button>
                        <button onClick={() => saveEditPkg(p)} className="px-2.5 py-1 rounded-md text-xs font-semibold text-white" style={{ background: COLORS.primaryFill }}>
                          Salva
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div style={{ fontSize: 12, color: COLORS.inkSoft }} className="mb-1.5">
                      Acquistato il {formatDay(p.date)} · {p.usedCount} svolte{futureReserved > 0 && ` · ${futureReserved} prenotate`} · {p.remaining} disponibili su {p.size}
                    </div>
                  )}

                  {!isEditing && linked.length > 0 && (
                    <div className="mb-2 flex flex-col gap-0.5">
                      {linked.map((l, i) => (
                        <span key={i} style={{ fontSize: 11, color: COLORS.inkSoft }}>
                          {formatDateShort(l.date)}{l.time && `, ${l.time}`} · {classTitle(l.isIndividual, l.typeId, typeById)}
                        </span>
                      ))}
                    </div>
                  )}

                  {!isEditing && (
                    <div className="flex items-center justify-between flex-wrap gap-2">
                      <span style={{ fontSize: 12, fontWeight: 600, color: debt > 0 ? COLORS.danger : COLORS.success }}>
                        {debt > 0 ? `Debito ${formatLune(debt)} di ${formatLune(p.price)}` : `Saldato · ${formatLune(p.price)}`}
                      </span>
                      {debt > 0 && (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min={0}
                            value={payAmounts[p.id] ?? ""}
                            onChange={(e) => setPayAmounts((a) => ({ ...a, [p.id]: e.target.value }))}
                            placeholder="lune"
                            aria-label="Importo pagato in lune"
                            style={{ width: 80, height: 40, fontSize: 13, border: `1px solid ${COLORS.border}`, borderRadius: 8, padding: "3px 8px", background: COLORS.bg }}
                          />
                          <button
                            onClick={() => {
                              onRecordPackagePayment(p.id, Number(payAmounts[p.id]) || debt);
                              setPayAmounts((a) => ({ ...a, [p.id]: "" }));
                            }}
                            className="text-sm font-semibold px-3 rounded-lg text-white"
                            style={{ minHeight: 40, background: COLORS.primaryFill }}
                          >
                            Registra
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div hidden={tab !== "ledger"}>
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Moon size={16} color={COLORS.heading} />
            <div style={{ fontFamily: "var(--font-display)", fontSize: 19, fontWeight: 600, color: COLORS.heading }}>Crediti e debiti</div>
          </div>
          <button onClick={() => setLedgerOpen((v) => !v)} className="flex items-center gap-1.5 text-sm font-semibold px-3 py-1.5 rounded-lg text-white" style={{ background: COLORS.primaryFill }}>
            <Plus size={14} /> Aggiungi nota
          </button>
        </div>
        <div style={{ fontSize: 12, color: COLORS.inkSoft }} className="mb-2">
          Per saldi non legati a una classe o a un pacchetto specifico, per esempio un anticipo o un conto in sospeso da prima.
        </div>

        {ledgerOpen && (
          <div className="mb-3 p-3 rounded-xl" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
            <div className="relative mb-2">
              <input
                value={ledgerClientId ? clientById[ledgerClientId]?.name || "" : ledgerQuery}
                onChange={(e) => {
                  setLedgerClientId(null);
                  setLedgerQuery(e.target.value);
                }}
                placeholder="Cerca o aggiungi cliente…"
                style={inputStyle}
              />
              {ledgerQuery.trim() && !ledgerClientId && (
                <div className="absolute left-0 right-0 mt-1 overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 10, boxShadow: "0 8px 24px rgba(74,58,115,0.14)", zIndex: 10 }}>
                  {ledgerSuggestions.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setLedgerClientId(c.id);
                        setLedgerQuery("");
                      }}
                      className="w-full text-left px-3 py-2 flex items-center gap-2"
                      style={{ fontSize: 13 }}
                    >
                      <User size={13} color={COLORS.inkSoft} /> {c.name}
                    </button>
                  ))}
                  <div className="px-3 py-1.5" style={{ fontSize: 12, color: COLORS.inkSoft }}>
                    Oppure invio come nuovo cliente
                  </div>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2 mb-2">
              <div className="flex rounded-lg overflow-hidden" style={{ border: `1px solid ${COLORS.border}` }}>
                <button
                  onClick={() => setLedgerKind("debt")}
                  className="flex-1 py-2 text-xs font-semibold"
                  style={{ background: ledgerKind === "debt" ? COLORS.dangerFill : "transparent", color: ledgerKind === "debt" ? "#fff" : COLORS.ink }}
                >
                  Debito
                </button>
                <button
                  onClick={() => setLedgerKind("credit")}
                  className="flex-1 py-2 text-xs font-semibold"
                  style={{ background: ledgerKind === "credit" ? COLORS.successFill : "transparent", color: ledgerKind === "credit" ? "#fff" : COLORS.ink }}
                >
                  Credito
                </button>
              </div>
              <input type="number" min={0} value={ledgerAmount} onChange={(e) => setLedgerAmount(e.target.value)} placeholder="Importo (lune)" style={inputStyle} />
            </div>
            <input value={ledgerNote} onChange={(e) => setLedgerNote(e.target.value)} placeholder="Nota (facoltativa)" style={{ ...inputStyle, marginBottom: 8 }} />
            <div className="flex justify-end">
              <button onClick={confirmLedger} className="px-3 py-1.5 rounded-lg text-sm font-semibold text-white" style={{ background: COLORS.primaryFill }}>
                Salva
              </button>
            </div>
          </div>
        )}

        {ledger.length === 0 ? (
          <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="px-1">
            Nessuna nota di credito o debito.
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            {[...ledger]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((e) => (
                <div key={e.id} className="flex items-center justify-between px-3 py-2 rounded-lg flex-wrap gap-1.5" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                  <div style={{ fontSize: 12.5 }}>
                    <span style={{ fontWeight: 600 }}>{clientById[e.clientId]?.name || "Cliente"}</span>
                    {" · "}
                    <span style={{ color: e.kind === "debt" ? COLORS.danger : COLORS.success, fontWeight: 600 }}>
                      {e.kind === "debt" ? "Debito" : "Credito"} {formatLune(e.amount)}
                    </span>
                    {e.note && <span style={{ color: COLORS.inkSoft }}> — {e.note}</span>}
                    <span style={{ color: COLORS.inkSoft }}> · {formatDay(e.date)}</span>
                  </div>
                  <button onClick={() => setConfirmSettle(e)} className="flex items-center gap-1.5 px-3 rounded-lg text-sm font-semibold" style={{ minHeight: 40, color: COLORS.primaryDark, border: `1px solid ${COLORS.border}` }}>
                    <Check size={14} /> Salda
                  </button>
                </div>
              ))}
          </div>
        )}
      </div>

      {confirmDeletePkg && (
        <ConfirmDialog
          title="Eliminare questo pacchetto?"
          confirmLabel="Elimina pacchetto"
          onClose={() => setConfirmDeletePkg(null)}
          onConfirm={() => {
            onDeletePackage(confirmDeletePkg.id);
            setConfirmDeletePkg(null);
          }}
        >
          Il pacchetto di {clientById[confirmDeletePkg.clientId]?.name || "questo cliente"} e i pagamenti registrati spariranno. L&apos;azione non può essere annullata.
        </ConfirmDialog>
      )}
      {confirmSettle && (
        <ConfirmDialog
          title={confirmSettle.kind === "debt" ? "Debito saldato?" : "Credito usato?"}
          confirmLabel="Sì, togli dalla lista"
          tone="primary"
          onClose={() => setConfirmSettle(null)}
          onConfirm={() => {
            onDeleteLedgerEntry(confirmSettle.id);
            setConfirmSettle(null);
          }}
        >
          {clientById[confirmSettle.clientId]?.name || "Cliente"}, {formatLune(confirmSettle.amount)}
          {confirmSettle.note ? ` (${confirmSettle.note})` : ""}. La nota verrà eliminata.
        </ConfirmDialog>
      )}
    </div>
  );
}
