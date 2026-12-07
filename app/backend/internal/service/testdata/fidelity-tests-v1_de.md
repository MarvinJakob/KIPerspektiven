# Fidelity Tests

*Stand: 7. Dezember 2026.*

## Hält sich die KI eigentlich an das, was wir bestellt haben?

Beginnen wir mit der heißen Aussage, die in manchen Entwicklungsteams die Kaffeepause verlängert: *"Eine KI programmiert inzwischen besser als die meisten Menschen."* Sie kennt mehr Bibliotheken, als wir jemals installieren werden, schreibt schneller, als wir lesen können, und liefert auch am Freitag um 16:45 Uhr noch ordentlich eingerückten Code. Nur arbeitet sie völlig anders als wir. Und wer anders arbeitet, macht auch andere Fehler.

Menschen vertippen sich, vergessen eine Klammer oder kopieren den falschen Block. Solche Fehler sehen wenigstens aus wie Fehler. KI-Code dagegen ist aufgeräumt, freundlich kommentiert und tritt mit der Gelassenheit eines Menschen auf, der noch nie eine Rückfrage vom Fachbereich bekommen hat. Seine Schwächen sitzen an Stellen, an denen wir bei so viel Ordnung gar nicht suchen. Deshalb ändert sich die Perspektive, aus der wir testen.

Strengere Regeln braucht es dafür keine. Bei gleichem Risiko gilt für KI-Code derselbe Maßstab wie für Code von Menschen. Einer doppelt ausgeführten Überweisung ist es herzlich egal, wer die verantwortliche Zeile geschrieben hat. Es bleibt bei dem alten Satz: *"Gute Qualität ist, wenn du deine Risiken im Griff hast."* Unpraktischerweise hat bisher kein Projekt genug Zeit gehabt, jede Eventualität abzusichern. Wir müssen uns auf einige wenige Qualitätsmerkmale konzentrieren. Also lohnt es sich, genau hinzusehen, wo eine KI typischerweise danebengreift.

// Dieser Block ist ein Beispiel und soll grafisch anders dargestellt werden. So wie der "Stell dir vor" Block im Vibe Coding Artikel.
## Vier Arten, sehr überzeugend falsch zu liegen

Nehmen wir einen Onlineshop und eine Anforderung, wie sie in jedem Backlog stehen könnte: „Kunden sollen ihre Bestellung stornieren können.“ Ein Satz, der direkt viele Fragen aufwirft. Die erste beantwortet die KI gleich selbst. Sie legt Anforderungen aus und trifft Annahmen, wo etwas unklar oder gar nicht spezifiziert ist. Darf man stornieren, wenn das Paket schon im Lieferwagen liegt? Die Anforderung schweigt dazu, also entscheidet die KI großzügig: *selbstverständlich. ;)* 

Dann sind da die Randfälle, die von der KI gerne mal übersehen werden. Der Standardablauf funktioniert tadellos, bis jemand eine leere Bestellung storniert, bis ein alter Datensatz von 2019 auftaucht, dessen Format niemand mehr erklären möchte, oder bis ein ungeduldiger Kunde zweimal auf „Stornieren“ klickt und sein Geld zweimal zurückbekommt. Das ist Kundenbindung, wenn auch eine teure.

Die dritte Art betrifft Schnittstellen. Der Code ruft den Zahlungsdienst mit einem Parameter auf, den es wirklich gibt, allerdings erst in einer Bibliotheksversion, die bei uns noch nicht installiert ist. Die KI hat die Dokumentation gründlich gelesen, nur eben die von übermorgen. 

Und schließlich die halbe Änderung: Die Oberfläche blendet den Stornieren-Knopf nach dem Versand pflichtbewusst aus. Die API nimmt die Stornierung weiterhin entgegen, von jedem, der ihre Adresse kennt.

Alle vier Fälle haben etwas gemeinsam. Der Code tut etwas Plausibles. Er tut nur etwas anderes als das, was wir gemeint haben.

// Block Ende

## Erst die Anforderung, dann der Code

