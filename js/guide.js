// Texte der Einführung, von „Neu in dieser Version“ und der Hilfe (Android: Guide.kt).
// Anzeige in ui/guide.js.

/** Nur erhöhen, wenn NEWS etwas enthält, das alle einmal sehen sollen. */
export const NEWS_VERSION = 250;

export const INTRO = [
  {
    icon: 'play', title: 'Dienst starten und beenden', points: [
      'Tippe auf „Dienst starten“ und wähle Zeitfenster und Startpunkt.',
      'Trage den Kilometerstand ein. „Nachtragen“ verschiebt das auf später.',
      'Vergisst du das Beenden, macht es die App drei Stunden nach Schichtende selbst.',
    ],
  },
  {
    icon: 'pin', title: 'Orte anfahren', points: [
      'Mit „Einsatzort hinzufügen“ kommt ein Ziel auf deine Liste.',
      'Tippe auf den Ort für Navigation und Telefonnummer sowie eine Auswahl zur Kategorisierung: '
        + '„BtM“ (Betäubungsmittel), „Alk“ (Alkohol) und „VF“ (Verwahrfähigkeit).',
      'Verschiebe Orte am Griff ganz links, um sie nach Priorität zu ordnen.',
      'Erledigt? Dann hake den Ort rechts ab.',
    ],
  },
  {
    icon: 'handover', title: 'Aufträge übergeben', points: [
      'Offene Aufträge gibst du mit „Aufträge übergeben“ an eine:n Kolleg:in weiter.',
      'Nur diese Person bekommt sie und wird gefragt, ob sie die Aufträge übernimmt.',
      'Bis dahin kannst du sie zurückholen.',
    ],
  },
  {
    icon: 'doc', title: 'Fahrtenbuch und Abrechnung', points: [
      'Beendete Dienste stehen im Menü unter „Fahrtenbuch“. Fehlt etwas, tippe auf den Dienst.',
      '„Abrechnung“ füllt am Monatsende das Formular für dich aus.',
      'Dafür lädst du dort einmal das leere Formular (PDF) hoch: „Leeres Formular auswählen“ antippen und die Datei wählen.',
    ],
  },
  {
    icon: 'download', title: 'Deine Daten sichern', points: [
      'Deine Dienste liegen nur auf diesem Handy. Löschst du Poldi, sind sie weg.',
      'Tippe deshalb ab und zu im Menü auf „Daten sichern“ und bewahre die Datei auf.',
      'Fragen? Im Menü unter „Hilfe“ findest du Antworten und diese Einführung.',
    ],
  },
];

export const NEWS = [
  {
    icon: 'handover', title: 'Neu in dieser Version', points: [
      'Aufträge übergeben: Offene Aufträge gibst du im laufenden Dienst direkt an eine:n Kolleg:in weiter.',
      'Dafür braucht die App einmal deinen Namen und den Team-Code. Den Code bekommst du von deinen Kolleg:innen.',
      'Abrechnung: Sie braucht jetzt das neue leere Formular (PDF). Lade es einmal in der Abrechnung unter „Formular“ hoch.',
      'Hilfe: Im Menü findest du jetzt Antworten auf häufige Fragen.',
      'Deine Dienste und dein Fahrtenbuch bleiben unverändert.',
    ],
  },
];

export const QUESTIONS = [
  ['Kilometerstand vergessen?',
    'Öffne im Menü das Fahrtenbuch und tippe auf den Dienst. Fehlende Stände kannst du dort direkt nachtragen.'],
  ['Kilometer, Start- oder Endpunkt falsch?',
    'Tippe im Fahrtenbuch beim Dienst auf ⋮. Dort lässt sich beides ändern.'],
  ['Dienst nicht beendet?',
    'Drei Stunden nach Schichtende beendet ihn die App. Beim nächsten Öffnen fragt sie nach Endpunkt und Kilometerstand.'],
  ['Falscher Ort oder zu früh abgehakt?',
    'Drücke lange auf den Ort. Offene Orte kannst du löschen, erledigte auch wieder aktivieren.'],
  ['Orte nach Priorität ordnen?',
    'Ziehe den Ort am Griff ganz links nach oben oder unten. Das geht bei allen offenen Orten.'],
  ['BtM, Alk oder VF eintragen?',
    'Tippe auf den Ort und wähle es aus. BtM steht für Betäubungsmittel, Alk für Alkohol, VF für Verwahrfähigkeit. '
      + 'Das geht nur, solange der Dienst läuft.'],
  ['Übergebenen Auftrag zurückholen?',
    'Solange beim Auftrag „Wartet auf …“ steht, tippe auf „Zurückholen“. Ist er schon übernommen, geht das nicht mehr. '
      + 'Holt ihn niemand ab, steht er nach 24 Stunden wieder in deiner Liste, wenn dein Dienst noch läuft.'],
  ['Ein:e Kolleg:in fehlt in der Fahrerliste?',
    'In der anderen App müssen Vor- und Nachname und derselbe Team-Code eingegeben sein, und sie muss danach einmal mit Internet geöffnet worden sein. '
      + 'Wer Poldi 60 Tage nicht öffnet, verschwindet bis zum nächsten Öffnen aus der Liste.'],
  ['Wo finde ich den Team-Code?',
    'Im Menü unter „Team-Code“. Mit „Teilen“ schickst du ihn neuen Kolleg:innen. Gib ihn nur im Team weiter.'],
  ['Wie lade ich das Formular für die PDF hoch?',
    '1. Speichere das leere Formular, das du bekommen hast, auf dem Handy. Auf dem iPhone: PDF öffnen, „Teilen“, „In Dateien sichern“.\n'
      + '2. Öffne im Menü „Abrechnung“ und tippe unter „Formular“ auf „Leeres Formular auswählen“. Das geht, sobald du einen Dienst beendet hast.\n'
      + '3. Wähle die gespeicherte Datei aus.\n'
      + 'Das ist nur einmal nötig. Das Formular bleibt auf deinem Handy. Das alte Adobe-Formular passt nicht mehr.'],
  ['Die PDF lässt sich nicht erstellen?',
    'Dann fehlt noch etwas. Die Abrechnung zeigt dir die betroffenen Dienste, tippe sie an und trage es nach.'],
  ['Neues Handy?',
    'Tippe auf dem alten Handy im Menü auf „Daten sichern“ und schicke dir die Datei. Auf dem neuen wählst du „Daten wiederherstellen“. '
      + 'Den Team-Code und das leere Formular gibst du dort neu ein.'],
  ['Wie bekomme ich eine neue Version?',
    'Von selbst, sobald du Poldi mit Internet öffnest, manchmal erst beim zweiten Mal. Lösche dafür nicht das Symbol, sonst sind auch deine Daten weg.'],
  ['Wer sieht meine Daten?',
    'Fahrtenbuch, Personalnummer und Kennzeichen bleiben auf deinem Handy. Dein Name und übergebene Aufträge gehen verschlüsselt über das Internet, '
      + 'lesen kann sie nur euer Team.'],
];

/** Was beim Öffnen einmalig zu zeigen ist: neuen Nutzern die Einführung, allen anderen die Neuerungen. */
export function pendingGuide(seenVersion, hasData) {
  if (seenVersion >= NEWS_VERSION) return null;
  return seenVersion === 0 && !hasData ? 'intro' : 'news';
}
