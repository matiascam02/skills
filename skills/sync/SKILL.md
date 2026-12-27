---
name: sync
description: 'Cierra el trabajo de un repo con varias sesiones o agentes a la vez (worktrees), sin que la persona toque git: anota en su cerebro (sus notas de Obsidian) lo que se decidió y lo que sigue, guarda lo pendiente de cada carpeta, lo junta con la rama principal o abre la revisión, lo sube a GitHub, GitLab, Bitbucket u otro servidor y pone al día las demás. Úsala con /sync, «sincroniza», «fusiona todo», «junta los worktrees», «guarda y sube todo» o al cerrar varias sesiones. Argumentos: una ruta o nombre, all (todos los repos), merge (también fusiona las revisiones), clean (también quita las carpetas ya fusionadas).'
---

# Sync

Como `guardar`, para quien trabaja con varios agentes a la vez, cada uno en su carpeta de
trabajo (worktree), por ejemplo con Orca.

La persona no usa git. Haz tú todo el trabajo y pregunta solo lo que cambia el resultado, sin
palabras de git.

**Nada se sube sin mirar.** Antes de subir una carpeta, corre ahí `estado.mjs` (paso 2), aunque el
cambio sea de una palabra: `git status` no ve una clave que ya estaba guardada, si es público ni si subir
publica una web.

**Una duda no frena lo demás.** Guarda y sube todo lo que no depende de la respuesta, primero las
notas del cerebro. La pregunta, una sola, va en el mensaje final. Si `al subir` trae varias, haz solo la
primera y di que lo otro espera: su sí vale para esa y para ninguna más. Si ya la hiciste y la persona vuelve
a escribir `/sync`, eso no es un sí: pregúntala otra vez.

**Argumentos**
- ninguno: el repo de esta carpeta, con todas sus carpetas de trabajo.
- una ruta o un nombre: ese repo. Un nombre se busca en lo que lista `estado.mjs --todos`
  (paso 2) y, si usa Orca, en `orca repo list`.
- `all`: los repos que lista `estado.mjs --todos`. Busca en `~/dev` y otras carpetas
  habituales, o en las que diga `~/.config/sync/roots`, una por línea.
- `merge`: fusiona también las revisiones que abriste o encontraste.
- `clean`: al final quita las carpetas de trabajo ya fusionadas (paso 7).

## 1. Anota lo que se decidió

Guardar archivos no guarda la conversación. Antes de tocar git, escribe en el cerebro
lo que esta sesión cambió y nadie sabría leyendo los archivos.

**Dónde.** El cerebro es esta carpeta si su `AGENTS.md` o `CLAUDE.md` dice que lo es, o si
tiene `.obsidian/` y es de notas, no de código. Si no, es el que nombran tus instrucciones
globales. Si no lo sabes, `estado.mjs --cerebros` (paso 2) lista las bóvedas de Obsidian de
este equipo: pregunta una vez cuál es y, con su sí, deja esta línea en `~/.claude/CLAUDE.md` y
en `~/.codex/AGENTS.md`, los que use, sin tocar lo demás: «Mi cerebro (notas de Obsidian) está
en <ruta>. Búscalo ahí antes de preguntarme y anota ahí lo que decidamos en cualquier
proyecto, con la skill guardar». Si no tiene cerebro, dale esas líneas en el mensaje final
para que las copie donde lleve sus notas.

**Qué.** Busca en la conversación:
- decisiones, con su motivo, y lo que se descartó;
- lo que cambió de estado: quedó en línea, se entregó, se paró o falló;
- quién espera qué de quién, y desde cuándo;
- el siguiente paso, con dueño y fecha si los hay;
- dónde está algo que existe en un solo sitio.

Las listas de commits, ramas, pruebas y archivos se quedan en el proyecto: en el cerebro
basta una frase y el link.

**Cómo.**
1. Lee las reglas del cerebro (`AGENTS.md` o `CLAUDE.md`). Dicen qué nota es dueña de cada
   tema y mandan sobre este paso. Una sesión puede tocar varias notas.
2. Busca antes de escribir: el proyecto, la persona y el asunto, en las notas y en la lista
   de pendientes (`Pendientes.md`, `QUEUE.md` o la que use). De una nota larga lee solo la
   parte del tema.
