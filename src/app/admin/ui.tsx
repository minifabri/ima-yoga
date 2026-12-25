"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from "react";
import Link from "next/link";
import { AlertCircle, Check, Image as ImageIcon, MoreHorizontal, X } from "lucide-react";
import { COLORS, readableAccent, withAlpha } from "./colors";

export const inputStyle: CSSProperties = {
  width: "100%",
  border: `1px solid ${COLORS.border}`,
  borderRadius: 9,
  padding: "8px 10px",
  fontSize: 13,
  background: COLORS.bg,
  color: COLORS.ink,
};

export function IconButton({
  onClick,
  title,
  children,
  style,
}: {
  onClick?: (e: ReactMouseEvent<HTMLButtonElement>) => void;
  title?: string;
  children: ReactNode;
  style?: CSSProperties;
}) {
  return (
    <button
      onClick={onClick}
      title={title}
      aria-label={title}
      type="button"
      className="flex items-center justify-center rounded-lg transition"
      style={{ width: 40, height: 40, color: COLORS.ink, ...style }}
      onMouseEnter={(e) => !style?.background && (e.currentTarget.style.background = COLORS.subtle)}
      onMouseLeave={(e) => !style?.background && (e.currentTarget.style.background = "transparent")}
    >
      {children}
    </button>
  );
}

export function Badge({ color, children }: { color: string; children: ReactNode }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full"
      style={{
        background: withAlpha(color, 12),
        color: readableAccent(color),
        fontSize: 11,
        fontWeight: 600,
        padding: "2px 8px",
        border: `1px solid ${withAlpha(color, 33)}`,
      }}
    >
      {children}
    </span>
  );
}

export function CapacityBar({
  booked,
  capacity,
  waiting = 0,
}: {
  booked: number;
  capacity: number;
  waiting?: number;
}) {
  const capNum = Number(capacity) || 0;
  const full = capNum > 0 && booked >= capNum;
  const ratio = capNum > 0 ? Math.min(1, booked / capNum) : 0;
  const barColor = full ? COLORS.danger : ratio >= 0.7 ? COLORS.gold : COLORS.success;
  // Con lista d'attesa, quella è l'informazione utile: "al completo" diventa ridondante.
  const showWaitlistLabel = full && waiting > 0;
  const label = showWaitlistLabel ? `${waiting} in lista d'attesa` : full ? "Al completo" : `${capacity - booked} ${capacity - booked === 1 ? "libero" : "liberi"}`;
  const labelColor = showWaitlistLabel ? COLORS.gold : barColor;

  return (
    <div>
      <div style={{ height: 6, borderRadius: 999, background: COLORS.subtle, overflow: "hidden" }}>
        <div
          style={{
            height: "100%",
            width: `${capNum > 0 ? ratio * 100 : 0}%`,
            background: barColor,
            borderRadius: 999,
            transition: "width .2s",
          }}
        />
      </div>
      <div className="flex items-center justify-between mt-1" style={{ fontSize: 12 }}>
        <span style={{ color: labelColor, fontWeight: 700 }}>{label}</span>
        <span style={{ color: COLORS.inkSoft }}>
          {booked}/{capNum || "—"}
          {waiting > 0 && !showWaitlistLabel && <span style={{ color: COLORS.goldText, fontWeight: 700 }}> · {waiting} in attesa</span>}
        </span>
      </div>
    </div>
  );
}

