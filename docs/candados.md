# Candados de losupe.com

> Regla global: lo que se rompió y volvió a funcionar queda **trancado con candado** (una prueba que
> se pone en rojo si se reintroduce el error) y **documentado aquí** para que otra sesión, sin memoria,
> pueda repararlo sola. Antes de un rollback, un revert o una actualización grande de paquetes, se lee
> este archivo y se comprueba que cada candado sigue puesto.

Cómo comprobar todos a la vez:

```bash
cd /Users/windocellc/losupe.com && npm run verify && npm run test:e2e
```

---

## 1. Las sugerencias del buscador quedaban DEBAJO de la foto de la nota principal (celular)

- **Cómo se veía (23 ago 2026, celular de Richard, navegador con modo oscuro forzado):** al escribir en
  el buscador del frente, la lista de sugerencias aparecía pero la foto de la nota principal se pintaba
  por encima de ella; solo se leía la primera sugerencia.
- **Causa real:** la lista vivía DENTRO del hero (`position:absolute; z-index:50` dentro de la sección
  del video). Los navegadores que fuerzan modo oscuro meten `filter: invert(1) hue-rotate(180deg)` al
  hero y a las fotos (por eso las fotos se ven normales y el resto invertido). Un `filter` convierte al
  hero en un **contexto de apilamiento** cerrado: el `z-index:50` ya solo vale dentro del hero, y la
  foto de abajo (otro contexto, pintado después) queda encima. En Chrome/Safari normales no se notaba.
- **Qué se hizo:** `src/components/SearchBox.tsx`
  - Escritorio: la lista se pinta con `createPortal(list, document.body)` con `position:absolute`
    (coordenadas medidas desde la caja: `measure()`) y `z-[1000]`. Se vuelve a medir al hacer scroll o
    cambiar el tamaño. Ningún contenedor del hero puede taparla ni recortarla.
  - Celular (`max-width: 767px`, hook `useMediaQuery` en `src/lib/use-media.ts`): al tocar la caja se
    abre una **hoja a pantalla completa** (`role="dialog"`, `fixed inset-0 z-[1000]`, también en portal)
    con su propia caja, la lista y el botón de cerrar. En la página de resultados (`autoFocus`) no se
    abre sola.
  - El clic fuera cierra la lista, pero ignora clics dentro del portal (`listRef`).
- **Commit donde quedó funcionando:** el que acompaña a este documento (`feat: frente de celular tipo
diario…`, 23 ago 2026).
- **Candado (prueba en rojo comprobada):** `tests/e2e/smoke.spec.ts` → «buscador del frente: escribe y
  sugiere sin enviar». Antes de escribir, la prueba **inyecta el mismo `filter` del modo oscuro forzado**
  al hero y a las fotos; luego exige que (a) en escritorio la lista sea hija directa de `<body>` y (b)
  en escritorio y celular `document.elementFromPoint` en el centro de la primera sugerencia caiga dentro
  de la lista/hoja. Se comprobó que con la lista otra vez dentro del hero la prueba falla
  (`Expected "BODY" Received "DIV"` y las 9 opciones tapadas).
- **Qué NO tocar:** no devolver la lista al `<form>`; no quitar el portal «porque en mi navegador se ve
  bien»; no poner `overflow-hidden`, `transform` ni `filter` en ancestros de la caja pensando que no
  afecta (afecta al portal solo si se pone en `body`).

## 2. La barra fija (logo/menú en celular, botonera en escritorio) dejaba de verse al bajar

- **Cómo se veía:** al desplazar la página, la barra con el logo se iba con el contenido; en celular
  uno se quedaba sin marca a la vista (Richard sintió que «estaba dentro de Mercatren» al ver la foto
  de esa nota sin el logo arriba).
- **Causa real:** `position: sticky` solo pega **dentro de su padre**. Las barras estaban dentro de un
  `<header>` envolvente: en cuanto el `<header>` salía de la pantalla, las barras se iban con él.
- **Qué se hizo:** `src/components/Header.tsx` devuelve un fragmento: `<header>` (barra del logo,
  `sticky top-0 z-40` en celular, `md:static`) y `<Botonera>` (`md:sticky md:top-0 md:z-40`) son hijos
  DIRECTOS de `<body>` (el layout pone `<Header/>` justo dentro de `<body>`).
- **Candado:** `tests/e2e/smoke.spec.ts` → «celular: barra fija con logo, menú hamburguesa y
  secciones» baja 1200 px y exige que el enlace del logo siga `toBeInViewport()`.
- **Qué NO tocar:** no envolver `<Header/>` en un `<div>` ni en otro `<header>` en `layout.tsx`; no
  poner `overflow` en `<body>`/`<html>`.

## 3. Base de datos vacía en producción → 500 (23 ago 2026)

- **Cómo se veía:** `losupe.com/es` devolvía 500 recién publicado.
- **Causa:** el esquema no se había aplicado en la D1 del sitio (YaDominios no corre `schema.sql` solo).
- **Qué se hizo:** `worker.ts` + `src/lib/schema-guard.ts`: en la primera petición el worker aplica
  `schema.sql` (incrustado en `src/lib/schema-sql.ts` por `npm run schema:embed`) y siembra el contenido
  (`src/lib/seed-content.ts`), con huella en `settings.schema_hash` y marcas `seed:<id>:<hash>`. Todo
  idempotente (`IF NOT EXISTS`, `INSERT OR IGNORE`).
- **Candado:** `tests/unit/schema-guard.test.ts` y la e2e «/__health reporta la base en verde»
  (`/__health` → `ok:true`, `schema.hadTables`, semillas `seeded:true`).
- **Qué NO tocar:** no quitar el guardián «porque ya está creada la base»; no meter `;` dentro de
  textos en `schema.sql`; contenido largo va por semillas, no en `schema.sql`.

## 4. Índice de búsqueda (FTS5) vacío o ausente

- **Cómo se vería:** el buscador sin sugerencias o sin acentos/sinónimos.
- **Qué se hizo:** `schema.sql` crea `articles_fts`; `worker.ts` reconstruye el índice cuando cambia el
  esquema o entra una semilla (`rebuildSearchIndex`); `src/lib/search-guard.ts` lo rellena en la
  primera búsqueda si está vacío; si FTS fallara, `searchSmart` cae a `LIKE` con sinónimos.
- **Candado:** `tests/unit/search.test.ts` y la e2e «buscador: sugerencias, sinónimos y acentos»
  (`btc` → Bitcoin, `dolar` → dólares, `mer` → Mercatren, `q` vacío → 400).
- **Qué NO tocar:** la tokenización `unicode61 remove_diacritics 2`; las claves de `search.*` en
  `src/i18n/{es,en}.ts` deben existir en ambos idiomas (hay prueba de paridad).

## 5. El panel `/panel` no debe pasar por la redirección de idioma

- **Cómo se vio (23 ago 2026, en local):** `/panel/entrar` redirigía a `/en/panel/entrar` y salía la
  portada pública con 404 de Next; el login nunca cargaba.
- **Causa:** `src/lib/lang-redirect.ts` manda toda ruta sin `/es` o `/en` al idioma del navegador; el
  panel no lleva prefijo de idioma (usa cookie `panel_lang`).
- **Qué se hizo:** `/panel` está en `SKIP_PREFIXES` (junto con `/media/`, `/datos/`, `/__health`…).
- **Candado:** `tests/unit/agent.test.ts` → «las rutas de descubrimiento no se redirigen por idioma»
  incluye `/panel`, `/panel/entrar`, `/panel/accion/entrar`, `/media/...`, `/datos/buscar`; y la e2e
  «panel: sin sesión manda a entrar…».
- **Qué NO tocar:** no agregar páginas nuevas fuera de `[lang]` sin sumarlas a `SKIP_PREFIXES`.

## 6. Modelos de imagen caros: bloqueados en código

- **Por qué existe:** dos facturas desastrosas ($500+ y $200+) en otros proyectos por modelos caros.
- **Qué se hizo:** `src/lib/robot/model-guard.ts`: lista blanca (Seedream 4 $0.03, Flux Schnell,
  Pexels $0) con tope $0.05 por imagen, lista negra explícita (gpt-image, DALL·E, Imagen, Flux Pro,
  Ideogram v2/v3, Recraft, SD3, Midjourney…) y `assertImageModelAllowed()` delante de cada llamada en
  `images.ts`. Tope diario `settings.daily_budget_usd` con `assertBudget()` antes de cada nota.
- **Candado:** `tests/unit/robot-core.test.ts` → «bloqueo de modelos caros»: cada modelo de la lista
  negra lanza `ModelBlockedError`, uno desconocido también, y ningún modelo de la lista blanca supera
  el tope; `tests/unit/robot-pipeline.test.ts` → con el tope gastado la corrida se salta.
- **Qué NO tocar:** no agregar modelos a la lista blanca sin autorización escrita de Richard con el
  costo por imagen; no quitar el `assert` «porque el panel ya valida».

## 7. La barra lateral del panel no puede vivir dentro de un encabezado con `backdrop-blur`

- **Cómo se vio (23 ago 2026, al rediseñar el panel):** la barra lateral aparecía pintada pero los
  enlaces no se podían tocar: los clics los interceptaba el bloque del logo o el de abajo, y la
  navegación quedaba muerta.
- **Causa real (la misma familia del candado 1):** `backdrop-filter` (la clase `backdrop-blur`) en el
  encabezado convierte a ese encabezado en el **marco de referencia** de los elementos con
  `position: fixed` que estén dentro. La barra, que debía medir la altura de la pantalla, quedó
  encerrada en los ~60 px del encabezado y todo se solapó.
- **Qué se hizo:** `src/components/panel/PanelShell.tsx` pinta `<PanelSidebar>` **fuera** del
  `<header>`, como hijo directo del contenedor raíz; el encabezado usa fondo sólido (`bg-paper`) en
  vez de `backdrop-blur`; y el botón de menú de celular es `fixed` en la esquina, con el encabezado
  dejándole sitio (`pl-16`).
- **Candado:** `tests/e2e/smoke.spec.ts` → «panel: sin sesión manda a entrar…» navega **haciendo
  clic** en «Encargos» dentro de la barra lateral (en celular la abre antes) y comprueba
  `aria-current="page"`. Si la barra vuelve a quedar atrapada, el clic falla y la prueba se pone roja.
- **Qué NO tocar:** no metas `backdrop-blur`, `filter` ni `transform` en ancestros de algo `fixed`.
  Si hace falta el efecto, el elemento fijo se saca de ese subárbol (o se pinta en un portal).

## 8. El sitemap no puede caerse ni llegar «vacío» a Google

- **Cómo se vio (23 ago 2026):** Search Console mostró `https://losupe.com/sitemap.xml` con
  **«No se ha podido obtener»** y 0 páginas descubiertas.
- **Causa real:** el sitemap en sí estaba bien (XML válido, 57 URLs, robots lo declara). Google lo
  leyó **durante uno de los redespliegues del día** —ese día se publicó siete veces— y en esos
  segundos el sitio no responde. Riesgo de fondo: el sitemap se arma consultando la base, así que un
  fallo de la base devolvía **500** y Google lo habría marcado igual.
- **Qué se hizo:**
  1. `src/app/sitemap.ts`: si la base falla, **no revienta**: sale con las páginas fijas (portada,
     secciones, legales, «Publica tu noticia») y deja el fallo en el registro (`console.error`), no
     en silencio.
  2. Se agregaron `/es/publica` y `/en/publish`, que faltaban.
  3. `worker.ts`: `sitemap.xml`, `news-sitemap.xml`, `robots.txt` y `llms.txt` se sirven con
     `Cache-Control: public, max-age=600, stale-while-revalidate=86400` y **sin la cabecera `Vary`
     de Next** (`rsc, next-router-state-tree…`), que no pinta nada en un XML y confunde a las cachés
     y a algunos rastreadores.
- **Candado:** `tests/e2e/smoke.spec.ts` → «los mapas del sitio son válidos para Google»: 200,
  tipo XML, empieza por `<?xml`, sin URLs repetidas, sin `&` sin escapar, sin rutas bloqueadas por
  robots, con la portada, las secciones y las páginas de venta dentro, `max-age=600` y **sin `Vary`**;
  además comprueba el news-sitemap y que robots.txt declare los dos mapas.
- **Qué NO tocar:** que el sitemap nunca dependa de que la base responda para devolver 200. Si se
  agrega una página pública nueva, se agrega también aquí (la prueba lo exige para las de venta).
- **Nota operativa:** después de publicar varias veces seguidas conviene reenviar el sitemap en
  Search Console; Google reintenta solo, pero el reenvío acelera.

## 9. Añadir una columna a una tabla que ya existe

- **Cómo se vio (23 ago 2026):** al dar especialidades a los autores hizo falta una columna nueva
  (`authors.sections_json`). En SQLite `ALTER TABLE … ADD COLUMN` **no admite `IF NOT EXISTS`**: en la
  base local (y en producción, que ya tenía la tabla) la sentencia falla con «duplicate column name»
  y, al ir dentro del lote, **tumbaba el esquema entero**.
- **Qué se hizo:** `src/lib/schema-guard.ts` → `applySchema` separa los `ALTER TABLE` del resto y los
  ejecuta **uno a uno**, tolerando **solo** el error de columna duplicada; cualquier otro error se
  propaga (nada en silencio). Los ALTER van primero, porque lo que sigue puede necesitar la columna.
- **Candado:** `tests/unit/schema-guard.test.ts` → «si la columna ya existe, sigue adelante;
  cualquier otro error se propaga»: comprueba las dos ramas.
- **Qué NO tocar:** no metas un `ALTER TABLE` dentro del lote general; y no uses `try/catch` general
  para tragarte errores de esquema — solo el de columna duplicada.
- **Ojo:** `npx wrangler d1 execute --file schema.sql` **no pasa por el guardián** (ejecuta SQL crudo),
  así que en local fallará el ALTER si la columna ya está. Para pruebas locales, aplica el esquema sin
  esa línea o deja que el worker lo haga.

## 10. El orden del `schema.sql` importa en una base NUEVA

- **Cómo se vio (24 ago 2026):** el workflow `verify` de GitHub falló con
  `FOREIGN KEY constraint failed` al crear la base local desde cero. En producción no se notó porque
  allí las tablas ya tenían datos.
- **Causa real:** el bloque del patrocinador YaDominios (`sponsors` + `assignments`, que apuntan a
  `sections`) quedó **antes** del `INSERT OR IGNORE INTO sections`. En una base con secciones no pasa
  nada; en una base nueva, la clave foránea revienta y se cae todo el esquema.
- **Qué se hizo:** se movió ese bloque al final, después de los datos base. Orden correcto del
  archivo: **tablas → índices → `ALTER TABLE` (columnas nuevas) → datos base (secciones, autores,
  ajustes) → equipo de redacción → fuentes → patrocinadores y encargos**.
- **Candado (comprobado en rojo):** `tests/unit/schema-guard.test.ts` → «orden de dependencias del
  schema.sql»: exige que las tablas se creen antes de escribir, que **nada referencie una sección
  antes de que exista**, que el `ALTER` de `sections_json` vaya antes de usarla y que los `UPDATE` a
  autores vayan después de insertarlos. Se comprobó devolviendo el bloque a su sitio malo: la prueba
  falla. Corre en `npm run verify`, o sea, en el pre-push y en CI.
- **Qué NO tocar:** al agregar datos nuevos al `schema.sql`, ponlos **al final**; si referencian
  secciones o autores, nunca antes de los datos base.

## 11. El escáner de secretos apunta al código, no al artefacto compilado

- **Cómo se vio (24 ago 2026):** al hacer push, gitleaks se puso en rojo con **4 hallazgos** y el
  pre-push bloqueó la publicación (que es exactamente lo que debe hacer).
- **Qué eran:** `previewModeSigningKey` y `encryptionKey` dentro de `_worker.js`, el archivo
  **compilado** que vive en la rama de publicación `yapanel-build`. Next.js genera esos dos valores
  **al azar en cada compilación** para su «modo borrador», que este proyecto no usa. No son
  credenciales nuestras y no dan acceso a nada. Aparecieron porque se trajo esa rama al repositorio
  local con un `git fetch`.
- **Se comprobó lo importante:** en todo el historial **no hay ni una llave real** (Gemini, fal.ai,
  Pexels, Brave ni la contraseña de producción). Lo único que aparece es
  `ADMIN_PASSWORD=losupe-panel-local`, que es la contraseña **de pruebas** documentada en
  `.dev.vars.example` y que usa CI.
- **Qué se hizo:** `.gitleaks.toml` con `useDefault = true` (no se desactiva **ninguna** regla) y una
  lista de exclusión que solo saca del escaneo el artefacto compilado (`_worker.js`, `.open-next/`,
  `.dist-worker/`).
- **Candado comprobado en los dos sentidos:** con una llave de formato real
  (`AIzaSy…`) en `src/`, `gitleaks protect --staged` la detecta y **bloquea el commit**; con el código
  limpio pasa. También se verificó que sigue detectando claves de Google, Stripe y genéricas.
- **Qué NO tocar:** no añadas rutas de código fuente a la lista de exclusión, ni uses `--no-verify`
  para saltarte el hook. Si gitleaks se pone en rojo, primero se mira **qué** encontró.

## 12. El piloto automático no puede depender solo del cron de la plataforma

- **Cómo se vio (24 ago 2026):** Richard avisó de que el robot solo había publicado una nota. En
  `/__health` el robot estaba **encendido y con publicación automática**, pero la única corrida
  registrada era la **manual**: el cron de YaDominios no había disparado ni una vez en 7 horas.
- **Se comprobó:** el endpoint funciona (`GET /__scheduled` con la cabecera `x-yad-cron` corrió y
  publicó la nota de YaDominios), así que el fallo estaba en la invocación, no en el código.
- **Qué se hizo:**
  1. Cron con lista explícita (`0 11,13,15,17,19,21,23 * * *`) en vez de rango con paso
     (`11-23/2`), por si el planificador no soporta esa forma.
  2. **Latido por tráfico** (`src/lib/robot/heartbeat.ts`): en cada visita normal al sitio se mira si
     toca corrida y, si toca, se lanza en segundo plano con `ctx.waitUntil` (no se hace esperar al
     lector). Para que dos visitas a la vez no lancen dos corridas, el turno se gana con un UPDATE
     condicional (`WHERE value < límite`), que SQLite resuelve de forma atómica.
- **Candado:** `tests/unit/correo-boletin.test.ts` → «piloto automático por tráfico»: no corre en
  pausa, no corre si la última fue hace poco (solo una petición gana), corre si pasó el intervalo y
  no explota sin base.
- **Segundo intento (mismo día):** la primera versión hacía el trabajo dentro del `waitUntil` de la
  visita y **la corrida se cortó a medias** (quedó «en marcha» para siempre). Escribir una nota tarda
  entre 30 y 90 segundos y no cabe en la petición de un lector. Arreglado así:
  1. El latido **no** hace el trabajo: pide `GET /__scheduled` a su propio sitio, que corre en una
     **invocación aparte con su propio presupuesto de tiempo**. Si la visita se corta, la corrida ya
     arrancó por su cuenta.
  2. Esa llamada interna se firma con un **secreto que el sitio se genera solo** y guarda en la base
     (`settings.robot_tick_token`), así el piloto automático no depende de configurar nada.
  3. `closeStaleRuns()` cierra como error las corridas que llevan más de 15 minutos «en marcha»: el
     panel muestra lo que de verdad pasó y el turno se puede reintentar.
- **Qué NO tocar:** no quites el latido «porque el cron ya va» (son dos caminos a propósito); no
  hagas el trabajo dentro del `waitUntil` de una visita; y no dejes corridas sin cerrar.

## 13. Un patrocinador no puede inundar la portada (ritmo de 2 por semana, una cada 3 días)

- **Cómo se vio (24 ago 2026):** Richard: _«usted lanzó en menos de 4 horas 2 de YaDominios… una
  nota se debe lanzar cada 3 días, no puedes lanzar mucho porque eso ya es spam»_. Y tenía razón:
  el robot alternaba una nota patrocinada con una universal, pero **nada le impedía sacar dos del
  mismo cliente el mismo día** si le tocaban dos turnos. Para el lector eso se lee como publicidad
  disfrazada; para el cliente, se le quema la campaña en una tarde.
- **Cuál era la causa real:** la cola (`nextQueuedAssignment`) solo miraba si el encargo estaba
  `queued` y si el patrocinador estaba activo. No miraba **cuándo publicó la última** ni **cuántas
  lleva esta semana**.
- **Qué se hizo exactamente** (`src/lib/robot/queue.ts`):
  1. Dos frenos nuevos dentro de la misma consulta SQL que elige el encargo, así el robot **no puede
     saltárselos por otro camino**:
     - `NOT EXISTS (… published_at > hace 72 h)` → separación mínima entre notas del mismo cliente.
     - `COUNT(… published_at > hace 7 días) < tope` → tope semanal (2).
  2. Ajustables desde el panel: `settings.sponsor_min_gap_hours` (72) y
     `settings.sponsor_max_per_week` (2).
  3. `sponsorNextSlot()` para que el panel diga en palabras cuándo puede salir la siguiente:
     «ya puede salir», «a partir del …» o «tope semanal alcanzado».
  4. **Bug encontrado por la propia prueba:** si el ajuste no existía en la base, `Number("")` daba
     **0** y el freno quedaba desactivado sin avisar. Ahora un valor vacío o con basura cae en el
     valor por defecto; el `0` solo vale si está escrito a propósito.
- **Candado:** `tests/unit/ritmo-patrocinadores.test.ts` — comprueba los valores por defecto, que un
  ajuste vacío/negativo **no** desactive el freno, que la consulta lleve de verdad las condiciones y
  los parámetros de tiempo, y las cuatro respuestas de `sponsorNextSlot` (espera, ya puede, tope de
  semana, nunca publicó).
- **Cómo se comprueba que sigue funcionando:** en el panel, `Encargos → ficha de un patrocinador`
  tiene que mostrar el aviso de ritmo. Con una nota publicada hoy, el robot **no** debe elegir otra
  de ese mismo cliente: en la corrida siguiente le toca una universal.
- **Qué NO tocar:** no bajes el tope «para probar» ni pongas la separación en 0 en producción; y no
  muevas los frenos a JavaScript después de la consulta — van dentro del SQL para que no haya forma
  de elegir un encargo que no toca.

## 14. Una sola forma de escribir la hora en la base (`datetime('now')` está prohibido)

- **Cómo se encontró (24 ago 2026):** no lo reportó nadie. Salió investigando por qué el freno de
  los patrocinadores parecía no aplicar en producción (era otra cosa: el sitio todavía servía el
  código anterior). Al leer las consultas apareció esto:
  - `datetime('now')` de SQLite guarda `2026-08-24 08:00:00` — con **espacio**, sin **Z**.
  - JavaScript guarda `2026-08-24T08:00:00.000Z` — con **T** y con **Z**.
  - SQLite compara esas dos como **texto**, y el espacio vale menos que la «T»:
    `'2026-08-24 08:00:00' > '2026-08-24T02:00:00.000Z'` da **falso**. Una nota de las 8 de la mañana
    parece más vieja que un corte de las 2.
- **Por qué es peligroso de verdad:** no da error, no aparece en ningún registro, no rompe nada
  visible. Solo **deja de proteger**. Y se esconde: cuando el corte cae en otro día (una separación
  de 3 días) la comparación acierta por casualidad, porque la parte de la fecha ya difiere. El daño
  aparece cuando el corte cae el **mismo día** — por ejemplo, si en el panel se pone la separación
  de los patrocinadores en 6 horas. Ahí el freno se apaga solo y el cliente saca dos notas seguidas.
- **Qué se hizo exactamente:**
  1. `src/lib/sql-time.ts` con `SQL_NOW` = `strftime('%Y-%m-%dT%H:%M:%fZ','now')` — la hora en el
     MISMO formato que `toISOString()`. **Todo** el código pasó a usarla (16 sitios).
  2. `laterThan()` compara con `julianday()`, que entiende los dos formatos. Se usa en los frenos que
     protegen dinero o reputación, para que un formato raro no pueda apagarlos en silencio.
  3. `parseSqlDate()` para leer fechas de la base en JavaScript: `Date.parse('2026-08-24 08:00:00')`
     interpreta esa forma como hora **local**, no UTC, y la cuenta se corre varias horas.
  4. Reparación idempotente al final de `schema.sql`: las filas ya escritas con espacio pasan al
     formato único (`substr(col, 11, 1) = ' '` → `replace(col,' ','T') || 'Z'`).
- **Candado:** `tests/unit/fechas-sqlite.test.ts`, contra **SQLite de verdad** (`node:sqlite`, con el
  puente `tests/unit/sqlite-d1.ts`). La D1 falsa no sirve para esto: responde lo que la prueba le
  diga y nunca ejecuta el SQL — por eso el fallo habría pasado igual. Incluye una prueba que revisa
  el código fuente y se pone roja si alguien vuelve a colar un `datetime('now')`.
- **Comprobado en rojo:** quitando `julianday()` de la consulta, la prueba «CASO QUE MUERDE:
  separación corta (6 h)» falla con `expected { id: 'a2' } to be null` — o sea, el patrocinador
  saca la segunda nota. Con el arreglo puesto, 10/10 en verde.
- **El CI necesita Node 24.** `node:sqlite` solo es estable a partir de Node 24; con Node 22 la
  prueba ni arranca (`Cannot bundle Node.js built-in "node:sqlite"`) y el candado más importante del
  proyecto se quedaba sin correr en GitHub, aunque en la máquina pasara. `verify.yml` usa la misma
  versión que se usa para desarrollar. Probar con otra versión es probar otra cosa.
- **Qué NO tocar:** no vuelvas a `datetime('now')` «porque es más corto»; no compares fechas como
  texto en una consulta que proteja algo; cuando lo que se prueba es la CONSULTA, usa `SqliteD1`,
  no `FakeD1`; y no bajes el Node del CI por debajo de 24 ni excluyas esta prueba «porque falla en
  el servidor»: lo que falla es la versión, no la prueba.

## 15. El diario publicaba de madrugada (franjas horarias y una firma por franja)

- **Cómo se vio (24 ago 2026, 12:49 PM hora de Michigan):** Richard entró al mediodía, actualizó y
  no había nada nuevo. El robot estaba encendido, con publicación automática, y la cuota del día
  marcaba **3 de 3**. Las tres notas habían salido a las **11:35 PM, 12:49 AM y 1:08 AM** — de
  madrugada, cuando no hay nadie leyendo, y las tres firmadas casi seguidas.
- **Cuál era la causa real (dos fallos que se sumaban):**
  1. **El día se contaba en UTC.** El día UTC cambia a las 8 de la noche hora del Este. En cuanto
     cambiaba, la cuota diaria se ponía a cero y el robot tenía permiso para disparar.
  2. **El latido solo miraba el reloj de cocina, no la hora:** «¿pasó una hora desde la última
     corrida?». Nunca preguntaba _qué hora es_. Entre las dos cosas, la noche era el mejor momento
     para publicar: cuota libre y ningún freno.
