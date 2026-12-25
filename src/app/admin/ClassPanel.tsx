"use client";

import { useMemo } from "react";
import { Check, ChevronRight, StickyNote } from "lucide-react";
import { COLORS, withAlpha } from "./colors";
import { Badge, CapacityBar } from "./ui";
import { useAdmin } from "./AdminShell";
import { formatLune, owedAmount } from "./utils";
import { classTitle } from "@/lib/classTitle";
import type { ClassItem, PaymentStatus } from "./types";

const PAYMENT_LABEL: Record<PaymentStatus, { label: string; color: string }> = {
  paid: { label: "Pagato", color: COLORS.success },
  package: { label: "Pacchetto", color: COLORS.primary },
  gift: { label: "Omaggio", color: COLORS.success },
  partial: { label: "Parziale", color: COLORS.goldText },
  unpaid: { label: "Da pagare", color: COLORS.danger },
};

// Una classe con i suoi iscritti: chi viene, chi ha pagato, e un tocco per
// segnare il pagamento senza aprire la scheda.
export function ClassPanel({ c, onOpen }: { c: ClassItem; onOpen: () => void }) {
  const { typeById, levelById, clients, markClassPaymentPaid } = useAdmin();
  const color = (!c.isIndividual && c.typeId && typeById[c.typeId]?.color) || COLORS.primary;
  const clientById = useMemo(() => Object.fromEntries(clients.map((x) => [x.id, x])), [clients]);
  return (
    <div className="rounded-2xl overflow-hidden" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}`, borderLeft: `4px solid ${color}` }}>
      <button type="button" onClick={onOpen} className="flex items-center gap-3 w-full text-left px-4 py-3">
        <div className="flex-1 min-w-0">
          <div style={{ fontSize: 16, fontWeight: 700, color: COLORS.ink }}>
            {c.time} · {classTitle(c.isIndividual, c.typeId, typeById)}
          </div>
          <div className="flex items-center gap-2 flex-wrap" style={{ fontSize: 13, color: COLORS.inkSoft }}>
            {levelById[c.levelId]?.name}
            {!c.published && <Badge color={COLORS.goldText}>Bozza</Badge>}
          </div>
        </div>
        <span className="flex items-center gap-1" style={{ fontSize: 13, fontWeight: 600, color: COLORS.primaryDark }}>
          Apri <ChevronRight size={16} />
        </span>
      </button>
      <div className="px-4 pb-3">
        {!c.isIndividual && (
          <div className="mb-2" style={{ maxWidth: 260 }}>
            <CapacityBar booked={c.clientIds.length} capacity={c.capacity} waiting={c.waitlistIds.length} />
          </div>
        )}
        {c.notes && (
          <div className="flex items-start gap-2 mb-2 p-2.5 rounded-lg" style={{ fontSize: 13, background: COLORS.subtle, whiteSpace: "pre-line" }}>
            <StickyNote size={15} className="flex-shrink-0" style={{ marginTop: 2 }} /> {c.notes}
          </div>
        )}
        {c.clientIds.length === 0 ? (
          <div style={{ fontSize: 13.5, color: COLORS.inkSoft }}>{c.isIndividual ? "Slot ancora libero." : "Ancora nessun iscritto."}</div>
        ) : (
          c.clientIds.map((id) => {
            const pay = c.payments[id];
            const status = pay?.status ?? "unpaid";
            const owed = pay ? owedAmount(pay) : 0;
            const meta = PAYMENT_LABEL[status];
            return (
              <div key={id} className="flex items-center justify-between gap-2 py-1" style={{ minHeight: 48, borderTop: `1px solid ${COLORS.border}` }}>
                <span className="min-w-0 truncate" style={{ fontSize: 14.5, fontWeight: 500 }}>
                  {clientById[id]?.name || "Cliente"}
                </span>
                {owed > 0 ? (
                  <button
                    type="button"
                    onClick={() => markClassPaymentPaid(c.id, id)}
                    className="flex items-center gap-1.5 px-3 rounded-lg flex-shrink-0"
                    style={{ minHeight: 40, fontSize: 13, fontWeight: 600, color: COLORS.primaryDark, border: `1px solid ${withAlpha(COLORS.primary, 45)}` }}
                  >
                    <Check size={14} /> Segna pagato, {formatLune(owed)}
                  </button>
                ) : (
                  <Badge color={meta.color}>{meta.label}</Badge>
                )}
              </div>
            );
          })
        )}
        {c.waitlistIds.length > 0 && (
          <div className="pt-2" style={{ fontSize: 13, color: COLORS.goldText, borderTop: `1px solid ${COLORS.border}` }}>
            In lista d&apos;attesa {c.waitlistIds.map((id) => clientById[id]?.name || "Cliente").join(", ")}
          </div>
        )}
      </div>
    </div>
  );
}