// Finestre aperte, dall'esterno all'interno: Esc e Tab valgono solo per l'ultima.
const openDialogs: symbol[] = [];
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Comportamento comune a tutte le finestre: chiusura con Esc, focus che resta
// dentro e torna dov'era alla chiusura.
function useDialog(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  });
  useEffect(() => {
    const id = Symbol();
    openDialogs.push(id);
    const before = document.activeElement as HTMLElement | null;
    const el = ref.current;
    if (el && !el.contains(before)) el.focus({ preventScroll: true });
    function onKey(e: KeyboardEvent) {
      if (openDialogs[openDialogs.length - 1] !== id || !el) return;
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      } else if (e.key === "Tab") {
        const items = [...el.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((x) => x.offsetParent !== null);
        if (items.length === 0) return;
        const first = items[0];
        const last = items[items.length - 1];
        const cur = document.activeElement;
        if (e.shiftKey && (cur === first || cur === el)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && cur === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = openDialogs.indexOf(id);
      if (i >= 0) openDialogs.splice(i, 1);
      before?.focus?.({ preventScroll: true });
    };
  }, []);
  return ref;
}

// `pageOnMobile`: sotto i 640px il modale diventa una pagina a tutto schermo
// (niente bordi, niente sfondo cliccabile, intestazione e pulsanti sempre
// visibili). Pensato per i form lunghi, come quello della classe, che in un
// riquadro stretto al centro dello schermo risultavano schiacciati.
export function Modal({
  onClose,
  children,
  width = 480,
  pageOnMobile = false,
  label,
  className = "",
}: {
  onClose: () => void;
  children: ReactNode;
  width?: number;
  pageOnMobile?: boolean;
  label?: string;
  className?: string;
}) {
  const ref = useDialog(onClose);
  return (
    <div
      className={pageOnMobile ? "fixed inset-0 flex items-stretch justify-center sm:items-center sm:p-4" : "fixed inset-0 flex items-center justify-center p-4"}
      style={{ background: "rgba(74,58,115,0.35)", zIndex: 50 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={`${pageOnMobile ? "modal-page " : ""}w-full overflow-hidden flex flex-col ${className}`}
        style={{
          maxWidth: width,
          background: COLORS.card,
          borderRadius: 18,
          boxShadow: "0 16px 44px rgba(74,58,115,0.16)",
          maxHeight: "88dvh",
          outline: "none",
        }}
      >
        {children}
      </div>
    </div>
  );
}

export function CloseButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} aria-label="Chiudi" title="Chiudi" className="flex items-center justify-center flex-shrink-0" style={{ width: 44, height: 44, margin: -8, color: COLORS.ink }}>
      <X size={18} />
    </button>
  );
}

// Finestra piccola con titolo e pulsante di chiusura.
export function TitledModal({ title, onClose, children, width = 360, className }: { title: string; onClose: () => void; children: ReactNode; width?: number; className?: string }) {
  return (
    <Modal onClose={onClose} width={width} label={title} className={className}>
      <div className="p-5 overflow-y-auto">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600, color: COLORS.heading }}>{title}</div>
          <CloseButton onClick={onClose} />
        </div>
        {children}
      </div>
    </Modal>
  );
}

export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = "Annulla",
  tone = "danger",
  pending = false,
  onConfirm,
  onClose,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "danger" | "primary";
  pending?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Modal onClose={onClose} width={380} label={title}>
      <div className="p-5">
        <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600, color: COLORS.heading }} className="mb-1.5">
          {title}
        </div>
        {children && (
          <div style={{ fontSize: 14, color: COLORS.inkSoft, lineHeight: 1.5 }} className="mb-5">
            {children}
          </div>
        )}
        <div className="flex justify-end gap-2 flex-wrap">
          <button type="button" onClick={onClose} className="px-4 rounded-lg text-sm font-medium" style={{ minHeight: 44, border: `1px solid ${COLORS.border}` }}>
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="px-4 rounded-lg text-sm font-semibold text-white disabled:opacity-60"
            style={{ minHeight: 44, background: tone === "danger" ? COLORS.dangerFill : COLORS.primaryFill }}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}

