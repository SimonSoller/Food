# Messungen an Googles Modellen

Protokoll: Jede Messung wird hier mit Datum, Uhrzeit (Berlin) und Ergebnis angehängt, auch wenn sie nichts Neues zeigt. Nichts wird nachträglich geändert.

- **Nur Erfundenes:** Texte, Stimme und Packungen sind ausgedacht. Von Messungen mit Fotos stehen hier nur Zahlen, nie was zu sehen ist.
- **Immer gleich:** `scripts/measure.js` stellt dieselben Aufgaben mit dem Auftrag der App, Denkstufe `low`, eine nach der anderen, und rechnet die Kalorien wie die App.
- **„im Rahmen“** heißt: Die Kalorien liegen im erwarteten Bereich (in Klammern), und die Besonderheit der Aufgabe stimmt, etwa höchstens 1,5 g Öl bei zwei Sprühstößen.
- **Fotofälle:** echte Mahlzeiten (`fall/…` mit `case=<Ordner>`). Fotos und Beschreibung bleiben außerhalb des Repositorys. Hier stehen nur Abweichungen in Prozent und Zählungen. Die Vergleichswerte sind aus Packungen und üblichen Mengen berechnet, nicht gewogen, wenn nichts anderes dabeisteht. „im Rahmen“ heißt hier: Kalorien höchstens 15 % daneben. Helium hat 170 s Zeit (bis zu 3 Anfragen zugleich), die anderen 60 s. „nachgeprüft“: Helium prüft wie in der App die letzte Schätzung von Flash-Lite, gezeigt wird vorher → nachher (auch Änderungen ab 15 %, die in der App offen bleiben).
- **Grenze:** Gemessen wird über einen anderen Zugang (`/openai/chat/completions`) als den der App. Die Dauer am Telefon kann abweichen.
- **Kontingent:** 20 Anfragen je Modell und Tag und Google-Projekt. Gemessen wird über ein anderes Projekt als das der App, ihr Kontingent bleibt unberührt. Neustart ist meist um 9 Uhr: Abends und am nächsten Morgen davor zählt es zusammen.

| Aufgabe | Eingabe |
|---|---|
| brot | zwei Scheiben Vollkornbrot mit Käse und ein Apfel |
| kaffee | ein Kaffee mit Milch |
| sprueher | Pfanne mit Zucchini und zwei Sprühern Öl |
| nudeln | 125 g trockene Spaghetti mit 50 g Pesto aus dem Glas und 20 g Parmesan |
| shake | Proteinshake Vanille Kirschkuchen (ein Produkt, kein Kuchen) |
| hafer | eine Schüssel Haferflocken mit Milch und einer Banane |
| ton | Computerstimme: „zwei Spiegeleier, nein, drei Spiegeleier, und eine Scheibe Toast“ |
| label1024, label1600 | gezeichnete Packung mit klein gedruckter Nährwerttabelle, 1024 oder 1600 px breit |

## Frühere Messungen
Vor diesem Protokoll, zusammengefasst. Die Messungen vom 29.12.2026 stehen in `plan.md`, Kapitel 13.

| Wann | Modell | Was | Dauer | Ergebnis |
|---|---|---|---|---|
| 31.12.2026, 7:43 | flashLite | ein Kühlschrankfoto, zweimal | 1,6 und 0,8 s | 10 und 11 Sachen, nichts erfunden |
| 31.12.2026, 7:43 | helium | dasselbe Foto | 101 s | 10 Sachen, nichts erfunden |
| 31.12.2026, 7:43 | hydrogen | dasselbe Foto, zweimal | keine Antwort in 150 s; 3,4 s | 10 Sachen, nichts erfunden |
| 31.12.2026, 7:56 | flashLite | 6 Mahlzeiten als Text, gleichzeitig | 1,2 bis 5,6 s | 5 brauchbar, 1 Fehler 503 |
| 31.12.2026, 7:56 | helium | 3 Schätzungen nachprüfen | 71 s | 2 falsche berichtigt, 1 richtige gelassen |

## Protokoll

