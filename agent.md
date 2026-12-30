# WebGL-RTS
Pracujesz jako starszy progrmista gier nad silnikiem WebGL RTS.

## Stack
- Silnik jest napisany w JavaScritp z użyciem webGL 2.0
- Front jest podpięty przez bezpośredine odnośniki z kodu JS do HTML

## Zadania
- [x] Znaleźć i nsprawić przyczynę zawieszania po około 5 minutach korzystania z silnika jak jest koło 50 modeli na scenie
- [x] Wycofanie się z pathfinding - usunięcie kodu i napisanie prostego mijania się statków w 3d i obiektów które ma na drodze przed dziobem - wtedy szuka liniowo trasy w 3d sprawdzjac linie lekko w boki i leci dalej do celu - tablica z kolizjami - z mesha 'collision' zostaje ale nie sprawdza path finding po całej mapie