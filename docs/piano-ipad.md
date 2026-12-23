# Ima Yoga — Piano di ottimizzazione per iPad Air 11"

Stato: blocco 1 fatto il 18/12/2026 (editor sequenze, template, calendario). Catalogo delle pose ancora da fare. Focus: area admin, in particolare creazione delle sequenze e catalogo delle pose.
Dispositivo di riferimento: iPad Air 11" — 820 px CSS in verticale, 1180 px in orizzontale. Deve funzionare anche in Split View e Stage Manager (finestre più strette).

## Comune
- Livello «tablet» basato sulla larghezza della finestra, non sul dispositivo.
- Aree toccabili di almeno 44 px.
- Nessun controllo visibile solo con l'hover; usare `@media (hover: none)` dove serve.

## 1. Editor delle sequenze (`src/app/admin/SequenceEditor.tsx`, `SequenceTemplateEditor.tsx`)
Problemi trovati:
- dnd-kit usa solo `PointerSensor` con `distance: 4`: su touch il trascinamento entra in conflitto con lo scorrimento della pagina.
- `isMobile` = `max-width: 1023px`: in verticale l'iPad 11" riceve il layout del telefono, in orizzontale quello desktop.
- Il divisore che ridimensiona la palette (`cursor-col-resize`) funziona solo col mouse.

Interventi (✅ = fatto nel blocco 1):
- ✅ Sensori separati: mouse con soglia di distanza, touch/Pencil con breve pressione (`delay` + `tolerance`); maniglie di trascinamento dedicate con `touch-action: none`; scorrimento automatico vicino ai bordi (autoscroll di dnd-kit, attivo di default). Il catalogo ora scorre col dito: il trascinamento di una posa parte con una pressione di 180 ms.
- ✅ Alternativa al trascinamento: già presente (pulsanti sposta su/giù e «Aggiungi dal catalogo» che apre il selettore). Aree toccabili delle maniglie allargate a ~44 px (`.touch-hit`).
- ✅ Layout tablet: in orizzontale (≥1024 px) palette affiancata; fra 768 e 1023 px editor completo senza catalogo affiancato: le pose si aggiungono con «+ Posizione» nella barra flottante, che contiene anche Annulla, Anteprima e Salva (il pannello a scomparsa è stato tolto il 23/12/2026). Sotto 768 px resta il layout telefono.
- ✅ Divisore della palette: già a Pointer Events, ora più largo (24 px) e gestisce `pointercancel`.
- Da valutare: selezione multipla, duplica blocco, Annulla.

## 2. Catalogo delle pose (`PoseCatalogView.tsx`, `PoseEditModal.tsx`, `PoseImageUploader.tsx`)
- Griglia da 3–4 colonne su tablet (oggi al massimo `md:grid-cols-2`).
- Modifica in un pannello affiancato invece della finestra modale.
- Foto: fotocamera, File, e trascinamento da Foto/File in Split View (eventi di drop).
- Modifica di più pose insieme (es. tag).

## 3. Calendario (`CalendarView.tsx`)
- ✅ I pulsanti `opacity-0 group-hover:opacity-100` hanno la classe `.hover-reveal`: con `hover: none` sono sempre visibili, e su touch diventano almeno 24 px.

## Verifica
- Test su viewport 820×1180 e 1180×820 e in Split View; prova reale su iPad con dito e Pencil.
