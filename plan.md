# Food: Plan

Stand 30.12.2026. Kapitel 1 bis 7 beschreiben, was du siehst. Ab Kapitel 8 steht vor allem, was der Coding-Agent braucht. Für dich ist nichts mehr offen; was vor dem Bauen noch zu prüfen ist, steht in Kapitel 14. Dieser Plan wird öffentlich und enthält deshalb nichts Persönliches; alle Beispiele sind erfunden.

**Coding-Agent:** Dieser Plan ist alles, was du hast. Lies ihn ganz und beginne dann mit Kapitel 15.

## Oberste Regel: Nichts Persönliches auf GitHub
**Diese Regel geht jeder anderen Regel in diesem Plan vor.**

- **Nie auf GitHub:** Mahlzeiten, Fotos, Tonaufnahmen, Essensprofil, Gewicht, Ziele, Unverträglichkeiten, Sicherungen, der Google-Schlüssel, Namen und E-Mail-Adressen. Das gilt für Dateien, Tests, Beispiele, Commit-Texte, Pull Requests, Issues und Bildschirmfotos.
- **Dort liegt nur:** Code, Symbole, Nährwerttabelle, allgemeine Startgerichte, erfundene Testdaten, Projektanleitungen (`CLAUDE.md`), dieser Plan. Sichtbar bleibt der GitHub-Benutzername.
- **Die App selbst kann nichts dorthin schicken:** Die CSP erlaubt Verbindungen nur zur eigenen Adresse (dort lädt die App nur sich selbst) und zu Google.
- **Auch keine Links zu Unterhaltungen mit der KI** in Commit-Texten, Pull Requests und Issues.
- **Was einmal hochgeladen war, gilt als öffentlich**, auch nach dem Löschen (Verlauf, Kopien). Deshalb wird **vor** dem Hochladen geprüft, nicht danach. Im Zweifel nicht hochladen, sondern fragen.
- **Startgerichte** sind allgemein und werden nie aus deinem Profil oder Verlauf abgeleitet.
- **Testfotos** aus Stufe 0 liegen außerhalb des Repositorys. In den Plan kommen nur zusammengefasste Zahlen, keine Beschreibung der Fotos.

Wie das technisch abgesichert wird, steht in Kapitel 11.

## 1. Worum es geht
- Eine Web-App zum Installieren auf dem Startbildschirm, nur für dich. iPhone zuerst, Android soll auch gehen.
- Sie beantwortet „Was esse ich heute?“ und macht das Eintragen fast mühelos.
- Drei Dinge greifen ineinander: **Eintragen** (Foto, Text, Sprache), **Vorschläge** (aus Kühlschrank und Geschmack), **Vorkochen** (einmal kochen, 2 bis 3 Tage essen).
- Wichtigstes Ziel: Sie fühlt sich schnell an. Du wartest nie auf ein großes Modell.
- Alles kostenlos: kostenloses Kontingent von Google, dein eigener Schlüssel.
- **Nicht dabei:** eigener Server, Konto, Weitergabe an andere, Einfrieren, Apple Health, Push-Erinnerungen.
- Zu zweit im Haushalt: Eine Woche wird außerhalb der App geplant und als Datei geladen (Kapitel 7a). Daraus kommen die Mahlzeiten, die Rezepte und die Einkaufsliste.

## 2. Ein Tag mit der App
1. 7:30 Du öffnest die App. Das Ergebnis der Prüfung von gestern steht da: „Abendessen: 640 → 790 kcal, mehr Öl angenommen. Rückgängig“.
2. Frühstück: Du tippst oder diktierst „Quark, Banane, Haferflocken“. Es steht sofort in der Liste, kurz danach mit kcal und Eiweiß.
3. Mittag: Oben steht „Chili, noch 2 Portionen“. Ein Tipp auf „Gegessen“, fertig.
4. Nachmittag: Ein Keks. Du nimmst „nochmal wie …“.
5. 18:00 Du fotografierst den offenen Kühlschrank. Die Zutaten erscheinen als Knöpfe. Du tippst Falsches weg und markierst „Hackfleisch muss weg“.
6. Sofort kommen drei Vorschläge: zwei bekannte, ein neues.
7. „Koche ich“ zeigt Zutaten mit Gramm und kurze Schritte. „Vorkochen“ mit 3 Portionen rechnet die Mengen hoch.
8. „Gegessen“ trägt deine Portion ein. Die anderen zwei liegen im Vorrat.
9. Kurz nach jedem Eintrag lässt die App Fotos und grobe Angaben im Hintergrund genauer prüfen. Das Ergebnis liegt beim nächsten Öffnen bereit.
Eine Web-App arbeitet nur, solange sie offen ist. Google rechnet die Prüfung weiter, abholen kann die App sie erst beim nächsten Öffnen.

## 3. Bildschirme
| Tab | Was dort steht |
|---|---|
| **Heute** | Ganz oben „Update verfügbar“, wenn eine neue Version bereitliegt, dann das Vorgekochte. Darunter gegessen / Ziel für kcal und Eiweiß und dein Gewicht, antippen zum Ändern. Dann „Geplant“ aus dem Wochenplan (Kapitel 7a). Die Mahlzeiten des Tages. Eingabe: Textfeld, Kamera, „Sprechen“, Favoriten, „nochmal wie …“, von Hand. |
| **Essen** | Oben die Wahl „Vorschläge“, „Woche“, „Einkauf“ (wird auf dem Gerät gemerkt). Vorschläge: Kühlschrankfoto oder Textfeld. Zutaten als Knöpfe. Drei Gerichte. Suche „zum Vorkochen“. Woche und Einkauf: Kapitel 7a. |
| **Verlauf** | Tage mit ihren Mahlzeiten, Wochendurchschnitt groß, der einzelne Tag klein. |
| **Auswertung** | Gewicht, Kalorien, Bedarf, Nährwerte, „Wann du isst“ (unten). |
| **Mehr** | Die Einstellungen: KI an/aus und Schlüssel (klappt zu, sobald der Schlüssel geprüft ist; dann nur noch die Anfragen von heute), Tagesziel und „Mein Ziel“, Essensprofil, Vorräte, meine Gerichte, Darstellung, Sicherung, „Für KI teilen“, heute verbrauchte Anfragen. |

Ton der App: kein Rot, keine Strafe beim Überschreiten, keine Serien, neutrale Sprache. Ein Hinweis sagt, dass alle Werte Schätzungen sind.

### Bewegung
- Höchstens eine Viertelsekunde, ruhig, ohne Federn. Nur das kurze Leuchten eines neuen Eintrags dauert knapp eine Sekunde. Mit „Bewegung reduzieren“ bewegt sich nichts.
- Ein Tipp zählt sofort. Die Bewegung zeigt nur, was schon passiert ist, und hält nichts auf.
- Kommt oder geht etwas auf der Seite, gleitet der Rest an seinen neuen Platz. Beim Tippen bleibt alles stehen.
- Ein neuer Eintrag kommt ins Bild und leuchtet kurz auf. Die Tastatur geht dafür zu.
- Fenster schließen dort, wo sie stehen. Die Knöpfe bleiben beim Tippen am selben Platz, und ein Fehler steht direkt über ihnen.
- Hinweise wie „Rückgängig“ liegen immer obenauf, auch über einem offenen Fenster. In den ersten 0,35 s zählt ein Tipp darauf nicht: Er galt dem, was vorher dort war.

## 4. Eintragen und Rechnen
- **Nur „Eintragen“ schickt ab.** Fotos (höchstens 6), eine Aufnahme und Text sammeln sich im Eingabefeld, in beliebiger Reihenfolge, und werden zusammen eine Mahlzeit. Jedes Teil hat ein ✕. Die Eingabetaste schließt nur die Tastatur. Fotos und Aufnahme bleiben mit ihrem Text auch dann, wenn das Telefon die App schließt, höchstens 7 Tage.
- **Sofort sichtbar:** Die Mahlzeit steht gleich in der Liste („wird geschätzt …“). Bei Text kommt der Wert nach etwa 2 s. Fotos sind noch nicht gemessen.
- **Danach antippen:** Zutaten und Gramm ändern, Portion ½ / 1 / 1½ / 2 oder in Schritten von ⅛ (⅛ bis 4). Unsichere Annahmen stehen dabei („2 Brötchen, 40 g Käse angenommen“).
- **Ohne Netz oder bei Überlastung** bleibt die Mahlzeit stehen und wird später geschätzt. Von Hand eintragen geht immer.
- **Ganz ohne KI:** Favoriten, „nochmal wie …“, Vorgekochtes und **einfache Einträge**: „2 Eier“, „250 g Magerquark, 2 Scheiben Mischbrot und eine Banane“. Auch „Magerquark 250 g“. Das geht nur, wenn die App jeden Teil sicher versteht und ein Gewicht dafür kennt. Sonst fragt sie die KI.
- **Übliche Menge:** Nennt der Text ein Lebensmittel ohne Menge („Magerquark“) und wurde die Menge nur angenommen, nimmt die App, was du sonst davon hast, und schreibt „320 g Magerquark, wie sonst“. Gezählt werden die letzten 10 Mengen desselben Lebensmittels (eigenes, sonst derselbe Eintrag der Tabelle; roh und gekocht sind zwei) aus 90 Tagen, die du genannt, getippt oder geändert hast, oder die im Bild zu sehen waren; bei älteren Mahlzeiten nur von Hand Eingetragenes und getippte Zahlen. Es braucht mindestens 3, und zwei Drittel liegen höchstens 30 % um ihren Median. Angenommene zählen nie. Zutaten eines Gerichts, die du nicht nennst, bleiben. Die Nachprüfung ändert „wie sonst“ nicht.
- **Ähnliche Einträge** werden wie derselbe wiedererkannt: dieselben Teile (getrennt durch „und“, „mit“, „plus“, „dazu“, Komma) mit denselben Mengen in anderer Reihenfolge, „ein Kaffee“ wie „Kaffee“. Nicht bei „ohne“, „kein“, „oder“ oder einer Menge, die allein steht. Der wortgleiche Eintrag geht vor.
- **Sprache:** Knopf „Sprechen“ neben „Foto“, auch beim Kühlschrank. Antippen, reden, „Fertig“, dann liegt die Aufnahme im Eingabefeld (beim Kühlschrank geht sie gleich ab); nach 60 s hört die Aufnahme von selbst auf. Die App wandelt sie in WAV um (16 kHz, mono), weil Google dieses Format sicher annimmt. Mit der Schätzung kommt zurück, was verstanden wurde. Das steht danach als Text in der Mahlzeit, und die Aufnahme wird sofort gelöscht.
- Berichte nennen wiederholte Nachfragen nach dem Mikrofon und Ausfälle in Apps vom Startbildschirm. Klappt es am iPhone nicht, bleibt die Diktiertaste der Tastatur.
- **Fotos:** über die Kamera-Auswahl des Telefons, ohne Dauererlaubnis. Vor dem Senden auf etwa 1.024 px verkleinert und neu gespeichert, damit Ort und andere Angaben nicht mitgehen. Keine Personen fotografieren. Ein Tipp auf ein Foto, im Eingabefeld oder in der Mahlzeit, zeigt es bildschirmfüllend zum Hineinzoomen (zwei Finger, Doppeltipp).
- **Packungen:** Mehrere Nährwerttabellen fotografieren und die Mengen dazu schreiben oder sagen („Skyr 200 g, Müsli 50 g“). Jedes Produkt wird eine Zutat, mit den Werten von der Packung. Mit der echten KI ausprobiert (30.12.2026, drei gezeichnete Packungen in einer Anfrage, ein Durchlauf): alle Werte und Mengen richtig, 8 s.
- **Barcode:** später. Bis dahin fotografierst du die Nährwerttabelle der Packung, einmalig auch für „Meine Lebensmittel“.
- **Text korrigieren:** „Verstanden: …“ oder „Eingegeben: …“ lässt sich in der Mahlzeit ändern. Die App schätzt dann neu (eine Anfrage) oder nimmt eine frühere Angabe mit demselben Text. Die alten Werte bleiben, bis die neuen da sind.
- **Kleines Süßes und Gebäck:** „ein“ meint ein Stück, nicht die Packung. Die Anleitung nennt dafür Richtwerte. In einem Versuch mit 8 erfundenen Beispielen kamen stimmige Gewichte heraus.
- **Googeln lassen geht nicht:** Die Google-Suche gibt es bei unseren Modellen nur in der bezahlten Stufe, und Suchergebnisse dürfen nicht ausgewertet werden (nachgelesen am 30.12.2026).
- **Marke, Sorte und Geschmack** gehören zum Produkt und sind keine eigene Zutat, auch wenn das Wort selbst ein Lebensmittel ist. „Mit …“ ist eine eigene Zutat. Das gilt auch für die Nachprüfung. Gemessen am 31.12.2026 mit erfundenen Beispielen: drei von drei Einträgen richtig aufgeteilt, und die Nachprüfung berichtigte zwei von zwei falsch aufgeteilten und ließ den richtigen stehen (je ein Durchlauf).

### Die KI rechnet nicht
Sie liefert nur Zutaten, Menge und Werte pro 100 g. **Die App rechnet die Summe selbst.** Grund: Addieren ist etwas genauer und vor allem nachvollziehbar. Bei Mahlzeiten ist der Unterschied klein, bei Gerichten größer: Im Test wich die genannte Summe bis zu 25 % von den eigenen Zutaten ab. Eine Bolognese mit 300 g Hackfleisch bekam 660 kcal statt gut 1.100.

