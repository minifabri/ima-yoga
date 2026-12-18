# Ima Yoga — Piano di ottimizzazione per iPad Air 11"

Stato: proposto il 18/12/2026, da avviare. Focus: area admin, in particolare creazione delle sequenze e catalogo delle pose.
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

Interventi:
- Sensori separati: mouse con soglia di distanza, touch/Pencil con breve pressione (`delay` + `tolerance`); maniglie di trascinamento dedicate con `touch-action: none`; scorrimento automatico vicino ai bordi.
- Alternativa al trascinamento: aggiunta di una posa con un tocco (in fondo o dopo quella selezionata), sposta su/giù.
- Layout tablet: in orizzontale palette sempre affiancata; in verticale palette in pannello a scomparsa; trascinamento diretto dalla palette alla sequenza.
- Divisore della palette utilizzabile col dito (Pointer Events).
- Da valutare: selezione multipla, duplica blocco, Annulla.

## 2. Catalogo delle pose (`PoseCatalogView.tsx`, `PoseEditModal.tsx`, `PoseImageUploader.tsx`)
- Griglia da 3–4 colonne su tablet (oggi al massimo `md:grid-cols-2`).
- Modifica in un pannello affiancato invece della finestra modale.
- Foto: fotocamera, File, e trascinamento da Foto/File in Split View (eventi di drop).
- Modifica di più pose insieme (es. tag).

## 3. Calendario (`CalendarView.tsx`)
- Diversi pulsanti sono `opacity-0 group-hover:opacity-100`: su touch non si vedono. Renderli sempre visibili quando `hover: none`.

## Verifica
- Test su viewport 820×1180 e 1180×820 e in Split View; prova reale su iPad con dito e Pencil.