- **Qué se hizo exactamente:**
  1. `src/lib/robot/franjas.ts` — tres franjas fijas en hora del Este (`America/New_York`):
     **7:00 mañana, 12:00 mediodía, 17:00 tarde**, con ventana de tolerancia de 3 horas por si
     nadie visita el sitio a la hora en punto. Elegidas con los picos de lectura de los medios
     (Pew: 66 % lee noticias entre 5 y 9 PM y 56 % antes de las 8 AM; Public Radio Biz Lab: picos a
     primera hora, 9 AM, mediodía y 5 PM; Sprout Social 2026: pico general 11 AM–6 PM hora local).
  2. `claimTick` solo entrega el turno **dentro** de una franja, y la marca que guarda es el turno
     concreto del día local (`2026-08-24:mediodia`), no una hora suelta. Fuera de horario devuelve
     `fuera_de_horario` aunque falten notas: **los turnos atrasados NO se acumulan**, porque
     acumularlos es justo lo que llenaba la madrugada.
  3. `robotNotesToday` cuenta por **día del Este** (`rangoDelDiaLocal`), comparando el instante UTC
     guardado contra el rango real del día, no el texto de la fecha.
  4. **Una firma por franja** (`rankWriters`): quien ya publicó hoy pasa al final de la cola, por
     delante incluso de la especialidad. Son tres notas y tres personas: una cada uno. Palabras de
     Richard: _«no sale que una sola persona escribió tantas cosas en un día, nadie tiene esa
     capacidad»_. Solo se repite si todo el equipo ya publicó.
  5. El cron dispara las dos horas UTC posibles de cada franja (verano e invierno). No hay riesgo de
     nota doble: el segundo disparo encuentra el turno ya marcado.
  6. **Reintento dentro de la franja** (añadido el mismo día, tras ver una corrida cortarse a media
     escritura): si la corrida del turno termina en error, el turno se puede volver a reclamar hasta
     tres veces DENTRO de su ventana, marcando `2026-08-24:mediodia#2`. Sin esto, un corte del
     worker se llevaba por delante la nota del turno y nadie se enteraba hasta ver el hueco en la
     portada — el fallo en silencio de siempre. Reintentar dentro de la franja no es acumular
     turnos: pasada la ventana, se pierde igual.
- **Candado:** `tests/unit/franjas.test.ts` (con las tres horas reales del fallo como caso de
  prueba) y los bloques «piloto automático por franjas» y «una corrida cortada no se lleva la nota
  del turno» de `tests/unit/correo-boletin.test.ts`; la rotación, en `tests/unit/autores.test.ts`
  → «una firma por franja».
- **Comprobado en rojo:** quitando el `if (!franja) return …` de `claimTick`, la prueba «DE
  MADRUGADA NO CORRE» falla. Con el arreglo puesto, todo en verde.
- **Qué NO tocar:** no vuelvas a contar el día con `toISOString().slice(0,10)` — eso es UTC y aquí
  el día es el del Este; no dejes que un turno perdido se recupere fuera de su ventana; y no pongas
  una franja de madrugada «para aprovechar la cuota»: la cuota no es una meta, los lectores sí.

## 16. Que no suene a IA: se mide la densidad, no se prohíben palabras

- **Cómo se vio (24 ago 2026):** Richard leyó un titular nuestro — «La resiliencia de la economía
  de EE. UU.» — y lo dijo claro: _«que no busque ni ponga palabras de IA… "resiliencia" es una
  palabra típica de AI. Eso no quiere decir que van a vetar esa palabra, si tiene que saber
  agregarla en un lugar que sea más humano»_.
- **Cuál era la causa real:** al redactor se le pedía «humano» en el prompt y volvía igual. Una
  instrucción sin medición no se cumple sola. Y la respuesta fácil —una lista negra— habría sido
  peor: «resiliencia» es la palabra correcta cuando el informe del Fondo Monetario habla de
  resiliencia. Lo que delata a una máquina no es una palabra: es el montón.
- **Qué se hizo exactamente:**
  1. `src/lib/robot/tics-ia.ts` mide **densidad**: muletillas por cada 1000 palabras, con un tope
     holgado (`MAX_TICS_POR_MIL = 3`). Una pasa; cinco en un párrafo, no. Dos listas, español e
     inglés, comparadas sobre texto sin tildes ni mayúsculas.
  2. Si se pasa, el borrador se rechaza igual que cuando copia una fuente, y el reintento le dice
     **qué palabras** lo delataron y que el problema es la cantidad, no el término.
  3. En el prompt, una sección nueva con los tics más típicos en los dos idiomas y la regla:
     concreto antes que abstracto, frases de largos distintos, nada de cerrar con «En resumen».
- **Candado:** `tests/unit/tics-ia.test.ts`. Incluye el caso exacto que pidió Richard: una nota con
  «resiliencia» **una vez** pasa sin problema; la misma nota con siete muletillas amontonadas se
  rechaza.
- **Qué NO tocar:** no conviertas esto en una lista negra («que nunca escriba resiliencia»), porque
  entonces la nota queda peor; y no subas el tope para que pasen más notas — si un borrador no pasa,
  el problema es el borrador.

## 17. El robot moría a media nota: presupuesto de CPU y trabajo repetido

- **Cómo se vio (24 ago 2026):** después de poner las franjas, **dos corridas seguidas** se quedaron
  «en marcha» para siempre y el guardián de corridas colgadas las cerró a los 15 minutos. El gasto
  del día no se movía ni un centavo, así que el robot no estaba trabajando lento: estaba **muerto**.
  Sin error, sin registro, sin nota. El fallo en silencio de manual.
- **PRIMERO, UNA HIPÓTESIS QUE RESULTÓ FALSA — y por qué se deja escrita.** Se supuso que el
  culpable era la CPU: `copyRatio` reconstruía el índice de fragmentos de todas las fuentes en cada
  comprobación (cuatro veces con reintento). Suena caro, y **se midió**: 6 páginas de 8.000 palabras
  → **34 ms antes, 9 ms después**. Cuatro veces mejor y **completamente irrelevante** frente a un
  presupuesto de 30 segundos. La optimización se queda porque es gratis y correcta, pero **no era la
  causa**. La lección: medir antes de dar por buena una explicación que suena bien.
- **La causa real:** el paso donde muere es `write`, y lo que cambió ese día fue que el detector de
  muletillas añadió un motivo más de rechazo. Cada rechazo dispara **otra llamada al modelo** dentro
  de la misma invocación: dos llamadas de hasta 90 s en vez de una. Antes de ese cambio la corrida
  terminaba en 34 segundos; después, no llegaba. El presupuesto que se agota no es de cálculo, es de
  **duración de la invocación**.
- **De paso apareció otra causa, esta sí de configuración:** el cron de verdad vive en
  `yadominios.json`, no en `wrangler.jsonc` (ese solo vale para desarrollo). Se habían cambiado las
  horas en el archivo equivocado y la plataforma seguía disparando el horario viejo.
- **Qué se hizo exactamente:**
  1. **Una sola llamada al modelo por invocación** (`retries` por defecto a 0). El reintento no
     desaparece: sube un piso. El turno de la franja ya se puede volver a reclamar hasta tres veces
     (candado 15), y **cada reclamo es una invocación nueva con su propio presupuesto**. Un intento
     por invocación es más robusto que dos en la misma. Quien quiera el reintento interno lo sigue
     pidiendo con `retries: 1`.
  2. `sourceShingles()` calcula el índice de las fuentes una vez por corrida; `copyRatioContra()`
     compara contra él. No era la causa, pero es trabajo que no hay que hacer cuatro veces.
  3. `limits.cpu_ms = 300000` en `yadominios.json` y en `wrangler.jsonc`, por si acaso.
  4. Las horas del cron, corregidas en `yadominios.json`, que es el que manda.
- **Candado:** en `tests/unit/franjas.test.ts`, «la configuración de la plataforma va con las
  franjas»: lee `yadominios.json` de verdad y exige las horas de las tres franjas y un presupuesto
  de CPU suficiente. Si alguien vuelve a cambiar solo el archivo de desarrollo, se pone rojo.
- **Cómo se comprueba que sigue funcionando:** `GET https://losupe.com/__health` → `robot.lastRun`
  tiene que terminar en `done` en menos de dos minutos, y `robot.budget.spentTodayUsd` tiene que
  subir. Una corrida que se queda en `running` más de cinco minutos es este fallo otra vez.
- **Qué NO tocar:** no subas `retries` en la corrida del robot «para que salga a la primera» — eso
  es exactamente lo que la mataba; no cambies el cron solo en `wrangler.jsonc`; y si una corrida
  muere, mira el **gasto** antes de suponer que estaba trabajando: si no sube, no está lenta, está
  muerta. Y antes de arreglar por corazonada, **mide**: aquí la corazonada costó un despliegue.

## 18. El robot escribía de lo que fuera: el clasificador era un cajón de sastre

- **Cómo se vio (24 ago 2026):** al enseñar en `/__health` el paso de cada corrida (candado 17)
  apareció el tema que el robot estaba escribiendo cuando murió: **«Source: CB Trevon Diggs signing
  1-year deal with Seahawks»** — un fichaje de fútbol americano. losupe no tiene sección de
  deportes. Llevaba tiempo pudiendo pasar y nadie lo había visto.
- **Cuál era la causa real:** `classifyTrend` estaba escrita al revés. Rechazaba una lista de temas
  (deportes, apuestas, sucesos) y **todo lo demás pasaba**, cayendo en «artistas» como cajón de
  sastre (`return "artistas"`). Ese titular no decía «NFL» ni «football», así que ninguna regla de
  rechazo lo vio. El criterio de publicación acababa siendo _«lo que no supe rechazar»_, y las
  tendencias de Google traen de todo.
- **Qué se hizo exactamente:**
  1. **Lista blanca, no lista negra:** si no encaja en ninguna de nuestras cinco secciones,
     `classifyTrend` devuelve `null` y no se publica.
  2. «Artistas y tendencias» tiene ahora **su propia regla** (música, cine, series, premios,
     streaming, moda, virales, libros) en vez de ser el cajón donde caía lo desconocido.
  3. Al filtro de deportes se le añadieron las palabras de fichajes y plantillas (`signing`,
     `traded to`, `roster`, `quarterback`, `fichaje`, `entrenador`…), que es por donde se coló.
  4. **Y se le quitó un falso positivo:** «mundial» a secas mataba la _gira mundial_ de una
     cantante y la _economía mundial_. Ahora dice `copa mundial` / `mundial de fútbol` / `world cup`.
- **Candado:** en `tests/unit/robot-trends-video.test.ts`, «el clasificador es una lista blanca» —
  con el titular real de los Seahawks como caso — y «el filtro de deportes no puede llevarse por
  delante temas buenos», que vigila los falsos positivos en los dos sentidos.
- **Qué NO tocar:** no vuelvas a poner un `return "artistas"` al final de `classifyTrend`; el
  descarte es lo correcto. Y al añadir una palabra al filtro de deportes, escribe antes la prueba
  del tema BUENO que esa palabra podría llevarse por delante.

## 19. El formulario del boletín se quedaba dos segundos mudo

- **Cómo se vio (24 ago 2026):** Richard, mirando el sitio como un lector cualquiera: _«se queda
  pensando… uno tiene que darle clic, clic. La gente piensa que eso no funciona»_. Al pulsar
  «Quiero recibirlas» no pasaba **nada** en pantalla durante unos dos segundos.
- **Cuál era la causa real (dos capas):**
  1. **El servidor esperaba al correo.** La ruta guardaba el alta, **esperaba a que el servicio de
     correo mandara la confirmación** y solo entonces respondía. Ese viaje son uno o dos segundos.
  2. **El formulario era una entrega normal:** al responder, el navegador **recargaba la página
     entera** y saltaba al ancla. Entre una cosa y otra, dos segundos de pantalla quieta y ninguna
     señal de que el botón hubiera hecho algo.
- **Por qué importa de verdad:** el que se suscribe es un lector nuevo, el momento más frágil que
  hay. Si cree que está roto, pulsa otra vez (dos altas, dos correos) o se va. Un formulario que no
  contesta al instante es un formulario que pierde gente.
- **Qué se hizo exactamente:**
  1. **El correo sale por detrás** (`waitUntil`): se guarda el alta, se responde YA y la
     confirmación se manda en segundo plano. Si el envío falla, **no se pierde**: el motivo queda
     anotado en `subscribers.mail_error` (columna nueva).
  2. **`BoletinForm` avisa en el instante del clic**: el botón pasa a «Enviando…», queda
     deshabilitado (adiós al doble clic) y la respuesta aparece **sin recargar la página**.
  3. La ruta responde JSON cuando se lo piden (`Accept: application/json`) y sigue respondiendo con
     la redirección de siempre cuando no. **Sin JavaScript el formulario sigue funcionando igual**:
     esto se añadió encima, no en lugar de.
- **Candado:** en `tests/unit/correo-boletin.test.ts` — «EN SEGUNDO PLANO: responde sin esperar al
  correo» usa un servicio de correo de 1,5 s y exige que la respuesta llegue en menos de 500 ms con
  el envío todavía en marcha; «si el correo falla en segundo plano, queda anotado» comprueba que el
  motivo se guarda. En el navegador: a los 250 ms el botón ya dice «Enviando…» y está deshabilitado.
- **Qué NO tocar:** no vuelvas a esperar al servicio de correo dentro de la respuesta; no quites el
  `action`/`method` del formulario (es lo que lo mantiene vivo sin JavaScript); y si el envío pasa a
  segundo plano en algún otro sitio, **deja siempre dónde se anota el fallo** — un correo que no
  sale y no deja rastro es peor que uno que falla a la vista.

## 20. UN SOLO TEMA PARALIZÓ EL DIARIO TODO EL DÍA

- **Cómo se vio (24 ago 2026):** seis corridas seguidas —los tres intentos de la franja del mediodía
  y los tres de la tarde— murieron en el paso `write`, y **el gasto del día no subió ni un centavo**.
  El diario se quedó sin publicar en toda la jornada. Al enseñar el tema de cada corrida (candado 17)
  se vio que las seis estaban escribiendo **exactamente lo mismo**: «Source: CB Trevon Diggs signing
  1-year deal with Seahawks».
- **Cuál era la causa real, y es de diseño:** `pickCandidate` elegía siempre el candidato con más
  puntaje y estado `new`. Si la corrida se moría antes de marcarlo, el candidato **seguía en `new`**
  y volvía a salir elegido en la corrida siguiente. Un tema que falla se convertía en un bucle
  perfecto: se elige, mata la corrida, sigue pendiente, se vuelve a elegir. Para siempre.
- **Y un segundo fallo encima:** el filtro de temas (candado 18) se arregló ese mismo día, pero se
  aplica **al descubrir**. El fichaje de los Seahawks ya estaba guardado, así que el arreglo no lo
  tocó. _Arreglar la puerta no sirve de nada si lo que entró mal se queda dentro._
- **Qué se hizo exactamente:**
  1. **Contador de intentos por tema** (`candidates.attempts`). Se apunta **antes** de trabajar, así
     que aunque el worker muera a media escritura el intento queda contado. Un tema que falla tres
     veces se aparta (`MAX_INTENTOS_CANDIDATO`) y el diario sigue publicando. Este es el candado de
     verdad: **protege pase lo que pase**, sea cual sea la causa del fallo.
  2. `limpiarCandidatosFueraDeTema()` corre al principio de cada corrida y aparta los temas
     guardados que hoy no publicaríamos. Usa **solo la lista de rechazo**, nunca la lista blanca: los
     candidatos de nuestras fuentes RSS son legítimos aunque su titular no lleve palabras clave.
  3. `MAX_INTENTOS_POR_FRANJA` de 3 a **5**. Un tema envenenado se comió los tres intentos de dos
     franjas seguidas; con cinco, un arreglo publicado a media tarde todavía llega a tiempo.
- **Candado:** en `tests/unit/robot-trends-video.test.ts`, «un tema envenenado no puede paralizar el
  diario» (con el titular real, y comprobando que no se lleva por delante temas legítimos); en
  `tests/unit/franjas.test.ts`, el tope de intentos por franja.
- **La lección que vale para todo el proyecto:** cuando algo se elige en bucle —un candidato, un
  encargo, una tarea de una cola— **el intento se apunta antes de trabajar, no después**. Si se
  apunta después, cualquier muerte a media faena reinicia el bucle, y el sistema se queda dando
  vueltas sin que salte ninguna alarma.
- **Qué NO tocar:** no quites el `attempts + 1` de antes del trabajo ni lo muevas al final; no
  apliques la lista blanca a los candidatos guardados (te llevas por delante los RSS buenos); y si un
  tema se aparta, que se vea en el panel — apartar en silencio es cómo empezó todo esto.

## 21. LA CAUSA DE FONDO: la corrida moría porque colgaba quien la llamaba

- **Cómo se vio (24 ago 2026):** once corridas seguidas muertas en el paso `write`, **sin gastar un
  centavo**, con temas distintos (o sea, no era el tema) y después de haber arreglado la CPU, el
  número de llamadas al modelo, el filtro de temas y el candidato envenenado. El diario no publicó
  en todo el día.
- **Cuál era la causa real:** `/__scheduled` hacía `await runScheduled(...)` **dentro de la
  respuesta HTTP**. Es decir, la petición se quedaba abierta los 30 a 90 segundos que tarda escribir
  una nota bilingüe. ¿Y quién la llamaba? El latido, desde el `waitUntil` de la visita de **un lector
  cualquiera**. Cuando a esa visita se le acababa su tiempo, **cancelaba la petición y con ella
  moría la invocación que estaba escribiendo**: sin excepción, sin error registrado, sin gasto y sin
  rastro. La corrida se quedaba «en marcha» hasta que `closeStaleRuns` la cerraba 15 minutos después.
- **Por qué costó tanto encontrarlo:** funcionaba por los pelos. Antes de ese día la corrida tardaba
  34 segundos y cabía justo en el tiempo que le sobraba a la visita. Cualquier cosa que la alargara
  un poco —un prompt más largo, un rechazo más— la sacaba del margen. Por eso parecía que la habían
  roto los cambios de ese día: en realidad solo destaparon una fragilidad que llevaba ahí desde el
  principio.
- **Qué se hizo exactamente:** `/__scheduled` **responde 202 «arrancada» en milisegundos** y hace el
  trabajo en el `waitUntil` de SU PROPIA invocación, que tiene su propio presupuesto y de la que ya
  no cuelga nadie. El latido solo dispara. Con `?wait=1` se puede seguir esperando el resultado
  completo para diagnosticar a mano.
- **Candado:** en `tests/unit/franjas.test.ts`, «la corrida no depende de quien la llama»: exige el
  202 en menos de 500 ms y que el trabajo quede en `waitUntil`. Si alguien vuelve a poner el `await`
  dentro de la respuesta, la prueba se pone roja.
- **Cómo se comprueba que sigue funcionando:** `curl -s -o /dev/null -w "%{http_code} %{time_total}"
"https://losupe.com/__scheduled?key=..."` tiene que dar **202** en menos de un segundo. Si tarda
  30 segundos o más, alguien volvió a esperar el trabajo dentro de la respuesta.
- **La lección, que vale para cualquier tarea larga:** un trabajo de minutos **nunca** se hace
  dentro de una respuesta HTTP que otro está esperando, y menos si ese otro es una visita de un
  lector. Se responde «recibido» y se trabaja aparte. Y ojo con el diagnóstico: aquí se arreglaron
  cuatro cosas reales (todas mejoras que se quedan) antes de dar con esta, porque **el síntoma
  —«muere escribiendo»— apuntaba al que escribe, no al que llama**.
- **Qué NO tocar:** no vuelvas a poner `await runScheduled(...)` en la respuesta de `/__scheduled`;
  no hagas el trabajo del robot dentro del `waitUntil` de una visita; y cuando algo muera sin dejar
  error ni gasto, sospecha de **quién lo estaba esperando** antes que de lo que estaba haciendo.

## 22. El panel no decía que estaba trabajando (y una nota se tiraba por tres caracteres)

- **Cómo se vio (24 ago 2026):** Richard pulsando «Ejecutar ahora»: _«no se queda, no dice una
  rueda girando ni alguna cosa. Hay algo que sucede en segundo plano, pero no lo muestra. Entonces
  uno da clic, clic, clic y no hace nada. Eso es un bug»_.
- **Cuál era la causa:** los formularios del panel son entregas normales al servidor. Escribir una
  nota tarda entre 30 y 90 segundos, y en todo ese rato la pantalla se quedaba **exactamente igual**.
- **Qué se hizo:** `AvisoDeEnvio` se monta una sola vez en el armazón del panel y escucha el envío
  de **cualquier** formulario que haya dentro. Se hizo así, y no tocando los veintitrés formularios
  uno a uno, para que los que se añadan mañana queden cubiertos solos.
  - **El aviso se dibuja FUERA del árbol de React, y eso es lo importante.** El primer intento
    cambiaba el texto del botón a «Trabajando…» y **no funcionaba**: React lo restauraba al volver a
    pintar. Los elementos los crea el propio componente en `document.body`, donde nadie los pisa.
  - Tres señales a la vez: barra que se mueve arriba, cartel con lo que tarda, y una capa por encima
    que impide el clic, clic, clic. Con red de seguridad a los 2 minutos por si la respuesta no llega.
- **Y en la misma tanda, el error que destapó ese botón:** la corrida terminó bien (33 segundos, ya
  sin morirse) pero devolvió _«El borrador no cumple el formato (es.meta_description: Too big:
  expected string to have <=180 characters)»_. Una nota entera —dos idiomas, 1.100 palabras, ya
  pagada— a la basura **por tres caracteres de más en un campo que solo leen los buscadores**.
  - `ajustarMetadatos()` recorta ahora lo que se puede recortar (meta descripción, meta título,
    entradilla, textos de la imagen, número de etiquetas), cortando por palabra entera. **El titular
    y el cuerpo siguen siendo estrictos: eso lo lee la gente.**
  - Y se devolvió el reintento del redactor a 1. Se había quitado esa tarde creyendo que la corrida
    moría por tardar; resultó ser otra cosa (candado 21) y, ya arreglada, una corrida entera tarda
    33 segundos: caben dos llamadas de sobra.
- **Candado:** en `tests/e2e/smoke.spec.ts`, «al pulsar un botón se nota que está trabajando»
  comprueba el aviso **en el mismo instante del envío** (sin esperar a la red: en local la respuesta
  llega en milisegundos y esperar no probaría nada). En `tests/unit/robot-core.test.ts`, «un campo de
  metadatos fuera de medida se RECORTA, no tira la nota» y su pareja, que el cuerpo sigue estricto.
- **Qué NO tocar:** no vuelvas a dar el aviso cambiando el DOM que React controla; no recortes el
  titular ni el cuerpo; y si añades un formulario al panel, no hace falta que hagas nada — ya está
  cubierto.

## 23. Lo que Google Noticias exige de un medio (transparencia y autoría)

- **De dónde sale (24 ago 2026):** una revisión de losupe.com contra las directrices de Google
  Noticias señaló que faltaban las señales que un medio serio tiene que dar antes de que lo acepten:
  no había página de contacto, no se decía quién edita el medio, y las firmas —aunque enlazaban a su
  perfil— no traían nada que Google pudiera cruzar para comprobar que detrás hay una persona real.
- **Por qué importa de verdad:** no es cosmética. Google Noticias **penaliza la opacidad**, y la
  actualización de E-E-A-T pesa la autoridad de quien firma. Un medio sin contacto visible ni autores
  verificables no entra, por buenas que sean las notas.
- **Qué se hizo exactamente:**
  1. **Página de contacto** (`/es/contacto`, `/en/contact`) con correo visible, quién edita el medio
     (Windoce LLC), para qué escribirnos y un formulario que llega de verdad a la redacción. Lleva
     `ContactPage` en JSON-LD, respuesta inmediata (el correo sale por detrás) y trampa para robots.
  2. **Autoría verificable:** columnas nuevas en `authors` (`linkedin_url`, `x_url`,
     `public_email`, `expertise_es/en`), mostradas en el perfil y **publicadas como `sameAs`** en el
     JSON-LD, que es literalmente cómo Google cruza una firma con una persona. La especialidad de
     cada quien manda sobre la lista genérica del medio en `knowsAbout`.
  3. **Contacto visible desde cualquier página**: en el pie y en el menú, en los dos idiomas, y en
     `sitemap.xml`.
  4. **Frescura de la portada:** convivían notas de hoy con archivo de diciembre del año anterior.
     Ahora lo reciente manda arriba y lo de más de 30 días baja a su franja, «Del archivo», dicha con
     todas las letras. Para el robot, un diario que parece parado no es un diario.
- **Un fallo de seguridad que destapó la prueba:** el asunto del correo de contacto no se limpiaba.
  Un salto de línea ahí permite **inyectar cabeceras** —incluida una copia oculta a un tercero—, que
  es un truco viejo y conocido contra los formularios. `limpiarCabecera()` lo corta.
- **Candado:** `tests/unit/google-noticias.test.ts` (rutas institucionales, validación del
  formulario, `reply_to`, trampa de robots, escapado, y `sameAs` presente o ausente según haya
  perfiles) y, en `tests/e2e/smoke.spec.ts`, «transparencia visible desde cualquier página» y «la
  portada no mezcla lo de hoy con el archivo viejo».
- **Qué NO tocar:** no quites el enlace de contacto del pie ni la mención de quién edita el medio; no
  inventes perfiles de redes que no existan (un `sameAs` falso es peor que ninguno); y no vuelvas a
  mezclar el archivo con la actualidad en la portada.
- **Lo que falta y NO es trabajo de código:** el alta en Google Publisher Center, el correo de
  contacto definitivo (hoy `contacto@losupe.com`, ajustable en `settings.contact_email`) y los
  perfiles reales de LinkedIn/X del equipo. Esos datos son de Richard: no se inventan.

## 24. La mesa de redacción: el diario ya no solo reacciona

- **De dónde sale (24 ago 2026):** Richard, después de leer una nota bien escrita pero anodina:
  _«deberíamos tener un cerebro, que sería como el gerente que prepara todo antes de llegar a la IA
  que escribe… el que manda al redactor»_. Y puso los ejemplos: los diez años sin Juan Gabriel que
  no publicamos, «10 curiosidades sobre las ventas por internet», «los 10 errores más grandes de las
  empresas chinas».
- **Cuál era el problema real:** el robot **solo reaccionaba**. Escribía lo que trajera el RSS y, si
  las fuentes no lo mencionaban, para nosotros no existía. Un diario así no tiene criterio propio:
  tiene un lector de titulares ajenos.