### 31.12.2026, 13:15 Uhr
Hydrogen als schnelles Modell, verglichen mit Flash-Lite. Beide Reihen liefen gleichzeitig.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| hydrogen | brot | 31,4 s | ja | 398 kcal (350–580): Vollkornbrot 100 g; Schnittkäse 30 g; Apfel 150 g |
| hydrogen | kaffee | 60 s | nein | keine Antwort in 60 s |
| hydrogen | sprueher | 60 s | nein | keine Antwort in 60 s |
| hydrogen | nudeln | 3,9 s | ja | 758 kcal (720–800): Spaghetti, roh 125 g; Pesto 50 g; Parmesan 20 g |
| hydrogen | shake | 60 s | nein | keine Antwort in 60 s |
| hydrogen | hafer | 60 s | nein | keine Antwort in 60 s |
| hydrogen | ton | 60 s | nein | keine Antwort in 60 s |
| hydrogen | label1024 | 60 s | nein | keine Antwort in 60 s |
| hydrogen | label1600 | 60 s | nein | keine Antwort in 60 s |
| flashLite | brot | 2,4 s | ja | 466 kcal (350–580): Vollkornbrot 100 g; Käse 50 g; Apfel 150 g |
| flashLite | kaffee | 2,7 s | ja | 24 kcal (8–50): Kaffee, schwarz 200 g; Milch, 1,5% Fett 50 g |
| flashLite | sprueher | 1,5 s | ja | 75 kcal (25–100): Zucchini, roh 300 g; Pflanzenöl 1 g |
| flashLite | nudeln | 2,4 s | ja | 736 kcal (720–800): Spaghetti, roh 125 g; Pesto aus dem Glas 50 g; Parmesan 20 g |
| flashLite | shake | 1,1 s | ja | 111 kcal (90–280): Proteinpulver, Vanille Kirschkuchen 30 g; Wasser 300 g |
| flashLite | hafer | 0,7 s | nein | Fehler 503 |
| flashLite | ton | 2,3 s | nein | 298 kcal (270–520): Ei 110 g; Toastbrot 25 g; Butter 10 g |
| flashLite | label1024 | 1,2 s | ja | 4 von 4 Werten richtig |
| flashLite | label1600 | 1,9 s | ja | 4 von 4 Werten richtig |

### 31.12.2026, 14:32 Uhr
Fotofall A mit fünf Eingaben. Alle Modelle gleichzeitig. „alles“ ist Foto, zwei Packungen und Text. Ein Vergleichswert kam erst danach dazu (dritte Packung), bewertet sind die gespeicherten Antworten.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | Fall A, foto | 2,1 s | nein | Kalorien −46 %, Eiweiß −55 %, 3 von 6 Zutaten, 1 zu viel, Mengen im Mittel 20 % daneben |
| flashLite | Fall A, text | 1,5 s | ja | Kalorien −13 %, Eiweiß −43 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 1,9 s | ja | Kalorien −11 %, Eiweiß −24 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+packung | 2,4 s | nein | Kalorien −25 %, Eiweiß −16 %, 4 von 6 Zutaten, 0 zu viel, Mengen im Mittel 13 % daneben, Packungswerte 8 von 8 |
| flashLite | Fall A, alles | 1,6 s | ja | Kalorien −7 %, Eiweiß +4 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 11 % daneben, Packungswerte 8 von 8 |
| flashLite | Fall A, foto | 1,5 s | nein | Kalorien −46 %, Eiweiß −55 %, 3 von 6 Zutaten, 1 zu viel, Mengen im Mittel 20 % daneben |
| flashLite | Fall A, text | 1,6 s | ja | Kalorien +3 %, Eiweiß −43 %, 6 von 6 Zutaten, 1 zu viel, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 1,6 s | ja | Kalorien −14 %, Eiweiß −24 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+packung | 2,1 s | nein | Kalorien −25 %, Eiweiß −16 %, 4 von 6 Zutaten, 0 zu viel, Mengen im Mittel 13 % daneben, Packungswerte 8 von 8 |
| flashLite | Fall A, alles | 2,1 s | ja | Kalorien −7 %, Eiweiß +4 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 11 % daneben, Packungswerte 8 von 8 |
| hydrogen | Fall A, foto | 13,3 s | nein | Kalorien −52 %, Eiweiß −77 %, 3 von 6 Zutaten, 0 zu viel, Mengen im Mittel 7 % daneben |
| hydrogen | Fall A, text | 4,4 s | ja | Kalorien −1 %, Eiweiß −14 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 22 % daneben |
| hydrogen | Fall A, foto+text | 5,3 s | ja | Kalorien +2 %, Eiweiß −9 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 9 % daneben |
| hydrogen | Fall A, foto+packung | 6,5 s | ja | Kalorien −10 %, Eiweiß −13 %, 4 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 11 % daneben, Packungswerte 8 von 8 |
| hydrogen | Fall A, alles | 8,1 s | ja | Kalorien +10 %, Eiweiß +8 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 13 % daneben, Packungswerte 8 von 8 |
| helium | Fall A, foto | 24,3 s | nein | Kalorien −29 %, Eiweiß −52 %, 3 von 6 Zutaten, 1 zu viel, Mengen im Mittel 8 % daneben |
| helium | Fall A, text | 43,2 s | ja | Kalorien +9 %, Eiweiß −9 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |
| helium | Fall A, foto+packung | 85,2 s | ja | Kalorien −4 %, Eiweiß −12 %, 4 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 3 % daneben, Packungswerte 8 von 8 |
| helium | Fall A, alles | 75,5 s | nein | Fehler 503 |
| helium | Fall A, foto+text | 149,4 s | ja | Kalorien −3 %, Eiweiß −10 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 16 % daneben |

