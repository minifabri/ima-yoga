"use client";

import { useRef, useState } from "react";
import { Trash2, Eye, EyeOff, ExternalLink, Lock, LockOpen, Ban, Undo2, Globe, UserRound } from "lucide-react";
import { Modal, Field, FieldGroup, Switch, inputStyle, ImageUploadField, CloseButton, useUnsavedGuard } from "./ui";
import { COLORS, withAlpha } from "./colors";
import { slugify } from "./utils";
import { RichTextEditor } from "./RichTextEditor";
import { uploadEventImage } from "./data";
import { createClient } from "@/lib/supabase/client";
import type { EventItem, EventVisibility } from "./types";

type ModalData = { mode: "new" } | { mode: "edit"; event: EventItem };

export function EventFormModal({
  data,
  onClose,
  onSave,
  onDelete,
}: {
  data: ModalData;
  onClose: () => void;
  onSave: (event: Omit<EventItem, "id"> & { id?: string }) => Promise<void>;
  onDelete: (id: string) => void;
}) {
  const editing = data.mode === "edit";
  const base = editing ? data.event : null;
  const supabase = useRef(createClient()).current;

  const [name, setName] = useState(base?.name || "");
  const [slug, setSlug] = useState(base?.slug || "");
  const [slugTouched, setSlugTouched] = useState(editing);
  const [descriptionHtml, setDescriptionHtml] = useState(base?.descriptionHtml || "");
  const [imageLightUrl, setImageLightUrl] = useState<string | null>(base?.imageLightUrl || null);
  const [imageDarkUrl, setImageDarkUrl] = useState<string | null>(base?.imageDarkUrl || null);
  const [imageFit, setImageFit] = useState<"contain" | "cover">(base?.imageFit || "contain");
  const [date, setDate] = useState(base?.date || "");
  const [time, setTime] = useState(base?.time || "19:00");
  const [location, setLocation] = useState(base?.location || "");
  const [capacity, setCapacity] = useState<number | string>(base?.capacity ?? 0);
  const [price, setPrice] = useState<number | string>(base?.price ?? 0);
  const [allowPlusOne, setAllowPlusOne] = useState(base?.allowPlusOne ?? true);
  const [bookingsOpen, setBookingsOpen] = useState(base?.bookingsOpen ?? true);
  const [cancellationDisabled, setCancellationDisabled] = useState(base?.cancellationDisabled ?? false);
  const [published, setPublished] = useState(base?.published ?? false);
  const [visibility, setVisibility] = useState<EventVisibility>(base?.visibility ?? "public");
  const [uploadingLight, setUploadingLight] = useState(false);
  const [uploadingDark, setUploadingDark] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Slug automatico "nome-evento-data" finché non lo si modifica a mano
  // (da quel momento resta fisso, anche se nome o data cambiano ancora).
  function recomputeSlug(nextName: string, nextDate: string) {
    if (slugTouched) return;
    const base = slugify(nextName);
    setSlug(nextDate ? `${base}-${nextDate}` : base);
  }

  function handleNameChange(v: string) {
    setName(v);
    recomputeSlug(v, date);
  }

  function handleDateChange(v: string) {
    setDate(v);
    recomputeSlug(name, v);
  }

  async function handleUpload(variant: "light" | "dark", file: File) {
    const setPending = variant === "light" ? setUploadingLight : setUploadingDark;
    const setUrl = variant === "light" ? setImageLightUrl : setImageDarkUrl;
    setPending(true);
    try {
      const url = await uploadEventImage(supabase, slug || "evento", variant, file);
      setUrl(url);
    } catch {
      setError("Caricamento immagine non riuscito.");
    } finally {
      setPending(false);
    }
  }

  async function handleSave() {
    setError("");
    if (!name.trim()) return setError("Indica il nome dell'evento.");
    if (!slug.trim()) return setError("Indica lo slug (usato nell'URL).");
    if (!date) return setError("Indica la data dell'evento.");
    setSaving(true);
    try {
      await onSave({
        id: base?.id,
        slug: slugify(slug),
        name: name.trim(),
        descriptionHtml,
        imageLightUrl,
        imageDarkUrl,
        imageFit,
        date,
        time,
        location: location.trim(),
        capacity: Number(capacity) || 0,
        price: Number(price) || 0,
        allowPlusOne,
        bookingsOpen,
        cancellationDisabled,
        published,
        visibility,
        archived: base?.archived ?? false,
      });
    } catch {
      setError("Il salvataggio non è riuscito.");
    } finally {
      setSaving(false);
    }
  }

  const { requestClose, guardDialog } = useUnsavedGuard({ name, slug, descriptionHtml, imageLightUrl, imageDarkUrl, imageFit, date, time, location, capacity, price, allowPlusOne, bookingsOpen, cancellationDisabled, published, visibility }, onClose, handleSave);

  return (
    <Modal onClose={requestClose} width={560} pageOnMobile>
      {guardDialog}
      <div className="flex items-center justify-between px-5 py-4" style={{ borderBottom: `1px solid ${COLORS.border}` }}>
        <div style={{ fontFamily: "var(--font-display)", fontSize: 18, fontWeight: 600, color: COLORS.heading }}>
          {editing ? "Modifica evento" : "Nuovo evento"}
        </div>
        <CloseButton onClick={requestClose} />
      </div>

      <div className="p-5 overflow-y-auto" style={{ flex: 1, minHeight: 0 }}>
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
          <span className="flex-1 text-left">
            {!published ? "Bozza, visibile solo a te" : visibility === "public" ? "Pubblicato, visibile a tutti" : "Pubblicato — visibile solo agli iscritti"}
          </span>
          <span style={{ fontSize: 11, fontWeight: 700, opacity: 0.8 }}>{published ? "Rendi bozza" : "Pubblica"}</span>
        </button>

        <div className="mb-4" role="group" aria-label="Chi può vederlo e prenotarsi">
          <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft, marginBottom: 4 }}>Chi può vederlo e prenotarsi</div>
          <div className="grid grid-cols-2 gap-2">
            {(
              [
                { value: "public", Icon: Globe, title: "Tutti", hint: "Anche senza account: in copertina, prenotazione come ospite" },
                { value: "members", Icon: UserRound, title: "Solo iscritti", hint: "Solo chi ha fatto accesso, che si prenota col proprio account" },
              ] as const
            ).map(({ value, Icon, title, hint }) => {
              const active = visibility === value;
              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setVisibility(value)}
                  aria-pressed={active}
                  className="flex flex-col items-start gap-0.5 px-3 py-2 rounded-lg text-left"
                  style={{
                    border: `1px solid ${active ? COLORS.primary : COLORS.border}`,
                    background: active ? withAlpha(COLORS.primary, 8) : "transparent",
                  }}
                >
                  <span className="flex items-center gap-1.5" style={{ fontSize: 13, fontWeight: 600, color: active ? COLORS.primaryDark : COLORS.heading }}>
                    <Icon size={14} /> {title}
                  </span>
                  <span style={{ fontSize: 11, color: COLORS.inkSoft, lineHeight: 1.35 }}>{hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        <Field label="Nome evento">
          <input type="text" value={name} onChange={(e) => handleNameChange(e.target.value)} style={inputStyle} />
        </Field>
        <Field label="Indirizzo pagina">
          <div className="flex items-center gap-1.5">
            <span style={{ fontSize: 12, color: COLORS.inkSoft, whiteSpace: "nowrap" }}>imayoga.app/eventi/</span>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                setSlugTouched(true);
                setSlug(slugify(e.target.value));
              }}
              style={inputStyle}
            />
          </div>
        </Field>
        {editing && slug && (
          <a
            href={`/eventi/${slug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 mb-3"
            style={{ fontSize: 12, color: COLORS.primaryDark, fontWeight: 600 }}
          >
            <ExternalLink size={12} /> Apri anteprima pagina
          </a>
        )}

        <div className="grid grid-cols-2 gap-3 mb-3 mt-1">
          <ImageUploadField label="Immagine (tema chiaro)" url={imageLightUrl} pending={uploadingLight} onUpload={(f) => handleUpload("light", f)} />
          <ImageUploadField label="Immagine (tema scuro)" url={imageDarkUrl} pending={uploadingDark} onUpload={(f) => handleUpload("dark", f)} />
        </div>

        <div className="mb-3">
          <Switch
            checked={imageFit === "cover"}
            onChange={(v) => setImageFit(v ? "cover" : "contain")}
            label="Immagine evento"
            onText="Ritaglia per riempire"
            offText="Adatta senza tagliare"
          />
        </div>

        <div className="grid grid-cols-2 gap-3 mb-3">
          <Field label="Data">
            <input type="date" value={date} onChange={(e) => handleDateChange(e.target.value)} style={inputStyle} />
          </Field>
          <Field label="Orario">
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} style={inputStyle} />
          </Field>
        </div>

        <Field label="Luogo (facoltativo)">
          <input type="text" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Es. Studio ima yoga" style={inputStyle} />
        </Field>

        <div className="grid grid-cols-2 gap-3 mb-3 mt-1">
          <Field label="Capienza (0 = nessun limite)">
            <input type="number" min={0} value={capacity} onChange={(e) => setCapacity(e.target.value)} style={inputStyle} />
          </Field>
          <Field label="Prezzo a persona (lune)">
            <input type="number" min={0} step="0.5" value={price} onChange={(e) => setPrice(e.target.value)} style={inputStyle} />
          </Field>
        </div>

        <div className="mb-3">
          <Switch checked={allowPlusOne} onChange={setAllowPlusOne} label="Consenti ai partecipanti di aggiungere un +1" />
        </div>

        <div className="flex items-center gap-2 mb-4 flex-wrap">
          <button
            type="button"
            onClick={() => setBookingsOpen((v) => !v)}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"
            style={{
              border: `1px solid ${withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 33)}`,
              color: bookingsOpen ? COLORS.success : COLORS.danger,
              background: withAlpha(bookingsOpen ? COLORS.success : COLORS.danger, 8),
            }}
          >
            {bookingsOpen ? <LockOpen size={13} /> : <Lock size={13} />}
            {bookingsOpen ? "Iscrizioni aperte" : "Iscrizioni chiuse"}
          </button>
          <button
            type="button"
            onClick={() => setCancellationDisabled((v) => !v)}
            title="Se disabilitata, chi ha già prenotato non potrà più cancellare da solo la propria prenotazione"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium"
            style={{
              border: `1px solid ${withAlpha(cancellationDisabled ? COLORS.danger : COLORS.success, 33)}`,
              color: cancellationDisabled ? COLORS.danger : COLORS.success,
              background: withAlpha(cancellationDisabled ? COLORS.danger : COLORS.success, 8),
            }}
          >
            {cancellationDisabled ? <Ban size={13} /> : <Undo2 size={13} />}
            {cancellationDisabled ? "Cancellazione disabilitata" : "Cancellazione consentita"}
          </button>
        </div>

        <FieldGroup label="Descrizione">
          <RichTextEditor value={descriptionHtml} onChange={setDescriptionHtml} />
        </FieldGroup>

      </div>

      {error && (
        <div role="alert" className="px-5 py-2.5" style={{ fontSize: 13.5, color: COLORS.danger, background: withAlpha(COLORS.danger, 10), borderTop: `1px solid ${COLORS.border}` }}>
          {error}
        </div>
      )}

      <div className="flex items-center justify-between px-5 py-4 flex-wrap gap-2.5" style={{ borderTop: `1px solid ${COLORS.border}` }}>
        <div>
          {editing && (
            <button onClick={() => onDelete(base!.id)} className="flex items-center gap-1.5 text-sm font-medium" style={{ color: COLORS.danger }} title="Elimina">
              <Trash2 size={14} /> <span className="hidden sm:inline">Elimina</span>
            </button>
          )}
        </div>
        <div className="flex gap-2 flex-shrink-0 ml-auto">
          <button onClick={requestClose} className="px-3.5 py-2 rounded-lg text-sm font-medium" style={{ border: `1px solid ${COLORS.border}` }}>
            Annulla
          </button>
          <button disabled={saving} onClick={handleSave} className="px-3.5 py-2 rounded-lg text-sm font-semibold text-white disabled:opacity-60" style={{ background: COLORS.primaryFill }}>
            {saving ? "Salvo…" : "Salva evento"}
          </button>
        </div>
      </div>
    </Modal>
  );
}
