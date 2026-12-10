---
title: "Microsoft 365 verschlüsseln: Wer hat den Schlüssel?"
slug: microsoft-365-encryption
date: 2026-12-10
tags: [cryptomator, hub]

summary: "In Microsoft 365 liegen bei den meisten Unternehmen die sensibelsten Dateien. Doch wer verfügt über die Schlüssel? Warum OneDrive und SharePoint client-seitige Verschlüsselung brauchen und wie Cryptomator Hub sie ohne Wechsel des Speicheranbieters ergänzt."

ogimage:
  relsrc: /img/blog/microsoft-365-encryption.png
  width: 1200
  height: 675
---

Microsoft 365 ist in den meisten Unternehmen das Rückgrat des Arbeitsalltags. Verträge, Gehaltsabrechnungen, Produkt-Roadmaps und Vorstandsprotokolle landen früher oder später fast immer in **OneDrive** oder **SharePoint**. Das ist bequem, wirft aber eine Frage auf, die in vielen Unternehmen bislang kaum gestellt wurde. **Wer verfügt eigentlich über die Schlüssel zu diesen Daten?**

Dieser Artikel zeigt, was die eingebaute Verschlüsselung von Microsoft leistet und wo ihre Grenzen liegen, warum US-Gesetze und europäische Regulierung wie **NIS-2** diese Frage dringlicher machen und wie [**Cryptomator Hub**](/de/for-teams/) Microsoft 365 um eine Schicht **client-seitiger Verschlüsselung** ergänzt, ohne dass Mitarbeitende auf gewohnte Tools verzichten müssen.

<figure class="text-center">
  <img class="inline-block rounded-sm" src="/img/blog/microsoft-365-encryption.png" alt="OneDrive und SharePoint verschlüsseln: Warum Microsoft 365 eine zusätzliche Sicherheitsschicht braucht" />
</figure>

## Microsoft 365 als zentraler Speicherort für Unternehmenswissen

Für viele Organisationen ist Microsoft 365 nicht ein Tool unter vielen, sondern *der* Arbeitsplatz. Persönliche Dateien liegen in **OneDrive**, Team- und Projektdateien in **SharePoint**, und jede Datei, die in einem **Teams**-Kanal geteilt wird, landet ebenfalls in SharePoint. Die Sicherheit des Microsoft-365-Speichers ist damit in der Praxis **die Sicherheit nahezu des gesamten Unternehmenswissens.**

Das bedeutet nicht, dass Microsoft 365 „unsicher“ wäre. Microsoft investiert erheblich in Sicherheit. Entscheidend ist eine andere Frage, nämlich die nach der **Kontrolle**. Und Kontrolle beginnt beim Schlüssel.

## Was Microsoft verschlüsselt und wer den Schlüssel hat

Microsoft verschlüsselt Kundendaten **bei der Übertragung** und **im Ruhezustand**. Das schützt vor bestimmten Risiken, etwa einer gestohlenen Festplatte aus dem Rechenzentrum. Es handelt sich jedoch um **server-seitige Verschlüsselung**, bei der Microsoft die Schlüssel verwaltet. Wer die Schlüssel kontrolliert, kann die Daten entschlüsseln. Dazu gehören:

- **der Anbieter selbst**, etwa wenn er rechtlich zur Herausgabe verpflichtet wird,
- **Administrator:innen** mit entsprechenden Berechtigungen,
- **Angreifende**, die ein Konto übernehmen oder eine Sicherheitslücke ausnutzen.

Das letzte Risiko ist nicht theoretisch. 2023 stahlen Angreifende einen Signaturschlüssel von Microsoft und verschafften sich damit Zugriff auf E-Mail-Konten von Regierungsbehörden. 2025 ermöglichte ein [**Designfehler im OneDrive File Picker**](/de/blog/2025/10/17/onedrive-security-breach/) Drittanbieter-Apps den Zugriff auf deutlich mehr Dateien als vorgesehen.

Für höhere Anforderungen bietet Microsoft Optionen wie **Customer Key** und **Double Key Encryption** an. Bei Customer Key stellt das Unternehmen die Root-Schlüssel bereit, die Dienste von Microsoft entschlüsseln die Daten zur Verarbeitung jedoch weiterhin. Double Key Encryption belässt einen Schlüssel beim Unternehmen, setzt aber Premium-Lizenzen voraus, ist aufwendig einzurichten und für eine kleine Menge speziell gekennzeichneter Dokumente vorgesehen, für die dann ohnehin viele Funktionen entfallen.