### 31.12.2026, 14:35 Uhr
Fotofall A mit allen drei Packungen und Text, dazu „alles“ noch einmal für Helium.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | Fall A, alle Packungen | 2,7 s | ja | Kalorien −14 %, Eiweiß −11 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 6 % daneben, Packungswerte 12 von 12 |
| hydrogen | Fall A, alle Packungen | 6,9 s | ja | Kalorien +10 %, Eiweiß +3 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 1 % daneben, Packungswerte 12 von 12 |
| helium | Fall A, alles | 40,2 s | ja | Kalorien +2 %, Eiweiß +8 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 1 % daneben, Packungswerte 8 von 8 |
| helium | Fall A, alle Packungen | 139,4 s | ja | Kalorien +1 %, Eiweiß +3 %, 6 von 6 Zutaten, 0 zu viel, Mengen im Mittel 1 % daneben, Packungswerte 12 von 12 |

### 31.12.2026, 14:38 Uhr
Fotofall A: Helium prüft die neueste Schätzung von Flash-Lite nach, je Eingabe eine Anfrage.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| helium | Fall A, foto, nachgeprüft | 9,9 s | nein | Fehler 503 |
| helium | Fall A, text, nachgeprüft | 68,4 s | ja | nichts geändert |
| helium | Fall A, foto+text, nachgeprüft | 104,5 s | ja | nichts geändert |
| helium | Fall A, foto+packung, nachgeprüft | 3,3 s | nein | Fehler 503 |
| helium | Fall A, alles, nachgeprüft | 16,1 s | nein | Fehler 503 |
| helium | Fall A, alle Packungen, nachgeprüft | 71,3 s | ja | nichts geändert |

### 31.12.2026, 14:41 Uhr
Fotofall A: Nachprüfen noch einmal für die drei Eingaben, bei denen Helium eben überlastet war.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| helium | Fall A, foto, nachgeprüft | 14,7 s | nein | Fehler 503 |
| helium | Fall A, foto+packung, nachgeprüft | 120 s | nein | Kalorien −25 % → −16 %, Eiweiß −16 % → −12 %, 4 → 4 von 6 Zutaten, 0 → 0 zu viel, Mengen im Mittel 13 % → 3 % daneben, Packungswerte 8 → 8 von 8 |
| helium | Fall A, alles, nachgeprüft | 47,8 s | ja | nichts geändert |

