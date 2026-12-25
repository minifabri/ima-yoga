"use client";

import { useMemo, useState } from "react";
import { ChevronDown, Search, Plus, Trash2, Ban, CheckCircle2, KeyRound, Copy, Mail, Send, RefreshCw, GitMerge } from "lucide-react";
import { Badge, Field, Modal, inputStyle } from "./ui";
import { formatLune, isPastClass, owedAmount } from "./utils";
import { formatDateShort } from "@/lib/dates";
import { COLORS, withAlpha } from "./colors";
import { classTitle } from "@/lib/classTitle";
import type { ClassItem, ClassType, ClientItem, LedgerEntry, PackageWithUsage } from "./types";

type AuthStatus = { email: string; emailConfirmed: boolean };

// Tutto quello che serve sapere di un cliente in un colpo d'occhio: quanto deve,
// il pacchetto, le prossime classi, i contatti e le note.
function ClientSummary({
  client,
  bookings,
  packages,
  ledger,
  typeById,
  onUpsert,
}: {
  client: ClientItem;
  bookings: ClassItem[];
  packages: PackageWithUsage[];
  ledger: LedgerEntry[];
  typeById: Record<string, ClassType>;
  onUpsert: (client: ClientItem) => void;
}) {
  const [phone, setPhone] = useState(client.phone);
  const [notes, setNotes] = useState(client.notes);
  const [showPast, setShowPast] = useState(false);
  const upcoming = bookings.filter((b) => !isPastClass(b.date, b.time));
  const past = bookings.filter((b) => isPastClass(b.date, b.time)).reverse();
  const classesOwed = past.reduce((sum, b) => sum + (b.payments[client.id] ? owedAmount(b.payments[client.id]) : 0), 0);
  const packagesOwed = packages.reduce((sum, p) => sum + Math.max(0, p.price - p.paidAmount), 0);
  const ledgerOwed = ledger.reduce((sum, e) => sum + (e.kind === "debt" ? e.amount : -e.amount), 0);
  const total = classesOwed + packagesOwed + ledgerOwed;
  const parts = [
    classesOwed > 0 && `${formatLune(classesOwed)} di classi svolte`,
    packagesOwed > 0 && `${formatLune(packagesOwed)} di pacchetto`,
    ledgerOwed !== 0 && `${formatLune(Math.abs(ledgerOwed))} ${ledgerOwed > 0 ? "di altri debiti" : "di credito"}`,
  ].filter(Boolean);
  const active = packages.filter((p) => p.remaining > 0 || p.reservedTotal > p.usedCount);

  function saveContacts() {
    if (phone.trim() !== client.phone || notes.trim() !== client.notes) onUpsert({ ...client, phone: phone.trim(), notes: notes.trim() });
  }
  const heading = { fontSize: 13, fontWeight: 700, color: COLORS.heading };
  const row = (b: ClassItem) => {
    const owed = b.payments[client.id] ? owedAmount(b.payments[client.id]) : 0;
    return (
      <div key={b.id} className="flex items-center justify-between gap-2 py-1.5" style={{ fontSize: 13.5, borderTop: `1px solid ${COLORS.border}` }}>
        <span>
          {formatDateShort(b.date)}
          {b.time && `, ${b.time}`} · {classTitle(b.isIndividual, b.typeId, typeById)}
        </span>
        {owed > 0 && isPastClass(b.date, b.time) && <span style={{ color: COLORS.danger, fontWeight: 600, whiteSpace: "nowrap" }}>{formatLune(owed)}</span>}
      </div>
    );
  };

  return (
    <div className="pt-3 flex flex-col gap-4">
      <div className="grid sm:grid-cols-2 gap-2">
        <div className="p-3 rounded-xl" style={{ background: COLORS.subtle }}>
          <div style={heading}>Saldo</div>
          <div style={{ fontSize: 16, fontWeight: 700, color: total > 0 ? COLORS.danger : COLORS.success }}>
            {total > 0 ? `Deve ${formatLune(total)}` : total < 0 ? `Credito di ${formatLune(-total)}` : "In regola"}
          </div>
          {parts.length > 0 && <div style={{ fontSize: 12.5, color: COLORS.inkSoft }}>{parts.join(", ")}</div>}
        </div>
        <div className="p-3 rounded-xl" style={{ background: COLORS.subtle }}>
          <div style={heading}>Pacchetto</div>
          {active.length === 0 ? (
            <div style={{ fontSize: 13.5, color: COLORS.inkSoft }}>Nessun pacchetto attivo</div>
          ) : (
            active.map((p) => (
              <div key={p.id}>
                <div style={{ fontSize: 16, fontWeight: 700 }}>
                  {p.remaining} disponibili su {p.size}
                </div>
                <div style={{ fontSize: 12.5, color: COLORS.inkSoft }}>
                  {p.usedCount} {p.usedCount === 1 ? "svolta" : "svolte"}, {Math.max(0, p.reservedTotal - p.usedCount)} {p.reservedTotal - p.usedCount === 1 ? "prenotata" : "prenotate"}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      <div>
        <div style={heading} className="mb-1.5">
          Prossime classi
        </div>
        {upcoming.length === 0 ? <div style={{ fontSize: 13.5, color: COLORS.inkSoft }}>Nessuna classe prenotata.</div> : upcoming.map(row)}
        {past.length > 0 && (
          <>
            <button type="button" onClick={() => setShowPast((v) => !v)} aria-expanded={showPast} className="flex items-center gap-1.5 text-sm font-semibold" style={{ minHeight: 40, color: COLORS.primaryDark }}>
              <ChevronDown size={15} style={{ transform: showPast ? "rotate(180deg)" : "none" }} /> {past.length === 1 ? "1 classe già svolta" : `${past.length} classi già svolte`}
            </button>
            {showPast && past.map(row)}
          </>
        )}
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        <Field label="Telefono">
          <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={saveContacts} placeholder="Aggiungi un numero" style={inputStyle} />
        </Field>
        <Field label="Note, i clienti non le vedono">
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} onBlur={saveContacts} rows={2} placeholder="Preferenze, promemoria" style={{ ...inputStyle, resize: "vertical" }} />
        </Field>
      </div>
    </div>
  );
}

export function ClientsView({
  clients,
  classes,
  packages,
  ledger,
  typeById,
  onUpsert,
  onDelete,
  onSetDisabled,
  onMerge,
  onResetPassword,
  onGetAuthStatus,
  onResendActivation,
  onResendPasswordReset,
  onRefresh,
  refreshing,
}: {
  clients: ClientItem[];
  classes: ClassItem[];
  packages: PackageWithUsage[];
  ledger: LedgerEntry[];
  typeById: Record<string, ClassType>;
  onUpsert: (client: ClientItem) => void;
  onDelete: (id: string) => void;
  onSetDisabled: (id: string, disabled: boolean, cancelFuture: boolean) => void;
  onMerge: (removeId: string, keepId: string) => void;
  onResetPassword: (id: string) => Promise<string>;
  onGetAuthStatus: (id: string) => Promise<AuthStatus | null>;
  onResendActivation: (id: string) => Promise<boolean>;
  onResendPasswordReset: (id: string) => Promise<boolean>;
  onRefresh: () => void;
  refreshing: boolean;
}) {
  const [search, setSearch] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [adding, setAdding] = useState(false);
  const [disableTarget, setDisableTarget] = useState<ClientItem | null>(null);
  const [cancelFuture, setCancelFuture] = useState(false);
  const [tempPasswords, setTempPasswords] = useState<Record<string, string>>({});
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [authStatus, setAuthStatus] = useState<Record<string, AuthStatus | null>>({});
  const [authStatusLoading, setAuthStatusLoading] = useState<Record<string, boolean>>({});
  const [resendLoading, setResendLoading] = useState<Record<string, "activation" | "reset" | null>>({});
  const [mergeSource, setMergeSource] = useState<ClientItem | null>(null);
  const [mergeSearch, setMergeSearch] = useState("");
  const [mergeTarget, setMergeTarget] = useState<ClientItem | null>(null);

  const registeredClients = useMemo(() => clients.filter((c) => c.hasAccount), [clients]);
  const mergeCandidates = useMemo(
    () =>
      registeredClients
        .filter((c) => c.id !== mergeSource?.id)
        .filter((c) => c.name.toLowerCase().includes(mergeSearch.toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [registeredClients, mergeSource, mergeSearch]
  );

  const bookingsByClient = useMemo(() => {
    const map: Record<string, ClassItem[]> = {};
    for (const c of classes) {
      for (const cid of c.clientIds || []) {
        (map[cid] = map[cid] || []).push(c);
      }
    }
    Object.values(map).forEach((list) => list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time)));
    return map;
  }, [classes]);

  const filtered = clients.filter((c) => c.name.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));

  function addClient() {
    const name = newName.trim();
    if (!name) return;
    onUpsert({ id: crypto.randomUUID(), name, phone: newPhone.trim(), notes: "", disabled: false, hasAccount: false });
    setNewName("");
    setNewPhone("");
    setAdding(false);
  }

  async function handleResetPassword(id: string) {
    setResettingId(id);
    try {
      const temp = await onResetPassword(id);
      setTempPasswords((cur) => ({ ...cur, [id]: temp }));
    } finally {
      setResettingId(null);
    }
  }

  async function toggleExpand(c: ClientItem) {
    const opening = expandedId !== c.id;
    setExpandedId(opening ? c.id : null);
    if (opening && c.hasAccount && authStatus[c.id] === undefined && !authStatusLoading[c.id]) {
      setAuthStatusLoading((cur) => ({ ...cur, [c.id]: true }));
      const status = await onGetAuthStatus(c.id);
      setAuthStatus((cur) => ({ ...cur, [c.id]: status }));
      setAuthStatusLoading((cur) => ({ ...cur, [c.id]: false }));
    }
  }

  async function handleResendActivation(id: string) {
    setResendLoading((cur) => ({ ...cur, [id]: "activation" }));
    try {
      await onResendActivation(id);
    } finally {
      setResendLoading((cur) => ({ ...cur, [id]: null }));
    }
  }

  async function handleResendPasswordReset(id: string) {
    setResendLoading((cur) => ({ ...cur, [id]: "reset" }));
    try {
      await onResendPasswordReset(id);
    } finally {
      setResendLoading((cur) => ({ ...cur, [id]: null }));
    }
  }

  function openMerge(c: ClientItem) {
    setMergeSource(c);
    setMergeSearch("");
    setMergeTarget(null);
  }

  function confirmMerge() {
    if (!mergeSource || !mergeTarget) return;
    onMerge(mergeSource.id, mergeTarget.id);
    setMergeSource(null);
    setMergeTarget(null);
  }

  return (
    <div>
      <h1 className="mb-3" style={{ fontFamily: "var(--font-display)", fontSize: 26, fontWeight: 600, color: COLORS.heading }}>
        Clienti
      </h1>
      <div className="flex items-center gap-2 mb-4">
        <div className="flex items-center gap-2 flex-1" style={{ ...inputStyle, padding: "8px 12px" }}>
          <Search size={15} color={COLORS.inkSoft} />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cerca cliente…" style={{ border: "none", outline: "none", fontSize: 13, flex: 1, background: "transparent" }} />
        </div>
        <button
          onClick={onRefresh}
          disabled={refreshing}
          title="Aggiorna elenco clienti"
          aria-label="Aggiorna elenco clienti"
          className="flex items-center justify-center rounded-lg disabled:opacity-60"
          style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}` }}
        >
          <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} />
        </button>
      </div>

      {adding ? (
        <form
          className="mb-4 p-3 rounded-xl grid sm:grid-cols-2 gap-2"
          style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}
          onSubmit={(e) => {
            e.preventDefault();
            addClient();
          }}
        >
          <Field label="Nome">
            <input autoFocus required value={newName} onChange={(e) => setNewName(e.target.value)} style={inputStyle} />
          </Field>
          <Field label="Telefono, facoltativo">
            <input type="tel" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} style={inputStyle} />
          </Field>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button type="button" onClick={() => setAdding(false)} className="px-4 rounded-lg text-sm font-medium" style={{ minHeight: 42, border: `1px solid ${COLORS.border}` }}>
              Annulla
            </button>
            <button type="submit" className="px-4 rounded-lg text-sm font-semibold text-white" style={{ minHeight: 42, background: COLORS.primaryFill }}>
              Aggiungi cliente
            </button>
          </div>
        </form>
      ) : (
        <button type="button" onClick={() => setAdding(true)} className="mb-4 flex items-center justify-center gap-1.5 w-full rounded-xl text-sm font-semibold" style={{ minHeight: 46, color: COLORS.primaryDark, border: `1px dashed ${COLORS.primary}` }}>
          <Plus size={15} /> Nuovo cliente
        </button>
      )}

      <div className="flex flex-col gap-2">
        {filtered.map((c) => {
          const bookings = bookingsByClient[c.id] || [];
          const isOpen = expandedId === c.id;
          return (
            <div key={c.id} className="rounded-xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${c.disabled ? withAlpha(COLORS.danger, 33) : COLORS.border}` }}>
              <button onClick={() => toggleExpand(c)} className="w-full flex items-center justify-between px-4 py-3 text-left">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</span>
                    {c.disabled && <Badge color={COLORS.danger}>Disabilitato</Badge>}
                  </div>
                  {c.phone && <div style={{ fontSize: 12, color: COLORS.inkSoft }}>{c.phone}</div>}
                </div>
                <Badge color={COLORS.primaryDark}>{bookings.length} classi</Badge>
              </button>
              {isOpen && (
                <div className="px-4 pb-3" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                  <ClientSummary
                    client={c}
                    bookings={bookings}
                    packages={packages.filter((p) => p.clientId === c.id)}
                    ledger={ledger.filter((e) => e.clientId === c.id)}
                    typeById={typeById}
                    onUpsert={onUpsert}
                  />

                  {c.hasAccount && (
                    <div className="mt-3 p-2.5 rounded-lg" style={{ background: COLORS.subtle }}>
                      {authStatusLoading[c.id] ? (
                        <div style={{ fontSize: 12, color: COLORS.inkSoft }}>Verifica stato account…</div>
                      ) : authStatus[c.id] ? (
                        <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 12 }}>
                          <span style={{ color: COLORS.inkSoft }}>{authStatus[c.id]!.email}</span>
                          {authStatus[c.id]!.emailConfirmed ? (
                            <Badge color={COLORS.success}>Email verificata</Badge>
                          ) : (
                            <Badge color={COLORS.danger}>Email non verificata</Badge>
                          )}
                          {c.healthConsent ? (
                            <Badge color={COLORS.success}>Consenso dati salute</Badge>
                          ) : (
                            <Badge color={COLORS.inkSoft}>Nessun consenso dati salute</Badge>
                          )}
                          {c.marketingEmails && <Badge color={COLORS.primaryDark}>Email eventi/sondaggi</Badge>}
                        </div>
                      ) : (
                        <div style={{ fontSize: 12, color: COLORS.inkSoft }}>Stato account non disponibile.</div>
                      )}
                    </div>
                  )}

                  {tempPasswords[c.id] && (
                    <div className="mt-3 p-2.5 rounded-lg flex items-center justify-between gap-2" style={{ background: COLORS.subtle }}>
                      <div style={{ fontSize: 12 }}>
                        Password temporanea <strong style={{ fontFamily: "monospace" }}>{tempPasswords[c.id]}</strong>
                        <div style={{ fontSize: 12, color: COLORS.inkSoft }}>Comunicala al cliente, potrà cambiarla dopo l&apos;accesso.</div>
                      </div>
                      <button
                        onClick={() => navigator.clipboard?.writeText(tempPasswords[c.id])}
                        title="Copia"
                        style={{ color: COLORS.primaryDark }}
                      >
                        <Copy size={14} />
                      </button>
                    </div>
                  )}

                  <div className="mt-3 flex items-center gap-3 flex-wrap">
                    {!c.hasAccount && registeredClients.length > 0 && (
                      <button onClick={() => openMerge(c)} className="flex items-center gap-1.5 text-sm font-medium min-h-10" style={{ color: COLORS.primaryDark }}>
                        <GitMerge size={12} /> Fondi con un cliente registrato
                      </button>
                    )}
                    {c.hasAccount && (
                      <button
                        onClick={() => handleResetPassword(c.id)}
                        disabled={resettingId === c.id}
                        className="flex items-center gap-1.5 text-sm font-medium min-h-10 disabled:opacity-60"
                        style={{ color: COLORS.primaryDark }}
                      >
                        <KeyRound size={12} /> {resettingId === c.id ? "Reset in corso…" : "Resetta password"}
                      </button>
                    )}
                    {c.hasAccount && (
                      <button
                        onClick={() => handleResendPasswordReset(c.id)}
                        disabled={resendLoading[c.id] === "reset"}
                        className="flex items-center gap-1.5 text-sm font-medium min-h-10 disabled:opacity-60"
                        style={{ color: COLORS.primaryDark }}
                      >
                        <Send size={12} /> {resendLoading[c.id] === "reset" ? "Invio…" : "Rinvia reset password"}
                      </button>
                    )}
                    {c.hasAccount && authStatus[c.id] && !authStatus[c.id]!.emailConfirmed && (
                      <button
                        onClick={() => handleResendActivation(c.id)}
                        disabled={resendLoading[c.id] === "activation"}
                        className="flex items-center gap-1.5 text-sm font-medium min-h-10 disabled:opacity-60"
                        style={{ color: COLORS.primaryDark }}
                      >
                        <Mail size={12} /> {resendLoading[c.id] === "activation" ? "Invio…" : "Rinvia link attivazione"}
                      </button>
                    )}
                  </div>

                  <div className="mt-3 pt-2 flex items-center gap-4 flex-wrap" style={{ borderTop: `1px solid ${COLORS.border}` }}>
                    <button onClick={() => onDelete(c.id)} className="flex items-center gap-1.5 text-sm font-medium min-h-10" style={{ color: COLORS.danger }}>
                      <Trash2 size={12} /> Elimina cliente
                    </button>
                    {c.disabled ? (
                      <button
                        onClick={() => onSetDisabled(c.id, false, false)}
                        className="flex items-center gap-1.5 text-sm font-medium min-h-10"
                        style={{ color: COLORS.success }}
                      >
                        <CheckCircle2 size={12} /> Riabilita cliente
                      </button>
                    ) : (
                      <button
                        onClick={() => {
                          setDisableTarget(c);
                          setCancelFuture(false);
                        }}
                        className="flex items-center gap-1.5 text-sm font-medium min-h-10"
                        style={{ color: COLORS.danger }}
                      >
                        <Ban size={12} /> Disabilita cliente
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
        {filtered.length === 0 && (
          <div className="text-center py-10" style={{ fontSize: 13, color: COLORS.inkSoft }}>
            Nessun cliente trovato. Aggiungine uno qui sopra.
          </div>
        )}
      </div>

      {disableTarget && (
        <Modal onClose={() => setDisableTarget(null)} width={380}>
          <div className="p-5">
            <div className="font-semibold mb-1">Disabilitare {disableTarget.name}?</div>
            <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="mb-3">
              Non potrà più accedere alla sua area né prenotare nuove classi, finché non lo riabiliti.
            </div>
            <label className="flex items-center gap-1.5 mb-4" style={{ fontSize: 12.5, color: COLORS.ink }}>
              <input type="checkbox" checked={cancelFuture} onChange={(e) => setCancelFuture(e.target.checked)} />
              Cancella anche le sue prenotazioni per classi future
            </label>
            <div className="flex justify-end gap-2">
              <button onClick={() => setDisableTarget(null)} className="px-3 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
                Annulla
              </button>
              <button
                onClick={() => {
                  onSetDisabled(disableTarget.id, true, cancelFuture);
                  setDisableTarget(null);
                }}
                className="px-3 py-2 rounded-lg text-sm font-medium text-white"
                style={{ background: COLORS.dangerFill }}
              >
                Disabilita
              </button>
            </div>
          </div>
        </Modal>
      )}

      {mergeSource && (
        <Modal onClose={() => setMergeSource(null)} width={420}>
          <div className="p-5">
            <div className="font-semibold mb-1">Fondi &quot;{mergeSource.name}&quot; con un cliente registrato</div>
            <div style={{ fontSize: 13, color: COLORS.inkSoft }} className="mb-3">
              Le prenotazioni, i pacchetti e i saldi che hai registrato a mano per &quot;{mergeSource.name}&quot; passeranno al cliente che scegli qui
              sotto, che deve essere quello con l&apos;account collegato. Il profilo &quot;{mergeSource.name}&quot; verrà eliminato.
            </div>

            {!mergeTarget ? (
              <>
                <div className="flex items-center gap-2 mb-3" style={{ ...inputStyle, padding: "8px 12px" }}>
                  <Search size={15} color={COLORS.inkSoft} />
                  <input
                    value={mergeSearch}
                    onChange={(e) => setMergeSearch(e.target.value)}
                    placeholder="Cerca cliente registrato…"
                    autoFocus
                    style={{ border: "none", outline: "none", fontSize: 13, flex: 1, background: "transparent" }}
                  />
                </div>
                <div className="flex flex-col gap-1.5" style={{ maxHeight: 260, overflowY: "auto" }}>
                  {mergeCandidates.map((c) => (
                    <button
                      key={c.id}
                      onClick={() => setMergeTarget(c)}
                      className="w-full text-left px-3 py-2 rounded-lg"
                      style={{ border: `1px solid ${COLORS.border}`, fontSize: 13 }}
                    >
                      {c.name}
                      {c.phone && <span style={{ color: COLORS.inkSoft }}> · {c.phone}</span>}
                    </button>
                  ))}
                  {mergeCandidates.length === 0 && (
                    <div style={{ fontSize: 12.5, color: COLORS.inkSoft }}>Nessun cliente registrato trovato.</div>
                  )}
                </div>
                <div className="flex justify-end mt-3">
                  <button onClick={() => setMergeSource(null)} className="px-3 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
                    Annulla
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="p-2.5 rounded-lg mb-4" style={{ background: COLORS.subtle, fontSize: 13 }}>
                  <strong>{mergeSource.name}</strong> (a mano) verrà fuso in <strong>{mergeTarget.name}</strong> (registrato).
                </div>
                <div className="flex justify-end gap-2">
                  <button onClick={() => setMergeTarget(null)} className="px-3 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
                    Indietro
                  </button>
                  <button onClick={confirmMerge} className="px-3 py-2 rounded-lg text-sm font-medium text-white" style={{ background: COLORS.primaryFill }}>
                    Conferma fusione
                  </button>
                </div>
              </>
            )}
          </div>
        </Modal>
      )}
    </div>
  );
}