Welches Gewicht gilt:
1. dein eigenes für diese Einheit („Meine Lebensmittel“),
2. genannte Gramm,
3. die Gramm, die die KI am Bild des Essens geschätzt hat (`seen`, siehe unten),
4. das übliche Gewicht aus der Nährwerttabelle, mal Anzahl. Fehlt die Einheit dort, nimmt die App eine verwandte (ein „Stück“ von etwas in Scheiben ist eine Scheibe, `weightOf()` in `units.js`). Weicht so ein verwandtes Gewicht um mehr als das 2,5-Fache von der Schätzung ab, gilt die Schätzung ohne Einheit („1 Schüssel“ Milch im Kaffee sind 50 g, keine Portion von 250 g),
5. die Gramm, die die KI schätzt.

Dafür nennt die KI je Zutat Anzahl und Einheit („2“, „Scheibe“). Grund: Sie erkennt gut, was es ist, schätzt aber Gewichte kleiner Dinge oft viel zu hoch.

**Portionsgröße vom Bild:** Ist das Essen im Bild und keine Menge genannt, schätzt die KI die Gramm am Bild (Fläche mal Höhe mal Dichte, mit Teller, Gabel oder Glas als Maßstab) statt eine übliche Portion zu nehmen. Solche Zutaten nennt sie `seen`. Sie gelten nicht als angenommen (also kein „wie sonst“). Bei Stücken bleiben Anzahl und Einheit, die Gramm der KI gelten statt der Tabelle, und eine andere Anzahl rechnet mit diesem Gewicht je Stück. Vorrang haben dein eigenes Gewicht, das Gewicht von der Packung und der Sprühstoß; ein unmögliches Gewicht zählt nicht. Gemerkt wird daraus nichts.

**Gewicht von der Packung:** Steht auf einer fotografierten Packung, was eine Portion oder ein Stück wiegt (auch Inhalt durch Stückzahl), meldet die KI das (`weighed`). Dann gilt dieses Gewicht statt der Tabelle. Dein eigenes Gewicht, „wie sonst“ und was du von Hand geändert hast, gehen vor. Ein bloß anderes Schätzen ändert nichts.

**Bratfett**, das weder genannt noch klar zu sehen ist, zählt nur bei Gebratenem aus der Pfanne, als ein Sprühstoß Pflanzenöl. Die KI nennt es dafür „Bratöl“, und die App setzt selbst 1 Sprühstoß ein, auch nach der Prüfung. Nennst du selbst ein Fett oder Öl, oder kommt das Essen aus Restaurant, Imbiss, Kantine oder Lieferung oder ist frittiert, bleibt die Menge der KI. Die Prüfung macht daraus nicht mehr ohne Anhalt.

**Sprühstoß** ist eine eigene Einheit für Öl aus dem Sprüher: In der Tabelle wiegt er bei Speiseölen 0,5 g; dein Sprüher kann anders sein, trag sein Gewicht unter „Meine Lebensmittel“ ein. Ohne Anzahl nimmt die KI 2 Stöße.

Welcher Wert pro 100 g gilt:
1. deiner unter „Meine Lebensmittel“,
2. der von der Packung, die für diese Mahlzeit fotografiert wurde (`label`),
3. deine letzte Korrektur in einer Mahlzeit,
4. die Nährwerttabelle in der App,
5. der Wert der KI, wenn er plausibel ist: 0 bis 900 kcal, Eiweiß höchstens 100 g, und Eiweiß × 4 nicht mehr als die Kalorien (kleine Rundung erlaubt). Sonst „unsicher“.

**Passen die Kalorien zu den Nährstoffen?** 4 × Eiweiß + 4 × Kohlenhydrate + 9 × Fett, bei Werten der KI und von Packungen. Ist die Angabe etwa 4,2-mal so hoch, sind es kJ, und die App rechnet um. Liegt sie mehr als 80 kcal und 40 % darüber (außer bei Alkohol) oder mehr als 50 kcal darunter und unter 60 %, gilt die Tabelle, wenn sie das Lebensmittel kennt; sonst bleibt der Wert, als „unsicher“. Alle Einträge der Tabelle bestehen die Prüfung.

**Meine Lebensmittel** (unter „Mehr“): deine Werte pro 100 g und deine Gewichte. Änderst du in einer Mahlzeit die Gramm von „2 Scheiben …“, merkt sich die App das Gewicht einer Scheibe und sagt es, mit „Nur diesmal“. Eine Zutat lässt sich auch ganz als eigenes Lebensmittel merken, und die Nährwerttabelle einer Packung lässt sich fotografieren: Das füllt nur das Formular, speichern musst du.

**Eigene Produkte wiedererkennen:** Kommt der Name eines eigenen Lebensmittels (oder ein Zweitname, „Auch genannt“) im Text vor, bittet die App die KI, genau diesen Namen zu nehmen. An Google geht damit nichts, was nicht schon im Text steht. Antwortet die KI mit einem längeren Namen, ordnet die App ihn selbst zu. Das gilt nur für Lebensmittel mit Werten: Ein Eintrag, der nur ein Gewicht kennt („Brot“), würde sonst „Vollkornbrot“ verdrängen. Mit der echten KI noch nicht gemessen.

**Eigene Sorte ohne Worte:** Meint der Name der KI („Kuhmilch“, „Milch 3,5 %“) einen Tabelleneintrag, dessen Name oder Zweitname auch dein Lebensmittel trägt („Milch“), gilt deines. Nicht, wenn du eine andere Sorte nennst („Vollmilch“, „3,5“, „fettarm“), bei Werten von einer Packung, wenn zwei eigene passen oder wo die Tabelle roh und gekocht trennt.

**Häufige Produkte:** Kommt eine Zutat in drei verschiedenen Mahlzeiten vor, ohne dass die Tabelle oder „Meine Lebensmittel“ sie genau kennt, schlägt die App auf „Heute“ einmal vor, die Packung zu fotografieren. „Nicht mehr fragen“ gilt für diese Zutat für immer. „Nochmal“, Favoriten (`again`), Vorgekochtes und Geteiltes zählen nicht mit.

**Packung merken:** Kamen Werte von einer fotografierten Packung, fragt die App in der Mahlzeit und auf „Heute“ einmal, ob sie das Produkt unter „Meine Lebensmittel“ aufnehmen soll. Hat der Text nur einen Teil des Namens genannt („Skyr“ statt „Nordtal Skyr“), ist dieser Kurzname als „Auch genannt“ angehakt und lässt sich abwählen. „Nein“ gilt für dieses Produkt für immer (`noPack`). Kennt die Tabelle den Namen („Reis, roh“, „Skyr“), braucht die Packung einen eigenen, sonst bekäme jeder Reis die Werte dieser einen; Antworten dazu gelten nur für diese Mahlzeit. Ein Kurzname, den die Tabelle kennt, ist nicht angehakt. Die Zutat bleibt `label`, die Mahlzeit gilt nicht als angepasst. Stammt auch das Gewicht eines Stücks von der Packung, kommt es mit, außer du hast schon eines.

**Wie immer?** Auf „Heute“ stehen unter dem Eingabefeld höchstens zwei Mahlzeiten, die um diese Zeit üblich sind; ein Tipp trägt sie ein, „✕“ blendet sie für heute aus (nur auf diesem Gerät). Ohne KI. Was heute ohnehin geplant ist (gleicher Name, Kapitel 7a), steht dort nicht.
- Üblich: in den letzten 28 Tagen an mindestens 4 Tagen und an einem Drittel der Tage mit Einträgen (aller oder der gleichen Art, Werktag oder Wochenende), höchstens 2 Stunden von der jetzigen Uhrzeit entfernt.
- Dasselbe ist, was dieselben Zutaten hat; Mengen und Name dürfen abweichen. Eingetragen wird die neueste Menge.
- Nicht nach einem anderen Eintrag in den letzten 90 Minuten (außer er ist selbst üblich), nicht, wenn es heute schon eingetragen ist, nicht für Vorgekochtes und Geteiltes.

**Tabelle verbessern** (Export unter „Mehr“): eine Textliste, um die Tabelle zu ergänzen. Drin sind nur Zutaten, die sie nicht oder nur ungefähr kennt, mit Häufigkeit und üblicher Menge, berichtigte Gewichte und Werte mit vorher und nachher, und Zutaten, die die Nachprüfung geändert hat (ab 5 % bei Gramm oder kcal). Eigene Lebensmittel, Vorgekochtes und Geteiltes stehen nicht darin. Nie drin: Tage, Uhrzeiten, Mahlzeiten, eingegebener Text, Körpergewicht, Ziel, Profil. Jede Zeile lässt sich vor dem Verschicken herausnehmen. Was daraus in die Tabelle kommt, wird allgemein und zusammen mit anderem ergänzt, denn die Tabelle ist öffentlich. Markenprodukte bleiben in „Meine Lebensmittel“.

**Nährwerttabelle:** eine Datei in der App mit rund 1.580 üblichen Lebensmitteln und Gerichten, mit Zweitnamen. Roh und gekocht sind getrennte Einträge (Reis, Nudeln, Fleisch). Je Eintrag (Datei `data/foods.json`): `name`, `aliases`, `group`, `kcal100`, `protein100`, `carbs100`, `fat100`, dazu `units`, zum Beispiel `{"Scheibe":45,"Portion":45}`.

- **Die Gewichte sind eigene Richtwerte**, keine Angaben des BLS: ohne Schale und Knochen, so wie man es isst. Hier sind am ehesten Fehler. Reine Backzutaten haben keine „Portion“.
- **`typical`:** 63 Lebensmittel stammen nicht aus dem BLS (Proteinriegel, Poke Bowl …). Ihre Werte sind ebenfalls eigene Richtwerte und so gekennzeichnet. Die App sagt beides in den Einstellungen.
- Ist ein Name mehrdeutig (Milch mit 3,5 oder 1,5 %), entscheidet die KI. Unterscheiden sich die Einträge kaum (Ei roh oder gekocht: höchstens 15 % bei den kcal und 3 g Eiweiß), nimmt die App den ersten.
- Neue Lebensmittel muss auch `diet.js` kennen: Ein Test vergleicht für die ganze Tabelle, was vegetarisch und vegan ist.
- **Quelle:** BLS 4.0 des Max Rubner-Instituts (rund 7.140 Lebensmittel, 138 Nährstoffe, Excel-Datei), Lizenz CC BY 4.0. Der Auszug darf mitgeliefert werden, wenn die App die Quelle nennt und sagt, dass es ein Auszug ist. Am 30.12.2026 auf blsdb.de/download nachgelesen: Lizenz und Nennung stimmen so.

### Nachprüfen
- Ein großes Modell prüft Schätzungen aus Fotos und ungenauen Angaben gebündelt, höchstens zehnmal am Tag (Wiederholungen nicht gezählt). In den letzten 2 Stunden vor dem Neustart des Kontingents auch öfter: Was übrig ist, verfällt sonst.
- **Wann:** so früh wie möglich, damit du dafür nicht noch einmal öffnen musst. Sobald eine schnelle Schätzung da und gespeichert ist, sofort (auch wenn noch eine andere läuft; ist die App schon verlassen, nur ohne Bilder). Nach anderen Änderungen etwa 5 Sekunden nach der letzten, beim Verlassen der App, sonst beim nächsten Öffnen. Läuft schon eine Prüfung, geht die nächste danach. Brachte eine Prüfung nichts, wird dieselbe Mahlzeit frühestens nach einer Stunde noch einmal geschickt.
- **Grenze beim Verlassen:** Die Schwester-App schickt dann nur kurzen Text, mit `keepalive`. Mit Fotos geht das nicht (Browser erlauben so nur etwa 64 KB). Dann sendet die App beim nächsten Öffnen.
- Weicht die Mahlzeit um weniger als 15 % bei den kcal ab, übernimmt die App leise. Sonst zeigt sie es mit Grund und „Rückgängig“.
- Bei gleicher Anzahl und Einheit bleiben die Gramm. Ausnahmen: Die Prüfung schätzt die Gramm selbst an einem mitgeschickten Bild (`seen`, nicht bei „wie sonst“), oder sie liest das Gewicht auf einer Packung darin. Was schon von der Packung stammt, bleibt auch je Stück, wenn die Prüfung nur schätzt. Genannte Gramm oder ml bleiben immer.
- Geteiltes wird nie nachgeprüft: Es ist fremder Text und geht nicht an die KI.
- Was du von Hand geändert hast, bleibt immer. Auch wenn du es änderst, während die Prüfung läuft.
- **Immer sichtbar, woher die Werte kommen:** in der Liste neben der Uhrzeit und in der Mahlzeit. „schnell geschätzt“, „nachgeprüft“ oder „von dir angepasst“, sonst „von Hand“, „vorgekocht“, „geteilt“ oder „nach Tabelle“. In der Mahlzeit steht auch, ob noch geprüft wird. Wer nur den Namen ändert, hat keine Werte angepasst. Wiederholtes behält seine Herkunft und wird nicht noch einmal geprüft.
- Kommen bei der Prüfung Zutaten dazu oder fallen welche weg, darf sie auch den Namen ändern, außer du hast ihn selbst vergeben.
- Geprüfte Werte merkt sich die App fürs nächste Mal.
- **Fotos bleiben für immer** verkleinert auf dem Gerät, solange es die Mahlzeit gibt. Mit zur Prüfung gehen sie nur in den ersten 7 Tagen. Aufnahmen bleiben nicht: Sie gehen, sobald die Antwort da ist, spätestens mit der Prüfung oder nach 7 Tagen.
- **„Fotos“** (unter „Mehr“, bei der Sicherung) zeigt Anzahl und ungefähre Größe und löscht auf Wunsch die Fotos von Mahlzeiten, die älter als 3 Monate sind, oder alle. Die Mahlzeiten und ihre Werte bleiben. Was noch geschätzt oder geprüft wird, bleibt. Kühlschrankfotos werden nach dem Lesen gelöscht.

## 5. Kühlschrank und Vorschläge
1. Ein oder mehrere Fotos, oder du sprichst bzw. tippst, was da ist.
2. Die erkannten Zutaten sind Knöpfe: Falsches antippen und weg, Fehlendes ergänzen, „muss weg“ markieren.
3. Was immer da ist (Öl, Nudeln, Gewürze), steht in einer eigenen Vorratsliste.
4. **Die App sucht selbst** passende Gerichte, ohne KI und sofort.