3. Corrige primero y agrega después: reescribe la línea que quedó vieja y cierra o cambia
   las tareas que ya se cumplieron o que dependían de lo que cambió. Relee la sección: no
   dejes dos versiones del mismo dato ni una preferencia que ya no vale.
4. Escribe de una a cinco líneas por tema, con fecha y link. Sin resúmenes de la sesión.
   Crea una nota solo si el tema no tiene ninguna.
5. Comprueba el estado antes de afirmarlo: el título de un commit no prueba que algo esté en
   línea. Si no pudiste, escribe «sin comprobar». Una idea se anota como propuesta, no como
   decisión.
6. Usa tu editor de archivos, no comandos de la terminal: en Windows dañan las tildes.

**Qué no entra nunca.** Contraseñas, claves, PIN ni números de tarjeta o de cuenta. Mensajes
copiados tal cual, solo si las reglas del cerebro lo piden. Lo privado de la persona tampoco
va a un proyecto que leen otros.

Lo que guardaste en tu propia memoria no cuenta como anotado. Si ya anotaste antes en esta
conversación, agrega solo lo nuevo. Si no hay nada, dilo y sigue. Si eres un agente
ayudante, devuelve las líneas a quien te llamó; si corres sin conversación, salta este paso.

**Guárdalo antes de tocar el proyecto.** Si el cerebro es otra carpeta, guarda y sube primero tus
notas con los pasos 2 a 4, también las que escribiste antes de que te llamaran: así no dependen de
lo que pase con el proyecto. Solo las tuyas (`git commit -m "…" -- <notas>`; una nueva, antes con
`git add`). Si una ya tenía cambios de otra sesión, entran también: dilo. Si git no deja traer lo
nuevo porque otro archivo tiene cambios sin guardar, guarda también ese y dilo; nunca `git stash`,
que los esconde. Que tu agente pida permiso para escribir en esa carpeta es normal.

## 2. Mira qué hay

Corre `node <carpeta de esta skill>/scripts/estado.mjs <ruta del repo>`, con la ruta completa.
Si el cerebro es otro repo, córrelo también ahí. No cambia los archivos de la persona (menos con
`--sacar`), y no hace falta abrir su código. Dice el servidor, si el repo es público, si subir publica una web, si tienes que preguntar antes de
subir (línea `al subir`), el modo y, por carpeta de trabajo, la rama, lo que falta guardar, cuánto
va adelante o atrás y si hay algo a medias. Al final lista lo que existe solo en este equipo. Solo si
el equipo no tiene Node, saca lo que puedas con `git worktree list --porcelain`, `git status
--porcelain=v2 --branch` y `git fetch`; no muestres `git remote -v`, que puede llevar una contraseña.

- **modo directo:** juntas las ramas aquí y subes la principal. Es el de los cerebros y los
  repos personales.
- **modo pr:** subes cada rama y abres una revisión. Se deduce de la historia del repo. Si
  la deducción está mal, agrega `<ruta> directo` o `<ruta> pr` en `~/.config/sync/repos.conf`
  y dilo.
- **ERROR:** no se pudo leer la carpeta. Para y dilo; no digas que algo se guardó.
- **AVISO de que no pudo leer el servidor:** dilo al principio del informe y no afirmes que
  todo está al día.
- **SIN REPO, SIN GIT o sin servidor:** la nota ya está en el disco. Explica que está solo en este
  equipo y ofrece una copia privada en internet. Con su sí: si no hay repo, lo que dice la línea `al
  crearla`, con sus líneas de `.gitignore`; el paso 3 entero, y `gh repo create <nombre> --private
  --source . --push`, `glab repo create --private` o, sin esos programas, un repo privado y vacío que
  ella cree en la web y cuyo link te pase (`git remote add origin <link>`).
- **al guardar aquí / al terminar:** haz lo que dice esa línea, en esa carpeta y en ese momento. Salen
  cuando la principal tiene que esperar, cuando ya recogió lo de una copia o cuando la carpeta está
  sin rama (así las deja la app de Codex). Si git no deja cambiar de rama, haz el commit en la de ahora
  y dilo.