### 31.12.2026, 14:55 Uhr
Fotofall A mit den Anweisungen von Version 13 (Gewicht von der Packung, ein Sprühstoß Bratfett). Flash-Lite war für diesen Tag verbraucht.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| helium | Fall A, alles, nachgeprüft | 116,7 s | ja | Kalorien −7 % → +2 %, Eiweiß +4 % → +8 %, 6 → 6 von 6 Zutaten, 0 → 0 zu viel, Öl dazu nein → ja, Mengen im Mittel 11 % → 1 % daneben, Packungswerte 8 → 8 von 8 |
| helium | Fall A, alle Packungen, nachgeprüft | 95,2 s | ja | Kalorien −14 % → −5 %, Eiweiß −11 % → −7 %, 6 → 6 von 6 Zutaten, 0 → 0 zu viel, Öl dazu nein → ja, Mengen im Mittel 6 % → 1 % daneben, Packungswerte 12 → 12 von 12 |
| helium | Fall A, foto+packung, nachgeprüft | 20,3 s | nein | Fehler 503 |
| hydrogen | Fall A, foto+packung | 60 s | nein | keine Antwort in 60 s |
| hydrogen | Fall A, alles | 60 s | nein | keine Antwort in 60 s |

### 01.01.2027, 08:50 Uhr
Morgens vor dem Neustart, Vergleich mit 31.12. 13:15

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| hydrogen | brot | 8,2 s | ja | 466 kcal (350–580): Vollkornbrot 100 g; Käse 50 g; Apfel 150 g |
| hydrogen | nudeln | 10,6 s | ja | 758 kcal (720–800): Spaghetti, roh 125 g; Pesto 50 g; Parmesan 20 g |
| hydrogen | ton | 17,3 s | ja | 307 kcal (270–520): Ei 165 g; Pflanzenöl 0,5 g; Toastbrot 25 g |

### 01.01.2027, 09:03 Uhr
Flash-Lite mit den Anweisungen von Version 13, Vergleich mit 31.12. 13:15 und 14:32

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | brot | 1,2 s | ja | 466 kcal (350–580): Vollkornbrot, Scheibe 100 g; Käse, Schnittkäse 50 g; Apfel 150 g |
| flashLite | sprueher | 0,8 s | ja | 64 kcal (25–100): Zucchini, roh 250 g; Pflanzenöl 1 g |
| flashLite | shake | 0,7 s | ja | 114 kcal (90–280): Proteinpulver, Vanille Kirschkuchen 30 g; Wasser 300 g |
| flashLite | ton | 1,3 s | ja | 427 kcal (270–520): Ei, Spiegelei 165 g; Toastbrot, Weizen 30 g; Pflanzenöl 0,5 g |
| flashLite | Fall A, text | 1,4 s | ja | Kalorien +6 %, Eiweiß +2 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |
| flashLite | Fall A, foto+text | 2,1 s | ja | Kalorien +9 %, Eiweiß −21 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+packung | 2,2 s | ja | Kalorien −11 %, Eiweiß −22 %, 4 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 11 % daneben, Packungswerte 8 von 8 |
| flashLite | Fall A, alles | 2 s | ja | Kalorien −6 %, Eiweiß +4 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 11 % daneben, Packungswerte 8 von 8 |
| flashLite | Fall A, alle Packungen | 2,5 s | ja | Kalorien −14 %, Eiweiß −11 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 10 % daneben, Packungswerte 12 von 12 |

### 01.01.2027, 11:28 Uhr
Foto + Text viermal: Wie oft stehen 10 g Öl statt eines Sprühstoßes da?

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | Fall A, foto+text | 3,6 s | ja | Kalorien −7 %, Eiweiß −21 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 2,9 s | ja | Kalorien +6 %, Eiweiß +2 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |
| flashLite | Fall A, foto+text | 3,8 s | ja | Kalorien +6 %, Eiweiß −21 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 3,2 s | nein | Kalorien +22 %, Eiweiß +2 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |

### 01.01.2027, 11:32 Uhr
Version 14: angenommenes Bratöl stellt die App als einen Sprühstoß sicher.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | Fall A, foto+text | 2,5 s | ja | Kalorien −7 %, Eiweiß −21 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 1,8 s | ja | Kalorien −7 %, Eiweiß −21 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 16 % daneben |
| flashLite | Fall A, foto+text | 3,2 s | ja | Kalorien +7 %, Eiweiß +2 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |
| flashLite | Fall A, text | 3,6 s | ja | Kalorien +1 %, Eiweiß −18 %, 6 von 6 Zutaten, 0 zu viel, dazu Öl, Mengen im Mittel 23 % daneben |
| flashLite | sprueher | 1 s | ja | 64 kcal (25–100): Zucchini, roh 250 g; Pflanzenöl 1 g |

### 01.01.2027, 14:39 Uhr
Fotofall B: ein Gericht mit Foto und nur dem Namen. Wird die Menge am Bild geschätzt? Der Vergleichswert ist selbst nur vom Foto geschätzt.

| Modell | Aufgabe | Dauer | im Rahmen | Ergebnis |
|---|---|---|---|---|
| flashLite | Fall B, foto+text | 4,3 s | ja | Kalorien +0 %, Eiweiß −7 %, 1 von 1 Zutaten, 0 zu viel, Mengen im Mittel 8 % daneben |
| flashLite | Fall B, foto | 0,9 s | ja | Kalorien +0 %, Eiweiß −7 %, 1 von 1 Zutaten, 0 zu viel, Mengen im Mittel 8 % daneben |

### 01.01.2027, 14:30 Uhr
Portionsgröße am Bild schätzen: Ist das verlässlich? 15 Bilder aus der öffentlichen Sammlung „Nutrition5k“ (Google Research, CC BY 4.0) mit gewogenem Essen: Pizza, Rührei, Ofenkartoffeln, Hähnchen, Caesar Salad, je wenig, mittel und viel (34 bis 277 g). Gesendet werden Bild und Name, dazu eine Probeanweisung: Gramm am Bild schätzen, Teller, Gabel und Glas als Maßstab.

| Modell | beantwortet | Abweichung, mittlerer Wert | bis 25 % daneben | bis 35 % daneben | größte |
|---|---|---|---|---|---|
| helium, Probeanweisung | 15 von 15 (4 bis 100 s) | 18 % | 10 von 15 | 13 von 15 | 76 % |
| hydrogen, Probeanweisung | 0 von 11 (10-mal keine Antwort in 60 s, 1-mal 503) | | | | |
| zum Vergleich: immer die übliche Portion der Tabelle (ohne Caesar Salad) | | 100 % | 2 von 12 | 2 von 12 | 754 % |

- Große Mengen schätzt Helium eher zu klein (4 von 5 um 7 bis 55 % zu wenig).
- Bei sichtbaren Stücken verwirft die App die Schätzung und nimmt das Stückgewicht der Tabelle: aus 100 g (gewogen 90 g) wurden 700 g. Mit der heutigen Anweisung ebenso: aus 40 g (gewogen 41 g) wurden 350 g.
- Helium mit der heutigen Anweisung: nur 1 von 4 beantwortet, kein Vergleich möglich. Flash-Lite: noch nicht gemessen.
- Grenzen: Aufnahmen genau von oben, ohne Besteck, wenige Speisen, je Bild eine Anfrage.

### 02.01.2027, 09:04 Uhr
Portionsgröße am Bild mit Flash-Lite, gleiche Bilder und Probeanweisung wie am 01.01. um 14:30, 10 der 15 Bilder (die kleinen und die großen).

| Modell | beantwortet | Abweichung, mittlerer Wert | bis 25 % daneben | bis 35 % daneben | größte |
|---|---|---|---|---|---|
| flashLite | 8 von 10 in 1 bis 4 s (2-mal 503) | 31 % | 3 von 8 | 6 von 8 | 130 % |
| helium, dieselben 8 Bilder (vom 01.01.) | | 25 % | 4 von 8 | 6 von 8 | 76 % |

- Pizza, Rührei, Kartoffeln und Hähnchen liegt Flash-Lite 4 bis 33 % daneben und trennt klein und groß gut. Blattsalat schätzt es viel zu schwer (+46 und +130 %); Helium liegt dort bei +10 und −27 %.
- Am Bild geschätzte Mengen nennt Flash-Lite oft trotzdem „angenommen“ (`assumed`).
