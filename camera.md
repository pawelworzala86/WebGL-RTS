# EVE Camera (`mode = 'EVE'`) & Basic Controls

## Camera State & Math
- [x] Zdefiniować model stanu kamery dla `mode = 'EVE'`
  - `pivot` (`vec3`), `yaw`, `pitch`, `distance`, `minDist` / `maxDist`, `damping`, `targetId`
- [x] Policzyć pozycję kamery z układu sferycznego w `gl-matrix`
  - `offset` z `yaw`/`pitch`/`distance` -> `eye = pivot + offset`, `mat4.lookAt(view, eye, pivot, up)`
- [x] Dodać tłumienie (exponential damping) dla orbitowania i zoomu
  - `dt`-safe lerp dla `distance` i `pivot`, clamp `pitch` w `(-PI/2 + eps, PI/2 - eps)`

## Input & Interaction
- [x] Rozdzielić drag (obrót) od click (wybór / akcja)
  - próg pikseli (np. `4-6 px`) na LMB/RMB, blokada menu kontekstowego przy dragu
- [x] Podpiąć zoom na kółku myszy z logarytmicznym lub proporcjonalnym krokiem
  - krok zależny od aktualnego `distance`, aby blisko statku nie przeskakiwać
- [x] Zaimplementować Look At / Focus Target (przełączanie pivotu)
  - śledzenie własnego statku, wybranej asteroidy lub wraku z płynnym przejściem

## Ship Steering
- [x] Wdrożyć podstawowe sterowanie statkiem w stylu EVE/RTS
  - `Orbit`, `Approach`, `Keep at Range`, `Stop` (spacja/X) + opcjonalny ręczny thrust/yaw

## Integration & Edge Cases
- [x] Ujednolicić raycasting z aktualnymi macierzami `view`/`proj`
  - unproject kursora -> promień w świecie -> test kolizji z sferą/AABB celu
- [x] Obsłużyć utratę fokusu i skoki `dt`
  - clamp `dt` (np. max `0.05s`), reset flag `dragging` na `blur`/`pointercancel`