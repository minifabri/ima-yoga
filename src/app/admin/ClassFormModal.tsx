"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, X, Plus, Trash2, Search, Check, ListPlus, CheckSquare, Square, Copy, Lock, LockOpen, Eye, EyeOff, Download, Gift, Share2 } from "lucide-react";
import { downloadIcsFile } from "@/lib/ics";
import { normalizePlaylistUrl } from "@/lib/playlist";
import { Modal, Field, FieldGroup, CapacityBar, CloseButton, Tabs, inputStyle, useUnsavedGuard } from "./ui";
import { formatDateLong, isWeekend } from "@/lib/dates";
import { PlaylistField } from "./PlaylistField";
import { COLORS, withAlpha } from "./colors";
import { genId, dateKey } from "./utils";
import type { ClassItem, ClassType, ClientItem, Level, PackageWithUsage, Payment, PaymentStatus } from "./types";

type ModalData = { mode: "new"; date: Date } | { mode: "edit"; classItem: ClassItem };

type ClassClipboard = {
  typeId: string;
  levelId: string;
  time: string;
  capacity: number;
  notes: string;
  description: string;
  playlistUrl: string;
  bookingsOpen: boolean;
  priceOverride: number | null;
  isFree: boolean;
};

function paymentMeta(status: PaymentStatus) {
  switch (status) {
    case "paid":
      return { label: "Pagato", color: COLORS.success };
    case "partial":
      return { label: "Parziale", color: COLORS.goldText };
    case "package":
      return { label: "Pacchetto", color: COLORS.primary };
    case "gift":
      return { label: "Omaggio", color: COLORS.success };
    default:
      return { label: "Da pagare", color: COLORS.danger };
  }
}