**Die Liste merkt sich, was da ist.** Jede Zutat bleibt 4 Tage (den Tag des Hinzufügens mitgezählt); noch einmal genannt oder gesehen, zählt sie neu. Ein neues Foto zeigt alles: Von früheren Tagen bleibt nur, was wieder zu sehen ist (samt „muss weg“); was heute dazukam, bleibt. Gesprochenes und Getipptes ergänzt nur. Nach „Gegessen“ oder „Aufheben“ bei „Koche ich“ verlassen die verbrauchten frischen Zutaten die Liste, „Rückgängig“ holt sie zurück. Was man selten ganz verbraucht, bleibt (Eier, Milch, Butter, Käse, Joghurt, Würzsoßen, Öl, Trockenwaren, Zwiebeln, Knoblauch, Kartoffeln). Ist heute nichts dazugekommen, ordnet die Liste nur noch, je älter desto schwächer, und blendet kein Gericht aus.

**Drei Vorschläge:** zwei bekannte und ein neues, mit einem Satz, warum es passt. Neue Gerichte kommen aus einem Vorrat an Ideen. Den füllt ein großes Modell im Hintergrund nach: 5 bis 10 auf einmal, wenn weniger als 5 passende übrig sind, höchstens einmal am Tag. Ist er leer oder passt nichts, fragt die App das schnelle Modell (etwa 3 s).

**Reihenfolge** (einfache Punkte, in einem eigenen getesteten Modul):
- Plus: Beliebtheit (gekocht, 👍/👎), viele Zutaten da, „muss weg“, passt zum kcal-Anteil dieser Mahlzeit und zum restlichen Eiweiß von heute, Zeit. Bei „Abnehmen“ wiegt „über dem Anteil“ stärker als Abzug, bei „Zunehmen“ „unter dem Anteil“, bei „Halten“ beides gleich.
- Abzug: war in den letzten 4 Tagen dran.
- Kleinerer Abzug (12 Punkte): gleiche Hauptzutat wie etwas, das heute oder an den 2 Tagen davor gegessen wurde, egal woher. „Muss weg“ und ein voller Kühlschrank wiegen mehr. Beim Vorkochen zählt das nicht.
- **Hauptzutat:** die Eiweißquelle (Gruppe `protein` der Tabelle, mindestens 8 g Eiweiß) mit dem meisten Eiweiß: Geflügel, Fleisch, Fisch, Soja, Linsen, Kichererbsen, Bohnen, Ei, Quark, Käse. Sonst die Beilage mit den meisten kcal (Nudeln, Reis, Kartoffeln, Couscous, Brot, Hafer). Hätten alle drei Vorschläge dieselbe, tritt ein fast gleich gutes anderes Gericht an die Stelle eines davon (höchstens 10 Punkte weniger).
- Ausgeschlossen: was nicht zur Ernährung (vegetarisch, vegan) passt, Unverträglichkeiten und „mag ich nicht“. Die App prüft jede Idee der KI selbst dagegen, bevor sie in den Vorrat oder auf den Bildschirm kommt.

### Portionsgröße: „Mein Ziel“
Unter „Mehr“, beim Tagesziel, wählst du eins von drei nebeneinander. Standard ist „Halten“.

| Mein Ziel | Die App darf eine vorgeschlagene Portion … |
|---|---|
| Abnehmen | nur verkleinern: ¾ bis 1 |
| Halten | verkleinern oder vergrößern: ¾ bis 1¼ |
| Zunehmen | nur vergrößern: 1 bis 1¼ |

- Wie groß, richtet sich nach den kcal, die für diese Mahlzeit vorgesehen sind (unten). „Mein Ziel“ begrenzt nur die Richtung: Bei „Abnehmen“ und viel vorgesehen bleibt es bei der normalen Portion, bei „Zunehmen“ und wenig vorgesehen auch.
- Gilt nur für Vorschläge und für deine eigene Portion bei „Koche ich“. **Beim Vorkochen wird nichts angepasst:** Jede Portion ist eine normale. Als Vorkochen zählt alles ab 2 Portionen für dich. Was du als gegessen einträgst, wird nie angepasst. Von Hand kannst du jede Portion frei ändern.
- Die Richtung ist deine Vorgabe. Die Grenzen ¾ und 1¼ waren unsere Empfehlung; du hast sie bestätigt.
- **Beim Vorschlag steht, wie groß deine Portion ist:** „Deine Portion für mittags“, darunter etwa „Vorschlag: 1¼ Portionen (750 statt 600 kcal)“, auf Achtel gerundet.
- **Für mehrere kochen:** zwei Zähler, „Für mich“ und „Für andere“, beim Vorschlag wie beim Vorkochen. Nur deine Portionen sind angepasst, die der anderen sind normale: 1¼ für dich + 1 normale = 2¼. Ein Tipp auf die Zahl klappt Achtel auf, „−“ und „+“ gehen in ganzen Portionen. „Für andere“ beginnt immer bei 0. „Gegessen“ trägt nur deine ein (unter 2 Portionen alles, ab 2 eine), und aufgehoben werden nur deine: Was die anderen essen, musst du nicht eintippen.

### Tagesziel
Die App rechnet kcal und Eiweiß aus deinen Angaben aus: Geschlecht, Geburtsjahr, Größe, Gewicht, Alltag, Sporteinheiten pro Woche. Fehlt etwas, gibt es kein Ziel statt eines erfundenen. Eine Zahl von Hand gilt immer. Die Automatik lässt sich ausschalten. Die App bewertet nichts.

1. **Grundumsatz** nach Mifflin-St Jeor (1990): 10 × kg + 6,25 × cm − 5 × Alter, + 5 (Mann) oder − 161 (Frau). Ohne Angabe die Mitte (− 78).
2. **× Aktivität** (PAL-Werte der DGE, jeweils die Mitte): fast nur sitzen 1,45; sitzen, etwas gehen und stehen 1,65; viel gehen und stehen 1,85; körperlich schwer 2,2. Dazu Sport: 1 Einheit + 0,07, 2 Einheiten + 0,13, ab 3 Einheiten + 0,25 (eigene Abstufung; die DGE nennt + 0,3 für 4- bis 5-mal 30 bis 60 Minuten, also etwa 0,07 je Einheit).
3. **„Mein Ziel“:** Halten unverändert. Abnehmen − 20 %, höchstens − 500 kcal, nie unter den Grundumsatz. Zunehmen + 10 % (eigene Wahl, der nötige Überschuss ist wissenschaftlich offen). Auf 50 kcal gerundet.
4. **Eiweiß** nach Sporteinheiten: keine 0,8 g je kg (ab 65 Jahren 1,0), 1 Einheit 1,0, 2 Einheiten 1,2, ab 3 Einheiten 1,6. Die DGE nennt für Breitensport 0,8 und erst ab etwa 5 Stunden pro Woche 1,2 bis 2,0. Wir liegen bewusst etwas höher. Es zählt höchstens das Gewicht bei BMI 25. Auf 5 g gerundet.

- Unter 18, in der Schwangerschaft und in der Stillzeit passt die Rechnung nicht. Unter 18 rechnet die App nicht, der Rest steht als Hinweis dabei.
- Beispiel (erfunden): Frau, 40 Jahre, 170 cm, 65 kg, sitzt und geht etwas, kein Sport: Grundumsatz 1.350, Halten 2.250, Abnehmen 1.800, Zunehmen 2.450 kcal, Eiweiß 50 g.
- **Gewicht:** Es steht immer auf „Heute“ und lässt sich dort ändern. Das berechnete Ziel passt sich mit jeder Änderung an. Die App merkt sich je Tag einen Wert.
- Es ist ein Startwert und kann ein paar hundert kcal danebenliegen. Ob er stimmt, zeigen Einträge und Gewichtsverlauf nach ein paar Wochen (nächster Abschnitt).

### Ziel nach deinen Einträgen
- Weicht der geschätzte Bedarf (unten, „Bedarf zum Halten“) deutlich von dem ab, was gerade zählt, bietet „Auswertung“ an, das Tagesziel anzupassen. Von selbst ändert sich nichts.
- Gemerkt wird der **Unterschied zur Formel** mit dem Tag (`goalFit`). So bewegt sich das Ziel weiter mit Gewicht, Alter, Sport und „Mein Ziel“. Eiweiß bleibt gleich.
- Angeboten nur bei berechnetem Ziel und vollständigen Angaben, wenn der Abstand größer ist als die gezeigte Spanne und mindestens 100 kcal, wenn der letzte zählende Tag und das letzte Gewicht höchstens 14 Tage alt sind, und frühestens 28 Tage nach der letzten Anpassung. Sie ersetzt dann den alten Unterschied.
- Mehr als 25 % neben der Formel oder unter dem Grundumsatz: kein Angebot, nur ein Hinweis. Meist fehlen dann Einträge.
- „Zurück zur Formel“ steht beim Tagesziel und bei den Angaben. Die Anpassung bleibt, auch wenn Alltag oder Sport geändert werden; der Tag steht dabei.

### Auswertung
Oben 4 Wochen, 3 Monate oder 1 Jahr. Immer einzelne Werte als Punkte und der **Schnitt der letzten 30 Tage** als Linie, damit sich Schwankungen durch den Zyklus weitgehend ausgleichen. Die Linie hinkt deshalb rund zwei Wochen nach.
- **Karten:** Gewicht (Veränderung je Woche), Kalorien mit Ziel, Bedarf zum Halten, Nährwerte (Eiweiß, Kohlenhydrate, Fett) mit Anteil an der Energie, „Wann du isst“ (Wochentage, Tageszeiten; ab 14 Tagen). Antippen zeigt den Tag, von dort geht es zu den Mahlzeiten.
- **Regeln:** Heute zählt beim Essen nicht. Ein Tag ohne Eintrag fehlt und ist nicht 0. Ein Schnitt braucht 10 Tage mit Einträgen bzw. 4 Gewichte über 14 Tage. Kohlenhydrate und Fett zählen nur an Tagen, an denen sie für 90 % der kcal bekannt sind.
- **Unvollständige Tage** zählen nirgends mit, bis du sagst, dass alles eingetragen ist. Unvollständig sieht ein vergangener Tag aus, wenn er unter 60 % des Bedarfs liegt (ohne Angaben: des Mittels deiner Tage), nur einen Eintrag hat oder weniger als halb so viele wie sonst (Mittel der 28 Tage davor, ab 7 Tagen). „Heute“ fragt einmal nach gestern, „Auswertung“ listet alle, im Tag lässt sich jede Antwort ändern, auch für unauffällige Tage. Kommt nach einem „Nein“ etwas dazu, wird der Tag neu beurteilt. Ein Tag, an dem Frühstück, Mittag und Abend aus dem Wochenplan eingetragen sind, sieht nicht unvollständig aus.
  - Betroffen: Schnitte, Linien, Bedarf, Muster, Wochenmittel, Verteilung auf die Mahlzeiten, „Für KI teilen“ (dort steht der Tag mit Vermerk). Gewichte zählen immer. In den Kurven sind solche Tage leere Ringe.
  - Bekannte Schieflage: Echte Tage mit wenig Essen fehlen, solange sie nicht bestätigt sind. Der Bedarf wirkt dann etwas zu hoch.
- **Bedarf zum Halten:** Gegessenes im Mittel minus Gewichtsänderung je Tag × 7.700 kcal je kg, aus den letzten 3 Monaten, neben dem Wert der Formel. Ab 28 Tagen zwischen erstem und letztem Gewicht (ein ganzer Zyklus), 4 Gewichten, 10 Tagen mit Einträgen und 60 % der Tage. Immer mit Spanne: das Größte aus 150 kcal, dem doppelten Standardfehler und 12.000 / Tage.
- Geprüft mit je 4.000 erfundenen Verläufen und einer Zyklusschwankung von ± 0,8 kg: Die Spanne enthält den wahren Wert nach 28 Tagen in 96 %, ab 42 Tagen in mindestens 99 %. Typisch sind ± 450 kcal nach 4, ± 250 nach 8 und ± 150 nach 12 Wochen. Wurde etwas nicht eingetragen, ist die Zahl zu niedrig.
- Das Ziel ändert sich dadurch nie von selbst. Frühere Ziele merkt sich die App ab Version 5.
- Bewusst nicht: Vorhersagen, Serien, Lob und Tadel.

### Für KI teilen
Eine Textdatei über das Teilen-Menü, mit einer fertigen Frage an eine KI deiner Wahl, wie in der Schwester-App. Verschickt wird erst, wenn du eine App auswählst.
- Drin: Angaben (Alter statt Geburtsjahr), Rechenweg des Ziels, Gewichte, dieselben Auswertungen wie in „Auswertung“ (Schnitte je Woche, Bedarf, Muster), Tage der letzten 3 Monate, Mahlzeiten der letzten 4 Wochen mit Zutaten, Essensprofil.
- Nie drin: Schlüssel, Fotos, Aufnahmen, Geburtsjahr.
- Die Angaben bleiben auf dem Gerät und in der Sicherung, außer du teilst sie selbst („Für KI teilen“). An Google schickt die App sie nie.

### Anteil je Mahlzeit
Was heute übrig ist, wird auf die Mahlzeiten verteilt, die noch kommen: Rest × Anteil dieser Mahlzeit / Summe der Anteile der noch kommenden (diese mitgezählt).
- Startwerte: Frühstück 25 %, Mittag 35 %, Abend 40 %. Beispiel (erfunden): Ziel 2.000, Frühstück 400, Rest 1.600. Mittag etwa 750, Abend etwa 850.
- Welche Mahlzeit gemeint ist, ergibt die Uhrzeit (bis 10:30 Frühstück, bis 16 Uhr Mittag, danach Abend). Beim Vorschlag kannst du umstellen. Jeder Eintrag zählt zu dem Tagesabschnitt seiner Uhrzeit, auch Kleinigkeiten.
- Nach 14 Tagen mit mindestens 10 eingetragenen Tagen nimmt die App deine übliche Verteilung der letzten 4 Wochen. Ein Abschnitt, der an weniger als 20 % der eingetragenen Tage vorkommt, bekommt dann keinen Anteil.
- **Vorkochen:** Die Mengen werden nicht angepasst. Welche Gerichte passen, richtet sich nach Anteil der Mahlzeit × Tagesziel, nicht nach dem Rest von heute. Standard ist Mittag, umstellbar.