Je mehr Entwicklungsaufgaben wir automatisieren und der KI überlassen, desto mehr zahlt sich ein unspektakuläres Vorgehen aus: Wir leiten das erwartete Verhalten aus den Akzeptanzkriterien ab und halten es fest, bevor die erste Zeile Code entsteht. Die Tests dazu darf die KI gerne selbst schreiben. Es gibt nur einen Haken. Leitet sie Code und Tests aus derselben falschen Annahme ab, sind beide zusammen grün. Das ist ungefähr so aussagekräftig wie ein Schüler, der seine Klassenarbeit selbst korrigiert und sich über die glatte Eins freut. Deshalb kommt das Soll aus der Anforderung, und es steht fest, bevor die Lösung existiert, die es prüfen soll.

Wer schon einmal mit Softwaretests zu tun hatte, kennt die Testpyramide.

![Testpyramide mit drei Ebenen: unten Feature (Unit Tests), in der Mitte Integration und System, an der Spitze Acceptance.](grafiken/testpyramide.png)

Ganz unten liegt das breite Fundament aus Unit Tests, die einzelne Funktionen prüfen. Darüber folgen Integrations- und Systemtests, die sich ansehen, ob die Features der Software im Zusammenspiel funktionieren. An der Spitze steht der Abnahmetest: Der Nutzer prüft, ob die Umsetzung seinen Erwartungen entspricht.

Die technischen Ebenen dieser Pyramide übernimmt immer häufiger die KI. Tests schreiben, ausführen, Fehler beheben und wieder von vorn: Fleißiger macht das niemand, klagloser auch nicht. Damit verschiebt sich die Frage, die uns beschäftigt. Ob der Code läuft, kann die KI recht gut selbst klären. Wir wollen sicherstellen, dass sie sich an unsere Anweisungen hält und dass sich das System entlang der Route entwickelt, die wir in den Anforderungen beschrieben haben.

## Leitplanken für die Route

Stellen wir uns die Entwicklung als Strecke vor, auf der es Feature um Feature vorangeht. Ein Agent fährt diese Strecke sehr zügig. Er fährt auch dann sehr zügig weiter, wenn er vor drei Kilometern falsch abgebogen ist.

![Die Entwicklung der Features verläuft als Pfeil nach rechts oben, links und rechts davon begrenzen Fidelity Guardrails die Route.](grafiken/fidelity-guardrails.png)

Dafür gibt es Fidelity Tests, auf Deutsch etwa Treue-Tests.
// Beispielblock
*Das Wort kennen manche noch von der Stereoanlage: High Fidelity, die Klangtreue. Die Anlage soll wiedergeben, was aufgenommen wurde, und möglichst keine eigene Interpretation von Beethoven beisteuern. Dasselbe erwarten wir von den Agenten, die unseren Code schreiben.*
// Beispielblock Ende
Fidelity Tests überprüfen, ob sie die vorgegebene Richtung eingehalten haben. Sie stehen wie Leitplanken links und rechts der Route und melden sich, sobald die Umsetzung von den Anforderungen wegdriftet.

Die eigentliche Arbeit steckt dabei in der Analyse, lange vor dem ersten Testlauf. Tut unsere Software etwas, wovon wir einen Mehrwert haben? Und woran würden wir das erkennen? Wer diese beiden Fragen für eine Anforderung nicht beantworten kann, hat noch kein Testproblem. Er hat eine Anforderung, die noch nicht fertig ist.

## KI Test Pyramide²

Wenn die KI die technische Fleißarbeit erledigt, verändert sich auch das Bild vom Testen.

![Raute mit zwei Hälften: unten Feature mit der Spitze Technical excellence, oben Fidelity mit der Spitze User Acceptance.](grafiken/fidelity-raute.png)

Die untere Hälfte gehört den Feature-Tests. Mit technischer Exzellenz klärt die KI, ob die Software sauber gebaut ist. Die obere Hälfte gehört der Fidelity und bereitet das System auf die Abnahme durch den Nutzer vor. Fidelity Tests klären, ob gebaut wurde, was in den Anforderungen steht. Dabei wird es immer wichtiger, Menschen in der Entwicklung zu haben, die genau beschreiben können, was sie eigentlich benötigen.

Für den Nutzer bedeutet das eine angenehme Arbeitsteilung. Er bekommt ein System übergeben, in dem er nicht mehr nach doppelten Erstattungen und vergessenen Randfällen suchen muss. Er prüft es lediglich gegen seine Erwartungshaltung: Ist es das, was ich mir vorgestellt habe? Diese Frage bleibt bei ihm. Sie ist allerdings deutlich angenehmer zu beantworten, wenn auf dem Weg dorthin schon jemand aufgepasst hat, dass die KI nicht nach Gefühl abbiegt.