export function ClassFormModal({
  data,
  classTypes,
  levels,
  clients,
  packages,
  recentClientIds,
  defaultTime,
  defaultCapacity,
  singleClassPrice,
  onClose,
  onSave,
  onDelete,
  onAddClient,
  onOpenSettings,
  onCopy,
}: {
  data: ModalData;
  classTypes: ClassType[];
  levels: Level[];
  clients: ClientItem[];
  packages: PackageWithUsage[];
  recentClientIds: string[];
  defaultTime: string;
  defaultCapacity: number;
  singleClassPrice: number;
  onClose: () => void;
  // `repeatWeeks`: per una classe nuova, quante settimane di fila crearla (1 = solo questa).
  onSave: (item: ClassItem, repeatWeeks: number) => Promise<void>;
  onDelete: (id: string) => void;
  onAddClient: (client: ClientItem) => void;
  onOpenSettings: () => void;
  onCopy: (clip: ClassClipboard) => void;
}) {
  const editing = data.mode === "edit";
  const base = editing ? data.classItem : null;

  const [date, setDate] = useState(editing ? base!.date : dateKey(data.date));
  const [time, setTime] = useState(editing ? base!.time || "" : defaultTime);
  const [typeId, setTypeId] = useState(editing ? base!.typeId ?? "" : classTypes[0]?.id || "");
  const [levelId, setLevelId] = useState(editing ? base!.levelId : levels[0]?.id || "");
  const [capacity, setCapacity] = useState<number | string>(editing ? base!.capacity ?? defaultCapacity : defaultCapacity);
  const [notes, setNotes] = useState(editing ? base!.notes || "" : "");
  const [description, setDescription] = useState(editing ? base!.description || "" : "");
  const [playlistUrl, setPlaylistUrl] = useState(editing ? base!.playlistUrl || "" : "");
  const [bookingsOpen, setBookingsOpen] = useState(editing ? base!.bookingsOpen : true);
  const [priceOverride, setPriceOverride] = useState<number | string>(editing ? base!.priceOverride ?? "" : "");
  const [isFree, setIsFree] = useState(editing ? base!.isFree : false);
  const [published, setPublished] = useState(editing ? base!.published : false);
  const [clientIds, setClientIds] = useState<string[]>(editing ? base!.clientIds || [] : []);
  const [waitlistIds, setWaitlistIds] = useState<string[]>(editing ? base!.waitlistIds || [] : []);
  const [payments, setPayments] = useState<Record<string, Payment>>(editing ? base!.payments || {} : {});
  const [query, setQuery] = useState("");
  // L'id resta lo stesso anche se si riprova dopo un errore, così non si creano doppioni.
  const [newId] = useState(genId);
  const [repeatWeeks, setRepeatWeeks] = useState(1);
  // Di una classe già creata interessa soprattutto chi viene: si apre da lì.
  const [tab, setTab] = useState<"people" | "details">(editing ? "people" : "details");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [copied, setCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const addSelectedRef = useRef<HTMLButtonElement>(null);
  const hasSelection = selectedIds.size > 0;
  // Su mobile il pulsante "Aggiungi selezionati" può finire sotto la tastiera: lo porta in vista.
  useEffect(() => {
    if (hasSelection) addSelectedRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [hasSelection]);

  const typeObj = classTypes.find((t) => t.id === typeId);
  const bookedClients = clientIds.map((id) => clients.find((c) => c.id === id)).filter((c): c is ClientItem => !!c);
  const waitlistClients = waitlistIds.map((id) => clients.find((c) => c.id === id)).filter((c): c is ClientItem => !!c);
  const capNum = Number(capacity) || 0;
  const isFull = capNum > 0 && clientIds.length >= capNum;
  const allBookedIds = new Set([...clientIds, ...waitlistIds]);
  const suggestions = query.trim()
    ? clients.filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()) && !allBookedIds.has(c.id)).slice(0, 6)
    : [];
  const recentSuggestions = recentClientIds
    .map((id) => clients.find((c) => c.id === id))
    .filter((c): c is ClientItem => !!c && !allBookedIds.has(c.id))
    .slice(0, 6);

  // Link per prenotarsi a questa classe (vedi /calendario): usa data e stato
  // salvati, perché il link deve portare alla classe com'è adesso per i clienti.
  const canShareLink = editing && base!.published;
  function handleShareLink() {
    if (!canShareLink) return;
    const url = `${window.location.origin}/calendario?${new URLSearchParams({ classe: base!.id, data: base!.date }).toString()}`;
    const savedType = classTypes.find((t) => t.id === base!.typeId);
    const isTouch = window.matchMedia("(pointer: coarse)").matches;
    if (isTouch && typeof navigator.share === "function") {
      navigator.share({ title: savedType?.name || "Classe di yoga", url }).catch(() => {});
      return;
    }
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setLinkCopied(true);
        setTimeout(() => setLinkCopied(false), 1600);
      })
      .catch(() => {});
  }

  function effectivePrice(): number {
    if (isFree) return 0;
    if (priceOverride === "") return Number(singleClassPrice) || 0;
    return Number(priceOverride) || 0;
  }

  // Riallinea gli iscritti già presenti quando si cambia il prezzo della classe
  // o la si segna/smarca come gratuita (ma non al primo render, per non toccare
  // i prezzi già registrati solo perché il prezzo di default è cambiato nel frattempo).
  const skipPriceSync = useRef(true);
  useEffect(() => {
    if (skipPriceSync.current) {
      skipPriceSync.current = false;
      return;
    }
    const price = effectivePrice();
    setPayments((cur) => {
      const next = { ...cur };
      let changed = false;
      for (const id of clientIds) {
        const p = cur[id];
        if (!p) continue;
        if (isFree) {
          if (p.status !== "paid" || p.amount !== 0 || p.price !== 0) {
            next[id] = { status: "paid", amount: 0, price: 0 };
            changed = true;
          }
        } else if (p.price !== price) {
          const amount = p.status === "paid" || p.status === "package" ? price : p.amount;
          next[id] = { ...p, price, amount };
          changed = true;
        }
      }
      return changed ? next : cur;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFree, priceOverride]);

  function toggleSelect(id: string) {
    setSelectedIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Pacchetto a cui l'iscritto era già collegato su questa classe (versione salvata).
  // Il suo "remaining" conta già questa lezione, quindi può essere 0 anche se la
  // lezione rientra a pieno titolo nel pacchetto: va sempre considerato disponibile.
  function savedPackageFor(clientId: string) {
    const saved = base?.payments?.[clientId];
    if (saved?.status !== "package" || !saved.packageId) return null;
    return packages.find((p) => p.id === saved.packageId) || null;
  }

  function eligiblePackageFor(clientId: string) {
    if (!typeObj?.packageEligible) return null;
    const saved = savedPackageFor(clientId);
    if (saved) return saved;
    const candidates = packages
      .filter((p) => p.clientId === clientId && p.date <= date && p.remaining > 0)
      .sort((a, b) => a.date.localeCompare(b.date));
    return candidates[0] || null;
  }

  function initPayment(id: string, cur: Record<string, Payment>): Record<string, Payment> {
    if (cur[id]) return cur;
    if (isFree) return { ...cur, [id]: { status: "paid", amount: 0, price: 0 } };
    const price = effectivePrice();
    const pkg = eligiblePackageFor(id);
    if (pkg) return { ...cur, [id]: { status: "package", amount: price, price, packageId: pkg.id } };
    return { ...cur, [id]: { status: "unpaid", amount: 0, price } };
  }

  function addPersonId(id: string) {
    if (isFull) {
      setWaitlistIds((ids) => [...ids, id]);
    } else {
      setClientIds((ids) => [...ids, id]);
      setPayments((p) => initPayment(id, p));
    }
    setQuery("");
  }
  function addExistingClient(client: ClientItem) {
    addPersonId(client.id);
  }
  function addNewClient() {
    const name = query.trim();
    if (!name) return;
    const client: ClientItem = { id: genId(), name, phone: "", notes: "", disabled: false, hasAccount: false };
    onAddClient(client);
    addPersonId(client.id);
  }
  function addSelected() {
    if (selectedIds.size === 0) return;
    const ids = Array.from(selectedIds);
    setClientIds((cur) => {
      const nextClients = [...cur];
      const nextWaitlist = [...waitlistIds];
      let nextPayments = { ...payments };
      ids.forEach((id) => {
        if (capNum > 0 && nextClients.length >= capNum) {
          nextWaitlist.push(id);
        } else {
          nextClients.push(id);
          nextPayments = initPayment(id, nextPayments);
        }
      });
      setWaitlistIds(nextWaitlist);
      setPayments(nextPayments);
      return nextClients;
    });
    setSelectedIds(new Set());
    setQuery("");
  }
  function removeClient(id: string) {
    const filtered = clientIds.filter((x) => x !== id);
    const nextPayments = { ...payments };
    delete nextPayments[id];
    if ((capNum === 0 || filtered.length < capNum) && waitlistIds.length > 0) {
      const [promoted, ...rest] = waitlistIds;
      setClientIds([...filtered, promoted]);
      setWaitlistIds(rest);
      setPayments(initPayment(promoted, nextPayments));
    } else {
      setClientIds(filtered);
      setPayments(nextPayments);
    }
  }
  function removeFromWaitlist(id: string) {
    setWaitlistIds((ids) => ids.filter((x) => x !== id));
  }
  function promoteFromWaitlist(id: string) {
    setWaitlistIds((ids) => ids.filter((x) => x !== id));
    setClientIds((ids) => [...ids, id]);
    setPayments((p) => initPayment(id, p));
  }
  function handlePaymentChange(id: string, status: PaymentStatus) {
    setPayments((p) => {
      const cur = p[id] || { status: "unpaid" as const, amount: 0, price: effectivePrice() };
      const next: Payment = { ...cur, status };
      if (status === "paid") next.amount = cur.price;
      if (status === "unpaid") {
        next.amount = 0;
        next.packageId = undefined;
      }
      if (status === "partial") next.packageId = undefined;
      if (status === "gift") {
        next.amount = 0;
        next.packageId = undefined;
      }
      if (status === "package") {
        const pkg =
          savedPackageFor(id) ||
          packages
            .filter((pp) => pp.clientId === id && pp.remaining > 0)
            .sort((a, b) => a.date.localeCompare(b.date))[0];
        next.packageId = pkg?.id;
        next.amount = cur.price;
      }
      return { ...p, [id]: next };
    });
  }
  function handlePartialAmount(id: string, amount: string) {
    setPayments((p) => ({ ...p, [id]: { ...(p[id] || {}), amount: Number(amount) || 0 } as Payment }));
  }

  function handleTypeChange(newTypeId: string) {
    setTypeId(newTypeId);
    const t = classTypes.find((x) => x.id === newTypeId);
    if (t?.defaultCapacity != null) setCapacity(t.defaultCapacity);
  }

  function buildItem(): ClassItem {
    return {
      id: editing ? base!.id : newId,
      date,
      time,
      typeId,
      levelId,
      capacity: capNum,
      notes: notes.trim(),
      description: description.trim(),
      playlistUrl: normalizePlaylistUrl(playlistUrl) ?? "",
      bookingsOpen,
      priceOverride: priceOverride === "" ? null : Number(priceOverride) || 0,
      isFree,
      published,
      clientIds,
      waitlistIds,
      payments,
      isIndividual: false,
      personalClientId: null,
    };
  }

  // Il modulo resta aperto finché il salvataggio non è andato a buon fine: se
  // qualcosa va storto i dati scritti non si perdono e si può riprovare.
  async function handleSave() {
    if (saving || !typeId) return;
    if (!date || !time) return setSaveError("Indica data e orario.");
    if (isWeekend(date)) return setSaveError("Sabato e domenica non ci sono classi. Per il weekend crea un evento.");
    setSaveError("");
    setSaving(true);
    try {
      await onSave(buildItem(), editing ? 1 : repeatWeeks);
    } catch {
      setSaveError("Il salvataggio non è riuscito. Quello che hai scritto è ancora qui, riprova tra poco.");
      setSaving(false);
    }
  }

  const { requestClose, guardDialog } = useUnsavedGuard(
    { date, time, typeId, levelId, capacity, notes, description, playlistUrl, bookingsOpen, priceOverride, isFree, published, clientIds, waitlistIds, payments },
    onClose,
    handleSave
  );
  function handleCopy() {
    onCopy({
      typeId,
      levelId,
      time,
      capacity: capNum,
      notes: notes.trim(),
      description: description.trim(),
      playlistUrl: normalizePlaylistUrl(playlistUrl) ?? "",
      bookingsOpen,
      priceOverride: priceOverride === "" ? null : Number(priceOverride) || 0,
      isFree,
    });
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  if (classTypes.length === 0) {
    return (
      <Modal onClose={onClose} width={380}>
        <div className="p-6 text-center">
          <div className="font-semibold mb-2">Nessuna tipologia di classe</div>
          <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="mb-4">
            Crea prima una tipologia (es. Ashtanga, Flexibility) dalle impostazioni.
          </div>
          <button onClick={onOpenSettings} className="px-4 py-2 rounded-lg text-sm font-semibold text-white" style={{ background: COLORS.primaryFill }}>
            Vai alle impostazioni
          </button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal onClose={requestClose} width={500} pageOnMobile label={editing ? "Modifica classe" : "Nuova classe"}>
      {guardDialog}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, color: COLORS.heading }}>
          {editing ? typeObj?.name || "Classe" : "Nuova classe"}
          {editing && date && (
            <div style={{ fontFamily: "var(--font-body)", fontSize: 13, fontWeight: 500, color: COLORS.inkSoft }}>
              {formatDateLong(date)}, ore {time}
            </div>
          )}
        </div>
        <CloseButton onClick={requestClose} />
      </div>

      <div className="px-5 pt-3">
        <Tabs
          label="Sezioni della classe"
          value={tab}
          onChange={setTab}
          tabs={[
            { key: "people", label: "Iscritti", count: clientIds.length },
            { key: "details", label: "Dettagli" },
          ]}
        />
      </div>

      <div className="p-5 overflow-y-auto" style={{ flex: 1, minHeight: 0 }}>
        <div hidden={tab !== "details"}>
        <button
          type="button"
          onClick={() => setPublished((v) => !v)}
          className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium mb-4"
          style={{
            border: `1px solid ${withAlpha(published ? COLORS.success : COLORS.gold, 33)}`,
            color: published ? COLORS.success : COLORS.goldText,
            background: withAlpha(published ? COLORS.success : COLORS.gold, 8),
          }}
        >
          {published ? <Eye size={15} /> : <EyeOff size={15} />}
          <span className="flex-1 text-left">{published ? "Pubblicata, visibile ai clienti" : "Bozza, visibile solo a te"}</span>
          <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>{published ? "Rendi bozza" : "Pubblica"}</span>
        </button>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Field label="Data">
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} style={inputStyle} />
          </Field>
          <Field label="Orario">
            <input type="time" required value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle} />
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Field label="Tipologia">
            <select value={typeId} onChange={(e) => handleTypeChange(e.target.value)} style={inputStyle}>
              {classTypes.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Livello">
            <select value={levelId} onChange={(e) => setLevelId(e.target.value)} style={inputStyle}>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3 items-end">
          <FieldGroup label="Massimo iscritti">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCapacity((v) => Math.max(0, (Number(v) || 0) - 1))}
                className="flex items-center justify-center font-bold"
                style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${COLORS.border}`, color: COLORS.primaryDark, flexShrink: 0 }}
              >
                −
              </button>
              <input
                type="number"
                min={0}
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                style={{ ...inputStyle, textAlign: "center", minWidth: 0 }}
              />
              <button
                type="button"
                onClick={() => setCapacity((v) => (Number(v) || 0) + 1)}
                className="flex items-center justify-center font-bold"
                style={{ width: 30, height: 30, borderRadius: 8, border: `1px solid ${COLORS.border}`, color: COLORS.primaryDark, flexShrink: 0 }}
              >
                +
              </button>
            </div>
          </FieldGroup>
          <Field label={`Prezzo (default ${Number(singleClassPrice) || 0} lune)`}>
            <input
              type="number"
              min={0}
              step="0.5"
              disabled={isFree}
              value={priceOverride}
              onChange={(e) => setPriceOverride(e.target.value)}
              placeholder={String(Number(singleClassPrice) || 0)}
              style={{ ...inputStyle, opacity: isFree ? 0.5 : 1 }}
            />
          </Field>
        </div>

        <button
          type="button"
          onClick={() => setIsFree((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium mb-3"
          style={{
            border: `1px solid ${isFree ? COLORS.gold : COLORS.border}`,
            color: isFree ? COLORS.primaryDark : COLORS.inkSoft,
            background: isFree ? withAlpha(COLORS.gold, 16) : "transparent",
          }}
        >
          <Gift size={13} />
          {isFree ? "Classe gratuita" : "Segna come gratuita"}
        </button>

        <Field label="Note">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} placeholder="Facoltativo" style={{ ...inputStyle, resize: "vertical" }} />
        </Field>
        <div className="flex items-center gap-1" style={{ fontSize: 12, color: COLORS.inkSoft, marginTop: -4, marginBottom: 12 }}>
          <EyeOff size={11} /> Solo per te, i clienti non la vedono.
        </div>

        <div className="p-2.5 rounded-lg mb-3" style={{ background: COLORS.subtle, border: `1px solid ${COLORS.border}` }}>
          <div className="flex items-center gap-1.5 mb-1.5" style={{ fontSize: 12, fontWeight: 600, color: COLORS.primaryDark }}>
            <Eye size={13} /> Descrizione per i clienti
          </div>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={2}
            placeholder="Facoltativa, si aggiunge a quella della tipologia, se presente"
            style={{ ...inputStyle, resize: "vertical", background: COLORS.card }}
          />
          <div className="flex items-center gap-1 mt-1" style={{ fontSize: 12, color: COLORS.primaryDark }}>
            <Eye size={11} /> I clienti la vedranno aprendo questa classe.
          </div>
        </div>

        <PlaylistField value={playlistUrl} onChange={setPlaylistUrl} audience="i clienti la troveranno aprendo questa classe" />

        <button
          type="button"
          onClick={() => setBookingsOpen((v) => !v)}
          className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium mt-1"
          style={{
            border: `1px solid ${withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 33)}`,
            color: bookingsOpen ? COLORS.success : COLORS.danger,
            background: withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 8),
          }}
        >
          {bookingsOpen ? <LockOpen size={13} /> : <Lock size={13} />}
          {bookingsOpen ? "Iscrizioni aperte per questa classe" : "Iscrizioni chiuse per questa classe"}
        </button>

        {!editing && (
          <div className="mt-4">
            <Field label="Ripeti ogni settimana">
              <select value={repeatWeeks} onChange={(e) => setRepeatWeeks(Number(e.target.value))} style={inputStyle}>
                <option value={1}>No, solo questa data</option>
                {Array.from({ length: 11 }, (_, i) => i + 2).map((n) => (
                  <option key={n} value={n}>
                    Per {n} settimane di fila
                  </option>
                ))}
              </select>
            </Field>
            {repeatWeeks > 1 && (
              <div style={{ fontSize: 12.5, color: COLORS.inkSoft, lineHeight: 1.45 }}>
                Stesso giorno, orario e dettagli.{clientIds.length > 0 ? " Gli iscritti restano solo sulla prima data." : ""}
              </div>
            )}
          </div>
        )}
        </div>

        <div hidden={tab !== "people"}>
          {notes.trim() && (
            <div className="mb-3 p-2.5 rounded-lg" style={{ background: COLORS.subtle, fontSize: 13, whiteSpace: "pre-line" }}>
              <strong>Le tue note</strong>
              <br />
              {notes}
            </div>
          )}
          <div className="mb-3" style={{ maxWidth: 220 }}>
            <CapacityBar booked={bookedClients.length} capacity={capNum} waiting={waitlistClients.length} />
          </div>

          <div className="flex flex-col gap-1.5 mb-2">
            {bookedClients.map((c) => {
              const pay = payments[c.id] || { status: "unpaid" as const, amount: 0, price: effectivePrice() };
              const meta = paymentMeta(pay.status);
              const hasPackage =
                pay.status === "package" ||
                !!savedPackageFor(c.id) ||
                (typeObj?.packageEligible && packages.some((p) => p.clientId === c.id && p.remaining > 0));
              return (
                <div key={c.id} className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg flex-wrap" style={{ background: COLORS.subtle }}>
                  <span style={{ fontSize: 14, flex: 1, minWidth: 70 }}>{c.name}</span>
                  {pay.status === "partial" && (
                    <input
                      type="number"
                      min={0}
                      value={pay.amount}
                      onChange={(e) => handlePartialAmount(c.id, e.target.value)}
                      placeholder="lune"
                      style={{ width: 50, fontSize: 11, border: `1px solid ${COLORS.border}`, borderRadius: 6, padding: "3px 5px", background: COLORS.card }}
                    />
                  )}
                  <select
                    value={pay.status}
                    onChange={(e) => handlePaymentChange(c.id, e.target.value as PaymentStatus)}
                    style={{ fontSize: 11, fontWeight: 600, border: `1px solid ${withAlpha(meta.color, 33)}`, borderRadius: 6, padding: "3px 4px", color: meta.color, background: COLORS.card }}
                  >
                    <option value="unpaid">Da pagare</option>
                    <option value="paid">Pagato</option>
                    <option value="partial">Parziale</option>
                    <option value="gift">Omaggio</option>
                    {hasPackage && <option value="package">Pacchetto</option>}
                  </select>
                  <button onClick={() => removeClient(c.id)} aria-label={`Rimuovi ${c.name}`} title="Rimuovi" className="flex items-center justify-center" style={{ width: 36, height: 36, color: COLORS.inkSoft }}>
                    <X size={15} />
                  </button>
                </div>
              );
            })}
            {bookedClients.length === 0 && <span style={{ fontSize: 12, color: COLORS.inkSoft }}>Ancora nessun iscritto.</span>}
          </div>

          {waitlistClients.length > 0 && (
            <div className="mb-2">
              <div className="flex items-center gap-1.5 mb-1.5" style={{ fontSize: 12, fontWeight: 700, color: COLORS.goldText }}>
                <ListPlus size={13} /> Lista d&apos;attesa ({waitlistClients.length})
              </div>
              <div className="flex flex-wrap gap-1.5">
                {waitlistClients.map((c) => (
                  <span
                    key={c.id}
                    className="inline-flex items-center gap-1.5 rounded-full"
                    style={{ background: withAlpha(COLORS.gold, 16), fontSize: 12, padding: "3px 6px 3px 10px", border: `1px solid ${withAlpha(COLORS.gold, 33)}` }}
                  >
                    {c.name}
                    <button onClick={() => promoteFromWaitlist(c.id)} title="Conferma iscrizione" aria-label={`Conferma ${c.name}`} className="flex items-center justify-center" style={{ width: 34, height: 34, color: COLORS.primaryDark }}>
                      <Check size={15} />
                    </button>
                    <button onClick={() => removeFromWaitlist(c.id)} title="Rimuovi" aria-label={`Togli ${c.name} dalla lista d'attesa`} className="flex items-center justify-center" style={{ width: 34, height: 34, color: COLORS.inkSoft }}>
                      <X size={15} />
                    </button>
                  </span>
                ))}
              </div>
            </div>
          )}

          {recentSuggestions.length > 0 && (
            <div className="mb-2">
              <div style={{ fontSize: 11, fontWeight: 600, color: COLORS.inkSoft }} className="mb-1">
                Venuti di recente, tocca per selezionare
              </div>
              <div className="flex flex-wrap gap-1.5">
                {recentSuggestions.map((c) => {
                  const sel = selectedIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      onClick={() => toggleSelect(c.id)}
                      className="inline-flex items-center gap-1 rounded-full"
                      style={{
                        fontSize: 13,
                        minHeight: 36,
                        padding: "4px 12px 4px 10px",
                        background: sel ? COLORS.primaryFill : COLORS.card,
                        color: sel ? "#fff" : COLORS.ink,
                        border: `1px solid ${sel ? COLORS.primary : COLORS.border}`,
                      }}
                    >
                      {sel ? <CheckSquare size={12} /> : <Square size={12} />} {c.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="relative">
            <div className="flex items-center gap-2" style={{ ...inputStyle, padding: "6px 10px" }}>
              <Search size={14} color={COLORS.inkSoft} />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFull ? "Classe piena — aggiungi in lista d'attesa…" : "Cerca o aggiungi una persona…"}
                style={{ border: "none", outline: "none", fontSize: 13, flex: 1, background: "transparent" }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (suggestions[0]) addExistingClient(suggestions[0]);
                    else addNewClient();
                  }
                }}
              />
            </div>
            {query.trim() && (
              <div
                className="mt-1 overflow-hidden"
                style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 10 }}
              >
                {suggestions.map((c) => {
                  const sel = selectedIds.has(c.id);
                  return (
                    <button
                      key={c.id}
                      onClick={() => toggleSelect(c.id)}
                      className="w-full text-left px-3 py-2 flex items-center gap-2"
                      style={{ fontSize: 13, background: sel ? COLORS.subtle : "transparent" }}
                    >
                      {sel ? <CheckSquare size={13} color={COLORS.primary} /> : <Square size={13} color={COLORS.inkSoft} />} {c.name}
                    </button>
                  );
                })}
                <button onClick={addNewClient} className="w-full text-left px-3 py-2 flex items-center gap-2" style={{ fontSize: 13, color: COLORS.primaryDark, fontWeight: 600 }}>
                  <Plus size={13} /> Aggiungi &quot;{query.trim()}&quot; come nuovo cliente
                </button>
              </div>
            )}
          </div>

          {selectedIds.size > 0 && (
            <button
              ref={addSelectedRef}
              onClick={addSelected}
              className="mt-2 w-full flex items-center justify-center gap-1.5 py-2 rounded-lg text-sm font-semibold text-white"
              style={{ background: COLORS.primaryFill }}
            >
              <Plus size={14} /> Aggiungi {selectedIds.size} selezionat{selectedIds.size === 1 ? "o" : "i"}
            </button>
          )}
        </div>
      </div>

      {saveError && (
        <div role="alert" className="flex items-center gap-2 px-5 py-2.5" style={{ fontSize: 13.5, color: COLORS.danger, background: withAlpha(COLORS.danger, 10), borderTop: `1px solid ${COLORS.border}` }}>
          <AlertCircle size={16} className="flex-shrink-0" /> {saveError}
        </div>
      )}

      <div className="flex items-center justify-between px-5 py-4 flex-wrap gap-2.5" style={{ borderTop: `1px solid ${COLORS.border}` }}>
        <div className="flex items-center gap-3 flex-wrap">
          {editing && (
            <button onClick={() => onDelete(base!.id)} className="flex items-center gap-1.5 text-sm font-medium" style={{ color: COLORS.danger }} title="Elimina">
              <Trash2 size={14} /> <span className="hidden sm:inline">Elimina</span>
            </button>
          )}
          <button onClick={handleCopy} className="flex items-center gap-1.5 text-sm font-medium" style={{ color: COLORS.primaryDark }} title="Copia questa classe per incollarla su un altro giorno">
            <Copy size={14} /> <span className="hidden sm:inline">{copied ? "Copiata ✓" : "Copia"}</span>
          </button>
          <button
            onClick={() =>
              downloadIcsFile(`${typeObj?.name || "Classe"}-${date}`, [
                { date, time, title: typeObj?.name || "Classe", description: levels.find((l) => l.id === levelId)?.name },
              ])
            }
            className="flex items-center gap-1.5 text-sm font-medium"
            style={{ color: COLORS.primaryDark }}
            title="Scarica questa classe come file .ics"
          >
            <Download size={14} /> <span className="hidden sm:inline">Calendario</span>
          </button>
          {editing && (
            <button
              onClick={handleShareLink}
              disabled={!canShareLink}
              className="flex items-center gap-1.5 text-sm font-medium"
              style={{ color: canShareLink ? COLORS.primaryDark : COLORS.inkSoft, opacity: canShareLink ? 1 : 0.6 }}
              aria-label="Condividi link"
              title={canShareLink ? "Condividi il link per prenotarsi a questa classe" : "Pubblica e salva la classe per poterne condividere il link"}
            >
              <Share2 size={14} /> <span className="hidden sm:inline">{linkCopied ? "Link copiato ✓" : "Condividi link"}</span>
            </button>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0 ml-auto">
          <button onClick={requestClose} className="px-3.5 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
            Annulla
          </button>
          <button disabled={saving} onClick={handleSave} className="px-3.5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60" style={{ background: COLORS.primaryFill }}>
            {saving ? "Salvo…" : !editing && repeatWeeks > 1 ? `Crea ${repeatWeeks} classi` : "Salva classe"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