**Zuerst Beilagen und Öl.** ¾ bis 1¼ meint die kcal der ganzen Portion, nicht jede Zutat gleich.
- Beim Verkleinern wie beim Vergrößern ändern sich zuerst Beilagen, Fett, Brot und Soßen.
- Gleich bleiben Eiweißquellen und Gemüse. Bei Zutaten aus der Tabelle entscheidet deren Gruppe:
  - `protein`: Fleisch, Fisch, Ei, Tofu, Quark, Skyr, Feta und Käse, Hülsenfrüchte.
  - `veg`: Gemüse, auch Dosentomaten, Erbsen und Mais.
  - `side` (wird angepasst): Nudeln, Reis, Kartoffeln, Brot, Soßen, Fette, Nüsse, Obst, Milch, Joghurt.
- Nur für Zutaten, die **nicht** in der Tabelle stehen, gelten Schwellen: `protein` ab 20 % der kcal aus Eiweiß **und** mindestens 10 g Eiweiß pro 100 g, `veg` unter 60 kcal pro 100 g, sonst `side`.
- Jede Zutat bleibt zwischen ½ und 1½ ihrer normalen Menge. Reicht das nicht, bleibt es bei dem, was so erreichbar ist.
- Gerundet wird auf 5 g, unter 20 g auf 1 g, unter 5 g auf 0,1 g. Das gilt auch beim Hochrechnen auf mehrere Portionen; eine Menge unter 5 g behält dabei ihre Einheit (aus 2 Prisen werden 4).
- Die Schwellen sind unsere Empfehlung und stehen als benannte Konstanten im reinen Modul.

Was vorgekocht ist, wird zuerst genannt. Für den Rest des Tages schlägt sie dann etwas anderes vor.

## 6. Essensprofil
- Liegt nur auf dem Gerät. Du kannst alles ansehen und ändern.
- Inhalt: Gerichte mit Anzahl und Datum, Bewertungen, mag / mag nicht / Unverträglichkeiten, übliche Portionen, Verteilung auf die Mahlzeiten, Vorräte.
- „Lernen“ heißt: Diese Liste wächst. Es wird kein Modell trainiert.
- **Start:** Du tippst aus 32 verbreiteten Gerichten an (12 davon vegan), was du magst. Diese Gerichte bringt die App mit Zutaten, Gramm und Schritten mit.
- Aus jeder eingetragenen Mahlzeit wird mit „Als Gericht merken“ ein eigenes Gericht. Schritte sind freiwillig.
- **Ernährung:** alles, vegetarisch oder vegan. Steht ganz oben im Essensprofil und beim ersten Besuch der Vorschläge und gilt sofort für alle Vorschläge.
- Unverträglichkeiten und „Mag ich nicht“ sind eingeklappt; die Zeile zeigt, was ausgewählt ist. „Mag ich nicht“ bietet oft Unbeliebtes zum Antippen an.
- **Unverträglichkeiten:** Trag sie vor den ersten Vorschlägen ein. Die App filtert nur nach Zutatennamen. Bei einer echten Allergie schau selbst auf die Packung.
- An die KI geht nur eine Kurzfassung: höchstens 20 Gerichte, was du magst, „vegetarisch“ oder „vegan“ und eine Liste „nicht verwenden“ („mag ich nicht“ und Unverträglichkeiten zusammen, ohne Unterschied). Keine Datumsangaben, kein Körpergewicht.

## 7. Vorkochen
- „Koche ich“ zeigt ohne Schritte nur die Zutaten. Der Knopf „Schritte vorschlagen“ fragt das schnelle Modell (eine Anfrage).
- Was beim Kochen verbraucht wird, verlässt die Liste „Was ist da?“ (Kapitel 5).
- „Vorkochen“ am Gericht: Portionen „Für mich“ (Standard 3) und „Für andere“ (Standard 0) wählen, die Mengen rechnen sich für den ganzen Topf hoch. „Aufheben für später“ merkt sich deine Portionen.
- Auf „Heute“ ganz oben: „Chili, noch 2 Portionen“ mit „Gegessen“ (in Schritten von ⅛).
- Am dritten Tag steht dort „heute aufessen“. Danach fragt die App „Noch da?“: aufgegessen, weggeworfen, noch da.
- Kein Einfrieren.
- Eigene Suche „zum Vorkochen“ zeigt nur Gerichte, die sich gut aufwärmen lassen.
- Wer es genauer will: Topfinhalt und eigene Portion in Gramm wiegen. Dann rechnet die App mit dem Anteil. Kochst du auch für andere, wiegst du nur deinen Teil.

### Teilen
- Für jemanden, der die App auch benutzt. **Kein Abgleich:** Beide Handys behalten ihre eigenen Daten, es gibt keinen Server und kein Konto.
- **Wo:** direkt nach dem Kochen (wenn etwas „Für andere“ dabei war; die Zahl bleibt gemerkt), an jedem Vorgekochten und in jeder eingetragenen Mahlzeit, auch wenn sie aus einem Foto geschätzt ist.
- **Wie:** „Teilen“ öffnet das Teilen-Menü mit einer lesbaren Nachricht. Die andere Person kopiert sie ganz und fügt sie dort ein, wo sie sonst eintippt, was sie gegessen hat. Die App erkennt sie, zeigt, was ankommt, und fragt nichts bei der KI nach. Die Portion ist wählbar, in Schritten von ⅛. Vorgekochtes lässt sich auch in den Vorrat legen, mit der Zahl der Portionen und dem Tag des Kochens.
- **Was mitgeht:** Name, Zutaten mit Gramm und Werten, Portionen, beim Vorgekochten der Tag des Kochens. **Nie:** Foto, eingegebener oder gesprochener Text, Gewicht, Ziel, Profil, andere Mahlzeiten.
- Eingefügtes ist fremder Text: Die App nimmt nur bekannte Felder und prüft jede Zahl, wie bei einer Sicherung. Fehlt etwas an der Nachricht, sagt sie das und trägt nichts ein. Was die andere Person nicht isst, zeigt sie als Hinweis. Auch unter „Text korrigieren“, mit einem Foto oder einer Aufnahme geht eine geteilte Nachricht nie an die KI.
- Hat die Mahlzeit keinen eigenen Namen, heißt sie nach ihren Zutaten, damit nichts Eingetipptes mitgeht.
- Kein Link zum Antippen: Auf dem iPhone öffnet er sich in Safari, und dort liegen andere Daten als in der App vom Startbildschirm.

## 7a. Wochenplan
Zwei Personen in einem Haushalt, jede mit eigenem Handy und eigener App, ohne Server und ohne Abgleich. Die Woche wird außerhalb der App geplant (auch von einer KI) und kommt als **JSON-Datei**, die beide laden. Die App zeigt die Woche, trägt geplante Mahlzeiten mit einem Tipp ein, zeigt jedes Rezept mit den Mengen beider und macht daraus die Einkaufsliste. Die Datei ist fremder Text: Sie geht nie an die KI und wird nur als Text gezeigt.

### Bildschirme
- **Laden:** „Woche laden“ öffnet die Dateiauswahl. Danach ein Blatt mit Name, Zeitraum, Personen und „Welche Portion ist deine?“ (vorbelegt, wenn die Woche davor denselben Namen hatte, sonst musst du wählen). Steht in deiner Portion etwas, das du nicht isst, nennt eine neutrale Zeile Gericht und Zutat. „Abbrechen“ oder „Laden“. Gibt es schon eine Woche mit demselben Beginn, fragt die App vor dem Ersetzen. Höchstens 8 Wochen bleiben, die älteste geht.
- **„Heute“, Gruppe „Geplant“** (zwischen Ziel und Eingabe, nur wenn heute etwas ansteht): die Hinweise des Tages, „Vorkochen: …“ und je offene Mahlzeit Tageszeit, Name, kcal und Eiweiß deiner Portion mit „Gegessen“. Antippen öffnet das Rezept. Erledigtes verschwindet dort und steht in der Liste des Tages.
- **„Woche“:** Name und Zeitraum, bei mehreren Wochen ‹ › (ohne Wahl: die von heute, sonst die nächste, sonst die letzte). **Alle Tage stehen immer da**, in ihrer Reihenfolge, je eine Gruppe mit Hinweisen, Vorkochen und Mahlzeiten (kcal, „weggelassen“, „vorgekocht am So.“), darunter die Summe. Links an jeder Mahlzeit ein Häkchen („… gegessen“), der Rest der Zeile öffnet das Rezept. Unten „Deine Portion“, „Woche laden“, „Woche weitergeben“ (dieselbe Datei über das Teilen-Menü, ohne Häkchen und ohne deine Wahl) und „Woche löschen“ mit „Rückgängig“. Beim Öffnen rückt heute einmal ins Bild, wenn es weiter unten steht; zurück vom Rezept bleibt die Stelle.
  - **Häkchen setzen** trägt die Mahlzeit ein wie „Gegessen“: ein vergangener Tag an seinem Tag, heute jetzt, ein künftiger war früher dran und zählt heute („Für heute eingetragen“).
  - **Häkchen wegnehmen** trägt sie wieder aus („Ausgetragen“); „Rückgängig“ bringt genau denselben Eintrag zurück, auch wenn er von Hand geändert war. Ob ein Haken sitzt, ergibt sich aus den Mahlzeiten.
  - **Fertige Tage:** Ist jede Mahlzeit abgehakt oder weggelassen, klappt der Tag zu einer Zeile zusammen und bleibt an seinem Platz: „Montag, 1. Februar“, „✓ alles gegessen“ (oder „✓ erledigt“) und die kcal des Abgehakten. Antippen klappt auf und zu. Hinweise und Vorkochen von heute und künftigen Tagen bleiben darunter sichtbar, bei vergangenen klappen sie mit ein.
- **Rezept:** Tabelle mit „Zusammen“ (alles, was auf einmal gekocht wird, etwa „Für 6 Portionen: Mo bis Mi“) und je einer Portion pro Person, in Einheiten, wo die Datei sie nennt („2 Stück“, „1 EL“; „Zusammen“ zählt sie nur bei gleicher Einheit, sonst Gramm); die Schritte groß, der Bildschirm bleibt an. Für heutige und vergangene offene Mahlzeiten: „Gegessen“, „Menge“, „Heute nicht“, an vergangenen Tagen „Nicht gegessen“ (mit „Rückgängig“ und „Doch anbieten“). Eine vergangene Mahlzeit wird an ihrem Tag eingetragen („Für Montag eingetragen“): Frühstück 8:00, Mittag 12:30, Snack 16:00, Abend 19:00.
- **„Einkauf“:** bei mehreren Einkaufstagen die Wahl des Tages (vorbelegt: der nächste ab heute), Gruppen Obst und Gemüse, Kühlregal, Tiefkühl, Brot, Vorrat, Sonstiges, zuletzt „Habt ihr das noch?“. Abgehaktes bleibt durchgestrichen an seinem Platz. Eigene Sachen dazuschreiben und wieder löschen, „Als Text teilen“ (nur das Offene). Häkchen gelten nur auf diesem Handy.

### Regeln
- Eine eingetragene geplante Mahlzeit ist eine gewöhnliche Mahlzeit: Kopie deiner Zutaten, Portion 1, Zeit jetzt (vergangene Tage: siehe oben), `source` = `planned`, `state` = `checked`, **nie** KI, Nachprüfen oder Lernen daraus. Sie trägt `planned: {week, day, slot, n}` (`week` ist der Beginn der Woche, `n` die Stelle im Tag der Datei).
- **Zwei Wochen zugleich** (die neue wird eingekauft und vorgekocht, während die alte läuft): „Geplant“ sammelt aus allen gespeicherten Wochen Hinweise, Vorkochen und Mahlzeiten von heute; planen zwei Wochen Mahlzeiten für denselben Tag, zählen die der späteren. „Einkauf“ zeigt ohne eigene Wahl die Woche mit dem nächsten Einkaufstag ab heute (gibt es keinen: wie „Woche“). Eine Wahl mit ‹ › gilt für beide. Sie, die gerade geladene Woche und ein gewählter Einkaufstag gelten nur bis Mitternacht.
- Ob etwas erledigt ist, steht nirgends: Es ergibt sich aus diesen Mahlzeiten. Löschst du die Mahlzeit, wird sie wieder angeboten. „nochmal“ und Favoriten tragen die Marke nicht mit.
- Dieselbe Woche noch einmal laden: Häkchen und eigene Sachen bleiben, „weggelassen“ nur, wo dort noch dasselbe Gericht steht.
- **Einkauf:** über beide Personen und alle Mahlzeiten. Jede Zutat wird am letzten Einkaufstag an oder vor ihrem Kochtag gekauft; Frühstück und Mittag, die am selben Tag zubereitet werden, am letzten Einkaufstag **davor** (gibt es keinen, am ersten; mit `first` immer am ersten). Ohne Einkaufstage gilt der Beginn der Woche. Summen je Ware; Stück aufgerundet („14 Stück (1,1 kg)“), sonst auf 10 g aufgerundet, ab 1 kg in kg; unter 5 g „etwas“. `home` oder in deinen Vorräten: „Habt ihr das noch?“. Häkchen hängen an Einkaufstag und Name der Ware.
- **Speicher:** bis zu 8 Wochen, je die Datei mit `me` (wer du bist), `ticked`, `own` und `skipped`. Sie sind Teil der Sicherung und der Tageskopie. Sicherungen ohne Wochen bleiben lesbar und lassen vorhandene Wochen stehen.