- **Qué se hizo:**
  1. `src/lib/robot/mesa.ts` — el jefe de redacción. Antes de escribir nada decide el género del
     turno: **actualidad** (RSS y tendencias), **pieza propia** (curiosidades, errores, guía) o
     **efeméride**. El reparto se ajusta en el panel y es **estable, sin azar**: la misma situación
     da la misma decisión, que es lo que permite probarlo.
  2. `src/lib/robot/ideas.ts` — el banco de ideas: más de cincuenta piezas por sección, con las
     plantillas que pidió Richard y el tema de cada una. No repite un tema ya publicado.
  3. `src/lib/robot/efemerides.ts` — qué se cumple hoy, desde Wikipedia (abierta, gratis y
     **citable**). Solo se usan los aniversarios **redondos**: «hace 37 años» no le importa a nadie,
     «diez años sin Juan Gabriel» sí. Una efeméride redonda **manda** sobre el reparto, porque solo
     se puede contar ese día.
  4. `buildPiezaPropiaPrompt()` — una lista de diez curiosidades no se escribe como una noticia.
- **EL RIESGO DE ESTE GÉNERO, y cómo se cierra:** una lista de curiosidades es exactamente donde una
  IA se pone a inventar datos que suenan bien. Por eso una idea del banco **no es una nota**: es un
  encargo que pasa por la misma investigación y las mismas fuentes citadas que todo lo demás. Se
  buscan artículos reales, se leen, y si no hay material **no se escribe**. El prompt lo dice con
  todas las letras: _«si el material no da para diez puntos, escribe los que sí puedas documentar y
  ajusta el titular. Siete comprobadas valen más que diez inventadas»_.
- **Candado:** `tests/unit/mesa.test.ts` — el banco de ideas (incluidos los titulares exactos que
  pidió Richard), el caso «10 años sin Juan Gabriel», que una efeméride **sin fuente no se usa**, que
  si Wikipedia se cae el diario sigue, y que el reparto es estable y respeta el ajuste.
- **Qué NO tocar:** no dejes que una pieza propia se escriba sin fuentes leídas —es el único freno
  contra los datos inventados—; no metas azar en el reparto (deja de ser comprobable); y no uses
  aniversarios que no sean redondos, que es la diferencia entre una nota que se comparte y relleno.

## 25. Ni una foto nuestra en Google Imágenes

- **Cómo se vio (24 ago 2026):** Richard buscó «losupe» en Google Imágenes y **no salió ni una foto
  nuestra**. Su lectura: _«no está indexando las imágenes de nuestras noticias porque no son
  nuestras»_. Medio acertada — la causa principal era otra, y más tonta.
- **Las tres causas, por orden de importancia:**
  1. **El sitemap no llevaba ni una imagen.** Ninguna. Google no tenía por dónde encontrarlas: no
     basta con que la foto esté en la página, hay que declararla. Esta era la grande.
  2. **Los nombres de archivo se comían las tildes.** El slug se hacía a mano con
     `replace(/[^a-z0-9]+/g, "-")`, así que «guía para empresas» quedaba en `gu-a-para-empresas`. El
     nombre del archivo es una señal de Google Imágenes, y así no dice nada. Ahora usa `slugify()`,
     que las transcribe.
  3. **Las fotos eran de banco.** Aquí Richard tenía razón: una foto de Pexels la tienen otros mil
     sitios y no nos posiciona. El orden ya era el correcto (imagen propia primero, banco de
     respaldo), pero sin `FAL_KEY` nunca llega a la primera opción.
- **Y el pie de foto**, que faltaba entero: el redactor entrega ahora `image_caption_es/en` y se
  muestra bajo la imagen, con el crédito detrás en pequeño. No es cosmética — un pie de foto es de
  lo más leído de una página y es lo que hace que una foto se vea de diario y no pegada.
- **LO QUE NO SE HIZO, Y POR QUÉ.** Richard pidió firmar las fotos con nombres de fotógrafos
  inventados, para dar «realismo psicológico». No se hizo: atribuir una imagen generada a una
  persona que no existe es una atribución falsa, y **Google News la penaliza expresamente** — sería
  jugarse el alta en Publisher Center, que es justo el trámite siguiente. Se consigue lo mismo,
  y de verdad, con un buen pie de foto y el crédito del propio medio.
- **Candado:** `tests/unit/imagenes-seo.test.ts` (tildes en el nombre, el pie en el esquema del
  redactor) y, en el e2e, «las imágenes de las notas están en el sitemap».
- **Cómo se comprueba:** `curl -s https://losupe.com/sitemap.xml | grep -c "image:loc"` tiene que
  dar más de cero.
- **Qué NO tocar:** no quites las imágenes del sitemap; no vuelvas a armar el nombre del archivo a
  mano; y no pongas nombres de fotógrafos que no existan.

## 26. Dos días sin publicar: un JSON con saltos de línea y un reloj que no era reloj

- **Cómo se vio (25 ago 2026, 9:13 AM):** Richard: _«ya son las 9:13 y no veo que se lanzó ninguna
  noticia, ya tenemos hoy 2 días fallando»_. Cierto: el 24 salieron tres notas de madrugada y el 25
  no salió ninguna.
- **Dos fallos distintos, encadenados.**

### A) El JSON venía completo y aun así no se podía leer

- **Qué decía el error** (gracias al arreglo del candado que lo hizo hablar): _«Gemini devolvió un
  JSON inválido (motivo del modelo: STOP, 15107 caracteres). Termina en: …"video_keywords": [] }»_.
  Es decir: el modelo **no se cortó** —terminó por su cuenta— y el JSON **cerraba bien**.
- **La causa:** dentro del HTML de la nota venían **saltos de línea de verdad**. El formato JSON
  exige que dentro de unas comillas vaya `\n` escrito, no un salto real. Es un descuido clásico de
  los modelos y no hay forma de pedirle que no lo cometa.
- **El arreglo:** `repararJson()` recorre el texto sabiendo si está dentro o fuera de unas comillas
  y escapa solo los caracteres de control de dentro. Se intenta el `JSON.parse` normal primero y,
  si falla, se repara — **sin gastar otra llamada al modelo**.
- **Lo que hizo posible encontrarlo:** el error explícito del candado anterior. La misma
  investigación, con el mensaje mudo de antes, costó una tarde entera; con el mensaje nuevo, un
  minuto. **Un error que no explica nada es una hora de trabajo escondida.**

### B) El robot no tenía reloj

- **Cómo despertaba hasta ahora:** el cron de la plataforma (que **no se ha disparado ni una vez**)
  y el «latido», que aprovecha las visitas al sitio. A las siete de la mañana en un diario nuevo no
  entra nadie, así que no había quien lo despertara.
- **El arreglo:** `.github/workflows/robot.yml`. GitHub dispara a su hora pase lo que pase, y llama
  con `?wait=1`, así que **espera a que la nota termine de escribirse**. Eso importa: con la
  respuesta inmediata el worker se queda sin quien lo espere y puede morir a media faena (candado
  21); con un cliente esperando de verdad, llega hasta el final. Y si la corrida falla, el trabajo
  se pone en rojo en GitHub, que es donde se ve.
- **Comprobado antes de publicarlo:** una llamada a mano a `/__scheduled?wait=1` completó en **48
  segundos** y devolvió el detalle del error. El camino funciona.
- **Qué NO tocar:** no quites el `wait=1` del workflow (sin él, nadie espera al worker); no
  confíes el diario a las visitas; y si el robot deja de publicar, mira **la pestaña Actions** antes
  que nada: ahora el fallo se ve ahí.

## 27. «A los suscriptores no llegó nada» — y estaba bien, pero no se veía

- **Cómo se vio (25 ago 2026):** Richard: _«las notificaciones a windoce1@gmail.com llegaron pero
  solo a ese correo, a los otros usuarios que estaban inscritos no llegó nada»_.
- **Qué pasaba de verdad:** había **2 suscriptores pendientes y 0 confirmados**, sin **ni un** fallo
  de envío. O sea: el correo de confirmación **sí les llegó**, pero no tocaron el botón. Con doble
  confirmación eso significa que no reciben nada — y es lo correcto, porque impide que alguien
  apunte a otro sin permiso. Pero era **invisible**: desde fuera parecía que el sistema no enviaba.
- **La lección:** un comportamiento correcto que no se puede ver **es indistinguible de un fallo**.
  Costó una petición de arreglo para algo que no estaba roto.
- **Qué se hizo:**
  1. `/__health` y el panel muestran los suscriptores **por estado** (confirmados, sin confirmar,
     dados de baja, con fallo de envío). Solo cuentas, ningún correo.
  2. **Recordatorio de confirmación** (`recordarConfirmacion`): a quien lleva 20 horas sin confirmar
     se le manda **uno solo**, y queda marcado. Insistir más es la forma más rápida de acabar en la
     carpeta de spam, que es peor que no mandar nada. Se marca **aunque el envío falle**: uno y no
     más.
  3. Va dentro de la corrida del robot, que ya se ejecuta tres veces al día: no hacía falta otro
     reloj para algo que manda un correo de vez en cuando.
- **Candado:** en `tests/unit/correo-boletin.test.ts`, «recordatorio a quien se apuntó y no
  confirmó»: solo pendientes, solo una vez, y sin correo configurado no explota.
- **Qué NO tocar:** no quites la doble confirmación «para que lleguen más» — es lo que separa un
  boletín de una lista de spam; y no mandes más de un recordatorio.

## 28. Las piezas propias salían demasiado cortas

- **Cómo se vio (25 ago 2026):** la franja de la tarde se perdió entera. El error, ya explícito:
  **«El borrador en es es muy corto (342 palabras)»**, cinco veces seguidas.
- **La causa:** el encargo de una pieza propia (curiosidades, errores, guía) **no decía nada del
  largo**. El modelo entendía «lista de diez puntos» y entregaba diez frases sueltas. Una nota del
  diario son 700-1.100 palabras; 342 no llegan ni al mínimo.
- **Qué se hizo:** el encargo pide el largo con todas las letras y explica por qué —_«una lista de
  diez puntos con dos líneas cada uno no es una nota, es un tuit largo»_—; y si aun así sale corta,
  el reintento **nombra el problema real** («el cuerpo era DEMASIADO CORTO») en vez del aviso
  genérico de formato, que hablaba de largos de campos y no ayudaba en nada.
- **Candado:** en `tests/unit/mesa.test.ts`, «una pieza propia es una nota, no un resumen».
- **Qué NO tocar:** no bajes el mínimo de palabras para que pasen más notas — el problema es la
  nota, no el listón.

## 29. Contador de lectores propio: solo personas, sin rastrear a nadie

- **De dónde sale (25 ago 2026):** Richard: _«un contador de lectores reales que yo pueda ver desde
  qué país me visitan, pero que sean reales, no quiero que cuenten los bots… y que el contador solo
  lo pueda ver yo»_.
- **CÓMO SE SEPARA UN LECTOR DE UN ROBOT**, que es lo único que hace útil un contador:
  1. **La visita la confirma el navegador.** No se cuenta al servir la página: se cuenta cuando el
     navegador ejecuta el sensor desde la propia pantalla (`/datos/visita`). Los rastreadores, los
     que copian sitios y casi todos los robots piden el HTML y se van sin ejecutar nada. **Este es
     el filtro que de verdad decide.**
  2. **Lista de robots conocidos** por si alguno sí ejecuta código. Segunda red, no la primera.
  3. Solo cuenta mientras la pestaña está **a la vista**: una pestaña olvidada no es un lector.
- **PRIVACIDAD, Y NO ES UN ADORNO.** No se guarda **ninguna dirección IP** ni nada que identifique a
  una persona, y **no se usan cookies** — por eso el sitio no necesita el cartel de aceptar cookies.
  Para contar personas distintas se usa una huella que mezcla datos técnicos **con la fecha** y pasa
  por una función que no se puede deshacer: la misma persona da otra huella mañana, así que sirve
  para contar y **no para seguir a nadie**. El detalle se borra solo a los 120 días, desde la misma
  corrida del robot (no hacía falta otro reloj).
- **Solo lo ve el dueño:** vive en `/panel/lectores`, detrás de la contraseña del panel. Hay una
  prueba que entra sin sesión y exige que mande a la pantalla de entrar.
- **Candado:** `tests/unit/lectores.test.ts` — que los robots no cuentan, que una persona sí, que la
  IP **no aparece en ninguno de los valores que se guardan**, y que la huella cambia de un día para
  otro. En el e2e: que el sensor dispara desde el navegador y que el tablero está protegido.
- **Qué NO tocar:** no cuentes la visita en el servidor «para no perder ninguna» — ahí es donde
  entran los robots y el contador deja de servir; no guardes la IP ni pongas cookies (además de
  estar mal, obligaría a poner el cartel de cookies); y no alargues el historial sin motivo.

## 30. Blindaje de los formularios: solo personas

- **Cómo se vio (25 ago 2026):** entró por el formulario de contacto un correo de spam de un tal
  «Cyrus Havens» vendiendo indexación en Google. Richard: _«que solo humanos puedan mandar
  información, nada de robots, bloquéalos a todos con sistemas de seguridad robustos»_.
- **CUATRO CAPAS, y el orden importa.** Las tres primeras **no dependen de ningún servicio ajeno ni
  de ninguna llave**: si mañana se cae el proveedor de la cuarta, el formulario sigue protegido.
  1. **Pase firmado.** La página entrega un pase con su hora dentro, firmado por nosotros (HMAC).
     Quien manda un POST directo —que es como trabaja casi todo el spam— no lo tiene. Y caduca, así
     que no se puede guardar y reutilizar mil veces.
  2. **Tiempo mínimo.** Un robot rellena y envía en milisegundos. **Y no es el mismo número para
     todos:** el boletín es UN campo que el navegador autocompleta (1,5 s), «publica tu noticia»
     tiene siete campos (3 s). Poner el listón alto en el corto sería echar a lectores de verdad,
     que es peor que un spam.
  3. **Límite por dirección:** cinco envíos por hora.
  4. **Turnstile de Cloudflare**, comprobado **en el servidor** (el recuadro del navegador solo lo
     pide; cualquiera puede saltárselo y hablarle directo a la dirección del formulario). Se enciende
     sola cuando estén las llaves; sin ellas **no bloquea a nadie**.
- **Y la trampa** (un campo escondido que una persona no ve) en los tres formularios.
- **Al robot se le responde como a una persona.** Si se le dice «rechazado», aprende qué probar
  después. Se le devuelve «gracias» y no se guarda nada.
- **Si Cloudflare no responde, se deja pasar.** Detrás siguen las otras tres capas; tumbar el
  formulario de todos los lectores por un mal minuto de un servicio ajeno no compensa.
- **Lo destapó una prueba:** el e2e de «publica tu noticia» empezó a fallar porque Playwright
  rellenaba en menos de 3 segundos. Eso mismo le puede pasar a una persona con autocompletado — de
  ahí el umbral distinto por formulario. **Una prueba en rojo evitó echar a usuarios de verdad.**
- **Candado:** `tests/unit/anti-bots.test.ts` (11 pruebas: pase inventado, POST directo, relleno
  instantáneo, pase caducado, límite por hora, y que sin llaves Turnstile no bloquee) y, en el e2e,
  «los formularios públicos rechazan un envío de robot», que comprueba además que el pase y la
  trampa están en **los tres** formularios.
- **Qué NO tocar:** no quites el pase de un formulario nuevo (cópialo de los que ya lo tienen); no
  subas el tiempo mínimo sin mirar cuántos campos tiene el formulario; y no le digas nunca al robot
  por qué fue rechazado.

## 31. Tráfico con historial: qué leyeron, por dónde llegaron y cuánto tiempo

- **De dónde sale (25 ago 2026):** Richard, tras ver el contador: _«¿ese contador guarda el
  historial? Cuántas personas entraron este mes, el mes pasado, esta semana, la pasada, hoy, ayer…
  qué noticia leyeron, por dónde llegaron y cuánto tiempo estuvieron leyendo»_.
- **Qué había y qué faltaba.** El contador ya guardaba fecha, ruta, país y referente de cada visita
  — el historial estaba. Faltaban tres cosas: **el tiempo de lectura**, la **clasificación del
  origen** y una pantalla para consultarlo por periodos.
- **EL CAMBIO DE FONDO: una fila por LECTURA, no por aviso.** Antes cada aviso del sensor insertaba
  una fila, así que una persona leyendo diez minutos contaba como cinco visitas. Ahora la clave es
  (día + persona + página): el primer aviso crea la lectura y los siguientes **suman tiempo** sobre
  la misma fila (`ON CONFLICT … segundos = segundos + ?`). Dos ventajas: el tiempo de lectura se
  puede sumar de verdad, y la cuenta de lectores deja de inflarse con los avisos periódicos.
- **El tiempo solo cuenta con la pestaña a la vista.** El sensor reinicia su reloj al volver de otra
  pestaña, así que el rato que alguien tuvo la nota olvidada en segundo plano no se cuenta como
  lectura. Y un aviso no puede sumar más de tres minutos (`MAX_SEGUNDOS_POR_AVISO`): una pestaña que
  devuelva un número absurdo no ensucia las medias.
- **Por dónde llegan:** buscadores, redes, otros sitios o directo. Es la pregunta que de verdad dice
  si el trabajo de posicionamiento sirve — no es lo mismo que Google te mande gente a que entren
  escribiendo la dirección.
- **Los seis periodos**, cada uno comparado con su anterior comparable (hoy/ayer, 7 días/7 días
  anteriores, 30/30), con la flecha de subida o bajada.
- **Candado:** en `tests/unit/lectores.test.ts` → «historial de tráfico»: que la lectura se
  ACTUALIZA en vez de duplicarse, que el tiempo se suma, que un aviso absurdo se recorta, que el
  origen se clasifica bien y que los porcentajes de variación salen correctos. En el e2e: que la
  sección tiene los seis periodos y las cuatro preguntas, y que sigue detrás de la contraseña.
- **Qué NO tocar:** no vuelvas a insertar una fila por cada aviso del sensor (se infla todo y se
  pierde el tiempo de lectura); no cuentes el tiempo con la pestaña oculta; y esto sigue sin Google
  Analytics, sin cookies y sin guardar direcciones IP — es lo que permite no poner cartel de
  cookies.

## 32. Siete notas seguidas de curiosidades y cero de actualidad

- **Cómo se vio (28 ago 2026):** Richard: _«losupe se quedó con el tema de las curiosidades… pero no
  podemos dejar por fuera la actualidad, política, música, IA. Hubo un par de noticias y luego saltó
  a curiosidades y se quedó ahí»_. Los datos le daban la razón: **siete notas seguidas** de
  curiosidades y efemérides, cero de actualidad desde el 24 de agosto.
- **CAUSA 1, y es aritmética.** `elegirGenero` hacía `notasHoy % 10 < Math.round(ratio * 10)`. Con
  `ratio = 0.4` el umbral es 4, y con **tres notas al día** el contador vale 0, 1 y 2 — los tres
  menores que 4. Así que **siempre** salía «propia». El reparto 40/60 se pensó sobre diez notas
  seguidas, pero el contador **se reinicia cada día en cero** y nunca llegaba al umbral. Un
  porcentaje calculado sobre un contador que se reinicia es frágil por diseño.
- **CAUSA 2, que lo agravaba.** `if (reglas.efemerides && hayEfemerideRedonda) return "efemeride"`
  iba **antes que cualquier otra cosa**. Y hay aniversarios redondos casi a diario, así que se
  llevaba por delante hasta los huecos que hubieran sido de actualidad.
- **EL ARREGLO: una escaleta, no un porcentaje.** Una redacción no reparte con porcentajes: reparte
  con una escaleta, y cada franja tiene su género asignado de antemano.

  | Franja   | Hora (Este) | Género       |
  | -------- | ----------- | ------------ |
  | Mañana   | 7:00        | Actualidad   |
  | Mediodía | 12:00       | Curiosidades |
  | Tarde    | 17:00       | Actualidad   |
  | Noche    | 21:00       | Curiosidades |

  Cuatro notas al día: **2 y 2**, exacto, previsible y comprobable de un vistazo.

- **Y la efeméride deja de mandar:** solo puede ocupar un hueco de curiosidades. Un «diez años sin»
  es una nota estupenda, pero no puede comerse la actualidad del día.
- **Si toca actualidad y no hay material, se escribe una propia** y queda anotado: nunca se pierde
  una nota por no tener candidato del género que tocaba.
- **A mano, fuera de franja**, se alterna por posición del día (par actualidad, impar curiosidades),
  que da el mismo reparto.
- **Candado:** en `tests/unit/mesa.test.ts` → «la escaleta manda»: el día completo da
  `[actualidad, efeméride, actualidad, efeméride]` **incluso con efeméride disponible**, y hay una
  prueba dedicada a que una efeméride no pueda comerse la actualidad. En `franjas.test.ts`, que son
  cuatro franjas con dos de cada género.
- **Qué NO tocar:** no vuelvas a repartir géneros con un porcentaje sobre un contador que se
  reinicia; no pongas la efeméride antes que la escaleta; y si añades una franja, dale su género —
  la prueba exige que haya el mismo número de cada uno.

## 33. Rankings y récords: la franja de la noche deja de repetir

- **De dónde sale (28 ago 2026):** Richard buscó en Google «cuál es el producto más vendido del
  mundo», se encontró con que son el arroz y el trigo, y dijo: _«las dos franjas de curiosidades son
  lo mismo. Cambiemos una por algo con más enganche… qué es lo que más se vende en Estados Unidos,
  qué consume la generación Z, cuál es el país que bebe más licor»_.
- **Qué se hizo:** un género nuevo, `ranking`, y la franja de las 21:00 pasa a pedirlo. Las dos
  franjas propias del día dejan de ser lo mismo: **mediodía curiosidades, noche rankings**. Hay una
  prueba que exige que las dos franjas propias tengan subgénero distinto.
- **EL TITULAR ENGANCHA POR EL TEMA, NO POR EL ADJETIVO.** Es la parte que importa y la que se puede
  hacer mal muy fácil. «El producto más vendido del mundo lleva 2.000 años ganando» se lee solo; «la
  respuesta te sorprenderá» hace que no te lean nunca más — y a Google Noticias tampoco le gusta.
  Por eso el encargo le pide **contestar la pregunta en la primera frase, sin suspense**: quien entra
  quiere el dato, no que se lo escondan. Lo interesante viene después: por qué es así, desde cuándo,
  y qué matiz tiene (una cosa es lo más vendido en unidades y otra en dinero).
- **Candado:** en `tests/unit/mesa.test.ts` → «rankings»: que los temas que pidió Richard estén en el
  banco, que **ningún titular** del banco lleve «sorprenderá», «increíble», signos de admiración ni
  gritos en mayúsculas, que la noche pida rankings y el mediodía no, y que el encargo pida el dato
  sin rodeos.
- **Qué NO tocar:** no metas titulares de suspense vacío «para que enganche más» — el precio es que
  dejen de creerte; y si añades una franja propia, dale su subgénero, que la prueba lo exige.

## 34. El reloj de GitHub se retrasa: se compensa con frecuencia

- **Cómo se vio (29 ago 2026), en un sondeo del sistema:** la nota de rankings de las 21:00 no salió
  y el turno marcaba `noche#5` — los cinco intentos gastados. Al mirar el historial del workflow
  apareció el motivo real, y no era del código.
- **El dato:** el reloj estaba programado a ocho horas exactas al día (11:05, 12:05, 16:05, 17:05,
  21:05, 22:05, 01:05, 02:05 UTC). Los disparos que **de verdad llegaron**: 00:27, 05:10, 20:56,
  00:36, 19:09, 16:51, 13:04, 11:35… Ni uno a su hora. **De ocho disparos diarios llegaban uno o
  dos**, con horas de desfase. Los cron de GitHub Actions no garantizan puntualidad y se retrasan
  mucho en horas de carga.
- **Por qué importaba:** cuando el reloj fiable no llegaba, la nota dependía del «latido» (las
  visitas al sitio), que hace el trabajo en un `waitUntil` y se corta a media escritura. Es decir:
  el camino bueno faltaba y quedaba el frágil.
- **El arreglo, y es de sentido común:** si la herramienta no es puntual, **se compensa con
  frecuencia**. El reloj dispara ahora **cada hora** (`7 * * * *`). Cada ventana de tres horas recibe
  varios intentos y basta con que llegue uno.
- **No hay riesgo de nota doble:** fuera de franja no se publica, y el turno se apunta por franja y
  día local, así que los disparos de más encuentran el turno hecho y se van en milisegundos. El
  repositorio es público, así que estas ejecuciones no cuestan nada.
- **Candado:** en `tests/unit/franjas.test.ts` se lee el workflow y se exige `cron: "7 * * * *"`.
- **Qué NO tocar:** no vuelvas a poner el reloj «solo en las horas de las franjas» — es lo que
  parecía correcto y no funciona; y no confíes la publicación al latido, que es un respaldo, no el
  camino principal.

## 35. Una foto de 427 KB para pintarla a 142 píxeles

- **Cómo se vio (29 ago 2026), midiendo la portada en el navegador:** el recurso más pesado de toda
  la página no era el video del encabezado (431 KB) sino **una foto de nota: 1880×1253 y 427 KB**.
  Y se mostraba a **142×80 píxeles** en una tarjeta. Trece veces más grande de lo necesario, en cada
  visita y en cada tarjeta. La portada pesaba 1,2 MB.
- **La causa:** a Pexels se le pedía siempre `large2x`, que es la versión más grande que tiene, y se
  guardaba tal cual. Nadie miró nunca a qué tamaño se iba a mostrar.
- **Qué se hizo, sin añadir ninguna librería:** Pexels sirve la imagen al tamaño que se le pida por
  la propia dirección (`?auto=compress&cs=tinysrgb&w=…`), así que el robot pide y guarda **dos
  tallas**: 1600 px para abrir la nota y 640 px para las tarjetas. Las tarjetas usan la pequeña; el
  encabezado usa `srcset` para que cada pantalla pida lo que necesita.
- **Y las notas viejas no se rompen:** si se pide una miniatura que no existe, el servidor devuelve
  la grande. Sin eso, todo lo publicado antes de este cambio se habría visto roto.
- **Candado:** en `tests/unit/imagenes-seo.test.ts` → «peso de las imágenes»: que a Pexels se le pida
  el ancho concreto, que la talla de tarjeta sea menor que la grande, que a un proveedor ajeno no se
  le inventen parámetros, y que el nombre de la miniatura sea previsible.
- **Qué NO tocar:** no vuelvas a pedir `large2x` a secas; no quites el respaldo del servidor (rompe
  el archivo entero); y antes de guardar una imagen, pregúntate a qué tamaño se va a ver.

## 36. El boletín de resumen: un correo cada cuatro días, no cuatro al día

- **Por qué hacía falta:** hasta ahora salía un aviso por **cada** nota publicada. Para el equipo
  está bien; para un lector son **cuatro correos al día**, que es la vía más rápida a que te marquen
  como spam y pierdas el buzón para siempre.
- **Qué es el boletín:** un solo correo cada cuatro días con lo mejor, con su foto, sus entradillas y
  su enlace de baja. Es el formato que la gente abre entera y reenvía, y **el único canal de lectores
  que no depende de Google ni de ninguna red**: si mañana cambia un algoritmo, esta lista sigue
  siendo nuestra.
