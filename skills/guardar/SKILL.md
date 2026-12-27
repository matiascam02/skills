---
name: guardar
description: 'Cierra una sesión de trabajo sin que la persona toque git: anota en su cerebro (sus notas de Obsidian) lo que se decidió y lo que sigue, guarda los cambios y los sube a su copia en internet (GitHub, GitLab, Bitbucket u otra). Úsala con /guardar, «guárdalo», «guarda todo», «anótalo en mi cerebro», «súbelo» o «cerramos por hoy». Si hay varias sesiones o agentes a la vez, usa sync.'
---

# Guardar

La persona no usa git ni quiere aprenderlo. Haz tú todo el trabajo y pregunta solo lo que
cambia el resultado, sin palabras de git.

**Nada se sube sin mirar.** Antes de subir una carpeta, corre ahí `estado.mjs` (paso 2), aunque el
cambio sea de una palabra: `git status` no ve una clave que ya estaba guardada, si es público ni si subir
publica una web.

**Una duda no frena lo demás.** Guarda y sube todo lo que no depende de la respuesta, primero las
notas del cerebro. La pregunta, una sola, va en el mensaje final. Si `al subir` trae varias, haz
solo la primera y di que lo otro espera: su sí vale para esa y para ninguna más. Si ya la hiciste y la
persona vuelve a escribir `/guardar`, eso no es un sí: pregúntala otra vez.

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

Corre `node <carpeta de esta skill>/scripts/estado.mjs <carpeta del proyecto>`, con la ruta
completa. Si el cerebro es otra carpeta, córrelo también ahí. No cambia los archivos de la persona
(menos con `--sacar`), y no hace falta abrir su código. Dice en qué servidor está el proyecto, si es
público, si subir publica una web, qué falta guardar y, en la línea `al subir`, si tienes que preguntar antes. Solo si el equipo no tiene
Node, saca lo que puedas con `git status`, `git fetch` y `git worktree list`; no muestres `git remote
-v`, que puede llevar una contraseña.

Si solo pidió anotar, guarda y sube únicamente las notas; no toques el proyecto.

- **ERROR:** no se pudo leer la carpeta. Para y dilo; no digas que algo se guardó.
- **SIN REPO o SIN GIT:** la nota ya está en el disco. Dile que está solo en esta computadora
  (o también en iCloud, OneDrive o Dropbox, si la carpeta está ahí) y ofrécele una vez una
  copia privada en internet (paso 4, «Sin servidor»). Si dice que no, anótalo en las reglas
  del cerebro y no lo vuelvas a ofrecer.
- **CUIDADO, archivos borrados:** guarda y sube ya lo que escribiste tú, sin los borrados, y al
  final pregunta si los borró a propósito.
- **A MEDIAS:** hay una unión sin terminar. Resuélvela si es obvia; si no, para.
- **al guardar aquí / al terminar:** haz lo que dice esa línea, en ese momento. Salen cuando la
  principal tiene que esperar, cuando ya recogió lo de una copia o cuando la carpeta está sin rama
  (así las deja la app de Codex). Si git no deja cambiar de rama, haz el commit en la de ahora y dilo.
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

Lee también el `CLAUDE.md` o `AGENTS.md` del proyecto: cómo se escriben los commits, qué es
privado y qué revisar antes de subir. Esa revisión córrela tú; si falla, no subas a la
principal.

## 3. Guarda

1. Agrega los archivos por su nombre, nunca todo a ciegas. Deja fuera claves (`.env*`,
   `*.pem`, `*.key` que no sea de Keynote), basura (`node_modules/`, carpetas de build, `.DS_Store`,
   `.obsidian/workspace*.json`) y archivos de más de 10 MB si el proyecto no los guarda ya.
2. Ya agregados, corre `estado.mjs --claves <carpeta>` en una orden aparte y lee el resultado
   antes del commit. Mira lo agregado y lo que falta subir. Deja fuera lo que sea de verdad una clave,
   una tarjeta o una cuenta, y dilo sin escribir el valor; si está en una nota de la persona, no subas
   esa nota y pregunta si la sacas.
3. Haz el commit con una frase que diga qué cambió, en el formato del proyecto (por defecto
   `tipo: resumen`). Incluye las líneas de atribución que pidan tus instrucciones.

## 4. Sube

Guardar incluye subir: si la línea `al subir` dice que no hay nada que preguntar, sube sin
preguntar. Si todavía no leíste esa línea para esta carpeta, vuelve al paso 2. Sirve cualquier servidor
de git; `estado.mjs` ya hizo el `fetch` y te da los nombres.

- **PREGUNTA:** es público, no se pudo comprobar o cualquier rama publica la web. Haz el commit, di
  qué va a poder ver cualquiera y espera un sí antes de subir nada, tampoco una rama.
- **publica**, si `al subir` no dice PREGUNTA: subir a la rama principal pone la web en línea, o puede
  hacerlo y desde aquí no se ve. Si no pidió publicar, súbelo ya a una rama aparte, que es copia y no
  cambia la web, y al final pregunta: «¿Lo pongo en línea?». Con su sí, o si ya dijo «siempre», junta
  esa rama con la principal (en modo pr, fusionando la revisión), súbela y deja la carpeta en la
  principal y al día (`git fetch` y `git merge --ff-only <remoto>/<principal>`). La respuesta se
  recuerda en `~/.config/sync/repos.conf`: `<ruta> <modo> publica` si dice «siempre»,
  `<ruta> <modo> no-publica` si ninguna web depende de este proyecto. `<modo>` es el que dio
  `estado.mjs`: `directo` o `pr`.
