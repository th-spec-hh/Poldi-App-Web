# Poldi (Web-App)

Die Poldi-App als Web-App (PWA) für iPhone und Android: Dienste, Einsatzorte und Fahrtenbuch
mit Abrechnungs-PDF. Stand: Android-App v2.5.0.

**Adresse:** https://th-spec-hh.github.io/Poldi-App-Web/

## Installieren

**iPhone:** Adresse in **Safari** öffnen → unten auf „Teilen“ (Quadrat mit Pfeil) → „Zum
Home-Bildschirm“ → „Hinzufügen“. Poldi danach immer über das neue Symbol öffnen, nicht über Safari.

**Android:** Adresse in Chrome öffnen → Menü (⋮) → „App installieren“ bzw. „Zum Startbildschirm
hinzufügen“.

Nach dem ersten Öffnen läuft die App auch ohne Internet.

## Wichtig zu wissen

- **Die Daten bleiben auf dem Handy.** Dienste, Kilometerstände, Personalnummer und Kennzeichen
  liegen nur im Speicher der App. Einzige Ausnahme ist die Dienstübergabe.
- **Dienstübergabe:** Offene Aufträge lassen sich an einen bestimmten Fahrer übergeben. Sie gehen
  verschlüsselt über einen kleinen Zwischenspeicher bei Cloudflare und werden dort nach der
  Übernahme gelöscht, spätestens nach 24 Stunden. Auch der eigene Name steht dort verschlüsselt in
  der Fahrerliste (60 Tage). Lesen können das nur Geräte mit demselben **Team-Code** (Menü).
  Ohne Team-Code wird nichts gesendet. Je Team gibt es nur einen Code, einmal eingegeben bleibt er fest. Der Code ist nicht Teil der Datensicherung.
- **Einführung und Hilfe:** Neue Nutzer sehen beim ersten Start eine Einführung, alle anderen einmal „Neu in
  dieser Version“. Im Menü unter „Hilfe“ stehen häufige Fragen. Die Texte liegen in `js/guide.js`.
- **Daten sichern:** Im Menü „Daten sichern“ erzeugt eine Datei, die man z. B. in „Dateien“ oder
  per Mail ablegt. „Daten wiederherstellen“ lädt sie wieder (z. B. auf einem neuen Handy).
  Wer in den Safari-Einstellungen die Website-Daten löscht, löscht auch die Poldi-Daten.
- **Abrechnungs-PDF:** Beim ersten Mal fragt die App nach dem **leeren Fahrtenbuch-Formular**
  (PDF). Es liegt aus Datenschutzgründen nicht in diesem Repo; jeder wählt es einmal selbst aus.
  Ab v2.4.0 ist es eine normale PDF, die sich überall öffnen und bearbeiten lässt; das alte
  Adobe-Formular passt nicht mehr.
- **Kilometersatz:** Standard 0,30 €. Unter „Abrechnung“ → „Ändern“ mit zwei Rückfragen änderbar,
  gültig ab einem Monat.
- **Automatisches Dienstende:** Ein vergessener Dienst endet 3 Stunden nach Schichtende. Eine
  Benachrichtigung gibt es im Browser nicht; Endpunkt und Kilometerstand fragt die App beim
  nächsten Öffnen ab.

## Updates

Jeder Push auf `main` testet die Logik und veröffentlicht die Seite über GitHub Actions
(`.github/workflows/pages.yml`). Die installierte App holt sich das Update beim nächsten
Öffnen; aktiv wird es, wenn man die App einmal verlässt und wieder öffnet.

## Entwicklung

Kein Build-Schritt: reines HTML/CSS/JavaScript mit Preact + htm (`vendor/`), pdf-lib für das PDF.

```
npm ci
npm test                                   # Logik-Tests (Port von AbrechnungRowsTest.kt)
POLDI_BLANK_PDF=/pfad/zum/leeren/formular.pdf npm test   # zusätzlich PDF-Probelauf
npx http-server -c-1 .                     # lokal unter http://localhost:8080
```

| Datei | Inhalt |
| --- | --- |
| `js/logic.js` | Formatierung, Datenmodell, Abrechnungsregeln (1:1 aus AbrechnungRows.kt) |
| `js/pdfform.js` | PDF-Formular befüllen (aus AbrechnungForm.kt / AbrechnungPdf.kt) |
| `js/handover.js` | Dienstübergabe: Verschlüsselung und Abgleich (aus Handover.kt) |
| `js/transfer.js` | Dienstübergabe: Ablauf und Dialoge (aus HandoverController.kt) |
| `js/store.js` | App-Zustand und Abläufe (MainActivity, Fahrtenbuch, Abrechnung, Auto-Ende) |
| `js/ui/*` | Oberfläche (Hauptscreen, Ortsauswahl, Dialoge, Fahrtenbuch, Abrechnung) |
| `sw.js` | Offline-Zwischenspeicher |

Das Datenformat (`tasks`, `shifts`) entspricht dem der Android-App.
