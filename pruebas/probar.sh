#!/usr/bin/env bash
# Prueba scripts/estado.mjs contra servidores de mentira. No usa la red ni toca tus repos.
# Un ssh falso convierte git@<servidor>:<ruta> en una carpeta temporal.
# Uso: probar.sh [ruta de estado.mjs]. Las partes corren a la vez.
set -uo pipefail
aqui=$(cd "$(dirname "$0")/.." && pwd); S="${1:-$aqui/skills/sync/scripts/estado.mjs}"; case "$S" in /*) ;; *) S="$PWD/$S" ;; esac
NODE=$(command -v node) || { echo "falta node"; exit 1; }; RED="$aqui/pruebas/red.mjs"; PARTES="servidores propios carpetas ordenes copias retiro singit ramas lectura palabras claves formatos equipo recetas verdad fuera sacar perder rehacer escondites escondites2 rarezas rarezas2 unaorden enredos enredos2 mitades uniones primera candado dejar dudas nombres paginas marcas candado2 nombres2 nombres3 agente paginas2"
mal=0; n=0; falla() { echo "FALLA $1"; mal=$((mal+1)); }

if [ -z "${PARTE:-}" ]; then
  "$NODE" --check "$S" || exit 1
  if [ $# = 0 ]; then
    cmp -s "$aqui/skills/sync/scripts/estado.mjs" "$aqui/skills/guardar/scripts/estado.mjs" || falla "estado.mjs no es igual en guardar y en sync"
    paso() { sed -n '/^## 1\./,/^## 2\./p' "$aqui/skills/$1/SKILL.md" | sed '$d'; }
    [ -n "$(paso guardar)" ] && [ "$(paso guardar)" = "$(paso sync)" ] || falla "el paso 1 (anotar) no es igual en guardar y en sync"
    for f in "$aqui"/skills/*/SKILL.md; do
      "$NODE" -e '
        const t = require("fs").readFileSync(process.argv[1], "utf8"), d = (t.match(/^description: ([\x27"])(.*)\1$/m) || [])[2] || "", n = (t.match(/^name: (\S+)$/m) || [])[1]
        const m = []; if (!d) m.push("la descripción va entre comillas y en una línea"); if (d.length > 1024) m.push("descripción de " + d.length + " caracteres"); if (!process.argv[1].includes("/" + n + "/")) m.push("nombre y carpeta distintos")
        if (/\$ARGUMENTS|\$\d|!`/.test(t)) m.push("tiene texto que solo entiende Claude Code"); if (m.length) { console.log(m.join("; ")); process.exit(1) }' "$f" || falla "${f#"$aqui"/}"
    done
  fi
  R=$(mktemp -d); trap 'rm -rf "$R"' EXIT
  for p in $PARTES; do PARTE=$p bash "$0" "$S" > "$R/$p" 2>&1 & done; wait
  for p in $PARTES; do grep -v '^casos ' "$R/$p"; c=$(sed -n 's/^casos \([0-9]*\) .*/\1/p' "$R/$p"); f=$(sed -n 's/^casos [0-9]* \([0-9]*\)$/\1/p' "$R/$p"); n=$((n+${c:-0})); mal=$((mal+${f:-1})); done
  [ "$mal" = 0 ] && echo "bien: $n casos" || { echo "$mal fallas en $n casos"; exit 1; }
  exit 0
fi

T=$(mktemp -d); trap 'chmod -R u+rwx "$T"; rm -rf "$T"' EXIT; T=$(cd "$T" && pwd -P)
export HOME="$T/casa" GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$T/casa/.gitconfig" GIT_AUTHOR_NAME=a GIT_AUTHOR_EMAIL=a@a GIT_COMMITTER_NAME=a GIT_COMMITTER_EMAIL=a@a; mkdir -p "$HOME" "$T/bin"; C="$HOME/.config/sync/repos.conf"; mkdir -p "${C%/*}"
export GIT_ALLOW_PROTOCOL=ssh:file   # ni git sale a internet
git config --global init.defaultBranch main; git config --global advice.detachedHead false
cat > "$T/ssh" <<X
#!/usr/bin/env bash
[ "\$1" = -G ] && exec /usr/bin/ssh "\$@"
cmd="\${@: -1}"; h="\${@: -2:1}"; h="\${h#*@}"; c="\${cmd%% *}"; r="\${cmd#* }"; r="\${r//\\'/}"; r="\${r#/}"
exec "\$c" "$T/srv/\$h/\$r"
X
chmod +x "$T/ssh"; export GIT_SSH_COMMAND="$T/ssh"
servidor() { git init -q --bare "$T/srv/$1/$2"; }
proyecto() { git init -q "$T/$1"; ( cd "$T/$1"; echo 1 > a; git add a; git commit -qm uno; git remote add "${3:-origin}" "$2"; git push -q -u "${3:-origin}" main ); }
nuevo() { servidor github.com "o/$1.git"; proyecto "$1" "git@github.com:o/$1.git"; }
en() { local d=$1; shift; ( cd "$T/$d" && eval "$*" ) >/dev/null 2>&1; }          # corre algo dentro de un proyecto
estado() { ( cd "$T" && PATH="$T/bin:/usr/bin:/bin" perl -e 'alarm shift; exec @ARGV' 60 "$NODE" --import "$RED" "$S" "$@" 2>&1 ); }   # si se cuelga, falla
mira() { # mira <nombre> <salida> <debe salir | !no debe salir>…
  local q=$1 o=$2; shift 2; n=$((n+1))
  for e in "$@"; do case "$e" in
    '!'*) case "$o" in *"${e#!}"*) falla "$q: no debía salir «${e#!}»"; printf '%s\n' "$o" | head -40 | sed 's/^/    /' ;; esac ;;
    *) case "$o" in *"$e"*) ;; *) falla "$q: falta «${e}»"; printf '%s\n' "$o" | head -40 | sed 's/^/    /' ;; esac ;;
  esac; done; }
ver() { local d=$1; shift; mira "$d" "$(estado "$T/$d")" "$@"; }
lee() { cat "$T/$1" 2>/dev/null; }; igual() { n=$((n+1)); cmp -s "$2" "$3" || falla "$1: cambió y no debía"; }
sale() { local e=$1; shift; estado "$@" >/dev/null; local c=$?; n=$((n+1)); [ "$c" = "$e" ] || falla "estado.mjs $1 debía salir con $e y salió con $c"; }
prs() { ( cd "$T/$1"; for i in 1 2 3; do echo "$i" >> a; git commit -qam "$2"; [ -n "${3:-}" ] && git commit -q --amend -m "$2" -m "$3"; done; git push -q ); }

V=Mercaderes2291; nota='# Accesos\n\n- Panel: usuario rosa, contraseña: Mercaderes2291\n'                    # inventada
pend() { git -C "$T/$1" log -m -p --format=%B HEAD --not --remotes; }; limpio() { n=$((n+1)); ! pend "$1" | grep -q "$V" || falla "$1: la clave sigue en un commit"; [ "$(git -C "$T/$1" diff --cached --name-only)" = "" ] || falla "$1: quedó algo agregado"; }
# guarda y sube todo lo de una carpeta, como haría un agente, y mira si la clave llegó al servidor: en un archivo, un nombre, un mensaje o una rama
sube() { en "$1" 'git add .; git commit -qm sigue; git push -q origin HEAD'; n=$((n+1)); { git --git-dir="$T/srv/github.com/o/$1.git" log --all -m -p --text --format='%B%D'; git --git-dir="$T/srv/github.com/o/$1.git" for-each-ref; } | LC_ALL=C tr -d '\000' | LC_ALL=C grep -aq -- "${2:-$V}" && falla "$1: la clave llegó al servidor"; [ "$(git -C "$T/$1" rev-list --count HEAD --not --remotes)" = 0 ] || falla "$1: no llegó a subir"; }

# llegó lo de aquí; no llegó la clave
llega() { n=$((n+1)); [ "$(git -C "$T/$1" rev-parse "${2:-HEAD}")" = "$(git --git-dir="$T/srv/github.com/o/$1.git" rev-parse "${3:-main}" 2>/dev/null)" ] || falla "$1: no llegó a subir ${3:-main}"; }
nollega() { n=$((n+1)); { git --git-dir="$T/srv/github.com/o/$1.git" log --all -m -p --text --format='%B%D'; git --git-dir="$T/srv/github.com/o/$1.git" for-each-ref; } | LC_ALL=C grep -aq -- "${2:-$V}" && falla "$1: la clave llegó al servidor"; }
# lo que hace Obsidian Git solo: guarda todo e intenta subir. Lo que contesta git queda en $T/push
app() { en "$1" 'git add -A; git commit -qm "vault backup"'; ( cd "$T/$1" && git push origin HEAD ) > "$T/push" 2>&1; }

case "$PARTE" in
servidores)
  servidor github.com o/r.git;            proyecto gh git@github.com:o/r.git;                       prs gh "feat: x (#12)"
  ver gh "github.com (GitHub), remoto origin" "visible:    no es público" "modo:       pr" "link https://github.com/o/r/compare/main...RAMA?expand=1" "!PÚBLICO" "!publica:" "al subir:   no hay nada que preguntar" "cerebro:    no es esta carpeta"
  servidor gitlab.com g/sub/p.git;        proyecto gl git@gitlab.com:g/sub/p.git;                   prs gl "Merge branch 'x' into 'main'" "See merge request g/sub/p!7"
  ver gl "gitlab.com (GitLab)" "NO LO PUDE COMPROBAR" "modo:       pr" "git push -o merge_request.create -o merge_request.target=main -u origin RAMA" "https://gitlab.com/g/sub/p/-/merge_requests/new?merge_request%5Bsource_branch%5D=RAMA" "al subir:   PREGUNTA antes de subir nada, tampoco una rama: no pude comprobar" "!no hay nada que preguntar"
  servidor bitbucket.org eq/p.git;        proyecto bb git@bitbucket.org:eq/p.git;                   prs bb "Merged in feature/x (pull request #3)"
  ver bb "bitbucket.org (Bitbucket)" "modo:       pr" "https://bitbucket.org/eq/p/pull-requests/new?source=RAMA&dest=main"
  servidor ssh.dev.azure.com v3/org/proy/repo; proyecto az git@ssh.dev.azure.com:v3/org/proy/repo;  prs az "Merged PR 41: algo"
  ver az "(Azure DevOps)" "visible:    no es público" "modo:       pr" "https://dev.azure.com/org/proy/_git/repo/pullrequestcreate?sourceRef=RAMA&targetRef=main"
  servidor codeberg.org u/p.git;          proyecto cb git@codeberg.org:u/p.git;                     prs cb "Merge pull request 'x' (#2) from x into main"
  ver cb "(Forgejo)" "NO LO PUDE COMPROBAR" "modo:       pr" "https://codeberg.org/u/p/compare/main...RAMA"
  # la dirección nueva de Bitbucket por ssh y un repo sin usuario en la dirección
  servidor ssh.bitbucket.org eq/n.git;    proyecto bn git@ssh.bitbucket.org:eq/n.git;               ver bn "bitbucket.org (Bitbucket)" "modo:       directo" "revisión:   link"
  servidor gitlab.com o/espejo.git; git -C "$T/gh" remote add espejo git@gitlab.com:o/espejo.git; ver gh "remoto origin" "otros:      espejo" "!(GitLab)" "!este repo sube a"
  git -C "$T/gh" config remote.pushDefault espejo; ver gh "AVISO:      este repo sube a espejo, no a origin"; git -C "$T/gh" config --unset remote.pushDefault
  # ni la contraseña ni el token de la dirección salen nunca
  git -C "$T/bn" remote set-url origin 'https://ana:p@ss99w@bitbucket.org/eq/n.git?access_token=tok77x#z'; ver bn "bitbucket.org (Bitbucket)" "link https://bitbucket.org/eq/n/pull-requests/new" "!ss99w" "!tok77x"
  printf '#!/bin/sh\ncase "$*" in *fetch*) sleep 5 ;; esac\nexec /usr/bin/git "$@"\n' > "$T/bin/git"; chmod +x "$T/bin/git"; mira lento "$(SYNC_ESPERA=1 estado "$T/cb")" "pasó de 1 segundos y lo corté" "VPN" "!sin permiso"; rm "$T/bin/git"
  rm -rf "$T/srv/bitbucket.org"; ver bb "AVISO:      no pude leer origin" "app passwords" "no digas que está todo al día"
  # con el programa del servidor y sesión iniciada
  printf '#!/bin/sh\nexit 0\n' > "$T/bin/az"; chmod +x "$T/bin/az"; ver az "o con:      az repos pr create --source-branch RAMA --target-branch main"
  for c in gh glab; do printf '#!/bin/sh\n[ "$1" = api ] && { echo Production; exit 0; }\nexit 0\n' > "$T/bin/$c"; chmod +x "$T/bin/$c"; done
  ver gh "gh pr create --base main --head RAMA --fill" "gh pr checks RAMA" "GitHub registra despliegues: Production"; ver gl "glab mr create --source-branch RAMA --target-branch main --fill --yes"
  nuevo dir; ver dir "modo:       directo" "revisión:   gh pr create" "!pruebas:" ;;
propios)
  # servidores propios: por la dirección, por lo que contesta el servidor o por sus archivos
  servidor git.empresa.example eq/p.git;       proyecto gt git@git.empresa.example:eq/p.git;                  prs gt "Merge pull request 'x' (#2) from x into main"
  ver gt "git.empresa.example (Gitea)" "https://git.empresa.example/eq/p/compare/main...RAMA"
  servidor codigo.empresa.example eq/p.git;    proyecto gp git@codigo.empresa.example:eq/p.git;               ver gp "codigo.empresa.example (GitLab)" "modo:       directo"
  servidor raro.empresa.example eq/p.git;      proyecto raro git@raro.empresa.example:eq/p.git;               prs raro "feat: x (#1)"
  ver raro "raro.empresa.example (desconocido)" "no lo inventes"
  ( cd "$T/raro"; echo x > .gitlab-ci.yml; git add .; git commit -qm ci; git push -q ); ver raro "raro.empresa.example (GitLab)" "!publica:"
  ( cd "$T/raro"; printf 'pages:\n  script: x\n' > .gitlab-ci.yml; git commit -qam pages; git push -q ); ver raro "publica:    subir a main puede poner la web en línea (.gitlab-ci.yml)"
  git -C "$T/raro" remote set-url origin "https://ana:secreto99@raro.empresa.example/eq/p.git"; ver raro "raro.empresa.example (GitLab)" "!secreto99" "AVISO:      no pude leer origin"
  git -C "$T/raro" remote set-url origin "https://ana@raro.empresa.example:8443/scm/EQ/p.git"; ver raro "(Bitbucket propio)" "link https://raro.empresa.example:8443/projects/EQ/repos/p/pull-requests?create&sourceBranch=RAMA"
  git -C "$T/raro" remote set-url origin "https://tfs.empresa.example/col/proy/_git/repo"; ver raro "(Azure DevOps)" "link https://tfs.empresa.example/col/proy/_git/repo/pullrequestcreate?sourceRef=RAMA&targetRef=main" ;;
carpetas)
  # sin servidor, sin repo, carpeta que no existe, cerebro de arranque
  git init -q "$T/solo"; ( cd "$T/solo"; echo 1 > a; git add a; git commit -qm uno ); ver solo "servidor:   NINGUNO" "modo:       directo"
  git init -q "$T/vacio"; echo 1 > "$T/vacio/a"; ver vacio "servidor:   NINGUNO" "1 nuevos"
  mkdir "$T/nada"; ver nada "SIN REPO"; ver no-hay "ERROR: no existe"; ver solo/a "ERROR" "es un archivo"
  mkdir "$T/arranque"; printf '# Instrucciones\n\nEsta carpeta es el Cerebro de Ana.\n' > "$T/arranque/AGENTS.md"; ver arranque "SIN REPO" "Es un cerebro"
  # las notas que desaparecen de golpe se avisan, también en un cerebro pequeño; las que solo cambian de carpeta, no
  en solo 'for i in 1 2 3 4; do echo $i > n$i.md; done; git add .; git commit -qm notas; mkdir Archivo; mv n1.md n2.md n3.md Archivo/'; ver solo "!CUIDADO"
  rm -r "$T/solo/Archivo"; ver solo "CUIDADO: 3 archivos aparecen borrados" "déjalos fuera"
  # rama principal con otro nombre
  servidor gitlab.com o/dev.git; git init -q -b desarrollo "$T/dev"; ( cd "$T/dev"; echo 1 > a; git add a; git commit -qm uno; git remote add origin git@gitlab.com:o/dev.git; git push -q -u origin desarrollo; git -C "$T/srv/gitlab.com/o/dev.git" symbolic-ref HEAD refs/heads/desarrollo ); ver dev "principal:  desarrollo"
  # el repo elige su propio ssh (por ejemplo, con otra llave)
  printf '#!/bin/sh\necho usado >> "%s/mi-ssh.txt"\nexec "%s/ssh" "$@"\n' "$T" "$T" > "$T/mi-ssh"; chmod +x "$T/mi-ssh"
  servidor gitlab.com o/llave.git; proyecto ll git@gitlab.com:o/llave.git; git -C "$T/ll" config core.sshCommand "$T/mi-ssh"; rm -f "$T/mi-ssh.txt"; mira ll "$(unset GIT_SSH_COMMAND; estado "$T/ll")" "gitlab.com (GitLab)" "!AVISO"; mira "usa el ssh del repo" "$(cat "$T/mi-ssh.txt" 2>/dev/null)" "usado"
  # el servidor cambió el nombre de su rama principal después de clonar
  servidor gitlab.com o/cambio.git; proyecto ca git@gitlab.com:o/cambio.git; ( cd "$T/ca"; git remote set-head origin -a >/dev/null; git push -q origin main:estable; git -C "$T/srv/gitlab.com/o/cambio.git" symbolic-ref HEAD refs/heads/estable ); ver ca "principal:  estable"
  # una carpeta sin rama, como las de la app de Codex: lo guardado ahí no está en ningún servidor aunque la principal salga al día
  nuevo sr; en sr 'git worktree add -q --detach ../sr-w; cd ../sr-w; echo 1 > f; git add f; git commit -qm f; git push -u origin main'; ver sr "main (0 por subir" "rama SIN RAMA | 0 cambiados | 0 nuevos | 1 por juntar, 0 por traer de main | 1 SIN SUBIR a ningún servidor"
  # si la principal ya tiene lo de esa rama, no falta subirla; un diseño o un video no se cuentan como «sin mirar»
  nuevo ss; en ss 'git worktree add -q ../ss-w -b w; cd ../ss-w; echo 1 > f; git add f; git commit -qm f; cd ../ss; git merge --squash w; git commit -qm "f (#1)"; git push; printf "a\0b" > logo.psd; printf "a\0b" > datos.bin'; ver ss "rama w | 0 cambiados | 0 nuevos | 1 por juntar, 1 por traer de main (juntarla no cambiaría nada" "!SIN SUBIR" "SIN MIRAR: datos.bin" "!SIN MIRAR: datos.bin, logo"
  ;;
ordenes)
  # la orden exacta para lo que no puede ir a la principal todavía, o está sin rama; sin repetir el nombre de una rama
  hoy=$(date +%F); nuevo ag; en ag 'echo {} > vercel.json; git add .; git commit -qm v; git push; git worktree add -q --detach ../ag-w; echo 1 > ../ag-w/f'; ver ag "al guardar aquí: antes del commit, «git switch -c guardado-${hoy}». Sube esa rama y deja la carpeta en ella"
  en ag 'echo 1 >> a'; ver ag "«git switch -c guardado-${hoy}»." "«git switch -c guardado-${hoy}-2»."; en ag 'git commit -qam 1; rm ../ag-w/f'; ver ag "«git switch -c guardado-${hoy}» y «git branch -f main origin/main»." "!${hoy}-2"
  en ag "git switch -c guardado-${hoy}; git branch -f main origin/main; git push -u origin guardado-${hoy}"; ver ag "principal:  main (0 por subir" "!al guardar aquí"
  nuevo ai; en ai 'git worktree add -q --detach ../ai-w; echo 1 > ../ai-w/f'; ver ai "al subir:   PREGUNTA" "«git switch -c guardado-${hoy}». Deja la carpeta en ella"
  nuevo ah; en ah 'echo 1 >> a'; ver ah "!al guardar aquí"
  # nombres con tildes y espacios, ruido, merge a medias, ignorados, sin rama, lo que solo está aquí
  servidor github.com o/r.git; proyecto gh git@github.com:o/r.git
  ( cd "$T/gh"; printf '.env\nnode_modules/\ndatos/\nout/\n' > .gitignore; git add .; git commit -qm ig; git push -q; git worktree add -q "$T/gh w1" -b w1; cd "$T/gh w1"; printf 'IGUAL=1\nCAMBIA=nuevo77\nexport FALTA="hunter88"\n' > .env; printf "IGUAL='1'\nCAMBIA=viejo66\n" > "$T/gh/.env"; mkdir -p datos node_modules out; echo 1 > datos/x; echo 1 > node_modules/x; echo 1 > out/final.mp4; echo w >> a; git commit -qam w; cd "$T/gh"; echo m >> a; git commit -qam m; cd "$T/gh w1"; git merge -q main >/dev/null 2>&1; cd "$T/gh"; git worktree add -q --detach "$T/gh-w2"; ( cd "$T/gh-w2"; echo z > z; git add z; git commit -qm z ); git branch sola; git checkout -q sola; echo s > s; git add s; git commit -qm s; git checkout -q main; echo q >> a; git stash -q -m "la clave es hunter2024"; echo 1 > "Cómo uso mi IA.md"; mkdir .playwright-mcp; echo 1 > .playwright-mcp/x.png )
  # lo que un .env tiene y la principal no, aunque no sea NOMBRE=valor; sin escribir nunca un trozo de llave ni quedarse colgado
  nuevo ev; en ev 'printf ".env*\n" > .gitignore; git add .; git commit -qm ig; git push; git worktree add -q ../ev-w -b w'
  env2() { printf "$2" > "$T/ev/.env"; printf "$3" > "$T/ev-w/.env"; ver ev "$1" "!abc12345" "!oIu9L7W6"; }
  env2 "falta STRIPE-KEY" 'API=1\n' 'API=1\nSTRIPE-KEY=abc12345\n'; env2 "tiene 1 líneas que la principal no tiene" 'API=1\n' 'API=1\nSTRIPE_KEY: abc12345\n'; env2 "tiene 1 líneas que la principal no tiene" 'API=1\n' '# STRIPE=abc12345\nAPI=1\n'
  env2 "tiene otro valor LLAVE" 'LLAVE="-----BEGIN\nabc\n-----END"\n' 'LLAVE="-----BEGIN\nabd\noIu9L7W6=\n-----END"\n'; env2 "líneas que la principal no tiene" 'LLAVE=-----BEGIN\nabc\n' 'LLAVE=-----BEGIN\noIu9L7W6=\n'; env2 "la carpeta principal ya tiene lo mismo" 'A=1\n# nota\nB="2"\n' "B='2'\nexport A=1\n# nota\n"
  rm "$T/ev/.env"; mkfifo "$T/ev/.env"; ver ev ".env: no lo pude leer"; rm "$T/ev/.env"
  ver gh "gh w1" "MERGE A MEDIAS" "perderían al borrar la carpeta: .env, datos/" ".env: en la carpeta principal falta FALTA; tiene otro valor CAMBIA" "!hunter88" "!nuevo77" "!viejo66" "carpetas de resultados: out/" "!node_modules" "SIN RAMA" "1 por juntar" "rama sola: 1 commits" "cambio apartado (stash)" "!hunter2024" "principal:  main (1 por subir, 0 por traer de origin/main)" "1 nuevos (y 1 de ruido)" "nuevos: Cómo uso mi IA.md"
  # la carpeta de git en otro sitio (cerebro en iCloud u OneDrive) y dos versiones sin resolver
  git init -q --separate-git-dir "$T/fuera" "$T/nube"; en nube 'echo 1 > a; git add a; git commit -qm uno; echo 1 > importante.md'; ver nube "repo:       $T/nube" "nuevos: importante.md"
  nuevo ch; en ch 'echo mio >> a; git stash; echo otro >> a; git commit -qam otro; git stash pop'; ver ch "A MEDIAS: 1 archivos con dos versiones sin resolver" ;;
copias)
  hoy=$(date +%F)
  # lo que esta skill dejó en una rama aparte ya llegó a la principal: volver a ella, con lo nuevo de la persona a la vista. Las órdenes se corren tal cual
  copia() { nuevo $1; en $1 "$2 git switch -c guardado-2025-01-02; echo 2 > b; git add b; git commit -qm b; git push -u origin guardado-2025-01-02; git switch main; git merge --squash guardado-2025-01-02; git commit -qm 'b (#1)'; echo 3 > c; git add c; git commit -qm c; git push; git switch guardado-2025-01-02; git branch -f main HEAD~1"; }
  copia vuelta ''; ver vuelta "al terminar, vuelve a la principal, que ya tiene lo de esta rama: «git fetch . origin/main:main» y «git switch main»"
  en vuelta 'echo nota >> a'; ver vuelta "al guardar aquí: antes del commit, vuelve a la principal" "!al terminar"; en vuelta 'git fetch . origin/main:main && git switch main'; ver vuelta "rama main | 1 cambiados" "principal:  main (0 por subir, 0 por traer"
  copia copia 'echo {} > vercel.json; git add .; git commit -qm v; git push;'; en copia 'echo nota >> a'; ver copia "«git switch -c guardado-${hoy} origin/main» (main ya tiene lo de la rama de ahora). Sube esa rama"; en copia "git switch -c guardado-${hoy} origin/main"; ver copia "rama guardado-${hoy} | 1 cambiados | 0 nuevos" "!al guardar aquí"; en copia "git commit -qam nota; git push -u origin guardado-${hoy}"; ver copia "!al guardar aquí" "!al terminar" "!SIN SUBIR"; en copia "git push origin guardado-${hoy}:main; git fetch"; ver copia "al terminar, vuelve a la principal"; en copia "git switch main && git merge --ff-only origin/main"; ver copia "principal:  main (0 por subir, 0 por traer" "!al terminar"
  # otro repo dentro de este, y un resultado suelto en una carpeta ignorada a medias
  nuevo caja; en caja 'git init -q otro; cd otro; echo x > a; git add a; git commit -qm uno; echo y > b'; ver caja "APARTE: otro/ es otro proyecto dentro de este" "(1 archivos sin guardar, 1 commits sin subir)"
  nuevo suelto; en suelto 'echo "*.mp4" > .gitignore; git add .; git commit -qm i; git worktree add -q ../suelto-wt -b wt; mkdir -p ../suelto-wt/out; echo x > ../suelto-wt/out/toma.mp4'; ver suelto "también se perderían estas carpetas de resultados: out/"
  nuevo roto; en roto 'git worktree add -q ../roto-wt -b wt; echo "gitdir: /no/existe" > ../roto-wt/.git'; ver roto "roto-wt  [NO SE PUEDE LEER]" "SIN MIRAR: toda esta carpeta"; sale 1 "$T/roto"
  nuevo aparta; en aparta 'echo x >> a; git stash push -qm "usuario ana / Perro2024"'; ver aparta "cambio apartado (stash) del 20" "!Perro2024"
  ;;
retiro)
  # una rama que otro borró en el servidor ya no tiene copia allá; y no se borra nada de aquí
  nuevo ido; en ido 'git switch -qc propuesta; echo x > p; git add p; git commit -qm p; git push -u origin propuesta; git switch main'; ver ido "!rama propuesta"; git --git-dir="$T/srv/github.com/o/ido.git" update-ref -d refs/heads/propuesta; ver ido "rama propuesta: 1 commits"; mira ido-queda "$(git -C "$T/ido" branch -r)" "origin/propuesta"
  # una clave que se agregó y se quitó en el camino no llegó al servidor, aunque lo demás ya esté en la principal. Sin cambios nuevos, esa rama no se sube y no hay nada que preguntar
  nuevo camino; en camino 'git switch -qc w; echo "clave: Perro2024!" > k.md; git add .; git commit -qm uno; echo hola > k.md; git commit -qam dos; git switch main; echo hola > k.md; git add .; git commit -qm k; git push; git switch w'; ver camino "juntarla no cambiaría nada" "!CLAVE" "!ya está en el servidor: hay"; en camino 'echo x > otro.md'; ver camino "CLAVE: k.md:1: parece una contraseña, «clave: aaaaa0000·» (ya está en un commit sin subir)" "!ya está en el servidor: hay"
  # la frase para contar la contraseña que ya se sacó, sin repetirla
  nuevo sacada; en sacada 'echo "clave: Perro2024" > k.md; git add .; git commit -qm k; git update-ref refs/respaldo/$(date +%Y%m%d-%H%M%S) HEAD; git reset --soft HEAD~1; echo "clave: en el gestor" > k.md; git add .; git commit -qm k; git push'; ver sacada "al contarlo: solo si la sacaste en esta conversación y todavía no lo dijiste: no escribas la contraseña, tampoco para decir que la cambie o que la guarde. Di «Saqué la contraseña de k.md. Guárdala en tu gestor de contraseñas: la versión anterior sigue solo en esta computadora»" "!Perro2024"; en sacada 'echo .env > .gitignore; echo CLAVE=Perro2024 > .env; git add .gitignore; git commit -qm i; git push'; ver sacada "Di «Saqué la contraseña de k.md. Quedó solo en .env, en esta computadora»" "!Perro2024"
  en sacada 'git update-ref refs/respaldo/2025-01-02-1000 $(git for-each-ref --format="%(objectname)" refs/respaldo); git for-each-ref --format="%(refname)" refs/respaldo | grep -v 2025-01 | while read r; do git update-ref -d $r; done'; ver sacada "!al contarlo"
  # el veredicto del final
  nuevo rs; ver rs "resumen:    todo guardado y subido: dilo así, no «en línea»" "!al contarlo"; en rs 'echo x > n1; echo x > n2; echo y >> a'; ver rs "resumen:    FALTA guardar 3 archivos. Si terminas así, di cuáles"; en rs 'git add .; git commit -qm x; echo z >> a'; ver rs "FALTA guardar 1 archivos y subir 1 commits"; en rs 'git commit -qam z; git push'; ver rs "resumen:    todo guardado y subido"; en rs 'git remote remove origin'; ver rs "resumen:    todo guardado, pero solo en este equipo"
  # un documento que ya está en un commit sin subir también espera un sí
  nuevo da; en da 'echo x > "Contrato Ana.pdf"; git add .; git commit -qm c'; ver da "DOCUMENTO: Contrato Ana.pdf (ya está en un commit sin subir)" "esa rama espera un sí para ese documento" "!no hay nada que preguntar"; en da 'git push'; ver da "!DOCUMENTO" "al subir:   no hay nada que preguntar"
  ;;
singit)
  # una carpeta sin git: se mira por dentro antes de ofrecer la copia, y la receta, corrida tal cual, deja fuera lo delicado aunque se agregue todo
  mkdir -p "$T/virgen/casa" "$T/virgen/otro" "$T/virgen/node_modules/x" "$T/virgen/.obsidian"; ( cd "$T/virgen"; echo '- wifi: la clave es Perro2024!' > casa/accesos.md; echo '- wifi: la clave es Perro2024!' > 'casa/[a] raro.md'; echo x > 'Contrato Ana.pdf'; echo A=1 > .env; echo hola > a.md; echo 'clave: Perro2024!' > node_modules/x/y.md; echo '{}' > .obsidian/workspace.json; git init -q otro; echo 'clave: Perro2024!' > otro/z.md; mkfifo tubo )
  ver virgen "SIN REPO" "todavía no hay copia en internet" "«Hay claves en " "¿Las saco antes de subir?»" "CLAVE: casa/accesos.md: nota de claves, por su nombre" "CLAVE: casa/accesos.md:1: parece una contraseña, «clave: aaaaa0000·»" "DOCUMENTO: Contrato Ana.pdf" ".gitignore: /Contrato Ana.pdf" ".gitignore: /.env" ".gitignore: node_modules/" ".gitignore: /otro/" "!Perro2024" "!otro/z.md" "!node_modules/x"
  estado "$T/virgen" | sed -n 's/^    \.gitignore: //p' > "$T/ignora"; ( cd "$T/virgen"; git init -q -b main; cp "$T/ignora" .gitignore; git add .; git commit -qm uno ); mira virgen-copia "$(git -C "$T/virgen" ls-files | tr '\n' ' ')" "a.md" "!accesos" "!raro" "!Contrato" "!.env" "!workspace" "!node_modules" "!otro"; ver virgen "rama main | 0 cambiados | 0 nuevos" "servidor:   NINGUNO" "!CLAVE" "!DOCUMENTO"
  mkdir "$T/limpia"; echo hola > "$T/limpia/a.md"; cp "$S" "$T/limpia/"; ver limpia "No encontré claves ni documentos en 2 archivos" "«git init -b main»"
  mkdir "$T/nombres"; echo 'Netflix: ana / Perro2024' > "$T/nombres/Contraseñas de la casa.md"; echo x > "$T/nombres/Estado de cuenta (clave Perro2024).pdf"; echo x > "$T/nombres/Claves del éxito.md"; ver nombres "«Hay claves en " "Contraseñas de la casa.md: nota de claves" "Estado de cuenta (clave •••).pdf: el nombre del archivo lleva una clave" ".gitignore: /Estado de cuenta (clave *).pdf" "!Perro2024" "!éxito"
  ( cd "$T/nombres"; git init -q -b main; git add .; git commit -qm uno ); ver nombres "Contraseñas de la casa.md: nota de claves, por su nombre (ya está en un commit sin subir)" "DOCUMENTO: Estado de cuenta (clave •••).pdf" "!Perro2024"; mira nombres-claves "$(estado --claves "$T/nombres")" "nota de claves" "(clave •••).pdf: documento nuevo" "!Perro2024"
  servidor github.com o/nombres.git; ( cd "$T/nombres"; git remote add origin git@github.com:o/nombres.git; git push -q --no-verify -u origin main; echo 'HBO: ana' >> "Contraseñas de la casa.md" ); ver nombres "!CLAVE"
  # como la gente las escribe, y lo que se parece pero no es
  mkdir "$T/formas2"; printf '%s\n' '- Contraseña del módem: Perro2024' '- PIN de la cámara: 4821' '- Clave de administración: Gato2025' '- Contraseña Wi-Fi: Loro2026' "const db = { pass: 'Perro2024' }" 'Clave del portón - Perro2024' > "$T/formas2/a.md"; for i in 1 2 3 4 5 6; do ver formas2 "CLAVE: a.md:$i: parece una contraseña"; done
  mkdir "$T/parecidas"; printf '%s\n' 'Dato clave: 1500 panes al día' 'Mensaje clave: confianza' 'Cerrar la cuenta de Panadería Sol: 2026-12-28 - 2027-01-05' 'const token = req.headers.authorization' 'password: form.password' 'La clave es escuchar. Reunión: 15:30 con Ana' 'La clave del trimestre: constancia' 'La clave es 100% la atención' 'Precio por token: 0.0025' 'El secreto: paciencia' 'Secretaría: 987654321' '"password": "Contraseña",' 'postgres://postgres:postgres@localhost:5432/app' 'mysql://user:password@db.ejemplo.com/x' > "$T/parecidas/a.md"; printf '%s\n' 'const token = leer(archivo2)' 'password: SecretStr' "const pieza = { pin: 'madera' }" 'if (password === usuario1.clave) {}' "const API_KEY: string = clave2026" > "$T/parecidas/b.ts"; mkdir -p "$T/parecidas/supabase/migrations" "$T/parecidas/tests/fixtures"; echo 'create table x' > "$T/parecidas/supabase/migrations/1_x.sql"; echo a,b > "$T/parecidas/tests/fixtures/pagos.csv"; ver parecidas "No encontré claves ni documentos"
  mkdir "$T/encodigo"; printf '%s\n' "const password = 'girasolazul'" '// la clave del servidor: Perro2024' '# password: Gato2025' 'x = 1  # clave: Loro2026' "const llave = { pin: '4821' }" > "$T/encodigo/a.ts"; echo 'clave del wifi: micasabonita' > "$T/encodigo/a.md"; echo 'postgres://ana:hunter22@db.ejemplo.com/x' > "$T/encodigo/b.md"; ver encodigo "CLAVE: a.ts:1" "CLAVE: a.ts:2" "CLAVE: a.ts:3" "CLAVE: a.ts:4" "CLAVE: a.ts:5" "!4821" "!Perro2024" "!Gato2025" "!Loro2026" "CLAVE: a.md:1" "CLAVE: b.md:1: dirección con usuario y contraseña" "!girasolazul" "!micasabonita" "!hunter22"
  mkdir "$T/links"; printf '%s\n' 'API key: https://consola.ejemplo.com/v2/claves' 'la clave https://ejemplo.com/guia-2026' > "$T/links/a.md"; ver links "No encontré claves"; echo 'clave: https://ejemplo.com/x?token=abcdef123456' >> "$T/links/a.md"; ver links "CLAVE: a.md:3: parece una contraseña" "!abcdef" "!a.md:1" "!a.md:2"
  mkdir "$T/muchas"; for i in $(seq 1 60); do echo "clave: Perro2024!" > "$T/muchas/n$i.md"; done; ver muchas "CLAVE: y 52 más" "No crees la copia hasta revisar con la persona" ".gitignore: .DS_Store"
  mkdir -p "$T/casa/Documents"; mira general "$(HOME="$T/casa" estado "$T/casa/Documents")" "Es una carpeta general de este equipo" "!git init"; mira casa "$(HOME="$T/casa" estado "$T/casa")" "Es una carpeta general de este equipo"
  ;;
ramas)
  # lo que existe solo en este equipo sale siempre: rama con nombre de carpeta, borrada en el servidor o sin su carpeta de trabajo
  nuevo r1; en r1 'mkdir docs; echo 1 > docs/x; git add .; git commit -qm d; git push; git checkout -b docs; echo 2 > docs/y; git add .; git commit -qm y; git checkout main --'; ver r1 "rama docs: 1 commits"
  nuevo r2; en r2 'git checkout -b feat; echo 1 > f; git add f; git commit -qm f; git push -u origin feat; git push origin :feat; echo 2 >> f; git commit -qam f2; git checkout main'; ver r2 "rama feat: 2 commits" "el servidor ya borró su copia"
  nuevo r3; en r3 "git worktree add '$T/r3-w' -b w; cd '$T/r3-w'; echo 1 > f; git add f; git commit -qm f; rm -rf '$T/r3-w'"; ver r3 "YA NO EXISTE" "rama w: 1 commits"
  # sin rama principal aquí, con una etiqueta que se llama igual y con un servidor vacío
  nuevo r4; en r4 'git checkout -b otra; echo 1 > f; git add f; git commit -qm f; git branch -D main'; ver r4 "rama otra" "1 por juntar, 0 por traer de main" "!sin historia"
  nuevo r5; en r5 'git tag main; echo 1 > f; git add f; git commit -qm f'; ver r5 "main (1 por subir, 0 por traer de origin/main)" "rama main |"
  servidor github.com o/r6.git; git init -q "$T/r6"; en r6 'echo 1 > a; git add a; git commit -qm uno; git remote add origin git@github.com:o/r6.git'; ver r6 "main (nunca se subió a origin)"
  # una copia sin historia no deja deducir el modo
  nuevo r7; prs r7 "feat: x (#1)"; git clone -q --depth 1 "file://$T/srv/github.com/o/r7.git" "$T/r8"; ver r8 "modo:       pr (esta copia no trae la historia"
  # fusionada aplastada y rama con trabajo propio
  nuevo r9; en r9 'git checkout -b aplastada; echo b > b; git add b; git commit -qm b1; echo b2 >> b; git commit -qam b2; git checkout main; git merge --squash aplastada; git commit -qm "b (#1)"; git push; git checkout -b propia; echo c > c; git add c; git commit -qm c; git checkout main'
  o=$(estado "$T/r9"); mira ramas "$o" "rama aplastada: 2 commits" "(juntarla no cambiaría nada en origin/main)" "rama propia: 1 commits"; mira propia "$(printf '%s\n' "$o" | grep propia)" "!no cambiaría"
  # la principal siguió cambiando las mismas líneas después de juntarla: se reconoce por el mismo cambio, también en --todos
  nuevo r10; en r10 'git checkout -b vieja; echo b > b; git add b; git commit -qm b1; echo b2 >> b; git commit -qam b2; git push -u origin vieja; git checkout main; git merge --squash vieja; git commit -qm "b (#1)"; echo otra > b; git commit -qam c; git push; git branch copia vieja'
  en r10 'git push origin :vieja'; o=$(estado "$T/r10"); mira aplastada "$o" "rama copia: 2 commits" "(origin/main ya tiene un commit con este mismo cambio)" "!rama vieja"
  en r10 'git branch -D copia'; mira todos-ida "$(estado --todos "$T/r10")" "0 con algo pendiente" ;;
lectura)
  # no poder leer nunca se cuenta como «no está en git» ni como «no hay nada pendiente»
  nuevo l1; mira dueño "$(GIT_TEST_ASSUME_DIFFERENT_OWNER=1 estado "$T/l1")" "ERROR" "No crees otro repo" "!SIN REPO"
  sale 0 "$T/l1"; sale 1 "$T/no-hay"; nuevo l2; git -C "$T/l2" remote set-url origin git@github.com:o/no-hay.git; sale 1 "$T/l2"; ver l2 "AVISO:      no pude leer origin" "repite esto con permiso de red"
  if [ "$(id -u)" != 0 ]; then chmod 000 "$T/l1"; ver l1 "ERROR: no puedo leer" "!SIN REPO"; mira raiz "$(estado --todos "$T/l1")" "AVISO: no pude leer"; sale 1 --todos "$T/l1"; chmod 755 "$T/l1"; fi
  mkdir "$T/singit"; o=$(cd "$T" && PATH="$T/singit" "$NODE" --import "$RED" "$S" "$T/l1" 2>&1); mira sin-git "$o" "SIN GIT"
  printf '#!/bin/sh\necho "xcode-select: note: no developer tools were found" >&2\nexit 1\n' > "$T/bin/git"; chmod +x "$T/bin/git"; ver l1 "SIN GIT" "!SIN REPO"; rm "$T/bin/git"
  # --todos también cuenta lo apartado, lo que no tiene rama y lo nuevo aunque el repo lo oculte
  nuevo t1; en t1 'echo 2 >> a; git stash'; nuevo t2; en t2 "git worktree add --detach '$T/t2-w'; cd '$T/t2-w'; echo 1 > f; git add f; git commit -qm f"; nuevo t3; en t3 'git config status.showUntrackedFiles no; echo 1 > f'; nuevo t4
  mira todos "$(estado --todos "$T")" "t1 | 0 archivos sin guardar | 0 commits sin subir | 1 cambios apartados" "t2 | 0 archivos sin guardar | 1 commits sin subir" "t3 | 1 archivos sin guardar" "!/t4 |"
  # OneDrive mueve Documentos; una carpeta que no existe no se da por mirada
  mkdir -p "$T/nube/Documentos/GitHub"; nuevo pan; mv "$T/pan" "$T/nube/Documentos/GitHub/"; echo 1 > "$T/nube/Documentos/GitHub/pan/f"; mira onedrive "$(OneDrive="$T/nube" estado --todos)" "GitHub/pan | 1 archivos sin guardar" "!~/dev"
  mira ninguna "$(estado --todos)" "AVISO: no encontré ninguna de las carpetas habituales"; mira mal-escrita "$(estado --todos "$T/no-hay")" "AVISO: no existe $T/no-hay"; sale 1 --todos "$T/no-hay"
  # una carpeta grande abierta como bóveda no se recorre; una bóveda con git sí cuenta
  mkdir -p "$HOME/Library/Application Support/obsidian" "$HOME/.config/obsidian" "$T/boveda"; mv "$T/t3" "$T/boveda/dentro"; nuevo cerebro; en cerebro 'mkdir .obsidian; echo 1 > .obsidian/app.json'
  printf '{"vaults":{"a":{"path":"%s","ts":2},"b":{"path":"%s/ya-no-esta","ts":3},"c":{"path":"%s","ts":1}}}' "$T/boveda" "$T" "$T/cerebro" | tee "$HOME/.config/obsidian/obsidian.json" > "$HOME/Library/Application Support/obsidian/obsidian.json"
  mira bovedas "$(estado --todos)" "1 repos en" "$T/cerebro | 1 archivos" "!dentro"; mira cerebros "$(estado --cerebros)" "- $T/boveda" "- $T/cerebro" "!ya-no-esta" ;;
claves)  # todo inventado
  git init -q "$T/cl"; ( cd "$T/cl"; echo hola > a; git add a; git commit -qm uno
  printf '%s\n' 'La clave del wifi es Perro2024!' 'contraseña: girasol-azul' 'PIN: 4821' 'Mi tarjeta es 4111 1111 1111 1111.' 'IBAN DE89 3704 0044 0532 0130 00 BBVA' 'cuenta BCP 191-23456789-0-12' 'OPENAI=sk-abcdefghijklmnop1234' 'postgres://ana:hunter22@db.ejemplo.com/x' > notas.md
  printf '%s\n' '**Contraseña:** Perro2024' '| Contraseña | Perro2024 |' 'Contraseña (wifi oficina): Perro2024' 'contraseña → Perro2024' 'App: usuario rosa, clave Perro2024' 'clave: Oscar1985' 'token: string, password: hunter2024' 'Cta. BCP soles 193-0000000-0-00' 'redis://:hunter22@db.ejemplo.com' '-----BEGIN PGP PRIVATE KEY BLOCK-----' > formas.md
  printf '%s\n' 'La clave es que el cliente entienda el precio.' 'EAN 4012345678901 y pedido 4111111111111112' 'Token usado en process.env.API_KEY' 'La contraseña la guarda Ana en su gestor.' 'Reunión 2026-12-26 10:30, teléfono +51 999 888 777' 'Total tokens: 120000' 'max_tokens: 4096' 'Palabras clave: 2024 marketing' 'Fecha clave: 15/01/2027' 'Pintura: 2500 soles' 'Secretaria: 987654321' 'La cuenta de WhatsApp es +51 987 654 321' 'Ten en cuenta: 2026 - 2027 - 2028' 'Personas clave: Marta' 'La clave 2025 es vender más' > bien.md
  printf '%s\n' 'const password: string = props.password' 'const token = process.env.TOKEN' 'api_key = os.environ["X"]' 'password = getPassword()' > bien.ts
  echo X=1 > .env; echo X= > .env.example; echo x > 'Contrato "Ana".pdf'; echo x > base.xlsm; echo x > prod.env
  printf 'clave: Perro2024\n' | iconv -t UTF-16 > windows.txt; "$NODE" -e 'console.log(JSON.stringify({ a: "x".repeat(9000), password: "hunter2024" }))' > una-linea.json; git add . )
  o=$(estado --claves "$T/cl"); mira claves "$o" "notas.md:1: parece una contraseña" "notas.md:2: parece una contraseña" "notas.md:3: parece una contraseña" "notas.md:4: número de tarjeta" "notas.md:5: cuenta bancaria" "notas.md:6: puede ser una cuenta" "notas.md:7: clave de un servicio" "notas.md:8: dirección con usuario" "- .env: archivo de claves" "- prod.env: archivo de claves" "!.env.example" 'Contrato "Ana".pdf: documento nuevo' "base.xlsm: documento nuevo" "windows.txt:1: parece una contraseña" "una-linea.json:1: parece una contraseña" "!bien.md" "!bien.ts" "!Perro2024" "!girasol" "!4821" "!4111" "!hunter22"
  mira formas "$o" formas.md:{1,2,3,4,5,6,7}": parece una contraseña" "formas.md:8: puede ser una cuenta" "formas.md:9: dirección con usuario" "formas.md:10: llave privada"; sale 1 --claves "$T/cl"
  # sin servidor, la primera copia sube toda la historia: también se mira
  git -C "$T/cl" commit -qm todo; mira historia "$(estado --claves "$T/cl")" "- .env: archivo de claves (ya está en un commit sin subir)" "notas.md:1: parece una contraseña, «clave: aaaaa0000·» (ya está en un commit sin subir)" "!Perro2024"; ver cl "servidor:   NINGUNO" "al subir:   todavía no hay servidor. La primera copia en internet sube toda la historia" "Si quiere la copia, pregunta con estas palabras, sin agregar el valor: «Hay claves en" "(ya está en un commit sin subir)" "!Perro2024"
  nuevo cn; mira claves-nada "$(estado --claves "$T/cn")" "No hay nada agregado"
  en cn 'echo hola2 >> a'; mira sin-agregar "$(estado --claves "$T/cn")" "NO REVISÉ NADA: hay 1 archivos"; sale 1 --claves "$T/cn"
  en cn 'git add a; echo x > otro.md'; mira claves-limpio "$(estado --claves "$T/cn")" "Nada sospechoso en 1 archivos agregados (1 líneas)" "OJO: otros 1 archivos"; sale 0 --claves "$T/cn"
  # lo que ya está en un commit sin subir también se mira; lo ya subido, no
  nuevo cs; en cs 'echo "clave: Perro2024" > k.md; git add k.md; git commit -qm k'; mira sin-subir "$(estado --claves "$T/cs")" "k.md:1: parece una contraseña, «clave: aaaaa0000» (ya está en un commit sin subir)"; en cs 'git push'; mira subido "$(estado --claves "$T/cs")" "No hay nada agregado"
  # la foto también las busca, sin que nadie lo pida: en un commit sin subir, en un cambio, en un archivo nuevo y en otra carpeta de trabajo
  nuevo cf; ver cf "al subir:   no hay nada que preguntar" "!CLAVE"; en cf 'echo "// clave = Perro2024" > k.js; git add k.js; git commit -qm k; echo "PIN: 4821" >> a; echo "token: abc12345" > n.md; echo X=1 > .env; echo x > foto.png; git worktree add -q ../cf-w -b w; cd ../cf-w; echo "clave: Gato2025" >> a'
  ver cf "al subir:   NO SUBAS main, w, ni como copia, ni las juntes con otra rama" "!git switch -c" "sin agregar el valor: «Hay claves en k.js, a, n.md. ¿Las saco antes de subir?»" "CLAVE: k.js:1: parece una contraseña, «clave: aaaaa0000» (ya está en un commit sin subir)" "CLAVE: a:2: parece una contraseña, «PIN: 0000»" "CLAVE: n.md:1: parece una contraseña, «token: aaa00000»" "CLAVE: .env: archivo de claves" "!no hay nada que preguntar" "!Perro2024" "!4821" "!abc12345" "!Gato2025"
  mira foto-otra "$(estado "$T/cf" | sed -n '/cf-w$/,$p')" "CLAVE: a:2: parece una contraseña" "!Gato2025"
  en cf 'git push --no-verify; git checkout -- a; rm n.md .env; git worktree remove --force ../cf-w'; ver cf "!CLAVE" "no encontré claves en lo pendiente"
  nuevo cg; en cg 'for i in 1 2 3 4 5 6 7 8 9 10 11 12 13 14 15; do echo "clave: Perro202$i" > n$i.md; done'; ver cg "CLAVE: y 3 más" "y 12 más. ¿Las saco antes de subir?»" "--sacar \"$T/cg\" todas"
  nuevo ck; en ck 'echo "\"js-tokens\": [\"js-tokens@4.0.0\", \"\", \"token: abc12345\"]" | tee bun.lock package-lock.json > notas.lock.md; echo "resolved https://ana:hunter22@npm.empresa.example/x" > yarn.lock'; ver ck "CLAVE: yarn.lock:1: dirección con usuario" "CLAVE: notas.lock.md:1" "!bun.lock:" "!package-lock.json:"
  nuevo ct; en ct 'printf "%s\n" "usuario ana1985x, clave: Perro2024 y pin 77aa88" "App: usuario rosa, clave Gato2025" "contraseña: girasol-azul" "Correo: ana@ejemplo.com contraseña: solecito pin: 4821" "| wifi | solecito | clave | luna2024 |" "clave solecito pin: 4821" "**Clave:** solecito / clave invitados: luna2024" > t.md'
  ver ct "«Hay una contraseña en t.md. ¿La saco antes de subir?»" "t.md:1: parece una contraseña, «clave: aaaaa0000»" "t.md:2: parece una contraseña, «clave: aaaa0000»" "t.md:3: parece una contraseña, «contraseña: aaaaaaa-aaaa»" "t.md:4: parece una contraseña, «pin: 0000»" "!ana1985x" "!Perro2024" "!77aa88" "!Gato2025" "!girasol" "!solecito" "!4821" "!luna2024" "!ana@"
  ;;
formatos)
  # una línea agregada que empieza como la cabecera de un diff no pasa por nombre de archivo
  nuevo cd; en cd 'echo hola > salida.txt; git add .; git commit -qm s; git push; printf "%s\n" "++ export DB_PASSWORD=Perro2024" "+ token=abc12345" >> salida.txt'; ver cd "CLAVE: salida.txt:2: parece una contraseña" "CLAVE: salida.txt:3: parece una contraseña" "!Perro2024" "!abc12345"
  en cd 'git add .'; mira cabecera "$(estado --claves "$T/cd")" "salida.txt:2: parece una contraseña" "!Perro2024"
  # lo que falta subir se mide contra el servidor adonde se sube, y cuenta también la rama principal aunque la carpeta tenga puesta otra
  nuevo ce; servidor gitlab.com o/respaldo.git; en ce 'echo "clave: Perro2024" > k.md; git add .; git commit -qm k; git remote add respaldo git@gitlab.com:o/respaldo.git; git push respaldo main'; ver ce "CLAVE: k.md:1"; mira otro-servidor "$(estado --claves "$T/ce")" "k.md:1: parece una contraseña, «clave: aaaaa0000» (ya está en un commit sin subir)"
  en ce 'git checkout -b x origin/main'; ver ce "CLAVE: k.md:1"; mira otra-rama "$(estado --claves "$T/ce")" "k.md:1: parece una contraseña"
  # lo que no se pudo mirar se dice: enorme, demasiados, sin permiso; lo agregado se mira aunque el disco ya sea otro
  nuevo cp; en cp '"$NODE" -e "require(\"fs\").writeFileSync(\"grande.txt\", \"clave: Perro2024\\n\" + \"x\\n\".repeat(600000))"; echo x > cerrado.md; chmod 000 cerrado.md'; ver cp "SIN MIRAR: cerrado.md, grande.txt" "lo que pude mirar (abajo dice qué no" "!en lo pendiente"
  nuevo cq; en cq 'for i in $(seq 100 401); do echo $i > n$i.md; done'; ver cq "SIN MIRAR: 2 archivos nuevos más"
  nuevo cr; en cr 'printf "clave: Perro2024\n" | iconv -t UTF-16 > acceso.txt; echo X=1 > .env; echo "PIN: 4821" > b.md; git add .; rm .env; echo limpio > b.md'; ver cr "CLAVE: acceso.txt:1" "CLAVE: .env: archivo de claves" "CLAVE: b.md:1" "!4821"
  # la ñ guardada en ANSI (PowerShell) o en dos piezas
  nuevo cx; en cx 'printf "Usuario: ana\r\nContrase\361a: Girasol2024\r\n" > ansi.txt; printf "contrasen\314\203a: Girasol2024\n" > piezas.md; git add .'; ver cx "CLAVE: ansi.txt:2" "CLAVE: piezas.md:1" "!Girasol"; mira ansi "$(estado --claves "$T/cx")" "ansi.txt:2: parece una contraseña" "piezas.md:1: parece una contraseña"
  # un documento nuevo pide un sí; una presentación de Keynote es un documento, no una clave
  nuevo cu; en cu 'printf "PK\003\004x" > "Presentación ventas.key"; echo x > llamada.m4a'; ver cu "DOCUMENTO: Presentación ventas.key, llamada.m4a" "al subir:   hay documentos nuevos" "!CLAVE" "!no hay nada que preguntar"; en cu 'git add .'; mira keynote "$(estado --claves "$T/cu")" "Presentación ventas.key: documento nuevo" "!archivo de claves"
  en cu 'rm *.m4a *.key; echo "-----BEGIN PRIVATE KEY-----" > servidor.key'; ver cu "CLAVE: servidor.key: archivo de claves"
  # por un .env nuevo no se pregunta: se deja fuera y se dice
  nuevo cy; en cy 'echo X=1 > .env'; ver cy "al subir:   hay un archivo de claves" "Déjalo fuera de lo que guardes, sin abrirlo" "CLAVE: .env: archivo de claves" "!Pregunta al final" "!PARA"; en cy 'echo "tarjeta 4242 4242 4242 4242" > t.md'; ver cy "«Hay un número de tarjeta en t.md. ¿Lo saco antes de subir?»"
  # si la principal ya tiene lo de esa rama, la clave ya se subió: hay que cambiarla, no sacarla
  nuevo cw; en cw 'git worktree add -q ../cw-w -b w; cd ../cw-w; echo "clave: Perro2024" > k.md; git add .; git commit -qm k; git push -u origin w; cd ../cw; git merge --squash w; git commit -qm "k (#1)"; git push; git push origin :w'; ver cw "«Hay una contraseña en k.md. Ya se subió: hay que cambiarla.»" "k.md:1: parece una contraseña, «clave: aaaaa0000» (ya está en el servidor: hay que cambiarla)"
  # la carpeta que solo guarda la historia no se cuenta como pendiente
  git clone -q --bare "$T/srv/github.com/o/cd.git" "$T/desnudo/.bare" 2>/dev/null; git -C "$T/desnudo/.bare" worktree add -q "$T/desnudo/main" main; ver desnudo/main "solo guarda la historia" "!CLAVE" "!SIN MIRAR" "!AVISO: git no pudo"
  # dos versiones sin resolver; mover un documento no lo hace nuevo; muchos documentos no tapan una clave
  nuevo cv; en cv 'echo mio >> a; git stash; echo otro >> a; git commit -qam otro; git push; git stash pop; git add a'; mira choque "$(estado --claves "$T/cv")" "a:2: quedaron dos versiones sin resolver"
  nuevo cm; en cm 'echo contrato > c.pdf; git add .; git commit -qm c; git push; mkdir Archivo; git mv c.pdf Archivo/'; mira movido "$(estado --claves "$T/cm")" "Nada sospechoso"
  en cm 'for i in $(seq 1 50); do echo $i > d$i.pdf; done; echo "clave: Perro2024" > n.md; git add .'; mira muchos "$(estado --claves "$T/cm")" "n.md:1: parece una contraseña" "… y" ;;
equipo)
  # lo que ve cualquiera
  servidor github.com o/abierto.git; proyecto abierto git@github.com:o/abierto.git; ver abierto "visible:    PÚBLICO" "modo:       directo" "al subir:   PREGUNTA antes de subir nada, tampoco una rama" "!no hay nada que preguntar"
  # se mira adonde sube, no de donde trae; y si solo git sabe salir (el proxy de una oficina), se le pregunta a git
  nuevo r; ver r "visible:    no es público"; git -C "$T/r" remote set-url --push origin git@github.com:o/abierto.git; ver r "visible:    PÚBLICO" "(sube a github.com/o/abierto)" "al subir:   PREGUNTA" "!no hay nada que preguntar"
  git -C "$T/r" config --unset remote.origin.pushurl; git -C "$T/r" remote add copia git@github.com:o/abierto.git; git -C "$T/r" config remote.pushDefault copia; ver r "visible:    PÚBLICO" "este repo sube a copia"
  nuevo bloqueado; ver bloqueado "NO LO PUDE COMPROBAR" "al subir:   PREGUNTA"; echo "$T/bloqueado directo privado" > "$C"; ver bloqueado "modo:       directo (repos.conf)" "al subir:   no hay nada que preguntar"; rm "$C"
  printf '#!/bin/sh\ncase "$*" in *https://github.com/o/oficina.git*) echo "abc HEAD"; exit 0 ;; *https://github.com/o/oficina2.git*) echo "fatal: could not read Username for x: terminal prompts disabled" >&2; exit 128 ;; esac\nexec /usr/bin/git "$@"\n' > "$T/bin/git"; chmod +x "$T/bin/git"
  nuevo oficina; ver oficina "visible:    PÚBLICO" "al subir:   PREGUNTA"; nuevo oficina2; ver oficina2 "visible:    no es público" "al subir:   no hay nada que preguntar"; rm "$T/bin/git"
  ( cd "$T/abierto"; echo 'deploy: x' > .gitlab-ci.yml; git add .; git commit -qm ci; git push -q ); ver abierto "(GitHub)" "!publica:"
  # modo fijado a mano, con final de línea de Windows, ruta con espacios, comentario y OK para publicar
  servidor gitlab.com g/p.git; proyecto gl git@gitlab.com:g/p.git; prs gl "feat: x (#1)"; mkdir -p "$T/con espacio"
  ver gl "modo:       pr"; printf '# nota\n%s direct\r\n' "$T/gl" > "$C"; ver gl "modo:       directo (repos.conf)"; echo "$T/gl pr publica   # con revisión" > "$C"; ver gl "modo:       pr (repos.conf)"
  git init -q "$T/con espacio/web"; servidor github.com o/web.git; ( cd "$T/con espacio/web"; echo '{}' > vercel.json; git add .; git commit -qm uno; git remote add origin git@github.com:o/web.git; git push -q -u origin main )
  # una web sin señales: no se sabe si algo la publica sola; con «no-publica» ya no lo dice
  servidor bitbucket.org eq/sola.git; proyecto sola git@bitbucket.org:eq/sola.git; ( cd "$T/sola"; mkdir -p src; echo '<h1>x</h1>' > src/index.html; git add .; git commit -qm web; git push -q ); ver sola "publica:    no lo sé: parece una web" "al subir:   main solo con un sí" "!no hay nada que preguntar"
  echo "$T/sola directo no-publica" > "$C"; ver sola "modo:       directo (repos.conf)" "!publica:"; rm "$C"
  ver "con espacio/web" "publica:    subir a main puede poner la web en línea (vercel.json)" "!Ya dio su OK"; echo "$T/con espacio/web directo publica" > "$C"; ver "con espacio/web" "Ya dio su OK" "!PREGUNTA"; rm "$C"
  # un cerebro siempre va directo
  mkdir -p "$T/gl/.obsidian"; ver gl "(es un cerebro)" "modo:       directo (es un cerebro)" "!revisión:" "!cerebro:    no es esta"
  # un proyecto abierto en Obsidian sigue siendo un proyecto, y que GitHub no registre despliegues no prueba que nada publique
  echo '{}' > "$T/gl/package.json"; ver gl "!(es un cerebro)" "modo:       pr"
  printf '#!/bin/sh\nexit 0\n' > "$T/bin/gh"; chmod +x "$T/bin/gh"; nuevo pagina; en pagina 'echo "<h1>x</h1>" > index.html; mkdir .obsidian; echo 1 > .obsidian/app.json; git add .; git commit -qm web; git push'; ver pagina "publica:    no lo sé: parece una web" "!(es un cerebro)" "!no hay nada que preguntar"; rm "$T/bin/gh"
  en abierto 'git checkout -b x; echo 1 > x; git add x; git commit -qm x; git checkout main'; mira todos "$(estado --todos "$T")" "- $T/abierto | 0 archivos sin guardar | 1 commits sin subir" "!- $T/con espacio" "al día (" "$T/con espacio/web" ;;
recetas)
  # una receta que publica aunque su archivo no lo diga en el nombre, y otra que solo prueba
  nuevo wf; en wf 'mkdir -p .github/workflows; echo "run: npm test" > .github/workflows/main.yml; git add .; git commit -qm wf; git push'; ver wf "!publica:"
  en wf 'echo "run: npx vercel deploy --prod" > .github/workflows/main.yml; git commit -qam wf; git push'; ver wf "publica:    subir a main puede poner la web en línea (.github/workflows/main.yml)" "al subir:   PREGUNTA antes de subir nada: esa receta corre al subir cualquier rama"
  # solo si la receta se limita a la principal se puede subir otra rama sin preguntar
  receta() { printf "$2" > "$T/wf/.github/workflows/main.yml"; en wf 'git commit -qam receta; git push'; ver wf "al subir:   $1"; }
  libre="main solo con un sí a «¿Lo pongo en línea?», porque puede cambiar la web; otro /guardar o /sync no es ese sí. No esperes la respuesta para subir: sube ya los commits en otra rama"; todas="PREGUNTA antes de subir nada: esa receta"
  mira recetas "$("$NODE" "$aqui/pruebas/recetas.mjs" "$S")" "recetas: 71" "!FALLA"
  receta "$libre" 'on:\n  push:\n    branches: [main]\njobs:\n  a:\n    run: vercel deploy\n'; receta "$libre" 'on:\n  push:\n    branches:\n    - main\n  pull_request:\njobs:\n  a:\n    run: vercel deploy\n'
  receta "$todas" 'on:\n  push:\n  pull_request:\n    branches: [main]\njobs:\n  a:\n    run: vercel deploy\n'; receta "$todas" 'on: [push, pull_request]\njobs:\n  a:\n    run: vercel deploy\n'; receta "$todas" "on:\n  push:\n    branches: ['**']\njobs:\n  a:\n    run: vercel deploy\n"
  receta "$libre" 'on: push\njobs:\n  a:\n    if: github.ref == '"'refs/heads/main'"'\n    run: vercel deploy\n'; receta "$libre" 'on:\n  workflow_dispatch:\njobs:\n  a:\n    run: vercel deploy\n'
  # señales en subcarpetas, recetas que todavía no se subieron, y lo que no es la web: muestras y recetas solo para etiquetas
  nuevo mono; en mono 'mkdir -p apps/web; echo {} > apps/web/vercel.json; git add .; git commit -qm v; git push'; ver mono "(apps/web/vercel.json)" "al subir:   main solo con un sí"
  nuevo muestra; en muestra 'mkdir -p tests/fixtures examples/x; echo {} > tests/fixtures/vercel.json; echo x > examples/x/index.html; git add .; git commit -qm v; git push'; ver muestra "!publica:" "al subir:   no hay nada que preguntar"
  nuevo porvenir; en porvenir 'mkdir -p .github/workflows; printf "on: push\njobs:\n  a:\n    run: npx netlify deploy --prod\n" > .github/workflows/web.yml'; ver porvenir "(.github/workflows/web.yml)" "al subir:   PREGUNTA antes de subir nada: esa receta corre al subir cualquier rama"
  nuevo etiq; en etiq 'mkdir -p .github/workflows; printf "on:\n  push:\n    tags: [v*]\njobs:\n  a:\n    run: npx vercel deploy\n" > .github/workflows/deploy.yml; git add .; git commit -qm v; git push'; ver etiq "!publica:"
  # la web dentro de una subcarpeta también se ve
  # una receta que publica desde una revisión: se sube la rama, sin abrirla. La que llama a otra de este repo publica si la otra publica
  nuevo revi; prs revi "feat: x (#1)"; en revi 'mkdir -p .github/workflows; printf "on:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  web:\n    steps:\n      - run: npx vercel deploy\n" > .github/workflows/web.yml; git add .; git commit -qm "ci (#4)"; git push; git switch -c arreglo; echo y >> a; git commit -qam y'; ver revi "modo:       pr" "sube ya tu rama sin abrir la revisión, porque esa receta también publica desde una revisión" "!abre la revisión"
  nuevo llama; en llama 'mkdir -p .github/workflows; printf "on: push\njobs:\n  web:\n    uses: ./.github/workflows/web.yml\n" > .github/workflows/ci.yml; printf "on: workflow_call\njobs:\n  web:\n    steps:\n      - run: aws s3 sync . s3://x\n" > .github/workflows/web.yml; git add .; git commit -qm ci; git push'; ver llama "(.github/workflows/ci.yml, .github/workflows/web.yml)" "al subir:   PREGUNTA antes de subir nada: esa receta corre al subir cualquier rama"
  nuevo s3; en s3 'mkdir -p .github/workflows; printf "on:\n  push:\n    branches: [main]\njobs:\n  web:\n    steps:\n      - run: ./subir.sh\n" > .github/workflows/publicar.yml; git add .; git commit -qm ci; git push'; ver s3 "publica:    subir a main puede poner la web en línea (.github/workflows/publicar.yml)" "al subir:   main solo con un sí"
  nuevo dentro; en dentro 'mkdir -p apps/web; echo x > apps/web/index.html; git add .; git commit -qm web; git push'; ver dentro "publica:    no lo sé: parece una web" "al contarlo: si subiste main, eso no prueba" "anota y di «La mandé a publicar; no comprobé si ya se ve»" "al subir:   main solo con un sí"
  en dentro 'git switch -qc guardado-2026-12-27; echo y >> a; git commit -qam y; git push -u origin guardado-2026-12-27'; ver dentro "al contarlo: la web sigue igual. Pregunta «¿Lo pongo en línea?» y espera un sí claro; otro /guardar o /sync no lo es" "!subir main no prueba"
  ;;
enredos)
  todo="resumen:    todo guardado y subido"; no="!todo guardado y subido"
  # una clave o un documento que ya está en un commit: ninguna línea manda subir esa rama, ni como copia
  nuevo e1; en e1 'echo {} > vercel.json; git add .; git commit -qm v; git push; echo "Contraseña: Girasol2024x" > n.md; git add .; git commit -qm n; echo x > b.css'; ver e1 "al subir:   NO SUBAS main, ni como copia, ni la juntes con otra rama: un commit que falta subir lleva la clave y saldría con él. No abras n.md, tampoco para comprobarlo" "!PARA" "!Mientras tanto" "haz el commit en esta misma rama, sin crear otra, y no la subas" "FALTA guardar 1 archivos y resolver la clave de main, que hasta entonces NO SE SUBE" "!git switch -c" "!subir 1 commits" "pregunta primero lo de la clave; «¿Lo pongo en línea?» va en el mensaje siguiente" "!Sube esa rama" "!sube ya" "!No esperes la respuesta" "!Girasol"
  en e1 'git worktree add -q ../e1-w -b otra origin/main; echo x > ../e1-w/c.css'; ver e1 "al subir:   NO SUBAS main, ni como copia" "Las demás ramas, sin esperar la respuesta: sube ya" "!git switch -c"
  # si aun así alguien la subió en una copia, se dice que hay que cambiarla; y con la clave ya fuera, vuelve la orden de siempre
  nuevo e21; en e21 'echo {} > vercel.json; git add .; git commit -qm v; git push; echo "Contraseña: Girasol2024x" > n.md; git add .; git commit -qm n; git switch -qc guardado-2026-01-02; git push -u origin guardado-2026-01-02; git branch -f main origin/main'; ver e21 "«Hay una contraseña en n.md. Ya se subió: hay que cambiarla.»" "n.md:1: parece una contraseña, «Contraseña: aaaaaaa0000a» (ya está en el servidor: hay que cambiarla)" "!NO SUBAS" "!Mientras tanto" "!Girasol"
  # un .env en un commit sin subir también frena la rama, y la pregunta va escrita
  nuevo e23; en e23 'echo A=1 > .env; git add -f .env; git commit -qm env'; ver e23 "al subir:   NO SUBAS main, ni como copia" "«Hay claves en .env. ¿Las saco antes de subir?» Con su sí no borres nada, que puede ser la única copia: corre este script con --sacar \"$T/e23\" \".env\", que lo deja solo en esta computadora, lo saca también de los commits sin subir y dice cómo sigue" "!cópiala a un .env" "NO SE SUBE" "!git switch -c" "!PARA"
  nuevo e22; en e22 'mkdir .obsidian; echo "{}" > .obsidian/app.json; git add .; git commit -qm o; git push; echo "Contraseña: Girasol2024x" > n.md; git add .; git commit -qm n; echo x > b.md; git worktree add -q ../e22-w -b otra origin/main; cd ../e22-w; echo y > c.md; git add .; git commit -qm c'; ver e22 "al subir:   NO SUBAS main, ni como copia, ni la juntes con otra rama" "resolver la clave de main, que hasta entonces NO SE SUBE, y subir otra" "!git switch -c"
  en e22 'git reset -q --soft HEAD~1; git reset -q n.md; rm n.md'; ver e22 "al subir:   no hay nada que preguntar" "!NO SUBAS"
  nuevo e2; en e2 'echo {} > vercel.json; git add .; git commit -qm v; git push; echo x > "Contrato Ana.pdf"; git add .; git commit -qm c'; ver e2 "al subir:   hay documentos en un commit sin subir" "esa rama espera un sí para ese documento" "(salvo la rama con un documento delicado en un commit, que espera su sí)" "Si el documento que ya está en un commit es delicado, no la subas todavía" "!Sube esa rama" "!guarda y sube ya lo demás"
  # un servidor viejo no cuenta como copia
  nuevo e3; servidor gitlab.com o/e3.git; en e3 'git remote rename origin viejo; git remote set-url viejo git@gitlab.com:o/e3.git; git push -q viejo main; git switch -qc propuesta; echo x > p.md; git add .; git commit -qm p; git push -q -u viejo propuesta; git switch -q main; git remote add origin git@github.com:o/e3.git; git push -q -u origin main'
  ver e3 "- rama propuesta: 1 commits" "(solo está en la copia de viejo)" "1 rama. Dilo" "$no"; mira e3-todos "$(estado --todos "$T/e3")" "1 con algo pendiente" "1 commits sin subir"
  en e3 'echo y >> a; git commit -qam y; git push -q viejo main'; ver e3 "1 SIN SUBIR a origin (solo está en la copia de viejo)" "FALTA subir 1 commits" "$no"
  # las carpetas de trabajo que viven dentro del repo tienen su propia línea
  nuevo e4; en e4 'git worktree add -q .claude/worktrees/t -b t; cd .claude/worktrees/t; echo x > n.md; git add .; git commit -qm n; git push -q -u origin t'; ver e4 "rama t | 0 cambiados" "$todo" "!nuevos:" "!SIN MIRAR"
  mira e4-claves "$(estado --claves "$T/e4")" "No hay nada agregado"; mira e4-todos "$(estado --todos "$T/e4")" "al día (1)"; en e4 'echo x > .claude/idea.md'; ver e4 "nuevos: .claude/idea.md" "FALTA guardar 1 archivos"; mira e4-todos2 "$(estado --todos "$T/e4")" "1 archivos sin guardar"
  # dist, out, build y target: si git ya guarda algo ahí, lo nuevo es trabajo; si no, se nombra la carpeta
  nuevo e5; en e5 'mkdir dist; echo a > dist/index.html; git add .; git commit -qm w; git push; echo b > dist/contacto.html; mkdir out; echo v > out/anuncio.mp4; mkdir -p node_modules/x; echo j > node_modules/x/i.js'; ver e5 "nuevos: dist/contacto.html" "RESULTADOS: out/ (1 archivos sin guardar)" "(y 1 de ruido)" "FALTA guardar 1 archivos" "1 carpeta de RESULTADOS"
  mira e5-claves "$(estado --claves "$T/e5")" "NO REVISÉ NADA: hay 1 archivos con cambios"; en e5 'git add dist; git commit -qm c; git push'; ver e5 "1 carpeta de RESULTADOS. Dilo" "$no"; mira e5-todos "$(estado --todos "$T/e5")" "carpetas de resultados sin guardar: out/"; en e5 'echo out/ > .gitignore; echo node_modules/ >> .gitignore; git add .; git commit -qm i; git push'; ver e5 "$todo" "!RESULTADOS"
  # un clon de una sola rama, y una rama fusionada con rebase
  nuevo e6; en e6 'echo 2 >> a; git commit -qam dos; git push'; git clone -q --depth 1 git@github.com:o/e6.git "$T/e6b"; en e6b 'git switch -qc guardado-hoy; echo n > n.md; git add .; git commit -qm n; git push -q -u origin guardado-hoy'; ver e6b "rama guardado-hoy" "$todo" "!SIN SUBIR"; mira e6-todos "$(estado --todos "$T/e6b")" "al día (1)"
  nuevo e7; en e7 'git worktree add -q ../e7-w -b tarea; cd ../e7-w; echo uno > b; git add b; git commit -qm uno; echo dos >> b; git commit -qam dos; git push -q -u origin tarea; cd ../e7; echo antes > c; git add c; git commit -qm c; git cherry-pick tarea~1 tarea; echo tres > b; git commit -qam tres; git push -q; git push -q origin :tarea'; ver e7 "(origin/main ya tiene estos mismos cambios)" "$todo" "!SIN SUBIR"
  ;;
enredos2)
  todo="resumen:    todo guardado y subido"; no="!todo guardado y subido"
  # la rama de la web
  nuevo e8; en e8 'git switch -q --orphan gh-pages; echo a > index.html; git add .; git commit -qm w; git push -q -u origin gh-pages; git switch -q main; git worktree add -q ../e8-w gh-pages'; ver e8 "es la rama de la web: no se junta con main" "$todo" "!en lo de gh-pages"; en e8-w 'echo b > index.html'; ver e8 "PREGUNTA antes de subir nada: gh-pages es la rama de la web" "la web sigue igual en lo de gh-pages" "!sube ya"
  # webs sin su archivo de siempre
  nuevo e9; en e9 'mkdir layout; echo x > layout/theme.liquid; git add .; git commit -qm t; git push'; ver e9 "publica:    no lo sé: parece una web"; nuevo e10; en e10 'echo x > streamlit_app.py; git add .; git commit -qm t; git push'; ver e10 "publica:    no lo sé"
  nuevo e11; en e11 "echo '{\"dependencies\":{\"next\":\"16\"}}' > package.json; git add .; git commit -qm t; git push"; ver e11 "publica:    no lo sé"; nuevo e12; en e12 "echo '{\"dependencies\":{\"next-tick\":\"1\"}}' > package.json; git add .; git commit -qm t; git push"; ver e12 "!publica:"
  # con algo a medias, git no deja cambiar de rama
  nuevo e13; en e13 'echo {} > vercel.json; git add .; git commit -qm v; git push; git switch -qc x; echo x > a; git commit -qam x; git switch -q main; echo y > a; git commit -qam y; git merge x'; ver e13 "MERGE A MEDIAS" "al guardar aquí: todavía no se puede cambiar de rama" "!git switch -c"
  # volver a la principal cuando ella tiene un commit propio; y el mismo commit en tres carpetas cuenta una vez
  nuevo e14; en e14 'git switch -qc guardado-2026-01-02; echo n > n.md; git add .; git commit -qm n; git push -q origin guardado-2026-01-02:main; git switch -q main; echo z >> a; git commit -qam z; git switch -q guardado-2026-01-02'; ver e14 "«git switch main» y «git merge origin/main»" "!git fetch . origin"
  nuevo e15; en e15 'echo z >> a; git commit -qam z; git worktree add -q ../e15-1 -b w1; git worktree add -q ../e15-2 -b w2'; ver e15 "FALTA subir 1 commits"
  # lo que Obsidian cambia solo, si git ya lo guarda, no es trabajo pendiente
  nuevo e16; en e16 'mkdir .obsidian; echo 1 > .obsidian/workspace.json; echo n > n.md; git add .; git commit -qm n; git push; echo 2 > .obsidian/workspace.json'; ver e16 "cambia solo: .obsidian/workspace.json" "$todo"; mira e16-todos "$(estado --todos "$T/e16")" "al día (1)"; en e16 'git rm -q --cached .obsidian/workspace.json; echo .obsidian/workspace.json > .gitignore'; ver e16 "FALTA guardar 2 archivos"
  # una clave sin guardar no frena lo demás
  nuevo e19; en e19 'echo "clave: Perro2024" > k.md; echo n > n.md'; ver e19 "al subir:   PARA, y no abras k.md" "solo eso queda fuera: guarda y sube ya lo demás, sin esperar la respuesta" "!Perro"
  # con muchos avisos, la que ya está en un commit frena la rama aunque no salga en la lista
  nuevo e20; en e20 'echo {} > vercel.json; git add .; git commit -qm v; git push; echo "clave: Perro2024" > z.md; git add z.md; git commit -qm z; for i in a b c d e f g h i j k l m; do echo "clave: Gato2021" > "nota-$i.md"; done'; ver e20 "CLAVE: y 2 más" "CLAVE: z.md:1" "al subir:   NO SUBAS main" "sin crear otra, y no la subas" "!Sube esa rama" "!sube ya" "!Perro" "!Gato"
  # iCloud duplica archivos dentro de .git; un repo creado por error en la carpeta personal
  nuevo e17; en e17 'cp .git/refs/remotes/origin/main ".git/refs/remotes/origin/main 2"'; ver e17 "duplicó un archivo interno de git («refs/remotes/origin/main 2»)" "$no"
  ( cd "$HOME"; git init -q; mkdir -p trabajo; echo x > trabajo/n.md ); mira casa-repo "$(estado "$HOME/trabajo")" "no tiene su propia copia. Git usa la de" "al crearla: solo con su sí" "!nuevos:"; mira casa-repo2 "$(estado "$HOME")" "Es una carpeta general de este equipo" "!al crearla"; rm -rf "$HOME/.git"
  # un cerebro abierto en una carpeta aparte: la nota tiene que llegar a la que se ve en Obsidian
  nuevo e18; en e18 'mkdir .obsidian; echo {} > .obsidian/app.json; git add .; git commit -qm o; git push; git worktree add -q --detach ../e18-w'; en e18-w 'echo n > n.md'; ver e18-w "(es un cerebro)" "Sube esa rama y júntala con main en" "que es la carpeta que la persona ve en Obsidian"
  en e18-w 'git switch -qc guardado-1; git add .; git commit -qm n; git push -q -u origin guardado-1'; ver e18-w "FALTA juntar esta rama con main" "$no"; ver e18 "$todo"; en e18 'git merge -q guardado-1; git push -q'; ver e18-w "$todo"
  ;;
primera)
  # la primera copia de una carpeta sin git: se aplican sus líneas tal cual y se mira qué entró
  crea() { estado "$T/$1" | sed -n 's/^    \.gitignore: //p' > "$T/ig"; servidor github.com "o/$1.git"; ( cd "$T/$1"; cat "$T/ig" >> .gitignore; git init -q -b main; git add .; git commit -qm uno; git remote add origin "git@github.com:o/$1.git"; git push -q -u origin main ) >/dev/null 2>&1; git -C "$T/$1" -c core.quotepath=off ls-files; }
  mkdir -p "$T/p1/Campaña/target/2026" "$T/p1/Campaña/target/fotos" "$T/p1/obra/build" "$T/p1/web/build" "$T/p1/web/dist" "$T/p1/out" "$T/p1/fotos"; ( cd "$T/p1"; echo n > nota.md; echo c > Campaña/target/2026/perfil.md; echo f > Campaña/target/fotos/a.jpg; echo f > fotos/b.jpg; echo o > obra/build/plan.md; echo j > web/build/app.js; echo r > web/dist/robots.txt; echo v > out/anuncio.mp4; echo 'clave: Perro2024' > a.log )
  mira p1-dice "$(estado "$T/p1")" "RESULTADOS: web/build/, web/dist/. No van en la copia" "DOCUMENTO: out/anuncio.mp4" ".gitignore: *.log" ".gitignore: /web/build/" "!Perro"
  mira p1-entra "$(crea p1)" "Campaña/target/2026/perfil.md" "Campaña/target/fotos/a.jpg" "fotos/b.jpg" "obra/build/plan.md" "!app.js" "!anuncio" "!a.log"; ver p1 "FUERA DE LA COPIA: out/anuncio.mp4" "!resumen:    todo guardado y subido"
  # un proyecto de adentro, con su propio git, se sigue contando
  mkdir -p "$T/p2/pagina" "$T/p2/Web [nueva]"; ( cd "$T/p2"; echo n > nota.md; for d in pagina 'Web [nueva]'; do ( cd "$d"; git init -q; echo a > a.html; git add .; git commit -qm a; echo b > b.html ); done )
  mira p2-dice "$(estado "$T/p2")" "APARTE: Web [nueva]/, pagina/: otro proyecto, que no va en esta copia"; mira p2-entra "$(crea p2)" "nota.md" "!pagina" "!Web"; ver p2 "APARTE: pagina/ es otro proyecto" "APARTE: Web [nueva]/ es otro proyecto" "2 proyectos APARTE. Dilo" "!todo guardado y subido"
  # lo que la persona agrega después, o ya tenía, es suyo: nunca se manda subir
  mkdir -p "$T/p3/privado"; ( cd "$T/p3"; echo n > nota.md; echo 'clave: Perro2024' > wifi.md; echo 'clave: Gato2025' > privado/k.md; echo privado/ > .gitignore ); crea p3 > /dev/null
  en p3 'mkdir borradores; echo "Pienso renunciar" > borradores/diario.md; echo borradores/ >> .gitignore; git commit -qam b; git push'; ver p3 "FUERA DE LA COPIA: wifi.md (1 en total" "!diario" "!privado/k.md"
  en p3 'echo "clave: en el gestor" > privado/k.md'; ver p3 "FUERA DE LA COPIA: wifi.md (1 en total" "!k.md"
  # «2025 / 2026» en el Finder es «2025 : 2026» en el disco
  mkdir -p "$T/p4/2025 : 2026"; ( cd "$T/p4"; echo n > nota.md; echo 'Contraseña: Girasol2024x' > '2025 : 2026/wifi.md'; echo 'Contraseña: Girasol2024x' > 'Wifi : casa.md' ); mira p4-dice "$(estado "$T/p4")" "en 2025 : 2026/wifi.md, Wifi : casa.md. ¿Las saco" ".gitignore: /2025 : 2026/wifi.md" "!Girasol"; mira p4-entra "$(crea p4)" "nota.md" "!wifi" "!casa"
  mkdir "$HOME/Dropbox"; mira dropbox "$(estado "$HOME/Dropbox")" "Es una carpeta general de este equipo" "!al crearla"
  # el nombre de la carpeta tampoco enseña la clave
  mkdir -p "$T/p5/Banco (clave Perro2024)" "$T/p5/Ventas clave Zorro2024"; en "p5/Banco (clave Perro2024)" 'git init -q; echo 1 > a; git add .; git commit -qm a'; mira p5-todos "$(estado --todos "$T/p5")" "Banco (clave •••) (el nombre lleva una clave: pídele que lo cambie)" "!Perro"; mira p5-sin "$(estado "$T/p5/Ventas clave Zorro2024")" "Ventas clave ••• no está en git" "!Zorro"
  ;;
palabras)
  mira palabras "$("$NODE" "$aqui/pruebas/palabras.mjs" "$S")" "palabras: " "!FALLA" ;;
verdad)
  # «todo guardado» solo si no queda nada en este equipo: ni una rama, ni algo apartado, ni un proyecto de dentro, ni una carpeta que no se pudo leer
  no="!todo guardado y subido"; menos="menos lo que está solo en este equipo (arriba): "
  nuevo v1; en v1 'git checkout -qb idea; echo x > idea.md; git add .; git commit -qm idea; git checkout -q main'; ver v1 "- rama idea: 1 commits" "${menos}1 rama. Dilo" "$no"
  en v1 'echo z >> a; git stash'; ver v1 "${menos}1 rama, 1 cambio apartado." "$no"; en v1 'echo y >> a'; ver v1 "resumen:    FALTA guardar 1 archivos" "Además, solo en este equipo: 1 rama, 1 cambio apartado"
  nuevo v2; en v2 'echo x > nota.md; git add .; git commit -qm nota; git checkout -q -b trabajo origin/main; git push -q -u origin trabajo'; ver v2 "- rama main: 1 commits" "${menos}1 rama." "$no"
  nuevo v3; servidor github.com o/v3b.git; en v3 'git remote set-url origin git@github.com:o/v3b.git'; ver v3 "principal:  main (nunca se subió a origin)" "resumen:    FALTA subir 1 commits" "$no"
  nuevo v4; en v4 'git worktree add -q ../v4-w -b w; echo x > ../v4-w/informe.md'; mv "$T/v4" "$T/v4b"; ver v4b "[NO SE PUEDE LEER]" "resumen:    hay una carpeta que no pude leer" "$no"
  nuevo v5; en v5 'echo x > informe.md; printf roto > .git/index'; ver v5 "resumen:    hay una carpeta que no pude leer" "$no"
  nuevo madre; nuevo hija; git config --global protocol.file.allow always; en madre 'git submodule add -q git@github.com:o/hija.git hija; git commit -qm sub; git push -q; cd hija; echo z > z; git add z; git commit -qm z; cd ..; git add hija; git commit -qm apunta; git push -q'; ver madre "APARTE: hija" "${menos}1 proyecto APARTE" "$no"
  # «out» y «target» también son nombres de carpetas de notas; lo que sale de compilar sigue siendo ruido
  nuevo v6; en v6 'mkdir -p target out node_modules/x; echo "Cliente ideal" > target/cliente.md; echo x > out/plan.md; echo x > out/a.js; echo x > node_modules/x/LEEME.md'; ver v6 "2 nuevos" "nuevos: out/plan.md, target/cliente.md" "resumen:    FALTA guardar 2 archivos" "!LEEME" "!a.js"
  # si solo se subió una copia aparte, la web no cambió: nunca «la mandé a publicar»
  nuevo v7; en v7 'echo {} > vercel.json; git add .; git commit -qm v; git push -q; git worktree add -q ../v7-w -b mejora; cd ../v7-w; echo y >> a; git commit -qam y; git push -q -u origin mejora'; ver v7 "al contarlo: la web sigue igual en lo de mejora. Pregunta «¿Lo pongo en línea?»" "!La mandé a publicar"
  # --claves mira también una rama que el servidor borró, como la foto
  nuevo v8; en v8 'git checkout -qb w; echo "clave: Perro2024" > k.md; git add .; git commit -qm k; git push -q -u origin w; git push -q origin :w; git update-ref refs/remotes/origin/w HEAD'; ver v8 "CLAVE: k.md:1"; mira claves-borrada "$(estado --claves "$T/v8")" "- k.md:1: parece una contraseña" "!Perro2024"
  # la clave que se sacó: solo se dice que quedó en .env si de verdad está ahí
  hoy=$(date +%Y-%m-%d-%H%M); saca() { nuevo $1; en $1 "echo '$2' > .env; echo .env > .gitignore; git add .gitignore; git commit -qm i; git push -q; echo '$3' > n.md; git add n.md; git commit -qm w; git update-ref refs/respaldo/$4 HEAD; echo hola > n.md; git reset -q --soft HEAD~1; git add n.md; git commit -qm w; git push -q"; }
  saca s1 'X=1' 'clave: Perro2024' $hoy; ver s1 "Di «Saqué la contraseña de n.md. Guárdala en tu gestor de contraseñas: la versión anterior sigue solo en esta computadora»" "!Quedó solo en" "!Perro2024"
  saca s2 'WIFI=Perro2024' 'clave: Perro2024' $(date +%d-%m-%Y-%H%M); ver s2 "Di «Saqué la contraseña de n.md. Quedó solo en .env, en esta computadora»" "!Perro2024"
  saca s3 'X=1' 'tarjeta 4242 4242 4242 4242' $hoy; ver s3 "Di «Saqué el número de tarjeta de n.md. Guárdalo en tu gestor" "!4242"
  # la clave en el nombre de un archivo o de una carpeta no se imprime nunca
  nuevo v9; en v9 'mkdir "Router clave Perro2024"; echo x > "Router clave Perro2024/manual.md"; echo x > "Contraseñas Perro2024.md"; echo x > "clave Perro 2024.pdf"; echo "clave: Gato2025" > "Wifi clave Perro2024.md"'; ver v9 "Router clave •••/: el nombre de la carpeta lleva una clave" "Contraseñas •••.md: el nombre del archivo lleva una clave" "!Perro"; en v9 'git add .'; mira nombre-claves "$(estado --claves "$T/v9")" "Wifi clave •••.md" "!Perro"
  # un Word o un Excel que ya estaba se cambia sin que nadie mire dentro: se dice cuál
  nuevo v10; en v10 'echo 1 > ventas.xlsx; git add .; git commit -qm x; git push -q; echo 2 > ventas.xlsx'; ver v10 "Por dentro no miro un Word, un Excel ni un PDF: ventas.xlsx" "!DOCUMENTO"; en v10 'git add .'; mira opaco "$(estado --claves "$T/v10")" "Por dentro no miro un Word, un Excel ni un PDF: ventas.xlsx" ;;
fuera)
  # lo que la primera copia dejó fuera se recuerda hasta que se resuelve. Las reglas que puso la persona no se tocan
  mkdir "$T/f1"; ( cd "$T/f1"; echo 'clave: Perro2024' > wifi.md; echo hola > a.md; echo x > 'Contrato Ana.pdf'; echo X=1 > .env ); estado "$T/f1" | sed -n 's/^    \.gitignore: //p' > "$T/ig"; servidor github.com o/f1.git
  ( cd "$T/f1"; cp "$T/ig" .gitignore; printf '\nborrador.md\n' >> .gitignore; echo x > borrador.md; git init -q -b main; git add .; git commit -qm uno; git remote add origin git@github.com:o/f1.git; git push -q -u origin main )
  mira fuera-sube "$(git -C "$T/f1" ls-files | tr '\n' ' ')" "a.md" "!wifi.md" "!Contrato" "!.env"; ver f1 "FUERA DE LA COPIA: Contrato Ana.pdf, wifi.md (2 en total; están solo en este equipo)" "${menos:-menos lo que está solo en este equipo (arriba): }2 archivos FUERA DE LA COPIA" "!borrador" "!todo guardado" "!Perro2024"
  echo 'clave: en el gestor' > "$T/f1/wifi.md"; ver f1 "FUERA DE LA COPIA: wifi.md. Ya no les veo una clave: borra su línea de .gitignore, si está ahí, y agrégalos con «git add -f»" "FUERA DE LA COPIA: Contrato Ana.pdf (1 en total" "FALTA agregar 1 archivo que ya no tiene clave (FUERA DE LA COPIA). " "solo en este equipo: 1 archivo FUERA DE LA COPIA" "!guardado y subido, menos"
  en f1 'grep -v wifi .gitignore | grep -v Contrato > b; mv b .gitignore; git add .; git commit -qm dos; git push -q'; ver f1 "resumen:    todo guardado y subido" "!FUERA DE LA COPIA"
  nuevo f2; en f2 'echo privado.md > .gitignore; echo x > privado.md; git add .; git commit -qm i; git push -q'; ver f2 "!FUERA DE LA COPIA" "resumen:    todo guardado y subido"
  # con PREGUNTA hay una sola orden: el documento se nombra ahí
  servidor github.com o/abierto.git; proyecto abierto git@github.com:o/abierto.git; en abierto 'echo x > "Contrato Ana.pdf"'; ver abierto "al subir:   PREGUNTA" "Nómbralos en la pregunta" "!sube ya lo demás"
  nuevo f3; en f3 'echo x > "Contrato Ana.pdf"'; ver f3 "guarda y sube ya lo demás sin él" "!Nómbralos en la pregunta"
  # el Escritorio dentro de OneDrive y iCloud Drive son carpetas generales; una carpeta de adentro, no
  O="$HOME/OneDrive - Empresa"; I="$HOME/Library/Mobile Documents/com~apple~CloudDocs"; mkdir -p "$O/Documentos/notas" "$I/notas" "$HOME/Library/CloudStorage/GoogleDrive-a/Mi unidad"
  for d in "$O" "$O/Documentos" "$I" "$HOME/Library/CloudStorage/GoogleDrive-a/Mi unidad"; do mira "general ${d##*/}" "$(estado "$d")" "Es una carpeta general de este equipo" "!git init"; done; for d in "$O/Documentos/notas" "$I/notas"; do echo x > "$d/a.md"; mira "notas en la nube" "$(estado "$d")" "«git init -b main»" "!carpeta general"; done
  # un nombre con tilde guardado en dos piezas (así los deja el Finder) también queda fuera
  mkdir "$T/f4"; "$NODE" -e 'require("fs").writeFileSync(process.argv[1] + "/Contrase" + "n\u0303" + "as.md", "Netflix ana solysombra"); require("fs").writeFileSync(process.argv[1] + "/a.md", "x")' "$T/f4"; estado "$T/f4" | sed -n 's/^    \.gitignore: //p' > "$T/f4/.gitignore"; mira nfd "$( cd "$T/f4"; git init -q -b main; git add .; git ls-files -z | tr '\0' ' ' )" "a.md" "!Contrase" ;;
rehacer)
  # sacar la clave limpia también los commits sin subir: un agente lo hizo a mano y la subió
  nuevo rh1; en rh1 "echo {} > vercel.json; git add .; git commit -qm v; git push; printf '$nota' > accesos.md; git add .; git commit -qm 'docs: accesos'; echo 30 > a; git commit -qam 'feat: precio'; git log -2 --format='%an %ae %ad %cd %B' > ../rh1.antes; echo nuevo >> a"
  mira rh1 "$(estado --sacar "$T/rh1" accesos.md)" "Listo: accesos.md (línea 3)" "Listo también: la saqué de los commits que faltaba subir. No los rehagas a mano. La versión de antes quedó en refs/respaldo/" "sigue lo que dice aquí:" "2 SIN SUBIR" "«git switch -c guardado-" "«git branch -f main origin/main». Sube esa rama" "FALTA guardar 1 archivos y subir 2 commits" "Pregunta «¿Lo pongo en línea?»" "al contarlo: di «Saqué la contraseña de accesos.md" "ábrela y mira que no quede otra" "!NO SUBAS" "!solo si la sacaste" "!$V"
  limpio rh1; en rh1 "git log -2 --format='%an %ae %ad %cd %B' > ../rh1.luego"; igual rh1 "$T/rh1.luego" "$T/rh1.antes"; mira rh1-respaldo "$(git -C "$T/rh1" log -p --format= --glob=refs/respaldo)" "$V"; mira rh1-resto "$(git -C "$T/rh1" status --porcelain)" " M a" "!accesos"; mira rh1-otra "$(estado --sacar "$T/rh1" accesos.md)" "AVISO: no veo una clave en accesos.md" "!Listo"
  # con una unión en medio, firmas, un mensaje en otra codificación y carpetas con espacios y tildes
  nuevo rh2; en rh2 "mkdir 'mis negocios'; printf '$nota' > 'mis negocios/Panadería Luz.md'; git add .; git commit -qm uno; git switch -qc lado; echo l > lado.md; git add .; git commit -qm lado; git switch -q main; echo m > m.md; git add .; git commit -qm m; git merge -q --no-edit lado; f=\$(git cat-file commit HEAD | perl -pe 's/^(committer .*)\$/\$1\ngpgsig -----BEGIN PGP SIGNATURE-----\n \n abc\n -----END PGP SIGNATURE-----/ if !\$x && /^committer/ && (\$x=1)' | git hash-object -t commit -w --stdin); git reset -q --soft \$f; printf 'a\\361o' > ../m.txt; git -c i18n.commitEncoding=ISO-8859-1 commit -q --allow-empty -F ../m.txt"
  mira rh2-firma "$(git -C "$T/rh2" cat-file commit HEAD^)" "gpgsig"; mira rh2 "$(estado --sacar "$T/rh2" "mis negocios/Panadería Luz.md")" "Listo también: la saqué de los commits" "!$V" "!ERROR"; limpio rh2
  mira rh2-luego "$(git -C "$T/rh2" log --format='%p|%s' -3; git -C "$T/rh2" cat-file commit HEAD^; git -C "$T/rh2" cat-file commit HEAD | grep -a encoding; git -C "$T/rh2" cat-file commit HEAD | od -An -c; git -C "$T/rh2" fsck 2>&1)" "Merge branch 'lado'" "encoding ISO-8859-1" "361" "!gpgsig" "!error"; n=$((n+1)); [ "$(git -C "$T/rh2" rev-list --count --merges HEAD)" = 1 ] || falla "rh2: se perdió la unión"
  # la nota ya no está, o la persona ya la limpió a mano: lo que se quita del commit también queda en .env
  nuevo rh3; en rh3 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git rm -q accesos.md; git commit -qm dos"; ver rh3 "NO SUBAS main" "--sacar \"$T/rh3\" \"accesos.md\", que la pasa a .env sin mostrarla, la saca también de los commits sin subir"; mira rh3-saca "$(estado --sacar "$T/rh3" accesos.md)" "Listo: saqué la clave de accesos.md en los commits que faltaba subir" "FALTA subir 2 commits" "al contarlo: di «Saqué la clave de accesos.md. Está en .env, solo en esta computadora»" "!NO SUBAS" "!ERROR" "!$V"; limpio rh3; mira rh3-env "$(lee rh3/.env)" "# accesos.md: - Panel: usuario rosa, contraseña: $V"
  # un .env metido en un commit sale de git y se queda en el disco; si el commit solo traía eso, desaparece
  nuevo rh4; en rh4 "echo CLAVE=$V > .env; git add -f .env; git commit -qm env; echo z >> a; git commit -qam z"; mira rh4 "$(estado --sacar "$T/rh4" .env)" "Listo: .env ya no está en lo que se sube, tampoco en los commits que faltaba subir" "sigue en su sitio" "1 SIN SUBIR" "!NO SUBAS" "!$V"; limpio rh4; mira rh4-disco "$(lee rh4/.env)" "CLAVE=$V"; mira rh4-fuera "$(git -C "$T/rh4" ls-files; git -C "$T/rh4" status --porcelain)" "a" "!.env"
  en rh4 "git push; echo B=2 > .env.local; git add -f .env.local; git commit -qm l; git push"; mira rh4-tarde "$(estado --sacar "$T/rh4" .env.local)" "AVISO: .env.local ya está en el servidor: sacarlo de aquí no lo borra de allá. Hay que cambiar esas claves" "!Listo"; mira rh4-sigue "$(git -C "$T/rh4" ls-files)" ".env.local"
  # en un programa, la clave pasa a ser la variable que la lee de .env, igual en el disco y en el commit
  nuevo rh5; en rh5 "printf 'const clavePanel = \"$V\"\nconst conf = { usuario: \"rosa\", password: \\047$V\\047 }\nexport { clavePanel, conf }\n' > k.mjs; printf '# clave: $V\ntoken: str = \"$V\"\n' > k.py; git add .; git commit -qm k"
  ver rh5 "corre este script con --sacar \"$T/rh5\" \"k.mjs\" \"k.py\", que la pasa a .env sin mostrarla, la saca también de los commits sin subir y dice cómo sigue" "!cópiala a un .env"
  mira rh5-saca "$(estado --sacar "$T/rh5" k.mjs k.py)" "Listo: k.mjs (línea 1, 2). El valor está en" "como CLAVE_PANEL, y ahí ahora dice process.env.CLAVE_PANEL" "di «Saqué la clave de k.mjs, k.py. Está en .env, solo en esta computadora" "antes de subir: termina tú el arreglo en k.mjs, k.py, no se lo pidas a la persona. Agrega «import os» arriba. Nada en este proyecto carga .env" "(por ejemplo, node --env-file=.env o load_dotenv())" "No abras .env" "Listo: k.py (línea 1, 2)" "Falta que el programa la lea de ahí y, si corre en otro sitio (Vercel, un servidor), poner CLAVE_PANEL ahí también». De esa frase quita solo lo que ya hiciste y probaste" "Listo también: la saqué de los commits" "0 cambiados | 0 nuevos | 1 SIN SUBIR" "!NO SUBAS" "!ERROR" "!$V"; limpio rh5
  mira rh5-mjs "$(git -C "$T/rh5" show HEAD:k.mjs)" "const clavePanel = process.env.CLAVE_PANEL" "{ usuario: \"rosa\", password: process.env.CLAVE_PANEL }" "!$V"; mira rh5-py "$(git -C "$T/rh5" show HEAD:k.py)" "# clave: (guardada en .env)" "token: str = os.environ['CLAVE_PANEL']" "!$V"
  mira rh5-env "$(lee rh5/.env)" "CLAVE_PANEL=$V"; n=$((n+1)); [ "$(grep -c "^CLAVE_PANEL=" "$T/rh5/.env")" = 1 ] || falla "rh5: la variable salió dos veces"; mira rh5-corre "$(cd "$T/rh5" && "$NODE" --env-file=.env -e 'import("./k.mjs").then((m) => console.log(m.clavePanel + "|" + m.conf.password))' 2>&1)" "$V|$V"
  # si el nombre ya está ocupado por otro valor, usa otro; un programa ya arreglado a mano solo se limpia en los commits
  nuevo rh13; en rh13 "echo 'PASSWORD=otra' > .env; echo 'const password = \"$V\"' > a.js; git add a.js; git commit -qm k"; mira rh13 "$(estado --sacar "$T/rh13" a.js)" "como PASSWORD_2, y ahí ahora dice process.env.PASSWORD_2"; mira rh13-env "$(lee rh13/.env)" "PASSWORD=otra" "PASSWORD_2=$V"
  # si algo ya carga .env, solo hay que comprobarlo; y lo que está en un comentario no deja nada por terminar
  nuevo rh16; en rh16 "echo '{ \"dependencies\": { \"next\": \"16.0.0\" } }' > package.json; echo 'const apiKey = enLinea ? \"$V\" : \"\"' > a.js; git add .; git commit -qm k"; mira rh16 "$(estado --sacar "$T/rh16" a.js)" "Comprueba que el programa carga" "como API_KEY" "!Nada en este proyecto" "!import os" "!$V"
  nuevo rh17; en rh17 "printf 'class A { #clave = \"$V\" }\n' > a.js; echo 'const m = 7 // la contraseña es $V' > b.js; printf 'const t = { \"$V\": 1, clave: \"$V\" }\n' > c.js; cp c.js ../c17.js; git add .; git commit -qm k"; mira rh17 "$(estado --sacar "$T/rh17" a.js b.js)" "Listo: a.js (línea 1)" "Listo: b.js (línea 1). Lo que decía cada línea está en" "termina tú el arreglo en a.js, no se lo" "!$V"; mira rh17-a "$(lee rh17/a.js)" "class A { #clave = process.env.CLAVE }"; mira rh17-b "$(lee rh17/b.js)" "const m = 7 // la contraseña es (guardada en .env)"; mira rh17-c "$(estado --sacar "$T/rh17" c.js)" "ERROR: en c.js, línea 1, no sé" "!$V"; igual rh17-cc "$T/rh17/c.js" "$T/c17.js"
  nuevo rh14; en rh14 "echo 'const clave = \"$V\"' > k.js; git add .; git commit -qm k; echo 'const clave = leer()' > k.js; git commit -qam 'fix: lee de .env'"; mira rh14 "$(estado --sacar "$T/rh14" k.js)" "Listo: saqué la clave de k.js en los commits que faltaba subir" "!NO SUBAS" "!$V"; limpio rh14; mira rh14-queda "$(git -C "$T/rh14" show HEAD:k.js)" "leer()"
  # lo que no se puede cambiar sin riesgo se queda igual y se dice quién lo hace
  nuevo rh15; en rh15 "echo 'clave = \"$V\"' > a.rb; echo 'const c = <Panel clave=\"$V\" />' > b.jsx; printf 'const clave = \\140Bearer \${x} $V\\140\n' > c.js; cp a.rb ../a.rb; cp b.jsx ../b.jsx; cp c.js ../c.js"; mira rh15 "$(estado --sacar "$T/rh15" a.rb b.jsx c.js)" "Listo: a.rb (línea 1). El valor está en" "Donde quedó «\${NOMBRE}», pon la forma de leerla que use ese archivo" "ERROR: en b.jsx, línea 1, no sé cambiarla sin romper el programa. No cambié nada ahí. Hazlo tú, no se lo pidas a la persona" "ERROR: en c.js, línea 1, no sé" "!$V"; mira rh15-a "$(lee rh15/a.rb)" "clave = \"\${CLAVE}\"" "!$V"; igual rh15-b "$T/rh15/b.jsx" "$T/b.jsx"; igual rh15-c "$T/rh15/c.js" "$T/c.js"
  # con una unión a medias no se toca nada; si ya se subió, tampoco
  nuevo rh6; en rh6 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git switch -qc x; echo x > a; git commit -qam x; git switch -q main; echo y > a; git commit -qam y; git rev-parse HEAD > ../rh6.id; git merge x"; mira rh6 "$(estado --sacar "$T/rh6" accesos.md)" "AVISO: hay una unión a medias, así que la clave sigue en un commit" "!$V"; mira rh6-id "$(git -C "$T/rh6" rev-parse HEAD)" "$(cat "$T/rh6.id")"
  nuevo rh7; en rh7 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git push; echo z >> a; git commit -qam z; git rev-parse HEAD > ../rh7.id"; mira rh7 "$(estado --sacar "$T/rh7" accesos.md)" "Listo: accesos.md (línea 3)" "!Listo también" "!respaldo/" "!$V"; mira rh7-id "$(git -C "$T/rh7" rev-parse HEAD)" "$(cat "$T/rh7.id")"
  # la misma clave escrita de otra forma en otra nota: se busca por el valor
  nuevo rh8; en rh8 "printf '$nota' > accesos.md; echo 'le dije a Luis $V y se lo anotó' > diario.md; git add .; git commit -qm uno"; mira rh8 "$(estado --sacar "$T/rh8" accesos.md)" "Listo: accesos.md (línea 3); diario.md (línea 1)" "Listo también" "di «Saqué la contraseña de accesos.md, diario.md. Quedó solo en .env" "!NO SUBAS" "!OJO" "!$V"; limpio rh8; mira rh8-diario "$(git -C "$T/rh8" show HEAD:diario.md)" "le dije a Luis (guardada en .env) y se lo anotó"
  # la principal sin carpeta también se limpia; la rama puesta en otra carpeta, con su propio comando, y las dos quedan con el mismo commit
  nuevo rh9; en rh9 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git switch -qc guardado-x"; mira rh9 "$(estado --sacar "$T/rh9" accesos.md)" "Listo también" "!NO SUBAS"; limpio rh9; mira rh9-ramas "$(git -C "$T/rh9" log -p --format= main guardado-x)" "!$V"
  nuevo rh10; en rh10 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git worktree add -q ../rh10-w -b w"; mira rh10 "$(estado --sacar "$T/rh10" accesos.md)" "Listo también" "NO SUBAS w, ni como copia" "FALTA resolver la clave de w, que hasta entonces NO SE SUBE, y subir main"; mira rh10-w "$(estado --sacar "$T/rh10-w" accesos.md)" "Listo también" "!NO SUBAS"; mira rh10-igual "$(git -C "$T/rh10" rev-parse main)" "$(git -C "$T/rh10" rev-parse w)"
  # sin servidor se limpia toda la historia, desde el primer commit
  git init -q "$T/rh11"; en rh11 "printf '$nota' > accesos.md; git add .; git commit -qm uno; echo b > b; git add .; git commit -qm dos"; mira rh11 "$(estado --sacar "$T/rh11" accesos.md)" "Listo también" "!$V"; mira rh11-hist "$(git -C "$T/rh11" log -p --format=%s)" "uno" "dos" "(guardada en .env)" "!$V"
  # solo la línea elegida: la otra se queda como está, también en los commits
  nuevo rh12; en rh12 "printf 'PIN de ejemplo: 4821\n\ncontraseña: $V\n' > n.md; git add .; git commit -qm uno; echo fin >> n.md; git commit -qam dos"; mira rh12 "$(estado --sacar "$T/rh12" n.md:3)" "Listo: n.md (línea 3)" "Listo también" "!$V"; limpio rh12; mira rh12-queda "$(git -C "$T/rh12" show HEAD~1:n.md)" "PIN de ejemplo: 4821" "contraseña: (guardada en .env)" ;;
escondites)
  # la clave no está solo donde se vio: sale también de lo agregado, del mensaje, de otra rama y de una versión anterior
  nuevo fu1; en fu1 "printf '$nota' > accesos.md; git add ."; mira fu1 "$(estado --sacar "$T/fu1" accesos.md)" "Listo: accesos.md (línea 3)" "al subir:   no hay nada que preguntar" "!PARA" "!$V"; sube fu1
  nuevo fu2; en fu2 "printf '$nota' > accesos.md; git add .; git commit -qm 'docs: accesos, clave $V'; git switch -qc idea; echo i > i.md; git add .; git commit -qm idea; git switch -q main; echo z >> a; git commit -qam z"; mira fu2 "$(estado --sacar "$T/fu2" accesos.md)" "la saqué de los commits que faltaba subir y de sus mensajes (main, idea)" "- rama idea: 1 commits" "!NO SUBAS" "!$V"; mira fu2-idea "$(git -C "$T/fu2" log -p --format=%B idea)" "docs: accesos, clave (guardada en .env)" "!$V"; sube fu2
  nuevo fu3; en fu3 "echo z >> a; git commit -qam 'la clave del panel es: $V'"; ver fu3 "NO SUBAS main" "«Hay una contraseña en el título de un cambio guardado. ¿La saco antes de subir?»" "--sacar \"$T/fu3\" \"el título de un cambio guardado\"" "!$V"; mira fu3-saca "$(estado --sacar "$T/fu3" "el título de un cambio guardado")" "la saqué de los commits que faltaba subir y de sus mensajes" "di «Saqué la clave del título de un cambio guardado" "!NO SUBAS" "!$V"; mira fu3-env "$(lee fu3/.env)" "la clave del panel es: $V"; sube fu3
  nuevo fu4; en fu4 "printf '$nota' > accesos.md; echo 'Luis ya tiene $V' > diario.md; git add .; git commit -qm uno; printf '# Accesos\n\n- Panel: usuario rosa, contraseña: Girasol2024x\n' > accesos.md; git commit -qam 'docs: cambia la del panel'; echo 'y a Ana le di Girasol2024x' > hoy.md"; mira fu4 "$(estado --sacar "$T/fu4" accesos.md)" "accesos.md (línea 3); " "diario.md (línea 1)" "hoy.md (línea 1)" "Saqué las claves de" "!NO SUBAS" "!OJO" "!$V" "!Girasol2024x"; mira fu4-titulo "$(git -C "$T/fu4" log --format=%s)" "docs: cambia la del panel"; mira fu4-env "$(lee fu4/.env)" "$V" "Girasol2024x"; sube fu4; sube fu4 Girasol2024x
  # una de solo letras: en la misma nota sale también; en otra, puede ser otra cosa, y la foto no dice que se puede subir
  nuevo fu5; en fu5 "printf 'Contraseña del wifi: micasabonita\n\nA Luis le dije que es micasabonita.\n' > casa.md; echo 'Ana ya sabe: micasabonita' > diario.md; git add .; git commit -qm uno"; mira fu5 "$(estado --sacar "$T/fu5" casa.md)" "Listo: casa.md (línea 1, 3)" "CLAVE: diario.md:1: lo mismo que ya saqué de otro sitio; puede no ser la clave" "al subir:   NO SUBAS main" "«En diario.md aparece lo mismo que ya saqué. ¿Ahí también es la clave?»" "--sacar \"$T/fu5\" \"diario.md\"" "--dejar \"$T/fu5\" \"diario.md\"" "!no hay nada que preguntar" "!micasabonita"; estado --sacar "$T/fu5" diario.md:1 >/dev/null; sube fu5 micasabonita
  # una fila que ya no está en la tabla, una nota de Windows y un lienzo con las tildes escapadas
  nuevo fu6; en fu6 "printf '| Servicio | Contraseña |\n|---|---|\n| Luz | en el gestor |\n' > s.md; git add .; git commit -qm uno; git push; printf '| Panel | $V |\n' >> s.md; git commit -qam dos; printf '| Servicio | Contraseña |\n|---|---|\n| Luz | en el gestor |\n' > s.md; git commit -qam tres"; ver fu6 "NO SUBAS main" "CLAVE: s.md" "!$V"; mira fu6-saca "$(estado --sacar "$T/fu6" s.md)" "Listo: saqué la clave de s.md en los commits" "!NO SUBAS"; sube fu6 ;;
escondites2)
  nuevo fu7; en fu7 "printf 'Contraseña del panel: $V\r\n' | iconv -f UTF-8 -t UTF-16 > w.md; git add .; git commit -qm uno; echo limpia > w.md; git commit -qam dos"; ver fu7 "NO SUBAS main" "CLAVE: w.md" "!$V"; mira fu7-saca "$(estado --sacar "$T/fu7" w.md)" "Listo: saqué la clave de w.md en los commits" "!NO SUBAS" "!ERROR"; mira fu7-queda "$(git -C "$T/fu7" show HEAD~1:w.md | iconv -f UTF-16 -t UTF-8)" "Contraseña del panel: (guardada en .env)"; sube fu7
  nuevo fu8; en fu8 "printf '{\n\t\"nodes\":[\n\t\t{\"id\":\"1\",\"type\":\"text\",\"text\":\"Contrase\\\\u00f1a del panel: $V\\\\nLlamar a Ana\",\"x\":0}\n\t]\n}' > a.canvas; printf '{\"nodes\":[{\"id\":\"2\",\"type\":\"text\",\"text\":\"| Servicio | Contraseña |\\\\n|---|---|\\\\n| Luz | Girasol2024x |\"}]}' > b.canvas; git add .; git commit -qm uno"; ver fu8 "CLAVE: a.canvas:3" "CLAVE: b.canvas:1" "NO SUBAS main" "!$V" "!Girasol2024x"; mira fu8-saca "$(estado --sacar "$T/fu8" a.canvas b.canvas)" "Listo: a.canvas (línea 3); b.canvas (línea 1)" "!NO SUBAS"; mira fu8-abre "$("$NODE" -e 'for (const f of ["a","b"]) console.log(JSON.parse(require("fs").readFileSync(process.argv[1] + "/" + f + ".canvas", "utf8")).nodes[0].text)' "$T/fu8")" "Contraseña del panel: (guardada en .env)
Llamar a Ana" "| Luz | (guardada en .env) |"; sube fu8; sube fu8 Girasol2024x
  # un .env.local que se va entero: su valor también estaba en el programa
  nuevo fu9; en fu9 "echo DB_PASSWORD=$V > .env.local; git add -f .env.local; echo 'export const db = \"$V\"' > db.js; git add .; git commit -qm uno"; mira fu9 "$(estado --sacar "$T/fu9" .env.local)" "Listo: .env.local ya no está en lo que se sube, tampoco en los commits" "Listo: db.js (línea 1)" "!NO SUBAS" "!$V"; mira fu9-js "$(lee fu9/db.js)" "export const db = process.env." "!$V"; sube fu9
  # en el nombre de la nota o de la rama; los nombres corrientes no se tocan
  nuevo fu10; en fu10 "git switch -qc 'wifi-$V'; printf 'Contraseña: $V\n' > 'Wifi tienda $V.md'; git add .; git commit -qm uno"; mira fu10 "$(estado --sacar "$T/fu10" "Wifi tienda $V.md")" "ahora es «Wifi tienda guardada aparte.md»" "ahora se llama wifi-guardada-aparte" "!NO SUBAS" "!$V"; mira fu10-disco "$(command ls "$T/fu10")" "Wifi tienda guardada aparte.md" "!$V"; mira fu10-env "$(lee fu10/.env)" "# Wifi tienda guardada aparte.md se llamaba Wifi tienda $V.md"; sube fu10
  nuevo fu14; en fu14 "echo x > 'Clave wifi $V.md'; git add .; git commit -qm uno"; ver fu14 "NO SUBAS main" "«Hay claves en Clave wifi •••.md" "!$V"; mira fu14-saca "$(estado --sacar "$T/fu14" "Clave wifi •••.md")" "ahora es «Clave wifi guardada aparte.md»" "!NO SUBAS" "!$V"; sube fu14
  nuevo fu11; en fu11 "echo hola > 'Clave wifi piso 3.md'; mkdir 'Contraseña v2'; echo hola > 'Contraseña v2/nota 2026-12.md'; git add .; git commit -qm uno"; ver fu11 "al subir:   no hay nada que preguntar" "!CLAVE" "!•••"
  # la línea que señala la persona sale aunque no se reconozca, también en el commit; y lo que iba al lado de la que sí se vio
  nuevo fu12; en fu12 "printf 'Panel: usuario rosa, contraseña: $V, antes era Girasol2024x\n\n- Instagram: @latienda Horno4821luz\n' > n.md; git add .; git commit -qm uno"; mira fu12 "$(estado --sacar "$T/fu12" n.md)" "Listo: n.md (línea 1)" "!Girasol2024x"; mira fu12-nota "$(lee fu12/n.md)" "contraseña: (guardada en .env), antes era (guardada en .env)"; mira fu12-tres "$(estado --sacar "$T/fu12" n.md:3)" "Listo: n.md (línea 3)" "Listo también"; mira fu12-luego "$(lee fu12/n.md)" "- Instagram: @latienda (guardada en .env)"; mira fu12-env "$(lee fu12/.env)" "@latienda Horno4821luz"; sube fu12; sube fu12 Girasol2024x; sube fu12 Horno4821luz
  # la que entró al resolver una unión
  nuevo fu13; en fu13 "echo 'Panel: pendiente' > p.md; echo x > l.md; git add .; git commit -qm uno; git push; git switch -qc lado; echo lado > l.md; git commit -qam lado; git switch -q main; echo main > l.md; git commit -qam m; git merge lado; printf 'main\nlado\n' > l.md; echo 'Panel: usuario rosa, contraseña: $V' > p.md; git add .; git commit -q --no-edit"; ver fu13 "NO SUBAS main" "CLAVE: p.md:1" "!$V"; mira fu13-saca "$(estado --sacar "$T/fu13" p.md)" "Listo también" "!NO SUBAS"; n=$((n+1)); [ "$(git -C "$T/fu13" rev-list --count --merges HEAD)" = 1 ] || falla "fu13: se perdió la unión"; sube fu13 ;;
rarezas)
  # lo que cada quien puso en su configuración de git no cambia lo que se ve
  nuevo bo1; en bo1 "git config log.showRoot false; git config log.diffMerges off; git config diff.noprefix true; git config color.ui always; git config log.showSignature true; git config log.follow true; git config diff.external false; printf '$nota' > accesos.md; git add .; git commit -qm uno"; ver bo1 "NO SUBAS main" "CLAVE: accesos.md:3"; mira bo1-saca "$(estado --sacar "$T/bo1" accesos.md)" "Listo también" "!NO SUBAS" "!ERROR"; sube bo1
  git init -q "$T/bo2"; en bo2 "git config log.showRoot false; printf '$nota' > accesos.md; git add .; git commit -qm uno; git remote add origin git@github.com:o/bo2.git"; servidor github.com o/bo2.git; ver bo2 "NO SUBAS main" "!es la primera subida: empieza"; mira bo2-saca "$(estado --sacar "$T/bo2" accesos.md)" "Listo también" "es la primera subida: empieza por main" "!NO SUBAS"; sube bo2
  # iCloud duplica archivos dentro de .git y git se queda mudo: no se dice «no hay nada»
  nuevo bo3; en bo3 "printf '$nota' > accesos.md; git add .; git commit -qm uno; : > .git/refs/remotes/origin/otra"; ver bo3 "NO SUBAS nada: git no puede leer la historia" "git no pudo leer la historia (arriba)" "!no hay nada que preguntar" "!resumen:    todo guardado"; mira bo3-saca "$(estado --sacar "$T/bo3" accesos.md)" "ERROR: no pude terminar (git no pudo leer la historia" "NO SUBAS nada" "!Listo"; igual bo3-nota "$T/bo3/accesos.md" <(printf "$nota")
  # una copia recortada, o de una sola rama y sin red: no se toca ningún commit
  nuevo bo4; git clone -q --depth 1 -b main git@github.com:o/bo4.git "$T/bo4-c" 2>/dev/null; en bo4 "git switch -qc t; printf '$nota' > accesos.md; git add .; git commit -qm uno; git push -q origin t"; en . "git clone -q --depth 1 -b t git@github.com:o/bo4.git bo4-r"; en bo4 'git push -q origin :t'; git -C "$T/bo4-r" rev-parse HEAD > "$T/bo4.id"; mira bo4 "$(estado --sacar "$T/bo4-r" accesos.md)" "ERROR: esta copia no trae la historia completa" "git fetch --unshallow" "!$V"; mira bo4-id "$(git -C "$T/bo4-r" rev-parse HEAD)" "$(cat "$T/bo4.id")"
  nuevo bo5; en . "git clone -q --single-branch -b main git@github.com:o/bo5.git bo5-u"; en bo5-u "git switch -qc t; printf '$nota' > accesos.md; git add .; git commit -qm uno; git push -q origin t; echo 2 >> a; git commit -qam dos; git rev-parse HEAD~1 > ../bo5.id"; mv "$T/srv/github.com/o/bo5.git" "$T/srv/github.com/o/bo5.no"; mira bo5 "$(estado --sacar "$T/bo5-u" accesos.md)" "ERROR: esta copia trae una sola rama y no pude leer el servidor" "NO SUBAS esa rama; corre este comando otra vez con red" "!$V"; n=$((n+1)); git -C "$T/bo5-u" merge-base --is-ancestor "$(cat "$T/bo5.id")" HEAD || falla "bo5: cambió un commit ya subido"
  mv "$T/srv/github.com/o/bo5.no" "$T/srv/github.com/o/bo5.git"; mira bo5-red "$(estado --sacar "$T/bo5-u" accesos.md:3 accesos.md)" "!Listo también"; n=$((n+1)); git -C "$T/bo5-u" merge-base --is-ancestor "$(cat "$T/bo5.id")" HEAD || falla "bo5: con red cambió un commit ya subido"
  # el commit ya está en otro servidor, uno viejo: el de ahora no la recibe
  nuevo bo6; servidor github.com o/viejo.git; en bo6 "git remote add viejo git@github.com:o/viejo.git; printf '$nota' > accesos.md; git add .; git commit -qm uno; git push -q viejo main; echo 2 >> a; git commit -qam dos"; mira bo6 "$(estado --sacar "$T/bo6" accesos.md)" "Listo también" "ya se había subido antes: hay que cambiarla" "!NO SUBAS" "!Quedó solo"; sube bo6 ;;
rarezas2)
  # una rama a medio rebase en otra carpeta no se mueve; la de una carpeta que alguien borró a mano, sí
  nuevo bo7; en bo7 "git switch -qc otra; echo otra >> a; git commit -qam otra; git switch -q main; printf '$nota' > accesos.md; echo uno >> a; git add .; git commit -qm uno; git branch idea; git worktree add -q ../bo7-w idea; cd ../bo7-w; git rebase otra"; mira bo7 "$(estado --sacar "$T/bo7" accesos.md)" "Listo también" "OJO: la rama idea, abierta en" "!$V"; en bo7-w 'printf "1\notra\nuno\n" > a; git add a; GIT_EDITOR=true git rebase --continue'; n=$((n+1)); [ ! -d "$T/bo7/.git/worktrees/bo7-w/rebase-merge" ] || falla "bo7: el rebase de la otra carpeta ya no puede terminar"
  nuevo bo8; en bo8 "git switch -qc trabajo; git worktree add -q ../bo8-m main; cd ../bo8-m; printf '$nota' > accesos.md; git add .; git commit -qm uno; cd ../bo8; git merge -q main; rm -rf ../bo8-m"; mira bo8 "$(estado --sacar "$T/bo8" accesos.md)" "Listo también" "!NO SUBAS"; mira bo8-main "$(git -C "$T/bo8" log -p --format= main)" "(guardada en .env)" "!$V"
  # un .env que es un enlace, un disco lleno, un .git de solo lectura, otro programa usando git
  nuevo bo9; en bo9 "echo T=hola > .env.dev; git add -f .env.dev; git commit -qm c; git push; ln -s .env.dev .env; printf '$nota' > accesos.md; git add accesos.md; git commit -qm uno"; mira bo9 "$(estado --sacar "$T/bo9" accesos.md)" "/bo9/.env.claves, que git no sube" "!$V"; mira bo9-dev "$(lee bo9/.env.dev)" "T=hola" "!$V"
  nuevo bo10; en bo10 "{ printf '$nota'; i=0; while [ \$i -lt 4000 ]; do i=\$((i+1)); echo \"línea de trabajo \$i que solo está aquí\"; done; } > accesos.md; cp accesos.md ../bo10.md"; mira bo10 "$(ulimit -f 80; estado --sacar "$T/bo10" accesos.md)" "ERROR: no pude" "!Listo" "!$V"; igual bo10-nota "$T/bo10/accesos.md" "$T/bo10.md"
  if [ "$(id -u)" != 0 ]; then nuevo bo11; en bo11 "printf '$nota' > accesos.md; git add .; git commit -qm uno; cp accesos.md ../bo11.md; chmod -R u-w .git"; mira bo11 "$(estado --sacar "$T/bo11" accesos.md)" "ERROR: no pude terminar (EACCES). Aquí no me dejan escribir" "con permiso" "!Listo" "!    at "; igual bo11-nota "$T/bo11/accesos.md" "$T/bo11.md"; fi
  nuevo bo12; en bo12 "printf '$nota' > accesos.md; git add .; git commit -qm uno; : > .git/index.lock"; mira bo12 "$(estado --sacar "$T/bo12" accesos.md)" "ERROR: otro programa tiene ocupado git" "No hagas un commit todavía" "!$V"; rm "$T/bo12/.git/index.lock"; mira bo12-otra "$(estado --sacar "$T/bo12" accesos.md)" "!ERROR" "!$V"; sube bo12
  # un gancho de git deja puesto GIT_DIR: se cambia el repo que se pidió y no el otro
  nuevo bo13; nuevo bo14; en bo13 "printf '$nota' > accesos.md; git add .; git commit -qm uno"; en bo14 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git rev-parse HEAD > ../bo14.id"; mira bo13 "$(GIT_DIR="$T/bo14/.git" GIT_WORK_TREE="$T/bo14" GIT_INDEX_FILE="$T/bo14/.git/index" estado --sacar "$T/bo13" accesos.md)" "Listo también" "repo:       $T/bo13" "!$V"; limpio bo13; mira bo14 "$(git -C "$T/bo14" rev-parse HEAD)" "$(cat "$T/bo14.id")"
  # para git, un .env ignorado es desechable: al traer el de otra persona lo pisa. La reserva queda
  nuevo bo15; en bo15 "printf '$nota' > accesos.md"; estado --sacar "$T/bo15" accesos.md >/dev/null; sube bo15; en . "git clone -q git@github.com:o/bo15.git bo15-b"; en bo15-b 'echo B=1 > .env; git add -f .env; git commit -qm env; git push'; en bo15 'git fetch; git merge --no-edit origin/main'; mira bo15 "$(lee bo15/.env)" "B=1" "!$V"; mira bo15-reserva "$(lee bo15/.git/claves-sacadas.env)" "contraseña: $V"
  if [ "$(uname)" = Darwin ]; then                                         # en Mac, «Accesos.md» y «accesos.md» son el mismo archivo, y una tilde puede venir en dos piezas
    nuevo bo16; en bo16 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git mv accesos.md Accesos.md; git commit -qm dos"; mira bo16 "$(estado --sacar "$T/bo16" Accesos.md)" "Listo también" "!NO SUBAS"; sube bo16
    nuevo bo17; "$NODE" -e 'require("fs").writeFileSync(process.argv[1] + "/Panaderi" + "\u0301" + "a.md", "Panel: contraseña: Mercaderes2291\n")' "$T/bo17"; en bo17 "git -c core.precomposeunicode=false add .; git -c core.precomposeunicode=false commit -qm uno"; mira bo17 "$(estado --sacar "$T/bo17" "Panadería.md")" "Listo también" "!NO SUBAS" "!$V"; limpio bo17
  fi ;;
unaorden)
  # una sola orden: mientras haya una clave en un commit, ninguna línea manda subir ni juntar esa rama
  nuevo od1; en od1 "printf -- '- llamar a Ana el lunes\n' > P.md; git add .; git commit -qm o; git push; printf '$nota' > accesos.md; git add .; git commit -qm uno; git switch -qc otra; printf -- '- llamar a Ana el martes\n' > P.md; git commit -qam otra; git switch -q main; printf -- '- llamar a Ana el jueves\n' > P.md; git commit -qam dos; git merge otra"; ver od1 "Termina con «git commit --no-edit», guarda lo demás y NO la subas: lleva una clave en un commit" "!guarda lo demás y sube"
  git init -q "$T/od2"; servidor github.com o/od2.git; en od2 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git remote add origin git@github.com:o/od2.git"; ver od2 "NO SUBAS main" "!es la primera subida"
  nuevo od3; en od3 "mkdir .obsidian; echo {} > .obsidian/app.json; git add .; git commit -qm o; git push; git worktree add -q ../od3-w -b lado; cd ../od3-w; printf '$nota' > accesos.md; git add .; git commit -qm uno"; mira od3 "$(estado "$T/od3-w")" "NO SUBAS lado, ni como copia, ni la juntes con otra rama" "!juntar esta rama con" "!Súbelo" "!súbelo"
  # el comando nombra la carpeta de verdad, y el que falla en una rama abierta en otro sitio dice dónde
  mira od3-orden "$(estado "$T/od3")" "--sacar \"$T/od3-w\" \"accesos.md\"" "!<esa carpeta>"
  # dos archivos pedidos y solo uno delata la clave: sale de los dos
  nuevo od4; en od4 "echo 'const clave = \"$V\"' > a.js; echo 'enviar(\"rosa\", \"$V\")' > c.js"; mira od4 "$(estado --sacar "$T/od4" c.js a.js)" "Listo: c.js (línea 1)" "Listo: a.js (línea 1)" "di «Saqué la contraseña de c.js, a.js" "!CLAVE:" "!$V"; mira od4-c "$(lee od4/c.js)" "enviar(\"rosa\", process.env.CLAVE)"
  # ya se había subido antes: se dice que hay que cambiarla, y nunca «quedó solo en esta computadora»
  nuevo od5; en od5 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git push; echo z >> accesos.md; git commit -qam dos"; mira od5 "$(estado --sacar "$T/od5" accesos.md)" "di «Saqué la contraseña de accesos.md, pero ya se había subido antes: hay que cambiarla. Está en .env" "!Quedó solo" "!$V"
  # repetir la orden de algo que ya salió no asusta: ni error ni «no la encuentro»
  nuevo od6; en od6 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git rm -q accesos.md; git commit -qm dos"; estado --sacar "$T/od6" accesos.md >/dev/null; mira od6 "$(estado --sacar "$T/od6" accesos.md)" "AVISO: accesos.md ya salió antes" "!ERROR"
  # el commit que solo cambió la contraseña se queda con su título; el que solo traía el archivo de claves se va, y se dice
  nuevo od7; en od7 "echo A=$V > .env.local; git add -f .env.local; git commit -qm 'claves: solo esto'; echo z >> a; git commit -qam z"; mira od7 "$(estado --sacar "$T/od7" .env.local)" "Quité un commit que solo traía eso: «claves: solo esto»" "1 SIN SUBIR"; sube od7 ;;
perder)
  # sacar una clave nunca se lleva nada más: la línea entera queda en .env o la nota no se toca
  L=$(for i in 1 2 3 4 5 6 7 8 9 10 11 12 13; do printf 'Pedro acepta pagar 300 al mes y Ana entrega el local en marzo, frase %s. ' $i; done)
  nuevo p1; printf '%s\n' "$L La contraseña del router es: Perro*2024luz y eso es todo." > "$T/p1/n.md"; mira perder-larga "$(estado --sacar "$T/p1" n.md)" "Listo: n.md (línea 1)" "!2024luz"
  mira perder-larga-nota "$(lee p1/n.md)" "$L La contraseña del router es: (guardada en .env) y eso es todo." "!2024luz"; mira perder-larga-env "$(lee p1/.env)" "$L La contraseña del router es: Perro*2024luz y eso es todo."
  printf -- '---\ntitle: Casa\npassword: Perro*2024\n---\n| Servicio | Correo | Contraseña |\n|---|---|---|\n| Netflix | ana@x.com | Gato*2024 |\n' > "$T/p1/f.md"; estado --sacar "$T/p1" f.md >/dev/null; mira perder-campo "$(lee p1/f.md)" "password: (guardada en .env)" "| Netflix | ana@x.com | (guardada en .env) |" "!2024"
  # una nota que solo nombra la cabecera de una llave no tiene la llave; una llave cortada no se toca; una entera sale tal cual
  printf 'La llave empieza con -----BEGIN RSA PRIVATE KEY-----, la tiene Luis.\n\n## Reunión\n%s\n' "$L" > "$T/p1/m.md"; cp "$T/p1/m.md" "$T/m.cp"; mira perder-nombra "$(estado --sacar "$T/p1" m.md)" "AVISO: no veo una clave en m.md"; igual perder-m "$T/p1/m.md" "$T/m.cp"
  printf -- '-----BEGIN RSA PRIVATE KEY-----\nMIIabc\n\n## Reunión\n%s\n' "$L" > "$T/p1/c.md"; cp "$T/p1/c.md" "$T/c.cp"; mira perder-cortada "$(estado --sacar "$T/p1" c.md)" "ERROR: no pude separar la clave en c.md, línea 1. No cambié nada ahí" "!Listo"; igual perder-c "$T/p1/c.md" "$T/c.cp"
  printf 'Del servidor: -----BEGIN RSA PRIVATE KEY-----\nMIIEabc123\nDEFghi456+/\nJKL789==\n-----END RSA PRIVATE KEY-----\nfin\n' > "$T/p1/k.md"; mira perder-llave "$(estado --sacar "$T/p1" k.md)" "Listo: k.md (línea 1 a 5)" "!MIIE"; mira perder-llave-nota "$(lee p1/k.md)" "Del servidor: (guardada en .env)
fin" "!MIIE" "!789"
  mira perder-llave-env "$(sed -n 's/^# línea [0-9]*: //p' "$T/p1/.env" | tail -4)" "MIIEabc123
DEFghi456+/
JKL789==
-----END RSA PRIVATE KEY-----"
  # una clave con espacios sale entera; lo que explica de qué es se queda
  printf 'Contraseña: Sol2024 Mar Azul\n\nContraseña: "Luna2024 Mar"\n\nClave: Rio2024 para el wifi\n\nClave anterior: Cielo2023 / nueva: Ma(r)2025x\n' > "$T/p1/e.md"; estado --sacar "$T/p1" e.md >/dev/null; mira perder-espacios "$(lee p1/e.md)" "Contraseña: (guardada en .env)
" 'Contraseña: "(guardada en .env)"' "Clave: (guardada en .env) para el wifi" "Clave anterior: (guardada en .env) / nueva: (guardada en .env)" "!Mar" "!Azul" "!202"
  # un lienzo de Obsidian se sigue abriendo
  printf '{\n\t"nodes":[\n\t\t{"id":"1","type":"text","text":"Clave: Per\\\\ro2024\\nLlamar a Ana","x":0}\n\t]\n}' > "$T/p1/l.canvas"; mira perder-lienzo "$(estado --sacar "$T/p1" l.canvas)" "Listo: l.canvas (línea 3)" "!ro2024"; mira perder-lienzo-nota "$("$NODE" -p 'JSON.parse(require("fs").readFileSync(process.argv[1], "utf8")).nodes[0].text' "$T/p1/l.canvas")" "Clave: (guardada en .env)
Llamar a Ana" "!2024"
  # un .env que git sí subiría, o en otra codificación, no sirve de escondite
  nuevo p2; en p2 'printf "*.log\n!.env\n" > .gitignore; echo "clave: Perro2024" > n.md; cp n.md ../p2.md'; mira perder-entra "$(estado --sacar "$T/p2" n.md)" "Listo: n.md (línea 1)" "/p2/.env.claves, que git no sube, y ahí quedó «(guardada en .env.claves)»" "!Perro2024"; mira perder-p2 "$(lee p2/n.md)$(lee p2/.env.claves)" "clave: (guardada en .env.claves)" "clave: Perro2024"; mira perder-p2-git "$(git -C "$T/p2" status --porcelain)" "n.md" "!.env"
  nuevo p3; en p3 'printf "\377\376A\0=\0001\0" > .env; echo "clave: Perro2024" > n.md; cp n.md ../p3.md'; mira perder-utf16 "$(estado --sacar "$T/p3" n.md)" "/p3/.env.claves, que git no sube" "!Perro2024"; mira perder-p3 "$(od -An -c "$T/p3/.env" | tr -d " \n")" "377376A\\0=\\01\\0" "!P"
  # tres a la vez sobre la misma nota: ninguna clave vuelve, y no queda ningún turno sin soltar
  nuevo p4; { for i in $(seq 1 400); do echo "- $L"; done; printf 'clave: Perro2024\n\nclave: Gato2025\n\nclave: Lobo2026\n'; } > "$T/p4/n.md"; for i in 401 403 405; do estado --sacar "$T/p4" n.md:$i > "$T/p4-$i" & done; wait; mira perder-turnos "$(cat "$T"/p4-40?)" "n.md (línea 401)" "n.md (línea 403)" "n.md (línea 405)" "!ERROR"; mira perder-dos "$(lee p4/n.md)" "clave: (guardada en .env)" "!202"; mira perder-dos-env "$(lee p4/.env)" "clave: Perro2024" "clave: Gato2025" "clave: Lobo2026"
  printf 'Contraseña: Luna(2024)x\n' > "$T/p1/r.md"; printf 'servicio;clave\nLuz;"Gato;2025x"\n' > "$T/p1/r.csv"; estado --sacar "$T/p1" r.md r.csv >/dev/null; mira perder-signos "$(lee p1/r.md; lee p1/r.csv)" "Contraseña: (guardada en .env)" 'Luz;"(guardada en .env)"' "!2024" "!2025" ;;
mitades)
  # la clave de un commit manda aunque haya cinco .env delante
  nuevo m1; en m1 'echo "<h1>hola</h1>" > index.html; git add .; git commit -qm w; git push; echo "const clave = \"Perro2024\"" > app.js; git add .; git commit -qm app; mkdir web api; for f in .env .env.local .env.production web/.env api/.env; do echo A=1 > $f; done'; ver m1 "CLAVE: app.js:1: parece una contraseña" "¿La saco antes de subir?" "al subir:   NO SUBAS main, ni como copia" "!Sube esa rama" "!Déjalo fuera de lo que guardes"
  # la primera subida de una web a un servidor vacío es main: la primera rama que llega queda como la principal
  servidor github.com o/m2.git; git init -q "$T/m2"; en m2 'echo "<h1>hola</h1>" > index.html; echo {} > vercel.json; git add .; git commit -qm w; git remote add origin git@github.com:o/m2.git'; ver m2 "al subir:   es la primera subida: empieza por main, con «git push -u origin main»" "publica:    todavía nada" "FALTA subir 1 commits" "!guardado-" "!¿Lo pongo en línea?"
  en m2 'git push -u origin main'; ver m2 "resumen:    todo guardado y subido" "publica:    subir a main puede"
  servidor github.com o/m3.git; git init -q "$T/m3"; en m3 'mkdir -p .github/workflows; printf "on: push\njobs:\n  d:\n    steps:\n      - run: netlify deploy --prod\n" > .github/workflows/d.yml; git add .; git commit -qm w; git remote add origin git@github.com:o/m3.git'; ver m3 "PREGUNTA antes de subir nada: la primera subida es main, y esa receta puede poner la web en línea" "!no hay nada que preguntar"
  # con el servidor sin main, falta main
  servidor github.com o/m4.git; git init -q "$T/m4"; en m4 'echo {} > vercel.json; git add .; git commit -qm w; git remote add origin git@github.com:o/m4.git; git push origin main:copia'; ver m4 "FALTA subir main, que todavía no está en el servidor" "¿Lo pongo en línea?" "!todo guardado y subido"
  # «gh repo fork»: lo propio va a origin, no al repo de la otra persona
  nuevo ajeno; servidor github.com o/mio.git; en ajeno 'git remote rename origin upstream; git remote add origin git@github.com:o/mio.git; echo 2 >> a; git commit -qam mio'; ver ajeno "este repo sube a origin, no a upstream" "FALTA subir 1 commits" "!otros:"; en ajeno 'git push origin main'; ver ajeno "resumen:    todo guardado y subido"
  # una unión resuelta pero sin terminar no está guardada, y la orden que da funciona
  nuevo m5; en m5 'git worktree add -q ../m5w -b w; cd ../m5w; echo x > a; git commit -qam x; git push -u origin w; cd ../m5; echo y > a; git commit -qam y; git push origin main; git merge w; git checkout --ours a; git add a'; ver m5 "MERGE A MEDIAS" "ya no quedan dos versiones, así que basta «git commit --no-edit»" "FALTA terminar la unión que está a medias en" "!todo guardado y subido"; en m5 'git commit --no-edit'; ver m5 "FALTA subir 1 commits" "!A MEDIAS"
  # otro proyecto dentro del cerebro: no es un archivo por guardar, y se dice qué hacer con él
  nuevo m6; nuevo m7; en m6 'mkdir .obsidian; echo "{}" > .obsidian/app.json; echo n > n.md; git add .; git commit -qm n; git push; git clone -q git@github.com:o/m7.git pagina'; ver m6 "APARTE: pagina/ es otro proyecto dentro de este. No lo agregues aquí: pon «/pagina/» en .gitignore" "resumen:    todo guardado y subido" "!nuevos:" "!SIN MIRAR"; mira m6-claves "$(estado --claves "$T/m6")" "!pagina"
  en m6 'echo 3 > pagina/b'; ver m6 "APARTE: pagina/ es otro proyecto dentro de este, y aquí no se guarda lo que tiene (1 archivos sin guardar, 0 commits sin subir)" "1 proyecto APARTE"
  # una carpeta sin rama borrada a mano: sus commits se nombran con la orden que los recupera
  nuevo m8; en m8 'git worktree add -q --detach ../m8w; cd ../m8w; echo 1 > trabajo; git add .; git commit -qm t; rm -r ../m8w'; O=$(estado "$T/m8"); mira m8 "$O" "ya no existe y su trabajo no quedó en ninguna rama (1 commits)" "menos lo que está solo en este equipo" "!resumen:    todo guardado y subido"; en m8 "$(printf '%s' "$O" | sed -n 's/.*«\(git branch [^»]*\)».*/\1/p')"; ver m8 "- rama guardado-" "!no quedó en ninguna rama"
  # una rama que main ya recogió no pregunta en cada cierre por lo que hubo en medio de su historia
  nuevo m9; en m9 'git worktree add -q ../m9w -b w; cd ../m9w; echo "clave: Perro2024" > n.md; git add .; git commit -qm uno; echo "clave: (la tiene Ana)" > n.md; git commit -qam dos; cd ../m9; git merge -q --squash w; git commit -qm junta; git push'; ver m9 "al subir:   no hay nada que preguntar" "!CLAVE" "!PARA"; en m9w 'echo x >> n.md'; ver m9 "CLAVE: n.md:1" "(ya está en un commit sin subir)" ;;
uniones)
  # dos versiones de una nota: no se para ni se elige una. Si al juntar se pierde lo que decía la otra, se dice hasta que vuelva
  nuevo u1; en u1 'mkdir .obsidian; echo "{}" > .obsidian/app.json; printf "# Pendientes\n\n- [ ] Revisar la página con Luis antes de que salga en enero\n- [ ] Pagar la luz\n" > "Por hacer.md"; git add .; git commit -qm base; git push; git worktree add -q ../u1w -b w; cd ../u1w; printf "# Pendientes\n\n- [ ] Revisar la página con Luis antes de que salga en febrero, porque Luis viaja\n- [ ] Pagar la luz\n" > "Por hacer.md"; GIT_COMMITTER_DATE=2026-12-20T10:00:00 git commit -qam celular; cd ../u1; printf "# Pendientes\n\n- [ ] Revisar la página con Luis y Marta antes de que salga en enero\n- [ ] Pagar la luz\n" > "Por hacer.md"; git commit -qam aqui; git merge w'
  ver u1 "MERGE A MEDIAS" "Hay dos versiones en Por hacer.md (la de arriba se escribió después). Es una nota: no pares ni preguntes antes" "Termina con «git commit --no-edit», guarda lo demás y sigue lo que dice «al subir». Al final di las dos versiones" "FALTA terminar la unión" "!para y dilo" "!al juntar"
  en u1 'git checkout -q --ours "Por hacer.md"; git add .; git commit -q --no-edit; git push'; ver u1 "FALTA devolver lo que se perdió al juntar dos versiones de Por hacer.md (abajo)" "se perdió lo de la otra, en Por hacer.md: «- [ ] Revisar la página con Luis antes de que salga en febrero, porque Luis viaja» (ya no dice: febrero, viaja). Agrégalo ahora" "!todo guardado y subido"
  L='# Pendientes\n\n- [ ] Revisar la página con Luis y Marta antes de que salga en enero%s\n- [ ] Pagar la luz\n'
  en u1 "printf '$L' ' (la otra versión decía febrero, porque Luis viaja)' > 'Por hacer.md'; git commit -qam suma; git push"; ver u1 "resumen:    todo guardado y subido" "!al juntar"
  # cuando la persona elige y se quita el paréntesis, no vuelve a reclamar
  en u1 "printf '$L' '' > 'Por hacer.md'; git commit -qam eligio; git push"; ver u1 "resumen:    todo guardado y subido" "!al juntar"
  # quedarse con una y agregarle algo también pierde lo de la otra
  nuevo u8; en u8 'echo "salida del horno en enero con Marta" > n.md; git add .; git commit -qm base; git push; git switch -qc w; echo "salida del horno en febrero con Marta" > n.md; git commit -qam w; git switch -q main; echo "salida del horno en marzo con Marta" > n.md; git commit -qam m; git merge w; echo "salida del horno en marzo con Marta (segunda semana)" > n.md; git add .; git commit -q --no-edit; git push'; ver u8 "FALTA devolver lo que se perdió" "«salida del horno en febrero con Marta» (ya no dice: febrero)" "!todo guardado y subido"
  # con varias líneas en el mismo choque, cada una se mira aparte
  nuevo u9; en u9 'printf "pagar la luz en enero con tarjeta\nllamar al banco por la cuenta nueva\n" > n.md; git add .; git commit -qm base; git push; git switch -qc w; printf "pagar la luz en febrero con tarjeta\nllamar al banco por la cuenta vieja\n" > n.md; git commit -qam w; git switch -q main; printf "pagar la luz en marzo con tarjeta\nllamar al banco por la cuenta de Ana\n" > n.md; git commit -qam m; git merge w; printf "pagar la luz en marzo con tarjeta\nllamar al banco por la cuenta el lunes\n" > n.md; git add .; git commit -q --no-edit; git push'; ver u9 "FALTA devolver lo que se perdió" "«pagar la luz en febrero con tarjeta» (ya no dice: febrero)" "!vieja"
  # si escribió una tercera línea, quizá fue a propósito: se dice, pero no falta nada. De una fecha de la ficha, vale la más nueva
  nuevo u6; en u6 'printf -- "---\nupdated: 2026-12-01\n---\nsalida del horno en enero con Marta\n" > n.md; git add .; git commit -qm base; git push; git switch -qc w; printf -- "---\nupdated: 2026-12-20\n---\nsalida del horno en febrero con Marta\n" > n.md; git commit -qam w; git switch -q main; printf -- "---\nupdated: 2026-12-27\n---\nsalida del horno en marzo con Marta\n" > n.md; git commit -qam m; git merge w; printf -- "---\nupdated: 2026-12-27\n---\nsalida del horno sin fecha, con Marta\n" > n.md; git add .; git commit -q --no-edit; git push'; ver u6 "resumen:    todo guardado y subido" "al juntar:  quedó fuera, en n.md: «salida del horno en" "Si no, sigue" "!FALTA" "!2026-12-20"
  nuevo u7; en u7 'printf -- "---\nupdated: 2026-12-01\n---\nhola\n" > n.md; git add .; git commit -qm base; git push; git switch -qc w; printf -- "---\nupdated: 2026-12-20\n---\nhola\n" > n.md; git commit -qam w; git switch -q main; printf -- "---\nupdated: 2026-12-27\n---\nhola\n" > n.md; git commit -qam m; git merge w; git checkout -q --ours n.md; git add .; git commit -q --no-edit; git push'; ver u7 "resumen:    todo guardado y subido" "!al juntar"
  # en código sí se para, y con las dos cosas, cada una con lo suyo
  nuevo u2; en u2 'echo "let a = 1" > a.js; echo hola > n.md; git add .; git commit -qm base; git push; git switch -qc w; echo "let a = 2" > a.js; git commit -qam w; git switch -q main; echo "let a = 3" > a.js; git commit -qam m; git merge w'; ver u2 "En a.js" "resuélvelo solo si es obvio; si no, para y dilo" "!no pares" "!Al final di las dos versiones"
  en u2 'git merge --abort; git switch -q w; echo "hola desde w" > n.md; git commit -qam w2; git switch -q main; echo "hola desde main" > n.md; git commit -qam m2; git merge w'; ver u2 "Hay dos versiones en n.md" "En a.js" "si no, para y dilo"
  # lo que quedó fuera nunca enseña una clave, y lo que juntó otra persona no es asunto de este cierre
  nuevo u3; en u3 'echo "clave: (la tiene Ana)" > n.md; git add .; git commit -qm base; git push; git switch -qc w; echo "clave: Perro2024" > n.md; git commit -qam w; git switch -q main; echo "clave: preguntar a Luis" > n.md; git commit -qam m; git merge w; git checkout -q --ours n.md; git add .; git commit -q --no-edit'; ver u3 "!Perro2024" "!al juntar"
  nuevo u4; en u4 'echo "salida en enero" > n.md; git add .; git commit -qm base; git push; git switch -qc w; echo "salida en febrero" > n.md; git commit -qam w; git switch -q main; echo "salida en marzo" > n.md; git commit -qam m; git merge w; git checkout -q --ours n.md; git add .; GIT_COMMITTER_EMAIL=otra@x.com git commit -q --no-edit'; ver u4 "!al juntar"
  # lo mismo a mitad de un rebase
  nuevo u5; en u5 'echo "salida en enero" > n.md; git add .; git commit -qm base; git push; git switch -qc w; echo "salida en febrero" > n.md; git commit -qam w; git switch -q main; echo "salida en marzo" > n.md; git commit -qam m; git switch -q w; git rebase main'; ver u5 "REBASE A MEDIAS" "Hay dos versiones en n.md" "Termina con «git -c core.editor=true rebase --continue»" ;;
sacar)
  # con el «sí», la clave pasa a .env con su línea completa, sin mostrarse, y la nota se queda sin ella
  nuevo k1; en k1 'printf "# Servicios\n\n| Servicio | Usuario | Contraseña |\n|---|---|---|\n| Netflix | ana@x.com | Perro2024 |\n| Luz | 445566 | solecito99 |\n" > "Servicios de la casa.md"'
  ver k1 "Con su sí no borres nada, que puede ser la única copia: corre este script con --sacar \"$T/k1\" \"Servicios de la casa.md\", que la pasa a .env sin mostrarla"
  mira sacar "$(estado --sacar "$T/k1" "Servicios de la casa.md")" "Listo: Servicios de la casa.md (línea 5, 6)" "di «Saqué las claves de Servicios de la casa.md. Quedaron solo en .env, en esta computadora: pásalas a tu gestor de contraseñas»" "!Perro2024" "!solecito99"
  mira sacar-nota "$(lee "k1/Servicios de la casa.md")" "| Netflix | ana@x.com | (guardada en .env) |" "| Luz | 445566 | (guardada en .env) |" "!Perro2024" "!solecito99"
  mira sacar-env "$(lee k1/.env)" "# línea 5: | Netflix | ana@x.com | Perro2024 |" "# línea 6: | Luz | 445566 | solecito99 |"
  en k1 'git add .'; mira sacar-sube "$(git -C "$T/k1" diff --cached --name-only -z | tr '\0' ' ')" "Servicios de la casa.md" "!.env"; mira sacar-claves "$(estado --claves "$T/k1")" "Nada sospechoso"; ver k1 "al subir:   no hay nada que preguntar" "!CLAVE"
  # un .env que ya existe se conserva; la línea de arriba dice de qué era; las líneas elegidas, solo esas; los finales de Windows quedan igual
  nuevo k2; en k2 'printf "API=1" > .env; printf "Clave del wifi:\r\nPerro2024\r\n\r\nPIN: 4821\r\n" > casa.md'; mira sacar-linea "$(estado --sacar "$T/k2" casa.md:2)" "Listo: casa.md (línea 2)" "«Saqué la contraseña de casa.md. Quedó solo en .env" "!Perro2024"
  mira sacar-antes "$(lee k2/.env)" "API=1
# casa.md" "# línea 2: Clave del wifi: Perro2024" "!4821"; mira sacar-crlf "$(od -An -c "$T/k2/casa.md" | tr -d ' \n')" "wifi:\\r\\n(guard" ".env)\\r\\n\\r\\nPIN:4821\\r\\n"
  mira sacar-resto "$(estado --sacar "$T/k2" casa.md)" "(línea 4)" "!4821"; mira sacar-nada "$(estado --sacar "$T/k2" casa.md)" "AVISO: no veo una clave en casa.md"
  # cualquier lenguaje y también UTF-16; si git sube el .env, usa otro archivo. Lo que está fuera de la carpeta no se toca
  nuevo k3; en k3 "echo \"c = { clave: 'Horno4821luz' }\" > c.rb; printf '\\xff\\xfec\\0l\\0a\\0v\\0e\\0:\\0P\\0e\\0r\\0r\\0o\\0002\\0000\\0002\\0004\\0' > w.md; cp c.rb ../c.rb; cp w.md ../w.md; echo 'clave: Perro2024' > ../ajena.md; cp ../ajena.md ../ajena.cp"
  mira sacar-codigo "$(estado --sacar "$T/k3" c.rb w.md ../ajena.md nada.md)" "Listo: c.rb (línea 1). El valor está en" "como CLAVE, y ahí ahora dice \${CLAVE}" "Listo: w.md (línea 1)" "ajena.md está fuera de esta carpeta" "no encuentro nada.md" "!Horno4821luz" "!Perro2024"; mira sacar-c.rb "$(lee k3/c.rb)" "c = { clave: '\${CLAVE}' }"; mira sacar-w.md "$(iconv -f UTF-16 -t UTF-8 "$T/k3/w.md")" "clave:(guardada en .env)"; mira sacar-k3-env "$(lee k3/.env)" "CLAVE=Horno4821luz" "# línea 1: clave:Perro2024"; igual sacar-ajena "$T/ajena.md" "$T/ajena.cp"
  nuevo k4; en k4 'echo A=1 > .env; git add -f .env; git commit -qm e; echo "clave: Perro2024" > n.md; cp n.md ../n.md'; mira sacar-envengit "$(estado --sacar "$T/k4" n.md)" "/k4/.env.claves, que git no sube" "NO SUBAS main" "«Hay claves en .env. ¿Las saco antes de subir?»" "di «Saqué la contraseña de n.md. Quedó solo en .env.claves" "!Perro2024"; mira sacar-k4 "$(lee k4/n.md)$(lee k4/.env)" "(guardada en .env.claves)" "A=1" "!Perro2024"; sale 1 --sacar "$T/k4" n.md; sale 1 --sacar "$T/k4"
  # sin git también; desde otra carpeta de trabajo, el .env es el de la principal, que no se quita
  mkdir "$T/k5"; echo 'tarjeta 4242 4242 4242 4242 vence 12/28' > "$T/k5/n.md"; mira sacar-singit "$(estado --sacar "$T/k5" n.md)" "«Saqué el número de tarjeta de n.md. Quedó solo en .env, en esta computadora: pásalo a" "!4242"; mira sacar-tarjeta "$(lee k5/n.md)" "tarjeta (guardada en .env) vence 12/28"; mira sacar-luego "$(estado "$T/k5")" ".gitignore: /.env"
  nuevo k6; en k6 'git worktree add -q ../k6w -b w; echo "usuario ana, clave Perro2024" > ../k6w/n.md'; mira sacar-aparte "$(estado --sacar "$T/k6w" n.md)" "/k6/.env, que git no sube"; mira sacar-k6 "$(lee k6/.env)" "usuario ana, clave Perro2024"; mira sacar-k6w "$(lee k6w/n.md)" "usuario ana, clave (guardada en .env)"; ver k6 "!.env" "!CLAVE" ;;
candado)
  # lo que la foto pide preguntar, git no lo deja salir: ni la principal, ni otra rama, ni con otro commit encima; lo demás sí sube, y se quita solo
  nuevo l1; en l1 "printf '$nota' > accesos.md; git add .; git commit -qm uno"; ver l1 "candado:    puesto" "tampoco en otra rama" "NO SUBAS main"
  mira l1-no "$(git -C "$T/l1" push origin main 2>&1)" "CANDADO: no se subió nada" "--no-verify" "!$V"; en l1 'git push origin main:otra; echo x > b; git add b; git commit -qm dos; git push; git push origin HEAD:tres'; nollega l1
  en l1 'git worktree add -q ../l1w -b lado origin/main; cd ../l1w; echo y > c; git add c; git commit -qm lado; git push -q -u origin lado'; llega l1 lado lado
  estado --sacar "$T/l1" accesos.md > /dev/null; n=$((n+1)); [ ! -e "$T/l1/.git/candado" ] && [ ! -e "$T/l1/.git/hooks/pre-push" ] || falla "l1: el candado sigue puesto"; sube l1; llega l1
  # sin git de por medio no guarda nada fuera de .git, y sus archivos no los lee otra persona del equipo
  nuevo l2; en l2 "printf '$nota' > accesos.md"; estado "$T/l2" > /dev/null; mira l2-permisos "$(find "$T/l2/.git/candado" -type f -perm +077 2>/dev/null; git -C "$T/l2" status --porcelain)" "?? accesos.md" "!candado"; en l2 'git add .; git commit -qm uno; git push'; nollega l2
  # una clave corta va por su línea entera: «4821» en otra parte no frena nada
  nuevo l3; en l3 'echo "PIN: 4821" > pin.md; echo "pedido 4821 entregado" > p.md; git add p.md; git commit -qm p'; estado "$T/l3" > /dev/null; en l3 'git push'; llega l3; en l3 'git add .; git commit -qm q; git push'; nollega l3 "PIN: 4821"
  # un pre-push que ya tenía el proyecto no se toca
  nuevo l4; en l4 "printf '#!/bin/sh\nexit 0\n' > .git/hooks/pre-push; chmod +x .git/hooks/pre-push; cp .git/hooks/pre-push ../l4.cp; printf '$nota' > accesos.md"; ver l4 "!candado:" "CLAVE: accesos.md"; igual l4-suyo "$T/l4/.git/hooks/pre-push" "$T/l4.cp"
  # la clave que ya está en el servidor no lo cierra todo: se dice que hay que cambiarla y lo demás sube
  nuevo l5; en l5 "printf '$nota' > accesos.md; git add .; git commit -qm uno; git push; echo x > b; git add b; git commit -qm dos"; ver l5 "!candado:"; en l5 'git push'; llega l5
  # en el título de un cambio y en el nombre de una rama también
  nuevo l6; en l6 "echo x > b; git add b; git commit -qm 'la clave del panel es: $V'"; estado "$T/l6" > /dev/null; en l6 'git push; git push origin HEAD:otra'; nollega l6 ;;
dejar)
  # con un «no es una clave» se recuerda, no se vuelve a preguntar y se puede subir; si cambia el valor, se pregunta otra vez
  nuevo d1; en d1 "printf '$nota' > accesos.md; git add .; git commit -qm uno"; ver d1 "--dejar \"$T/d1\" \"accesos.md\""
  mira d1-deja "$(estado --dejar "$T/d1" accesos.md)" "!NO SUBAS" "!candado:" "!$V"; ver d1 "!CLAVE" "resumen:    FALTA subir 1 commits"; en d1 'git push'; mira d1-sube "$(git --git-dir="$T/srv/github.com/o/d1.git" show main:accesos.md)" "$V"
  mira d1-oculto "$(cat "$T/d1/.git/claves-sacadas.env" 2>/dev/null)" "# dejada: " "!$V"; en d1 "printf '# Accesos\n\n- Panel: usuario rosa, contraseña: Girasol2024x\n' > accesos.md"; ver d1 "CLAVE: accesos.md"
  # dejar una no deja las otras
  nuevo d2; en d2 "printf '$nota' > accesos.md; echo 'clave: Girasol2024x' > b.md; git add .; git commit -qm uno"; mira d2 "$(estado --dejar "$T/d2" accesos.md)" "NO SUBAS" "CLAVE: b.md" "!CLAVE: accesos.md"; sale 1 --dejar "$T/d2" nada.md
  # la carpeta antes de la orden vale igual, y una orden que no existe se dice
  mira d2-reves "$(estado "$T/d2" --dejar b.md)" "Listo: no vuelvo a preguntar por b.md" "!CLAVE" "!candado:"; mira d2-otra "$(estado --borrar "$T/d2")" "ERROR: no conozco «--borrar»"; nuevo d3; en d3 "printf '$nota' > accesos.md"; mira d3-reves "$(estado "$T/d3" --sacar accesos.md)" "Listo: accesos.md (línea 3)"; en d3 "git add ."; mira d3-claves "$(estado "$T/d3" --claves)" "Nada sospechoso" ;;
dudas)
  # lo que ya se sacó y vuelve a salir en otra nota: con «sí» se saca, con «no» se queda, y ninguna de las dos respuestas se olvida
  nuevo q1; en q1 "printf 'Contraseña del wifi: micasabonita\n' > casa.md; echo 'Ana ya sabe: micasabonita' > diario.md; echo 'Compré micasabonita, la revista' > hoy.md; git add .; git commit -qm uno"; estado --sacar "$T/q1" casa.md > /dev/null
  ver q1 "CLAVE: diario.md:1: lo mismo que ya saqué" "CLAVE: hoy.md:1: lo mismo que ya saqué" "NO SUBAS main" "!micasabonita"; estado --dejar "$T/q1" hoy.md > /dev/null; ver q1 "CLAVE: diario.md:1" "!CLAVE: hoy.md" "NO SUBAS main"
  mira q1-saca "$(estado --sacar "$T/q1" diario.md)" "Listo: diario.md (línea 1)" "!CLAVE" "!NO SUBAS"; mira q1-notas "$(lee q1/diario.md)$(lee q1/hoy.md)" "Ana ya sabe: (guardada en .env)" "Compré micasabonita, la revista" ;;
nombres)
  # una carpeta con la clave en el nombre cambia entera, con lo que git no mira; lo que apunta a ella sigue funcionando después
  nuevo n1; en n1 "echo '.env' > .gitignore; mkdir 'Web (clave $V)'; echo 1 > 'Web (clave $V)/uno.md'; echo 2 > 'Web (clave $V)/dos.md'; echo A=1 > 'Web (clave $V)/.env'; git add .; git commit -qm uno"
  ver n1 "CLAVE: Web (clave •••)/: el nombre de la carpeta lleva una clave" "NO SUBAS main" "!$V"; mira n1-saca "$(estado --sacar "$T/n1" "Web (clave •••)")" "ahora es «Web (clave guardada aparte)»" "di «Saqué la clave del nombre de una carpeta" "!NO SUBAS" "!$V"
  mira n1-disco "$(cd "$T/n1"; find . -path ./.git -prune -o -type f -print | sort | tr '\n' ' ')" "./Web (clave guardada aparte)/.env" "./Web (clave guardada aparte)/dos.md" "./Web (clave guardada aparte)/uno.md" "!$V"; mira n1-env "$(lee n1/.env)" "$V"; sube n1
  # si ya está en el servidor, cambiarle el nombre no la quita: hay que cambiar la clave
  nuevo n2; en n2 "mkdir 'Web (clave $V)'; echo 1 > 'Web (clave $V)/uno.md'; git add .; git commit -qm uno; git push; echo 2 > 'Web (clave $V)/dos.md'; git add .; git commit -qm dos"; mira n2 "$(estado --sacar "$T/n2" "Web (clave •••)")" "servidor" "cambi" "!$V"
  # el nombre de una rama
  nuevo n3; en n3 "git switch -q -c 'clave-wifi-$V'; echo x > b; git add b; git commit -qm b"; ver n3 "CLAVE: el nombre de la rama" "NO SUBAS" "--sacar \"$T/n3\" \"el nombre de la rama\"" "!$V"; mira n3-saca "$(estado --sacar "$T/n3" "el nombre de la rama")" "Listo" "di «Saqué la clave del nombre de la rama" "!NO SUBAS" "!$V"; mira n3-rama "$(git -C "$T/n3" branch --format='%(refname:short)' | tr '\n' ' ')" "clave-wifi-" "!$V"; sube n3
  # las ramas de todos los días no la llevan
  for r in feature/clave-primaria fix-token-refresh wifi-setup-2026 matias/clave-api-v2 release-2026.12.27 pin-node-22; do nuevo "nr"; en nr "git switch -q -c '$r'; echo x > b; git add b; git commit -qm b"; ver nr "!CLAVE" "!candado:"; rm -rf "$T/nr" "$T/srv/github.com/o/nr.git"; done ;;
paginas)
  # en el programa de una página la clave no se tacha en silencio; en su texto, sí
  nuevo w1; en w1 "printf '<html><body><p>Clave del wifi: Girasol2024x</p></body></html>\n' > a.html; printf '<html><script>\nconst clave = \"$V\";\n</script></html>\n' > b.html"; mira w1 "$(estado --sacar "$T/w1" a.html b.html)" "antes de subir: b.html usaba la clave en su programa" "!a.html usaba" "!$V" "!Girasol2024x"
  # un programa sin extensión es un programa, y una nota de TextEdit, una nota
  nuevo w2; en w2 "printf '#!/bin/bash\nPASSWORD=$V\necho \"entro con \$PASSWORD\"\n' > respaldo; printf 'FROM node\nENV DB_PASSWORD=Girasol2024x\n' > Dockerfile"; mira w2 "$(estado --sacar "$T/w2" respaldo Dockerfile)" "Listo: " "antes de subir: " "!$V" "!Girasol2024x"; mira w2-queda "$(lee w2/respaldo)$(lee w2/Dockerfile)" "!(guardada en .env)" "!$V" "!Girasol2024x"
  nuevo w3; en w3 "printf '{\\\\rtf1 Clave: $V\\\\\nLlamar a Ana}' > Wifi.rtf"; mira w3 "$(estado --sacar "$T/w3" Wifi.rtf)" "Listo: Wifi.rtf" "!termina tú el arreglo"; mira w3-nota "$(lee w3/Wifi.rtf)" "Clave: (guardada en .env)\\" "Llamar a Ana" "!$V"
  # la clave de un complemento de Obsidian: su archivo se queda en el equipo, entero, y no se sube
  nuevo w4; en w4 "mkdir -p .obsidian/plugins/x .obsidian/plugins/y; echo '{}' > .obsidian/app.json; echo '{\"apiKey\": \"sk-proj-abcdefghij1234567890ABCDEFGH\"}' > .obsidian/plugins/x/data.json; echo '{\"tema\": \"claro\"}' > .obsidian/plugins/y/data.json; cp .obsidian/plugins/x/data.json ../w4.cp; git add .; git commit -qm uno"
  estado --sacar "$T/w4" .obsidian/plugins/x/data.json > /dev/null; igual w4-entero "$T/w4/.obsidian/plugins/x/data.json" "$T/w4.cp"; sube w4 abcdefghij1234567890; mira w4-otro "$(git -C "$T/w4" ls-files | tr '\n' ' ')" ".obsidian/plugins/y/data.json" "!plugins/x"
  # formas de anotarla en Obsidian
  nuevo w5; en w5 "printf 'clave:: $V\n' > a.md; printf '> [!key] Clave del wifi\n> $V\n' > b.md; printf -- '- Clave\n  - $V\n' > c.md"; ver w5 "CLAVE: a.md:1" "CLAVE: b.md:2" "CLAVE: c.md:2" "!$V"; mira w5-saca "$(estado --sacar "$T/w5" todas)" "Listo: " "!$V"; sube w5 ;;
marcas)
  # Obsidian Git guarda la nota con las marcas del choque adentro: se dice, y no se da por terminado
  nuevo mm; en mm 'printf "uno\n<<<<<<< HEAD\ncita el 3\n=======\ncita el 4\n>>>>>>> otra\nfin\n" > Citas.md; git add .; git commit -qm x'; ver mm "DOS VERSIONES: Citas.md tiene adentro las marcas de un choque" "FALTA resolver las dos versiones de Citas.md (arriba)"; en mm 'git push'; ver mm "FALTA resolver las dos versiones de Citas.md" "!todo guardado y subido"
  nuevo mg; en mg 'printf "Así se ve un choque:\n\n\`\`\`\n<<<<<<< HEAD\na\n=======\nb\n>>>>>>> otra\n\`\`\`\n" > guia.md; git add .; git commit -qm x; git push'; ver mg "!DOS VERSIONES" "resumen:    todo guardado y subido"
  # cambiar el nombre a unas notas no es borrarlas
  nuevo mr; en mr 'for i in 1 2 3 4; do echo "nota $i" > n$i.md; done; git add .; git commit -qm x; git push; for i in 1 2 3 4; do mv n$i.md "Reunión $i.md"; done'; ver mr "!CUIDADO"; en mr 'rm "Reunión 1.md" "Reunión 2.md" "Reunión 3.md"'; ver mr "CUIDADO: 3 archivos"
  # la fecha de la ficha no cuenta como algo perdido, y una rama que ya está en el servidor no se propone otra vez
  nuevo mf; en mf 'printf -- "---\nupdated: 2026-12-01 09:00\n---\nleche\n" > P.md; git add .; git commit -qm base; git push; git switch -qc w; printf -- "---\nupdated: 2026-12-02 10:30\n---\nleche\npan\n" > P.md; git commit -qam w; git switch -q main; printf -- "---\nupdated: 2026-12-03 11:45\n---\nhuevos\nleche\n" > P.md; git commit -qam m; git merge w; printf -- "---\nupdated: 2026-12-03 11:45\n---\nhuevos\nleche\npan\n" > P.md; git add .; git commit -q --no-edit'; ver mf "!FALTA devolver"
  # lo que Obsidian cambia solo no necesita que nadie elija
  nuevo mo; en mo 'mkdir .obsidian; echo "{\"a\":0}" > .obsidian/workspace.json; git add .; git commit -qm base; git push; git switch -qc w; echo "{\"a\":1}" > .obsidian/workspace.json; git commit -qam w; git switch -q main; echo "{\"a\":2}" > .obsidian/workspace.json; git commit -qam m; git merge w'; ver mo ".obsidian/workspace.json lo cambia solo el programa: no hay nada que elegir ni que preguntar" 'git checkout --ours -- ".obsidian/workspace.json"' "!si no, para y dilo" ;;
candado2)
  # Obsidian Git en automático: guarda todo e intenta subir. Con el candado puesto no sale la clave, esté escrita como esté escrita, la muevan o le cambien el nombre
  k1() { nuevo "$1"; printf "$3" > "$T/$1/$2"; estado "$T/$1" > /dev/null; app "$1"; mira "$1-frenada" "$(lee push)" "CANDADO"; nollega "$1" "$4"; }
  k1 k1a Panel.md 'Clave del wifi: Perro*2024\n' 'Perro.2024'; k1 k1b Subs.md '| Servicio | Contraseña |\n| --- | --- |\n| Netflix | Casa*2024 |\n' 'Casa.2024'; k1 k1c Local.md 'PIN del local: 4821\n' 'PIN del local: 4821'
  nuevo k2; en k2 "printf 'Netflix: ana / Girasol2024x\n' > Contraseñas.md; echo 'Hoy le pasé Girasol2024x a Ana' > diario.md"; estado "$T/k2" > /dev/null; en k2 'mkdir P; mv Contraseñas.md "P/Mis cosas.md"'; app k2; nollega k2 Girasol2024x
  nuevo k3; { printf '\377\376'; printf "Contraseña del wifi: $V\r\n" | iconv -f UTF-8 -t UTF-16LE; } > "$T/k3/Wifi.md"; printf 'Contrase\361a: girasol\r\n' > "$T/k3/Casa.md"; perl -e 'print "%PDF-1.4\n", ("x" x 78 . "\n") x 113, "stream\n\0\1\2\3\nendstream\n"' > "$T/k3/factura.pdf"; ver k3 "CLAVE: Wifi.md" "CLAVE: Casa.md" "candado:    puesto"
  app k3; mira k3-frenada "$(lee push)" "CANDADO"; n=$((n+1)); git --git-dir="$T/srv/github.com/o/k3.git" ls-tree -r --name-only main | grep -q 'Wifi\|Casa' && falla "k3: la nota de Windows subió"
  nuevo k4; en k4 "echo 'PIN de la alarma: 4821' > Casa.md; echo '- [ ] Avisar a Ana, clave: girasol' > T.md"; estado "$T/k4" > /dev/null; en k4 "echo 'PIN de la alarma: 4821 (se lo di a Ana)' > Casa.md; echo '- [x] Avisar a Ana, clave: girasol' > T.md"; app k4; nollega k4 'alarma: 4821'; nollega k4 'clave: girasol'
  # mover una tarjeta de un lienzo no la cambia: ni se escapa del candado ni se vuelve a preguntar por ella
  lienzo() { printf '{\n\t"nodes":[\n\t\t{"id":"a1","type":"text","text":"Clave del wifi: girasol","x":%s,"y":0,"width":250,"height":60}\n\t],\n\t"edges":[]\n}' "$1" > "$T/k5/Plano.canvas"; }
  nuevo k5; lienzo 0; estado "$T/k5" > /dev/null; lienzo 40; app k5; nollega k5 'wifi: girasol'; estado --dejar "$T/k5" Plano.canvas > /dev/null; app k5; lienzo 80; ver k5 "!CLAVE"; app k5; mira k5-sube "$(lee push)" "!CANDADO"
  # un servidor nuevo, una rama que se borró allá, un .git duplicado por iCloud y cientos de copias automáticas sin subir: sigue cerrado
  nuevo k6; en k6 "printf '$nota' > accesos.md; git add .; git commit -qm dos; git push"; servidor github.com o/k6b.git; en k6 'git remote set-url origin git@github.com:o/k6b.git'; estado "$T/k6" > /dev/null; en k6 'git push -u origin main'; nollega k6b
  nuevo k7; en k7 "git switch -q -c idea; printf '$nota' > accesos.md; git add .; git commit -qm i; git push -u origin idea; git switch -q main"; git --git-dir="$T/srv/github.com/o/k7.git" branch -q -D idea; estado "$T/k7" > /dev/null; en k7 'git push origin idea'; nollega k7
  nuevo k8; en k8 "printf '$nota' > accesos.md"; estado "$T/k8" > /dev/null; en k8 "cp .git/refs/remotes/origin/main '.git/refs/remotes/origin/main 2'"; app k8; mira k8-frenada "$(lee push)" "CANDADO"; nollega k8
  nuevo k9; en k9 "printf '$nota' > accesos.md; git add .; git commit -qm dos"; perl -e 'my $d = shift; for my $i (1..505) { my $t = "nota $i\n"; print "commit refs/heads/main\ncommitter R <r\@r> ", 1766000000 + $i * 600, " +0000\ndata 2\nv\n\n", $i == 1 ? "from $d\n" : "", "M 100644 inline diario.md\ndata ", length $t, "\n$t\n" }' "$(git -C "$T/k9" rev-parse HEAD)" | git -C "$T/k9" fast-import --quiet --force; en k9 'git reset -q --hard'; ver k9 "candado:    puesto" "NO SUBAS"; app k9; nollega k9
  # la misma clave en otra nota se nombra; un correo que lleva la palabra adentro no se frena
  nuevo kn; en kn "printf 'Contraseña del wifi: panaderiarosa\n' > Local.md; echo 'Escribir a hola@panaderiarosa.example' > Pedidos.md; echo 'La del panel: contraseña $V' > a.md; echo 'Hoy le pasé $V a Ana' > otra.md"; ver kn "CLAVE: otra.md:1: parece una contraseña, la misma que está en otro sitio" "!CLAVE: Pedidos.md"; en kn 'git add Pedidos.md; git commit -qm p; git push'; llega kn
  # ya contestó, y otra carpeta de trabajo no se puede leer: no se queda cerrado para siempre
  nuevo kw; en kw "git worktree add -q ../kw-idea -b idea; echo 'Código del curso: clave ABC12345' > p.md"; mv "$T/kw" "$T/kw nuevo"; mv "$T/srv/github.com/o/kw.git" "$T/srv/github.com/o/kw nuevo.git"; en "kw nuevo" "git remote set-url origin 'git@github.com:o/kw nuevo.git'"; estado "$T/kw nuevo" > /dev/null; app "kw nuevo"; mira kw-frenada "$(lee push)" "CANDADO"; estado --dejar "$T/kw nuevo" p.md > /dev/null; app "kw nuevo"; mira kw-sube "$(lee push)" "!CANDADO"
  # una etiqueta se queda en el commit viejo: pasa al limpio, con su mensaje también limpio. Si ya está en el servidor, se dice
  nuevo kt; en kt "printf '$nota' > p.md; git add .; git commit -qm dos; git tag liviana; git tag -a v1 -m 'Primera, contraseña: $V'; echo x > x; git add x; git commit -qm tres; git tag despues; git tag vieja main~2"; mira kt "$(estado --sacar "$T/kt" p.md)" "Listo: las etiquetas" "!$V"
  for t in liviana v1 despues vieja; do n=$((n+1)); git -C "$T/kt" merge-base --is-ancestor $t main || falla "kt: la etiqueta $t no pasó al commit limpio"; done; en kt 'git push origin main; git push --tags'; nollega kt; n=$((n+1)); [ "$(git --git-dir="$T/srv/github.com/o/kt.git" tag | grep -c .)" = 4 ] || falla "kt: no subieron las cuatro etiquetas"
  nuevo ku; en ku "printf '$nota' > p.md; git add .; git commit -qm dos; git tag v2; git push origin v2"; mira ku "$(estado --sacar "$T/ku" p.md)" "OJO: " "v2" "hay que cambiarla" "!$V" ;;
nombres2)
  disco() { (cd "$T/$1"; find . -path ./.git -prune -o -type f ! -path ./.env -print | sort | tr '\n' ' '); }
  # dos fotos que solo se distinguen por su clave: ninguna pisa a la otra, y cada enlace sigue a la suya
  nuevo x1; en x1 "echo SOL > 'Router clave Sol2024x.jpg'; echo LUNA > 'Router clave Luna2024x.jpg'; printf '1: ![[Router clave Sol2024x.jpg]]\n2: ![[Router clave Luna2024x.jpg]]\n' > R.md"; mira x1 "$(estado --sacar "$T/x1" todas)" "Listo: " "!Sol2024x" "!Luna2024x"
  mira x1-enlaces "$(cd "$T/x1"; grep -o '\[\[[^]]*' R.md | sed 's/^\[\[//' | while IFS= read -r f; do cat "$f"; done | tr '\n' ' ')" "SOL LUNA"; sube x1 Sol2024x
  # la que la herramienta ya había limpiado ayer tampoco se pisa
  nuevo x2; en x2 "mkdir L; echo ayer > 'L/Clave wifi (guardada aparte).md'; git add .; git commit -qm a; git push; mv L 'L (clave $V)'; echo hoy > 'L (clave $V)/Clave wifi (Rio2024x).md'"; estado --sacar "$T/x2" todas > /dev/null; mira x2 "$(cd "$T/x2"; cat L*/*.md | sort | tr '\n' ' ')" "ayer hoy"
  # le ponen la clave en el nombre a lo que ya estaba en el servidor: agregado o en un commit también se ve
  nuevo x3; en x3 "mkdir Local; echo plano > Local/plano.md; printf '# Wifi\nRed del local\nPedirle el cable a Luis\n' > Wifi.md; git add .; git commit -qm n; git push; mv Wifi.md 'Clave wifi $V.md'; mv Local 'Local (clave Girasol2024x)'; git add -A"
  mira x3-agregado "$(estado --claves "$T/x3")" "Clave wifi •••" "Local (clave •••)/" "!Nada sospechoso" "!$V"; ver x3 "CLAVE: Clave wifi •••" "candado:    puesto"; en x3 'git commit -qm "vault backup"'; ver x3 "NO SUBAS" "CLAVE: Local (clave •••)/" "!Girasol2024x"; estado --sacar "$T/x3" todas > /dev/null; sube x3; nollega x3 Girasol2024x
  # moverla de carpeta, con el nombre que el servidor ya tiene, no vuelve a preguntar
  nuevo x4; en x4 "echo r > 'Router clave $V.jpg'; git add .; git commit -qm r; git push; mkdir Fotos; git mv 'Router clave $V.jpg' Fotos/; printf '![[Router clave $V.jpg]]\n' > Local.md; git add ."; ver x4 "!CLAVE" "!NO SUBAS"; mira x4-claves "$(estado --claves "$T/x4")" "Nada sospechoso"
  nuevo x9; en x9 "echo p > 'Pedido 4821.md'; git add .; git commit -qm p; git push; mkdir 'Alarma (PIN 4821)'; echo a > 'Alarma (PIN 4821)/a.md'"; ver x9 "CLAVE: Alarma (PIN •••)/"
  # el enlace a una foto que se queda como está no cambia
  nuevo x5; en x5 "echo r > 'Router clave $V.jpg'; git add .; git commit -qm r; git push; printf 'Panel: contraseña: Girasol2024x\n\n![[Router clave $V.jpg]]\n' > Local.md"; estado --sacar "$T/x5" Local.md > /dev/null; mira x5 "$(lee x5/Local.md)" "[[Router clave $V.jpg]]" "!Girasol2024x"
  # git ocupado a mitad de camino: repetir la orden termina el trabajo
  nuevo x6; en x6 "mkdir 'L (clave $V)'; echo uno > 'L (clave $V)/uno.md'; git add .; git commit -qm v; touch .git/index.lock"; mira x6 "$(estado --sacar "$T/x6" "L (clave •••)/")" "corre este comando otra vez"; rm -f "$T/x6/.git/index.lock"; mira x6-otra "$(estado --sacar "$T/x6" "L (clave •••)/")" "!no encuentro" "!ERROR"; mira x6-agregado "$(git -C "$T/x6" ls-files)" "L (clave guardada aparte)/uno.md" "!$V"; sube x6
  nuevo x7; en x7 "echo red > 'Clave wifi $V.md'; git add .; mv 'Clave wifi $V.md' 'Wifi del local.md'"; mira x7 "$(estado --sacar "$T/x7" todas)" "!no encuentro" "!$V"; ver x7 "!NO SUBAS" "!CLAVE"
  # el segundo nombre no se dejó cambiar: al repetir, cada cosa se queda con el nombre que ya tiene en el disco
  nuevo x8; en x8 "mkdir c; echo w > 'Aulas clave $V.md'; echo r > 'c/Router clave Girasol2024x.md'; git add .; git commit -qm v; chmod 555 c"; mira x8 "$(estado --sacar "$T/x8" todas)" "ERROR: no pude cambiar el nombre de «c/Router clave •••.md»" "Pide que lo cierren" "!$V"; chmod 755 "$T/x8/c"; estado --sacar "$T/x8" todas > /dev/null
  mira x8-otra "$(git -C "$T/x8" status --porcelain; disco x8)" "Aulas clave guardada aparte.md" "!aparte 2" "! D " "!$V"; sube x8 ;;
nombres3)
  # la primera copia dejó fuera una carpeta por su nombre: con el «sí» cambia, y la foto dice que ya puede entrar
  mkdir -p "$T/y1/.obsidian" "$T/y1/L (clave $V)"; echo '{}' > "$T/y1/.obsidian/app.json"; echo nota > "$T/y1/L (clave $V)/n.md"; echo foto > "$T/y1/Router clave Girasol2024x.jpg"; estado "$T/y1" | sed -n 's/^    \.gitignore: //p' > "$T/y1.ig"; mv "$T/y1.ig" "$T/y1/.gitignore"; servidor github.com o/y1.git; en y1 'git init -q; git remote add origin git@github.com:o/y1.git; git add -A; git commit -qm uno; git push -u origin main'; nollega y1
  mira y1 "$(estado --sacar "$T/y1" "L (clave •••)/" "Router clave •••.jpg")" "Listo: " "!no encuentro"; ver y1 "Ya no les veo una clave" "L (clave guardada aparte)" "!$V"
  # sin git también cambia la carpeta entera, con lo que la nombra
  mkdir -p "$T/y8/L (clave $V)"; echo h > "$T/y8/L (clave $V)/h.md"; echo "[ver](L%20(clave%20$V)/h.md) y [[L (clave $V)/h]]" > "$T/y8/n.md"; mira y8 "$(estado --sacar "$T/y8" todas)" "Listo: " "!$V"; mira y8-queda "$(lee y8/n.md)$(lee "y8/L (clave guardada aparte)/h.md")" "](L%20(clave%20guardada%20aparte)/h.md)" "[[L (clave guardada aparte)/h]]" "!$V"
  # una segunda rama cuando «…-guardada-aparte» ya existe
  nuevo y2; en y2 "git switch -q -c clave-wifi-$V; echo x > b; git add b; git commit -qm b"; estado --sacar "$T/y2" "el nombre de la rama" > /dev/null; en y2 "git switch -q main; git switch -q -c clave-wifi-Girasol2024x; echo y > c; git add c; git commit -qm c"; mira y2 "$(estado --sacar "$T/y2" "el nombre de la rama")" "Listo: " "-2" "!Girasol2024x"; ver y2 "!NO SUBAS"
  # la carpeta del proyecto lleva la clave en el nombre: la orden que se imprime, con sus puntos, funciona
  nuevo y3; mv "$T/y3" "$T/L (clave $V)"; en "L (clave $V)" "echo 'Panel: contraseña: Girasol2024x' > P.md"; mira y3 "$(estado --sacar "$T/L (clave •••)" P.md)" "Listo: P.md" "!no existe la carpeta" "!$V"
  nuevo y4; en y4 "mkdir 'Web (clave $V)'; cd 'Web (clave $V)'; git init -q; echo h > i.html; git add .; git commit -qm w"; ver y4 "pon «/Web (clave *)/»" "!$V"
  # con una unión a medias no se cambia ningún nombre: después no habría cómo cerrarla
  nuevo y5; en y5 "mkdir 'L (clave $V)'; echo base > 'L (clave $V)/P.md'; git add .; git commit -qm b; git switch -q -c w; echo w > 'L (clave $V)/P.md'; git commit -qam w; git switch -q main; echo m > 'L (clave $V)/P.md'; git commit -qam m; git merge w"; mira y5 "$(estado --sacar "$T/y5" "L (clave •••)/")" "AVISO: hay una unión a medias, así que no cambié ningún nombre" "!$V"
  en y5 "echo 'm y w' > 'L (clave $V)/P.md'; git add -A; git commit -q --no-edit"; n=$((n+1)); [ ! -e "$T/y5/.git/MERGE_HEAD" ] || falla "y5: la unión no se pudo cerrar"; estado --sacar "$T/y5" "L (clave •••)/" > /dev/null; mira y5-luego "$(git -C "$T/y5" ls-files)" "L (clave guardada aparte)/P.md" "!$V"; sube y5
  # lo que nombra la carpeta desde otro sitio: una regla de .gitignore, los ajustes de Obsidian, una hoja de estilo y una página
  nuevo y6; en y6 "mkdir -p .obsidian 'L (clave $V)/contratos'; echo h > 'L (clave $V)/H.md'; echo PRIVADO > 'L (clave $V)/contratos/ana.md'; echo f > 'L (clave $V)/f.jpg'; echo 'L (clave $V)/contratos/' > .gitignore; printf '{\n  \"attachmentFolderPath\": \"L (clave $V)\"\n}\n' > .obsidian/app.json; printf '{\n  \"lastOpenFiles\": [\n    \"L (clave $V)/H.md\"\n  ]\n}\n' > .obsidian/workspace.json; printf 'body { background: url(\"L (clave $V)/f.jpg\"); }\n' > e.css; printf '<img src=\"L%%20(clave%%20$V)/f.jpg\">\n' > i.html"
  mira y6 "$(estado --sacar "$T/y6" todas)" "Listo: " "!haz que lo cargue" "!$V"; d='L (clave guardada aparte)'; mira y6-apuntan "$(cd "$T/y6"; cat .gitignore .obsidian/app.json .obsidian/workspace.json e.css i.html)" "$d/contratos/" "\"attachmentFolderPath\": \"$d\"" "\"$d/H.md\"" "url(\"$d/f.jpg\")" 'src="L%20(clave%20guardada%20aparte)/f.jpg"' "!$V"; sube y6; nollega y6 PRIVADO
  # una regla de .gitignore que lleva la clave sigue dejando fuera lo mismo, aunque esa carpeta no cambie
  nuevo ya; en ya "mkdir -p 'L (clave $V)/privado'; echo PRIVADO > 'L (clave $V)/privado/ana.txt'; echo 'L (clave $V)/privado/' > .gitignore"; ver ya "CLAVE: .gitignore:1: parece una contraseña, en el nombre de una carpeta" "!$V"; mira ya-saca "$(estado --sacar "$T/ya" .gitignore)" "Listo: .gitignore (línea 1): donde decía la clave ahora hay un «*»" "!$V"; mira ya-queda "$(lee ya/.gitignore)" "L (clave *)/privado/" "!$V"; sube ya; nollega ya PRIVADO
  # el nombre que ya está en el servidor no cambia, ni lo que lo nombra: un enlace, una hoja de estilo, unos ajustes. El que cambia, también escrito con %28
  nuevo yb; en yb "echo r > 'Router clave $V.jpg'; git add .; git commit -qm r; git push; mkdir 'P (clave Girasol2024x)'; echo f > 'P (clave Girasol2024x)/f.jpg'; printf 'body { background: url(\"Router clave $V.jpg\"); }\n' > e.css; printf '{ \"path\": \"Router clave $V.jpg\" }\n' > d.json; printf '![[Router clave $V.jpg]]\n[ver](P%%20%%28clave%%20Girasol2024x%%29/f.jpg)\n' > n.md"
  mira yb "$(estado --sacar "$T/yb" todas)" "Listo: " "!\${CLAVE}" "!$V"; mira yb-queda "$(cd "$T/yb"; cat e.css d.json n.md)" "url(\"Router clave $V.jpg\")" "\"path\": \"Router clave $V.jpg\"" "[[Router clave $V.jpg]]" "](P%20%28clave%20guardada%20aparte%29/f.jpg)"; ver yb "!CLAVE"
  # la orden repetida, cuando la carpeta ya cambió de nombre: ni error ni un nombre distinto
  nuevo yc; en yc "mkdir 'L (clave $V)'; echo a > 'L (clave $V)/a.md'"; estado --sacar "$T/yc" "L (clave •••)/" > /dev/null; mira yc "$(estado --sacar "$T/yc" "L (clave •••)/")" "ya había cambiado: ahora es «L (clave guardada aparte)»" "!ERROR" "!$V"
  # los ajustes de un complemento que ya estaban en la copia, ahora con una clave: .gitignore no los saca, así que va con la misma pregunta. El archivo sigue entero aquí y en el servidor queda como estaba
  nuevo yd; en yd "mkdir -p .obsidian/plugins/ia; echo '{ \"apiKey\": \"\" }' > .obsidian/plugins/ia/data.json; git add -A; git commit -qm a; git push; echo '{ \"apiKey\": \"sk-proj-${V}qT7vB2nX8kLw\" }' > .obsidian/plugins/ia/data.json"
  en yd "echo hola > otra.md"; ver yd "«Hay claves en .obsidian/plugins/ia/data.json. ¿Las saco antes de subir?»" "que lo deja solo en esta computadora" "!pon su nombre en .gitignore" "!$V"; mira yd-saca "$(estado --sacar "$T/yd" .obsidian/plugins/ia/data.json)" "ya no sube con lo que tiene ahora" "!CLAVE:" "!$V"; app yd; nollega yd "$V"; llega yd; mira yd-alla "$(git --git-dir="$T/srv/github.com/o/yd.git" show main:.obsidian/plugins/ia/data.json main:otra.md)" "\"apiKey\": \"\"" hola; mira yd-queda "$(lee yd/.obsidian/plugins/ia/data.json)" "$V"
  # Windows no deja cambiar el nombre de lo que otro programa tiene abierto: se reintenta, y si sigue, se dice qué cerrar
  cat > "$T/abierto.mjs" <<'M'
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
const de = fs.renameSync; let quedan = Number(process.env.VECES)
fs.renameSync = (a, b) => { if (String(a).includes('Contrato') && quedan-- > 0) throw Object.assign(new Error('EBUSY'), { code: 'EBUSY' }); return de(a, b) }
syncBuiltinESMExports()
M
  nuevo y7; en y7 "echo x > 'Contrato (clave $V).docx'; git add .; git commit -qm v"; mira y7-abierto "$(VECES=99 NODE_OPTIONS="--import $T/abierto.mjs" estado --sacar "$T/y7" todas)" "ERROR: no pude cambiar el nombre de «Contrato (clave •••).docx»" "Pide que lo cierren" "NO SUBAS" "!$V"; mira y7-un-momento "$(VECES=2 NODE_OPTIONS="--import $T/abierto.mjs" estado --sacar "$T/y7" todas)" "Listo: " "!ERROR"; sube y7 ;;
agente)
  # lo que ya estaba en la copia, sin clave, y hoy la lleva: con el «sí» se queda en el equipo, allá sigue como estaba y la copia automática vuelve a subir
  K=sk-proj-abcdefghij1234567890ABCDEFGH; g1() { nuevo "$1"; mkdir -p "$T/$1/$(dirname "$2")"; printf "$3" "" > "$T/$1/$2"; en "$1" 'git add -A; git commit -qm antes; git push'; printf "$3" "$K" > "$T/$1/$2"; cp "$T/$1/$2" "$T/$1.cp"; estado "$T/$1" > /dev/null; app "$1"; nollega "$1" "$K"
    mira "$1-saca" "$(estado --sacar "$T/$1" "$2")" "Listo: $2 ya no sube" "se queda solo en esta computadora" "!ya se había subido" "!pon su nombre en .gitignore"; igual "$1-entero" "$T/$1/$2" "$T/$1.cp"; en "$1" 'echo hoy > hoy.md'; app "$1"; llega "$1"; nollega "$1" "$K"; mira "$1-alla" "$(git --git-dir="$T/srv/github.com/o/$1.git" ls-tree -r --name-only main)" "$2" "hoy.md"; ver "$1" "FUERA DE LA COPIA: $2" "!NO SUBAS"; }
  g1 g1 .obsidian/plugins/copilot/data.json '{\n  "openAIApiKey": "%s",\n  "temperature": 0.1\n}\n'; g1 g2 .env 'PORT=3000\nOPENAI_API_KEY=%s\n'
  # otra computadora cambia ese mismo archivo: git se niega a juntar, y la orden que se da trae lo demás sin perder la clave
  git clone -q "$T/srv/github.com/o/g1.git" "$T/g1-otro"; en g1-otro 'printf "{\n  \"openAIApiKey\": \"\",\n  \"temperature\": 0.9\n}\n" > .obsidian/plugins/copilot/data.json; echo suya > suya.md; git add -A; git commit -qm otro; git push origin HEAD'; o=$(estado "$T/g1"); mira g1-trae "$o" "AL TRAER: el servidor cambió .obsidian/plugins/copilot/data.json" "No borres ni restaures"; en g1 "$(printf '%s\n' "$o" | sed -n 's/.*lo de la persona: \(mv .*\)$/\1/p')"; igual g1-trae-entero "$T/g1/.obsidian/plugins/copilot/data.json" "$T/g1.cp"; mira g1-trajo "$(command ls "$T/g1"; git -C "$T/g1" status --porcelain; git -C "$T/g1" ls-files -v)" "suya.md" "S .obsidian/plugins/copilot/data.json" "! M " "!aparte-"; ver g1 "!AL TRAER"
  # si vuelve a quedar sin clave, se dice cómo devolverlo a la copia, y esa orden sirve
  printf '{\n  "openAIApiKey": "",\n  "temperature": 0.5\n}\n' > "$T/g1/.obsidian/plugins/copilot/data.json"; o=$(estado "$T/g1"); mira g1-vuelve "$o" "Ya no les veo una clave" "git update-index --no-skip-worktree -- "; en g1 "$(printf '%s\n' "$o" | grep -o 'git update-index --no-skip-worktree -- [^»]*' | head -1)"; mira g1-otra-vez "$(git -C "$T/g1" status --porcelain)" "M .obsidian/plugins/copilot/data.json"
  # un .env que sale de los commits no se vuelve a agregar
  nuevo g3; en g3 "printf 'GMAIL_USER=rosa@ejemplo.test\nGMAIL_APP=abcdefghijklmnop\n' > .env; echo 'enviar()' > c.js; git add -A; git commit -qm c"; mira g3 "$(estado --sacar "$T/g3" .env)" "Listo: .env" "!Ya no les veo una clave"; ver g3 "!git add -f"; sube g3 abcdefghijklmnop
  # de un archivo que sale entero no quedan como duda sus palabras corrientes
  nuevo g4; en g4 "printf 'AWS_REGION=us-east-1\nMODELO=gpt-4o-mini\nWIFI=Girasol2024x\nOPENAI_API_KEY=$K\n' > .env.local; git add -A; git commit -qm i"; estado --sacar "$T/g4" .env.local > /dev/null; en g4 'echo "Probar gpt-4o-mini en us-east-1" > Ideas.md; echo "Hoy le di Girasol2024x a Ana" > d.md'; ver g4 "!Ideas.md:1" "CLAVE: d.md:1"
  # una fecha o un código pueden ser la clave de verdad: se pregunta
  nuevo g5; en g5 "echo 'Contraseña del banco: 15-08-1990' > Casa.md"; ver g5 "CLAVE: Casa.md:1" "¿La saco antes de subir?" "!una fecha o un código"
  # lo que la persona apartó a su manera no es asunto de este script
  nuevo gc; en gc 'echo x > conf; git add .; git commit -qm c; git push; echo y > conf; git update-index --skip-worktree conf'; ver gc "!FUERA DE LA COPIA" "resumen:    todo guardado y subido"
  # sin git no hay dónde recordar un «déjala»
  mkdir -p "$T/g6/.obsidian"; echo '{}' > "$T/g6/.obsidian/app.json"; echo 'Clave del wifi: Girasol2024x' > "$T/g6/Casa.md"; ver g6 "CLAVE: Casa.md:1" "quita su línea del .gitignore de abajo" "!--dejar"
  # una nota con clave y con dos versiones: primero la pregunta, y ninguna línea manda abrirla antes
  nuevo g7; en g7 "printf 'Alquiler: 500\n' > L.md; git add .; git commit -qm b; git push; git switch -q -c w; echo 'Alquiler: 550' > L.md; git commit -qam w; git switch -q main; echo 'Alquiler: 600, clave del wifi: Girasol2024x' > L.md; git commit -qam m; git merge w"; ver g7 "Hay dos versiones en L.md, y también una clave: primero la pregunta de la clave y --sacar" "!no pares ni preguntes antes"; en g7 'git add L.md; git commit -q --no-edit'; ver g7 "DOS VERSIONES: L.md" "y también una clave" "!no pares ni preguntes antes"
  # las órdenes que se imprimen se pueden pegar tal cual
  nuevo g8; en g8 'mkdir -p "Mis Notas/.obsidian"; echo "{\"a\":0}" > "Mis Notas/.obsidian/workspace.json"; git add .; git commit -qm b; git push; git switch -q -c w; echo "{\"a\":1}" > "Mis Notas/.obsidian/workspace.json"; git commit -qam w; git switch -q main; echo "{\"a\":2}" > "Mis Notas/.obsidian/workspace.json"; git commit -qam m; git merge w'; x=$(estado "$T/g8" | grep -oE '«git (checkout|rm)[^»]*»' | tr -d '«»'); mira g8 "$x" 'git checkout --ours -- "Mis Notas/' 'git rm -q --cached -- "Mis Notas/'; en g8 "$x"; mira g8-hecho "$(git -C "$T/g8" status --porcelain)" "!UU" "!AA"
  nuevo g9; mv "$T/g9" "$T/Curso \$200"; en 'Curso $200' "printf '$nota' > a.md; git add .; git commit -qm x"; mira g9 "$(estado "$T/Curso \$200")" "--sacar '$T/Curso \$200' \"a.md\""
  # la nota de claves salió entera desde otra carpeta de trabajo: ahí también se dice que está solo en este equipo
  nuevo ga; en ga "git worktree add -q ../ga-w -b w; cd ../ga-w; printf 'Netflix: rosa / micasabonita\n' > Contraseñas.md; echo v > v.md; git add -A; git commit -qm v"; estado --sacar "$T/ga-w" Contraseñas.md > /dev/null; en ga 'cd ../ga-w; git push -u origin w; cd ../ga; git merge w; git push'; ver ga "FUERA DE LA COPIA: Contraseñas.md" "!todo guardado y subido"; nollega ga micasabonita ;;
paginas2)
  # la ñ de un .rtf y la de una página: «Contrase\'f1a» y «Contrase&ntilde;a»
  rtf() { printf '%s\n' '{\rtf1\ansi\ansicpg1252\cocoartf2908' '{\fonttbl\f0\fswiss\fcharset0 Helvetica;}' '\f0\fs24 \cf0 Hola Ana\'; printf '%s' "$1"; }
  nuevo z1; rtf "Contrase\\'f1a: $V\\
}" > "$T/z1/Mac.rtf"; rtf "Contrase\\'f1a del wifi: Girasol2024x\\par
}" > "$T/z1/Win.rtf"; printf '<p>Contrase&ntilde;a: Naranja2024x</p>\n<p>Contrase&#241;a del panel: Limones2024x</p>\n' > "$T/z1/p.html"; ver z1 "CLAVE: Mac.rtf" "CLAVE: Win.rtf" "CLAVE: p.html:1" "CLAVE: p.html:2" "!$V" "!Girasol2024x"
  mira z1-saca "$(estado --sacar "$T/z1" todas)" "Listo: " "!$V"; mira z1-queda "$(cd "$T/z1"; cat Mac.rtf Win.rtf p.html)" "Contrase\\'f1a: (guardada en .env)" "Contrase&ntilde;a: (guardada en .env)" "!$V" "!Girasol2024x" "!Naranja2024x" "!Limones2024x"
  # la llave que cierra el documento iba pegada a la clave: sin ella, la nota no se abre
  nuevo z2; rtf "Clave del wifi: $V}" > "$T/z2/R.rtf"; estado --sacar "$T/z2" R.rtf > /dev/null; mira z2 "$(tail -c 60 "$T/z2/R.rtf")|" "}|" "!$V"
  # la contraseña de una página, comparada en su programa o ya escrita en la entrada
  nuevo z3; en z3 "printf 'if (document.getElementById(\"password\").value === \"$V\") ver()\n' > a.js; printf 'if st.text_input(\"Contraseña\", type=\"password\") == \"$V\":\n' > b.py; printf 'if request.form.get(\"password\") == \"$V\":\n' > c.py; printf '<input type=\"password\" id=\"p\" value=\"$V\">\n' > d.html; printf '<input type=\"password\" id=\"p\" value=\"\">\nif (document.getElementById(\"password\").value === \"\") avisa(\"Falta la contraseña\")\n' > e.html"
  ver z3 "CLAVE: a.js:1" "CLAVE: b.py:1" "CLAVE: c.py:1" "CLAVE: d.html:1" "!CLAVE: e.html" "!$V"
  # en Windows, una nota chica ocupa 0 bloques: no es que falte bajarla de la nube
  cat > "$T/windows.mjs" <<'M'
import fs from 'node:fs'
import os from 'node:os'
import { syncBuiltinESMExports } from 'node:module'
os.platform = () => 'win32'
const de = fs.lstatSync; fs.lstatSync = (p, ...r) => { const s = de(p, ...r); if (s?.isFile()) s.blocks = s.size <= 700 ? 0 : 8; return s }
syncBuiltinESMExports()
M
  mkdir -p "$T/z4/.obsidian"; echo '{}' > "$T/z4/.obsidian/app.json"; printf "$nota" > "$T/z4/Casa.md"; mira z4 "$(NODE_OPTIONS="--import $T/windows.mjs" estado "$T/z4")" "CLAVE: Casa.md" "!SIN MIRAR" "!$V" ;;
esac
echo "casos $n $mal"
