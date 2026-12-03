---
title: "Update zum Post-Quanten-Fahrplan"
slug: post-quantum-roadmap-update
date: 2026-12-03
tags: [cryptomator, encryption]

summary: "Wir warten nicht länger auf die finalen RFCs, bevor wir Post-Quanten-Kryptografie in Cryptomator Hub bringen. Was sich seit unserem Fahrplan vom Juli 2025 geändert hat und wie es weitergeht."

ogimage:
  relsrc: /img/blog/cryptobot-xwing-bg.png
  width: 1480
  height: 832
---

Cryptomator ist bereits quantensicher, weil es ausschließlich symmetrische Verschlüsselung mit AES-256 verwendet. Für **Cryptomator Hub** gibt [unser Fahrplan zur Post-Quanten-Kryptografie](/de/blog/2025/07/24/post-quantum-roadmap/) vom Juli 2025 die Richtung vor: Der Schlüsselaustausch wird auf **X-Wing** und **HPKE** umgestellt, und ein neues Tresorformat bringt Schlüsselrotation und Cipher Agility. Dieses Tresorformat ist inzwischen final und bereits in die meisten unserer Bibliotheken und Projekte integriert.

Ein Punkt des Fahrplans ändert sich jetzt: Mit der Umstellung des Schlüsselaustauschs wollten wir erst beginnen, wenn die zugrunde liegenden Standards final sind. **Darauf warten wir nicht länger.** Dieser Beitrag erklärt, warum, und wie es weitergeht.

## Was sich geändert hat

Aktuelle Fortschritte bei KI haben die Lage verändert. KI-Unternehmen haben Erkenntnisse mit US-Behörden geteilt, die die Sicherheit einiger heute eingesetzter kryptografischer Verfahren betreffen. Details zu diesen Erkenntnissen sind nicht veröffentlicht. So oder so hängt das Risiko für etablierte Kryptografie nicht mehr allein von Quantencomputern ab.

Derzeit gibt es **keine unmittelbare und großflächige Bedrohung** für die im Alltag eingesetzte Kryptografie, auch nicht für die Verfahren, die wir einsetzen. Die bisher angenommenen Zeitpläne müssen aber möglicherweise deutlich verkürzt werden, falls KI weitere große Fortschritte macht. Sicherheitsbehörden wie die [NSA](https://www.nsa.gov/Press-Room/Press-Releases-Statements/Press-Release-View/Article/4662430/nsa-advises-immediate-transition-to-post-quantum-cryptography-to-protect-nation/) und das [BSI](https://www.bsi.bund.de/DE/Service-Navi/Presse/Pressemitteilungen/Presse2026/261203_Umstieg_quantensichere_Kryptografie.html) empfehlen deshalb einen zügigen Umstieg auf Post-Quanten-Kryptografie.

Unser Fazit: Es gibt keinen Grund zur Aufregung, und es gibt keinen guten Grund mehr, zu warten. Wie wir zu diesem Schluss kommen und was er für unseren Fahrplan bedeutet, erläutern wir in den folgenden Abschnitten.

## Was wir ändern

Der ursprüngliche Fahrplan hat die Bausteine für Cryptomator Hub benannt: **X-Wing**, ein Hybrid, der den Post-Quanten-Algorithmus ML-KEM mit einem traditionellen Verfahren kombiniert, eingesetzt über **HPKE** innerhalb von **JWE**. In Schritt 3 des Fahrplans stand, dass wir mit der Migration beginnen möchten, „sobald die Standards final veröffentlicht sind“.

Die beteiligten Spezifikationen sind weiterhin IETF-Drafts. **Wir warten nicht länger darauf, dass daraus finale RFCs werden.** Stattdessen setzen wir auf Basis der aktuellen Drafts von X-Wing und der JOSE-HPKE-Spezifikation um.

Dafür gibt es zwei Gründe:

- **Die Drafts sind stabil.** Schon 2025 haben uns die Autoren von X-Wing gesagt, dass keine Änderungen geplant oder zu erwarten sind. Wir rechnen nicht damit, dass sich bis zur finalen Veröffentlichung noch etwas Wesentliches ändert.
- **Die Abwägung hat sich verschoben.** Mit den neuen Einschätzungen wiegt es schwerer, Cryptomator Hub früher mit Post-Quanten-Kryptografie abzusichern, als das verbleibende Risiko einer späten Änderung an einem Draft.

Die Grundsätze des ursprünglichen Fahrplans bleiben bestehen. Wir bauen weiterhin auf **öffentlich spezifizierte, von Fachleuten geprüfte Algorithmen** und entwerfen keine eigene Kryptografie. Und wir setzen weiterhin auf einen **PQ/T-Hybrid** aus Post-Quanten- und traditionellem Verfahren, damit das Ergebnis selbst dann nicht schwächer ist als die heutige Verschlüsselung, wenn in einem der neuen Algorithmen eine Schwachstelle gefunden würde.

## Wie es weitergeht

- **Eine Post-Quanten-Beta.** Der nächste Schritt ist eine Beta mit Post-Quanten-Kryptografie. Sie betrifft zunächst nur **neu erstellte Tresore**.
- **Eine Migrationsstrategie für Bestandsdaten.** Parallel arbeiten wir daran, wie bestehende Tresore migriert werden. Die Details stellen wir in einem eigenen Beitrag vor.

## Wo wir heute stehen

### Unified Vault Format

Der Fahrplan hat auch ein neues Tresorformat angekündigt, das gemeinsam mit den Entwicklern von Cyberduck, gocryptfs und rclone entstanden ist. Dieses [Unified Vault Format](https://github.com/encryption-alliance/unified-vault-format) ist die Grundlage für Schlüsselrotation und für Cipher Agility, also die Fähigkeit, Algorithmen bei Bedarf auszutauschen.

**Der Standard ist inzwischen final.** Er ist bereits in die meisten unserer Bibliotheken und Projekte integriert, und in die übrigen integrieren wir ihn gerade.

### Cryptomator

Hier ändert sich nichts: **Cryptomator ist bereits quantensicher.** Es verwendet ausschließlich symmetrische Verschlüsselung mit AES-256, und ein Schlüsselraum dieser Größe hält auch Angriffen mit Quantencomputern stand.

### Cryptomator Hub

Cryptomator Hub nutzt asymmetrische Kryptografie für den Austausch von Schlüsseln. Das ist der Teil, der wie oben beschrieben umgestellt wird. Für Nutzer und Administratoren von Hub besteht derzeit **kein Handlungsbedarf**. Die Beta und den Migrationspfad kündigen wir hier im Blog an.

👉 Die Hintergründe dazu, wie Quantencomputer Verschlüsselungen schwächen und warum die Wahl auf X-Wing und HPKE gefallen ist, stehen im ursprünglichen Beitrag: [Unser Fahrplan zur Post-Quanten-Kryptografie](/de/blog/2025/07/24/post-quantum-roadmap/)
