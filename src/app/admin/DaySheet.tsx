"use client";

import { ChevronRight, ClipboardPaste, Plus, UserPlus } from "lucide-react";
import { COLORS } from "./colors";
import { TitledModal } from "./ui";
import { classTitle } from "@/lib/classTitle";
import type { ClassItem, ClassType, ClientItem } from "./types";

// Un giorno del calendario: le sue classi e i pulsanti per aggiungerne.
export function DaySheet({
  title,
  classes,
  typeById,
  clientById,
  canPaste,
  onClose,
  onOpenClass,
  onAddClass,
  onAddPersonalClass,
  onPaste,
}: {
  title: string;
  classes: ClassItem[];
  typeById: Record<string, ClassType>;
  clientById: Record<string, ClientItem>;
  canPaste: boolean;
  onClose: () => void;
  onOpenClass: (c: ClassItem) => void;
  onAddClass: () => void;
  onAddPersonalClass: () => void;
  onPaste: () => void;
}) {
  const buttonClass = "flex items-center justify-center gap-2 w-full rounded-lg text-sm font-semibold";
  return (
    <TitledModal title={title} onClose={onClose} width={400}>
      <div className="flex flex-col gap-2 mb-4">
        {classes.length === 0 && <div style={{ fontSize: 14, color: COLORS.inkSoft }}>Nessuna classe in questo giorno.</div>}
        {classes.map((c) => {
          const person = c.personalClientId ? clientById[c.personalClientId]?.name : undefined;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => onOpenClass(c)}
              className="flex items-center gap-3 w-full text-left px-3 rounded-xl"
              style={{ minHeight: 56, border: `1px solid ${COLORS.border}`, borderLeft: `4px solid ${(!c.isIndividual && c.typeId && typeById[c.typeId]?.color) || COLORS.primary}` }}
            >
              <span className="flex-1 min-w-0">
                <span className="block" style={{ fontSize: 14.5, fontWeight: 600 }}>
                  {c.time} · {classTitle(c.isIndividual, c.typeId, typeById)}
                </span>
                <span className="block" style={{ fontSize: 13, color: COLORS.inkSoft }}>
                  {c.isIndividual ? person || "Slot libero" : `${c.clientIds.length} iscritti su ${c.capacity || "posti illimitati"}`}
                  {!c.published && " · Bozza"}
                </span>
              </span>
              <ChevronRight size={16} color={COLORS.inkSoft} />
            </button>
          );
        })}
      </div>
      <div className="flex flex-col gap-2">
        <button type="button" onClick={onAddClass} className={`${buttonClass} text-white`} style={{ minHeight: 46, background: COLORS.primaryFill }}>
          <Plus size={16} /> Nuova classe
        </button>
        <button type="button" onClick={onAddPersonalClass} className={buttonClass} style={{ minHeight: 46, border: `1px solid ${COLORS.border}` }}>
          <UserPlus size={16} /> Classe individuale
        </button>
        {canPaste && (
          <button type="button" onClick={onPaste} className={buttonClass} style={{ minHeight: 46, border: `1px solid ${COLORS.border}` }}>
            <ClipboardPaste size={16} /> Incolla la classe copiata
          </button>
        )}
      </div>
    </TitledModal>
  );
}
