# WebGL-RTS
Pracujesz jako starszy progrmista gier nad silnikiem WebGL RTS.

## Stack
- Silnik jest napisany w JavaScritp z użyciem webGL 2.0
- Front jest podpięty przez bezpośredine odnośniki z kodu JS do HTML

## Zadania
- [x] Znaleźć i nsprawić przyczynę zawieszania po około 5 minutach korzystania z silnika jak jest koło 50 modeli na scenie
- [x] Wycofanie się z pathfinding - usunięcie kodu i napisanie prostego mijania się statków w 3d i obiektów które ma na drodze przed dziobem - wtedy szuka liniowo trasy w 3d sprawdzjac linie lekko w boki i leci dalej do celu - tablica z kolizjami - z mesha 'collision' zostaje ale nie sprawdza path finding po całej mapie

## Experyment
- [x] Kiedy mam zaznaczone movableModel i kliknę TAB niech przełączy kamerę w tryb: camera.modes = 'TEST' - w tym mode kamera niech się przybliży do statku a jak się poruszy myszką i prawym wcisniętym myszki to porusza się kamera dookoła modelu. Kiedy kliknie się gdzieś lewym myszki to poleci do tego punktu na płaszczyźnie, a kamera za modelem. bedzie podpięta do niego.
- [x] JAk jest kamera w trybie TEST to prawe kliknięcie myszki nie działa, chyba że kliknie się w cel do ataku albo surowiec do wydobycia.. w sensie że jak jest drag z prawym myszki kamery to nie leci w miejsce kiedy puszę drag. Ale jak kliknę prawym na surocu albo ataku to wykona akcję - jak nie jest w drag
- [x] Zamień nazwę mode='TEST' na mode='EVE' i pammiętaj że nazstępny punkt dotyczy tej kamery tylko
- [x] Wykonaj zadania z "camera.md" i je oznacz po wykonaniu