- **Detalles que importan y son fáciles de hacer mal:**
  1. **Sin suscriptores confirmados NO se marca como enviado.** Si se marcara, el primer boletín de
     verdad tardaría cuatro días más en salir. Hay una prueba que lo vigila.
  2. **Si el servicio de correo rechaza (por ejemplo, el tope diario del plan), se para.** Insistir
     con el servicio diciendo que no es la forma de quemar la reputación del dominio.
  3. Las notas se ordenan por **lectores reales** y, si aún no hay datos, por fecha.
  4. Sale desde la propia corrida del robot: no hacía falta otro reloj para algo que va cada cuatro
     días.
- **Candado:** `tests/unit/boletin.test.ts` — el ritmo, que no salga dos veces seguidas, que se pueda
  apagar, que no se pueda colar código por el titular de una nota, y los tres casos de «no se manda».
- **Qué NO tocar:** no bajes los días «para mandar más» (se paga en bajas y en spam); no marques el
  boletín como enviado si no salió; y no insistas cuando el servicio de correo rechaza.

## 37. El widget para otros sitios: dónde se pinta y por qué no es un marco

- **Qué es (idea nº 5 del plan de ingresos, de Richard):** una línea de código que cualquier web pega
  y muestra nuestras últimas notas. Nos trae tres cosas a la vez: **visitas** de gente que no nos
  conocía, **enlaces desde otros dominios** —que es lo que más pesa en el posicionamiento— y marca.
- **Se sirve como JavaScript, no como marco (`iframe`), a propósito.** Un marco no aporta ni un
  enlace al posicionamiento y muchos sitios lo bloquean. Esto escribe enlaces de verdad en la página
  que lo incrusta, de los que Google sigue.
- **DÓNDE SE PINTA, que es donde estuvo el problema.** Tres intentos, en orden: (1) un hueco
  `data-losupe-aqui` que haya puesto quien nos incrusta, (2) justo donde está el script, (3) al final
  de la página. La tercera no es un capricho: **muchos sitios ponen los scripts en la cabecera** —
  Next.js lo hace solo—, y ahí un `div` no se ve. Sin ese respaldo el widget se pintaba **dentro del
  `<head>`** y no aparecía nada.
- **Y espera a que exista la página.** Con `async` en la cabecera el script puede ejecutarse **antes**
  de que exista el resto del documento, así que si no encuentra dónde pintar, espera a que cargue.
- **Los titulares se escapan.** Van dentro de un JavaScript que corre en la web **de otro**: escapar
  mal sería meterle un agujero de seguridad a quien confía en nosotros.
- **La vista previa de nuestra propia página es un caso aparte.** React vuelve a pintar el contenedor
  al hidratar y se lleva por delante lo que el widget escribió (error 418). Por eso la vista previa
  lo carga **después** de que React termine, con `VistaPreviaWidget`. Quien nos incruste no necesita
  nada de eso.
- **Candado:** `tests/unit/widget.test.ts` y, en el e2e, «el widget se puede pegar en cualquier web»:
  que se sirva como JavaScript, que cualquiera pueda pedirlo (`Access-Control-Allow-Origin: *`), que
  lleve enlaces de verdad y que **no** toque cookies ni almacenamiento en la web ajena.
- **Qué NO tocar:** no lo conviertas en un marco (pierde todo el valor de posicionamiento); no
  quites el respaldo de pintar al final de la página; y nunca metas cookies ni rastreo en código que
  corre en el sitio de otro.

## 38. Patrocinio de sección: se vende sin quemar el medio

- **Qué es (idea nº 3 del plan de ingresos):** una marca acompaña una sección entera durante un
  tiempo. Su nombre, su logo y su frase salen en la portada de esa sección. **No se escribe ninguna
  nota** — eso son los encargos, que van aparte y salen marcados como contenido patrocinado.
- **DOS REGLAS QUE NO SE NEGOCIAN,** y son las que permiten vender esto sin perder el medio:
  1. **Se dice que es publicidad, a la vista.** Etiqueta delante, fondo distinto del contenido y el
     enlace marcado con `rel="sponsored"`, que es lo que Google espera encontrar. Un patrocinio
     disimulado es exactamente lo que hace que Google Noticias eche a un medio — y que un lector deje
     de creerte, que es peor.
  2. **No toca el contenido.** El robot **no sabe** quién patrocina una sección y no escribe distinto
     por ello. La franja lo dice con todas las letras: «el patrocinio no influye en lo que
     publicamos».
- **Y si algo falla, la sección se ve igual:** si la base no responde, `patrocinadorDeSeccion`
  devuelve `null` en vez de lanzar. Un anuncio jamás puede tumbar una página de contenido.
- **Un fallo que dejó rastro:** al añadir las cuatro columnas nuevas, el `UPDATE` quedó pidiendo 16
  parámetros y pasando 12, y guardar un patrocinador empezó a fallar en silencio (la ruta se caía y
  no redirigía). Lo cazó el e2e del panel. **Al añadir una columna hay que tocar los DOS sitios**:
  el `INSERT` y el `UPDATE`.
- **Candado:** `tests/unit/patrocinio.test.ts` — que la consulta exija patrocinador activo y fecha
  vigente, que la frase salga en el idioma que toca, y que sin base no explote. En el e2e, que los
  campos estén en la ficha del panel.
- **Qué NO tocar:** no quites la etiqueta de «Patrocinado» ni el `rel="sponsored"`; no le pases al
  robot quién patrocina una sección; y no dejes que un fallo del anuncio pueda romper la página.

## 39. Redes sociales: todo escrito, esperando solo la llave

- **Qué es:** cada nota se anuncia sola en Telegram, Bluesky, Mastodon y Facebook. Guía completa de
  encendido en [`docs/redes-sociales.md`](redes-sociales.md).
- **Por qué esas cuatro:** son las que se pueden encender **hoy**, sin aprobación y sin pagar (salvo
  Facebook, que espera la revisión de Meta). X cobra por publicar desde un programa e Instagram exige
  cuenta de empresa aprobada. Añadir una quinta es un archivo en `src/lib/redes/` y una línea en la
  lista `REDES` — todos los adaptadores tienen la misma forma a propósito.
- **EL DETALLE QUE SE ESCAPA (Bluesky):** el enlace no se detecta solo. Hay que marcarlo con un
  «facet» que dice en qué **BYTES UTF-8** empieza y acaba. Contando letras, un titular con tildes
  desplaza la marca y el enlace sale como texto muerto. `facetsDeEnlace()` cuenta bytes; la prueba
  se pone roja si alguien lo cambia por `indexOf` (comprobado en rojo el 29 ago 2026).
- **El orden de sacrificio del texto:** primero se van las etiquetas, después se acorta el gancho, y
  **el titular y el enlace no se tocan jamás**. Un post sin enlace no sirve para nada.
- **Los caracteres se cuentan por símbolos visibles, no por unidades UTF-16.** Un emoji es uno. Con
  `.length` un post de 299 se rechaza por pasarse de 300.
- **Tres reglas del envío:** (1) nunca frena la publicación — la nota ya está en el sitio; (2) el
  fallo se VE, escrito en `social_posts` con su motivo y en rojo en el panel, nunca un `catch` mudo;
  (3) nunca dos veces la misma nota en la misma red.
- **La tabla nace con su UNIQUE dentro del `CREATE TABLE`**, no con un índice añadido después. Un
  `CREATE UNIQUE INDEX` sobre datos que ya existen tumbó el esquema entero el 28 ago 2026
  (candado 37). Hay una prueba que exige que siga así.
- **Ni el panel ni `/__health` enseñan una llave.** Solo el NOMBRE de la que falta, para poder
  pegarla. `/__health` es público: una llave asomada ahí es una llave regalada. Dos pruebas lo fijan.
- **Un fallo colocado en schema.sql lo cazó otra prueba:** las tablas tienen que crearse ANTES de
  cualquier `INSERT`/`UPDATE` del archivo. Puse el `CREATE TABLE` al final y saltó sola.
- **Candados:** `tests/unit/redes.test.ts` (22 pruebas) y dos en `tests/e2e/smoke.spec.ts`.
- **Qué NO tocar:** el conteo en bytes de los facets; el orden de sacrificio del texto; el `UNIQUE`
  dentro del `CREATE TABLE`; y que el estado de las redes no devuelva nunca un valor de variable.

## 40. La regla del 90 % ya no es un papel: es un semáforo

- **El problema:** la regla de la casa dice que todo lo que toca **dinero, datos personales, sesiones
  o permisos** va con 90 % de cobertura. Estaba escrita en un documento, y un documento no detiene a
  nadie. El umbral real del proyecto era 60 % global y punto: se podía tocar el precio de un paquete
  sin una sola prueba y el build salía verde.
- **Qué se hizo (29 ago 2026):** umbrales **por archivo** en `vitest.config.mts`. Ocho archivos
  clavados al 90 % de líneas y sentencias: `orders.ts` (el dinero), `subscribers.ts` (los correos de
  la gente), `lectores.ts` y `trafico.ts` (datos de quien nos lee), `anti-bots.ts` (la puerta),
  `patrocinio.ts`, `budget.ts` y `model-guard.ts` (el tope de gasto y el bloqueo de modelos caros).
- **Comprobado en rojo:** al borrar las pruebas del dinero, el build se cae con
  `Coverage for lines (73.91%) does not meet "src/lib/orders.ts" threshold (90%)`.
- **Lo que se cubrió al hacerlo** (y son cosas que importan, no relleno):
  - **El precio NO viene del formulario.** El esquema no acepta `priceUsd` ni `notesTotal`, y
    `createOrder` los lee del catálogo `PLANS`. Un pedido nace siempre en `'new'`: nadie se declara
    pagado a sí mismo. Y los encargos nunca pasan de lo pagado, aunque manden ocho ideas con un plan
    de una nota.
  - **Un suscriptor nunca nace confirmado** y su enlace de baja se crea con él. Confirmar dos veces
    sigue diciendo que sí — pasa de verdad: se pulsa el enlace, se vuelve atrás y se pulsa otra vez.
  - **El recordatorio se marca aunque el correo falle**, para que nadie reciba el mismo aviso dos
    veces; y el motivo del fallo queda escrito, no se traga.
  - **Si la base se cae, el formulario NO se cierra a todo el mundo.** Perder clientes de verdad por
    un fallo nuestro es peor que dejar pasar un mensaje de spam.
  - **El tablero de tráfico mide todo desde la MISMA fecha de arranque.** Si cada consulta empezara
    un día distinto, los números no cuadrarían entre sí y el tablero mentiría sin que se notara.
- **Global:** de 74,1 % a 77,2 % de líneas, con el umbral subido a 76 (solo sube, nunca baja).
- **Qué NO tocar:** no bajes ningún umbral para que pase un cambio. Si algo está rojo, se arregla el
  cambio; no se apaga el semáforo.

## 41. El guardia que mataba al trabajador puntual

- **Cómo se veía:** el 28 de agosto de 2026 salieron **2 notas de 4**. En el panel, casi todas las
  corridas figuraban en `error` — y sin embargo las notas estaban publicadas. Cinco intentos
  seguidos en la misma franja, cada uno con su llamada de pago a la IA.
- **Cómo se cazó:** midiendo, no suponiendo. Se añadió a `/__health` el desglose de **quién dispara
  cada corrida** y salió el patrón entero: los intentos caían cada 15-20 minutos, exactamente el
  período de `closeStaleRuns`.
- **La causa real, y son dos cosas encadenadas:**
  1. `closeStaleRuns` daba por muerta cualquier corrida de más de **15 minutos**. Escribir una nota
     bilingüe con imagen tarda de verdad unos quince. El guardia mataba a la corrida **en el mismo
     instante en que terminaba de publicar**.
  2. `claimTick` decidía si reintentar mirando **el estado de la última corrida**. Como esa corrida
     acababa de marcarse `error`, creía que el turno seguía pendiente y volvía a escribir. Cuatro
     veces más. Cada una gastando dinero por una nota que ya estaba en la portada.
- **El arreglo, de raíz:**
  - El turno se da por hecho **si hay una nota publicada dentro de la ventana de esta franja**, diga
    lo que diga el estado de la corrida. **Una nota publicada no miente; un estado sí.**
  - `MINUTOS_ANTES_DE_DARLA_POR_MUERTA = 30`. Un guardia que mata al trabajador puntual no es un
    guardia, es el problema.
- **Lo que se descubrió de paso, y hay que decirlo:** el reloj de GitHub **no sirve** para esto. Con
  el cron configurado cada hora (24 disparos diarios), el 28 de agosto llegaron **dos**. El cron de
  la plataforma sí dispara; lo que sostenía el diario, en la práctica, era el **latido de las
  visitas** — que solo existe si alguien entra al sitio a esa hora.
- **Candado:** cuatro pruebas en `tests/unit/franjas.test.ts` (comprobadas en rojo el 29 ago 2026:
  al quitar la comprobación de la nota publicada, la prueba falla) y dos en `tests/unit/robot.test.ts`
  para el desglose de relojes.
- **Qué NO tocar:** no bajes `MINUTOS_ANTES_DE_DARLA_POR_MUERTA` por debajo de 30, y no vuelvas a
  decidir el reintento por el estado de la corrida. Mira si la nota salió.

## 42. Dos notas para el mismo tema: el archivo del diario

- **Cómo se veía (lo vio Richard el 29 ago 2026):** el diario publicó «Sanciones económicas y el
  Estrecho de Ormuz» el día 24 y, cinco días después, «Medidas económicas y rutas comerciales». Dos
  notas distintas contando lo mismo. Sus palabras: _«hay de tantas cosas que hablar en el mundo que
  pudimos haber hecho sobre otra»_.
- **La causa real, y era estructural:** la comprobación de «esto ya lo escribimos» **solo existía
  dentro del banco de ideas propias** (`siguienteIdea` en `ideas.ts`). Una nota de actualidad venida
  del RSS **no se comparaba con nada**. Podía repetir una guía de la semana pasada y nadie se
  enteraba. El algoritmo no faltaba: faltaba que alguien lo llamara.
- **Y un segundo fallo que las hacía parecer gemelas:** la nota de actualidad se tituló «…una guía
  para entender su impacto global», que es la plantilla de las guías duraderas. Una noticia se
  titula diciendo qué pasó.
- **LA EXCEPCIÓN, tan importante como la regla.** Hay temas que se cuentan varios días seguidos y
  está bien: un terremoto, una crisis, una elección. Ahí cada nota es un capítulo — cuántas víctimas
  van, qué países mandaron ayuda, qué dijo el gobierno. **Eso no es repetir: es seguir una noticia.**
  Lo que no vale es contar otra vez lo mismo con otras palabras.
- **Cómo se distingue una cosa de la otra: por los HECHOS NUEVOS.** Un seguimiento trae cifras,
  nombres o fechas que la nota anterior no tenía. Una repetición trae sinónimos. Hacen falta dos
  hechos nuevos para que cuente como capítulo.
- **Las tres señales de `revisarArchivo()` (`src/lib/robot/archivo.ts`), de la más fuerte a la más fina:**
  1. **La misma fuente es el mismo hecho.** Si citamos la misma URL que una nota reciente, se
     descarta sin más. Barato y exacto (se compara sin `www.` ni barra final).
  2. **Mismo tema** (parecido ≥ 0,6 sobre conceptos): se descarta salvo que traiga hechos nuevos.
  3. **Misma historia, otro ángulo** (parecido ≥ 0,25 **y** comparten un nombre propio): es el caso
     del terremoto, donde una nota habla de víctimas y otra de la ayuda. Con hechos nuevos, se
     escribe como capítulo; sin ellos, se descarta.
- **Detalles que costaron una vuelta y no hay que deshacer:**
  - Las palabras de PLANTILLA («guía», «entender», «impacto», «curiosidades») **no cuentan** para el
    parecido: las ponemos nosotros en el molde y hacían que dos guías de temas distintos parecieran
    la misma nota.
  - Los sinónimos llevan a una forma canónica **estable** (siempre el primero del grupo). Si «btc»
    apuntara a «bitcoin» y «bitcoin» a «btc», dos textos idénticos saldrían distintos.
  - Los sinónimos de varias palabras («estados unidos» → «eeuu») se cambian **antes** de trocear el
    texto. Si se trocea primero, se parten en palabras sueltas y dejan de ser el mismo concepto.
  - Se usa el coeficiente de solapamiento y no Jaccard: un titular corto y una entradilla larga
    sobre el mismo hecho dan un Jaccard bajísimo aunque hablen exactamente de lo mismo.
- **Si todos los temas de la cola repiten, no se publica.** Mejor un hueco que la misma nota dos
  veces. Y cada tema descartado se aparta con **su motivo escrito** en la cola, no en silencio.

### El segundo paso: el jefe de redacción

**El filtro de arriba es barato pero corto de vista, y hay que decirlo claro.** Compara palabras.
Con los **cuatro** titulares reales del caso —resultó que no eran dos notas repetidas, sino cuatro—
el parecido léxico entre pares baja hasta **0,25**. Para cualquier lector son la misma nota cuatro
veces; para un algoritmo que cuenta palabras compartidas, no.

Por eso, después del filtro barato, se le pregunta al modelo si el tema ya está contado
(`preguntarALaMesa`). Detalles que importan:

- Usa **`gemini-2.5-flash-lite`**, el más barato del catálogo: es una decisión de dos líneas, no una
  redacción. Cuesta milésimas de centavo y se hace **una vez por corrida**, antes de gastar en
  escribir.
- **Temperatura 0** y `responseSchema`: una decisión, no una redacción.
- Al modelo se le explica la excepción del seguimiento **con el ejemplo del terremoto**, y se le
  dice que **ante la duda publique**: perder una nota buena es peor que publicar una parecida.
- **NUNCA frena el diario.** Sin llave, si el modelo falla o si tarda, devuelve `null` y se publica
  igual. Un guardia de calidad que tumba la publicación es peor que una nota parecida.

- **Candado:** 21 pruebas en `tests/unit/archivo.test.ts`, con el caso real de Richard como primera
  prueba. Comprobado en rojo el 29 ago 2026: al desactivar el filtro en `pickCandidate`, la nota
  repetida vuelve a colarse y dos pruebas fallan.
- **Qué NO tocar:** no quites la llamada a `revisarArchivo` en `pickCandidate` (ahí estaba el
  agujero, no en el algoritmo); no metas las palabras de plantilla en el parecido; y no conviertas
  el seguimiento en repetición — un diario que no puede seguir una noticia no es un diario.

## 43. Una base vacía no se podía crear (y la prueba que lo tapaba)

- **Cómo apareció:** al borrar la base local para probar una nota nueva, el sitio entero devolvió
  **500** y `/__health` dijo `no such table: authors`. En producción no se veía nada raro, porque
  allí las tablas ya existen desde el primer día.
- **La causa:** `applySchema` ejecutaba **primero todos los `ALTER TABLE` y después los
  `CREATE TABLE`**. El razonamiento escrito era «primero las columnas nuevas, lo que venga después
  puede necesitarlas» — cierto para los `INSERT` del final, pero en una base vacía el primer
  `ALTER TABLE authors …` falla con «no such table», el error se propaga y **no se crea ni una sola
  tabla**. Una restauración, una copia o un entorno nuevo sencillamente no arrancaban.
- **El arreglo: TRES fases, y el orden es el candado.**
  1. `CREATE` → las tablas existen, con sus columnas de origen.
  2. `ALTER` → añade lo que falte. En una base recién creada dan «duplicate column name», que es
     justo el único error que se tolera.
  3. El resto (`INSERT`/`UPDATE`) → ya encuentran todas las columnas.
- **LO QUE MÁS IMPORTA DE ESTA ENTRADA: por qué ninguna prueba lo cazó.** Existía
  `tests/unit/sqlite-d1.ts`, presentado como «SQLite de verdad» frente a la D1 falsa. Pero su método
  `batch()` **devolvía éxito sin ejecutar nada**. Todo lo que pasara por `batch` —el esquema entero,
  por ejemplo— salía en verde sin haber creado una sola tabla. Era una D1 falsa disfrazada de SQLite
  real, que es peor que una D1 falsa: da confianza que no se ha ganado. Ahora `batch()` ejecuta de
  verdad, dentro de una transacción, como hace D1.
- **Candado:** tres pruebas en `tests/unit/schema-guard.test.ts` que crean el esquema **completo**
  en una base vacía de verdad y comprueban las tablas, las columnas que añaden los `ALTER` y los
  datos base; más una que fija el orden de las fases. Comprobado en rojo el 29 ago 2026: al devolver
  los `ALTER` al principio, dos pruebas fallan.
- **Qué NO tocar:** no muevas los `ALTER` delante de los `CREATE`; y no vuelvas a dejar un ayudante
  de pruebas que finja ejecutar SQL. Si dice que es SQLite real, tiene que ejecutar.

### De paso: una prueba atada a la posición

La prueba «la nota de Mercatren es la principal» se puso roja **solo porque se publicó una nota más
nueva**. Buscaba `article` y daba por hecho que era la primera. Ahora busca la nota **por su
titular**. Una prueba que se rompe cada vez que el diario hace su trabajo no protege nada: enseña a
ignorar el rojo, que es exactamente como se cuela un fallo de verdad.

## 44. La miniatura vacía: portadas dibujadas por nosotros

- **Cómo se veía (lo vio Richard el 29 ago 2026):** en la nota de los cierres de cuentas, donde iba
  la miniatura había un cuadro azul oscuro con la «l.» del logotipo —que además se lee como un uno—.
  Sus palabras: _«quedó horrible, de fea… las miniaturas son muy importantes porque son las que
  jalan al usuario a leer»_. Tenía razón: en una portada de celular el pulgar baja rápido y lo que
  lo frena es la imagen. Un hueco vacío es una nota que nadie abre.
- **El arreglo:** `src/lib/portadas.ts` dibuja una portada que **cuenta el tema**, leyendo el
  titular. La idea de Richard era la correcta —«un banco con una X grande roja o el símbolo de
  prohibido»— y es literalmente lo que sale ahora. Tabla completa de símbolos en
  [`docs/imagenes.md`](imagenes.md).
- **Por qué SVG dibujado y no una imagen de IA:** sale al instante, no cuesta nada y no depende de
  ninguna llave, así que puede ir en TODAS las notas sin foto y no solo en las que alcance el
  presupuesto del día. La imagen generada y la foto de Pexels siguen siendo la primera y la segunda
  opción; esto es la red que impide el hueco vacío.
- **TRES COSAS QUE SE VIERON EN PANTALLA Y NO SE DEDUCEN LEYENDO CÓDIGO:**
  1. **El titular se salía por la derecha.** El primer intento contaba LETRAS por línea. No vale:
     «mmm» ocupa el triple que «lil». Hay que medir el ancho real (`anchoAprox`), con un 6 % de
     margen — equivocarse por ancho solo hace la letra un punto más pequeña; equivocarse por estrecho
     saca el texto de la imagen.
  2. **Hacen falta DOS versiones.** La grande lleva el titular dentro porque viaja sola (WhatsApp,
     Google). La de tarjeta (`-mini`) va **sin una letra**: en el sitio se pinta a ~140 px con el
     titular escrito al lado, donde el texto de dentro no se lee y encima compite con el de fuera.
  3. **Al compartir hacía falta PNG.** WhatsApp, Facebook y X **no pintan SVG** en la vista previa.
     Antes el Open Graph iba a `undefined` sin foto, así que la nota se compartía sin imagen — y por
     WhatsApp es por donde llega la gente. Ahora hay una tarjeta PNG por sección en `public/og/`,
     generada con `node scripts/generar-og.mjs` (usa Playwright, ya instalado: cero dependencias).
- **Candados:** 13 pruebas en `tests/unit/portadas.test.ts` (que el símbolo específico gane al
  genérico, que ninguna línea se salga del ancho, que un `&` en el titular no deje la imagen en
  blanco, que la miniatura no lleve texto) y 3 en `tests/e2e/smoke.spec.ts` (que la imagen cargue de
  verdad con 200 y su tipo, y que el Open Graph sea PNG).
- **Qué NO tocar:** lo específico manda sobre lo genérico al elegir símbolo; el texto se parte
  midiendo ancho, nunca contando letras; la miniatura no lleva texto dibujado (el titular sí va en
  el `aria-label`, para quien usa lector de pantalla); y el Open Graph apunta a PNG, nunca al SVG.

## 45. La nota sembrada a mano se quedaba sin foto

- **Cómo se veía (Richard, 30 ago 2026):** en la portada, la nota de los cierres de cuentas salía
  con el icono dibujado **al lado de tres notas con fotos reales**. Sus palabras: _«pareciera que es
  una imagen de esas que salen cuando falta una imagen»_. Y tenía razón. El dibujo no estaba mal
  hecho: el problema es que **junto a fotos de verdad, un icono se lee como un hueco**. El contraste
  lo delata.
- **La causa, y era más tonta de lo que parecía:** `PEXELS_API_KEY` llevaba días puesta y el robot
  ilustra todas sus notas. Pero esa nota **se sembró a mano desde el repositorio**, y las semillas
  nunca pasaban por el ilustrador. Nadie las miraba.
- **El arreglo NO fue ponerle una foto a esa nota.** Es que cualquier nota publicada sin imagen se
  ilustre sola —venga del robot, de una semilla o del panel—. `rescatarImagenes()` corre al final de
  **cada** corrida y hay un botón en el panel para no esperar. Un fallo se arregla para todas.
- **Con qué se busca la foto importa tanto como buscarla:** se usa el titular **en inglés** (los
  bancos de fotos tienen mucho más material etiquetado así) y se quitan las palabras que **no se
  pueden fotografiar** — cifras, «seis meses», «guía», «curiosidades». Buscar «20.682 quejas en seis
  meses» devuelve fotos genéricas de oficina que no dicen nada; buscar «bank account closures», la
  foto que toca.
- **Nunca frena la publicación.** Si no hay foto, la nota queda con su portada dibujada (candado 44)
  y el motivo queda escrito por nota. Un fallo en una nota no deja a la siguiente sin foto.
- **El orden completo sigue igual** y está en [`docs/imagenes.md`](imagenes.md): imagen propia
  generada → foto real de Pexels → portada dibujada. Lo que cambió es que **ahora todas las notas
  entran en ese orden**, no solo las que escribe el robot.
- **Candado:** 10 pruebas en `tests/unit/rescate-imagenes.test.ts` — que las palabras de búsqueda
  sean fotografiables, que solo se rescaten notas publicadas y de verdad sin imagen (incluida la
  cadena vacía), que el crédito del fotógrafo se guarde, que un fallo quede escrito con el nombre de
  la nota, y que un fallo en una no deje a la siguiente sin foto.
- **Qué NO tocar:** no quites el rescate del final de la corrida; no busques fotos con el titular
  entero ni en español; y no dejes de guardar el crédito del fotógrafo — es la condición de la
  licencia de Pexels.

## 46. La ola del mar: una foto real que no tenía nada que ver