- **CLAVE:** algo parece una contraseña, una tarjeta o una cuenta. Sigue la línea `al subir`, sin abrir
  el archivo: la clave quedaría escrita en la conversación. Esa línea trae la pregunta y dos órdenes.
  Con un sí, `--sacar` la pasa a un `.env` sin mostrarla, la saca de todo lo que falta subir y dice cómo
  sigue. Si la persona contesta que no es una clave, o que la deje ahí, `--dejar` lo recuerda y deja
  subir. No borres tú la línea: puede ser la única copia. Para una que no reconoce y la persona te señala,
  `<archivo>:<número de línea>`.
- **candado:** mientras esa pregunta espera, git no deja subir la clave desde este equipo, tampoco en otra
  rama; lo demás sí sube. No lo rodees con `--no-verify` ni lo borres: se quita solo al resolverla.
- **DOS VERSIONES / AL TRAER:** una nota se guardó con las marcas de un choque adentro, o el servidor
  cambió un archivo que aquí se quedó con una clave. Haz lo que dice esa línea.
- **DOCUMENTO:** nadie mira dentro de un PDF, un Word ni un Excel. Si por el nombre puede ser un
  contrato, una hoja de clientes o una grabación, déjalo fuera y pide un sí para ese al final; lo
  demás, como diga la línea `al subir`.
- **FUERA DE LA COPIA:** esos archivos, o lo que la persona cambió en ellos, están solo en este equipo.
  Si dice que ya no ve una clave, haz lo que dice esa línea para que vuelvan a la copia, salvo que la
  persona haya pedido dejarlos fuera; si no, dilo al final. Si responde que así está bien, pasa su línea
  de `.gitignore`, si la tiene, al principio del archivo y no se repite.
- **SIN MIRAR:** ábrelo tú antes de subirlo, por si tiene una clave.
- **CUIDADO, archivos borrados:** guarda y sube ya lo demás, sin los borrados, y al final pregunta
  si los borró a propósito.

Lee también el `CLAUDE.md` o `AGENTS.md` del repo: formato de los commits, qué revisar antes de
subir, qué es privado, qué carpetas de trabajo son fijas y qué herramienta las maneja.

## 3. Guarda lo pendiente de cada carpeta

En cada carpeta con cambios, también la principal:

1. Mira los cambios y los archivos nuevos. Agrega por nombre, nunca todo a ciegas. Deja fuera
   claves (`.env*`, `*.pem`, `*.key` que no sea de Keynote), lo que el repo marque como privado, basura
   (`node_modules/`, carpetas de build, `.DS_Store`, `.playwright-mcp/`, `.obsidian/graph.json`,
   `.obsidian/workspace*.json`) y archivos de más de 10 MB si el repo no los guarda ya.
2. Ya agregados, corre `estado.mjs --claves <carpeta>` en una orden aparte y lee el resultado
   antes del commit. Hazlo también en las carpetas sin cambios: mira lo que falta subir. Deja fuera
   lo que sea de verdad una clave, una tarjeta o una cuenta, y dilo sin escribir el valor; si está en
   una nota de la persona, no subas esa nota y pregunta si la sacas.
3. Un commit por carpeta, con una frase que describa el cambio en el formato del repo (por
   defecto `tipo: resumen`) y las líneas de atribución que pidan tus instrucciones. Una carpeta con
   `al guardar aquí` se queda en su rama nueva: si vuelves a la principal, la persona deja de ver
   sus cambios.

Que un archivo no esté en git no significa que sobre: no borres nada para dejar limpio. Si
otro agente está trabajando ahora en una carpeta (`working` en `orca worktree ps`; `idle` y tu
propia sesión no cuentan), no la toques y dilo.

## 4. Junta y sube

Sync incluye subir: si la línea `al subir` dice que no hay nada que preguntar, sube sin preguntar. Si
todavía no leíste esa línea para este repo, vuelve al paso 2. Sirve cualquier servidor de git;
`estado.mjs` ya hizo el `fetch` y te da el remoto y los nombres.
Antes de subir, corre la revisión que pida el `AGENTS.md` o `CLAUDE.md` del repo; si falla, no subas
a la principal.

