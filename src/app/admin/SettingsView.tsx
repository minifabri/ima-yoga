"use client";

import { useState } from "react";
import { Plus, Trash2, Eye, Lock, LockOpen } from "lucide-react";
import { Field, IconButton, inputStyle, useConfirm } from "./ui";
import { COLORS, withAlpha } from "./colors";
import { PALETTE } from "./utils";
import { PushSettings } from "./PushSettings";
import type { ClassItem, ClassType, Level, Settings } from "./types";

export function SettingsView({
  classTypes,
  levels,
  classes,
  defaults,
  onAddType,
  onUpdateType,
  onRemoveType,
  onAddLevel,
  onRemoveLevel,
  onUpdateLevel,
  onSaveDefaults,
  bookingsOpen,
  bookingsTogglePending,
  onToggleBookingsOpen,
}: {
  classTypes: ClassType[];
  levels: Level[];
  classes: ClassItem[];
  defaults: Settings;
  onAddType: (name: string, color: string) => Promise<void>;
  onUpdateType: (id: string, patch: Partial<Pick<ClassType, "name" | "color" | "packageEligible" | "defaultCapacity" | "description">>) => Promise<void>;
  onRemoveType: (id: string) => Promise<void>;
  onAddLevel: (name: string) => Promise<void>;
  onRemoveLevel: (id: string) => Promise<void>;
  onUpdateLevel: (id: string, name: string) => Promise<void>;
  onSaveDefaults: (defaults: Settings) => Promise<void>;
  bookingsOpen: boolean;
  bookingsTogglePending: boolean;
  onToggleBookingsOpen: () => void;
}) {
  const { ask, dialog } = useConfirm();
  const [def, setDef] = useState<Settings>(defaults);
  const [newTypeName, setNewTypeName] = useState("");
  const [newTypeColor, setNewTypeColor] = useState(PALETTE[0].hex);
  const [newLevelName, setNewLevelName] = useState("");
  const [editingTypeId, setEditingTypeId] = useState<string | null>(null);

  function addType() {
    const name = newTypeName.trim();
    if (!name) return;
    onAddType(name, newTypeColor);
    setNewTypeName("");
  }
  function addLevel() {
    const name = newLevelName.trim();
    if (!name) return;
    onAddLevel(name);
    setNewLevelName("");
  }
  function saveDefaults() {
    const next: Settings = {
      time: def.time,
      capacity: Number(def.capacity) || 0,
      singleClassPrice: Number(def.singleClassPrice) || 0,
      packageSize: Number(def.packageSize) || 0,
      packagePrice: Number(def.packagePrice) || 0,
    };
    // Uscire da un campo senza averlo toccato non è un salvataggio.
    if ((Object.keys(next) as (keyof Settings)[]).some((k) => next[k] !== defaults[k])) onSaveDefaults(next);
  }

  return (
    <div>
      {dialog}
      <div style={{ fontFamily: "var(--font-display)", fontSize: 22, fontWeight: 600, color: COLORS.heading }} className="mb-4">
        Impostazioni
      </div>

      <div style={{ maxWidth: 640 }}>
        <div className="mb-6">
          <div style={{ fontSize: 13, fontWeight: 600 }} className="mb-2">
            Iscrizioni alle classi
          </div>
          <button
            onClick={onToggleBookingsOpen}
            disabled={bookingsTogglePending}
            title={bookingsOpen ? "Le clienti possono prenotare, clicca per chiudere le iscrizioni" : "Iscrizioni chiuse, clicca per riaprirle"}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-medium disabled:opacity-60"
            style={{
              border: `1px solid ${withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 33)}`,
              color: bookingsOpen ? COLORS.success : COLORS.danger,
              background: withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 8),
            }}
          >
            {bookingsOpen ? <LockOpen size={15} /> : <Lock size={15} />}
            {bookingsOpen ? "Iscrizioni aperte" : "Iscrizioni chiuse"}
          </button>
          <div style={{ fontSize: 12, color: COLORS.inkSoft }} className="mt-1.5">
            Controllo generale: quando sono chiuse, le clienti non possono prenotare nessuna classe.
          </div>
        </div>

        <PushSettings />

        <div className="mb-6">
          <div style={{ fontSize: 13, fontWeight: 600 }} className="mb-2">
            Predefiniti per una nuova classe
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Orario predefinito">
              <input type="time" value={def.time} onChange={(e) => setDef((d) => ({ ...d, time: e.target.value }))} onBlur={saveDefaults} style={inputStyle} />
            </Field>
            <Field label="Massimo iscritti predefinito">
              <input
                type="number"
                min={0}
                value={def.capacity}
                onChange={(e) => setDef((d) => ({ ...d, capacity: Number(e.target.value) }))}
                onBlur={saveDefaults}
                style={inputStyle}
              />
            </Field>
          </div>
        </div>

        <div className="mb-6">
          <div style={{ fontSize: 13, fontWeight: 600 }} className="mb-2">
            Prezzi e pacchetti
          </div>
          <div className="grid grid-cols-2 gap-3 mb-3">
            <Field label="Prezzo classe singola (lune)">
              <input
                type="number"
                min={0}
                value={def.singleClassPrice}
                onChange={(e) => setDef((d) => ({ ...d, singleClassPrice: Number(e.target.value) }))}
                onBlur={saveDefaults}
                style={inputStyle}
              />
            </Field>
            <Field label="Classi nel pacchetto">
              <input
                type="number"
                min={1}
                value={def.packageSize}
                onChange={(e) => setDef((d) => ({ ...d, packageSize: Number(e.target.value) }))}
                onBlur={saveDefaults}
                style={inputStyle}
              />
            </Field>
          </div>
          <Field label="Prezzo pacchetto (lune)">
            <input
              type="number"
              min={0}
              value={def.packagePrice}
              onChange={(e) => setDef((d) => ({ ...d, packagePrice: Number(e.target.value) }))}
              onBlur={saveDefaults}
              style={{ ...inputStyle, maxWidth: 160 }}
            />
          </Field>
          <div style={{ fontSize: 12, color: COLORS.inkSoft }} className="mt-1.5">
            Il pacchetto vale solo per le tipologie segnate come &quot;idonee al pacchetto&quot; qui sotto.
          </div>
        </div>

        <div className="mb-6">
          <div style={{ fontSize: 13, fontWeight: 600 }} className="mb-2">
            Tipologie di classe
          </div>
          <div className="flex flex-col gap-1.5 mb-3">
            {classTypes.map((t) => {
              const used = classes.filter((c) => c.typeId === t.id).length;
              const isEditing = editingTypeId === t.id;
              return (
                <div key={t.id} className="rounded-lg" style={{ border: `1px solid ${COLORS.border}` }}>
                  <div className="flex items-center justify-between px-2.5 py-2">
                    <button onClick={() => setEditingTypeId(isEditing ? null : t.id)} className="flex items-center gap-2 flex-1 text-left">
                      <span
                        style={{
                          width: 16,
                          height: 16,
                          borderRadius: 999,
                          background: t.color,
                          border: isEditing ? `2px solid ${COLORS.ink}` : "2px solid transparent",
                          boxShadow: `0 0 0 1px ${COLORS.border}`,
                          flexShrink: 0,
                        }}
                      />
                      <span style={{ fontSize: 13 }}>{t.name}</span>
                      {!t.packageEligible && <span style={{ fontSize: 11, color: COLORS.inkSoft, fontWeight: 600 }}>· fuori pacchetto</span>}
                    </button>
                    <button
                      onClick={() => ask({ title: `Eliminare la tipologia ${t.name}?`, onConfirm: () => onRemoveType(t.id) })}
                      disabled={used > 0}
                      title={used > 0 ? `Usata in ${used} classi` : "Elimina"}
                      className="flex items-center justify-center"
                      style={{ width: 40, height: 40, color: used > 0 ? COLORS.border : COLORS.danger }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  {isEditing && (
                    <div className="px-2.5 pb-2.5">
                      <div className="mb-2.5">
                        <Field label="Nome">
                          <input
                            key={t.id}
                            defaultValue={t.name}
                            onBlur={(e) => {
                              const name = e.target.value.trim();
                              if (name && name !== t.name) onUpdateType(t.id, { name });
                              else e.target.value = t.name;
                            }}
                            style={{ ...inputStyle, fontSize: 12 }}
                          />
                        </Field>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap mb-2.5">
                        {PALETTE.map((p) => (
                          <button
                            key={p.hex}
                            onClick={() => onUpdateType(t.id, { color: p.hex })}
                            title={p.name}
                            style={{
                              width: 18,
                              height: 18,
                              borderRadius: 999,
                              background: p.hex,
                              border: t.color === p.hex ? `2px solid ${COLORS.ink}` : "2px solid transparent",
                              boxShadow: `0 0 0 1px ${COLORS.border}`,
                            }}
                          />
                        ))}
                        <label
                          title="Scegli un colore personalizzato"
                          style={{ width: 18, height: 18, borderRadius: 999, overflow: "hidden", border: `1px dashed ${COLORS.inkSoft}`, position: "relative", cursor: "pointer" }}
                        >
                          <input
                            type="color"
                            value={t.color}
                            onChange={(e) => onUpdateType(t.id, { color: e.target.value })}
                            style={{ position: "absolute", inset: -4, width: 26, height: 26, border: "none", padding: 0, cursor: "pointer" }}
                          />
                        </label>
                      </div>
                      <div className="grid grid-cols-2 gap-2 items-end">
                        <Field label="Capienza predefinita">
                          <input
                            type="number"
                            min={0}
                            placeholder="usa quella generale"
                            value={t.defaultCapacity ?? ""}
                            onChange={(e) => onUpdateType(t.id, { defaultCapacity: e.target.value === "" ? null : Number(e.target.value) })}
                            style={{ ...inputStyle, fontSize: 12 }}
                          />
                        </Field>
                        <label className="flex items-center gap-1.5 mb-1" style={{ fontSize: 12, color: COLORS.inkSoft }}>
                          <input type="checkbox" checked={!!t.packageEligible} onChange={(e) => onUpdateType(t.id, { packageEligible: e.target.checked })} />
                          Idonea al pacchetto
                        </label>
                      </div>
                      <div className="mt-2 p-2 rounded-lg" style={{ background: COLORS.card, border: `1px solid ${COLORS.border}` }}>
                        <div className="flex items-center gap-1.5 mb-1" style={{ fontSize: 11, fontWeight: 600, color: COLORS.primaryDark }}>
                          <Eye size={12} /> Descrizione per i clienti
                        </div>
                        <textarea
                          key={t.id}
                          defaultValue={t.description}
                          onBlur={(e) => e.target.value !== t.description && onUpdateType(t.id, { description: e.target.value })}
                          rows={2}
                          placeholder="Facoltativa — es. cos'è questa tipologia di classe"
                          style={{ ...inputStyle, fontSize: 12, resize: "vertical" }}
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
            {classTypes.length === 0 && <div style={{ fontSize: 12, color: COLORS.inkSoft }}>Nessuna tipologia ancora.</div>}
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <input
              value={newTypeName}
              onChange={(e) => setNewTypeName(e.target.value)}
              placeholder="Es. Vinyasa"
              style={{ ...inputStyle, flex: 1, minWidth: 120 }}
              onKeyDown={(e) => e.key === "Enter" && addType()}
            />
            <div className="flex gap-1 flex-wrap items-center">
              {PALETTE.map((p) => (
                <button
                  key={p.hex}
                  onClick={() => setNewTypeColor(p.hex)}
                  title={p.name}
                  style={{
                    width: 18,
                    height: 18,
                    borderRadius: 999,
                    background: p.hex,
                    border: newTypeColor === p.hex ? `2px solid ${COLORS.ink}` : "2px solid transparent",
                    boxShadow: `0 0 0 1px ${COLORS.border}`,
                  }}
                />
              ))}
              <label
                title="Colore personalizzato"
                style={{ width: 18, height: 18, borderRadius: 999, overflow: "hidden", border: `1px dashed ${COLORS.inkSoft}`, position: "relative", cursor: "pointer" }}
              >
                <input
                  type="color"
                  value={newTypeColor}
                  onChange={(e) => setNewTypeColor(e.target.value)}
                  style={{ position: "absolute", inset: -4, width: 26, height: 26, border: "none", padding: 0, cursor: "pointer" }}
                />
              </label>
            </div>
            <IconButton title="Aggiungi tipologia" onClick={addType} style={{ background: COLORS.primaryFill, color: "#fff" }}>
              <Plus size={16} />
            </IconButton>
          </div>
        </div>

        <div className="mb-6">
          <div style={{ fontSize: 13, fontWeight: 600 }} className="mb-2">
            Livelli (a chi è indicata la classe)
          </div>
          <div className="flex flex-col gap-1.5 mb-3">
            {levels.map((l) => {
              const used = classes.filter((c) => c.levelId === l.id).length;
              return (
                <div key={l.id} className="flex items-center gap-2 px-2.5 py-2 rounded-lg" style={{ border: `1px solid ${COLORS.border}` }}>
                  <input
                    key={l.id}
                    defaultValue={l.name}
                    onBlur={(e) => {
                      const name = e.target.value.trim();
                      if (name && name !== l.name) onUpdateLevel(l.id, name);
                      else e.target.value = l.name;
                    }}
                    style={{ fontSize: 13, flex: 1, border: "none", outline: "none", background: "transparent", color: COLORS.ink }}
                  />
                  <button
                    onClick={() => ask({ title: `Eliminare il livello ${l.name}?`, onConfirm: () => onRemoveLevel(l.id) })}
                    disabled={used > 0}
                    title={used > 0 ? `Usato in ${used} classi` : "Elimina"}
                    className="flex items-center justify-center"
                      style={{ width: 40, height: 40, color: used > 0 ? COLORS.border : COLORS.danger }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              );
            })}
            {levels.length === 0 && <div style={{ fontSize: 12, color: COLORS.inkSoft }}>Nessun livello ancora.</div>}
          </div>
          <div className="flex items-center gap-2">
            <input value={newLevelName} onChange={(e) => setNewLevelName(e.target.value)} placeholder="Es. Open level" style={{ ...inputStyle, flex: 1 }} onKeyDown={(e) => e.key === "Enter" && addLevel()} />
            <IconButton title="Aggiungi livello" onClick={addLevel} style={{ background: COLORS.primaryFill, color: "#fff" }}>
              <Plus size={16} />
            </IconButton>
          </div>
        </div>
      </div>
    </div>
  );
}