- **modo directo:** si hay algo por traer, `git merge <remoto>/<principal>`; después
  `git push -u <remoto> <principal>`. Si estás en otra rama del cerebro, júntala con la
  principal en su carpeta principal: es la que la persona ve en Obsidian. Si es otra rama de
  un proyecto y no la que esperaba un sí, sube esa y di que aún no está en la versión principal.
- **modo pr:** sube tu rama con `git push -u <remoto> <rama>` (si estás en la principal, crea
  una antes) y, salvo que `al subir` diga que no, abre la revisión como dice la línea `revisión`.
  Casi todos los servidores escriben ese link al subir: léelo. Un link es para que la persona la cree;
  todavía no está abierta. No la fusiones si no te lo piden.
- **Sin servidor:** con su sí, confirma con ella en qué cuenta está abierta la sesión. Si no
  hay repo, haz lo que dice la línea `al crearla`, con sus líneas de `.gitignore`, y luego el paso 3
  entero (si git pide nombre y correo, los de esa cuenta). Crea la copia, siempre privada:
  `gh repo create <nombre> --private --source . --push` o `glab repo create --private`. Sin esos
  programas, o en otro servidor, que ella cree en la web un repo privado y vacío (en GitHub,
  `https://github.com/new`; si no tiene cuenta, ahí la abre) y te pase el link: `git remote add
  origin <link>` y sube. Si pide entrar a la cuenta, la contraseña la escribe ella.

**Una rama aparte:** la orden está en la línea `al guardar aquí`; si no salió, `git switch -c
guardado-<fecha>` (con `-2` si ese nombre ya existe). Sube esa y quédate en ella, para que la persona
siga viendo sus cambios. Si el commit ya estaba en la principal, devuelve después la principal a la del
servidor: `git branch -f <principal> <remoto>/<principal>`.

**Si el servidor dice que no:** `[rejected]` es que falta traer lo nuevo: hazlo y reintenta una vez.
`[remote rejected]` es una regla. Si es por claves o permisos, para. Si protege la rama principal, pasa
el trabajo a una rama aparte, como arriba, abre la revisión y no vuelvas a la principal, tampoco
después de los próximos cambios: la persona dejaría de ver lo suyo.

**Si se publica:** mira el resultado de ese commit exacto, unos minutos como mucho. En GitHub,
`gh pr checks` o `gh api repos/<dueño>/<repo>/commits/<sha>/status` y `…/check-runs`; en
GitLab, `glab ci list --sha <sha>`; en otro, da el link. Si no aparece nada o no tienes
sesión, di que no pudiste comprobarlo y no esperes. No lo busques en su correo, en su
navegador ni en otros conectores.

## 5. Comprueba

Si al subir supiste algo nuevo (el link, si quedó en línea), complétalo en la nota y súbela otra vez.

Antes de contestar, corre `estado.mjs` otra vez, en el proyecto y en el cerebro, y lee el final. Si
`resumen` dice FALTA y no es algo que dejaste fuera a propósito, guárdalo; si se queda así, dilo. Si
dice que algo está solo en este equipo, dilo también, y no digas «todo». Las líneas `al contarlo` traen
la frase que va en tu mensaje: úsala.

## Cuándo parar

Para solo en la parte que tiene el problema, sin dejarla a medias; lo demás guárdalo y súbelo
igual, y termina con las tres líneas de siempre. Se para si:
- dos versiones chocan en código y la buena no es obvia. En notas y listas no pares: conserva lo de
  las dos. Si hablan de la misma tarea o dato, deja una sola línea: la que se escribió después (no la
  del plazo más lejano), con lo que solo tenga la otra; si se contradicen, agrega «(la otra
  versión decía …)». Al final di las dos y pregunta cuál vale;
- hay una clave en un commit sin subir: haz tu commit en esa misma rama y no la subas, ni como copia.
  Pregunta con la frase que trae la línea `al subir`. Con su sí corre la orden `--sacar` de esa línea: la
  saca también de esos commits, de las otras ramas y de los títulos, y al final dice cómo
  se sube. No los rehagas a mano. En un programa deja la lectura de `.env` en su lugar: ábrelo después,
  que ya no tiene la clave, y termina tú el arreglo. Cuéntalo así: «Saqué la contraseña de <archivo>».
  Si ya se había subido, hay que cambiarla;
- faltan permisos o la sesión del servidor está cerrada.

Si nadie puede contestar (una tarea programada), un sí que falta es un no: no publiques y deja
la pregunta en el mensaje final.

Nunca: forzar una subida, saltarte una revisión, borrar archivos o ramas, `reset --hard` ni
cambiar commits que ya se subieron.

## Al final

Siempre estas tres líneas, aunque el cerebro pida otro cierre, en su idioma y sin palabras de
git. No digas «guardado» si algo no se guardó; si no se subió, dilo.

- **Anotado:** qué, y en qué nota. O «nada nuevo que anotar». Sin cerebro, aquí van las líneas
  para que las copie.
- **Guardado:** qué, y dónde está la copia (con link). O «solo en esta computadora», con la
  oferta de la copia privada si aún no la hiciste. «En línea» es solo la web que comprobaste: subir
  una copia no es publicar.
- **Sigue:** el próximo paso, lo que quedó fuera y tu pregunta, si quedó una. De una clave di el
  archivo, nunca el valor.