### Die Datei
Alle Werte erfunden:

```json
{"app":"food","kind":"week","version":1,"name":"Woche 1","start":"2027-02-01",
 "people":[{"id":"a","name":"Anna"},{"id":"b","name":"Ben"}],
 "dishes":[{"id":"suppe","name":"Gemüsesuppe","minutes":30,"steps":["Alles kochen."],
   "portions":{
     "a":{"name":"Gemüsesuppe mit Würstchen","items":[
       {"name":"Kartoffeln","grams":200,"kcal100":75,"protein100":2,"carbs100":16,"fat100":0,"from":"ai"},
       {"name":"Würstchen","grams":50,"kcal100":250,"protein100":13,"carbs100":1,"fat100":22,"from":"ai"}]},
     "b":{"items":[{"name":"Kartoffeln","grams":300,"kcal100":75,"protein100":2,"carbs100":16,"fat100":0,"from":"ai"}]}}}],
 "days":[{"day":"2027-02-01","notes":["Abends Linsen einweichen"],
   "meals":[{"slot":"lunch","dish":"suppe","cook":"2027-01-31"}]}],
 "shopping":["2027-01-30"],
 "goods":[{"name":"Kartoffeln","shelf":"produce","first":true},
   {"name":"Zwiebeln","shelf":"produce","items":["Zwiebel"],"each":90,"home":true},
   {"name":"Milch","shelf":"chilled","unit":"ml"}],
 "extras":[{"name":"Obst für zwischendurch","amount":"1 kg","shelf":"produce","day":"2027-01-30"}]}
```

So schreibt eine KI eine gültige Datei:
- `name`: bis 80 Zeichen. `start`: erster Tag. `days`: 1 bis 14 Einträge, jeder Tag einmal, zwischen `start` und 13 Tagen danach. `people`: 1 oder 2, mit eigener `id`.
- `dishes` (bis 100): `id` einmalig; `minutes` und `steps` (bis 50, je 1000 Zeichen) dürfen fehlen. `portions`: je Person **eine** Portion mit 1 bis 50 Zutaten; `name` darf fehlen. Fehlt eine Person, ist das Gericht nicht ihres.
- Zutat: `name`, `grams`, `from` (`ai`, `table`, `label`, `shared`; `hand` wird beim Eintragen zu `shared`) und `kcal100`, `protein100`, `carbs100`, `fat100` je 100 g (`null` = unbekannt). Was niemand abwiegt (Eier, Brotscheiben, ein Löffel Öl), bekommt zusätzlich `count` mit `unit` (etwa `"count":2,"unit":"Stück"` oder `"count":1,"unit":"EL"`; Einheiten wie in Kapitel 4); `grams` bleibt dabei die Menge, mit der gerechnet wird. Dieselbe Zutat heißt überall gleich: Daran werden Rezept und Einkauf zusammengezählt.
- `meals`: `slot` = `breakfast`, `lunch`, `dinner` oder `snack`; `dish` = eine `id`; `cook` nur, wenn an einem früheren Tag gekocht wird (höchstens 7 Tage vorher, auch vor der Woche). `notes`: bis 10 je Tag, je 300 Zeichen. Bis 12 Mahlzeiten je Tag.
- `shopping`: Einkaufstage, von 14 Tagen vor `start` bis 13 Tage danach.
- `goods` sagt, wie Zutaten gekauft werden: `name` und `shelf` (`produce`, `chilled`, `frozen`, `bakery`, `dry`, `other`) sind Pflicht. `items`: die Zutatennamen, die als diese Ware gekauft werden (ohne: ihr eigener Name); keine Zutat in zwei Waren. `each`: Gramm eines Stücks. `factor`: gekaufte Gramm je gegessenem Gramm (roh/gekocht), ohne 1. `unit`: `ml`, wenn in ml und l gekauft wird. `home`: ist meist da. `first`: hält sich, alles am ersten Einkaufstag. Zutaten ohne Ware stehen unter „Sonstiges“.
- `extras`: Dinge ohne Rezept, mit `amount` (Text) und `day` (Einkaufstag), beides darf fehlen.
- Die Datei darf höchstens 2 Millionen Zeichen haben. Bei Fehlern nennt die App die Stelle („Gericht 2: …“), nie den Inhalt, und lädt nichts.

## 8. Gemini: welche Aufgabe, welches Modell, wann
| Aufgabe | Modell | Wann | Du wartest? |
|---|---|---|---|
| Mahlzeit schätzen (Text, Foto, Ton) | Flash-Lite, dann Hydrogen | beim Eintragen | kurz |
| Kühlschrankfoto lesen | Flash-Lite, dann Hydrogen | beim Fotografieren | kurz |
| Vorschlag, wenn der Ideenvorrat nicht reicht | Flash-Lite, dann Hydrogen | nur dann | kurz |
| Schritte zu einem eigenen Gericht | Flash-Lite, dann Hydrogen | Knopf „Schritte vorschlagen“ | kurz |
| Nährwerttabelle einer Packung lesen | Flash-Lite, dann Hydrogen | beim Fotografieren in „Meine Lebensmittel“ | kurz |
| Schätzungen nachprüfen | nur Helium | sofort nach der Schätzung, sonst beim nächsten Öffnen | nein |
| Ideen auffüllen | Helium, sonst Hydrogen | höchstens 1× am Tag | nein |

- Modellnamen fest: `gemini-3.5-flash-lite`, `gemini-helium`, `gemini-4-hydrogen`. Nie bezahlte Modelle. Laut Googles Preisseite haben alle drei eine kostenlose Stufe.
- **Schnelle Anfragen** (du wartest): direkt (`generateContent`, Denkstufe `low`), Abbruch nach 15 s, mit Bildern oder Aufnahme nach 30 s. Reihenfolge je Versuch (eine Konstante in `quota.js`): Flash-Lite; scheitert es (503, unbrauchbar, 429) oder kommt nach der Wartezeit nichts, dazu Hydrogen; bringt Hydrogen nach einer weiteren Wartezeit nichts, noch einmal Flash-Lite. Wartezeit 5 s, mit Bildern oder Aufnahme 12 s. Die erste brauchbare Antwort gewinnt, die anderen werden abgebrochen. Höchstens diese drei Anfragen, jede für ihr Modell gezählt. Ist Flash-Lite verbraucht, geht eine an Hydrogen allein, mit 55 s; ist Hydrogen verbraucht, eine an Flash-Lite. Ohne Netz oder mit abgelehntem Schlüssel folgt nichts. Ist die App verdeckt, kommt keine weitere dazu. Fehlversuche wiederholt die App frühestens nach 60 s, beim nächsten Öffnen oder wenn das Netz wieder da ist.
- Text, Bild und Ton mit fester Antwortform und Denkstufe `low` kann `gemini-4-hydrogen` laut Googles Modellseite (geprüft am 31.12.2026). Gemessene Zeiten: `messungen.md`.
- **Alle Anfragen:** Basis `https://generativelanguage.googleapis.com/v1beta`, Denkstufe `low`, JSON-Schema. Bilder als base64 (`image/jpeg`) in der Anfrage, zusammen unter 20 MB. Hintergrund-Wiederholungen nach 60 s und 3 min, wie in der Schwester-App.
- **Helium/Hydrogen:** `POST /interactions` mit `background: true`, Nummer speichern, später abholen, dann bei Google löschen. Kein Header `Api-Revision` (der Browser wird sonst abgewiesen).
- Nachprüfen macht nur Helium, höchstens 3 Versuche. Bringt eine Prüfung wegen Überlastung nichts, ruht das Prüfen 2 Stunden, und bis eine wieder klappt, gibt es an diesem Google-Tag nur noch je einen Versuch. Die Mahlzeit bleibt „schnell geschätzt“.
- Reihenfolge beim Prüfen (je Prüfung höchstens 15 Mahlzeiten): zuerst, was seit einem Tag wartet (die ältesten zuerst, so bleibt nichts liegen), dann unsichere Zutaten, dann mit Bild, dann ab 600 kcal, der Rest zuletzt; bei Gleichstand die neuesten.
- Bei Ideen kommt Hydrogen dazu, wenn Helium überlastet ist oder nach 3 Minuten nichts da ist. Die erste brauchbare Antwort gewinnt.
- Bilder sind höchstens 1024 px lang. Das Foto einer Nährwerttabelle (wird nicht gespeichert) geht mit 1600 px raus.
- **Aufträge an die KI** sind deutsch. Mahlzeit: in Zutaten mit Gramm zerlegen (roh oder wie genannt), je Zutat Werte pro 100 g, fehlende Menge als in Deutschland übliche Portion annehmen und in `assumption` nennen. Gerichte: Gramm für eine Portion, nur vorhandene Zutaten und Vorräte, Liste „nicht verwenden“, Zeit. Keine Summen.
- Die Schwester-App benutzt nie Flash-Lite (für ihre Texte zu schwach). Hier ist es Absicht: Es geht um Tempo, und die App rechnet nach.

### Kontingent
20 Anfragen je Modell und Tag (bestätigt). Neustart um Mitternacht Pazifikzeit, in Mitteleuropa meist 9 Uhr. Wer also vor 9 Uhr fragt, verbraucht noch vom Vortag. Es zählt je Google-Projekt, also zusammen mit anderen eigenen Programmen mit demselben Google-Projekt. Auch Fehlversuche zählen.

**Feste Grenzen, auf dem Gerät mitgezählt:** höchstens 12 Helium, 12 Hydrogen und 18 Flash-Lite am Tag. Höchstens 3 Anfragen je Hintergrund-Aufgabe, über beide Modelle zusammen.

| Pro Tag | normal Flash-Lite | normal Hydrogen | normal Helium | schlecht Flash-Lite | schlecht Hydrogen | schlecht Helium |
|---|---|---|---|---|---|---|
| Schnelle Anfragen | 4–6 | 0–2 | – | 18 | 9 | – |
| Nachprüfen | – | – | 4–10 | – | – | 9 |
| Ideen | – | 0 | 1 | – | 3 | 3 |
| Andere eigene Programme mit demselben Google-Projekt | – | 1 | 1 | – | 2 | 2 |
| **Zusammen (von 20)** | **4–6** | **1–3** | **6–12** | **18** | **14** | **14** |

Die App zählt nur ihre eigenen Anfragen und hört bei 18, 12 und 12 auf. Auch bei Überlastung bleibt so bei Google Luft.

### Fehlerfälle
| Was passiert | Was die App tut |
|---|---|
| Kein Netz | Eintrag bleibt „wird geschätzt“. Neuer Versuch, sobald Netz da ist und die App offen ist. Zählt nicht. |
| Überlastet (503) | Zählt. Später noch einmal, höchstens 3 Versuche. |
| Kontingent leer (429) oder eigene Grenze erreicht | Bis zum Neustart nicht mehr fragen. Von Hand eintragen geht. |
| Hintergrund: `status: failed` | Den Grund in `errors` lesen. Ein 429 kommt hier oft erst beim Abholen. |
| Hintergrund-Antwort älter als 1 Tag | Bei Google gelöscht. Auftrag verwerfen, bei Gelegenheit neu stellen. |
| Antwort unbrauchbar oder unplausibel | Nicht übernehmen oder als „unsicher“ zeigen. |
| Schlüssel abgelehnt, Land, Modell weg | Klare Meldung unter „Mehr“. Nicht von selbst wiederholen. |
| Mahlzeit gelöscht, Sicherung eingespielt, KI aus | Aufträge verwerfen, auch bei Google. Eine späte Antwort bringt nichts Gelöschtes zurück. |

### Antwortformate (JSON)
Eine Zutat (`I`) ist überall gleich. `grams` gilt für eine Portion:
`{"name":"Haferflocken","grams":30,"kcal100":370,"protein100":13,"carbs100":59,"fat100":7}`

- **Mahlzeit:** `{"name":"Quark mit Banane","items":[I, …],"assumption":"1 mittlere Banane"}`
- **Mahlzeit und Nachprüfen** nennen je Zutat dazu `count` und `unit` (eine Einheit der Nährwerttabelle oder `g`): `"count":2,"unit":"Scheibe"`. „Klein“ und „groß“ stecken in der Anzahl (0,75 und 1,3). Gerichte bleiben bei Gramm. Nur mit Bildern kommt `label` dazu: `true`, wenn die Werte von einer fotografierten Nährwerttabelle stammen. Ebenso `weighed`: `true`, wenn das Gewicht der Portion oder eines Stücks auf einer Packung im Bild steht. Und `seen`: `true`, wenn die Menge am Bild des Essens geschätzt ist.
- **Packung:** `{"name":"…","kcal100":380,"protein100":13,"carbs100":59,"fat100":7,"portionGrams":40,"packGrams":500}`, `null`, wo nichts zu lesen ist.
- **Kühlschrank:** `{"found":["Eier","Paprika","Feta"]}`
- **Schritte:** `{"steps":["…"]}`
- **Nachprüfen:** `{"checks":[{"ref":1,"name":"Bolognese","items":[I, …],"reason":"mehr Öl angenommen"}]}`
- **Ideen und Vorschläge:** `{"dishes":[{"name":"…","why":"ein Satz","minutes":25,"reheats":true,"items":[I, …],"steps":["…"]}]}`

Stehen eigene Produkte im Text, kommt eine Zeile dazu: „Diese Namen aus der Angabe sind feste Produkte. Nimm jeden als eine Zutat mit genau diesem Namen.“

Keine Summen im Format. Nur bekannte Felder übernehmen, jede Zahl prüfen. Hintergrund: `response_format` mit JSON-Schema. `generateContent`: `responseSchema`. Achtung: `capitals()` in `gemini.js` der Schwester-App wandelt Listen (`items`) nicht um. Das muss ergänzt werden.

