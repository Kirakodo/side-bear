# Changelog

Alle wichtigen Änderungen an Side-Bear. / All notable changes to Side-Bear.

## [1.2.1] – 2026-12-26

### Behoben / Fixed

- **Die Seitenleiste zitterte**, wenn Home Assistant in mehreren Tabs desselben Browsers offen war und eine Gruppe auf- oder zugeklappt wurde. Nach dem Update alle offenen Home-Assistant-Tabs einmal neu laden. / **The sidebar flickered** when Home Assistant was open in several tabs of the same browser and a group was expanded or collapsed. Reload all open Home Assistant tabs once after updating.

## [1.2.0] – 2026-12-15

### Neu / Added

- **Sechs Stile für die Seitenleiste**, wählbar im Feld „Stil“: Neon-Linie, Karten, Farbige Gruppen, Minimal, App-Raster und Dunkler Block. / **Six sidebar styles**, selectable in the "Stil" field: neon line, cards, coloured groups, minimal, app grid and dark block.
- **Live-Vorschau** der Seitenleiste auf der Einstellungsseite (ab etwa 1000 Pixel Fensterbreite). / **Live preview** of the sidebar on the settings page (from about 1000 px window width).
- **Sortieren durch Ziehen** am Griff, auch in eine andere Gruppe. / **Drag and drop** sorting by the handle, also into another group.
- Vorschläge für Gruppen-Symbole. / Suggestions for group icons.

### Geändert / Changed

- **Neuer Standard-Stil ist „Neon-Linie“.** Wer das bisherige Aussehen behalten möchte, wählt den Stil „Dunkler Block“. / **The new default style is "Neon-Linie".** To keep the previous look, choose the style "Dunkler Block".
- Die Einstellungsseite ist jetzt eine kompakte Liste: eine Zeile je Eintrag, alles Weitere hinter ⋮. / The settings page is now a compact list: one line per entry, everything else behind ⋮.
- Auf der Einstellungsseite zeigt eine zugeklappte Gruppe ihre Einträge nicht mehr an. / On the settings page a collapsed group no longer lists its entries.

### Behoben / Fixed

- Beim Tippen in ein Feld ging die Eingabe verloren, wenn sich die Seite währenddessen aktualisierte. / Text typed into a field was lost when the page refreshed in the meantime.

## [1.1.0] – 2026-11-27

### Neu / Added

- Die Einträge einer aufgeklappten Gruppe liegen als dunkler Block unter der Überschrift. / Entries of an expanded group sit in a darker block below the header.
- Die Frontend-Datei wird mit Fingerabdruck geladen, Browser holen nach Updates sicher die neue Version. / The frontend file URL carries a fingerprint, so browsers reliably load the new version after updates.

### Geändert / Changed

- Beim Entfernen setzt Side-Bear die Seitenleisten der Benutzer nicht mehr serverseitig zurück. Vorher den Schalter auf „inaktiv“ stellen, siehe README. / On removal Side-Bear no longer resets users' sidebars on the server. Switch it to "inactive" first, see README.

## [1.0.1] – 2026-11-26

- Logo in der Integration. / Logo shipped with the integration.

## [1.0.0] – 2026-11-26

- Erste Version: Seitenleiste gruppieren, auf- und zuklappen, Einträge ausblenden. / First release: group the sidebar, collapse and expand, hide entries.

[1.2.1]: https://github.com/Kirakodo/side-bear/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/Kirakodo/side-bear/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/Kirakodo/side-bear/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/Kirakodo/side-bear/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/Kirakodo/side-bear/releases/tag/v1.0.0
