# 🐻 Side-Bear

[![HACS Default](https://img.shields.io/badge/HACS-Default-41BDF5.svg)](https://hacs.xyz/)
[![Validate](https://github.com/Kirakodo/side-bear/actions/workflows/validate.yml/badge.svg)](https://github.com/Kirakodo/side-bear/actions/workflows/validate.yml)

**🇩🇪 Deutsch** · [🇬🇧 English](#-english) · [Changelog](CHANGELOG.md)

---

## 🇩🇪 Deutsch

**Ordnung für die Home-Assistant-Seitenleiste.** Side-Bear gruppiert alle Einträge der Seitenleiste, klappt Gruppen auf und zu, blendet Einträge aus – auch automatisch, abhängig von einer Entität – und hält deine Startseite immer ganz oben.

![Die sechs Stile der Seitenleiste](https://raw.githubusercontent.com/Kirakodo/side-bear/main/docs/images/stile.png)

### Funktionen

- **Gruppen** mit Name und Icon, frei sortierbar – für alle Seitenleisten-Einträge: Dashboards, Add-ons, Energie, Verlauf …
- **Auf- und zuklappen** mit einem Tipp auf die Gruppen-Überschrift. Der Zustand gilt **pro Gerät**: Laptop und Handy dürfen verschieden aufgeklappt sein.
- **Sechs Stile** für die Seitenleiste: Neon-Linie (Standard), Karten, Farbige Gruppen, Minimal, App-Raster und Dunkler Block. Die Farben kommen aus deinem Theme.
- **Einstellungsseite** als kompakte Liste: Einträge per Griff ziehen, am PC mit Live-Vorschau.
- **Standard je Gruppe**: startet aufgeklappt oder zugeklappt; dazu „Alle aufklappen“, „Alle zuklappen“, „Auf Standard“.
- **Ausblenden** einzelner Einträge oder ganzer Gruppen.
- **Bedingungen**: Eintrag oder Gruppe nur zeigen, wenn eine Entität einen bestimmten Zustand hat (z. B. `binary_sensor.lichterkette_online` ist `on`).
- **Startseite** steht immer ganz oben und wird nie zugeklappt.
- **Aus-Schalter**: „inaktiv“ zeigt die normale HA-Seitenleiste, die Einstellungen bleiben erhalten.
- **Gruppen-Karte** `custom:side-bear-card` zeigt alle Dashboards nach Gruppen als Kacheln auf jedem Dashboard.
- Funktioniert im Browser und in der Companion-App; die Einstellungsseite ist auch auf dem Handy bedienbar.

### Installation

#### Über HACS (empfohlen)

[![In HACS öffnen](https://my.home-assistant.io/badges/hacs_repository.svg)](https://my.home-assistant.io/redirect/hacs_repository/?owner=Kirakodo&repository=side-bear&category=integration)

1. HACS öffnen und nach **Side-Bear** suchen. Nicht zu finden? Dann ⋮ → **Benutzerdefinierte Repositories** → `https://github.com/Kirakodo/side-bear`, Typ **Integration**.
2. **Side-Bear** herunterladen.
3. Home Assistant neu starten.
4. **Einstellungen → Geräte & Dienste → Integration hinzufügen → Side-Bear**.
5. In der Seitenleiste erscheint **Side-Bear** 🐻 – dort Gruppen anlegen und Einträge zuordnen.

#### Manuell

Ordner `custom_components/side_bear` nach `/config/custom_components/side_bear` kopieren, neu starten, dann wie oben ab Schritt 4.

### Update

HACS meldet neue Versionen. Nach dem Herunterladen Home Assistant neu starten, dann Browser neu laden und die Handy-App einmal ganz schließen. Gruppen und Einstellungen bleiben erhalten. Was sich geändert hat, steht im [Changelog](CHANGELOG.md).

### Bedienung

![Einstellungsseite am PC mit Live-Vorschau](https://raw.githubusercontent.com/Kirakodo/side-bear/main/docs/images/einstellungen-pc.png)

<img src="https://raw.githubusercontent.com/Kirakodo/side-bear/main/docs/images/einstellungen-handy.png" alt="Einstellungsseite am Handy" width="300">

| Was | Wo |
|---|---|
| Gruppe anlegen | Side-Bear → **Neue Gruppe** |
| Eintrag einer Gruppe zuordnen | An den Griff fassen und in die Gruppe ziehen, oder ⋮ → Gruppe |
| Reihenfolge | Griff links ziehen, oder ⋮ → Hoch / Runter |
| Ausblenden | Auge-Symbol |
| Bedingung | ⋮ → Entität, „ist“/„ist nicht“, Zustand |
| Startseite wählen | Feld „Startseite“ |
| Stil der Seitenleiste | Feld „Stil“ |
| Auf-/Zuklappen | Tipp auf die Überschrift in der Seitenleiste |

### Deinstallation

1. **Seitenleiste zurücksetzen:** in Side-Bear den Schalter auf **inaktiv** stellen und Home Assistant danach auf jedem Gerät (und mit jedem Benutzer) einmal öffnen. Jedes Gerät stellt dabei selbst die normale HA-Seitenleiste her.
2. **Einstellungen → Geräte & Dienste → Side-Bear → ⋮ → Löschen.** Side-Bear entfernt seine Einstellungsseite und die Gruppen-Überschriften und löscht seine gespeicherten Einstellungen. Die Seitenleisten der Benutzer fasst es dabei nicht an.
3. In HACS entfernen und Browser/App einmal neu laden.

Ein Gerät vergessen? Dort im Profil **Seitenleiste bearbeiten** öffnen, Einträge wieder einblenden bzw. sortieren und speichern.

### So funktioniert es (update-sicher)

Side-Bear verändert keine Dateien von Home Assistant. Gruppieren, Sortieren und Ausblenden laufen über Wege, die HA selbst verwendet; nur das Aussehen kommt aus eigenem CSS in der Seitenleiste:

| Teil | Umsetzung |
|---|---|
| Frontend laden | `frontend.add_extra_js_url` |
| Einstellungen | HA-Speicher `.storage/side_bear`, Websocket `side_bear/*` |
| Gruppen-Überschriften | Panels der Integration (`side-bear-g-<id>` / `-zu`) |
| Reihenfolge & Ausblenden | dieselben Werte, die „Seitenleiste bearbeiten“ speichert – pro Gerät |
| Stile | eigenes CSS in der Seitenleiste; ändert HA deren Aufbau, kann ein Stil schlichter aussehen, die Gruppen bleiben bedienbar |

Sollte ein HA-Update das Abfangen des Klicks auf eine Überschrift verhindern, öffnet die Überschrift einfach eine Seite mit allen Dashboards der Gruppe – nichts geht kaputt.

**Hinweis:** Änderungen über HAs eigenes „Seitenleiste bearbeiten“ werden von Side-Bear überschrieben, solange es aktiv ist.

### Lovelace-Karte

```yaml
type: custom:side-bear-card
group: wohnen        # optional: nur eine Gruppe (ID oder Name)
show_hidden: false   # optional: ausgeblendete Einträge blass mit anzeigen
```

### Voraussetzungen

Home Assistant 2025.1 oder neuer. Die Stile sind mit 2026.12 getestet; in älteren Versionen können sie anders aussehen.

---

## 🇬🇧 English

**Tidy up your Home Assistant sidebar.** Side-Bear groups all sidebar entries into collapsible sections, hides entries – manually or automatically based on an entity state – and keeps your start page pinned to the top.

![The six sidebar styles](https://raw.githubusercontent.com/Kirakodo/side-bear/main/docs/images/stile.png)

### Features

- **Groups** with name and icon, freely sortable – for every sidebar entry: dashboards, add-ons, energy, history …
- **Collapse and expand** by tapping the group header. The state is stored **per device**: your laptop and your phone can differ.
- **Six sidebar styles**: neon line (default), cards, coloured groups, minimal, app grid and dark block. Colours come from your theme.
- **Settings page** as a compact list: drag entries by their handle, with a live preview on wide screens.
- **Default per group**: starts expanded or collapsed; plus "expand all", "collapse all", "reset to default".
- **Hide** single entries or whole groups.
- **Conditions**: show an entry or group only while an entity has a given state (e.g. `binary_sensor.fairy_lights_online` is `on`).
- **Start page** always stays on top and is never collapsed.
- **Off switch**: "inactive" restores the normal HA sidebar, settings are kept.
- **Group card** `custom:side-bear-card` shows all dashboards by group as tiles on any dashboard.
- Works in the browser and in the Companion app; the settings page is mobile friendly. The user interface is currently in German.

### Installation

#### HACS (recommended)

1. Open HACS and search for **Side-Bear**. Not listed? Use ⋮ → **Custom repositories** → `https://github.com/Kirakodo/side-bear`, type **Integration**.
2. Download **Side-Bear**.
3. Restart Home Assistant.
4. **Settings → Devices & services → Add integration → Side-Bear**.
5. **Side-Bear** 🐻 appears in the sidebar – create groups and assign entries there.

#### Manual

Copy `custom_components/side_bear` to `/config/custom_components/side_bear`, restart, then continue with step 4.

### Update

HACS reports new versions. After downloading, restart Home Assistant, reload the browser and fully close the mobile app once. Groups and settings are kept. See the [changelog](CHANGELOG.md) for what changed.

### Usage

![Settings page with live preview](https://raw.githubusercontent.com/Kirakodo/side-bear/main/docs/images/einstellungen-pc.png)

| What | Where |
|---|---|
| Create a group | Side-Bear → **Neue Gruppe** |
| Move or sort an entry | drag the handle on the left, or ⋮ → Gruppe / Hoch / Runter |
| Hide | eye icon |
| Condition | ⋮ → entity, "ist" (is) / "ist nicht" (is not), state |
| Start page | field "Startseite" |
| Sidebar style | field "Stil" |

### Uninstall

1. **Reset the sidebar:** switch Side-Bear to **inactive** and then open Home Assistant once on every device (and with every user). Each device restores the normal HA sidebar itself.
2. **Settings → Devices & services → Side-Bear → ⋮ → Delete.** Side-Bear removes its settings page and group headers and deletes its stored settings. It does not touch the users' sidebars.
3. Remove it in HACS and reload browser/app once.

Missed a device? Open **Edit sidebar** in its profile, unhide/reorder the entries and save.

### How it works (update-safe)

Side-Bear does not modify any Home Assistant files. Grouping, sorting and hiding only use mechanisms HA itself uses: `frontend.add_extra_js_url`, its own storage `.storage/side_bear` with `side_bear/*` websocket commands, integration panels for the group headers, and the same per-device values that "Edit sidebar" stores. If a future HA update prevents intercepting a header click, the header simply opens a page listing all dashboards of the group. Only the styles use custom CSS inside the sidebar; if HA changes its structure, a style may look plainer but the groups keep working.

**Note:** While active, Side-Bear overrides changes made via HA's own "Edit sidebar".

### Lovelace card

```yaml
type: custom:side-bear-card
group: wohnen        # optional: a single group (id or name)
show_hidden: false   # optional: show hidden entries dimmed
```

### Requirements

Home Assistant 2025.1 or newer. The styles are tested with 2026.12 and may look different in older versions.

---

## Lizenz / License

MIT