- **Cómo se veía:** al arreglar el candado 45, el rescate le puso a la nota de los cierres de cuentas
  bancarias… **una foto de una ola rompiendo en el mar**. Con su crédito y todo.
- **La causa, y es mía:** la primera versión sacaba las tres **primeras** palabras «útiles» del
  titular en inglés. Para _«the **wave** of bank account closures»_ eso dio `wave`, y el banco de
  fotos devolvió, muy obedientemente, una ola.
- **La lección, que vale más que el arreglo:** **una foto real que no tiene nada que ver es PEOR que
  un icono.** El icono al menos no miente; la foto equivocada hace pensar que el sitio está roto o
  que nadie lo mira. Al «arreglar» el hueco vacío estuve a punto de dejar algo peor de lo que había.
- **Y el fallo de fondo: un titular no describe una foto.** Lleva cifras («20.682»), metáforas («la
  ola de», «golpea») y giros que no se pueden fotografiar.
- **El arreglo, en dos capas:**
  1. **Se le pregunta al modelo qué se debería VER** (`preguntarQueFoto`, `flash-lite`, milésimas de
     centavo). Es lo que ya hacía el redactor con sus propias notas (`image_keywords`) y que el
     rescate se había saltado. En las instrucciones va el caso real: _«si el titular dice la ola de
     cierres de cuentas, la foto no es una ola del mar: es una tarjeta bancaria, un cajero o la
     fachada de un banco»_.
  2. **La heurística de respaldo, arreglada.** Ya no se come las metáforas (lista `METAFORAS`) y
     toma las **últimas** palabras, no las primeras: en un titular de diario, delante va el gancho
     (la cifra, la metáfora) y detrás el sustantivo de verdad.
- **Candado:** 15 pruebas en `tests/unit/rescate-imagenes.test.ts`, con la ola como primer caso.
  Comprobado en rojo el 31 ago 2026: al devolver `slice(0, 3)` y quitar el filtro de metáforas,
  vuelve a salir `wave` y dos pruebas fallan.

### Segunda vuelta: la pancarta

Con el arreglo puesto, la foto pasó de una ola del mar a **una manifestación con una pancarta que
decía «IMMIGRANTS MAKE AMERICA GREAT»**. Del tema, real, y aun así no la correcta: la nota es de
servicio —explica un problema y hasta desmiente un bulo—, y una pancarta le pone al diario una
opinión que el texto no tiene.

Dos reglas más en las instrucciones, y las dos salieron de **mirar el resultado**, no de pensarlo:

- **Fotografía LA COSA, no a quién le pasa.** Para una nota sobre cuentas cerradas a inmigrantes, la
  foto es el banco o la tarjeta, no una manifestación.
- **Nada de carteles ni pancartas**, salvo que la nota sea justamente sobre una protesta.

### Y lo que de verdad cierra esto: que mande una persona

Ninguna regla va a acertar siempre con una foto. Por eso en **Panel → Notas** cada nota tiene un
botón **«Otra foto»**. Quien decide si una imagen pega con una nota es una persona, no un modelo, y
ahora esa persona no tiene que pedirle nada a nadie para cambiarla.

- **Qué NO tocar:** no quites el filtro de metáforas ni vuelvas a tomar las primeras palabras del
  titular; no quites las reglas de «la cosa, no quién» y «nada de pancartas»; y no quites el botón
  «Otra foto» — es el único que acierta siempre.

## 47. Ninguna nota se marcaba como noticia (y por eso se repetían y no entrábamos en Google Noticias)

- **Cómo se veía (Richard, 6 sep 2026, segunda vez que lo reporta):** en dos días salieron cuatro
  notas que eran dos. «Diésel a precios récord» (día 5, fuente Clarín) y «Diésel caro: guía para
  entender…» (día 6, fuente Infobae). «Conflictos económicos globales» (día 5, El País) y
  «Conflictos globales y tu bolsillo» (día 6, Yucatán). Sus palabras: _«con tanta información aquí
  en el mundo uno no puede repetir lo mismo»_.
- **LA CAUSA RAÍZ, que resultó ser otra cosa y explicaba las dos quejas a la vez.** El tipo de nota
  se decidía con un porcentaje:
  `noteKind = todayTotal % 10 < Math.round(evergreenRatio * 10) ? "evergreen" : "news"`.
  Con 4 notas al día, `todayTotal` solo llega a 3, y **3 siempre es menor que 5**. Es EXACTAMENTE el
  mismo fallo aritmético que tumbó la escaleta (candado 20), repetido en otro sitio del archivo.
  **Ninguna nota se marcó nunca como noticia.** Consecuencias, las dos graves:
  1. Todos los titulares salían con forma de guía («guía para entender…», «claves para…»), y por eso
     **se parecían entre sí**. Lo que Richard veía como notas repetidas era, en parte, el molde.
  2. En los datos estructurados salían como `Article` y no como `NewsArticle`: **Google Noticias no
     veía ni una sola noticia**. El diario llevaba semanas sin poder entrar por esa puerta.
- **El arreglo:** se quita el porcentaje. Lo decide la escaleta, igual que el género — si la franja
  pidió actualidad, es una **noticia**; las guías y curiosidades salen por su propia rama. El ajuste
  `evergreen_ratio` se conserva por compatibilidad pero ya no decide nada.
- **Y el segundo agujero, el de la repetición de verdad:** el mismo hecho contado por **otro medio**.
  El filtro comparaba URLs de fuente (distintas) y el parecido léxico bajaba a **0,00** en el caso de
  los conflictos. Pero lo que de verdad lo dejó pasar fue **una instrucción mía**: al jefe de
  redacción le había escrito _«ante la duda, di que NO es repetido»_. Con ese sesgo, la segunda
  cobertura pasa siempre. Ahora dice lo contrario, y con motivo escrito: hay decenas de temas
  esperando; perder uno no cuesta nada, repetirse sí.
- **Tres cambios más en el mismo sitio:**
  - A la mesa se le pasan **las entradillas y las fechas**, no solo titulares. Con el titular a secas
    no se puede saber si el hecho avanzó.
  - Se le dice explícitamente que **otro medio no es una noticia nueva**, y que una guía sobre algo
    ya contado tampoco.
  - **Dos umbrales en vez de uno.** `UMBRAL_SEGURO` (0,6) descarta sin preguntar; `UMBRAL_PARECIDO`
    (0,45) solo marca, y decide la mesa. El diésel dio **0,50** y con un único umbral en 0,6 pasaba
    sin que nadie lo mirara. Bajar el umbral no corta más notas: hace **consultar** más, y consultar
    cuesta milésimas de centavo.
- **Candados:** `tests/unit/tipo-de-nota.test.ts` (4 pruebas, con la aritmética vieja demostrada
  número a número y la comprobación de que una nota `news` declara `NewsArticle`) y 5 pruebas nuevas
  en `tests/unit/archivo.test.ts` con los cuatro titulares reales. Comprobado en rojo el 6 sep 2026:
  al devolver el porcentaje, dos pruebas fallan.
- **Qué NO tocar:** no devuelvas el porcentaje para decidir el tipo de nota —falló dos veces por la
  misma aritmética—; no vuelvas a poner «ante la duda, publica» en las instrucciones de la mesa; y no
  subas `UMBRAL_PARECIDO` a 0,6 pensando que se corta de más: lo que hace es consultar.

## 48. Next.js 16.3.2 → 16.3.4: dos fallos de ejecución remota sin autenticación

- **Cómo apareció:** `npm run verify` marcó **1 crítica y 5 altas** el 9 sep 2026, en una corrida
  normal. No lo reportó nadie: lo cazó la compuerta de seguridad del blindaje.