**Verschlüsselung ohne eigene Kontrolle über die Schlüssel ist damit ein Versprechen und keine Garantie.**

## Rechenzentrum in Frankfurt? US-Recht gilt trotzdem

Mit der **EU Data Boundary** speichert und verarbeitet Microsoft Kundendaten innerhalb der EU. Das hilft bei der Latenz und bei der DSGVO-Dokumentation, ändert aber nichts an einer Tatsache. **Microsoft ist ein US-Unternehmen und unterliegt US-Recht.**

- **Der CLOUD Act (2018)** verpflichtet US-Anbieter, auf Anordnung von US-Behörden alle Daten herauszugeben, die sie besitzen, verwahren oder kontrollieren, **unabhängig davon, wo auf der Welt diese gespeichert sind**.
- Im Juni 2025 wurde der Direktor für öffentliche und rechtliche Angelegenheiten von Microsoft Frankreich vor dem französischen Senat unter Eid gefragt, ob er garantieren könne, dass Daten französischer Bürger:innen niemals ohne Zustimmung Frankreichs an US-Behörden gehen. Seine Antwort laut The Register: [**„Nein, das kann ich nicht garantieren.“**](https://www.theregister.com/2025/07/25/microsoft_admits_it_cannot_guarantee/)
- **FISA Section 702** gibt US-Geheimdiensten ein weiteres Instrument, das auf Daten von Nicht-US-Personen bei US-Anbietern zielt. Über die Verlängerung wird in Washington seit Anfang 2026 politisch gestritten. Am grundlegenden Problem ändert das nichts.
- Die Rechtsgrundlage für Datenübermittlungen in die USA, das **EU-US Data Privacy Framework**, wurde 2025 in erster Instanz bestätigt, ein Rechtsmittel beim Europäischen Gerichtshof ist jedoch anhängig. Die Vorgänger Safe Harbor und Privacy Shield wurden beide für ungültig erklärt.

Das bedeutet nicht, dass Microsoft morgen Unternehmensdaten herausgibt. Es bedeutet aber, dass **der Schutz dieser Daten von politischen Entwicklungen abhängt, auf die Unternehmen kaum Einfluss haben.**

Client-seitige Verschlüsselung verändert diese Ausgangslage. Werden Dateien verschlüsselt, **bevor** sie in die Cloud gelangen, erhält jede Datenanfrage nur **unlesbare, verschlüsselte Daten**. Microsoft kann nur herausgeben, worüber der Konzern selbst verfügt, und die Schlüssel gehören nicht dazu.

## NIS-2: Verschlüsselung ist keine Kür mehr

Gleichzeitig erhöht die europäische Regulierung die Anforderungen. Mit der **NIS-2-Richtlinie** unterliegen weit mehr Unternehmen als bisher verbindlichen Cybersicherheitsanforderungen. In Deutschland gilt das Umsetzungsgesetz seit Dezember 2025 ohne Übergangsfrist.

Besonders relevant sind dabei drei Punkte:

- Die geforderten Risikomanagementmaßnahmen umfassen **ausdrücklich Konzepte für den Einsatz von Kryptografie und gegebenenfalls Verschlüsselung** (Art. 21).
- Auch die **Sicherheit der Lieferkette** gehört zu den Pflichten, und dazu zählt der Cloud-Anbieter.
- **Die Geschäftsleitung steht direkt in der Verantwortung.** Sie muss die Maßnahmen billigen und überwachen und kann persönlich haftbar gemacht werden.

Die [**DSGVO**](/de/compliance/gdpr/) weist in dieselbe Richtung. Art. 32 nennt Verschlüsselung als geeignete technische Maßnahme. Sind verschlüsselte Daten von einer Datenpanne betroffen, kann zudem die Pflicht entfallen, jede betroffene Person einzeln zu benachrichtigen (Art. 34), da die Daten für Unbefugte nicht lesbar sind.

**Kein einzelnes Tool stellt allein NIS-2-Konformität her.** Cryptomator Hub unterstützt aber dabei, zentrale Anforderungen wie Verschlüsselung, Zugriffskontrolle und Nachvollziehbarkeit genau dort umzusetzen, wo die meisten sensiblen Unternehmensdaten ohnehin liegen.

## So funktioniert Microsoft 365 mit Cryptomator Hub

Der Ansatz ist einfach. **Microsoft 365 bleibt im Einsatz und wird um eine Sicherheitsschicht ergänzt, die das Unternehmen selbst kontrolliert.** Mitarbeitende arbeiten wie gewohnt mit OneDrive und SharePoint. Cryptomator Hub sorgt dafür, dass sensible Dateien verschlüsselt werden, bevor sie dort ankommen.

- **Tresore in OneDrive oder SharePoint:** Ein Cryptomator-Tresor ist ein Ordner in OneDrive oder in einer SharePoint-Bibliothek, die mit den Geräten der Nutzer:innen synchronisiert wird. Dateien werden **auf dem Gerät** verschlüsselt, bevor sie synchronisiert werden. Microsoft sieht nur verschlüsselte Dateien mit verschlüsselten Dateinamen.
- **Zugriff ohne geteilte Passwörter:** Tresore werden in Cryptomator Hub Nutzer:innen und Gruppen zugewiesen. Passwörter oder Schlüssel müssen nicht weitergegeben werden. Dank **Zero-Knowledge**-Schlüsselverwaltung hat nicht einmal der Hub-Betreiber Zugriff auf die Daten.
- **Bestehende Identitäten:** Hub lässt sich über Keycloak mit **Entra ID** (sowie Active Directory oder Okta) verbinden. Mitarbeitende melden sich mit ihren vorhandenen Konten an, und bestehende On- und Offboarding-Prozesse bleiben erhalten.
- **Zugriff sofort entziehen:** Verlässt jemand das Team oder geht ein Gerät verloren, wird der Zugriff zentral in Hub entzogen.
- **Audit-Log und Geräteverwaltung:** Sicherheitsrelevante Ereignisse werden protokolliert. Das unterstützt interne Audits und die Dokumentation von NIS-2-Maßnahmen.
- **Flexibles Hosting:** Hub ist **managed** in einem ISO/IEC-27001-zertifizierten Rechenzentrum in der EU oder **self-hosted** auf eigener Infrastruktur verfügbar. Wie alle Cryptomator-Produkte ist auch Hub **Open Source für volle Transparenz**.

<video controls preload="none" poster="https://static.cryptomator.org/blog/hub-365-quick-introduction.png" class="w-full h-auto rounded-lg shadow-lg">
  <source src="https://static.cryptomator.org/blog/hub-365-quick-introduction.mp4" type="video/mp4">
</video>

## Microsoft 365 mit und ohne Cryptomator Hub

| | Microsoft 365 allein | Microsoft 365 + Cryptomator Hub |
|---|---|---|
| Art der Verschlüsselung | Server-seitig | Client-seitig, Ende-zu-Ende |
| Wer hat die Schlüssel? | Microsoft | Das Unternehmen |
| Kann der Anbieter die Dateien lesen? | Technisch ja | Nein, nur verschlüsselte Daten |
| Datenanfragen nach dem CLOUD Act | Lesbare Daten können herausgegeben werden | Nur verschlüsselte Daten |
| Zugriffsverwaltung | Berechtigungen in Microsoft 365 | Zusätzlicher Tresorzugriff über Hub, mit Nutzer:innen und Gruppen aus Entra ID |
| Copilot und Suche | Indexieren alle Inhalte, auf die Nutzer:innen Zugriff haben | Können Tresorinhalte nicht lesen |
| Bearbeitung im Browser und Co-Authoring | ✓ | Nicht für Dateien im Tresor |
| Migrationsaufwand | – | Kein Anbieterwechsel, sensible Dateien werden in einen Tresor im bestehenden OneDrive oder SharePoint verschoben |

## Fazit

Microsoft 365 wird auch weiterhin in den meisten Unternehmen genutzt. Je kritischer die Daten sind, desto weniger sollten sich Unternehmen jedoch auf fremde Schlüssel, fremde Rechtsordnungen und fremde Versprechen verlassen. **Client-seitige Verschlüsselung gibt die Kontrolle an das Unternehmen zurück.**

Cryptomator Hub ergänzt OneDrive und SharePoint um genau diese Schicht, und zwar ohne Wechsel des Speicheranbieters, ohne geteilte Passwörter und mit den gewohnten Desktop-Apps.

## Cryptomator Hub mit Microsoft 365 testen

Wie sich Cryptomator Hub in eine bestehende Microsoft-365-Umgebung einfügt, lässt sich mit einer kostenlosen 30-Tage-Testinstanz von **Cryptomator Hub Managed** prüfen. Die Testinstanz kann online angefordert werden. Den Betrieb übernehmen wir, eine eigene Installation oder ein eigenes Hosting ist nicht erforderlich.

[**Jetzt Testinstanz anfragen**](/de/hub/managed/)