// Protezione dei moduli: `snapshot` descrive ciò che c'è scritto; se è diverso
// da com'era all'apertura, chiudere (X, Annulla, Esc o clic fuori) chiede prima
// cosa fare. Stesse tre scelte dell'editor delle sequenze.
export function useUnsavedGuard(snapshot: unknown, onClose: () => void, onSave: () => void) {
  const current = JSON.stringify(snapshot);
  const [initial] = useState(current);
  const [asking, setAsking] = useState(false);
  const dirty = current !== initial;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  return {
    requestClose: () => (dirty ? setAsking(true) : onClose()),
    guardDialog: asking ? (
      <Modal onClose={() => setAsking(false)} width={380} label="Modifiche non salvate">
        <div className="p-5">
          <div style={{ fontFamily: "var(--font-display)", fontSize: 20, fontWeight: 600, color: COLORS.heading }} className="mb-1.5">
            Modifiche non salvate
          </div>
          <div style={{ fontSize: 14, color: COLORS.inkSoft, lineHeight: 1.5 }} className="mb-5">
            Se esci adesso, quello che hai cambiato andrà perso.
          </div>
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => {
                setAsking(false);
                onSave();
              }}
              className="rounded-lg text-sm font-semibold text-white"
              style={{ minHeight: 44, background: COLORS.primaryFill }}
            >
              Salva ed esci
            </button>
            <button type="button" onClick={() => setAsking(false)} className="rounded-lg text-sm font-medium" style={{ minHeight: 44, border: `1px solid ${COLORS.border}` }}>
              Continua a modificare
            </button>
            <button type="button" onClick={onClose} className="rounded-lg text-sm font-medium" style={{ minHeight: 44, color: COLORS.danger }}>
              Esci senza salvare
            </button>
          </div>
        </div>
      </Modal>
    ) : null,
  };
}

export type ToastAction = { label: string; onClick: () => void };
export type ToastState = { id: number; message: string; tone: "success" | "error"; emoji?: string; action?: ToastAction };

// Le schermate del gestionale passano solo il testo: da qui si capisce se è un errore.
export function toastTone(message: string): "success" | "error" {
  return /errore|non autenticat|non ha un|solo l'admin|non configurat|non trovat|non valid|non autorizzat|impossibile|manca |non è (riuscit|stat|più)|non riuscit|gestisci prima|scegli prima|^nessun/i.test(message) ? "error" : "success";
}

// Un solo messaggio alla volta, con un solo timer: prima due messaggi vicini si
// spegnevano a vicenda. Gli errori e quelli con un'azione restano più a lungo.
export function useToast() {
  const [toast, setToast] = useState<ToastState | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const seq = useRef(0);
  const dismiss = useCallback(() => {
    window.clearTimeout(timer.current);
    setToast(null);
  }, []);
  const show = useCallback((message: string, opts: { tone?: "success" | "error"; emoji?: string; action?: ToastAction } = {}) => {
    const tone = opts.tone ?? "success";
    window.clearTimeout(timer.current);
    setToast({ id: ++seq.current, message, tone, emoji: opts.emoji, action: opts.action });
    timer.current = window.setTimeout(() => setToast(null), tone === "error" || opts.action ? 8000 : 3500);
  }, []);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  return { toast, show, dismiss };
}

// Sempre in primo piano, sopra finestre e barra di navigazione.
export function Toast({ toast, onDismiss }: { toast: ToastState | null; onDismiss: () => void }) {
  if (!toast) return null;
  const isError = toast.tone === "error";
  return (
    <div className="fixed left-0 right-0 flex justify-center px-4" style={{ bottom: "calc(16px + max(var(--bottom-nav-space), env(safe-area-inset-bottom)))", zIndex: 90, pointerEvents: "none" }}>
      <div
        key={toast.id}
        role={isError ? "alert" : "status"}
        className="app-toast flex items-center gap-2.5 rounded-xl pl-4 pr-1.5 py-1.5"
        style={{
          maxWidth: 480,
          pointerEvents: "auto",
          background: COLORS.card,
          color: COLORS.ink,
          border: `1.5px solid ${isError ? COLORS.danger : COLORS.success}`,
          boxShadow: "0 12px 36px rgba(30,20,60,0.28)",
          fontSize: 14,
          lineHeight: 1.4,
        }}
      >
        {toast.emoji ? (
          <span aria-hidden="true">{toast.emoji}</span>
        ) : isError ? (
          <AlertCircle size={18} color={COLORS.danger} className="flex-shrink-0" />
        ) : (
          <Check size={18} color={COLORS.success} className="flex-shrink-0" />
        )}
        <span className="flex-1 py-1.5">{toast.message}</span>
        {toast.action && (
          <button
            type="button"
            onClick={() => {
              toast.action!.onClick();
              onDismiss();
            }}
            className="px-3 font-semibold flex-shrink-0"
            style={{ minHeight: 40, color: COLORS.primaryDark, textDecoration: "underline" }}
          >
            {toast.action.label}
          </button>
        )}
        <button type="button" onClick={onDismiss} aria-label="Chiudi messaggio" className="flex items-center justify-center flex-shrink-0" style={{ width: 40, height: 40, color: COLORS.inkSoft }}>
          <X size={16} />
        </button>
      </div>
    </div>
  );
}

