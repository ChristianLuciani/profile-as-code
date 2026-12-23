# Roadmap — de acá a lo planificado

> **Generado** 2026-09-24 · **actualizado** 2026-12-03 (las cifras de runtime de M1/M2/M4 dejan de teclearse: se citan con el comando que las re-deriva, #535) desde el estado verificado del repo (no del declarado). El estado del tracker se **cita con fecha**, no se replica (#532).
> Canónico del plan: `docs/SPEC.md` §12. Este documento agrega **qué está realmente hecho**
> y **en qué orden conviene seguir**, con la evidencia de cada afirmación.
> Regenerar/corregir cuando la evidencia cambie.

## Estado real (verificado, no declarado)

| Milestone | SPEC dice | Estado real | Evidencia |
|---|---|---|---|
| **M1** spec + schema + core + CLI skeleton | ✅ | **✅ cerrado** | `schema/profile.schema.json`, `packages/core` (suite en `packages/core/tests/`), `packages/cli/src/commands/` — la cifra de tests y de comandos se **re-deriva** (`pnpm test`, `pasco --help`), no se teclea (regla 8, #535) |
| **M2** renderer github-readme + CI + dogfood | ✅ | **✅ cerrado** | `packages/renderers/github-readme`; el README real de `ChristianLuciani/ChristianLuciani` lleva el marker generado (su tamaño se mide con `gh api repos/ChristianLuciani/ChristianLuciani/contents/README.md --jq .size`; el número no se teclea — regla 8, #535) |
| **M3** SOTA research + skills v1 + `pasco refine` | pendiente | **⚠️ parcial** — skills ✅ y **viajan con el paquete** (copia generada `packages/cli/skills/` en `files`, #253; `pasco skills:export` #254); `refine` parcial (template + `--choose`; el flujo completo es M3) | header PARTIAL de `packages/cli/src/commands/refine.ts` (re-verificado 2026-10-24) |
| **M4** renderers linkedin/upwork/x/researchgate/substack + `pasco check` + ledger | pendiente | **⚠️ parcial** — ledger ✅ (D18), `check` parcial, de los renderers M4 solo `substack` ✅ (#483); linkedin/upwork/x/researchgate ✗ | `deployments` en schema (v1.3); `check.ts` ejecuta reglas offline M6/M7/M8 + limits (`CHECK_OWNER`, `packages/cli/src/commands/check.ts`; catálogo `facts/checks.yaml`); los renderers que el repo **entrega** se leen de `ls packages/renderers/` — GitHub ×2, `substack` (#483) y la familia paste de D16/D17 (`kofi`, `buymeacoffee`, `liberapay`, `gumroad`, `payhip`, `hotmart`) — y ninguno de los cuatro M4 restantes está ahí (regla 8: el listado es la cita, no una cifra tecleada — #535) |
| **M5** web renderer + template release + CONTRIBUTING | pendiente | **⚠️ parcial** — template release ✅ (`profile-data-template` PUBLIC, #273) y CONTRIBUTING existe; web renderer ✗ | `gh repo view ChristianLuciani/profile-data-template --json visibility` → `PUBLIC` (2026-10-23); sin `packages/renderers/web` (2026-10-24) |
| **M6** brand flavor | ✅ | **✅ cerrado** | `flavor: brand`, `github-org` renderer, `skills/github-org/`, `templates/profile-data-brand` |
| **M7** evidence core | ✅ | **✅ cerrado** | schema v1.4 (`credentials[]`/`artifacts[]`), `registryCheck`, `hasCredential` en JSON-LD |
| **M8** media pipeline | ✅ | **✅ contrato sí, deploy no** | `collectMedia` en `packages/core/src/media.ts`; `assets/` + `manifest.json` viven en el repo de datos del usuario; los playbooks de deploy son M4 |
| **M9** training-time corpus presence | ⏳ contrato sí, decisión **deferida** (Q10, post-M3) | **✗ no empezado** — piso ya definido: **privado-first** (bloquea crawlers de entrenamiento, sin licencia abierta) con opt-in explícito del dueño | `docs/research/03-training-time-visibility.md` (PR #135 + corrección de consentimiento, 2026-10-05); SPEC §12 M9 + §14 Q10 |
| **M10** fact selection (D22, §21) | pendiente | **⚠️ parcial — Fase 1 ✅ / Fase 2 ✗** (el ítem 10 de SPEC §12 no lleva ✅) | Fase 1 (schema-free): `packages/core/src/selection.ts`, `build --view` (`packages/cli/src/commands/build.ts`), `status --selection`; Fase 2 (`tags[]` en seis bloques, SPEC §12 ítem 10 y §21.7) **no está en el schema**: hoy `tags` sólo existe en `$defs/artifact` (se re-deriva con un grep sobre `schema/profile.schema.json`, no se teclea — #535) |
| **M11** presence audit (#283) | ✅ | **✅ cerrado** | `pasco audit [--json] [--public]` (`packages/cli/src/commands/audit.ts`) — tres clases fijas, exit 1 sólo con FAIL; SPEC §7.1 y §12 M11 |
| **M12** egress authorization (D28) | pendiente | **⚠️ parcial — S503a ✅ / S503b ✗** — gate mínimo: el manifest de lo que sale (digest `sha256`), detección `private → public` contra el último egreso registrado y de `--all`, `--confirm <digest>` o rechazo (exit 1, sin escribir), y audit log append-only en `.pasco/egress/audit.log` (`keyId: null` — **sin firmas todavía**). La memoria del gate es una sola y está encadenada al log (SPEC §7.11, #520); queda el límite de autenticidad que cierra S503b: recibo firmado (hardware key/WebAuthn), `--all` break-glass y agente read-only/keyless | `packages/core/src/egress.ts`, `packages/cli/src/egress-gate.ts`, `packages/{core,cli}/tests/egress*.test.ts`; contrato SPEC §7.11 |
| **M13** `curate` — divulgación con alcance (D29) | **no está en el SPEC** — §12 lista M1–M12; D29 vive en §5 y §7.12 | **✗ contrato sí, código no** — contrato ratificado; sin implementación ni decisión de slice | SPEC §5 D29, §7.12; #501 |

**Fuera de los milestones — lo que la serie `0.2.0` → `0.3.6` entrega (2026-10-09 → 2026-10-26; 0.3.6 en preparación):**

- **Distribución resuelta (#105, cerrado)**: `@profile-as-code/cli` en npm — `0.2.0`
  (2026-10-09T23:24:37Z) y `0.3.0` (2026-10-11T03:43:27Z, `latest`), con GitHub Releases
  creados por el run del `workflow_dispatch` (el push del tag solo anuncia)
  [OFICIAL] [WEB: registry.npmjs.org + `gh release list`, 2026-10-24].
- **Publicación verificable end-to-end (SPEC §20.1, #242)**: `pasco status` deriva
  `sync` / `artifact` / `limits` contra la SSOT, y `--completeness` es coverage de
  publicación; los caps del catálogo #240 viven en `packages/cli/src/limits.ts`.
- **Página release-bound (#277/#278/#279)**: landing + 5 documentos proyectados (START-HERE
  incluido, #260), gates `site-check`/`version-check`, y el deploy sale del commit del
  release (job `site` de `.github/workflows/release.yml` → `pages.yml`). La página viva hoy
  (2026-10-24) es la landing anterior; la nueva sale con el primer release bajo esta
  maquinaria.
- **Scaffold + on-ramps**: tres granos (`facts/` identidad · `profiles/` generado ·
  `posts/` stream) en los templates de `pasco init` (#267); `profile-data-template` PUBLIC
  (#273); hosted on-ramp declarado **v1 non-goal** con trigger de reapertura (#221/#222,
  SPEC §2).
- **Repo público + hygiene**: la reconciliación del flip de visibilidad (#293) y los issue
  templates canónicos (#294) quedaron medidos y fechados en sus documentos.
- **Release 0.3.6 (2026-10-26, prep)**: schema v1.10 → v1.12 → v1.13 — answer-engine surface (#288),
  `projects[].artifactRefs` (#333) e `identity.nationality` (#334); geoCheck v2 con sus
  códigos de citability (#289); `pasco edit` S1–S5 (epic #247); el pipeline de publicación
  del cohort de cinco paquetes (#301), que corre por primera vez con este release;
  funding rails y el lock anti-carreras del writer (#332).

**Lectura:** el motor cubre su contrato, la distribución está resuelta y la publicación es
verificable de punta a punta. Lo que falta **no es motor — es superficie**: el flujo completo
de `refine` (M3), los renderers M4 y el web (M5); detalle en `packages/cli/README.md`.

---

## Orden recomendado

El criterio de orden es **desbloquear valor con la menor cantidad de piezas nuevas**. Con
`pasco` publicado y la publicación verificable, el multiplicador es el flujo completo de
refinamiento y cada renderer nuevo: suman canal sin tocar el motor.

### Ahora — el producto prometido

**1 · `pasco refine` real** → M3
Es **el diferenciador del producto** (§1 goal 3: *"intent-driven texts como N variantes que el
usuario elige"*). Hoy es parcial (D10/D11/D13: emitir el template del agent task y registrar la
variante elegida con `--choose`); falta el flujo completo (generate → user picks → commit active),
y sin él `pasco` es válido pero no es lo que el proyecto promete. Además es la pieza que las
platform skills — que ahora viajan con el paquete (#253) — existen para alimentar.

**2 · Epic `pasco edit` (#247)** — la superficie de edición sin YAML a la vista, para
humanos y agentes. S1 (#248), S2 (#249), S3 (#250), S4 (#251) y S5 (#252) están implementados: resuelve un
contract path, previewa las líneas que el artefacto de `build` cambia, escribe un valor con
splice por rango (comentarios y layout intactos, diff de una línea, bloques rechazados,
no-op 0 + `noop`, validación + rename atómico + lock anti-carreras), reporta el **impacto
por superficie** derivado del ledger §19, **pre-flights el cap** con su fuente citada antes
del paste y **congela el contrato de agente** (`--json` + matriz de exit 0/1/2 + la receta
"verify my edit", con el guard de variante #238). Los slices **consumen** los ejes de
publicación de #242 en vez de una segunda tabla de caps.

### Ahora — seguridad (transversal)

**M12 · Egreso autorizado (#503, D28)**
Publicar y exportar son **actos autorizados**, no ediciones de archivo. D27 (#502) dejó `private`
como default y el export público; #503 agrega el gate de egreso: detectar `private → public` y
`export --all` contra el último egreso registrado, exigir un **recibo** sobre el manifiesto exacto
(hoy `--confirm <digest>`; **S503b**: firma con llave hardware/WebAuthn con presencia humana; 2FA
como fallback), registrar la divulgación en un audit log y mantener al agente **read-only y sin
llaves**. `--all` es break-glass, nunca el default. **S503a ya está en `main`** (§7.11), y su
memoria de autorización es una sola y está encadenada al audit log (#520, `c22df70`); lo que
queda es la **autenticidad** del registro — un reescrito coherente o una historia re-firmada
siguen siendo indetectables sin llave — y eso lo cierra **S503b** con el recibo firmado.

El **vault en reposo no se construye**: se recomienda/evalúa una capa OSS existente (p. ej.
SOPS+age, git-crypt, Cryptomator) y se contribuye upstream solo si hay un gap real. `curate`
(#501) sigue siendo el eje de *qué* se divulga y su contrato ya está ratificado (D29: un pack
con nombre, con `expires`, aditivo —solo suma filas nombradas, nunca da vuelta una `visibility`—
con el ledger en `facts/curations.yaml` y sin lector propio); #503 decide *quién autoriza*
publicarlo o exportarlo (D28). La implementación de cualquiera de los dos es su propio slice.

**Trabajo de registro que hace útil D27/D29** — sin él el registro sigue publication-shaped:
- **#508** `pasco migrate` **general** (clase A aditiva / clase B `--apply-rewrites`, nunca borra;
  tabla pineada al schema). El `migrate` de v2.0 **ya está en `main`** (#509) como su primera
  instancia; falta el contrato general y #508 lo declara parcialmente aterrizado.
- **#478** docs del scaffold: `pasco init` no distingue qué es artefacto de deploy en `profiles/`.

### Después — superficie por plataforma

**3 · Los renderers de M4** (linkedin → upwork → x → researchgate → substack)
Un adapter por vez, cada uno con su skill ya escrita. Acá la arquitectura ya está probada dos
veces (`github-readme`, `github-org`), así que es trabajo de adaptación, no de diseño.
**Criterio de orden:** el orden del SPEC (LinkedIn primero) es el correcto — es la plataforma
donde el drift duele más.

**4 · `pasco check` completo** → M3/M4
Cierra el catálogo de reglas. Depende de los renderers: `checks.yaml` por skill declara límites
por plataforma, y sin el renderer no hay qué medir.

### Después — el sitio

**5 · Web renderer (M5)**
Es el que **consume** la identidad de entidad que se acaba de construir (#103): `@id`, `sameAs`,
`mainEntityOfPage`. También es donde `role: aggregator` cobra sentido — hoy el mapeo a
`mainEntityOfPage` es **declarativo**, y M5 es su consumidor (documentado en SPEC §15.4).
Depende de: nada. Puede hacerse en paralelo con 3/4 si hay dos sesiones.

**6 · Deploy playbooks + media a superficie pública** → M8/M4
Cierra el pipeline de media: hoy el engine bundlea assets, pero publicarlos es M4.

### Después — comunidad

**7 · #299** — el residuo contable de la reconciliación pública (#293): las filas de
checklist y la sección libre de `docs/STANDARDS.md` que siguen en presente con la premisa
vieja. Chico, docs-only; una sesión lo cierra.
**8 · #175** — el estrato de respuesta externa se publica cuando existan 3 PRs externos
(bloqueado por naturaleza — el trigger es el mundo, no el repo).

### Ahora — correcciones abiertas (cita del tracker, 2026-11-13; criterio en #532)

Esta sección **no describe** el estado de cada issue: lo **cita**. Lo que el roadmap afirma
de sí mismo es lo que el repo demuestra (archivos, tests, SPEC); la fase de un issue o PR se
lee en el tracker. Motivo y criterio de cierre: #532.

| Issue | Qué queda abierto (fuente) | Verificado |
|---|---|---|
| **#501** · M13 `curate` | único `needs-decision` abierto del racimo D29: el slice y su dependencia con S503b | 2026-11-13 |
| **#520** · integridad del egreso | el issue sigue abierto; el hallazgo principal y los puntos (2)/(3) están en `main` (PR #528, `c22df70`; commit `3edcc347`), así que lo que resta se lee en el tracker | `main@a90263d`, 2026-11-13 |
| **#529** · A de #493 | el puntero `block:id` en `highlights` + `claim-against-unbuilt`/`claim-without-proof`; **A es aditivo sobre el schema** (campo opcional, `pnpm gen:zod`) y **B** es la dirección que exige bendición del operador y bump de mayor | 2026-11-13 |
| **#493** · postura del claim | decidida 2026-11-12 (A ahora, B dirección, C futura, D rechazada); la construcción vive en #529 | 2026-11-13 |
| **#507** · `release:verify` | FIX en PR #538 (rama `vibe/release-verify-processing-c35e58`): una ventana compartida con backoff, exit 0/2/1 (VERIFIED/PROCESSING/NOT VERIFIED) y fallos duros sin reintentar; pendiente de merge | PR #538, 2026-11-15 |
| **#532** · forma del roadmap | esta sección: citar el tracker en vez de replicarlo | 2026-11-13 |

Cerrados en esta ronda (2026-11-13): issue #519 (por el PR #527) y PR #521 (mergeada,
`a2e8bbc`). #517 y #518 (S503a + D29) están mergeados y su efecto vive en la tabla M12 y en la
sección de seguridad. #508 (migrate general) y #478 (docs del scaffold) se rastrean en la
sección de registro; #503 (M12) espera S503b y #520.

### Transversal — no milestone

**9 · #274** — gate de CI: superficies públicas no referencian tooling/repos que el lector
no puede abrir (inventario de testigos + gate).
**10 · #280** — i18n: ¿versión en español de la página? (D8, hreflang y el coste de
mantener dos corpus) — decisión abierta (`needs-decision`), no trabajo pendiente.

---

## Lo que este roadmap NO incluye (deliberadamente)

**Hosted path (no account, no terminal) — declared v1 non-goal.** None of §9.2's three
on-ramps reaches a visitor who has neither an account nor a terminal; the reopening trigger
lives in [SPEC §2](SPEC.md) (`#122`, closed as a non-goal).

Del análisis de identidad de esta sesión:

| Ítem | Por qué no está acá |
|---|---|
| **Portabilidad / migración de identidad** ("empieza en Facebook, termina en ResearchGate") | W3C DID ofrece primitivas pero los métodos no las soportan consistentemente — observación del análisis de identidad de esta sesión (esta tabla es su registro; no hay fuente externa en el repo). Fuera del roadmap hasta que el campo consensúe. |
| **Canales de contacto** (WhatsApp Business, punto de venta, board) | Sin taxonomía consensuada — `#563` es quien la construye. `identity.email` ya fue un parche en esa grieta (#71). |
| **La clase `aggregator` como estándar** | El campo la reconoce, ningún estándar la nombró. Seguimiento abierto fuera de este repo. |

Se agregan al roadmap **cuando el campo consensúe** — no antes. Construirlos hoy sería
retrofittear un modelo que el propio campo todavía está discutiendo.

Desde el dogfood de marca que abrió `#591` — **no** del análisis de identidad, y por eso sin
esperar a que el campo consensúe: aquí la necesidad es operativa (una marca no tiene un email,
tiene funciones), no un estándar que todavía se discute.

| Ítem | Por qué no está acá |
|---|---|
| **Buzones de rol** (`legal@`, `pagos@`, `soporte@`) | El contrato todavía no los modela. La decisión y su registro del por qué y del precio viven en [`contact-points.md`](contact-points.md); el estado lo tiene `#591`, no esta línea. |
| **Multi-entidad en un buzón** (`{type, area}`: `legal-ec@` + `legal-es@`) | Fuera de v1 **por diseño**: sirve a una compañía multi-mercado, no a la simple que el slice atiende. Forma barata de diferirlo: un campo opcional `area` en la fila, **no** un flavor nuevo (D15/#481/D33 ya zanjaron que el flavor no es la frontera de lo declarable). Reapertura: el primer workspace que declare dos entidades jurídicas en un mismo mercado — ver [`contact-points.md`](contact-points.md) §6 (`#591`). |

---

## Dependencias entre ítems

```
pasco publicado (0.2/0.3) ───┐
                             ├──► permite que 3/4/5 tengan usuarios reales
M3 refine ───────────────────┤
                             │
M4 renderers ───► M4 check ─┘
                     │
M5 web ──────────────┴──► M8 deploy playbooks
     └──► consume #103 (@id/sameAs/roles)
```

**Camino crítico:** `M3 refine` → `M4 renderers` → `M4 check`.
**Paralelizable:** `M5 web` con `M4 renderers` (tocan paquetes distintos, y `structured-data.ts`
ya expone el contrato que M5 necesita).