- **Qué era:** dos avisos de Next.js con **ejecución remota de código sin autenticación**:
  - [GHSA-p293-qw3h-jr36](https://github.com/advisories/GHSA-p293-qw3h-jr36) — solo servidores
    Windows. **No nos afectaba** (corremos en Workers), pero venía en el mismo paquete.
  - [GHSA-2xp9-vwfh-vxw4](https://github.com/advisories/GHSA-2xp9-vwfh-vxw4) — en la API de
    optimización de imágenes **cuando se usan archivos AVIF**. Esta sí podía tocarnos.
- **El arreglo:** subir a **16.3.4**, que es un parche (`16.3.2` → `16.3.4`, sin cambio mayor).
  Fijado con `--save-exact`. Verificado después: tipos, 470 pruebas, build de OpenNext y 178 e2e,
  todo en verde.
- **LO QUE QUEDA, Y POR QUÉ SE QUEDA ASÍ.** Siguen 4 avisos «high» encadenados:
  `wrangler` → `miniflare` → `sharp` → `libheif`. **El «arreglo» que propone npm es BAJAR wrangler
  de 4.125.0 a 4.15.2**, que es retroceder cientos de versiones y rompería el build. No se hace.
  Además `sharp` es una herramienta de **desarrollo y emulación local**: no viaja al worker
  publicado, así que no está expuesta en producción. Se revisa en cada actualización de wrangler.

### Y la compuerta que medía mal

El `pre-push` se puso rojo y **no se saltó el hook** (eso está prohibido). Al mirarlo, el problema
era la medición: `npm audit` a secas audita **todo**, incluidas las herramientas que solo corren en
la máquina. Con ese criterio la compuerta se queda roja para siempre, y una compuerta que siempre
está roja es una compuerta que se acaba ignorando.

Dos correcciones, ninguna de ellas es bajar el listón:

1. **`@opennextjs/cloudflare` estaba mal clasificada**, en `dependencies`. Es una herramienta de
   **compilación** —convierte el proyecto en un `_worker.js`— y no viaja al worker publicado. Pasó a
   `devDependencies`, que es donde le toca. El CI instala con `npm ci`, que también instala las de
   desarrollo, así que la publicación no cambia.
2. **El script `audit` ahora separa los dos mundos:**
   `npm audit --omit=dev --audit-level=high` **bloquea** (es lo que llega a producción) y
   `npm audit --audit-level=high || true` **informa** de lo demás sin frenar el push.

Resultado tras las dos: **0 vulnerabilidades en producción**, y las de las herramientas siguen
saliendo en pantalla en cada corrida para no perderlas de vista.

### Y el fallo que metí al arreglar lo anterior: la compuerta apagada

La primera versión del script fue esta, y está mal:

```
npm audit --omit=dev --audit-level=high && npm audit --audit-level=high || true
```

**En shell, `A && B || C` se agrupa como `(A && B) || C`.** Si A falla —es decir, si HAY
vulnerabilidades altas en producción— el `|| true` lo tapa y el script **devuelve 0**. La compuerta
bloqueante no bloqueaba nada, y encima se veía verde. Es el fallo silencioso que más daño hace: un
semáforo apagado que parece funcionar.

La forma correcta agrupa el fallback para que solo cubra al audit informativo:

```
npm audit --omit=dev --audit-level=high && { npm audit --audit-level=high || true; }
```

**Lo cazó la revisión automática de seguridad del commit, no una persona.** Merece decirse: yo lo
había dado por bueno.

- **Candado:** `tests/unit/compuerta-audit.test.ts` — comprueba la forma agrupada **y lo demuestra
  ejecutando el shell**, no de palabra: `false && echo ok || true` devuelve 0 y
  `false && { echo ok || true; }` devuelve 1. Comprobado en rojo el 9 sep 2026 devolviendo la forma
  vieja.

- **Cómo se comprueba:** `npm audit --omit=dev --audit-level=high` no debe devolver nada. El
  `--omit=dev` es lo que separa lo que de verdad llega a producción de las herramientas de la
  máquina.
- **Qué NO tocar:** no aceptes un `npm audit fix --force` a ciegas — aquí propone un downgrade
  mayor. Y no bajes el umbral del audit para que pase: eso es apagar el semáforo.

## 49. La miniatura rota: pedir una imagen que no existe

- **Cómo se veía (Richard, 10 sep 2026):** en la portada, la nota del casillero salía con el
  recuadro gris y el **texto alternativo escrito** en vez de la foto. Al abrir la nota se veía bien;
  en la tarjeta, muerta. Sus palabras: _«la miniatura no llama la atención, está muerta… esto no
  debería volver a pasar más nunca»_.
- **La causa:** `rutaMiniatura()` convertía `x.jpg` en `x-sm.jpg` para **cualquier** imagen. Eso
  vale para las fotos del robot, que viven en R2 y donde el worker sirve la grande si falta la
  pequeña (hay un respaldo escrito para eso). Pero las notas sembradas a mano llevan sus imágenes en
  `/img/notas/…`, que las sirve el **servidor de estáticos** — y ahí no hay ningún respaldo.
  Resultado: **404 y hueco roto**.
- **No era solo esa nota.** NINGUNA imagen local tenía miniatura, así que la nota de Mercatren de
  agosto estaba igual de rota desde el primer día. Nadie lo vio porque ya no estaba en portada.
- **El arreglo, en tres piezas:**
  1. **`rutaMiniatura` ya no inventa rutas.** Pide la pequeña siempre para `/media/` (R2, con su
     respaldo) y, para las locales, **solo si están en `CON_MINIATURA`**.
  2. **`npm run miniaturas`** genera las versiones pequeñas de `public/img/notas/` (640 px, como las
     del robot) **y escribe la lista** en `src/lib/miniaturas-locales.ts`. La lista se genera, no se
     escribe a mano: en el worker no hay disco que consultar y una lista a mano se desactualiza al
     primer descuido.
  3. Con eso, la tarjeta del casillero pasó de descargar **99 KB a 23 KB** — que es además el
     candado 35, el de no servir una foto enorme para pintarla a 142 píxeles.
- **Y lo que Richard señaló además del error técnico:** _«no llama la atención»_. Tenía razón por
  otro motivo — la imagen era **una captura de pantalla del sitio**, y a 140 píxeles una captura es
  una mancha gris. Se le quitó la portada para que el rescate le ponga una **foto real**; las
  capturas siguen dentro del cuerpo, que es donde explican algo.
- **Candados:** `tests/unit/imagenes-de-notas.test.ts` (7 pruebas) — recorre TODAS las semillas y
  exige que cada imagen exista en disco, que **cada una tenga su miniatura** (con el mensaje de
  error diciendo `corre npm run miniaturas`), que la miniatura pese menos que la grande, y que la
  lista generada **no mienta**. Comprobado en rojo el 10 sep 2026 borrando una miniatura.
- **Qué NO tocar:** `rutaMiniatura` no puede volver a inventar el `-sm` para rutas locales; la lista
  `miniaturas-locales.ts` se genera con el script, nunca a mano; y al añadir una imagen a una nota
  se corre `npm run miniaturas` — si se olvida, la prueba lo dice antes del push.

## 50. El edificio nevado: la foto tiene que corresponder, o no va

- **Cómo se veía:** al quitarle la captura de pantalla a la guía del casillero, el rescate le puso
  **una foto de un edificio universitario nevado en Milwaukee**. Para una guía sobre un casillero en
  Miami. Con su crédito y todo.
- **Es la TERCERA foto equivocada seguida**, y ahí está la lección: primero fue una ola del mar en
  una nota de bancos (candado 46), luego una pancarta de protesta, ahora un edificio nevado. Las dos
  veces anteriores afiné **las palabras de búsqueda**. No bastaba.
- **La causa real, que no era el prompt:** el banco de fotos **siempre devuelve algo**, tenga que ver
  o no, y nos quedábamos con **la primera**. Mientras nadie mire el RESULTADO, la foto equivocada
  vuelve. Afinar la búsqueda mejora la probabilidad; no cierra el agujero.
- **El arreglo, que sí lo cierra:** se piden **quince** fotos y se comprueba que la **descripción**
  de la foto (`alt`, que Pexels devuelve en cada una) **coincida con lo que se buscó**. Gana la que
  coincide en más palabras. **Si ninguna coincide, no se pone ninguna** y la nota se queda con su
  portada dibujada.
- **La regla de fondo, y vale para todo:** _una foto que no tiene nada que ver es PEOR que no tener
  foto._ El hueco no engaña; la foto equivocada sí, y hace pensar que el diario no lo mira nadie.
- **Y sin nada que verificar, tampoco hay foto.** Si no quedan palabras útiles con las que comparar
  (todas muy cortas, o ninguna), se devuelve `undefined`. Aceptar a ciegas es exactamente lo que
  trajo la ola.
- **Candado:** 5 pruebas en `tests/unit/rescate-imagenes.test.ts`, con el edificio nevado y la ola
  como casos. Comprobado en rojo el 10 sep 2026: al devolver «si ninguna coincide, la primera», dos
  pruebas fallan.

### La cuarta: una bandera, y el diagnóstico que faltaba

Con la comprobación puesta, la siguiente foto fue **una bandera de Estados Unidos**. La verificación
funcionó —la descripción coincidía— pero el resultado seguía siendo malo, así que el problema estaba
antes: **en qué se buscaba**.

Se midió, en vez de suponer. Para el titular de la guía del casillero, la heurística devolvía:

```
["america", "without", "surprises"]
```

Tomaba **las últimas tres palabras** del titular en inglés («…to South America without surprises»).
Ni «without» ni «surprises» son cosas que se puedan fotografiar, y «america» sola devuelve banderas
y mapas.

**Ni las primeras ni las últimas: LAS COSAS.** Tomar las primeras dio `wave` (la ola, 31 ago); tomar
las últimas dio `america` (la bandera, 10 sep). Ahora se separan y se ordenan:

- **Cosas** (lo fotografiable) → van primero, hasta dos.
- **Lugares** (`LUGARES`: países, ciudades, regiones) → solo acompañan, y nunca los primeros. Un
  lugar suelto da bandera; «warehouse miami» da un almacén.
- **Si no queda ni una cosa concreta, no se busca nada** y la nota se queda con su portada dibujada.

Y la lista de lo no fotografiable creció con lo que se coló: conectores (`without`, `through`),
abstractos (`surprises`, `impacto`, `manera`, `consejo`) y números escritos en palabra (`six`).

Resultado medido para los tres casos que fallaron:

| Titular                     | Antes                       | Ahora                     |
| --------------------------- | --------------------------- | ------------------------- |
| Guía del casillero          | `america without surprises` | `mailbox shopping miami`  |
| Cierres de cuentas          | `immigrants united states`  | `complaints bank united`  |
| «Estados Unidos y Colombia» | `united states colombia`    | _(nada — mejor sin foto)_ |

- **Qué NO tocar:** no vuelvas a quedarte con `photos[0]`; no bajes el mínimo de 3 letras por
  palabra (con dos letras coincide medio catálogo); si no hay descripción que comprobar, que siga
  sin ponerse foto; y **no elijas las palabras por su posición en el titular** — ni las primeras ni
  las últimas: las cosas primero, los lugares detrás.

## 51. Al compartir en WhatsApp salía el logo en vez de la foto

- **Cómo se veía (Richard, 17 sep 2026):** al pegar el enlace de la nota de Trump y Canadá en
  WhatsApp, la vista previa mostraba el **logo de losupe** en vez de la foto. Sin foto en la vista
  previa, casi nadie toca el enlace.
- **La causa, medida:** la foto de esa nota pesaba **2,67 MB y era PNG** (con extensión `.jpg`), y
  su miniatura 480 KB, también PNG. **WhatsApp no descarga vistas previas de más de unos 300 KB**:
  se rinde y pone el icono del sitio. Dos fallos juntos:
  1. A Pexels se le pedía `auto=compress`, que **conserva el formato original**: una foto subida en
     PNG llega en PNG. Medido con la misma foto: PNG 1600 px = 2,29 MB · JPEG 1600 px = 182 KB ·
     JPEG 640 px = 43 KB.
  2. La tarjeta social apuntaba a la foto **grande**.
- **El arreglo:**
  - `aMedida()` pide siempre `fm=jpg&q=72` (o `q=70` para la miniatura).
  - `imagenSocial()` (`src/lib/imagen-social.ts`) comparte la **miniatura** (640 px, 20–70 KB):
    por encima de los 600 px que piden Facebook y LinkedIn para la tarjeta grande, y siempre por
    debajo del límite de WhatsApp.
  - `rehacerImagenesPesadas()` revisa en cada corrida las fotos de los últimos 30 días y rehace las
    que estén en PNG o pasen de `TOPE_IMAGEN_SOCIAL` (280 KB), **con otro nombre de archivo**: las
    imágenes se sirven con caché inmutable de un año y sobrescribir el mismo archivo no serviría.
- **Ojo, y hay que decirlo:** WhatsApp guarda en caché la vista previa de cada enlace unos días. Un
  enlace ya compartido puede seguir saliendo con el logo en ese chat; los nuevos salen bien.
- **Candados:** `tests/unit/imagen-social.test.ts` (12 pruebas: el `fm=jpg`, que se comparte la
  miniatura, qué cuenta como pesada, que la rehecha cambia de nombre) y una e2e que exige que el
  `og:image` sea `-sm.jpg` y pese menos de 280 KB. Comprobado en rojo el 17 sep 2026 quitando el
  `fm=jpg` y devolviendo la foto grande.
- **Qué NO tocar:** el `fm=jpg` de `aMedida`; que la tarjeta social apunte a la miniatura; y que la
  foto rehecha se guarde con nombre nuevo.

## 52. Guion para creadores y «¿Sabías qué?»

- **Qué es (idea de Richard, 17 sep 2026):** cada nota trae un **guion para leer en el teleprompter
  del celular** y grabar un Reel, Short o TikTok, con un botón de **Copiar guion**, un tutorial de
  tres pasos y permiso para monetizarlo diciendo dónde se leyó. Y, cuando la nota lo tiene, un
  bloque **«¿Sabías qué?»** con uno o dos datos curiosos.
- **Cómo funciona:** `src/lib/robot/guion.ts`. El guion NO se escribe junto con la nota: se genera
  **después**, en una llamada aparte (`gemini-2.5-flash`, menos de un centavo por nota, dentro del
  tope diario), por `rescatarGuiones()` al final de cada corrida — hasta 4 por corrida, las más
  recientes primero. Así una nota nunca se queda sin publicar por culpa del guion, y las notas que
  ya existían también reciben el suyo. Se guarda por idioma en `article_i18n.guion` y
  `article_i18n.sabias_que_json`.
- **LA REGLA QUE PROTEGE AL DIARIO: no se inventa nada.** Un creador va a repetir esto delante de
  miles de personas; un dato inventado ahí es una mentira multiplicada con nuestro nombre al final.
  - Las instrucciones lo dicen con todas las letras y exigen nombrar la fuente original.
  - **Las cifras de cada «¿Sabías qué?» se comprueban contra el texto de la nota.** El dato que traiga
    un número que no está en la nota se tira (`filtrarSabiasQue`).
  - Si no hay dato curioso de verdad, el bloque no aparece. Mejor ninguno que uno forzado.
- **Otras garantías:** el guion se limpia para el teleprompter (sin enlaces, asteriscos ni emojis),
  **siempre termina con «Lo leí en losupe.com»** aunque el modelo se lo salte, y se descarta si queda
  fuera de 110–480 palabras. En la página en inglés sale el guion en inglés, nunca el español.
- **El botón de copiar** prueba el portapapeles moderno, luego el método clásico (hay navegadores
  internos de redes sociales que no dejan el moderno) y, si nada funciona, **lo dice** y deja el texto
  seleccionado.
- **Candados:** `tests/unit/guion.test.ts` (21), `tests/unit/para-creadores.test.tsx` (7) y dos e2e
  (el bloque se ve, el botón copia; en inglés sale el guion en inglés). Comprobado en rojo el 17 sep
  2026 quitando el filtro de cifras y el cierre de losupe.

### El primer día en producción: las letras esquivaban la comprobación

El «¿Sabías qué?» de Raúl Magaña salió con **«en dos mil diecisiete»**. Ese año sí estaba en la nota,
pero escrito en letras **el filtro de cifras no podía comprobar nada** — y un año inventado habría
pasado igual. La culpa era de una instrucción: al guion se le pide escribir las cifras como se dicen
en voz alta, y el modelo lo aplicó también al «¿Sabías qué?», que se lee en pantalla.

- Las instrucciones ahora piden **números** en el «¿Sabías qué?».
- Y el candado por si no hace caso: un dato con cifras en letras (años, cientos, miles, decenas, en
  español e inglés) **se descarta** (`CIFRA_EN_LETRAS`). «Miles de personas» no es una cifra y pasa.
- **El filtro se aplica también AL MOSTRAR** (`src/lib/sabias-que.ts`, usado por `mapFull`), contra
  el texto de la nota. Así un dato guardado antes de una regla nueva no puede saltársela.

- **Qué NO tocar:** el filtro de cifras y el de letras del «¿Sabías qué?»; que se aplique al guardar
  Y al mostrar; que el guion se genere aparte y después de publicar; y el cierre «Lo leí en
  losupe.com».

## 53. Auditoría SEO del 17 sep 2026: cuatro diarios, la foto que llegaba última y otros ocho

Richard pidió revisar el código entero buscando errores de posicionamiento. Se midió en producción:
las 237 direcciones del mapa del sitio, las etiquetas de cada tipo de página, Lighthouse en celular y
el escáner de Cloudflare para agentes de IA (`https://isitagentready.com`, nivel 4 «Agent-Integrated»).
Lo que salió mal, en orden de gravedad:

| #   | Qué se veía                                                                                                                           | Causa                                                                                                        | Arreglo                                                                                                                                                                               |
| --- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | El diario respondía completo en **4 direcciones** (`https://`, `http://`, `www.`, `losupe.sitios.dev`), cada una canónica de sí misma | La dirección pública se armaba con el dominio por el que entraba la visita                                   | `src/lib/dominio.ts`: toda dirección propia usa `https://losupe.com` (`origenCanonico`) y `http`/`www` redirigen **301** (`redireccionCanonica`, al principio del `fetch` del worker) |
| 2   | En el celular la foto de la portada tardaba **9,4 s** en verse (Google pide < 2,5 s)                                                  | Iba con `fetchPriority="low"`, y además el worker **pisaba la cabecera `Link`** donde React pide precargarla | La foto va con prioridad alta y `preload()` (`HeroBanner.tsx`), y el worker **suma** sus enlaces a los de React con `unirLink` en vez de `headers.set`                                |
| 3   | La portada, las secciones, los autores y las páginas fijas se compartían **sin imagen**                                               | Solo las notas declaraban imagen                                                                             | `imagenOg()` en el layout; las secciones usan su `/og/<id>.png`; los autores su foto                                                                                                  |
| 4   | Todas las páginas fijas decían **ser la portada** al compartirse (`og:url` y título de la portada)                                    | El layout declaraba `url`/`title` y Next reemplaza el `openGraph` entero, no lo mezcla                       | El layout ya no declara `url` ni `title`; cada página lleva su tarjeta completa con `tarjetaSocial()`                                                                                 |
| 5   | Ninguna página pedía la **imagen grande** a Google (Discover no muestra notas sin eso)                                                | No había etiqueta `robots`                                                                                   | `ROBOTS_INDEXABLE` (`max-image-preview:large`) en el layout y en las notas; las notas de respaldo en otro idioma, `noindex`                                                           |
| 6   | La **página 2** de secciones y autores tenía de canónica la página 1                                                                  | La canónica no llevaba el número de página                                                                   | `conPagina()`: cada página es su propia canónica y su título dice «Página N»                                                                                                          |
| 7   | `/es/about`, `/en/autor/…` respondían **200** (la misma página en dos direcciones)                                                    | Las rutas aceptaban la palabra de los dos idiomas                                                            | `rutaConPalabraDelIdioma()` + **308** en el worker. (Las secciones ya redirigían.)                                                                                                    |
| 8   | Descripciones de **168 a 275** caracteres (Google corta en ~160)                                                                      | Se usaba el párrafo de introducción entero                                                                   | `descripcionMeta()`: máximo 158, cortando por frases y si no, por palabras                                                                                                            |
| 9   | Las notas salían **«actualizadas»** horas después sin cambiar una palabra                                                             | Poner la foto o el guion movía `updated_at` (y con él `dateModified`)                                        | `rescatarImagenes`, `rehacerImagenesPesadas` y `rescatarGuiones` ya no tocan `updated_at`                                                                                             |
| 10  | Las fotos de las tarjetas sin medidas                                                                                                 | Faltaban `width`/`height`                                                                                    | Puestas en `ArticleCard.tsx` (CSS sigue mandando con `h-full w-full`)                                                                                                                 |

- **Candados:** `tests/unit/auditoria-seo.test.ts` (dominio, redirecciones, etiquetas, tarjeta, cabecera
  Link, palabra del idioma); en `guion.test.ts`, `rescate-imagenes.test.ts` e `imagen-social.test.ts`
  la comprobación de que no se escribe `updated_at`; y cinco e2e con el prefijo «SEO:» y «velocidad:»
  en `tests/e2e/smoke.spec.ts`. **Las doce mutaciones se comprobaron en rojo el 17 sep 2026**
  (quitar cada arreglo y ver fallar su prueba).
- **Cómo se comprueba en vivo:**
  - `curl -sI http://losupe.com/es` y `curl -sI https://www.losupe.com/es` → `301` a `https://losupe.com/es`.
  - `curl -s https://losupe.sitios.dev/es | grep canonical` → `https://losupe.com/es`.
  - `curl -sI https://losupe.com/es/about` → `308` a `/es/acerca`.
  - `curl -sI https://losupe.com/es | grep -i link` → trae la foto `hero-v2-poster.jpg` **y** `llms.txt`.
- **Lo que NO es un error aunque lo marque una herramienta:**
  - Lighthouse marca 19 veces «Unknown directive» en `robots.txt` por `Content-Signal:`. Es la señal de
    Cloudflare para decir «se puede citar, no entrenar»; Google ignora las líneas que no conoce y el
    escáner de agentes la cuenta a favor. Se repite en cada grupo porque cada robot lee solo el suyo.
  - En `https://isitagentready.com` fallan OAuth, MCP, A2A, auth.md y DNS-AID: son para servicios con
    cuentas o API, no para un diario.
- **Qué quedó anotado y sin arreglar (bajo impacto):**
  - La página 404 llega **vacía desde el servidor** (`<html id="__next_error__">`) y se pinta con
    JavaScript. El código de estado 404 es correcto, así que Google no la indexa; solo lo nota quien no
    tenga JavaScript. Es cómo renderiza Next 16 un `notFound()` con el layout raíz en `[lang]`.
  - Contraste de las etiquetas de sección (blanco sobre coral `#FF5A5F` y azul `#3B82F6`, 3,0 y 3,7
    sobre 4,5) y el tamaño táctil de los nombres de autor. Es accesibilidad, no posicionamiento;
    cambiar los colores de marca se decide viéndolo.
- **Qué NO tocar:** `redireccionCanonica` nunca redirige `/__*` (el reloj y `/__health`) ni
  `losupe.sitios.dev`; `unirLink` en vez de `headers.set("Link")`; la tarjeta social completa en cada
  página; y que los rescates no escriban `updated_at`.

## 54. La puerta para los asistentes de IA: servidor MCP, tarjeta y auth.md

Richard pasó los cinco puntos en rojo del escáner de agentes de Cloudflare
(`https://isitagentready.com`) y pidió mejorarlos. Se hicieron los tres que son de verdad, y los dos
que no aplican quedan explicados por escrito. Guía completa: [`agentes-ia.md`](agentes-ia.md).

### Lo que se construyó

- **Servidor MCP público en `https://losupe.com/mcp`** (`src/lib/mcp.ts`). Transporte Streamable
  HTTP: `POST` con JSON-RPC 2.0 y respuesta JSON, sin sesiones ni SSE — es lo que encaja en un
  worker y lo que aceptan los clientes. Cuatro herramientas de **solo lectura**: `search_news`,
  `latest_news`, `read_article` y `list_sections`. Reutilizan las consultas y el Markdown que ya
  usaba el sitio (`searchSmart`, `listLatest`, `renderMarkdown`), así que no hay una segunda
  verdad que mantener.
- **Tarjeta de descubrimiento** en `/.well-known/mcp/server-card.json` (SEP-2127). Lleva los campos
  del esquema oficial v1 (`$schema`, `name` en DNS invertido, `version`, `remotes`) **y además**
  `serverInfo`, `transport` y `capabilities`, que es lo que mira el escáner; el esquema admite
  campos extra. Va enlazada desde `/.well-known/ai-catalog.json`, el catálogo de API y `llms.txt`.
- **`/auth.md`**: dice que no hace falta ninguna credencial, dónde está cada puerta, cómo
  identificarse con el `User-Agent` y las condiciones (citar con enlace, no entrenar).

### Decisiones que NO hay que deshacer

- **No se publican `/.well-known/oauth-authorization-server` ni `/.well-known/oauth-protected-resource`.**
  No hay nada protegido: todo lo que servimos a un agente es público. Publicarlos sin un servidor
  OAuth detrás manda al agente a una puerta que no abre, y es peor que no tener nada. Si algún día se
  vende acceso por volumen, se publican junto con el servidor de verdad.
- **Nada de A2A:** losupe publica noticias, no ejecuta tareas para otros agentes.
- **El servidor no escribe.** Ninguna herramienta toca la base más allá de leer lo publicado, y por
  eso puede ir sin autenticación. Si algún día se agrega una que escriba, deja de ser público.
- **`/mcp` y `/auth.md` están en la lista de rutas sin idioma** (`lang-redirect.ts`). Sin eso, el
  redirector los mandaría a `/es/mcp` y no habría servidor.

### Candados

- `tests/unit/mcp.test.ts` (15): saludo y versión del protocolo, aviso sin respuesta (202), lotes
  rechazados, `GET` → 405, método desconocido → −32601, cuerpo roto → 400, las cuatro herramientas
  con su esquema, el enlace completo en cada resultado, sección inventada avisada, base caída
  reportada como resultado (no como caída), y la tarjeta y el `auth.md` con sus campos.
- Dos e2e contra el worker real: un asistente se presenta, lista herramientas, pide las últimas
  notas y lee una entera; y la tarjeta, el `auth.md` y el 405 de `GET /mcp`.
- Comprobado en rojo el 17 sep 2026 quitando la ruta del worker y sacando `/mcp` de la lista de
  rutas sin idioma.

### Cómo se comprueba que sigue vivo

```bash
curl -s https://losupe.com/mcp -H "content-type: application/json" -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

Tiene que listar las cuatro herramientas. Y `https://isitagentready.com` con `losupe.com` debe
seguir marcando en verde la tarjeta MCP y el `auth.md`.

### Lo que falta y no depende del código

**DNS-AID**: dos registros `SVCB` bajo `_agents.losupe.com` y DNSSEC. Los crea quien administra la
zona (hoy en Cloudflare, con los nameservers de la plataforma); el panel de YaDominios solo crea A,
CNAME, MX y TXT. Valores exactos en [`PENDIENTES.md`](../PENDIENTES.md).

## 55. Tres noticias nuevas al día en Tecnología y en Artistas, y el guion en dos medidas

Richard saca de losupe el texto de los videos de sus dos canales: **Full Código** (tecnología e
inteligencia artificial) y **Caprichoso TV** (artistas y música latina). El 1 de octubre de 2026 la
portada de Tecnología mostraba notas del 24, del 9 y del 8 de septiembre, dos de ellas efemérides, y
el guion de una nota duraba 2 minutos 45 cuando para un Short hace falta uno.

### Parte A — por qué esas dos secciones estaban viejas

Cuatro causas, todas a la vez:

1. **Los feeds estaban muertos o secos.** Comprobado uno por uno ese día: Cointelegraph respondía
   **410**, CoinDesk y Entrepreneur redirigían, y los dos feeds de Bing traían **una sola noticia**
   — el de artistas, del **14 de noviembre de 2025**. Un feed roto no da error: simplemente deja de
   traer temas, y la sección se queda vieja sin que salte nada.
2. **La sección la elegía el cupo libre.** Economía tenía el doble de cupo, así que casi todo salía
   de ahí.
3. **Las efemérides gastaban el cupo de noticias.** Dos piezas propias al día caían en esas mismas
   secciones y las dejaban «llenas».
4. **Solo había cuatro turnos al día**, y dos eran de piezas propias: como mucho dos noticias
   diarias para cinco secciones.

**Lo que se hizo:**

- **Fuentes nuevas y vivas** (`schema.sql`): TechCrunch, Ars Technica, Xataka, los anuncios de
  OpenAI y Google Noticias de IA para Tecnología; Billboard Latin, Rolling Stone Latin y Google
  Noticias de música latina para Artistas. Los dos feeds de Bing pasaron a Google Noticias con
  `when:2d` (solo lo de las últimas 48 horas) y se arreglaron las direcciones de CoinDesk y
  Cointelegraph. **Los feeds se prueban con `curl` antes de añadirlos**: 200 y con items de hoy.
- **Escaleta de diez turnos** (`franjas.ts`), con la sección puesta de antemano en seis: tecnología
  a las 7, 14 y 19; artistas a las 9, 16 y 20; dos turnos libres (10 y 17) para Economía, Ventas y
  Cripto; y las dos piezas propias donde estaban (12 y 21). La ventana de cada turno baja de 3 horas
  a 1: con turnos cada hora, una ventana larga hacía que el turno de más tarde tapara al anterior.
- **El turno manda la sección** (`pickCandidate(..., { seccion })`), y dentro de ella se exige que
  la noticia tenga **menos de 48 horas**. Si no hay nada fresco en ninguna sección, se admite lo que
  haya antes que dejar el turno vacío.
- **El cupo de noticias se cuenta solo con noticias** (`robotNotesToday(db, now, { soloNoticias })`):
  una efeméride ya no se come el cupo del canal.
- Cupo diario: tecnología y artistas a **3**; el tope del día entero, a **10**.
- El reloj de la plataforma pasa a **cada hora** dentro del horario de publicación
  (`yadominios.json`), para que ningún turno se pierda por falta de visitas.

### Parte B — el guion, en dos medidas y para el oído

El guion de la nota de República Dominicana traía los cuatro defectos que se arreglan para TODAS
las notas: duraba 2 minutos 45, decía «según Wikipedia» tres veces, los párrafos salían pegados
(«por segundo.Este avance») y las cifras eran impronunciables («cuarenta y cinco punto veinticinco»).

- **Dos versiones por nota**: **1 minuto** (115–140 palabras, la principal) y **2 minutos**
  (225–270). Cada una con su botón de copiar y su duración a la vista. Y encima, un **título para el
  video** de 60 letras como mucho, con su propio botón.
- **Estructura fija**: gancho en 15 palabras o menos, tres hechos como mucho, por qué importa, y el
  cierre en su línea: «La nota completa está en losupe.com».
- **Escrito para el oído**: frases de 18 palabras o menos, cifras en números y redondeadas, la
  fuente original nombrada una sola vez, y **prohibido nombrar a Wikipedia**.
- `limpiarGuion` arregla lo que se puede (el espacio después del punto, la mención a Wikipedia
  cuando se puede quitar sin romper la frase, el cierre viejo) y `recortarGuion` quita frases del
  final —nunca el gancho ni el cierre— cuando se pasa de largo. Lo que queda mal, no se publica:
  `problemasDelGuion` lo rechaza.
- Columnas nuevas: `article_i18n.guion_1m`, `guion_2m` y `titulo_video`. `guion` se queda con la
  versión de 1 minuto para que las notas viejas no se queden en blanco mientras se regeneran.
- El rescate regenera **primero las notas de Tecnología y Artistas de los últimos 14 días**, seis
  por corrida.

### Candados

- `tests/unit/noticias-del-dia.test.ts` (8): el turno manda la sección, la frescura de 48 horas con
  su respaldo, el cupo contado solo con noticias, y los tres turnos de cada canal.
- `tests/unit/guion.test.ts`: un guion de 1 minuto de más de 140 palabras **no se publica**, la
  palabra «Wikipedia» lo tumba, sin el cierre no vale, un punto pegado a la palabra se canta, y el
  recorte respeta gancho y cierre. También la semilla del casillero, que trae sus dos versiones.
- `tests/unit/para-creadores.test.tsx` (11) y dos e2e: abre en 1 minuto, copia esa, cambia a 2
  minutos y copia la larga, y el título del video se copia aparte.
- `tests/unit/franjas.test.ts` y `mesa.test.ts`, actualizados a la escaleta de diez turnos.
- **Nueve mutaciones comprobadas en rojo el 1 de octubre de 2026.**

### Lo que NO hay que tocar

- Las dos vueltas de `pickCandidate`: primero lo fresco, y solo si no hay nada, lo que haya.
- Que el cupo de noticias se cuente con `kind = 'news'`.
- La ventana de una hora por turno (con diez turnos, una ventana larga se come el turno anterior).
- El cierre exacto del guion y el rango de 140 palabras del de 1 minuto.
- Antes de añadir un feed, probarlo con `curl`: tiene que responder 200 y traer items de hoy.

### Lo que apareció al mirar en vivo: dos fallos del proveedor, no del diario

Con el motivo ya visible en `/__health` (ver el candado 55), el 1 de octubre de 2026 aparecieron
los dos de verdad:

1. **«Gemini respondió 503: high demand».** Un mal minuto del proveedor tumbaba la corrida entera y
   esa franja se quedaba sin nota. Ahora `generateJson` **reintenta** los fallos pasajeros (429,
   500, 502, 503, 504) hasta dos veces, con una espera corta.
2. **«User location is not supported for the API use» (400).** El robot corre dentro del worker, y
   el worker corre en el centro de datos de Cloudflare más cercano a quien visitó el sitio. Si esa
   visita llega desde un país donde Google no da servicio, Gemini rechaza la petición **aunque todo
   lo nuestro esté bien**. Reintentar ahí no sirve: el centro de datos es el mismo. Ahora se lanza
   `GeminiUbicacionError`, la corrida termina **saltada** (no «error»), y **el tema vuelve a la cola
   sin gastar intento**, para que la siguiente visita —desde otro sitio— lo escriba.

Candados en `tests/unit/noticias-del-dia.test.ts`: el 503 se reintenta, el 400 de ubicación se
distingue y **no** se reintenta. Los dos comprobados en rojo.

### Y el hallazgo gordo: NINGÚN reloj dispara a su hora

Midiendo en producción esa misma tarde salió lo que explicaba el resto:

- **El reloj de la plataforma** sigue disparando a sus horas viejas: el cambio de `yadominios.json`
  a cada hora **no lo tomó**. Comprobado: no hubo corrida a las 20:00 UTC.
- **El reloj de GitHub** (`.github/workflows/robot.yml`, programado cada hora) dispara en realidad
  **cuatro o cinco veces al día**, con horas de desfase. Es GitHub, que recorta los `schedule` de
  los repos públicos.
- **Las corridas que arranca una visita al sitio se mueren antes de terminar.** El trabajo de fondo
  de una visita dura segundos; escribir una nota lleva minutos. Por eso el estado quedaba en
  «running» media hora y el guardia las marcaba «se cortó antes de terminar». La única nota del día
  salió de un disparo del reloj, que sí tiene permiso para correr largo.

Con relojes así, una escaleta de horas fijas se queda medio vacía. **La escaleta pasa a ser una
lista de pendientes del día** (`franjaPendiente`): cuando llega un despertar —venga de donde venga—
se atiende **el turno más atrasado que ya tenga su hora y todavía no se haya publicado**. Nunca se
adelanta un turno, nunca se publica después de las diez de la noche, y dos notas no pueden salir
pegadas (hay veinte minutos de separación, `MINUTOS_ENTRE_NOTAS`).

También: `/__health` y las rutas internas **ya no despiertan al robot**. Mirar el diagnóstico gastaba
los intentos del turno, que es exactamente lo contrario de lo que debe hacer un diagnóstico.

Candados en `tests/unit/franjas.test.ts`: el despertar tardío atiende el turno atrasado, no se
adelanta ninguno, de madrugada no se publica, y con el día al día no se escribe de más. Comprobados
en rojo.

### Cómo se publica AHORA MISMO (y por qué hace falta saberlo)

Richard lo pidió el 1 de octubre de 2026: _«necesito que se publiquen ahora mismo»_. Con los relojes
llegando tarde, la forma de forzar una publicación sin esperar es:

```bash
cd /Users/windocellc/losupe.com && gh workflow run robot.yml
```

Eso dispara el reloj de GitHub (`workflow_dispatch`), que llama a `/__scheduled?wait=1` con el
secreto guardado en el repositorio y **espera a que la nota termine de escribirse**. Cada disparo
escribe UNA nota (la del turno pendiente más atrasado) y, al final, regenera hasta seis guiones.
También se puede desde el panel del diario con «Ejecutar ahora», que pide la contraseña de Richard.

Con cinco disparos esa tarde salieron cinco notas, dos de Tecnología y una de Artistas entre ellas.
El `curl` del reloj espera **600 s**: con 300 cortaba la corrida a media faena.

### Lo que quedó pendiente de vigilar

- **El rescate de guiones falla a ratos con «sin respuesta del modelo»** (Gemini 503 o la ubicación).
  Se reintenta en la corrida siguiente y acaba saliendo, pero hay que medir cuántos quedan sin guion
  al final del día.
- El reloj de la plataforma no tomó el horario nuevo de `yadominios.json`. Mientras siga así, el
  reloj bueno es el de GitHub más los disparos a mano.

## 56. El video dentro de la lectura (ingeniería inversa de un diario grande)

Richard lo pidió el 19 de octubre de 2026: _«queremos que los videos se vean en las lecturas y que
la gente pueda leer y ver los videos, y que no se interrumpa con tanta publicidad y tanta basura»_.
Antes de inventar nada se miró **cómo lo hacen ellos**, con REA, capturando el tráfico real de una
nota de El Tiempo en un navegador controlado.

### Lo que se midió (una sola nota, 19 oct 2026)

| Medida                                   |                                       El Tiempo |  losupe |
| ---------------------------------------- | ----------------------------------------------: | ------: |
| Peticiones para abrir UNA nota           |                                           3.059 |     ~25 |
| Dominios distintos                       |                                             260 |       2 |
| Peticiones de publicidad y rastreo       |                                    1.860 (61 %) |       0 |
| Imágenes (casi todas píxeles de rastreo) |                                           1.405 |      ~8 |
| SDK de anuncios en el reproductor        | Google IMA + Connatix «editorial» y «companion» | ninguno |

Las piezas de video que usan: `cnx-editorial-video-player.js` (el reproductor que se mete en medio
del texto), `cnx-companion-video-player.js` (el que se queda flotando) y `ima3.js` (los anuncios).
Todo eso arranca **al cargar la página**, antes de que nadie lea dos párrafos.

### Lo que copiamos y lo que tiramos

Copiado: **el video va en medio del texto** y **se encoge a una esquina si sigues leyendo**. Eso es
lo bueno que tienen.

Tirado: el SDK de anuncios, las sincronizaciones de cookies, el pre-roll, la carga inmediata y el
reproductor que se pone encima del texto.

`src/components/VideoEnLectura.tsx`:

1. Va **dentro de la lectura**, después del cuarto párrafo, con el hueco reservado (la página no
   salta).
2. **No existe hasta que te acercas**: hasta entonces solo hay una imagen fija.
3. **Arranca en silencio y solo a la vista**; al salir de pantalla se pausa. El sonido lo enciende
   la persona.
4. **Mini reproductor** al pasarlo leyendo, **con cerrar que se respeta**: si lo cierras, no vuelve
   en esa nota (se recuerda en la sesión del navegador).
5. **Cero terceros**: ni anuncios, ni cookies, ni rastreo.
6. Respeta **ahorro de datos** y **menos movimiento**: ahí no se reproduce solo.

### De dónde sale el video

`src/lib/robot/rescate-video.ts`, una pasada más al final de cada corrida, igual que la foto y el
guion. Antes el video dependía de que el redactor se acordara de pedirlo (`wants_video`) y casi
nunca lo pedía. Reglas:

- **En una nota delicada NO va video de archivo** (`TEMA_DELICADO`): muertes, tragedias, guerra,
  accidentes, enfermedad. Se marcan con `video_url = ''` y no se vuelven a intentar.
- Solo si de la nota salen palabras concretas (las mismas de la foto, `palabrasParaFoto`).
- **Nunca se toca `updated_at`** (candado 53).
- Columnas nuevas en `articles`: `video_url`, `video_poster`, `video_credit`.

### Candados

`tests/unit/video-en-lectura.test.tsx` (10): la nota delicada no lleva video y ni se llama a
Pexels, el video se guarda con su crédito y sin mover la fecha, no se pone un segundo video a la
nota que ya trae uno, el reproductor arranca en silencio y sin precargar, el hueco está reservado,
el sonido lo enciende la persona y el crédito se ve. **Cuatro mutaciones comprobadas en rojo.**

**Un fallo que cazó la propia prueba:** la primera versión del filtro decía `muert`, y el titular
más común de un obituario es **«Muere X»**, que no lleva esa t. Una nota de una muerte habría salido
con un video bonito de banco de imágenes al lado.

### Qué NO tocar

- Que el video no se cargue hasta acercarse, y que arranque en silencio.
- Que una nota delicada no lleve video.
- `reproducir()`: en navegadores antiguos `play()` no devuelve una promesa y encadenar `.catch`
  tumbaba el bloque entero.

## 57. «Desde Windoce»: contenido de la casa con aviso puesto en código (7 nov 2026)

### Qué es y por qué lleva candado

Losupe es de Windoce LLC. Richard decidió (7 nov 2026, «con el aviso») publicar notas sobre los
productos de Windoce en una sección propia. Una nota de la casa **sin aviso** choca con la FTC
(publicidad nativa, regla de 2024 contra testimonios falsos) y con Google Noticias, cuya política de
anuncios y contenido patrocinado (leída el 7 nov 2026) dice que la propiedad o el interés de afiliado
«should be clearly disclosed» y que no se permite presentar contenido patrocinado como
independiente. Perder Google Noticias cuesta más que cualquier nota: por eso el aviso no depende de
que nadie se acuerde.

### Cómo funciona

- Sección `windoce` (`/es/desde-windoce`, `/en/from-windoce`) con `house: true` en
  `src/lib/sections.ts`. `NEWS_SECTIONS` la deja fuera de todo lo que es de noticias: el robot de
  noticias, los encargos, las fuentes, el escribir a mano, el widget y los pedidos.
- **El aviso**: `src/lib/casa/aviso.ts` arma el primer párrafo exacto del cuerpo
  (`<p class="aviso-casa"><strong>Contenido de la casa:</strong> Losupe y X son de Windoce LLC.</p>`,
  y su versión en inglés). Lo pone el sistema, nunca el modelo. Mercatren dice «Losupe es de
  Windoce LLC, que desarrolla Mercatren» porque la opera Mercatren LLC.
- **El candado**: `setArticleStatus` llama a `assertAvisoCasa` antes de pasar una nota a `published`
  o `approved`. Si es de la casa y le falta el producto en `house_notes` o el aviso exacto en
  español o en inglés, lanza `CasaSinAvisoError` y la base no se toca. El panel muestra «No se puede
  publicar: le falta el aviso».
- **Fuera de Google Noticias**: `news-sitemap.xml` y el RSS filtran la sección. El mapa normal sí la
  lleva. Datos estructurados: `AdvertiserContentArticle` con `sponsor: Windoce LLC`. El enlace al
  producto lleva `rel="sponsored noopener"`; los enlaces que ponga el modelo se quitan.
- **Una al día**: aprobar en el panel deja la nota en `approved`; el paso diario
  (`src/lib/casa/paso-diario.ts`, al final de `runScheduled`) publica la más vieja si hoy no salió
  ninguna, y escribe la siguiente de la rotación (`siguienteTurno`, producto × formato) para
  revisión. Hasta cinco aprobadas todo espera a Richard; con siete en revisión no escribe más.
- **Fichas**: `src/lib/casa/productos.ts`, leídas en vivo el 7 nov 2026, con `cuidado` por producto
  (lo que no se puede afirmar). Las imágenes son las oficiales, copiadas en `public/img/casa/`.
- **Primera semana**: `seed/content/2026-11-07-casa-*.mjs` (siete, en `review`). La semilla de la
  casa conserva el estado que ya tenga en la base: volver a sembrar no despublica lo aprobado.

### Candados

`tests/unit/casa.test.ts` (15). **Comprobado en rojo dos veces**: quitando `assertAvisoCasa` de
`setArticleStatus` fallan «sin aviso no se publica» y «sin producto no se publica»; quitando el
filtro de `news-sitemap.xml` falla «el mapa de noticias deja fuera las notas de la casa».

### Qué NO tocar

- La llamada a `assertAvisoCasa` en `setArticleStatus`.
- Que el aviso lo arme el código (`avisoHtml`) y que `seed/casa.mjs` lo escriba letra por letra igual.
- El filtro de la casa en `news-sitemap.xml` y en el RSS.
- Que el paso diario nunca guarde una nota de la casa directamente en `published`.

### De paso: Next 16.4.5 y el empaquetador (7 nov 2026)

La verificación de este bloque se puso en rojo por dos fallos de seguridad nuevos (Next con
ejecución remota de código en la optimización de imágenes, crítico; y zod, alto). Se subió Next a
**16.4.5** y zod a **4.6.7**. **Ojo:** con Next 16.4.5 el empaquetador viejo
(`@opennextjs/cloudflare` 1.20.2) daba **500 en todas las páginas** («Unexpected
loadManifest(/.next/server/preview-props.json)»); se comprobó en el servidor de prueba local. La
versión 1.20.16 declara compatibilidad con `next >=16.4.5` y lo arregla. **No subir Next sin subir
también el empaquetador** y sin abrir la portada en `npm run preview` antes de publicar.

## 58. El selector de idioma y los listados en inglés mandaban a Google a direcciones que no debía guardar (7 nov 2026)

- **Qué se veía:** en Search Console, 457 páginas sin indexar. Entre ellas, 45 redirecciones con
  dirección del propio dominio del tipo `/es/economia/<slug-en-inglés>` o `/en/economy/<slug-en-español>`,
  24 copias de notas en español servidas bajo `/en/crypto/…` con `noindex`, y `/en/crypto?page=2` en
  «rastreada sin indexar».
- **Causa real:** dos piezas del sitio fabricaban esos enlaces en cada página:
  1. `LangSwitcher` armaba la dirección del otro idioma con `swapLangPath`, que cambia el prefijo y la
     sección pero **conserva el slug**. En una nota traducida eso es una redirección; en una no
     traducida, la copia en español con `noindex`. Google los seguía en cada nota.
  2. Los listados (`listLatest`, `listLatestPerSection`, `listRelated`) caían al español cuando no
     había traducción, así que `/en/crypto` y sus páginas 2, 3… se llenaban de notas en español.
- **Arreglo:**
  - `destinoOtroIdioma()` en `src/lib/urls.ts`: en una nota usa el `hreflang` que declara la propia
    página; si no lo hay, va a la sección del otro idioma. Nunca inventa una dirección. El selector lee
    el `hreflang` del `<head>` al cargar, al cambiar de página y otra vez al tocar.
  - `FROM_LISTED` en `src/lib/queries.ts`: lo que se lista en inglés tiene que existir en inglés.
    `countPublished(db, opts, lang)` cuenta igual, para que la paginación no anuncie páginas vacías.
  - La copia en español bajo `/en/` **se mantiene** (con su aviso y `noindex`) para quien llegue por un
    enlace viejo; simplemente ya no se enlaza.
- **Prueba que lo fija:** `tests/unit/indexacion.test.ts` (SQLite de verdad + el selector) y el e2e
  «SEO: el selector de idioma de una nota no inventa direcciones (candado 58)». Comprobado en rojo el
  7 nov 2026 con tres mutaciones: quitar el filtro de `FROM_LISTED`, volver a `swapLangPath` en las
  notas y no pasar el idioma al conteo.
- **Cómo se comprueba en vivo:** `curl -s https://losupe.com/es/ventas/casillero-en-miami-como-comprar-en-estados-unidos-y-recibir-en-sudamerica | grep -c 'href="/en/sales/casillero'` → `0`; y
  `curl -s https://losupe.com/en/crypto | grep -c '/en/crypto/regulador-bancario'` → `0`.
- **Qué NO tocar:** no volver a usar `swapLangPath` para el selector de una nota; no quitar el filtro
  de idioma de los listados; no borrar la copia con `noindex` (rompería enlaces ya compartidos).
- Informe completo y qué mirar en Search Console: `docs/INDEXACION-2026-11-07.md`.

## 59. Selector estilo Amazon, 404 hecha desde el servidor, guiones con motivo y secciones coherentes (8 nov 2026)

Cuatro pendientes 🤖 de la fila, en un solo bloque.

### a) Selector de idioma estilo Amazon (regla global del 10 oct 2026)

- **Qué se veía:** dos banderitas sueltas una al lado de la otra.
- **Arreglo:** `src/components/LangSwitcher.tsx`, una sola pieza. Botón «🇪🇸 ES ▾» → ventanita blanca
  con piquito, título «Cambiar idioma» / «Change language» (`nav.changeLanguage`), opciones con círculo
  («español - ES», «English - EN»), el elegido relleno en naranja. Cierra al elegir, al tocar fuera y
  con Escape. En el menú de celular (`full`) va la misma lista a la vista, sin botón.
- **Lo que NO se tocó (candado 58):** las opciones siguen siendo enlaces que están SIEMPRE en el HTML
  (ocultos con `hidden` mientras la ventanita está cerrada) y siguen usando `destinoOtroIdioma`.
- **De paso:** el encabezado en escritorio pasó de `md:static` a `md:relative md:z-50`; si no, la
  botonera de secciones tapaba la ventanita.
- **Prueba:** `tests/unit/components.test.tsx` (abre, círculos, España, Escape, tocar fuera, elegir) y
  el e2e de la portada. Rojo comprobado poniendo la bandera de México.

### b) La 404 venía vacía y se pintaba con JavaScript

- **Causa real:** Next 16.4 responde a `notFound()` con su «cascarón de error»
  (`<html id="__next_error__">` con el `<body>` vacío) y la página se arma después en el navegador.
  No es un fallo nuestro: es su ruta de recuperación cuando el error sale antes del primer HTML.
- **Arreglo:** el worker (`worker.ts` + `src/lib/pagina-404.ts`) ve un 404 HTML de una visita (no la
  navegación interna con `rsc`) y sirve en su lugar `/<idioma>/error-404`, una página normal hecha
  desde el servidor, con estado 404, `X-Robots-Tag: noindex` y `no-store`. La propia `/es/error-404`
  también responde 404. El contenido vive en `PaginaNoEncontrada` (lo usa también `not-found.tsx`).
- **Prueba:** `tests/unit/pagina-404.test.ts` y el e2e «404 hecha desde el servidor» (busca el texto
  en el HTML sin scripts).
- **Comprobar en vivo:** `curl -s https://losupe.com/es/nada-xyz | grep -c __next_error__` → `0`.
- **Qué NO tocar:** no quitar el desvío del worker hasta que Next sirva la 404 con HTML por sí solo.

### c) Contraste de las etiquetas y tamaño táctil del autor

- Tecnología (azul con blanco, 3,7:1) y Artistas (coral con blanco, 3,0:1) no llegaban a 4,5:1 en
  letra de 10 px. Campo `badge` en `src/lib/sections.ts`: Tecnología un azul un punto más hondo
  (`#2563EB`, 5,2:1); Artistas el mismo coral con texto en tinta (5,4:1). La marca no cambia.
- El nombre del autor (`Byline`) mide 44 px de alto en la nota y 32 px en las tarjetas.
- **Prueba:** `tests/unit/accesibilidad.test.tsx` calcula el contraste de TODAS las secciones.

### d) Guiones «sin respuesta del modelo» y secciones que se colaban

- **Causa real del primero:** `generarGuion` se tragaba el error y solo quedaba «sin respuesta del
  modelo». Ahora lanza `GuionSinRespuesta` con el motivo real; si es pasajero (429/5xx/red) el
  rescate espera 8 s y lo pide UNA vez más, siempre con `gemini-2.5-flash`. Si Google no atiende
  desde ese centro de datos, no insiste con las demás notas. Cada fallo va a `console.error` y el
  último queda en `settings.guion_ultimo_error`; `/__health` muestra `guiones.sinGuion24h` y
  `guiones.ultimoError`.
- **Causa real del segundo:** las fuentes RSS tienen sección fija y lo que traían entraba ahí sin
  mirar. `seccionCoherente()` (`src/lib/robot/trends.ts`): lo vetado no entra; lo que no encaja con
  su fuente pero sí con otra sección, se muda; lo demás se queda. Se amplió el veto con puestos de
  juego (defenseman, portero, pitcher…) y Economía con pensiones, jubilación y fondos.
  `limpiarCandidatosFueraDeTema` corrige también lo que ya estaba en la cola.
- **Prueba:** `tests/unit/guion.test.ts`, `tests/unit/robot.test.ts` y
  `tests/unit/clasificacion-seccion.test.ts`. Rojo comprobado devolviendo `null` en el error.

## 60. El diario publicaba dos notas al día, y Google no veía ni un video (10 nov 2026)

> Salió de la revisión que pidió Richard: «cómo va el posicionamiento, si Google ya lo reconoce como
> medio, cómo van las publicaciones y qué necesitan los videos». Los tres hilos llevaban al mismo
> sitio: medir antes de opinar.

### a) El latido de las visitas le quemaba los intentos al reloj

- **Qué se veía:** el diario publicaba **dos notas al día** con un cupo de diez, y los días malos
  ninguna. El canario mostraba 36 corridas con disparador `manual` y **las 36 en error**: «la corrida
  se cortó antes de terminar».
- **Causa real, y no es la obvia.** Las corridas del latido mueren porque el trabajo va en el
  `waitUntil` de una invocación que **ya respondió**: sin una petición HTTP abierta esperándola,
  Cloudflare la corta mucho antes de los minutos que tarda escribir una nota. Las del reloj de
  GitHub, que llaman con `wait=1` y esperan, sí terminan. Lo grave no era el gasto (céntimos) sino el
  daño colateral: **cada corrida muerta gasta un intento de la franja**, y con ocho intentos por
  franja el latido los quemaba todos en una hora. Cuando el reloj llegaba, encontraba el turno
  agotado y se iba sin publicar. La huella exacta, en el canario de ese día:
  `turnoHecho: "2026-11-10:manana-2#7"` — siete intentos gastados sin una sola nota.
- **Qué se hizo:** `claimTick` acepta `origen: "trafico" | "reloj"`. Con `origen: "trafico"`, si hubo
  una corrida `cron` en las últimas `HORAS_DE_CORTESIA_AL_RELOJ` (3), devuelve
  `reason: "reloj_vivo"` **sin tocar la marca del turno**. El latido vuelve a ser lo que debió ser
  siempre: la red por si el reloj se cae, no el que manda.
- **Y el reloj dejó de ser un disparo suelto.** Los cron de GitHub, en un repositorio público, llegan
  dos o tres veces al día aunque se programen veinticuatro (medido el 29 ago y confirmado el 10 nov).
  `robot.yml` ya no escribe una nota y se va: monta una **guardia de 330 minutos** que llama cada 15
  con `wait=1`. Con cuatro disparos al día se cubre el día entero y deja de importar la hora a la que
  lleguen. Una guardia a la vez (`concurrency: robot`, sin cancelar), así la siguiente espera en cola
  y arranca al terminar la anterior: cobertura continua. Seis fallos seguidos cortan la guardia en
  rojo.
- **Prueba:** `tests/unit/reloj-del-diario.test.ts`. **Rojo comprobado** con tres mutaciones: quitar
  la compuerta del latido, quitar `wait=1` del workflow y volver a dejar el reloj como disparo suelto.
- **Qué NO tocar:** el latido NO debe llamar a `/__scheduled?wait=1` (el `waitUntil` de la visita del
  lector muere antes y vuelve el fallo de agosto de 2026). Y `/__*` sigue fuera del latido.

### b) Google no veía ni uno de los videos

- **Qué se veía:** once de las doce notas recientes llevaban su video, y Search Console decía
  **«0 vídeos indexados»**, «vídeos descubiertos: 0» en los dos mapas del sitio y el único que Google
  encontró marcado **«el vídeo no está en una página de visualización»**.
- **Causa real, en tres capas:**
  1. El `<video>` lo pintaba el navegador al acercarte (candado 56), así que el HTML que recibe
     Google **no tenía ninguno**: solo la foto del póster. Comprobado con
     `curl … | grep -c "<video"` → `0`.
  2. La nota no declaraba `VideoObject` en sus datos estructurados.
  3. El video no estaba en el mapa del sitio, que es por donde Google encuentra los medios (igual que
     pasó con las fotos en agosto de 2026).
- **Qué se hizo:**
  - `VideoEnLectura` pinta el `<video>` **desde el servidor**, con `preload="none"`: existe en el HTML
    pero no se descarga un byte del archivo hasta que se reproduce. Mientras tanto solo pesa el
    póster. Sin JavaScript quedan los controles del navegador (`controls={!hidratado}`), y en cuanto
    el componente cobra vida mandan nuestros dos botones. Lo demás del candado 56 sigue igual.
  - `articleJsonLd` añade `video: VideoObject` con `contentUrl`, `thumbnailUrl`, `uploadDate`,
    `embedUrl` (la página donde se ve, que es lo que faltaba) y el crédito.
  - El mapa del sitio declara el video (`videos: [{ title, thumbnail_loc, content_loc, player_loc,
publication_date }]`). Sin miniatura no se declara: Google la exige.
  - **`medioUrl`** (`src/lib/seo.ts`): el video y su póster pueden venir ya con su dominio (banco de
    imágenes) o ser nuestros. Pegarle el dominio a una dirección que ya lo lleva produce
    `https://losupe.com/https://…`, que Google descarta sin decir por qué.
- **Prueba:** `tests/unit/video-para-google.test.tsx`, que renderiza el componente **en el servidor**
  (`renderToStaticMarkup`) para ver lo mismo que ve Google. **Rojo comprobado** con cinco mutaciones:
  quitar el `VideoObject`, volver a pintar el video con JavaScript, precargar el archivo entero,
  quitar los videos del mapa y armar la dirección con el ayudante de siempre.
- **Comprobar en vivo:**
  `curl -s <una nota con video> | grep -c '"@type":"VideoObject"'` → `1`, y
  `curl -s https://losupe.com/sitemap.xml | grep -c "video:video"` → mayor que cero.
- **Qué NO tocar:** no quitar `preload="none"` (sin eso cada nota se trae el video entero aunque
  nadie lo mire) y no declarar un video sin miniatura.

### c) Lo que se midió de Google, para no repetir la medición a ciegas

| Qué                                                   | Valor el 10 nov 2026                                     |
| ----------------------------------------------------- | -------------------------------------------------------- |
| Search Console · indexadas / sin indexar              | 153 / 708 (informe con fecha del 5 nov)                  |
| Search Console · 28 días                              | 1 clic, 19 impresiones, posición media 18,1              |
| Search Console · vídeos                               | 0 indexados                                              |
| Mapas · vídeos descubiertos                           | 0 y 0                                                    |
| Google Noticias (`site:losupe.com`, pestaña Noticias) | solo la portada, con extracto del 23 ago                 |
| Publisher Center                                      | publicación «losupe» creada, `losupe.com` **verificada** |

Lo que hay que saber de Publisher Center, para no volver a buscarlo: desde **marzo de 2025 Google
Noticias genera las páginas de publicación automáticamente**. Ya no existe «solicitar la entrada» ni
un sello de medio aprobado que esperar; entrar depende de que Google rastree e indexe las notas como
noticias. Publisher Center sirve hoy para la ficha (nombre, idioma, sede, logo) y para Reader Revenue
Manager.

## 61. El mapa de videos le daba a Google la página como si fuera el reproductor (14 nov 2026)

- **Qué se rompió y cómo se veía:** los 310 videos del mapa del sitio llevaban
  `<video:player_loc>` con la misma dirección que el `<loc>` de la nota. La guía oficial de Google
  para mapas de video dice de esa etiqueta: «no debe ser la misma dirección que `<loc>`». El
  `VideoObject` de la nota hacía lo mismo con `embedUrl`. No da error visible: Google descarta o no
  cuenta el video, y Search Console sigue diciendo «0 vídeos indexados».
- **Causa real:** el candado 60 confundió «la página donde se ve» con «el reproductor». `player_loc`
  y `embedUrl` son la dirección de un reproductor para `<iframe>` (YouTube, Vimeo). Nuestros videos
  son un archivo `.mp4` directo, y para eso está `content_loc` / `contentUrl`, que ya estaban.
- **Qué se hizo:** se quitó `player_loc` de `src/app/sitemap.ts` y `embedUrl` de `articleJsonLd`
  (`src/lib/seo.ts`). Queda `content_loc` / `contentUrl`, que Google prefiere cuando existe.
- **Prueba:** `tests/unit/video-para-google.test.tsx` exige que el mapa no lleve `player_loc` y que
  el `VideoObject` no lleve `embedUrl`. **Rojo comprobado** con el código anterior (2 fallos).
- **Comprobar en vivo:** `curl -s https://losupe.com/sitemap.xml | grep -c player_loc` → `0`, y
  `grep -c "video:content_loc"` mayor que cero.
- **Qué NO tocar:** no volver a poner la dirección de la nota en `player_loc` ni en `embedUrl`.

## 61. El segmento de delivery, y Divoox dentro de él sin engañar a nadie (25 nov 2026)

Richard pidió un segmento diario del sector «que Google no sienta que es un SEO especial de Divoox».
Todo el detalle editorial está en [`docs/DELIVERY.md`](DELIVERY.md); aquí queda lo que hay que saber
antes de tocar el código.

### a) La transparencia va en código, no en la buena memoria de nadie

- `productoMencionado` detecta el nombre de cualquier producto del grupo (entero, no trozos:
  «divooxmania» no cuenta) en titular, entradilla o cuerpo.
- `ponerTransparencia` añade la línea antes de publicar; `assertTransparencia` impide que salga sin
  ella. **Poner y exigir, las dos**: un candado que solo rechazara dejaría sin publicar justo las
  notas que se quieren.
- **Casi tumba el candado 57.** La línea nueva y el aviso de la casa se escriben en el mismo sitio, y
  `conTransparencia` le borraba el suyo a las notas de «Desde Windoce». Por eso `ponerTransparencia`
  sale temprano si la sección es de la casa. Lo cazó la prueba de la casa.

### b) Divoox aparece en tres sitios, los tres fijos

1. `bloqueCasaEnElSector` mete su ficha en el encargo del redactor, **solo** en la sección que mapea
   `PRODUCTO_DE_LA_CASA_POR_SECCION` (hoy `delivery: "divoox"`), con la orden de nombrarlo solo
   cuando encaje y nunca con un dato que no esté en la ficha. El redactor **no sabía que existía**:
   ese era el motivo real de que nunca lo nombrara.
2. `FichaDelSector` lo pone al pie de la sección, en los dos idiomas, con `rel="sponsored"`.
3. Está en los temas de `ideas.ts`, junto a DoorDash y Rappi.

### c) El turno manda también en QUÉ FUENTES se leen

- El robot lee **seis fuentes por corrida**, rotando entre las veintinueve, para no comerse el tiempo
  de la corrida. El día del estreno, el turno de delivery llegó con la cola vacía de su tema y
  publicó **una noticia de bolsa**.
- `discoverCandidates` acepta `seccion` y lee **primero** las fuentes de esa sección; el resto sigue
  rotando detrás. Vale para Tecnología y Artistas igual que para Delivery.

### d) Tres intentos para el borrador, no dos

- Ese mismo día se perdieron **seis corridas seguidas**, todas por el control de calidad («suena a
  IA», «copia fuentes»), y en los dos intentos que tenía el modelo no llegaba a corregirlo. Las
  fuentes del sector son corporativas y en inglés: el modelo copia su prosa («crucial», «showcase»,
  «underscore»).
- `writeDraft` pasa a **tres intentos** y el aviso de «suena a IA» ya no pide cambiar palabras: pide
  reescribir desde cero, y en el último avisa de que es el último. Un intento más cuesta céntimos;
  un turno perdido cuesta una nota.

### e) Un turno se puede estrenar el mismo día

`/__scheduled?franja=noche-3` (y `gh workflow run robot.yml -f franja=noche-3`) fuerza ESE turno, solo
en la primera vuelta de la guardia. Para estrenar una sección sin esperar a mañana y para rescatar un
turno perdido. La marca se apunta igual, así que ese turno no vuelve a salir ese día.

### f) Y una nota sobre nada tampoco se publica

La primera nota del segmento salió así: «Food On Demand lanza su encuesta semanal» y, dentro,
«**aunque los resultados específicos no se han detallado**, el sondeo **probablemente** explora las
tendencias…». Una nota sobre un anuncio del que no se sabe nada, rellenada con suposiciones.

`pareceNotaSobreNada` mira el arranque (el primer tercio, donde se nota si hay sustancia) y exige las
**dos** cosas juntas para rechazar: decir que no se conocen los datos Y suponer cuáles son. Una sola
puede ser legítima —«no se conoce el monto» en una nota llena de cifras—; las dos a la vez son
relleno. El reintento le dice que busque en el material lo que sí se sabe.

### g) Y la ficha caduca sola cuando su página cambia

Las fichas se escriben leyendo la página del producto un día concreto, y luego la página cambia.
Divoox va a quitar el «próximamente» de Venezuela en cuanto abra. Cada ficha puede declarar
`vigilar: { url, frase, siDesaparece }`; el robot comprueba esa frase en cada corrida
(`vigilarFichas`), y si desaparece marca la ficha como **vencida** en `settings`, la saca en
`/__health` y `bloqueCasaEnElSector` deja de pasarle sus datos al redactor. Si la página no
responde, no se concluye nada: una caída de red no es un cambio de contenido.

### h) Decir de MENOS de nuestro producto es el mismo error que decir de más

El mismo día del estreno, Richard avisó de que en Venezuela ya se está repartiendo comida, cuando
nuestra ficha decía que no. Dos fallos distintos, los dos nuestros:

**1. El «cuidado» obligaba a afirmar lo contrario.** La ficha decía textualmente _«No decir que ya
opera en Miami ni en ninguna ciudad: la página dice próximamente»_. Leído por el modelo en una nota
sobre Venezuela, eso no es una prohibición: es un dato, y lo escribe — «todavía no opera». La regla
del redactor remataba con «Nada de … ciudades ya funcionando». Resultado: afirmábamos sobre el estado
de nuestra propia empresa, que es justo lo que no toca.

Ahora la etapa vive en su **propio campo** de la ficha (`etapa`), separada de `datos`, y va solo a la
nota de «Desde Windoce» —un lanzamiento, donde la etapa es el tema—. El redactor del **sector** no la
recibe nunca y tiene la orden expresa de no decirla en ninguna dirección: ni que ya opera, ni que
todavía no, ni «próximamente». En una nota del sector nuestra app se nombra por lo que hace, no por
dónde está; la página y la realidad pueden no coincidir el mismo día, y un diario no se pone a
arbitrar eso con su propio dueño.

**2. La realidad puede moverse antes que la página.** Vigilar una frase (apartado g) solo detecta
que la página cambie. No detecta que una ficha no se relea nunca. Por eso toda ficha caduca también
**por tiempo**: `DIAS_DE_VIDA_DE_UNA_FICHA = 30`, para todos los productos, aunque no vigilen ninguna
frase. Una ficha vencida sale en `/__health`, el redactor deja de nombrar ese producto en el segmento
del sector, y `siguienteTurno` **se salta ese producto** en la rotación de «Desde Windoce» en vez de
escribir con datos viejos. Y para que no se apague de golpe, `fichasPorCaducar` las enseña en el
canario **una semana antes**, con los días que les quedan.

De paso se arregló una fuga de escrituras que había dejado el apartado g: `vigilarFichas` borraba la
marca a ciegas en cada corrida y por cada producto — diez productos por once corridas, más de cien
escrituras diarias para no decir nada. Ahora lee el estado anterior y **solo escribe lo que cambió**.

Lo que se leyó en vivo el 25 de noviembre: la página de Venezuela **sigue diciendo «Coming soon»**
(la orden de Richard no había llegado al sitio todavía) y Divoox Flex **no** son bloques tipo Amazon
Flex, sino el servicio de logística y última milla para empresas. Las dos cosas estaban mal de
nuestro lado y están corregidas en la ficha.

- **Pruebas:** `tests/unit/segmento-delivery.test.tsx`. **Rojo comprobado** con diecinueve mutaciones
  (quitar el candado, quitar la regla de clasificación, borrar el LinkedIn, quitar el `rel=sponsored`,
  vaciar el mapa de producto por sección, quitar la prioridad de fuentes, volver a dos intentos,
  anular la caducidad por tiempo, anular el aviso previo, ignorar la ficha vencida en la rotación,
  escribir aunque no cambie nada, borrar a ciegas, devolver el «cuidado» que forzaba la frase
  falsa, colar la etapa en el bloque del sector, quitársela a la nota de la casa).
- **Qué NO tocar:** `ponerTransparencia` no debe tocar las notas de la casa; el aviso de
  transparencia no lo escribe nunca el modelo; y ninguna prueba de fichas puede depender del reloj
  real — se les pasa `now`, porque si no caducan solas el día que pasa el mes.

## 62. El turno que no dejaba rastro: una sección salía corta y había que adivinar (25 nov 2026)

**Qué se vio.** El día del estreno del segmento de delivery salió **una** nota de las tres. El diario
publicó trece notas ese día —el ritmo estaba bien—, pero el reparto no: una de delivery, cuatro de
artistas, tres de economía. Para saber por qué hubo que deducirlo de las horas de publicación del
mapa de noticias y de los cinco rechazos seguidos que enseñaba el canario («suena a IA», «copia
fuentes»).

**La causa de que no se pudiera medir.** El turno **no se elige por el reloj**: `franjaPendiente`
devuelve «el enésimo turno cuya hora ya pasó», donde ene es el número de notas que llevan hoy. Así
el día se recupera en orden si el robot se atrasa. Pero cuando un turno quema sus ocho intentos se
salta, y en la base no quedaba escrito **cuál** era: la tabla `runs` guardaba el disparador, el
estado y el error, nunca el turno. La marca del turno vive en `settings` y se sobreescribe, así que
solo se conserva la última.

**El arreglo.** `runs` tiene columna `franja`, y la corrida la apunta **en el mismo `UPDATE` del
cierre** que ya hacía: ni una escritura más (regla de presupuesto de la nube). El canario añade
`turnos`: cada turno del día con su sección, cuántos intentos lleva, cuántas notas salieron y el
motivo del **último** fallo —no el primero por orden alfabético, que es lo que devolvía un `MAX()`—.
Los turnos salen en el orden del día, no en el que los devuelva la base.

Esto no cambia cómo publica el diario: cambia que mañana no haya que adivinar. Lo que sí hay que
mirar con esto puesto es si el filtro de calidad rechaza de más en una sección nueva, cuyas fuentes
son revistas del sector y el modelo se apoya demasiado en sus frases (los dos rechazos de «copia
fuentes» fueron del borrador en **inglés**).

- **Pruebas:** `tests/unit/reloj-del-diario.test.ts` (el canario resume los turnos) y
  `tests/unit/robot-pipeline.test.ts` (la corrida lo escribe al cerrar). **Rojo comprobado** con
  cuatro mutaciones: la corrida no apunta el turno; el canario enseña el fallo alfabético en vez del
  último; los turnos salen en el orden de la base; apuntar el turno con un `UPDATE` aparte, que sería
  una escritura de más por corrida; y devolver el `catch` mudo que esconderia un ALTER que no llegó.
  **Y el canario no se calla si el ALTER no llegó.** La primera versión envolvía la consulta de los
  turnos en un `.catch(() => [])`: si la columna `franja` no hubiera entrado en la base de producción,
  el canario habría devuelto «ningún turno» —exactamente igual que un día tranquilo— y el fallo solo se
  habría visto cuando el robot dejara de publicar. Ahora el motivo sale en `turnosError`, y el resto del
  informe sigue respondiendo: un turno que no se puede leer no tumba la salud del sitio. Ese campo es
  además la forma de comprobar desde fuera que un `ALTER TABLE` llegó, sin token y sin entrar al panel.

- **Qué NO tocar:** `franjaPendiente` indexa el array **por posición**, así que las horas de
  `FRANJAS` tienen que seguir ordenadas de menor a mayor. El turno se apunta en el cierre, nunca con
  un `UPDATE` propio. Y la consulta de turnos **no se vuelve a envolver en un `catch` mudo**.

## 63. Una ficha sola de nuestro producto le decía a Google para qué existe la sección (25 nov 2026)

> **SUPERADO por el candado 64 (26 nov 2026).** El directorio que arregló este fallo duró un día:
> Richard lo tumbó entero, y con razón. Se deja escrito porque el razonamiento sigue siendo válido
> —una pieza fija que solo habla de lo nuestro nos delata— pero **hoy manda el candado 64**: fuera
> de «Desde Windoce» no hay ninguna pieza fija que nombre un producto del grupo.

**Qué se vio.** Al pie de «Delivery y logística», en las dos portadas de idioma, había UNA ficha: la
de Divoox, bajo el título **«Nuestra propia app de reparto»**. Estaba declarada, era verdad y estaba
bien escrita. Richard la miró y dijo lo que nadie había dicho: _«le estás diciendo a Google: mira,
estamos haciendo todo esto, lo estamos haciendo es por Divoox. Nosotros mismos nos estamos
delatando… tenemos que ser parciales, porque si no, Google nos puede sancionar»_.

**Por qué tenía razón.** La honestidad del aviso no arregla el problema de posicionamiento. Una pieza
fija, repetida en toda la sección, que solo habla del producto del dueño, es exactamente lo que las
políticas de Google llaman contenido hecho para el buscador y no para el lector —y linda con el abuso
de la reputación del sitio: usar la autoridad del medio para posicionar otra cosa—. La prueba de
fuego es la suya: _si un competidor mira la sección, ¿ve un medio o ve un folleto?_

**El arreglo.** El directorio del sector: Uber Eats, DoorDash, Instacart, Rappi, Spark Driver y
Divoox, con las **mismas cuatro casillas** para todas (qué es, dónde opera, qué paga el restaurante,
cómo cobra quien reparte), cada una con su fuente y su fecha, y **cuando una empresa no publica un
dato se dice que no lo publica** — eso informa igual y demuestra que la tabla no está armada para que
gane uno. El orden es de la más grande a la más nueva, criterio neutro e impreso en la página, y por
eso Divoox sale **la última**. La transparencia pasa de ser el titular de la sección a estar dentro
de su propia ficha. Los enlaces: `sponsored` el nuestro, `nofollow` los demás; ninguno pasa autoridad.

De paso, la tabla compara nuestras comisiones (7,5 / 12,5 / 15 %) con las de DoorDash (15 / 25 / 30 %)
sin que tengamos que decir una palabra. Eso es lo que hace un medio: poner los datos al lado.

**La regla escrita.** [`docs/SEO-IMPARCIALIDAD.md`](SEO-IMPARCIALIDAD.md), con las políticas de Google
que la sostienen y las ocho reglas que seguimos en toda sección donde el grupo tenga un producto.

- **Pruebas:** `tests/unit/segmento-delivery.test.tsx`. **Rojo comprobado** con cinco mutaciones:
  dejar solo la nuestra (el fallo original), ponerla primera, devolver «nuestra» al titular, quitar
  las marcas de los enlaces y borrar la línea de transparencia de su ficha.
- **Qué NO tocar:** el directorio no baja de cinco competidores, nuestro producto no sube de
  posición, el título de una pieza fija no lleva nuestro nombre ni la palabra «nuestra», y ninguna
  ficha se queda sin fuente. Los datos de las demás empresas salen de sus propias páginas o de prensa
  del sector citada: **jamás una cifra inventada de un competidor**, que ahí sí nos hunden de verdad.

---

## 64. La vitrina entera se cierra: ni ficha, ni directorio, ni etiqueta (26 nov 2026)

**Qué se rompió.** Nada, técnicamente. Lo que falló fue el criterio, dos veces seguidas, y lo vio
Richard las dos. El candado 63 cambió la ficha sola de Divoox por un directorio de seis empresas con
la nuestra la última, declarada, con fuentes y con los enlaces marcados. Parecía impecable. Al día
siguiente lo tumbó entero, y con dos argumentos que estaban por encima del anterior:

1. _«No necesitamos tener una ficha de cada una de ellas… cualquier empresa puede ser DoorDash.
   inDrive inventa un carro autónomo y lo lanza en Bolivia: eso es una noticia.»_ Un directorio de
   seis encierra un sector de decenas de empresas en una lista que elegimos nosotros, con las
   casillas que elegimos nosotros, y con nosotros dentro. Cinco competidores no vuelven imparcial
   una tabla que es nuestra.
2. _«Esa etiqueta de la casa no me interesa que esté allí… me parece absurdo, me parece vanidoso.»_
   Y tenía razón en la distinción, que es fina: un **sello** al lado del nombre es presumir de
   dueño; una **línea** dentro de la nota es cumplir. Lo primero sobra; lo segundo no se toca.

**La causa real.** Pensar la imparcialidad como una declaración (lo digo, luego vale) en vez de como
un volumen (cubro el sector entero y entonces mi producto es una línea entre muchas).

**Qué se hizo.**

- Fuera el directorio (`src/lib/sector/directorio.ts` y `DirectorioDelSector.tsx`, borrados), fuera
  sus textos de los dos idiomas y fuera la etiqueta «De la casa».
- Fuera los dos temas sobre Divoox del banco de ideas del sector: una guía de nuestro producto
  dentro de la sección de delivery es un folleto, por bien escrita que esté.
- Las fichas de los productos del grupo quedan **solo** en «Desde Windoce» (`section.house`).
- El sector se abre: de doce empresas a veintiséis en la rotación, con los temas de los que sale
  noticia de verdad (lanzamientos, carros sin conductor, robots, drones, soporte por WhatsApp,
  recargas, seguros, huelgas y leyes), y tres fuentes nuevas comprobadas vivas ese día — Google News
  de lanzamientos (EN, 12 artículos), apps de América Latina y Asia (ES, 26) y reparto autónomo
  (EN, 90).
- **Lo que NO se quitó:** la línea de transparencia dentro de cada nota que nos nombra (candado 61).
  Quitarla no sería más imparcial: sería ocultar un vínculo material, que es lo que sanciona Google
  Noticias y lo que persigue la FTC en Estados Unidos, nuestro mercado.

**En qué commit quedó funcionando:** el de este candado, en `main`.

- **Pruebas:** `tests/unit/segmento-delivery.test.tsx`, dos pruebas nuevas. **Rojo comprobado** con
  dos mutaciones: meter «Divoox» en el pie del sitio (falla: «Footer.tsx nombra Divoox en una pieza
  fija») y devolver un tema de Divoox a la rotación del sector (falla: «el tema “10 curiosidades
  sobre Divoox…” es un folleto, no una noticia del sector»).
- **Cómo se comprueba que sigue funcionando:** abrir cualquier sección de periodismo y mirar el pie:
  no hay fichas de empresas. Abrir «Desde Windoce»: ahí sí están, con su aviso.
- **Qué NO tocar:** no vuelve ninguna pieza fija que nombre un producto del grupo fuera de la
  sección de la casa, no vuelve ningún tema nuestro a la rotación del sector, la rotación no baja de
  setenta ideas, y la línea de transparencia de las notas se queda donde está.

## 66. El medio se delataba: sección de la casa, lista de empresas y crédito del grupo (26 nov 2026)

**Qué se rompió y cómo se veía.** En el menú había una sección «Desde Windoce»; la política editorial
publicaba los diez negocios del dueño por su nombre (Pantalay, Kipuu, Beellon, QRbott, Divoox,
Mercatren, YaDominios, YaPanel, Alira, Tokiia); los datos para buscadores marcaban esas notas como
«contenido de anunciante» con Windoce LLC de patrocinador; y el pie enlazaba a windoce.com. Richard:
_«si pasaras la página a Google Noticias y Google viera que tenemos ese poco de empresas… nos estamos
delatando por todos lados. Nadie nos está preguntando nada. ¿Por qué tenemos que poner algo que nadie
nos está preguntando?»_.

**La causa real.** Tratar la propiedad como algo que hay que anunciar, cuando lo que pide Google es
que cada nota cumpla sus reglas. Un medio cuida cada palabra y cada título; no publica la lista de
negocios de su dueño.

**Qué se hizo.**

- Fuera la sección `windoce` de `SECTIONS` (y con ella del menú, el pie, el mapa del sitio, el RSS, el
  mapa de Google Noticias, el MCP y los listados). `NEWS_SECTIONS` ya es igual a `SECTIONS`.
- **Ningún enlace se rompe:** `retiredSectionRedirect` manda `/es/desde-windoce`, `/en/from-windoce` y
  cualquier nota que colgara de ellas a la portada del idioma con 301, desde el worker, al lado de las
  redirecciones viejas (`legacyRedirectTarget`).
- En la base: `sections.active = 0` y las notas de esa sección `archived`, **sin borrar nada**
  (`schema.sql`, corre en cada publicación y es idempotente).
- Fuera el paso diario de la casa (`src/lib/casa/paso-diario.ts`), el aviso «Contenido de la casa», la
  etiqueta de la nota, el `AdvertiserContentArticle` con patrocinador, el párrafo de la política
  editorial con los productos, el crédito «Developed by Windoce LLC» del pie y el nombre del
  alojamiento en la privacidad. El candado 57 queda **superado**.
- `aviso.ts` se queda solo con la limpieza: si una nota arrastra un párrafo de aviso viejo, se le quita
  al publicarla.
- **Se queda:** «Responsable de la publicación: Windoce LLC» en Contacto. Es el dato legal mínimo de
  cualquier periódico y no nombra ningún producto.
- Las fichas de `src/lib/casa/productos.ts` siguen, pero son internas: el redactor del sector las lee
  para no inventar; ninguna pantalla las muestra.

**Excepción a la regla global del crédito en el pie:** en este sitio no va, por orden de Richard del
26 nov 2026. Anotado en el `CLAUDE.md` del proyecto.

- **Pruebas:** `tests/unit/candado-66-sin-delatarnos.test.ts`. **Rojo comprobado** con dos mutaciones:
  devolver el enlace a windoce.com al pie (falla «el pie no enlaza a windoce.com») y apagar la
  redirección (falla «sus direcciones viejas redirigen»). Y en `segmento-delivery`, ninguna cadena de
  los dos idiomas nombra un producto del grupo.
- **Cómo se comprueba:** `curl -sI https://losupe.com/es/desde-windoce` → 301 a `/es`; el pie y la
  política editorial no nombran ningún producto; el mapa del sitio no lleva la sección.
- **Qué NO tocar:** la sección no vuelve, no vuelve ningún aviso de propiedad, y las redirecciones se
  quedan para siempre (Google ya vio esas direcciones).

**Añadido al candado 66, el mismo día:** la biografía de Pedro Llerena decía «fundador de Windoce
LLC, la empresa dueña de Losupe y de Divoox… cuando escribe sobre un producto del grupo, la nota lo
dice arriba», y salía en cada nota que firma y en su página de autor. Ahora habla de su oficio. Y la
nota del casillero en Miami llevaba un recuadro «Aviso de transparencia»: se quitó del texto
publicado con un `UPDATE … REPLACE` idempotente en `schema.sql`, sin cambiar su dirección. Prueba:
ninguna nota sembrada de periodismo trae un recuadro de propiedad (rojo comprobado metiendo uno).

## 67. La nota nuestra del día sale sola, y como mucho una (26 nov 2026)

**Qué faltaba.** Con veintiséis empresas en la rotación, Divoox salía cada veintiséis días. Richard:
_«eso no es un SEO, no es un posicionamiento»_. La regla: tres notas de delivery al día; dos son las
más relevantes del sector y la tercera puede ser nuestra cuando hay material.

**Qué se hizo.**

- `src/lib/robot/novedades-propias.ts`: en cada turno de delivery se lee `https://divoox.com/sitemap.xml`.
  Solo cuentan las guías en español de Docs (`/es/docs/<sección>/<guía>`), porque cada una tiene su
  par en inglés. Se guardan en la tabla `sitemap_propio`. El `lastmod` no se usa: se regenera en cada
  compilación. **Una dirección que antes no existía es una función nueva.**
- La primera vez se siembra la lista entera y no se propone nada. Si de golpe aparecen más de veinte,
  es una reorganización: se apuntan y no se propone ninguna. Como mucho tres candidatas por corrida,
  con su título y su resumen leídos de la propia página, en la sección de delivery, con puntuación
  alta y sin ningún aviso.
- El freno vive en `pickCandidate`: una candidata propia se SALTA (no se descarta) si ya salió una
  nuestra desde el comienzo de ayer. Resultado: como mucho una al día y nunca dos días seguidos.
- Presupuesto de escrituras: un día sin guías nuevas escribe cero filas; la siembra es una sola vez.

- **Pruebas:** `tests/unit/candado-67-nota-propia.test.ts`. **Rojo comprobado** dos veces: quitando el
  freno (falla «si ayer salió una nuestra, hoy se elige la del sector») y quitando la siembra (falla
  «la primera vez se siembra todo y NO se propone nada»).
- **Qué NO tocar:** no se baja el umbral de reorganización, no se usa `lastmod`, y el freno no se
  convierte en descarte (la guía nueva espera su día, no se pierde).

**La nota de Venezuela** (punto 2 del paquete) salió el mismo día como nota sembrada de delivery,
firmada por Pedro Llerena, con las ciudades atribuidas a la empresa y la marca de motos contada como
plan anunciado. La ficha de Divoox (`productos.ts`) cambió de fuente: la etapa ya no es «próximamente»
sino lo que dijo la empresa el 26 nov 2026, y se retiró la frase vigilada de la página de Venezuela.

## 68. Un tema que el modelo rechaza ya no se lleva por delante el reloj (26 nov 2026)

**Qué se rompió y cómo se veía.** El canario `/__health` mostraba corridas en `error` desde las 05:00
UTC del 26 nov 2026, todas con `Gemini no devolvió texto (PROHIBITED_CONTENT)` y el mismo tema:
«Ilona Staller: 75 años de su nacimiento». Después de las 06:57 UTC ya no apareció ninguna corrida.

**Las causas reales (tres, encadenadas).**

1. El selector de efemérides solo miraba el texto de Wikipedia, que decía «actriz y política
   italiana». La ficha del artículo dice «actriz pornográfica». Pasó como Artistas, aniversario
   redondo, y salió elegida.
2. Gemini se negó a escribirla, pero ese «no» era un error genérico: el tema no se apartaba y la
   corrida siguiente volvía a elegir la misma efeméride, cada quince minutos.
3. La guardia de GitHub (`.github/workflows/robot.yml`) se cortaba sola con `exit 1` al sexto
   fallo seguido. Se cortó a las 06:58 UTC y el diario se quedó sin reloj hasta que GitHub volvió a
   disparar. Y de paso se vio otra cosa: el reloj publicaba **de madrugada** (una nota a las 12:21 AM
   del Este), porque `/__scheduled` no miraba la franja; solo lo hacía el latido de las visitas.

**Qué se hizo.**

- `gemini.ts`: los motivos de contenido (`PROHIBITED_CONTENT`, `SAFETY`, `BLOCKLIST`, `SPII`,
  `IMAGE_SAFETY`) lanzan `GeminiContenidoError`. `OTHER` y los demás siguen siendo errores normales.
- `pipeline.ts`: con ese error, el tema se aparta **para siempre** —la noticia de actualidad queda en
  `candidates` como `skipped` con su motivo; la efeméride o la pieza propia, en el ajuste
  `temas_rechazados_por_contenido` (hasta 300, no olvida)— y la corrida prueba con otro tema en la
  misma vuelta (hasta tres rechazos por corrida). Un tema apartado no cuenta como fallo: si la
  corrida publica otra cosa, termina `done`; si solo hubo rechazos, `skipped`.
- `mesa.ts`: la efeméride elegida es la primera redonda que no esté ya contada ni apartada (antes se
  tomaba la primera y, si no servía, el turno se quedaba sin efeméride).
- `efemerides.ts`: `esAptaParaFamilias` mira el texto **y** la descripción y el resumen de cada
  artículo enlazado. Fuera: cine para adultos, prostitución, Playboy y parecidos, asesinos en serie,
  violadores, pederastas, terroristas, genocidas, narcotraficantes y jefes de la mafia. Dentro, porque
  sí son noticia: muertes, asesinatos de figuras públicas, crisis.
- `robot.yml`: seis fallos seguidos escriben un `::error::` y la guardia **sigue llamando**; el
  trabajo termina en rojo al final para que se vea en Actions.
- `scheduled.ts` + `pipeline.ts` (`respetarHorario`): una corrida del reloj fuera de franja termina
  `skipped / fuera_de_horario`. La corrida a mano (con clave) y la de `?franja=` siguen pudiendo
  rescatar un turno a cualquier hora.

- **Pruebas:** `tests/unit/candado-68-tema-rechazado.test.ts`, con base SQLite real. **Rojo
  comprobado** cinco veces: sin la clase de contenido, sin el filtro familiar, sin mirar los
  apartados en la mesa, sin el horario del reloj y con el `exit 1` de vuelta en la guardia.
- **Cómo se comprueba en vivo:** en `https://losupe.com/__health`, `relojes.ultimas` vuelve a tener
  corridas cada quince minutos y las de las franjas terminan `done`; de madrugada salen `skipped`.
- **Qué NO tocar:** no se reintenta un rechazo de contenido, no se vacía la lista de rechazados, no
  se vuelve a poner un `exit` dentro del bucle de la guardia, y el reloj no publica fuera de franja.

## 69. Una muletilla dentro de otra ya no cuenta doble (26 nov 2026)

**Qué se rompió.** La nota de las nueve de la mañana del 26 de noviembre (Rauw Alejandro y Rockstar Games) se perdió en los tres intentos por «suena a IA», con el aviso «underscore, underscores, elevate».

**Causa real.** `contarTics` (en `src/lib/robot/tics-ia.ts`) buscaba cada muletilla por separado como trozo de texto. Varias están contenidas en otras: «underscores» contiene «underscore», «seamlessly» contiene «seamless», «revolucionario» contiene «revolucionar», «transformadora» contiene «transformador», y «en el panorama actual» activa dos. Una sola palabra sumaba dos y la densidad pasaba del umbral (tres por cada mil palabras) aunque la nota estuviera bien.

**Qué se hizo.** Se juntan todas las apariciones con su posición, se ordenan (la más larga primero) y la que se monta sobre otra ya contada no suma. El aviso sigue nombrando todas las que aparecieron, para que el redactor sepa qué frase cambiar. El umbral no se tocó.

**Cómo se comprueba.** `tests/unit/candado-69-tic-doble.test.ts`: «underscores» cuenta uno, dos apariciones distintas siguen contando dos, tres muletillas en mil palabras no pasan del umbral. Comprobado en rojo con el código anterior (las cuatro fallan).

**Qué NO tocar.** No volver a contar cada muletilla por separado con `indexOf` sin descartar solapes. No subir el umbral para «arreglar» esto: el umbral estaba bien, la cuenta no.

## 70. Delivery es solo última milla: nada de camiones, carga pesada ni petróleo (26 nov 2026)

**Qué se rompió.** En «Delivery y logística» salió «Molson Coors y Primo Brands cubren el precio del combustible para reducir costos»: una nota de fletes y combustible. Richard: la logística que cubrimos es la de entrega de paquetes, comida y viajes (DoorDash, Uber, Amazon Flex, Divoox), no la de camiones, gandolas, cabilla o petróleo.

**Causa real.** `seccionCoherente` dejaba en la sección de su fuente todo lo que no encajaba en otra. La fuente de Supply Chain Dive (cadena de suministro) traía sobre todo fletes, y nada la sacaba de Delivery. La de América Latina buscaba «logística» a secas.

**Qué se hizo.**

- `src/lib/robot/trends.ts`: `esCargaPesada` (camiones, fletes, diésel, combustible cubierto, contenedores, puertos, ferrocarril, petróleo, cadena de suministro, almacenes), salvo que la nota hable de reparto de verdad (DoorDash, Uber, Amazon Flex, última milla, repartidores, paquetería, Divoox).
- Delivery pasa a ser estricta: una nota de sus fuentes solo se queda ahí si habla de reparto o transporte de última milla y no es carga pesada. Si no, va a la sección que le toque o no entra. La regla de delivery suma Uber, Lyft, inDrive, DiDi, Cabify, Waymo, robotaxis, mototaxis, drones (Zipline, Wing), robots de acera y Divoox.
- `limpiarCandidatosFueraDeTema` aparta lo que ya estaba en la cola y ya no encaja.
- `schema.sql`: se apaga la fuente de Supply Chain Dive (sin borrar), la de América Latina busca paquetería, mensajería y última milla, y la nota de Molson Coors pasa a Economía. Su dirección vieja de `/delivery/` redirige sola a `/economia/` (redirección canónica de la página de nota): ningún enlace se rompe.

**Cómo se comprueba.** `tests/unit/candado-70-solo-ultima-milla.test.ts`: ocho titulares de carga pesada no entran en Delivery y ocho de reparto sí. Rojo comprobado antes del arreglo (nueve fallaban). En vivo: la dirección vieja de la nota de Molson Coors responde con redirección a Economía.

**Qué NO tocar.** No volver a dejar en Delivery lo que «viene de una fuente de delivery» sin hablar de reparto. No reactivar Supply Chain Dive.

## 71, 72, 73 y 74. El plan de Google del 26 nov 2026: menos notas, todas con noticia, y el relleno fuera del índice

**Qué se rompió.** Search Console, medido el 26 de noviembre de 2026 (`docs/REVISION-GOOGLE-2026-11-26.md`): las páginas indexadas cayeron de 236 (22 oct) a 63, había 313 «rastreadas, actualmente sin indexar» y Google Noticias llevaba cero impresiones en tres meses. Nada técnico estaba roto: Google leía las notas y decidía que no valían.

**Causa real.** La mitad de lo que publicaba el robot era relleno: efemérides («7 curiosidades a 75 años de su nacimiento»), listas («10 datos curiosos sobre…») y guías genéricas. Medido ese día en el mapa del sitio: de 443 notas en español, unas 140 eran de ese tipo, y 69 de ellas además iban marcadas como noticia. Once notas al día, una máquina detrás y la mitad sin noticia: el perfil que Google trata como contenido a gran escala.

**Qué se hizo.**

- **Candado 71, el relleno apagado en código.** `RELLENO_ENCENDIDO = false` en `src/lib/robot/mesa.ts`: `elegirGenero` devuelve siempre actualidad, `reglasDeLaMesa` devuelve las efemérides apagadas aunque la base diga lo contrario, y si no hay noticia el turno se queda sin nota (antes se rellenaba con una pieza propia). En `schema.sql`, `evergreen_ratio`, `mesa_efemerides` y `mesa_ratio_propias` quedan en `0`. El panel ya no tiene los dos controles que los encendían. De paso apareció un fallo silencioso: la cola de temas (`candidates`) no tenía la columna `error`, y desde el candado 68 cada `UPDATE … SET status = 'skipped', error = …` fallaba dentro de un `.catch` vacío. El tema que el modelo rechazaba, o el que «ya contamos», volvía a la cola. Se añadió la columna.
- **Candado 72, cuatro notas al día con su fuente.** La escaleta de `src/lib/robot/franjas.ts` pasa de once turnos a cuatro, todos de actualidad: 7:00 Tecnología, 10:00 Delivery, 15:00 Delivery y 20:00 Artistas (las claves y horas de siempre, porque se guardan en `runs.franja`). `CUPO_DIARIO_MAXIMO = 4` y `cupoDiario()` en `pipeline.ts`: el ajuste del panel solo puede bajar. `schema.sql` baja `notes_per_day` a 4 si pasa de 4 y respeta un número menor; se quitaron los tres `UPDATE` viejos que lo subían a 10 y 11 en cada publicación. El redactor rechaza una noticia que no nombra y enlaza al menos una fuente de fuera (`tieneFuenteNombrada`; un enlace a losupe no cuenta), con su aviso propio en el reintento.
- **Candado 73, el archivo limpio sin borrar nada.** Columna nueva `articles.noindex`. Un `UPDATE` idempotente marca las notas del robot que son guía (`kind = 'evergreen'`) o cuyo slug es de efeméride o lista (curiosidades, datos sorprendentes, años de su nacimiento, errores más comunes, centenario…). Se salvan las tres que sí trajeron impresiones (rob james-collier, david coverdale, ecopetrol 75 años). Las marcadas salen del mapa del sitio y del de noticias (`listForSitemap`, `listRecentForNews`) y su página lleva `noindex, follow`. Su enlace sigue respondiendo 200: nada se borra ni se archiva.
- **Candado 74, el día se apoya en Delivery.** Dos de los cuatro turnos son de Delivery y logística (mañana y tarde), es la sección con más cupo (2; Tecnología, Artistas, Economía, Ventas y Cripto, 1), en cada turno suyo se mira primero si Divoox publicó una guía nueva (candado 67, como mucho una nuestra al día) y sigue siendo solo última milla (candado 70).

**Cómo se comprueba.** `tests/unit/candado-71-72-73-plan-google.test.ts` (SQLite real con el esquema entero), más `mesa.test.ts`, `franjas.test.ts` y `candado-68-tema-rechazado.test.ts`, reescritos para la escaleta nueva. **Rojo comprobado** nueve veces: con el relleno encendido, sin el `UPDATE` de las efemérides, sin la columna `error`, con un turno de curiosidades de vuelta, sin bajar el cupo, contando un enlace propio como fuente, sin la excepción de las tres que sí rinden, con el mapa sin filtro y con las secciones de reserva por encima de Delivery. En vivo: el mapa del sitio no trae notas de curiosidades, una nota marcada responde 200 con `noindex`, y `/__health` sigue sano.

**Qué NO tocar.** No volver a encender `RELLENO_ENCENDIDO` ni a añadir una franja `propia`. No subir el cupo de cuatro sin una medición de Search Console que lo justifique. No borrar las notas marcadas: el enlace se mantiene. No quitar el filtro `noindex = 0` de los mapas. **Volver a medir el 10 de diciembre de 2026** (tarea programada «losupe-medicion-google-10-dic»): la cifra que tiene que dejar de caer es una sola, las páginas indexadas (63 el 26 nov).

## 75. El mapa del sitio salía roto y Google no leía ni una dirección (10 dic 2026)

**Qué se rompió.** Search Console: `sitemap.xml` con 1 error y 0 páginas descubiertas.

**Causa real.** Next escribe el mapa pegando los textos sin escapar. Las miniaturas de video de Pexels llevan `&`, así que desde que los videos se declaran en el mapa (10 nov) el archivo no era XML válido. Las pruebas miraban los datos, nunca el archivo que sale.

**Qué se hizo.** `src/lib/sitemap-xml.ts` (`escaparMapa`) escapa todos los textos y direcciones antes de que Next los escriba. De paso, las imágenes con dirección completa ya no salen con nuestro dominio pegado delante (`medioUrl`).

**Cómo se comprueba.** `tests/unit/candado-75-mapa-valido.test.ts` genera el mapa con el serializador real de Next y lo lee con un lector de XML (comprobado en rojo antes del arreglo). En vivo: `curl -s https://losupe.com/sitemap.xml | xmllint --noout -` no imprime nada.

**Qué NO tocar.** No devolver las entradas del mapa sin pasar por `escaparMapa`. Al actualizar Next, correr esta prueba: si Next empezara a escapar solo, saldría escapado dos veces y la prueba lo dice.