### Googles Anleitungen
Unter https://aistudio.google.com/docs/ :
`background-execution`, `interactions-overview`, `structured-output`, `image-understanding`, `audio`, `models`, `pricing`, `rate-limits`, `api-key`.
Bedingungen: https://ai.google.dev/gemini-api/terms. Ändert sich etwas an Modellen oder Grenzen, gilt Google, nicht dieser Plan.

## 9. Daten
Alles in IndexedDB auf dem Gerät. kcal und Eiweiß werden immer aus den Zutaten berechnet, nie als Summe gespeichert. Kohlenhydrate und Fett werden mitgespeichert, aber erst einmal nicht gezeigt.

```json
Mahlzeit    {"id":"m1","at":"2027-01-05T07:40:00+01:00","source":"text","input":"Quark, Banane, Haferflocken","name":"Quark mit Banane",
             "portion":1,"items":[{"name":"Magerquark","grams":250,"kcal100":67,"protein100":12,"from":"table"}],
             "assumption":"1 mittlere Banane","state":"estimated","byHand":false,"favorite":false,"photo":null}
Gericht     {"id":"d1","name":"Chili","minutes":40,"reheats":true,"items":[],"steps":["…"],"origin":"starter"}
Vorgekocht  {"id":"p1","dishId":"d1","cookedAt":"2027-01-05","portions":3,"left":2,"items":[],"potGrams":null}
Profil      {"goal":{"kcal":null,"protein":null,"direction":"keep","auto":true},"body":{"sex":"f","born":1986,"height":170,"weight":65,"work":"…","sport":"…"},"weights":[{"day":"2027-01-05","kg":65}],"goalLog":[{"day":"2027-01-05","kcal":2250,"protein":50}],"diet":"all","likes":["würzig"],"dislikes":["Pilze"],"intolerances":[],"pantry":["Öl","Reis"],
             "dishes":{"d1":{"count":4,"last":"2027-01-05","rating":1}},"portions":{"Haferflocken":30},
             "shares":{"breakfast":25,"lunch":35,"dinner":40},
             "foods":[{"id":"f1","name":"Testbrot","aliases":["Probebrot"],"kcal100":240,"units":{"Scheibe":60}}],"noPack":["wunderkeks"],
             "goalFit":{"kcal":150,"day":"2027-02-03"},"days":{"2027-01-04":true}}
Berichtigt  {"kind":"hand","ref":"m1","name":"Testmilch","before":{"grams":200,"kcal100":64,"protein100":3},"after":{"grams":300,"kcal100":64,"protein100":3}}
Auftrag     {"kind":"check","at":1800000000000,"refs":["m1"],"requests":[{"model":"gemini-helium","at":1800000000000,"id":"…","result":null}]}
Zähler      {"day":"2027-01-05","flashLite":4,"helium":1,"hydrogen":0}
```

(Alle Werte erfunden. `direction`: `lose`, `keep` oder `gain`. `items` hier gekürzt. `day` ist der Tag nach Pazifikzeit.)

Kühlschrank (nicht in der Sicherung): `{"day":"2027-01-05","items":[{"name":"Lauch","added":"2027-01-04","mustGo":true}]}`. Ohne `added` gilt `day`.

Werte: `source` = `photo`, `text`, `voice`, `hand`, `prepared`, `shared` (von jemandem geteilt), `planned` (aus dem Wochenplan, mit `planned`, Kapitel 7a). `state` = `waiting`, `estimated`, `checked`. `from` = `hand`, `table`, `ai`, `mine` („Meine Lebensmittel“), `label` (von der Packung), `shared`. Eine Zutat kann `count` und `unit` tragen; werden die Gramm hochgerechnet, fallen sie weg. `origin` = `starter`, `own`, `idea` (der Ideenvorrat sind Gerichte mit `idea`). `kind` = `check`, `ideas`. Eine Mahlzeit kann dazu tragen: `named` (Name von Hand), `nameOnly` (nur der Name ist von Hand), `typed` (gesprochener Text wurde getippt berichtigt), `again` (Kopie mit „nochmal“). Vorgekochtes kann tragen: `others` (Portionen für andere), `given` (von jemandem bekommen). „Berichtigt“ (`corrections`) ist das Protokoll für „Tabelle verbessern“, höchstens 200 Einträge; `ref` verlässt das Gerät nie. Im Profil: `days` (Tag → alles eingetragen, ja oder nein), `goalFit` (Unterschied zur Formel). Was im Eingabefeld gesammelt ist, liegt bei den Fotos unter `draft-today` oder `draft-<Tag>`, mit dem Text. Eigene Korrekturen und geprüfte Werte kommen aus den gespeicherten Mahlzeiten: Bei gleicher Eingabe nimmt die App die letzte davon.

**Sicherung:** eine JSON-Datei über das Teilen-Menü, mit Mahlzeiten, Gerichten, Vorgekochtem, Profil und den Wochenplänen (Kapitel 7a). **Ohne** Schlüssel, Fotos, Aufträge, Zähler und das Protokoll der Berichtigungen. Ältere Versionen der App lesen Sicherungen mit Geteiltem nicht. Spätere Versionen lesen alte Sicherungen. Löschst du die App ohne Sicherung, sind die Daten weg. Die App erinnert daran. Die Fotos gibt es nur auf diesem Gerät: Geht es verloren, sind sie auch mit Sicherung weg. Die App sagt das bei der Sicherung.

**Tageskopie auf dem Gerät:** Kurz nach dem ersten Öffnen eines Tages legt die App, was in einer Sicherung stünde, in einer zweiten Datenbank `food-copies` ab. Die letzten 3 Tage bleiben. Nichts wird geschrieben, wenn nichts da ist, wenn weniger als halb so viele Einträge da sind wie in einer der Kopien, oder wenn über 20 Millionen Zeichen zusammenkämen. Startet die App ganz ohne Daten (oder lassen sie sich nicht lesen) und gibt es eine Kopie, bietet sie einmal an, diesen Stand zurückzuholen, wie bei einer Sicherung. Wer ablehnt, wird nicht wieder gefragt. „Alles löschen“ und das Wiederherstellen aus einer Datei löschen die Kopien. **Die Kopien ersetzen keine Sicherung:** Wird die App gelöscht oder räumt iOS die Daten der Seite, sind auch sie weg.

## 10. Datenschutz und Bedingungen
- Der Schlüssel liegt nur auf dem Gerät und geht nur in den Header `x-goog-api-key`. Nie in Dateien, Adressen, Fehlermeldungen.
- An Google gehen: Fotos, Text, Ton, die Kurzfassung des Profils (Unverträglichkeiten stehen nur unter „nicht verwenden“ und sind nicht als solche benannt) und wie groß das Essen sein soll. Fotos von Mahlzeiten bleiben auf dem Gerät. Fotos von Nährwerttabellen für „Meine Lebensmittel“ gehen nur zum Lesen hin und werden nicht gespeichert. Die Liste „Meine Lebensmittel“ geht nie hin. Namen daraus nennt die App nur, wenn sie ohnehin im Text stehen, ihre Werte nur, soweit sie in einer Mahlzeit stehen, die geprüft wird. Kein Name, kein Körpergewicht. „Mein Ziel“ geht nicht mit, nur wie groß in kcal.
- „Teilen“ und „Tabelle verbessern“ geben nur weiter, was in den Kapiteln 7 und 4 steht, und erst, wenn du es verschickst.
- Laut Googles Bedingungen gelten in der EU auch für die kostenlose Stufe die Regeln der bezahlten: Google nutzt deine Eingaben nicht zur Verbesserung seiner Produkte. Es protokolliert sie aber eine begrenzte Zeit gegen Missbrauch.
- Hintergrund-Anfragen speichert Google in der kostenlosen Stufe 1 Tag. Die App löscht sie nach dem Abholen.
- **Ehrlich gesagt:** Laut Bedingungen ist die Schnittstelle für berufliche Zwecke gedacht, nicht für Verbraucher. Wer Apps in der EU anderen anbietet, braucht die bezahlte Stufe. Eigene Nutzung ist eine Grauzone. Die App wird nicht weitergegeben. Google verlangt außerdem 18 Jahre und erlaubt keine medizinische Beratung.
- Was nie auf GitHub kommt, regelt die oberste Regel ganz oben.

## 11. Technik und was übernommen wird
Wie die Schwester-App: statische ES-Module, kein Build, keine Abhängigkeiten, GitHub Pages, IndexedDB, Service Worker mit Versionsstempel, strenge CSP (nur eigene Adresse und `generativelanguage.googleapis.com`), ab iOS 15.4 und Chrome 98, Oberfläche deutsch, Code englisch, Dunkel als Standard. Reine Module (ohne Oberfläche und Speicher) sind von der Oberfläche getrennt.

**Nährwerttabelle:** Ein kleines Skript in `scripts/` erzeugt den Auszug aus der Excel-Datei, damit er nachvollziehbar und erweiterbar ist (`scripts/build-foods.js`, ohne Pakete; die Excel-Datei ist ein ZIP mit XML und bleibt außerhalb des Repositorys). Die Datei selbst enthält eine Zeile mit Quelle, Lizenz und „Auszug“. In den Einstellungen steht ganz unten mit Link zur Lizenz: „Auszug aus: Max Rubner-Institut (2025): Bundeslebensmittelschlüssel (BLS), Version 4.0 – Deutsche Nährstoffdatenbank, Karlsruhe. DOI 10.25826/Data20251217-134202-0“, dazu der Satz zu den eigenen Richtwerten. Welche Zeilen übernommen werden, mit welchen Zweitnamen und Gewichten, steht in `scripts/foods-list.js`.

### Schutz vor Persönlichem im Repository
Die Schwester-App hat dafür nur eine `.gitignore`. Hier ist es strenger:

- **`.gitignore`** sperrt alle Bild-, Ton-, Video-, Tabellen-, Archiv- und Sicherungsdateien (auch JSON). Erlaubt sind nur einzeln genannte Dateien: die vier Symbole (siehe unten), `data/foods.json`, `data/dishes.json` (Startgerichte), `package.json`. Neue Einträge nur mit Grund.
- **`scripts/check-private.js`** (ohne Pakete) lehnt ab: Dateien dieser Arten und JSON-Dateien, die nicht auf der Erlaubt-Liste stehen; Google-Schlüssel; E-Mail-Adressen außer noreply-Adressen; Links zu Unterhaltungen mit der KI (in Dateien und Commit-Texten; manche Werkzeuge hängen sie von selbst an, das stellt die `CLAUDE.md` ab); eingebettete Bilder (`data:image` mit langem Inhalt). Geprüft werden die Dateien und die Commit-Texte der noch nicht hochgeladenen Commits, dazu Autor und Committer (kein Klarname: Benutzername oder Name des Werkzeugs; nur noreply-Adressen).
- **Schlüsselmuster:** Beginn `AIza` oder `AQ.`, dahinter eine lange Zeichenkette. Googles Anleitung zum Schlüssel nennt kein Format: vor dem Bauen abgleichen, ohne den echten Schlüssel irgendwo hinzuschreiben.
- **Läuft an zwei Stellen:** als Git-Hook vor Commit und vor Push (`.githooks`) und in `npm test`. `git config core.hooksPath .githooks` muss in jeder frischen Kopie einmal gesetzt werden: Das steht als erster Schritt in der `CLAUDE.md`.
- **Eigener Test:** legt verbotene Dateien in einem Wegwerf-Ordner an und prüft, dass sie abgelehnt werden. Seine Muster setzt er aus Teilen zusammen, damit er sich nicht selbst meldet.
- **Grenze, ehrlich:** Das Skript erkennt keine persönlichen Angaben in normalem Text. Deshalb schaut der Agent jede Änderung vor dem Hochladen durch. Bei Uploads über die GitHub-Webseite laufen keine Hooks: dort nichts hochladen. **Einzige Ausnahme:** Dieser Plan darf als erste Datei über die Webseite angelegt werden.

### Symbol
Fertig und von der Person gewählt: eine Gabel mit Spaghetti-Nudel, passend zur Hantel mit Kurve der Schwester-App. Farben `#060e19`, `#f4f5f8`, `#028afb`, `#f75428`. **Nicht neu gestalten.**
- Der Quelltext steht am Ende des Plans (Anhang) und wird `icons/icon.svg`.
- Daraus mit Chromium `icons/icon-512.png`, `icons/icon-192.png` und `icons/apple-touch-icon.png` (180 px) erzeugen: Playwright-Bildschirmfoto in genau dieser Größe, ohne runde Ecken und ohne Transparenz (das macht das Telefon).

### Repository und Dateien
**Entschieden:** Die App heißt „Food“ (Name und Kurzname im Manifest, Speicher-Präfix `food`). Sie bekommt ein eigenes, **öffentliches** Repository. Dateien werden **kopiert**, nicht geteilt:

| Datei der Schwester-App | Übernahme |
|---|---|
| `ui/share.js`, `scripts/stamp-sw.js` | unverändert |
| `theme.js`, `sw.js`, `index.html`, `manifest.webmanifest`, `package.json`, `version.js` | kopieren, Namen und Dateiliste ändern (`version.js` beginnt bei 1) |
| `db.js` | Warteschlange und Wiederverbinden behalten, Speicher und Funktionen neu |
| `gemini.js` | Senden, Fehler, Hintergrund (start, check, drop) behalten. Modellwahl, Schema, Auswertung neu |
| `ui/ai.js` | nur als Vorbild: hängt ganz an Trainings |
| `nav.js`, `ui/dom.js`, `ui/motion.js`, `ui/parts.js`, `style.css` | nur die allgemeinen Teile. `dom` und `parts` hängen an `logic.js` (Zahlen lesen und schreiben) |
| `tests/browser/helpers.js`, `tests/sw.test.js`, `tests/colors.test.js` | als Vorlage anpassen |