- **PREGUNTA:** es público, no se pudo comprobar o cualquier rama publica la web. Haz los commits, di
  qué va a poder ver cualquiera y espera un sí antes de subir nada, tampoco una rama.
- **publica**, si `al subir` no dice PREGUNTA: subir la principal pone la web en línea, o puede hacerlo
  y desde aquí no se ve. En modo pr, eso pasa al fusionar, o ya al abrir la revisión si `al subir` lo
  dice. En modo directo, si no pidió
  publicar, **no juntes todavía**: haz como en modo pr sin abrir revisiones, sube ya cada rama, que es
  copia y no cambia la web, y al final pregunta si lo pones en línea. Con su sí, o si ya dijo
  «siempre», sigue como en modo directo, con esas ramas, y deja la carpeta principal en la principal.
  La respuesta se recuerda en `~/.config/sync/repos.conf`: `<ruta> <modo> publica` si dice «siempre»,
  `<ruta> <modo> no-publica` si ninguna web depende de este repo. `<modo>` es el que dio
  `estado.mjs`.

**Modo directo**, en la carpeta principal (si subirla pide un sí, después de tenerlo). Si está en una
copia `guardado-…`, vuelve a la principal y junta esa rama como las demás. Si tiene puesta otra, no la
cambies: usa una carpeta temporal con `git worktree add` y quítala al final. Si otro agente está
trabajando en ella, no juntes: sube cada rama aparte y di que falta juntarla.
1. Si hay algo por traer: `git merge <remoto>/<principal>`.
2. `git merge <rama>` por cada carpeta de trabajo con algo por juntar, salvo que `estado.mjs` diga
   que juntarla no cambiaría nada. Las ramas sin carpeta no se juntan: van en «Falta».
3. `git push -u <remoto> <principal>`.

**Modo pr**, por cada carpeta de trabajo con algo por juntar, salvo que `estado.mjs` diga que la
principal ya lo tiene:
1. `git push -u <remoto> <rama>`. Lee la respuesta: casi todos los servidores escriben ahí el
   link de la revisión.
2. Mira si ya hay una abierta. Si no, y salvo que `al subir` diga que no, ábrela como dice la línea
   `revisión`. Si es un link, la revisión todavía no existe: dáselo a la persona para que la cree. No
   inventes uno.
3. Fusiona solo con `merge` o si la persona ya lo pidió en esta conversación, y solo si las
   pruebas de ese commit pasaron (si el servidor no tiene, las que pida el repo, corridas aquí).
   Lee la palabra del estado, no el código de salida. Nunca te saltes una revisión obligatoria. Si
   salió `publica`, fusionar la pone en línea: dilo y pide antes un sí, salvo que ya dijera «siempre».
4. En la carpeta principal, si está limpia y en la principal: `git merge --ff-only
   <remoto>/<principal>`. Si está en una copia, sigue su línea `al terminar`, si sale.

**Si el servidor dice que no:** `[rejected]` es que falta traer lo nuevo: hazlo y reintenta
una vez. `[remote rejected]` es una regla. Si es por claves o permisos, para. Si protege la rama
principal, cambia a modo pr: `git switch -c guardado-<fecha>` (con `-2` si ese nombre ya existe) se
lleva lo que juntaste, sube esa rama, abre la revisión, devuelve la principal a la del servidor
(`git branch -f <principal> <remoto>/<principal>`) y deja la carpeta en la rama nueva, también después
de los próximos cambios: si vuelves a la principal, la persona deja de ver lo suyo.

**Si dos versiones chocan:** en notas, listas y documentación no pares: conserva lo de las dos. Si
hablan de la misma tarea o dato, deja una sola línea: la que se escribió después (no la del plazo
más lejano), con lo que solo tenga la otra; si se contradicen, agrega «(la otra versión decía …)». Al
final di las dos y pregunta cuál vale. En código, resuélvelo solo si el resultado es obvio (agregados
independientes, imports, lockfiles rehechos con su gestor). Si no, `git merge --abort`, sube cada
rama aparte para que haya copia (si `al subir` dice PREGUNTA, con un sí) y explica las dos versiones.
Al terminar, haz el commit de la unión.

Si al subir supiste algo nuevo (el link, si quedó en línea), complétalo en la nota y súbela otra vez.