export type ActionItem = {
  label: string;
  icon: ComponentType<{ size?: number }>;
  tone?: "danger";
  onClick?: () => void;
  href?: string;
};

// Azioni secondarie raccolte in un menu, ognuna con il suo nome scritto.
export function ActionMenu({ items, label = "Altre azioni" }: { items: ActionItem[]; label?: string }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    function onDown(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const rowClass = "flex items-center gap-2.5 w-full text-left rounded-lg px-3";
  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={label}
        title={label}
        aria-expanded={open}
        className="flex items-center justify-center rounded-lg"
        style={{ width: 40, height: 40, border: `1px solid ${COLORS.border}`, color: COLORS.ink }}
      >
        <MoreHorizontal size={17} />
      </button>
      {open && (
        <div
          className="absolute right-0 p-1"
          style={{ top: "calc(100% + 6px)", width: 280, maxWidth: "82vw", zIndex: 41, background: COLORS.card, border: `1px solid ${COLORS.border}`, borderRadius: 12, boxShadow: "0 16px 44px rgba(74,58,115,0.24)" }}
        >
          {items.map((it) => {
            const Icon = it.icon;
            const style: CSSProperties = { minHeight: 44, fontSize: 14, color: it.tone === "danger" ? COLORS.danger : COLORS.ink };
            return it.href ? (
              <a key={it.label} href={it.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className={rowClass} style={style}>
                <Icon size={16} /> {it.label}
              </a>
            ) : (
              <button
                key={it.label}
                type="button"
                onClick={() => {
                  setOpen(false);
                  it.onClick?.();
                }}
                className={rowClass}
                style={style}
              >
                <Icon size={16} /> {it.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Selettore a schede, usato per dividere le pagine lunghe.
export function Tabs<K extends string>({ tabs, value, onChange, label }: { tabs: { key: K; label: string; count?: number; alert?: boolean }[]; value: K; onChange: (k: K) => void; label: string }) {
  return (
    <div role="tablist" aria-label={label} className="flex gap-1 p-1 rounded-xl overflow-x-auto" style={{ background: COLORS.subtle }}>
      {tabs.map((t) => {
        const active = t.key === value;
        return (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(t.key)}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 rounded-lg whitespace-nowrap"
            style={{ minHeight: 40, fontSize: 13, fontWeight: 600, background: active ? COLORS.card : "transparent", color: active ? COLORS.heading : COLORS.inkSoft, boxShadow: active ? "0 1px 4px rgba(74,58,115,0.18)" : "none" }}
          >
            {t.label}
            {!!t.count && (
              <span
                className="flex items-center justify-center rounded-full"
                style={{ minWidth: 20, height: 20, padding: "0 5px", fontSize: 12, fontWeight: 700, background: t.alert ? COLORS.dangerFill : "transparent", color: t.alert ? "#fff" : COLORS.inkSoft }}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export type BottomNavItem = {
  label: string;
  icon: ComponentType<{ size?: number }>;
  active: boolean;
  href?: string;
  onClick?: () => void;
  // Pallino di novità, oppure numero (per esempio i pagamenti arretrati).
  badge?: number | boolean;
  badgeLabel?: string;
};

// Barra fissa in basso, solo telefono: ogni sezione a un tocco dalle altre.
export function BottomNav({ items, label }: { items: BottomNavItem[]; label: string }) {
  return (
    <nav
      aria-label={label}
      className="bottom-nav md:hidden fixed left-0 right-0 bottom-0 flex"
      style={{ zIndex: 30, background: COLORS.card, borderTop: `1px solid ${COLORS.border}`, paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      {items.map((it) => {
        const Icon = it.icon;
        const content = (
          <>
            <span className="relative flex items-center justify-center rounded-full" style={{ width: 48, height: 28, background: it.active ? withAlpha(COLORS.primary, 16) : "transparent" }}>
              <Icon size={20} />
              {it.badge ? (
                <span
                  className="absolute flex items-center justify-center rounded-full"
                  aria-label={it.badgeLabel}
                  style={
                    typeof it.badge === "number"
                      ? { top: -4, right: 2, minWidth: 18, height: 18, padding: "0 4px", fontSize: 11, fontWeight: 700, background: COLORS.dangerFill, color: "#fff" }
                      : { top: 1, right: 9, width: 9, height: 9, background: COLORS.gold, border: `1.5px solid ${COLORS.card}` }
                  }
                >
                  {typeof it.badge === "number" ? it.badge : null}
                </span>
              ) : null}
            </span>
            <span style={{ fontSize: 12, fontWeight: it.active ? 700 : 500 }}>{it.label}</span>
          </>
        );
        const cls = "flex-1 min-w-0 flex flex-col items-center justify-center gap-0.5";
        const style: CSSProperties = { height: 64, color: it.active ? COLORS.primaryDark : COLORS.inkSoft };
        return it.href ? (
          <Link key={it.label} href={it.href} aria-current={it.active ? "page" : undefined} className={cls} style={style}>
            {content}
          </Link>
        ) : (
          <button key={it.label} type="button" onClick={it.onClick} className={cls} style={style}>
            {content}
          </button>
        );
      })}
    </nav>
  );
}

export function Skeleton({ rows = 3, height = 58 }: { rows?: number; height?: number }) {
  return (
    <div className="flex flex-col gap-2" role="status" aria-label="Caricamento in corso">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton" style={{ height }} />
      ))}
    </div>
  );
}

// true sui telefoni; sul server (e nel primo render) vale sempre false.
export function useIsPhone(): boolean {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(max-width: 639px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(max-width: 639px)").matches,
    () => false
  );
}

// Interruttore acceso/spento inequivocabile: non solo posizione e colore del
// cursore (che sul tema chiaro, con la pista "spenta" quasi bianca su sfondo
// bianco, restavano poco leggibili), ma anche un'etichetta Sì/No esplicita —
// a differenza dei chip testuali usati altrove che a volte cambiano solo di
// una lettera tra stato attivo/disattivo e sono facili da fraintendere.
export function Switch({
  checked,
  onChange,
  label,
  onText = "Sì",
  offText = "No",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  onText?: string;
  offText?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="flex items-center gap-2.5"
    >
      <span
        style={{
          width: 36,
          height: 21,
          borderRadius: 999,
          position: "relative",
          flexShrink: 0,
          background: checked ? COLORS.primaryFill : COLORS.subtle,
          border: `1.5px solid ${checked ? COLORS.primary : COLORS.inkSoft}`,
          transition: "background .15s, border-color .15s",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 1,
            left: checked ? 16 : 1,
            width: 16,
            height: 16,
            borderRadius: "50%",
            background: "#fff",
            transition: "left .15s",
            boxShadow: "0 1px 3px rgba(0,0,0,0.35)",
          }}
        />
      </span>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: COLORS.ink, textAlign: "left" }}>
        {label}{" "}
        <span style={{ fontWeight: 800, color: checked ? COLORS.success : COLORS.inkSoft }}>· {checked ? onText : offText}</span>
      </span>
    </button>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block mb-1 min-w-0">
      <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft, marginBottom: 4 }}>{label}</div>
      {children}
    </label>
  );
}

// Come Field, per contenuti con più comandi dentro (pulsanti, etichette da
// togliere, elenchi). Non è una <label>: toccando un punto qualsiasi, la label
// attiva il primo pulsante che contiene. Con Safari su iPad succedeva anche
// scegliendo un allievo, che veniva aggiunto e subito tolto.
export function FieldGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="mb-1 min-w-0">
      <div style={{ fontSize: 12, fontWeight: 600, color: COLORS.inkSoft, marginBottom: 4 }}>{label}</div>
      {children}
    </div>
  );
}

// Area di testo che si allunga da sola con il contenuto, così il testo è
// sempre visibile per intero senza scorrere né trascinare l'angolo. Una copia
// invisibile del testo sta nella stessa cella di griglia e ne detta l'altezza:
// niente misure in JS, quindi segue anche i cambi di larghezza e non fa
// saltare lo scroll mentre si scrive (vedi .autogrow in globals.css).
// Con singleLine il testo va a capo solo visivamente: Invio chiude il campo e
// gli a capo incollati diventano spazi.
export function AutoGrowTextarea({
  value,
  onChange,
  placeholder,
  minRows = 1,
  singleLine = false,
  style,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  minRows?: number;
  singleLine?: boolean;
  style?: CSSProperties;
}) {
  const textStyle: CSSProperties = { ...inputStyle, lineHeight: 1.5, ...style };
  return (
    <div className="autogrow">
      <div aria-hidden="true" className="autogrow-mirror" style={textStyle}>
        {(value || placeholder || "") + "\u200b"}
      </div>
      <textarea
        value={value}
        onChange={(e) => onChange(singleLine ? e.target.value.replace(/\s*[\r\n]+\s*/g, " ") : e.target.value)}
        onKeyDown={(e) => {
          if (singleLine && e.key === "Enter" && !e.nativeEvent.isComposing) {
            e.preventDefault();
            e.currentTarget.blur();
          }
        }}
        placeholder={placeholder}
        rows={minRows}
        style={textStyle}
      />
    </div>
  );
}

// Riquadro anteprima + upload immagine, usato per le copertine di eventi e
// sondaggi (light/dark). Un solo componente condiviso invece di due copie
// identiche in ciascun form.
export function ImageUploadField({
  label,
  url,
  pending,
  onUpload,
}: {
  label: string;
  url: string | null;
  pending: boolean;
  onUpload: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <FieldGroup label={label}>
      <div className="flex items-center gap-2">
        <div
          className="flex items-center justify-center rounded-lg flex-shrink-0 overflow-hidden"
          style={{ width: 56, height: 56, border: `1px solid ${COLORS.border}`, background: COLORS.subtle }}
        >
          {url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={url} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          ) : (
            <ImageIcon size={18} color={COLORS.inkSoft} />
          )}
        </div>
        <button
          type="button"
          disabled={pending}
          onClick={() => inputRef.current?.click()}
          className="px-3 py-2 rounded-lg text-xs font-semibold disabled:opacity-60"
          style={{ border: `1px solid ${COLORS.border}`, color: COLORS.primaryDark }}
        >
          {pending ? "Carico…" : url ? "Cambia" : "Carica"}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) onUpload(file);
            e.target.value = "";
          }}
        />
      </div>
    </FieldGroup>
  );
}

// Chiede conferma prima di un'eliminazione: `ask(...)` dal pulsante, `dialog`
// in fondo al JSX.
export function useConfirm() {
  const [request, setRequest] = useState<{ title: string; body?: string; confirmLabel?: string; onConfirm: () => void } | null>(null);
  const dialog = request && (
    <ConfirmDialog
      title={request.title}
      confirmLabel={request.confirmLabel ?? "Elimina"}
      onClose={() => setRequest(null)}
      onConfirm={() => {
        request.onConfirm();
        setRequest(null);
      }}
    >
      {request.body ?? "L'azione non può essere annullata."}
    </ConfirmDialog>
  );
  return { ask: setRequest, dialog };
}