**Beide Apps liegen unter derselben Adresse `<name>.github.io`** und teilen sich dort die Speichernamen:
- Eigene Namen: Datenbank `food`, Cache-Präfix `food-`, jeder localStorage-Schlüssel beginnt mit `food-`. Die Schwester-App belegt `workout-tracker…`, `restEndsAt` und `restTotal`.
- `sw.js` räumt beim Aktivieren nur Caches mit dem eigenen Präfix auf (`key.startsWith(PREFIX)`). Das muss so bleiben, und das neue Präfix darf nicht mit `workout-tracker-` beginnen. Nie alle Caches löschen und nie über alle Caches suchen.
- Den Google-Schlüssel trägst du neu ein. Die App liest keine Daten der anderen.
- Wer im Browser die Website-Daten der Adresse löscht, kann beide Apps leeren. Vorher sichern.

## 12. Stufen
Jede Stufe ist für sich benutzbar. Vor Stufe 0 kommen Schutz, `CLAUDE.md`, Symbole und Grundgerüst (Kapitel 15).

**Stand (30.12.2026):** Schutz, Grundgerüst und die Stufen 1 bis 4 sind gebaut und mit nachgestelltem Google getestet. Der Aufnahmeknopf aus Stufe 5 ist vorgezogen. Dazu kamen „Auswertung“, die große Nährwerttabelle, „Meine Lebensmittel“, das Teilen, „Tabelle verbessern“, „Wie immer?“ und das Ziel nach den Einträgen. Offen sind Stufe 0 (wartet auf Fotos), das Ausprobieren am iPhone und der Barcode.

**0 · Machbarkeit mit echten Fotos.** Je 3 Fotos vom Kühlschrank und von Mahlzeiten, über denselben Weg wie später die App. Die Fotos bleiben außerhalb des Repositorys; der Coding-Agent misst mit einem kleinen Skript, ebenfalls außerhalb. Ziele: mindestens 80 % der sichtbaren Zutaten erkannt, höchstens 1 erfundene je Foto; Mahlzeiten in 2 von 3 Fällen höchstens 25 % daneben (vorher wiegen); unter 5 s. Dazu kurz prüfen: das Zerlegen von Text in Zutaten über den Weg der App, und ein Foto im Hintergrund an Helium. *Fertig, wenn* die Zahlen vorliegen. *Verfehlt:* Text und Sprache werden der Hauptweg. Fotos kommen nur, wo sie gereicht haben, und immer mit Nachfrage.

**1 · Eintragen** per Text und Foto, Nährwerttabelle, von Hand, Tagesziel, Verlauf, Favoriten, Sicherung. *Fertig, wenn* der Test zeigt, dass verbotene Dateien abgelehnt werden, und du eine Woche lang alles damit einträgst.

**2 · Gerichte und Vorkochen.** „Als Gericht merken“, „Koche ich“, Vorrat. *Fertig, wenn* du einmal für 3 Tage kochst und jede Portion mit einem Tipp einträgst.

**3 · Kühlschrank, Profil, Vorschläge** (samt den Startgerichten, „Mein Ziel“ und der Portionsanpassung). *Fertig, wenn* aus einem Foto drei Vorschläge entstehen, von denen du einen kochen würdest.

**4 · Hintergrund:** Nachprüfen und Ideen auf Vorrat. *Fertig, wenn* Aufträge das Schließen der App überstehen und die Grenzen eingehalten werden.

**5 · Aufnahmeknopf und Barcode.** Der Aufnahmeknopf ist vorgezogen, das Ausprobieren am iPhone steht aus. Barcode: Safari hat dafür nichts Eingebautes, es bräuchte ein fremdes Modul; Werte von Open Food Facts (Lizenz ODbL mit Namensnennung, Zugriff aus dem Browser prüfen). *Fertig, wenn* beides am iPhone zuverlässig geht.

## 13. Tests
### Schon gemessen (29.12.2026, erfundene Daten, ein Durchlauf)
| Aufgabe | Flash-Lite | Helium | Hydrogen |
|---|---|---|---|
| 8 Mahlzeiten als Text, in einer Anfrage | 7 von 8 im erwarteten Bereich, 2 s (einzeln 1 bis 2 s) | überlastet | 8 von 8, 50 s |
| Dieselben 8, in Zutaten zerlegt, von der App addiert | 6 von 8, 3,3 s; knapp daneben: 589 (mindestens 600) und 812 (höchstens 800) | – | – |
| Dabei die von der KI genannte Summe | 5 von 8, bis 17 % neben den eigenen Zutaten | – | – |
| Drei Gerichte | 3 s, brauchbar, das neue nur eine Abwandlung | überlastet | 89 s, am besten |
| Genannte Summe gegen eigene Zutaten (6 Gerichte) | bis 25 % daneben | – | – |

- Mit den Aufträgen der App (Flash-Lite, 8 Anfragen, erfundene Daten): 3 von 3 Mahlzeiten mit bekanntem Bereich getroffen, je 1 bis 5 s. Drei Gerichte bei Ziel 650 kcal: erst 543 bis 924 kcal, mit Anhaltswerten für die Mengen im Auftrag 630 bis 712 kcal.
- Zu wenig für ein Urteil. Helium hat in diesen Tests nicht geantwortet (in der Schwester-App schon, nach 35 s bis fast 3 min).
- Sprache (Flash-Lite, 2 Anfragen, erfundene Sätze mit Computerstimme): alle Zutaten und eine Selbstkorrektur richtig verstanden, 2 und 11 s. Mit echter Stimme noch nicht getestet.
- **Fotos sind noch nicht ausreichend getestet.**
- Die Tests liefen über einen anderen Zugang (`/openai/chat/completions`) als den der App. Stufe 0 misst neu.

### Testmaterial (erfunden)
Erwarteter Bereich in kcal, aus üblichen Werten pro 100 g; weit, wo der Text die Menge offen lässt.

| Mahlzeit | kcal |
|---|---|
| 2 Weizenbrötchen je 60 g, 10 g Butter, 40 g Gouda | 500 bis 570 |
| 125 g trockene Spaghetti mit 50 g Pesto aus dem Glas und 20 g Parmesan | 720 bis 800 |
| 250 g Magerquark, eine Banane, 30 g Haferflocken | 360 bis 420 |
| 150 g Hähnchenbrust (roh gewogen), 200 g gekochter Reis, 1 EL Olivenöl | 500 bis 560 |
| zwei Brötchen mit Käse und ein Latte Macchiato | 600 bis 850 |
| ein Döner mit Hähnchen und Joghurtsoße | 550 bis 800 |
| zwei Spiegeleier in etwas Butter und eine Scheibe Vollkornbrot | 300 bis 420 |
| eine kleine Handvoll Mandeln und ein Apfel | 200 bis 290 |

**Kühlschrank:** „Im Kühlschrank: 4 Eier, 1 rote Paprika, 1 Zucchini, 200 g Feta, 300 g Hackfleisch (muss weg), 3 Karotten, Naturjoghurt, halbe Gurke, Tomatenmark. Immer da: Nudeln, Reis, Zwiebeln, Knoblauch, Öl, Gewürze, Dosentomaten.“
**Erfundenes Profil dazu:** oft gekocht Shakshuka, Spaghetti Bolognese, Hähnchen-Curry, Reis-Bowl. Mag würzig und tomatig; nicht verwenden: Pilze, Fisch, Rosinen. Etwa 650 kcal, viel Eiweiß, höchstens 30 Minuten, drei Gerichte (zwei bekannte, ein neues).

### Für den Coding-Agenten
- `node:test` für die reinen Module: Rechnen und Plausibilität, Tabellensuche, Reihenfolge der Vorschläge, Portionsanpassung in allen drei Richtungen mit Grenzfällen (genau ¾, 1 und 1¼; viel, wenig und nichts übrig), Aufteilung des Rests auf die Mahlzeiten (Startwerte und eigene Verteilung), Vorkochen mit Anteil × Tagesziel, Beilagen zuerst, Grenzen je Zutat und Runden, Vorrat, Kontingentzähler (Tageswechsel Pazifikzeit), Sicherung lesen, `gemini.js` mit nachgestelltem `fetch`.
- Playwright (iPhone und Android) mit nachgestelltem Google: Eintragen, ohne Netz, App neu laden während ein Auftrag läuft, Handänderung schlägt Prüfung, Vorkochen.
- Ein Test, dass Cache-, Datenbank- und localStorage-Namen nicht mit der Schwester-App zusammenstoßen.
- Nur erfundene Daten. Nur am Gerät prüfbar: Kamera, Teilen-Menü, Diktieren, Mikrofon.

## 14. Noch zu prüfen
| Was | Wer | Vor |
|---|---|---|
| Aufnahmeknopf am iPhone testen | du | Stufe 5 |
| Open Food Facts aus dem Browser abfragen | Agent | Stufe 5 |

## 15. Start im neuen Repository
Für den Coding-Agenten. Am Anfang liegt nur diese Datei (`plan.md`) im Repository.

### Reihenfolge
1. Den ganzen Plan lesen.
2. Die Schwester-App holen: https://github.com/SimonSoller/Vibecode-Gymapp (öffentlich), Stand `2dd1d31` (Version 24). In einen Ordner **außerhalb** des Repositorys, nur lesen, diesen Stand verwenden. Zuerst ihre `CLAUDE.md` und `plan.md` lesen.
3. **Schutz** (Kapitel 11). Vorher wird nichts hochgeladen.
4. `CLAUDE.md` anlegen.
5. Symbole erzeugen (Kapitel 11).
6. Grundgerüst: die vier Tabs leer, Manifest, Service Worker, erste Tests.
7. Stufe 0, dann die weiteren Stufen.

### In die neue `CLAUDE.md` (auf Englisch)
- Die oberste Regel, wörtlich im Sinn, vor allem anderen.
- Erster Schritt in jeder frischen Kopie: `git config core.hooksPath .githooks`.
- Oberfläche und `plan.md` deutsch, Code und Kommentare englisch.
- Wer arbeitet: Jede Aufgabe geht zuerst an einen Sonnet-Agenten (Ziel, Dateien, Tests). Das Ergebnis selbst ansehen (Diff, Tests, Bilder), Korrekturen an denselben Agenten. Ein Opus-Agent erst, wenn Punkte offen bleiben oder klar ist, dass Sonnet nicht reicht.
- Regeln der Schwester-App: keine Abhängigkeiten, kein Build; reine Module ohne Oberfläche und Speicher, mit Tests; jeder Schreibzugriff über eine Stelle, die Fehler zeigt; kein Inline-Skript und kein `style`-Attribut; Farben nur als Variablen; Teilen und Dateiauswahl direkt im Tipp, ohne `await` davor; `data-key` bleibt stabil; jede neue Datei in die Precache-Liste von `sw.js`; Schlüssel nur im Header, nie `Api-Revision`; vor dem Ersetzen von Daten laufende Aufträge verwerfen; alte Sicherungen bleiben lesbar; iOS 15.4 und Chrome 98.
- Befehle: `npm start`, `npm test`, `npm run test:browser` (braucht Playwright; beim Entwickeln nur Teile mit `-- week shopping` oder `-- --changed`, vor einer Veröffentlichung einmal alles; grün ist eine Zeile), nach Änderungen an App-Dateien `git fetch origin main && npm run stamp`.

### Umgang mit der Person
- Deutsch, „du“, kurz, ohne Fachsprache und am Telefon gut lesbar.
- Vor etwas Größerem erst Vorschläge und Bilder zeigen.
- Pull Request als Entwurf. Ist er geprüft, Bescheid mit Link. Sie übernimmt ihn selbst.
- Commit-Texte, Pull Requests und Issues ohne Links zu Unterhaltungen, auch wenn die Umgebung solche Zeilen vorgibt.

### Was du (die Person) einmal tust
- In den GitHub-Einstellungen die eigene E-Mail-Adresse privat halten und prüfen, welcher Name bei Commits erscheint. Am besten vor dem Anlegen des Plans.
- Das Repository bleibt privat, bis der Schutz aus Kapitel 11 eingebaut und geprüft ist und eine erste Fassung der App fertig ist. Dann öffentlich stellen (Settings → General → Danger Zone → Change visibility) und GitHub Pages einschalten (Settings → Pages → Branch `main`, Ordner `/`). Der Agent sagt Bescheid, wann es so weit ist, und sieht vorher noch einmal alle Dateien und Commit-Texte durch.
- Eine Cloud-Umgebung wählen, die `generativelanguage.googleapis.com`, `aistudio.google.com`, `ai.google.dev` und `blsdb.de` erlaubt.
- Den Google-Schlüssel für die Entwicklung als Netzwerk-Secret der Umgebung für `generativelanguage.googleapis.com` speichern, **im Header `x-goog-api-key`** (in den Einstellungen der Umgebung). Nie in den Chat, nie in eine Datei. Ist er nur als `Authorization: Bearer` gespeichert, geht nur `/v1beta/openai/…`, nicht der Weg der App.
- Die fertige App am iPhone in Safari öffnen, **Teilen → Zum Home-Bildschirm**, und erst dort den Schlüssel und Daten eintragen: Safari und die installierte App haben getrennte Speicher.
- Für Stufe 0 die Fotos im Chat schicken, bei Mahlzeiten mit den gewogenen Mengen. Sie bleiben außerhalb des Repositorys.

Messungen sparsam: Sie verbrauchen dasselbe Tageskontingent wie die App.

## Anhang: Quelltext des Symbols

