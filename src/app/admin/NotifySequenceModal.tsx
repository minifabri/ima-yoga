"use client";

import { useState } from "react";
import { Bell, Eye, Mail } from "lucide-react";
import { COLORS, withAlpha } from "./colors";
import { TitledModal } from "./ui";
import { EmailPreviewModal } from "./EmailPreviewModal";
import { notifySequenceAssigned } from "./actions";
import { sequenceAssignedEmailHtml } from "@/lib/emailTemplates";
import type { ClientItem } from "./types";

function Check({ checked, onChange, children }: { checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label className="flex items-center gap-3" style={{ minHeight: 44, fontSize: 15, color: COLORS.ink }}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} style={{ width: 20, height: 20, flexShrink: 0 }} />
      {children}
    </label>
  );
}

// Avvisa gli allievi collegati a una sequenza già salvata. Resta aperto finché
// l'invio non è riuscito e dice sempre com'è andata.
export function NotifySequenceModal({
  sequenceId,
  sequenceName,
  clients,
  initialIds,
  onClose,
  onSent,
}: {
  sequenceId: string;
  sequenceName: string;
  clients: ClientItem[];
  initialIds: string[];
  onClose: () => void;
  onSent: (message: string) => void;
}) {
  const [email, setEmail] = useState(true);
  const [site, setSite] = useState(true);
  const [ids, setIds] = useState(initialIds);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [preview, setPreview] = useState(false);

  async function send() {
    if (sending) return;
    setSending(true);
    setError("");
    try {
      const res = await notifySequenceAssigned(sequenceId, sequenceName, { sendEmail: email, sendSiteNotice: site, clientIds: ids });
      const emails = res.emailsSent ?? 0;
      const notices = res.noticesSent ?? 0;
      if (!res.ok || emails + notices === 0) {
        setError("La notifica non è partita. Riprova tra poco.");
      } else if (email && emails < ids.length) {
        // L'avviso è già arrivato: si toglie la spunta per non mandarlo due volte.
        setSite(false);
        setError(`${notices > 0 ? "L'avviso nell'app è arrivato, ma le" : "Le"} email partite sono ${emails} su ${ids.length}.`);
      } else {
        const who = ids.length === 1 ? (clients.find((c) => c.id === ids[0])?.name ?? "1 allievo") : `${ids.length} allievi`;
        onSent(`Notifica inviata a ${who}.`);
      }
    } catch {
      setError("Non so se la notifica è partita. Controlla la connessione prima di riprovare.");
    } finally {
      setSending(false);
    }
  }

  const canSend = (email || site) && ids.length > 0;
  return (
    <>
      <TitledModal title="Avvisa della sequenza" onClose={() => !sending && onClose()} width={400}>
        {clients.length === 1 ? (
          <p className="mb-2" style={{ fontSize: 15 }}>
            Vuoi dire a <strong>{clients[0].name}</strong> che ha una nuova sequenza?
          </p>
        ) : (
          <div className="mb-2">
            <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.heading }}>A chi</div>
            {clients.map((c) => (
              <Check key={c.id} checked={ids.includes(c.id)} onChange={(v) => setIds((cur) => (v ? [...cur, c.id] : cur.filter((x) => x !== c.id)))}>
                {c.name}
              </Check>
            ))}
          </div>
        )}
        <div style={{ fontSize: 13, fontWeight: 700, color: COLORS.heading }}>Come</div>
        <Check checked={email} onChange={setEmail}>
          <Mail size={16} /> Email
        </Check>
        <Check checked={site} onChange={setSite}>
          <Bell size={16} /> Avviso nell&apos;app
        </Check>
        <button type="button" onClick={() => setPreview(true)} className="flex items-center gap-1.5 text-sm font-semibold" style={{ minHeight: 44, color: COLORS.primaryDark }}>
          <Eye size={15} /> Vedi l&apos;email
        </button>
        {error && (
          <div role="alert" className="px-3 py-2.5 rounded-lg mb-2" style={{ fontSize: 14, color: COLORS.danger, background: withAlpha(COLORS.danger, 10) }}>
            {error}
          </div>
        )}
        <div className="flex gap-2 mt-2">
          <button type="button" onClick={onClose} disabled={sending} className="flex-1 rounded-lg text-sm font-medium disabled:opacity-60" style={{ minHeight: 46, border: `1px solid ${COLORS.border}` }}>
            Non ora
          </button>
          <button type="button" onClick={send} disabled={!canSend || sending} className="flex-1 rounded-lg text-sm font-semibold text-white disabled:opacity-60" style={{ minHeight: 46, background: COLORS.primaryFill }}>
            {sending ? "Invio…" : "Invia"}
          </button>
        </div>
      </TitledModal>
      {preview && (
        <EmailPreviewModal
          subject={`Nuova sequenza — ${sequenceName}`}
          html={sequenceAssignedEmailHtml({ fullName: "Nome Cognome", sequenceName, sequenceUrl: "https://imayoga.app/area/sequenze/…" })}
          onClose={() => setPreview(false)}
        />
      )}
    </>
  );
}
