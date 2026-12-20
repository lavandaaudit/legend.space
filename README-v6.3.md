# LEGENDA SPACE v6.3 — ТІЛЬКИ ТВОЇ КОРАБЛІ, БЕЗ ЗАЙНОГО НЕБА

## Що змінилося проти попередньої версії

1. **Прибрано `sci-fi-retro-starfighter.glb`** — пірати знову на процедурних
   Cutlass/Vulture (флот v3), як і було. Жодних посилань на файл у коді.
2. **Прибрано `ultimate-star-wars-fleet.glb`** — нарізку флоту (_splitFleet)
   видалено повністю; кораблі націй у трафіку знову процедурні.
3. **Прибрано Чумацький Шлях** (MilkyWay) — він погано виглядав на
   мобільних. Імпорт, створення й оновлення викинуті з `space.js`; небо
   лишилось з туманностями, зорями, галактиками і Сонцем.
4. Лишаються **лише дві твої моделі**:
   * `second-hand-star-fighter.glb` — корабель гравця (політ + спрайт на космодромі)
   * `shuttle-typ-15.glb` — уесь цивільний трафік (12 човників)

## Файли з архіву → в корінь репозиторію

```
js/shipfiles.js                                  → js/shipfiles.js
js/space.js                                      → js/space.js
js/space-extras.js                               → js/space-extras.js
js/iso.js                                        → js/iso.js
js/main.js                                       → js/main.js
assets/models/ships/second-hand-star-fighter.glb → assets/models/ships/
assets/models/ships/shuttle-typ-15.glb           → assets/models/ships/
```

## Що ВИДАЛИТИ з репозиторію (zip не може видаляти)

```
js/world/MilkyWay.js                                  ← видалити
assets/models/ships/sci-fi-retro-starfighter.glb      ← НЕ ДОДАВАТИ / видалити
assets/models/ships/ultimate-star-wars-fleet.glb      ← НЕ ДОДАВАТИ / видалити
assets/models/ships/1                                 ← сміттєвий файл, можна видалити
```
`js/world/MilkyWay.js` після цих правок нізвідки не імпортується — гра
працюватиме й без видалення, але файл мертвий, краще прибрати.

## Перевірено в браузері

* `window.__shipGLTF.state` → `{"hero":"ready","trade":"ready"}` — тільки дві ролі
* консоль без помилок; пірати й трафік спавняться як раніше
* мобільний вид 390×844: небо чисте, без смуги Чумацького Шляху, HUD ок

## Ліцензії (для README репозиторію)

```
«Second Hand Star Fighter» by just_polygons (CC-BY 4.0)
«Shuttle Typ 15» by riker446 (CC-BY 4.0)
```