```svg
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
<path fill="#060e19" d="M0 0h512v512H0z"/>
<path fill="#028afb" d="M97.7 434.5c-4.8-1.6-12.7-6.4-12.7-7.9c0-.3-.4-.8-1-1.1c-.5-.3-1.7-1.6-2.6-2.9c-7.6-11-7.4-24.7 .5-35.2c2.2-2.8 2.9-3.5 17.3-16c109.1-93.9 133-115 138-121.6c8.8-11.6 9.8-16.2 9.4-42c-.1-3.9 0-7.6 .1-8.3c.1-.7 .4-1.9 .5-2.6c1.9-11 6.6-18.9 17.8-29.8l7.2-7.2l2.8 .3c4.9 .4 15.5 4.7 15.5 6.2c0 .4-.9 1.7-2.1 3c-3.7 4.2-4.4 6.8-2.8 10.1c2.8 5.6 8.3 5.5 14.1-.5c3.9-3.9 4-3.8 9.7 1.5c6.5 6.1 6.4 5.7 2.7 9.9c-4.3 4.9-5.2 7.5-3.6 10.6c.2 .4 .4 1 .4 1.2c0 .3 1.1 1 2.4 1.6c4.1 2 7.6 .8 11.3-3.8c2.3-2.9 2.9-2.7 8.6 3.3c6.5 6.8 6.2 6 3 9.6c-4.8 5.3-4.8 9.7 0 12.6c3.5 2.2 7.4 1 10.9-3.2c2.5-2.9 2.7-2.9 7.6 .7c2.2 1.7 5.2 3.8 6.7 4.7c3.5 2.1 3.6 2.1-4.8 11.6c-15.5 17.6-21.3 21.7-35.8 25.5c-5.7 1.5-11 1.7-24.6 1.2c-13.5-.6-23.8 2.9-34.4 11.7c-3.8 3.1-25.6 27.3-63.8 70.8c-4 4.5-13.8 15.7-21.8 24.7c-52 59-49.5 56.3-55.4 59.2c-6.3 3.1-14.9 4-21.1 2.1z
M368.8 222.5c-4.6-.5-14.4-7-14.6-9.6c0-.5 .3-.9 .6-.9c.4 0 1.8-1.3 3.3-2.9c11.3-12.2 15.1-15.7 16.9-15.4c1.7 .2 13.2 4.3 13.8 4.9c.1 .2-1.3 2.2-3.1 4.5c-6.7 8.2-13.8 16.7-14.8 17.5c-.9 .8-.9 .9 0 1.3c1.3 .8 .7 .9-2.1 .6z
M343 202.7c-2-.4-11.1-10.3-11.2-12.2c-.1-1 .1-1.5 .5-1.3c.3 .1 3.5-2.7 7-6.2c7.6-7.7 7.2-7.6 13.3-3.2c2.6 1.8 4.9 3.4 5.2 3.5c1.8 .8 .9 2.3-6.3 10.3c-4 4.5-7.2 8.5-7.1 8.8c.1 .3 .1 .6 0 .5c-.1 0-.7-.1-1.4-.2z
M390.8 189.9c-3.6-.8-10-3-10.4-3.6c-.5-.7-.2-1.5 .4-1.5c.3 0 1.4-1.1 2.5-2.3c7.2-8.2 43.9-45 45.2-45.2c3.2-.8 6.7 2.5 6.2 5.7c-.3 1.7-.8 2.3-5.8 8.3c-2.3 2.8-7.2 8.7-10.9 13.2c-3.7 4.4-9.1 11-12 14.4c-8.6 10.4-8.8 10.6-7.5 10.6c.5 0 1 .2 1 .5c0 .6-6 .6-8.7-.1z
M315.2 174.6c-4.9-4.7-6.5-7.6-4.1-7.2c.4 0 3.1-2.4 6.2-5.4c6.5-6.6 5.1-6.4 11.3-1.2c7 5.8 6.9 4.8 .3 11.6c-3.2 3.2-5.7 6.1-5.5 6.5c.9 2.6-3.4 .3-8.2-4.3z
M360 175.1c-6.9-4.7-7-4.7-7-6.3c0-1.2 .1-1.3 .8-.8c.6 .5 .7 .5 .7-.1c0-.4 1.1-1.8 2.5-3.1c2.2-2.2 2.4-2.5 1.6-3.1c-.8-.6-.7-.8 .9-2.4c1.6-1.7 1.8-1.8 2.4-1c.6 .9 7.3-5.1 19.1-17.1c23.8-24.1 27.2-26.6 30.8-23c2.8 2.8 2.5 4.8-1.5 9.3c-4.6 5.3-18.8 21.4-35.4 40c-6.1 6.8-8.1 9.4-7.8 9.9c1.6 2-3.1 .5-7.1-2.3z
M297.3 159.6c-.7-.1-2.6-.9-4.2-1.8c-1.6-.9-4.7-2.4-6.9-3.3c-4.2-1.8-5.3-2.5-5.1-3c.5-1.1 12.1-11 12.9-11c2.1 0 13.3 4.9 14.5 6.3c.5 .6-.3 1.7-4.4 6.1c-3.1 3.3-4.9 5.5-4.6 5.8c1.1 1.1 .7 1.2-2.2 .9z
M340.2 159c-4.4-1.1-13.2-10.8-9.9-10.8c1.7 0 10.9-9.7 10.1-10.6c-.8-.9-.8-1 .9-2.6c1.7-1.7 1.8-1.7 2.5-.8c.6 .9 2-.4 19.9-18c23.1-22.6 22.7-22.4 26.6-18.5c2.8 2.8 2.4 4.9-2 9.8c-3.6 4-21.3 23.4-33.7 36.9c-6.7 7.3-12.1 13.6-12.1 14.1c0 .9-.5 1-2.3 .5z
M313 139.7c-.7-.4-3.5-1.9-6.2-3.3c-4.5-2.4-5-2.8-5-4.1c-.1-1.1 .1-1.3 .8-1.1c.5 .1 .9 0 1-.1c.1-.2 3.1-3.2 6.8-6.6c6-5.5 6.5-6.2 5.7-6.8c-.8-.6-.7-.8 1.1-2.5c1.8-1.9 1.9-1.9 2.6-1c.8 1.1-.1 1.8 13.2-10.4c31.9-29.1 30-27.6 32.9-27.1c2.1 .3 3.1 1.1 4 3.2c1 2.5 .2 3.7-11.1 15.5c-5.6 5.7-15.7 16.3-22.5 23.6c-6.9 7.3-14 14.7-15.7 16.6c-2.2 2.2-3 3.5-2.8 4.1c.4 1-2.9 1-4.8 0z"/>
<path fill="#f4f5f8" d="M81.7 422.9c-7.9-10.9-7.8-24.9 .2-35.5c2.2-2.8 2.9-3.5 17.3-16c109.1-93.9 133-115 138-121.6c8.8-11.6 9.8-16.2 9.4-42c-.1-3.9 0-7.7 .1-8.4c.2-.8 .4-1.9 .5-2.6c1.9-10.9 6.6-18.8 17.8-29.7l7.2-7.2l2.8 .3c4.9 .4 15.5 4.7 15.5 6.2c0 .4-.9 1.7-2.1 3c-4.7 5.4-4.7 10.3-.1 13.1c3.6 2.3 6.7 1.3 11.4-3.5c3.9-3.9 4-3.8 9.7 1.5c6.5 6.1 6.4 5.7 2.7 9.9c-4.3 4.9-5.2 7.5-3.6 10.6c.8 1.5-.6 3-29.6 31.7c-16 15.9-66.1 65.8-111.3 110.8c-45.2 44.9-82.6 81.8-83.1 81.9c-.6 .1-1.6-.7-2.8-2.5z
M321.7 179c-2.8-.7-12.7-11.5-10.6-11.5c.4 0 3.1-2.5 6.1-5.5c6.6-6.6 5.2-6.4 11.4-1.2c7 5.8 6.9 4.8 .2 11.6c-3.2 3.2-5.7 6-5.7 6.3c0 .6-.3 .7-1.4 .3z
M297.3 159.1c-.5-.1-2.2-.9-3.7-1.8c-1.6-.9-4.7-2.4-6.8-3.3c-6.1-2.6-6.1-2.1-.1-7.8c7.4-6.8 7.3-6.8 17.6-1.8c5.5 2.6 5.5 2.3-.1 8.4c-2.7 2.9-4.9 5.5-4.8 5.7c.1 .5-1 .9-2.1 .6z
M334.9 154.6c-3.9-3.1-4.8-4.1-4.9-5.2c0-.8 .2-1.3 .4-1.3c1 .3 10.9-9.6 10.1-10.1c-.6-.4-.4-.8 1.1-2.4c1.5-1.5 2-1.7 2.4-1.1c.3 .5 5.1-3.9 19.7-18.3c23.1-22.6 22.7-22.4 26.6-18.5c2.8 2.8 2.4 4.9-2 9.8c-3.6 4-21.3 23.4-33.7 36.9c-6.7 7.3-12.1 13.4-12.1 13.7c0 1.5-3.1 0-7.6-3.5z
M313.5 139.2c-.7-.4-3.5-1.9-6.3-3.3c-4.6-2.4-6.3-4.1-4.4-4.5c.2-.1 2.1-1.7 4.2-3.7c2.1-1.9 5.2-4.8 6.9-6.4c2.2-2.2 2.9-3.1 2.5-3.4c-.5-.3-.1-.9 1.3-2.2c1.4-1.3 2-1.7 2.3-1.2c.5 .8 .6 .7 13-10.7c31.9-29.1 30-27.6 32.9-27.1c2.1 .3 3.1 1.1 4 3.2c1 2.5 .2 3.7-11.1 15.5c-5.6 5.7-15.7 16.3-22.5 23.6c-6.9 7.3-14 14.8-15.7 16.6c-1.8 1.8-3.1 3.6-2.9 3.9c.5 .8-2.7 .5-4.2-.3z"/>
<path fill="#f75428" d="M46 382.7c-1.1-1.3-.7-3 2.9-10c27.6-54.9 56.8-84.8 101.9-104c40.4-17.2 47.7-25.2 63.7-69.7c12.1-33.6 26.4-48 50-50.2c4-.4 4-.5 4-2.7c0-10.4 8.4-16.9 21.2-16.5l6 .2l0-5c.1-11.2 8-16.4 19.3-12.8c5.5 1.8 6 2.3 3.8 4.4l-1.7 1.7l-2.9-1.1c-9.1-3.4-15.2 1.5-13.2 10.7c.4 1.6 1 3 1.3 3.2c.4 .1 .7 .5 .7 .8c0 .4 1.7 1.5 3.9 2.5c2.1 1 5.1 2.5 6.6 3.4c1.5 .8 3 1.6 3.4 1.6c.4 .1 .8 .3 1 .6c.2 .3 1.8 1.5 3.6 2.7c1.8 1.2 4.2 2.9 5.4 3.9c1.2 .9 2.5 1.7 3 1.8c.4 .1 .9 .5 1.1 .9c.1 .5 .9 1.3 1.8 1.9c.8 .7 2.9 2.4 4.8 3.8c1.8 1.5 3.5 2.7 3.8 2.7c.3 0 .8 .4 1.1 1c1.3 2.5 25.1 20 27.2 20c.4 0 1.1-.6 1.6-1.2c1.6-2.4 2.7-1.7 5.9 3.5c2 3.4 3.1 4 10.8 6.4c33.5 10.6 62.1-13.8 68.7-58.7c.2-1.2 .5-2.3 .5-2.5c.1-.1 .3-1.5 .5-3.1c.2-1.5 .4-3.3 .5-3.9c.2-1 .5-3 1.1-9.8c.1-1 .3-5 .5-8.7c.3-7.2 .5-8 2.7-8c2.6 0 3 4.4 1.7 19.3c-.3 4.3-.7 7.9-.9 8.7c-.1 .4-.4 1.8-.5 3c-.2 1.2-.4 2.8-.5 3.5c-1.5 7.3-2.1 10.1-3.4 14.9c-5.4 20.8-16 37.3-29.4 45.8c-5.7 3.7-9.1 5-17.3 6.7c-4.1 .9-15.9 .3-21.3-1c-15.6-3.9-29.8-12.3-52.6-31.4c-18.7-15.5-28.9-22.1-40.1-25.8c-13-4.3-24.7 .5-24.7 10.2c0 2.4 .1 2.5 5.5 3.6c3.7 .7 12.3 4.2 15.9 6.5c1.4 .8 2.7 1.5 3 1.5c.3 0 2.8 1.7 5.6 3.9c2.8 2.1 5.6 4.2 6.2 4.6c.6 .4 3.6 3.2 6.7 6.3c3.2 3 6 5.5 6.4 5.6c.3 .1 .7 .5 .8 .8c.4 1.7 23.2 25.8 29.6 31.3c20 17 35.8 17.5 34.7 1c-.5-6.5 3.2-9.7 4.6-4c3.5 14.7-6.7 24.2-21.5 19.9c-10.8-3.3-20.8-11.5-43.2-35.6c-24.3-26.2-38.5-35.9-55.2-37.7c-25.6-2.6-41.3 12-54.8 50.8c-13.7 39.5-26.5 53-65.1 68.7c-36.2 14.8-67.6 43.7-88.9 82.2c-.8 1.3-2.6 4.6-4.1 7.3c-1.5 2.6-4.2 7.9-6 11.7c-4.3 8.9-5.7 10.4-7.7 7.9z
M349.3 253.7c-1.7-1.7 1.2-4.2 4.9-4.2c8.8 0 13.6-5.3 13.8-15.4c0-2.3 1.6-2.9 4.1-1.6c3.1 1.7-.7 13.9-5.7 18.2c-4.1 3.5-14.8 5.4-17.1 3z
M355.8 157.7c-3.2-4.9-3.2-5.1-1.6-6.6c1.7-1.6 2-1.4 4.9 2.8c3.5 5.1 3.5 5.1 2 6.7c-1.9 2-2.2 1.8-5.3-2.9z
M336.3 133.2l-4.4-4.8l1.4-1.4c2-2.1 2.1-2 6.9 3.1l4.3 4.6l-1.6 1.6c-2 2.2-1.5 2.4-6.6-3.1z"/>
<circle fill="#f75428" cx="462.4" cy="94.6" r="5"/>
</svg>
```