## 5. Pon al día las demás carpetas

En cada carpeta limpia que no sea la principal: `git merge <principal>` (modo directo) o
`git merge <remoto>/<principal>` (modo pr, solo si su revisión ya se fusionó o no tiene
commits propios). Salta, y dilo, las que tengan una unión a medias o un agente trabajando.

## 6. Verifica

Corre otra vez `estado.mjs`, en el repo y en el cerebro, y lee el final. Lo esperado: nada sin guardar
ni sin subir salvo lo que dejaste fuera a propósito, la principal igual a la del servidor y cada carpeta
igual o adelante. Si `resumen` dice que algo está solo en este equipo, va en «Falta» y no digas «todo».
Las líneas `al contarlo` traen la frase que va en tu mensaje: úsala.

## 7. Limpia (solo con `clean`)

Quita una carpeta de trabajo solo si se cumple todo: su rama está fusionada o la principal ya
tiene su contenido, no tiene nada sin guardar ni a medias, no tiene ninguna sesión abierta,
tampoco en espera, y las reglas del repo no la nombran como fija.

Mira antes las líneas de lo que se perdería: quitar la carpeta lo borra sin avisar. Pasa a la
carpeta principal los datos, renders o documentos y las claves que falten en su `.env*`:
`estado.mjs` dice cuáles, así que no abras esos archivos; cópialas con una orden que no muestre el
valor. Si una clave tiene otro valor, copia ese archivo ahí mismo con el nombre de la rama
(`.env.local.<rama>`; comprueba que git lo ignora) y dilo. Después de copiar, corre `estado.mjs` otra
vez: quita la carpeta solo si ya no falta nada en la principal. Si no sabes qué es algo, deja la
carpeta y dilo. Usa la herramienta que la creó: `orca worktree rm --worktree
path:<ruta>` o `git worktree remove`. Nunca la carpeta principal ni las ramas. Sin `clean`, solo
lista las candidatas.

## Cuándo parar

Para solo en la parte que tiene el problema, después de deshacer la unión a medias que hayas
empezado; lo demás guárdalo y súbelo igual. Se para si un choque de código no tiene una salida
obvia, si faltan permisos, si las pruebas fallan y te pidieron fusionar, o si una carpeta está en un
estado que no reconoces.

Si hay una clave en un commit sin subir, haz tu commit en esa misma rama y no la subas, ni como
copia, ni la juntes con otra: sigue la línea `al subir`, sin abrir el archivo, porque la clave quedaría
escrita en la conversación. Con su sí corre la orden `--sacar` de esa línea en cada carpeta que la
tenga: la saca también de esos commits, de las ramas sin carpeta y de los títulos, y al final dice
cómo se sube. No los rehagas a mano. En un programa deja la lectura de `.env` en su lugar: ábrelo
después, que ya no tiene la clave, y termina tú el arreglo. Cuéntalo así: «Saqué la contraseña de
<archivo>». Si ya se había subido, hay que cambiarla.

Si tu agente no puede tocar la carpeta principal porque la sesión está aislada en un worktree, sube tu
rama y pide correr `sync` desde una sesión normal para juntarla.

Si nadie puede contestar (una tarea programada), un sí que falta es un no: no publiques, no abras
revisiones nuevas, no quites carpetas, y deja cada pregunta en el informe.

Nunca: forzar una subida, `reset --hard`, reescribir commits que ya se subieron, borrar ramas,
ni hacer commits en un repo que no es el pedido (salvo las notas del cerebro). En un repo de
otra persona, sube tu rama o abre una revisión; no fusiones en su principal.

## Al final

Tres puntos, unas 120 palabras como mucho, en su idioma y sin palabras de git. No digas que algo
está guardado si no se subió. Una sola pregunta, al final.

- **Anotado:** qué, y en qué nota. O «nada nuevo que anotar».
- **Guardado:** por repo, qué se juntó o qué revisión se abrió, con link. «En línea» es solo la web
  que comprobaste: subir una copia no es publicar.
- **Falta:** lo que necesita su decisión, lo que quedó fuera y por qué, y las ramas o cambios
  que existen solo en este equipo. De una clave di el archivo, nunca el valor.
