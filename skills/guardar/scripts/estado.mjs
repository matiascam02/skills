#!/usr/bin/env node
// Lo que hay que saber de un repo de git antes de guardar. No cambia tus archivos (salvo con
// --sacar): hace un fetch y, si ve una clave sin resolver, pone un candado en .git que no la
// deja subir y se quita solo. Hecho para Mac, Windows y Linux.
//
//   node estado.mjs [carpeta]            foto del repo y de todas sus carpetas de trabajo
//   node estado.mjs --claves [carpeta]   busca claves, tarjetas y archivos delicados en lo agregado y en lo que falta subir
//   node estado.mjs --sacar <carpeta> <archivo…>   pasa la clave de una nota a .env sin mostrarla («nota.md:5,6»: solo esas líneas),
//                                        la saca también de los commits sin subir y dice cómo sigue
//   node estado.mjs --dejar <carpeta> <archivo…>   la persona dijo que no es una clave, o que la deje: no vuelve a preguntar por ella
//   node estado.mjs --todos [carpeta…]   repos de este equipo con algo sin guardar o sin subir
//   node estado.mjs --cerebros           bóvedas de Obsidian de este equipo
//
// Sale con 1 si no pudo leer algo o si --claves encontró algo que mirar.
// guardar y sync llevan el mismo archivo: si cambias uno, copia el cambio al otro.
import { execFile } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, closeSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, rmSync, rmdirSync, statSync, writeFileSync } from 'node:fs'
import { homedir, platform, tmpdir } from 'node:os'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'

const CASA = homedir()
const ESPERA = Number(process.env.SYNC_ESPERA) || 45                        // segundos para traer lo nuevo del servidor
// Una terminal o un gancho pueden dejar puesto GIT_DIR: se miraría un repo y se cambiaría otro.
const AJENAS = /^GIT_(DIR|WORK_TREE|INDEX_FILE|OBJECT_DIRECTORY|ALTERNATE_OBJECT_DIRECTORIES|NAMESPACE|COMMON_DIR|PREFIX|EXTERNAL_DIFF|DIFF_OPTS|SHALLOW_FILE|\w+_PATHSPECS)$/i
const ENV = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !AJENAS.test(k))), GIT_TERMINAL_PROMPT: '0', GCM_INTERACTIVE: 'never', GIT_OPTIONAL_LOCKS: '0', LC_ALL: 'C' }
// Para hablar con el servidor sin que ssh se quede esperando una respuesta. Si el repo o el equipo ya eligen su ssh, ese manda.
const conRed = async (raiz) => process.env.GIT_SSH_COMMAND || process.env.GIT_SSH || await texto(raiz, 'config', 'core.sshCommand') ? ENV : { ...ENV, GIT_SSH_COMMAND: 'ssh -oBatchMode=yes -oConnectTimeout=10' }
const correr = (programa, args, { cwd, env = ENV, espera = 60000, entrada = '' } = {}) => new Promise((listo) => {
  const p = execFile(programa, args, { cwd, env, timeout: espera, maxBuffer: 1 << 28, windowsHide: true }, (error, out, err) =>
    listo({ ok: !error, falta: error?.code === 'ENOENT', cortado: Boolean(error?.killed), out: String(out ?? '').replace(/\r?\n$/, ''), err: String(err ?? '') }))
  p.stdin?.on('error', () => {}); p.stdin?.end(entrada)
})
// Lo que cada quien puso en su configuración cambia lo que git enseña: aquí va fijo.
const FIJO = ['core.quotepath=off', 'color.ui=false', 'color.diff=false', 'log.diffMerges=separate', 'log.showRoot=true', 'log.showSignature=false', 'log.follow=false', 'diff.noprefix=false', 'diff.mnemonicPrefix=false', 'diff.relative=false', 'diff.submodule=short', 'diff.renames=true'].flatMap((x) => ['-c', x])
const git = (cwd, ...args) => correr('git', [...FIJO, ...args], { cwd })
const texto = async (cwd, ...args) => { const r = await git(cwd, ...args); return r.ok ? r.out.trim() : '' }
const lineas = (s) => s.split('\n').filter(Boolean)
const ANCHOS = new Set()                                                    // los que están en UTF-16: git no los enseña por dentro
const nombres = async (...args) => (await git(...args)).out.split('\0').filter(Boolean)   // salida de git con -z
const ampliar = (p) => p.replace(/^~(?=$|[\\/])/, CASA)
const real = (p) => { try { return realpathSync.native(p) } catch { return resolve(p) } }
// El texto de un archivo, o null si no se puede mirar: sin permiso, enorme, una tubería o algo que no es texto. PowerShell guarda en UTF-16.
function mirar(p) {
  try {
    const s = statSync(p); if (!s.isFile() || s.size > 1 << 20) return null
    const b = readFileSync(p)
    if (b[0] === 0xff && b[1] === 0xfe) { ANCHOS.add(p); return b.toString('utf16le') }
    if (b[0] === 0xfe && b[1] === 0xff) { ANCHOS.add(p); return b.swap16().toString('utf16le') }
    return b.includes(0) ? null : b.toString('utf8')
  } catch { return null }
}
const leer = (p) => mirar(p) ?? ''
async function porTandas(lista, f) {                                       // como Promise.all, de ocho en ocho
  const cola = [...lista.entries()], r = []
  await Promise.all(Array.from({ length: 8 }, async () => { for (let x; (x = cola.shift());) r[x[0]] = await f(x[1]) }))
  return r
}

// Archivos que se pueden perder sin que nadie los eche de menos. En RESULTADOS puede haber un render o un PDF terminado.
const RUIDO = /(^|\/)(node_modules|\.venv|venv|__pycache__|dist|build|out|target|\.next|\.nuxt|\.turbo|\.cache|\.parcel-cache|coverage|\.pytest_cache|\.mypy_cache|\.ruff_cache|\.playwright-mcp|\.gradle|DerivedData|Pods)(\/|$)|(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini|next-env\.d\.ts)$|\.(log|pyc|tsbuildinfo)$|(^|\/)\.obsidian\/(workspace[^/]*|graph\.json|cache)$/
const RESULTADOS = /^(?:.*?\/)?(?:dist|build|out|target)\//
// «out» o «target» también son nombres que pone una persona: ahí una nota o un documento no es basura.
const sinResultados = (f) => f.replace(/(^|\/)(dist|build|out|target)(?=\/)/g, '$1_')
const NOTA = /\.(md|txt|canvas|docx?|xls[xmb]?|pptx?|pdf|csv|numbers|pages|rtf|od[tsp])$/i, esRuido = (f) => RUIDO.test(f) && !(NOTA.test(f) && !RUIDO.test(sinResultados(f)))
// Cambian solos cada vez que se abre Obsidian o el Finder. Si git ya los guarda, no son trabajo pendiente.
const CAMBIA_SOLO = /(^|\/)(\.DS_Store|\.obsidian\/(workspace[^/]*|graph\.json))$/
// Lo nuevo de una carpeta, contado igual en la foto, en --claves y en --todos. Las carpetas de trabajo que viven dentro del repo (.claude/worktrees/…) tienen su propia línea.
// En dist, out, build o target, lo nuevo es trabajo si git ya guarda algo ahí; si no guarda nada, se nombra la carpeta, porque puede haber un video terminado.
async function loNuevo(wt, lista, mesas) {
  const nuevos = [], proyectos = [], sueltos = new Map(), guarda = new Map(), otra = (f) => mesas.includes(real(join(wt, f))); let ruido = 0
  const lleva = (f) => f.endsWith('/') && mesas.some((m) => (m + sep).startsWith(real(join(wt, f)) + sep))
  for (const x of lista) for (const f of lleva(x) ? (await nombres(wt, 'ls-files', '-z', '-o', '--exclude-standard', '--', `:(literal)${x}`)).filter((y) => !otra(y)) : [x]) {
    const r = esRuido(f) && !RUIDO.test(sinResultados(f)) && f.match(RESULTADOS)?.[0]
    if (f.endsWith('/') && existsSync(join(wt, f, '.git'))) proyectos.push(f)
    else if (!esRuido(f)) nuevos.push(f)
    else if (!r) ruido++
    else {
      if (!guarda.has(r)) guarda.set(r, (await nombres(wt, 'ls-files', '-z', '--', `:(literal)${r}`)).length > 0)
      if (guarda.get(r)) nuevos.push(f); else sueltos.set(r, (sueltos.get(r) ?? 0) + 1)
    }
  }
  return { nuevos, proyectos, ruido, sueltos }
}
const mesasDe = async (raiz) => lineas(await texto(raiz, 'worktree', 'list', '--porcelain')).filter((l) => l.startsWith('worktree ')).map((l) => real(l.slice(9)))
async function porGuardar(wt, entradas, mesas) {                           // entradas: «XY ruta», como las da git status
  const n = await loNuevo(wt, entradas.filter((x) => x.startsWith('??')).map((x) => x.slice(3)), mesas)
  return { n: n.nuevos.length + entradas.filter((x) => !x.startsWith('??') && !CAMBIA_SOLO.test(x.slice(3))).length, sueltos: [...n.sueltos.keys()] }
}
const PUBLICAN = ['vercel.json', '.vercel/project.json', 'netlify.toml', 'railway.json', 'railway.toml', 'wrangler.toml',
  'wrangler.json', 'wrangler.jsonc', 'fly.toml', 'render.yaml', 'amplify.yml', 'firebase.json', 'CNAME', 'Procfile']
// Una clave de YAML con lo que cuelga de ella.
function bloque(texto, clave) {
  const l = texto.split(/\r?\n/), i = l.findIndex((x) => clave.test(x)); if (i < 0) return ''
  const sangria = (x) => x.search(/\S/), suyo = (x) => !x.trim() || /^\s*#/.test(x) || sangria(x) > sangria(l[i]) || (sangria(x) === sangria(l[i]) && /^\s*- /.test(x))
  let j = i + 1; while (j < l.length && suyo(l[j])) j++
  return l.slice(i, j).join('\n')
}
const PUBLICA_CON = /deploy|vercel|netlify|wrangler|cloudflare|pages-action|gh-pages|rsync|ftp|\bscp\b|ssh-action|\baws\s+s3\b|s3cmd|s3-sync|gsutil|\baz\s+(storage|webapp)|\bsurge\b|railway|heroku|flyctl|kubectl\s+(apply|set|rollout)|helm\s+(upgrade|install)|shopify\s+theme\s+push|\beas\s+update|publish(?!ed|-unit|-test)|publica[rn]?\b|desp(lieg|leg)|^pages:/im
const sinComentarios = (x) => x.replace(/(^|\s)#.*$/gm, '$1')
// Una receta que solo corre con etiquetas (tags) no publica nada al subir una rama.
function soloEtiquetas(texto) {
  const on = bloque(texto, /^["']?on["']?\s*:/), p = bloque(on, /^\s+["']?push["']?\s*:/)
  return /^\s+tags\s*:/m.test(p) && !/^\s+branches\s*:/m.test(p) && !/workflow_dispatch|workflow_run|schedule/.test(on)
}
// ¿Esa receta corre también al subir otra rama o, con «enRevision», al abrir una revisión sin fusionarla? «No» solo si se ve que es de la principal; ante la duda, sí.
function enOtraRama(f, texto, principal, enRevision = false) {
  const t = sinComentarios(texto.replace(/\r/g, '')), P = ['main', 'master', principal]
  // Lo que cuelga de una clave como lista: «[a, b]», «- a» en varias líneas o «a» suelto. null si la clave no está.
  const lista = (b, k) => {
    const m = b.match(new RegExp(`(^|[\\s{,])["']?${k}["']?\\s*:[ \\t]*(\\[[^\\]]*\\]|[^\\n{}]*\\S[^\\n{}]*|(?:\\n\\s*-[ \\t].*)+)?`))
    return m && (m[2] ?? '').replace(/^\[|\]$/g, '').split(/[\n,]/).map((x) => x.replace(/^\s*-\s+/, '').replace(/["'\s]/g, '')).filter(Boolean)
  }
  const deP = (l) => Boolean(l?.length) && l.every((x) => P.includes(x) || x === '$CI_DEFAULT_BRANCH')
  const publica = (b) => PUBLICA_CON.test(b)
  const trozos = (b, marca) => { const l = b.split('\n').slice(1), n = l.find((x) => x.trim())?.search(/\S/), g = []; for (const x of l) { if (x.trim() && x.search(/\S/) === n && marca.test(x)) g.push(''); if (g.length) g[g.length - 1] += x + '\n' } return g }
  if (/bitbucket-pipelines/.test(f)) {
    const defs = bloque(t, /^definitions\s*:/), con = (b) => /\*\w/.test(b.replace(/["']\*+["']/g, '')) ? b + defs : b
    if (enRevision) return publica(con(bloque(t, /^\s+pull-requests\s*:/)))
    const ramas = bloque(t, /^\s+branches\s*:/).split('\n').slice(1), nivel = ramas.find((x) => x.trim())?.search(/\S/), otras = []
    for (const x of ramas) { if (x.trim() && x.search(/\S/) === nivel) otras.push([x.trim().replace(/["']|\s*:.*$/g, ''), '']); if (otras.length) otras[otras.length - 1][1] += x + '\n' }
    return publica(con(bloque(t, /^\s+default\s*:/))) || otras.some(([r, b]) => !P.includes(r) && publica(con(b)))
  }
  if (enRevision && /azure-pipelines/.test(f)) return /^pr\s*:(?!\s*none)/m.test(t) && publica(t)
  if (enRevision && /gitlab-ci/.test(f)) return false                      // si corre en una revisión, también corre en la rama: ya se dijo arriba
  if (/azure-pipelines/.test(f)) {
    const b = bloque(t, /^trigger\s*:/), directa = lista(b, 'trigger')
    return !(directa?.[0] === 'none' || deP(directa) || deP(lista(b, 'include')) && /branches/.test(b))
  }
  if (/gitlab-ci/.test(f)) {
    // Cada regla por su cuenta: basta una que no nombre la principal, ni sea a mano, para que corra en cualquier rama.
    const suya = (c = '') => { const m = c.match(/CI_COMMIT_(?:BRANCH|REF_NAME)\s*==\s*(?:\$CI_DEFAULT_BRANCH|["'](\w+)["'])/); return Boolean(m) && (!m[1] || P.includes(m[1])) && !/\|\|/.test(c) }
    const solo = (b) => {
      const r = bloque(b, /^\s+rules\s*:/), reglas = trozos(r, /^\s*- /), fuera = r ? b.replace(r, '') : b
      return /when\s*:\s*manual/.test(fuera) || deP(lista(fuera, 'only')) || (reglas.length > 0 && reglas.every((x) => /when\s*:\s*(manual|never)/.test(x) || suya(x.match(/\bif\s*:\s*(.*)/)?.[1])))
    }
    if (solo(bloque(t, /^workflow\s*:/))) return false
    const claves = [...t.matchAll(/^([^\s#-].*?)\s*:\s*$/gm)].map((m) => m[1]), de = (k) => bloque(t, new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*:\\s*$'))
    return claves.filter((k) => !/^(stages|variables|include|default|image|workflow|\..*)$/.test(k)).some((k) => { const b = de(k), madre = b.match(/^\s+extends\s*:\s*["']?([\w.-]+)/m)?.[1], todo = b + (madre ? de(madre) : ''); return publica(todo) && !solo(todo) })
  }
  const on = bloque(t, /^["']?on["']?\s*:/)
  if (!on) return !enRevision
  if (enRevision) {
    const tipos = lista(bloque(on, /^\s+["']?pull_request(_target)?["']?\s*:/), 'types')
    if (!/\bpull_request(_target)?\b/.test(on) || (tipos?.length && tipos.every((x) => x === 'closed'))) return false
  } else {
    if (!/\bpush\b/.test(on)) return /workflow_run/.test(on)
    const push = bloque(on, /^\s+["']?push["']?\s*:/) || on, ramas = lista(push, 'branches')
    if (deP(ramas)) return false
    if (!ramas && !/branches-ignore|paths/.test(push) && lista(push, 'tags')?.length) return false
  }
  // La condición vale si la lleva la tarea entera o cada paso que publica.
  const yaFusionada = (c) => enRevision && !/\|\|/.test(c) && /event_name\s*==\s*["'](push|workflow_dispatch|schedule|release)["']|event_name\s*!=\s*["']pull_request|pull_request\.merged/.test(c)
  const cond = (c) => Boolean(c) && (yaFusionada(c) || !/!=|!\s*\(/.test(c)) && (yaFusionada(c) || /refs\/tags\//.test(c) || (/github\.ref(_name)?\s*==/.test(c) && [...c.matchAll(/==\s*["']+(?:refs\/heads\/)?([^"']+)["']/g)].every((m) => P.includes(m[1]))))
  const tareas = trozos(bloque(t, /^jobs\s*:/), /\S/).filter(publica)
  const dela = (b, n) => b.split('\n').find((x) => /^\s*(- )?if\s*:/.test(x) && (n === undefined || x.search(/\S/) === n))
  return !(enRevision && !tareas.length) && !(tareas.length && tareas.every((b) => {
    const nivel = b.split('\n').slice(1).find((x) => x.trim())?.search(/\S/)
    if (cond(dela(b, nivel))) return true
    const pasos = trozos(bloque(b, /^\s+steps\s*:/), /^\s*- /).filter(publica)
    return pasos.length > 0 && pasos.every((p) => cond(dela(p)))
  }))
}
const PARECE_WEB = /^([^/]+\/){0,3}(index\.html|(next|nuxt|vite|astro|svelte|gatsby|remix|docusaurus|eleventy|hugo)[.-]config\.\w+|angular\.json|hugo\.toml|mkdocs\.yml|_config\.yml|index\.php|layout\/theme\.liquid|streamlit_app\.py)$/, PAQUETE_WEB = /"(next|nuxt|astro|gatsby|react-scripts|@remix-run\/\w+|@sveltejs\/kit|@angular\/core)"\s*:/
const DE_MUESTRA = /(^|\/)(tests?|__tests__|fixtures|examples?|ejemplos|coverage|htmlcov|vendor|node_modules)\//i      // ahí un index.html o un vercel.json no es la web

function bovedas() {
  const base = { darwin: 'Library/Application Support/obsidian', win32: 'AppData/Roaming/obsidian' }[platform()] || '.config/obsidian'
  try {
    return Object.values(JSON.parse(leer(join(CASA, base, 'obsidian.json'))).vaults ?? {})
      .filter((v) => existsSync(v.path)).sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).map((v) => v.path)
  } catch { return [] }
}
// Un cerebro lo dice en sus reglas o es una bóveda de notas. Un proyecto de código abierto en Obsidian no lo es.
const PROYECTO = ['package.json', 'pyproject.toml', 'requirements.txt', 'Cargo.toml', 'go.mod', 'composer.json', 'Gemfile', 'pom.xml', 'build.gradle', 'index.html', ...PUBLICAN]
const esCerebro = (raiz) => ['AGENTS.md', 'CLAUDE.md'].some((f) => /\bes el Cerebro de\b/i.test(leer(join(raiz, f)))) ||
  (existsSync(join(raiz, '.obsidian')) && !PROYECTO.some((f) => existsSync(join(raiz, f))))

// La raíz del repo o, si no se puede seguir, el motivo. «No lo puedo leer» nunca se cuenta como «no está en git».
async function abrir(donde) {
  const dir = resolve(ampliar(donde || '.')), nota = esCerebro(dir) ? ' Es un cerebro.' : ''
  try { readdirSync(dir) } catch (e) {
    return { dice: `ERROR: ${{ ENOENT: `no existe la carpeta ${dir}`, ENOTDIR: `${dir} es un archivo; indica su carpeta` }[e.code] ?? `no puedo leer ${dir}: falta el permiso de disco. No se revisó ni se guardó nada.`}` }
  }
  if (!(await correr('git', ['--version'])).ok) return { dice: `SIN GIT: este equipo no tiene git instalado.${nota}` }
  const raiz = await texto(dir, 'rev-parse', '--show-toplevel')
  if (raiz && esGeneral(real(raiz)) && !esCerebro(raiz) && !(await texto(raiz, 'remote')) && (real(raiz) === real(CASA) || !(await git(raiz, 'rev-parse', '-q', '--verify', 'HEAD')).ok))
    return { dice: `SIN REPO: ${visto(dir)} no tiene su propia copia. Git usa la de ${visto(raiz)}, una carpeta general de este equipo: casi seguro se creó por error. No agregues nada ahí ni la borres; dilo.${nota}`, suelta: dir }
  if (raiz) return { raiz }
  const conGit = (d) => existsSync(join(d, '.git')) || (dirname(d) !== d && conGit(dirname(d)))
  return { dice: conGit(dir) ? `ERROR: ${dir} está en git, pero git no lo puede leer (otro dueño, permisos o carpeta movida). No crees otro repo.` : `SIN REPO: ${visto(dir)} no está en git.${nota}`, suelta: !conGit(dir) && dir }
}
// Una carpeta sin git: la primera copia en internet se la lleva entera, así que se mira antes de ofrecerla. Con tope, y sin bajar lo que vive solo en la nube.
const GENERAL = /^(Desktop|Documents|Downloads|Escritorio|Documentos|Descargas|iCloud Drive)$/i
// En Windows, el Escritorio y Documentos suelen vivir dentro de OneDrive; en Mac, iCloud Drive tiene otra ruta.
const NUBES = [process.env.OneDrive, process.env.OneDriveCommercial, process.env.OneDriveConsumer, join(CASA, 'Library', 'Mobile Documents', 'com~apple~CloudDocs')].filter(Boolean).map((d) => resolve(d))
const EN_NUBE = [[/[\\/](Mobile Documents|iCloud ?Drive)[\\/]/i, 'iCloud'], [/[\\/]OneDrive[^\\/]*[\\/]/i, 'OneDrive'], [/[\\/]Dropbox[^\\/]*[\\/]/i, 'Dropbox'], [/[\\/](Google ?Drive|GoogleDrive-)[^\\/]*[\\/]/i, 'Google Drive']]
const esNube = (d) => NUBES.includes(d) || (dirname(d) === CASA && /^(OneDrive|Dropbox|Google Drive|Box( Sync)?$)/i.test(basename(d))) || /[\\/]Library[\\/]CloudStorage[\\/][^\\/]+([\\/](My Drive|Mi unidad))?$/.test(d)
const esGeneral = (d) => d === CASA || CASA.startsWith(d + sep) || dirname(d) === d || esNube(d) || (GENERAL.test(basename(d)) && (dirname(d) === CASA || esNube(dirname(d))))
const MARCA = '# Fuera de la copia por llevar una clave o ser un documento. Al resolverlo, borra su línea y agrega el archivo', FIN = '# Fin de lo que quedó fuera de la copia'
function sinRepo(dice, dir, ya = []) {
  conocer('', dir); HALLADAS.length = 0; const limpia = yaLimpias(dir, '')
  if (esGeneral(dir)) return [dice, 'al subir:   nada. Es una carpeta general de este equipo: no crees aquí un repo ni una copia; pregunta en qué carpeta está el trabajo']
  const claves = [], documentos = [], ciegos = [], ajenos = new Set(), resultados = [], otros = [], limite = Date.now() + 20000; let vistos = 0, dejados = 0
  const DE_PROGRAMA = /^(robots|humans|llms|sources|cmakelists|requirements|licen[cs]e|notice|3rdparty|top_level|entry_points|dependency_links|changelog|readme)/i
  const conNotas = (d, hondo = 0) => { try { return readdirSync(d, { withFileTypes: true }).some((h) => Date.now() < limite && h.isDirectory() ? hondo < 6 && !/^(node_modules|\.venv|venv)$/.test(h.name) && conNotas(join(d, h.name), hondo + 1) : NOTA.test(h.name) && !DE_PROGRAMA.test(h.name)) } catch { return false } }
  // Un «out» con solo fotos, videos o planos lo llenó la persona. Con programas o páginas al lado, lo llenó una herramienta.
  const MEDIO = /\.(jpe?g|png|gif|webp|heic|tiff?|svg|eps|mp[34]|mov|m4[av]|webm|wav|ai|psd|indd|cdr|fig|sketch|af\w+|aep|prproj|drp|dwg|dxf|skp|stl|st(e)?p|3mf|obj|fbx|blend|key|zip)$/i
  const soloMedios = (d, hondo = 0) => { try { const h = readdirSync(d, { withFileTypes: true }).filter((x) => x.name !== '.DS_Store'); return h.length > 0 && hondo < 6 && Date.now() < limite && h.every((x) => x.isDirectory() ? soloMedios(join(d, x.name), hondo + 1) : MEDIO.test(x.name)) } catch { return false } }
  const andar = (d, hondo) => {
    let hijos; try { hijos = readdirSync(d, { withFileTypes: true }) } catch { ciegos.push(relative(dir, d)); return }
    if (hondo && hijos.some((h) => h.name === '.git')) { otros.push(relative(dir, d).split(sep).join('/')); return }   // otro repo: va por su cuenta
    for (const h of hijos) {
      const p = join(d, h.name), f = relative(dir, p).split(sep).join('/')
      if (h.isDirectory()) {
        const resultado = /^(dist|build|out|target)$/.test(h.name)
        if (resultado && !conNotas(p) && !soloMedios(p)) resultados.push(f); else if (!resultado && RUIDO.test(h.name + '/')) ajenos.add(h.name + '/'); else hondo < 30 ? andar(p, hondo + 1) : ciegos.push(f + '/')
        continue
      }
      if (!h.isFile()) continue
      if (RUIDO.test(sinResultados(f))) { if (!/^workspace/.test(h.name)) ajenos.add(/\.(log|pyc|tsbuildinfo)$/.test(f) ? '*' + extname(f) : /(^|\/)\.obsidian\//.test(f) ? '.obsidian/' + h.name : h.name); continue }
      if (vistos >= 3000 || Date.now() > limite) { dejados++; continue }
      vistos++
      claves.push(...porNombre([f], limpia))
      if (esLlave(dir, f)) claves.push(`${visto(f)}: archivo de claves`)
      else if (esDocumento(dir, f)) documentos.push(f)
      else if (!SIN_TEXTO.test(f)) { const s = lstatSync(p), dentro = s.size > (platform() === 'win32' ? 4096 : 0) && s.blocks === 0 ? null : mirar(p); if (dentro === null) ciegos.push(f); else claves.push(...enTexto(dentro, f)) }
    }
  }
  andar(dir, 0)
  if (dejados) ciegos.push(`${dejados} archivos más`)
  const o = [...new Set(claves)].filter((l) => !/quedaron dos versiones/.test(l)), pocos = (l) => l.slice(0, 6).map(visto).join(', ') + (l.length > 6 ? ` y ${l.length - 6} más` : '')
  // Lo que no sube sin un sí, ya escrito para .gitignore: así queda fuera aunque luego se agregue todo de golpe.
  const literal = (f) => '/' + f.replace(/[\\*?[]/g, '\\$&').replace(/ $/, '\\ ').replace(/•••/g, '*').replaceAll(DOS, ': '), tipos = [...new Set(documentos.map((f) => '*' + extname(f)))]
  // Un nombre con tilde puede estar guardado en dos piezas; git, en Mac, lo compara en una. Van las dos formas.
  const lineasDe = (f) => [...new Set([f.normalize('NFC'), f])].map(literal)
  const aparte = [...new Set([...o.map((l) => l.replace(/(:\d+)?: .*/, '')).flatMap(lineasDe), ...(documentos.length > 12 ? tipos : documentos.map(visto).flatMap(lineasDe))])]
  const carpetas = (l) => l.map(visto).flatMap(lineasDe).map((x) => x + '/'), repos = carpetas(otros)
  const fuera = [...new Set([...ajenos, '.DS_Store', '.obsidian/workspace*.json', ...carpetas(resultados)]), ...(aparte.length || repos.length ? [MARCA, ...aparte, ...(repos.length ? ['# Otros proyectos de esta carpeta: cada uno lleva su propia copia', ...repos] : []), FIN] : [])]
  return [dice, `al subir:   todavía no hay copia en internet, y la primera se lleva la carpeta entera. ${o.length || documentos.length ? 'No abras un archivo con una clave: quedaría escrita en esta conversación.' + preguntaClave([[dir, o.map((l) => `    CLAVE: ${l}`).filter((x) => !ya.some((f) => mismo(visto(f), suArchivo(x))))]]).replace('Pregunta al final', 'Si quiere la copia, pregunta').replace(/ Si contesta que no es una clave, o que la deje ahí: .*$/s, ' Si contesta que no es una clave, o que la deje ahí, quita su línea del .gitignore de abajo antes de crear la copia.') : `No encontré claves ni documentos en ${vistos} archivos`}`,
    'al crearla: solo con su sí. «git init -b main» y, antes de agregar nada, un .gitignore con todas las líneas de abajo, en ese orden. Después corre esto otra vez y, al terminar, di qué quedó fuera de la copia', '',
    ...o.slice(0, 8).map((l) => `    CLAVE: ${l}`), ...(o.length > 8 ? [`    CLAVE: y ${o.length - 8} más`] : []), ...(ciegos.length ? [`    SIN MIRAR: ${pocos(ciegos)}`] : []), ...(documentos.length ? [`    DOCUMENTO: ${pocos(documentos)}`] : []),
    ...(resultados.length ? [`    RESULTADOS: ${pocos(resultados.map((f) => f + '/'))}. No van en la copia. Si ahí hay un video, una foto o una página terminada, quita su línea de .gitignore`] : []), ...(otros.length ? [`    APARTE: ${pocos(otros.map((f) => f + '/'))}: otro proyecto, que no va en esta copia. Corre esto también ahí`] : []),
    ...fuera.slice(0, 40).map((l) => `    .gitignore: ${l}`), ...(fuera.length > 40 ? [`    AVISO: faltan ${fuera.length - 40} líneas de .gitignore; son demasiadas. No crees la copia hasta revisar con la persona qué carpetas van`] : [])]
}

// --- Servidor --------------------------------------------------------------------------
const WEB = { 'ssh.github.com': 'github.com', 'altssh.gitlab.com': 'gitlab.com', 'ssh.bitbucket.org': 'bitbucket.org', 'altssh.bitbucket.org': 'bitbucket.org', 'ssh.dev.azure.com': 'dev.azure.com', 'vs-ssh.visualstudio.com': 'dev.azure.com' }
async function reconocer(url) {
  let u = url.trim()
  if (!u) return { tipo: 'ninguno' }
  if (/^([/.~\\]|file:|[A-Za-z]:[\\/])/.test(u)) return { tipo: 'carpeta', host: '', ruta: '' }
  const web = /^https?:/i.test(u)
  u = u.replace(/^[a-z+]+:\/\//i, '').replace(web ? /^[^/]*@/ : /^[^@/]*@/, '').replace(/[?#].*$/, '')   // sin protocolo, usuario, contraseña ni token
  const corte = u.match(/^([^:/]+)(?::(\d+)(?=\/))?[:/]+(.*)$/)
  let host = corte ? corte[1] : u
  const puerto = web && corte?.[2] ? ':' + corte[2] : ''
  let ruta = (corte ? corte[3] : '').replace(/\/+$/, '').replace(/\.git$/, '')
  if (!host.includes('.')) {                                             // alias de ~/.ssh/config
    const r = await correr('ssh', ['-G', host], { espera: 5000 })
    host = r.out.match(/^hostname (\S+)/m)?.[1] ?? host
  }
  host = host.toLowerCase(); host = WEB[host] ?? host
  const es = (...patrones) => patrones.some((p) => p.test(host))
  let tipo = 'desconocido'
  if (es(/^github\.com$/, /\.ghe\.com$/, /^github\./)) tipo = 'GitHub'
  else if (es(/^gitlab\.com$/, /^gitlab\./, /\.gitlab\./)) tipo = 'GitLab'
  else if (host === 'bitbucket.org') tipo = 'Bitbucket'
  else if (es(/^dev\.azure\.com$/, /\.visualstudio\.com$/) || /(^|\/)_git\//.test(ruta)) tipo = 'Azure DevOps'
  else if (es(/^bitbucket\./) || (web && /^scm\//.test(ruta))) tipo = 'Bitbucket propio'
  else if (host === 'codeberg.org') tipo = 'Forgejo'
  else if (es(/^gitea\./, /^forgejo\./)) tipo = 'Gitea'
  if (tipo === 'Azure DevOps') ruta = ruta.replace(/^v3\/([^/]+)\/([^/]+)\/([^/]+)$/, '$1/$2/_git/$3')
  return { tipo, host, ruta, sitio: `https://${host}${puerto}/${ruta}` }
}
// Dos preguntas al servidor sin usar tus datos de acceso: qué programa es y si cualquiera puede leer el repo.
const preguntar = (s, servicio, redirect) => fetch(`${s.sitio}${s.tipo === 'Azure DevOps' ? '' : '.git'}/info/refs?service=${servicio}`, { redirect, signal: AbortSignal.timeout(8000), headers: { 'User-Agent': 'git/2' } }).catch(() => null)
async function visibilidad(s) {
  const r = await preguntar(s, 'git-upload-pack', 'follow'), azure = s.tipo === 'Azure DevOps'
  if (r?.ok && /git-upload-pack/.test(r.headers.get('content-type'))) return 'todos'
  if ([401, 404].includes(r?.status) || (azure && r?.status < 400)) return 'cuenta'                       // Azure manda a su página de entrada
  // Node no llegó (el proxy o el certificado de la empresa, por ejemplo). git suele saber salir: pregúntale sin tu cuenta.
  const g = await correr('git', ['-c', 'credential.helper=', '-c', 'core.askPass=', 'ls-remote', s.sitio + (azure ? '' : '.git'), 'HEAD'], { espera: 8000, env: { ...ENV, GIT_ASKPASS: '', GIT_ALLOW_PROTOCOL: process.env.GIT_ALLOW_PROTOCOL ?? 'https' } })
  return g.ok ? 'todos' : /could not read (Username|Password)|Authentication failed|repository .* not found/i.test(g.err) ? 'cuenta' : 'no sé'
}
const VISIBLE = { todos: 'PÚBLICO: lo que subas lo puede leer cualquiera', 'no sé': 'NO LO PUDE COMPROBAR: trátalo como público', cuenta: 'no es público: para leerlo hay que entrar con una cuenta' }
// Se mira el sitio adonde se sube, que puede no ser de donde se trae, y manda el más abierto.
async function quienLee(raiz, remotos, remoto) {
  const otros = lineas(await texto(raiz, 'config', '--get-regexp', String.raw`^(remote\.pushdefault|branch\..*\.pushremote)$`)).map((l) => l.split(' ').pop())
  const urls = await Promise.all([...new Set([remoto, await aDonde(raiz, remotos, remoto), ...otros])].filter((r) => remotos.includes(r)).map((r) => texto(raiz, 'remote', 'get-url', '--push', '--all', r)))
  const sitios = (await Promise.all([...new Set(urls.flatMap(lineas))].map(reconocer))).filter((s) => s.sitio)
  const vistos = await Promise.all(sitios.map(async (s) => ({ s, ve: await visibilidad(s) })))
  return ['todos', 'no sé', 'cuenta'].map((ve) => vistos.find((v) => v.ve === ve)).find(Boolean)
}
async function averiguar(s, raiz, base) {
  const quien = (await preguntar(s, 'git-receive-pack', 'manual'))?.headers, dice = `${quien?.get('www-authenticate') ?? ''} ${quien?.get('location') ?? ''}`
  const hay = async (f) => (await git(raiz, 'cat-file', '-e', `${base}:${f}`)).ok
  return /realm="?GitHub/i.test(dice) ? 'GitHub' : /realm="?GitLab/i.test(dice) ? 'GitLab' : /realm="?(Gitea|Forgejo)/i.test(dice) ? 'Gitea'
    : /Atlassian Bitbucket/i.test(dice) ? 'Bitbucket propio' : /login\.microsoftonline\.com/.test(dice) ? 'Azure DevOps'
    : await sesion('gh', s.host) ? 'GitHub' : await sesion('glab', s.host) || await hay('.gitlab-ci.yml') ? 'GitLab'
    : await hay('.forgejo') ? 'Forgejo' : await hay('.gitea') ? 'Gitea' : await hay('bitbucket-pipelines.yml') ? 'Bitbucket propio' : 'desconocido'
}
const sesiones = {}
const sesion = (cli, host) => (sesiones[cli + host] ??= correr(cli, ['auth', 'status', '--hostname', host], { espera: 15000 }).then((r) => r.ok))
const instalado = async (cli) => !(await correr(cli, ['--version'], { espera: 15000 })).falta

// Cómo se pide la revisión en cada servidor. RAMA es la rama que se sube; en un link, su «/» va como %2F.
async function revision(s, principal, remoto) {
  const [, clave, repo] = s.ruta?.match(/^scm\/([^/]+)\/(.+)$/) ?? s.ruta?.match(/^([^/]+)\/(.+)$/) ?? []
  const raiz = s.sitio?.slice(0, -s.ruta.length)
  switch (s.tipo) {
    case 'GitHub':
      if (await sesion('gh', s.host)) return { abrir: `gh pr create --base ${principal} --head RAMA --fill`, ver: 'gh pr list --head RAMA', pruebas: 'gh pr checks RAMA', juntar: 'gh pr merge RAMA --squash' }
      return { abrir: `link ${s.sitio}/compare/${principal}...RAMA?expand=1` }
    case 'GitLab':
      if (await sesion('glab', s.host)) return { abrir: `glab mr create --source-branch RAMA --target-branch ${principal} --fill --yes`, ver: 'glab mr list --source-branch RAMA', pruebas: 'glab ci status --branch RAMA', juntar: 'glab mr merge RAMA --yes' }
      return { abrir: `git push -o merge_request.create -o merge_request.target=${principal} -u ${remoto} RAMA   (si no responde con un link: ${s.sitio}/-/merge_requests/new?merge_request%5Bsource_branch%5D=RAMA)` }
    case 'Bitbucket': return { abrir: `link ${s.sitio}/pull-requests/new?source=RAMA&dest=${principal}`, cli: await instalado('twg') && 'twg bitbucket pull-requests create' }
    case 'Bitbucket propio': return { abrir: `link ${raiz}projects/${clave}/repos/${repo}/pull-requests?create&sourceBranch=RAMA` }
    case 'Azure DevOps': return { abrir: `link ${s.sitio}/pullrequestcreate?sourceRef=RAMA&targetRef=${principal}`, cli: await instalado('az') && `az repos pr create --source-branch RAMA --target-branch ${principal} --title T --description D` }
    case 'Gitea': return { abrir: `link ${s.sitio}/compare/${principal}...RAMA`, cli: await instalado('tea') && `tea pr create --base ${principal} --head RAMA --title T --description D` }
    case 'Forgejo': return { abrir: `link ${s.sitio}/compare/${principal}...RAMA`, cli: await instalado('fj') && `fj pr create --base ${principal} --head RAMA "T"` }
    default: return { abrir: 'el link que el servidor escribe al subir la rama; si no escribe ninguno, no lo inventes' }
  }
}
const AYUDA = {
  Bitbucket: 'En Bitbucket ya no sirven las «app passwords» (hace falta un API token) y por ssh la dirección es git@ssh.bitbucket.org.',
  'Azure DevOps': 'En Azure DevOps el token tiene que ser de esa organización, no global.',
}

function modoFijado(comun) {
  const conf = process.env.SYNC_REPOS_CONF || join(CASA, '.config', 'sync', 'repos.conf')
  let hallado = null
  for (const l of leer(conf).split(/\r?\n/)) {
    const m = l.replace(/\s+#.*$/, '').match(/^\s*([^#\s].*?)\s+(directo|direct|pr)((?:\s+(?:publica|no-publica|privado))*)\s*$/)
    if (m && real(ampliar(m[1].replace(/^(["'])(.*)\1$/, '$2').replace(platform() === 'win32' ? /^\/([a-z])\//i : /^$/, '$1:/'))) === comun) hallado = { modo: m[2] === 'pr' ? 'pr' : 'directo', publica: m[3].match(/\S*publica/)?.[0], privado: /privado/.test(m[3]) }
  }
  return hallado
}

// Remoto: el que sigue la rama principal; si no, origin; si no, el primero.
async function elegirRemoto(raiz) {
  const remotos = lineas(await texto(raiz, 'remote'))
  let remoto = ''
  for (const b of ['main', 'master', 'trunk']) remoto ||= await texto(raiz, 'config', `branch.${b}.remote`)
  const suelto = !remotos.length && Boolean(remoto) && remoto !== '.'      // la principal sigue a una dirección sin nombre
  if (!remotos.includes(remoto)) remoto = remotos.includes('origin') ? 'origin' : remotos[0] ?? ''
  return { remotos, remoto, suelto }
}

// Una rama puede tener commits propios y no aportar nada: se fusionó aplastada o por otro camino. Dice cómo lo sabe, o nada.
async function yaEsta(raiz, rama, base) {
  const [junta, arbol, desde] = await Promise.all([texto(raiz, 'merge-tree', '--write-tree', base, rama), texto(raiz, 'rev-parse', `${base}^{tree}`), texto(raiz, 'merge-base', base, rama)])
  if (arbol && lineas(junta)[0] === arbol) return ` (juntarla no cambiaría nada en ${base})`
  if (!desde) return ''
  // Si la principal siguió cambiando, busca en ella un commit con exactamente el mismo cambio que toda la rama.
  const huella = async (...args) => (await correr('git', ['patch-id', '--stable'], { cwd: raiz, entrada: (await git(raiz, ...args)).out + '\n' })).out
  const rutas = await nombres(raiz, 'diff', '--name-only', '-z', desde, rama), mia = (await huella('diff', desde, rama)).split(' ')[0]
  if (mia && (await huella('log', '-p', '--no-merges', '--format=commit %H', `${desde}..${base}`, '--', ...(rutas.length < 60 ? rutas : []))).includes(mia)) return ` (${base} ya tiene un commit con este mismo cambio)`
  // Fusionada con rebase: cada commit llegó por separado. Una unión con arreglos propios no se puede comparar así.
  if (await texto(raiz, 'rev-list', '--count', '--merges', `${base}..${rama}`, '--') !== '0') return ''
  const uno = lineas(await texto(raiz, 'cherry', base, rama))
  return uno.length && uno.every((l) => l.startsWith('- ')) ? ` (${base} ya tiene estos mismos cambios)` : ''
}

// Qué tiene un .env que la carpeta principal no tiene igual. Dice los nombres, nunca los valores; lo que no entiende, lo cuenta.
function deEnv(texto) {
  const valores = new Map()
  const sueltas = texto.replace(/^[ \t]*(?:export[ \t]+)?([\w.-]+)[ \t]*=[ \t]*("(?:[^"\\]|\\[\s\S])*"|'[^']*'|[^\r\n]*)/gm, (todo, nombre, valor) => {
    if (!/^([A-Z][A-Z0-9_.-]*|[a-z][a-z0-9_.-]*|[a-z]+([A-Z][a-z]+)+)$/.test(nombre)) return todo                     // puede ser un trozo de una llave
    valores.set(nombre, valor.trim().replace(/^(["'])([\s\S]*)\1$/, '$2')); return ''
  })
  return { valores, sueltas: lineas(sueltas).map((l) => l.trim()).filter(Boolean) }
}
function compararEnv(wt, comun, f) {
  if (!existsSync(join(comun, f))) return `    ${f}: la carpeta principal no tiene este archivo`
  const uno = mirar(join(wt, f)), otro = mirar(join(comun, f))
  if (uno === null || otro === null) return `    ${f}: no lo pude leer. Antes de borrar la carpeta, copia el archivo entero`
  const suya = deEnv(uno), aqui = deEnv(otro), dif = [...suya.valores.keys()].filter((k) => aqui.valores.get(k) !== suya.valores.get(k))
  const faltan = dif.filter((k) => !aqui.valores.has(k)), otras = dif.filter((k) => aqui.valores.has(k)), sueltas = suya.sueltas.filter((l) => !aqui.sueltas.includes(l)).length
  return `    ${f}: ${[faltan.length && `en la carpeta principal falta ${faltan.join(', ')}`, otras.length && `tiene otro valor ${otras.join(', ')}`, sueltas && `tiene ${sueltas} líneas que la principal no tiene; copia el archivo entero`].filter(Boolean).join('; ') || 'la carpeta principal ya tiene lo mismo'}`
}

// Lo que la primera copia dejó fuera (entre MARCA y FIN en .gitignore; lo que la persona agregue después es suyo). Cuando ya se resolvió nadie se acuerda de esa línea, y la nota se queda sin copia para siempre.
async function afuera(raiz) {
  const e = leer(resolve(raiz, await texto(raiz, 'rev-parse', '--git-common-dir'), 'info', 'exclude')).split('\n'), aqui = e.filter((x, j) => x && e[j - 1] === SIN_COPIA), limpia = yaLimpias(raiz, '')
  const l = leer(join(raiz, '.gitignore')).split(/\r?\n/), i = l.findIndex((x) => x.startsWith(MARCA.slice(0, 20))), fin = l.findIndex((x, j) => j > i && (!x.trim() || x.startsWith(FIN.slice(0, 20))))
  const reglas = i < 0 ? [] : l.slice(i + 1, fin < 0 ? undefined : fin).filter((x) => !x.startsWith('#'))
  const todos = reglas.length ? (await nombres(raiz, 'ls-files', '-z', '-o', '-i', ...reglas.flatMap((x) => ['-x', x]))).filter((x) => !RUIDO.test(sinResultados(x)) && !esLlave(raiz, x)) : []
  // Si también lo deja fuera una línea que puso la persona, fue decisión suya: manda la última que coincide.
  const porque = todos.length ? (await correr('git', ['check-ignore', '--no-index', '-v', '-z', '--stdin'], { cwd: raiz, entrada: todos.join('\0') + '\0' })).out.split('\0') : [], suyos = new Set()
  for (let k = 0; k + 3 < porque.length; k += 4) if (porque[k] === '.gitignore' && porque[k + 1] - 1 > i && (fin < 0 || porque[k + 1] - 1 < fin)) suyos.add(porque[k + 3])
  if (aqui.length) for (const x of await nombres(raiz, 'ls-files', '-z', '-o', '-i', ...aqui.flatMap((y) => ['-x', y]))) { if (!todos.includes(x)) todos.push(x); suyos.add(x) }
  const repos = todos.filter((x) => suyos.has(x) && existsSync(join(raiz, x, '.git'))), f = todos.filter((x) => suyos.has(x) && !repos.includes(x))
  // Lo que git ya tenía y este script dejó como está en el servidor («skip-worktree»): aquí lleva la clave, y por eso no sube.
  const quietos = (await nombres(raiz, 'ls-files', '-v', '-z')).filter((x) => x.startsWith('S ')).map((x) => x.slice(2)).filter((x) => aqui.includes(comoRegla(x)) && existsSync(join(raiz, x))), abre = callado(() => quietos.filter((x) => { const t = mirar(join(raiz, x)); return t !== null && !esLlave(raiz, x) && !enTexto(t, x).length }))
  const limpios = callado(() => f.filter((x) => { const t = esLlave(raiz, x) || OPACO.test(x) || esDocumento(raiz, x) || porNombre([x], limpia).length ? null : SIN_TEXTO.test(x) ? '' : mirar(join(raiz, x)); return t !== null && !enTexto(t, x).length }))
  return { limpios, repos, abre, quietos, otros: [...f.filter((x) => !limpios.includes(x)), ...quietos.filter((x) => !abre.includes(x))] }
}

// Los archivos con dos versiones, y cuál se escribió después: entre las marcas, la de arriba es la de esta rama.
const enChoque = (wt, lista, otra) => Promise.all(lista.map(async (f) => {
  const [arriba, abajo] = await Promise.all(['HEAD', otra].map(async (r) => Number(await texto(wt, 'log', '-1', '--format=%ct', r, '--', `:(literal)${f}`))))
  return { f, marcas: /^<{7} /m.test(leer(join(wt, f))), dice: visto(f) + (arriba && abajo && arriba !== abajo ? ` (la de ${abajo > arriba ? 'abajo' : 'arriba'} se escribió después)` : '') }
}))
// Al resolver un choque en una nota, un agente se queda con una versión y pierde lo que solo decía la otra, sin contarlo. Se miran las uniones hechas aquí en las últimas tres horas.
const COMUNES = /^(?:para|porque|antes|desde|entre|sobre|cuando|hasta|como|pero|este|esta|esto|todo|todos|tiene|sigue|falta|los|las|con|por|que|una|uno|del|sin|son|hay|ver|más|muy|esa|ese|fue|van|era|the|and)$/i
// Las palabras que cargan el dato: números, nombres (también «Ana») y las de cuatro letras o más.
const palabras = (l) => new Set((l.match(/[\p{L}\d]+(?:[./-][\p{L}\d]+)*/gu) ?? []).filter((x) => /\d/.test(x) || (!COMUNES.test(x) && (x.length > 3 || /^\p{Lu}\p{L}{2}$/u.test(x)))).map((x) => x.toLowerCase()))
const FICHA = /^\s*[\w-]+:\s*["']?(?:[\w.:-]*|\d[\d./-]*[T ,]+\d{1,2}:\d\d(?::\d\d)?(?:\s?[ap]\.?m\.?)?)["']?\s*$/i                   // «updated: 2026-12-27»: vale la más nueva, no hay nada que devolver
async function quedoFuera(raiz, ramas) {
  const yo = (await texto(raiz, 'var', 'GIT_COMMITTER_IDENT')).match(/<(.*?)>/)?.[1], o = []
  for (const l of lineas(await texto(raiz, 'log', '--merges', '--since=3.hours', '-8', '--format=%H %ce', ...ramas, '--'))) {
    const [h, quien] = l.split(' '); if (quien !== yo) continue
    for (const t of (await git(raiz, '-c', 'merge.conflictStyle=diff3', 'show', '--remerge-diff', '--format=', '--unified=0', '--no-color', '--no-ext-diff', '--no-textconv', h, '--')).out.split(/^diff --git /m).slice(1)) {      // un git anterior a 2.35 no sabe, y aquí no se dice nada
      const f = t.match(/^\+\+\+ b\/(.+?)\t?$/m)?.[1]; if (!f || !esNota(f) || !/^-<{7} /m.test(t)) continue
      if (await texto(raiz, 'log', '-1', '--format=%h', '-Sotra versión', ...ramas, `^${h}`, '--', `:(literal)${f}`)) continue                                             // después alguien anotó las dos, o quitó la que no valía
      const hay = (await Promise.all(ramas.map((b) => texto(raiz, 'show', `${b}:${f}`)))).join('\n').split('\n').map(palabras), choques = []; let c
      const conClave = new Set((await Promise.all([1, 2].map((n) => texto(raiz, 'show', `${h}^${n}:${f}`)))).flatMap((x) => { const y = x.split('\n'); return enTexto(x, 'nota.md').filter(deVerdad).map((z) => y[z.match(/:(\d+): /)[1] - 1]?.trim()) }))
      for (const x of t.split('\n')) {
        if (/^-<{7} /.test(x)) choques.push(c = { lado: 'suya', suya: [], base: [], otra: [] })
        else if (/^-(?:\|{7}|={7})/.test(x) && c) c.lado = x[1] === '=' ? 'otra' : 'base'
        else if (/^->{7} /.test(x)) c = null
        else if (c && x[0] === '-') c[c.lado].push(x.slice(1))
      }
      // De cada línea que ya no está tal cual, qué palabras no quedaron en la más parecida de hoy.
      const perdidas = (van, base) => van.filter((x) => !FICHA.test(x)).map((x) => {
        const eran = new Set(base.flatMap((y) => [...palabras(y)])), p = [...palabras(x)], comun = (q) => p.filter((w) => q.has(w)).length, igual = hay.reduce((m, q) => (comun(q) > comun(m) ? q : m), new Set()), mitad = (q) => comun(q) >= p.length / 2
        return { x, faltan: p.filter((w) => !igual.has(w) && !eran.has(w)), quedo: mitad(igual), mitad }
      }).filter((y) => y.faltan.length)
      for (const { suya, base, otra } of choques) {
        const a = perdidas(suya, base), b = perdidas(otra, base), rivales = (y) => (a.includes(y) ? b : a).filter((z) => y.mitad(palabras(z.x)))
        for (const y of [...a, ...b]) {
          const { x, faltan } = y
          const l = x.trim(), ya = o.find((z) => z.f === visto(f) && z.l.slice(0, 40) === l.slice(0, 40)); if (deLinea(x, f).length || conClave.has(l)) continue
          if (!ya) o.push({ f: visto(f), l, faltan, eligio: y.quedo && !rivales(y).length })                         // a la otra versión de esa línea no le falta nada: eligió. Si no quedó una parecida, quizá la tarea se cerró
          else if (faltan.length > ya.faltan.length) Object.assign(ya, { l, faltan })                                    // las dos versiones de una misma línea, una vez
        }
      }
    }
  }
  return o
}
// Obsidian Git guarda la nota con las marcas del choque adentro cuando la persona pulsa «Commit all changes»: para git está todo resuelto, y nadie lo dice.
async function conMarcas(wt) {
  const f = await nombres(wt, 'grep', '-l', '-z', '-I', '--untracked', '-e', '^<<<<<<< ', '--', '*.md', '*.txt', '*.canvas', '*.csv'), r = []
  for (const x of f.slice(0, 200)) { const t = leer(join(wt, x)).replace(/^\s*(`{3,}|~{3,})[\s\S]*?^\s*\1.*$/gm, ''); if (/^<{7} [\s\S]*?^={7}\r?$[\s\S]*?^>{7} /m.test(t)) r.push(x) }
  return r
}
async function carpeta(wt, principal, comun, base, tronco, sube, idas, { mesas, suyos, remotos }) {
  if (!existsSync(wt)) return [`- ${visto(wt)}  [YA NO EXISTE EN EL DISCO]`]
  const gd = await texto(wt, 'rev-parse', '--absolute-git-dir')
  if (!gd) return Object.assign([`- ${visto(wt)}  [NO SE PUEDE LEER]`, '    SIN MIRAR: toda esta carpeta'], { ciega: true })
  if (await texto(wt, 'rev-parse', '--is-bare-repository') === 'true') return [`- ${visto(wt)}  (solo guarda la historia; no se trabaja aquí)`]
  const esPrincipal = real(wt) === comun
  const [rama, estado] = await Promise.all([
    texto(wt, 'symbolic-ref', '-q', 'HEAD').then((r) => r.replace('refs/heads/', '')),
    git(wt, 'status', '--porcelain', '-z', '--untracked-files=all', ...(esPrincipal ? [] : ['--ignored=matching']))])
  const cambiados = [], sinVer = [], ignorados = [], resultados = [], borrados = [], solos = [], chocan = []
  const partes = estado.out.split('\0')
  for (let i = 0; i < partes.length; i++) {
    const xy = partes[i].slice(0, 2), f = partes[i].slice(3)
    if (!f) continue
    if (/[RC]/.test(xy)) i++
    if (xy === '!!') { const r = f.match(RESULTADOS)?.[0]; if (r && !/(^|\/)(node_modules|\.venv|venv)\//.test(f)) { if (!resultados.includes(r)) resultados.push(r) } else if (!RUIDO.test(f)) ignorados.push(f) }
    else if (xy === '??') sinVer.push(f)
    else if (CAMBIA_SOLO.test(f) && !/[UD]|AA/.test(xy)) solos.push(f)
    else { cambiados.push(f); if (/U|AA|DD/.test(xy)) chocan.push(f); else if (xy.includes('D')) borrados.push(f) }
  }
  const { nuevos, proyectos, ruido, sueltos } = await loNuevo(wt, sinVer, mesas), web = RAMA_WEB.test(rama) && rama !== principal
  const medias = existsSync(join(gd, 'MERGE_HEAD')) ? ' | MERGE A MEDIAS' : existsSync(join(gd, 'rebase-merge')) || existsSync(join(gd, 'rebase-apply')) ? ' | REBASE A MEDIAS'
    : chocan.length ? ` | A MEDIAS: ${chocan.length} archivos con dos versiones sin resolver` : ''
  let rel = '', ya = '', porJuntar = 0, aparte = 0
  if (web) rel = ` | es la rama de la web: no se junta con ${principal}`
  else if (rama !== principal) {
    const [atras, adelante] = (await texto(wt, 'rev-list', '--left-right', '--count', `${tronco}...HEAD`, '--')).split(/\s+/)
    rel = adelante === undefined ? ' | sin historia común con la principal' : ` | ${adelante} por juntar, ${atras} por traer de ${principal}`
    porJuntar = adelante === undefined ? 1 : Number(adelante)
    if (Number(adelante)) rel += ya = await yaEsta(wt, 'HEAD', base)
  }
  const solo = sube ? Number(await texto(wt, 'rev-list', '--count', 'HEAD', '--not', ...idas, ...suyos, '--')) : 0
  if (solo && !ya) { const otra = await enOtra(wt, 'HEAD', remotos, suyos); rel += ` | ${solo} SIN SUBIR a ${otra ? sube + otra : 'ningún servidor'}` }
  const pocos = (l) => l.slice(0, 6).map(visto).join(', ') + (l.length > 6 ? ` y ${l.length - 6} más` : '')
  const o = [`- ${visto(wt)}`, `    rama ${visto(rama) || 'SIN RAMA'} | ${cambiados.length} cambiados | ${nuevos.length} nuevos${ruido ? ` (y ${ruido} de ruido)` : ''}${rel}${medias}`]
  if (!estado.ok) o.push('    AVISO: git no pudo leer el estado de esta carpeta')
  if (nuevos.length) o.push(`    nuevos: ${pocos(nuevos)}`)
  if (sueltos.size) o.push(`    RESULTADOS: ${pocos([...sueltos.keys()])} (${[...sueltos.values()].reduce((a, b) => a + b, 0)} archivos sin guardar). Si es un trabajo terminado (un video, una foto, una página), agrégalo; si lo hace un programa, pon esa carpeta en .gitignore`)
  if (solos.length) o.push(`    cambia solo: ${pocos(solos)}. No cuenta como pendiente. Para que no estorbe: «git rm -q --cached» de ese archivo, y agrégalo a .gitignore`)
  // Una rama que la principal ya recogió, y sin cambios, no se vuelve a subir: lo que quedó en medio de su historia no obliga a preguntar en cada cierre. Lo de la principal sí.
  const quietaRama = !solo && !cambiados.length && !nuevos.length, quieta = ya && !cambiados.length && !nuevos.length, ramaTapada = rama && visto(rama) !== rama && !quietaRama && !(await texto(wt, 'for-each-ref', `refs/remotes/*/${rama}`)), conTronco = esPrincipal && rama !== principal && tronco.startsWith('refs/heads/'), soloTronco = quieta && conTronco
  // Lo que entra con una unión a medias también va a subir, aunque todavía no esté en esta rama.
  const porEntrar = [existsSync(join(gd, 'MERGE_HEAD')) && 'MERGE_HEAD', ...['rebase-merge', 'rebase-apply'].map((x) => leer(join(gd, x, 'orig-head')).trim())].filter(Boolean)
  const { delicadas: vistas, ciegos, documentos: papeles, opacos } = await pendiente(wt, nuevos, soloTronco ? [tronco] : ['HEAD', ...porEntrar, ...(conTronco ? [tronco] : [])], sube, idas, !soloTronco && ya && base !== principal ? base : '',
    !ya && /^guardado-\d/.test(rama) && (await git(wt, 'rev-parse', '-q', '--verify', `refs/remotes/${sube}/${rama}`)).ok ? `${base}..refs/remotes/${sube}/${rama}` : '')
  if (ramaTapada && !quieta) { vistas.unshift(`${RAMA}: ${CONTRASENA}${EN_RAMA}`); HALLADAS.push(...rama.split('/').filter((x) => tapaParte(x) !== x).map((x) => ({ f: `refs/heads/${rama}`, nombre: x, v: queTapa(x), en: RAMA }))) }
  const [delicadas, documentos] = [vistas, papeles].map((l) => quieta && !soloTronco ? l.filter((x) => !x.endsWith(EN_COMMIT)) : l), claveEnCommit = delicadas.some((x) => x.includes(EN_COMMIT) || x.includes(EN_RAMA))
  // En la carpeta principal se mira también la rama principal: hay que nombrar la que de verdad la lleva.
  const frenan = !claveEnCommit ? [] : ramaTapada && !quieta && !delicadas.some((x) => x.includes(EN_COMMIT)) ? [rama] : soloTronco ? [principal] : !conTronco ? [rama] : (await Promise.all([[rama, 'HEAD'], [principal, tronco]].map(async ([r, punta]) => (await deCommits(wt, sinSubir([punta], sube, idas))).o.some(deVerdad) && r))).filter((x) => x !== false)
  o.push(...delicadas.slice(0, 12).map((x) => `    CLAVE: ${x}`))
  if (delicadas.length > 12) o.push(`    CLAVE: y ${delicadas.length - 12} más`)
  const marcas = chocan.length ? [] : await conMarcas(wt)
  // Con una clave adentro no se puede abrir para juntarlas: primero la pregunta.
  const conLlave = new Set(delicadas.map((x) => suArchivo(`    CLAVE: ${x}`))), tapadasAun = marcas.filter((f) => conLlave.has(visto(f))), libres = marcas.filter((f) => !conLlave.has(visto(f)))
  if (tapadasAun.length) o.push(`    DOS VERSIONES: ${pocos(tapadasAun)} ${tapadasAun.length > 1 ? 'tienen' : 'tiene'} adentro las marcas de un choque (<<<<<<<, =======, >>>>>>>), y también una clave. Primero la pregunta de la clave y --sacar; después ábrela, junta las dos versiones en una sola línea y borra las marcas`)
  if (libres.length) o.push(`    DOS VERSIONES: ${pocos(libres)} ${libres.length > 1 ? 'tienen' : 'tiene'} adentro las marcas de un choque (<<<<<<<, =======, >>>>>>>). No pares ni preguntes antes: deja una sola línea, súmale lo que solo diga la otra y, si se contradicen, al final así: «(la otra versión decía …)». Borra las marcas y guárdalo; al final di las dos versiones y pregunta cuál vale`)
  if (ciegos.length) o.push(`    SIN MIRAR: ${pocos(ciegos)}`)
  if (documentos.length) o.push(`    DOCUMENTO: ${pocos(documentos)}`)
  // Otro proyecto dentro de este: git solo apunta a él, no guarda lo que tiene.
  const lejos = await afuera(wt), traeOtra = lejos.quietos.length ? await nombres(wt, 'diff', '--name-only', '-z', `HEAD...${base}`, '--', ...lejos.quietos) : []
  if (traeOtra.length) { const aparte = (i) => `"$(git rev-parse --git-dir)/aparte-${i}"`, van = traeOtra.map((f) => cita(visto(f))); o.push(`    AL TRAER: el servidor cambió ${pocos(traeOtra)}, que aquí se quedó con la clave, y git se niega a juntar. No borres ni restaures ese archivo: en vez de «git merge», corre esto en esta carpeta, que trae lo demás y deja aquí lo de la persona: ${van.map((f, i) => `mv ${f} ${aparte(i)}`).join(' && ')} && git update-index --no-skip-worktree -- ${van.join(' ')} && git checkout -q -- ${van.join(' ')} && git merge --no-edit ${base.replace('refs/remotes/', '')}; ${van.map((f, i) => `mv ${aparte(i)} ${f}`).join('; ')}; git update-index --skip-worktree -- ${van.join(' ')}`) }
  const metidos = [...(await nombres(wt, 'ls-files', '-s', '-z')).filter((l) => l.startsWith('160000 ')).map((l) => l.split('\t')[1]), ...proyectos, ...lejos.repos.filter((f) => f.endsWith('/'))].filter((f) => existsSync(join(wt, f, '.git')))
  for (const f of metidos.slice(0, 8)) {
    const d = join(wt, f), bajados = lineas(leer(join(await texto(d, 'rev-parse', '--absolute-git-dir'), 'shallow')))      // en un clon recortado, el borde vino del servidor
    const n = Number(await texto(d, 'rev-list', '--count', 'HEAD', '--not', ...bajados, '--remotes', '--')), c = (await nombres(d, 'status', '--porcelain', '-z')).length
    if (n || c) aparte++
    const suelto = proyectos.includes(f) ? `No lo agregues aquí: pon «/${visto(f).replace(/•••/g, '*')}» en .gitignore` : ''
    if (n || c || suelto) o.push(`    APARTE: ${visto(f)} es otro proyecto dentro de este${n || c ? `, y aquí no se guarda lo que tiene (${c} archivos sin guardar, ${n} commits sin subir). ${suelto ? suelto + ', y corre' : 'Corre'} esto también ahí` : `. ${suelto}`}`)
  }
  // Los movidos no cuentan, ni los que cambiaron de nombre: el contenido es el mismo.
  const llegaron = new Set(nuevos.map((f) => basename(f))); let idos = borrados.filter((f) => !llegaron.has(basename(f)))
  if (idos.length > 2 && nuevos.length) { const ids = new Set(lineas((await correr('git', ['hash-object', '--stdin-paths'], { cwd: wt, entrada: nuevos.slice(0, 2000).filter((f) => !f.includes('\n')).join('\n') + '\n' })).out)), eran = new Map((await nombres(wt, 'ls-tree', '-r', '-z', '--full-tree', 'HEAD')).map((l) => [l.slice(l.indexOf('\t') + 1), l.split(/[ \t]/)[2]])); idos = idos.filter((f) => !ids.has(eran.get(f))) }
  if (idos.length > 2 && idos.length * 2 > cambiados.length) o.push(`    CUIDADO: ${idos.length} archivos aparecen borrados. Si nadie los borró a propósito, déjalos fuera de lo que guardes.`)
  if (ignorados.length) o.push(`    ignorados por git que se perderían al borrar la carpeta: ${pocos(ignorados)}`)
  o.push(...ignorados.filter((f) => /(^|\/)\.env[^/]*$/.test(f)).map((f) => compararEnv(wt, comun, f)))
  if (resultados.length) o.push(`    también se perderían estas carpetas de resultados: ${pocos(resultados)} (mira si hay un video o un documento terminado)`)
  if (lejos.limpios.length) o.push(`    FUERA DE LA COPIA: ${pocos(lejos.limpios)}. Ya no les veo una clave: borra su línea de .gitignore, si está ahí, y agrégalos con «git add -f»`)
  if (lejos.abre.length) o.push(`    FUERA DE LA COPIA: ${pocos(lejos.abre)}. Ya no les veo una clave: vuelven a la copia con ${lejos.abre.slice(0, 3).map((f) => `«git update-index --no-skip-worktree -- ${cita(visto(f))}»`).join(', ')}`)
  if (lejos.otros.length) o.push(`    FUERA DE LA COPIA: ${pocos(lejos.otros)} (${lejos.otros.length} en total; están solo en este equipo)`)
  const propios = /^guardado-/.test(rama) ? Number(await texto(wt, 'rev-list', '--count', 'HEAD', '--not', base, '--')) : 0
  return Object.assign(o, { claves: delicadas.map((x) => `    CLAVE: ${x}`), marcas: marcas.map(visto), rama, casa: esPrincipal, web, medias: !medias ? '' : /REBASE/.test(medias) ? 'git -c core.editor=true rebase --continue' : ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD'].some((x) => existsSync(join(gd, x))) ? 'git commit --no-edit' : 'git commit -m "docs: junta las dos versiones"', chocan: await enChoque(wt, chocan, /REBASE/.test(medias) ? 'REBASE_HEAD' : 'MERGE_HEAD'), claveEnCommit, frenan: claveEnCommit && !frenan.length ? [rama] : frenan, docsEnCommit: documentos.filter((x) => x.endsWith(EN_COMMIT)).length, docsSueltos: documentos.filter((x) => !x.endsWith(EN_COMMIT)).length, sueltos: sueltos.size, ruta: real(wt), cabeza: solo && !ya ? await texto(wt, 'rev-parse', 'HEAD') : '', ya: Boolean(ya), propios, porJuntar, aparte, opacos, fuera: lejos.otros.length, limpios: lejos.limpios.length + lejos.abre.length, ciega: !estado.ok, archivos: cambiados.length + nuevos.length, commits: ya ? 0 : solo, algo: cambiados.length + nuevos.length + (ya ? 0 : solo) })
}

async function ramaPrincipal(raiz, remoto) {                                // la última conocida, sin preguntar al servidor
  const dicha = remoto && (await texto(raiz, 'symbolic-ref', '-q', `refs/remotes/${remoto}/HEAD`)).replace(`refs/remotes/${remoto}/`, '')
  if (dicha) return dicha
  for (const b of ['main', 'master', 'trunk']) if ((await git(raiz, 'show-ref', '-q', '--verify', `refs/heads/${b}`)).ok) return b
  return (await texto(raiz, 'symbolic-ref', '-q', 'HEAD')).replace('refs/heads/', '') || 'main'
}
const RAMA_WEB = /^((gh|cf)-)?pages$/
// Las copias que cuentan: la de donde se trae y la de adonde se sube. Lo que solo está en otra (un servidor viejo) no está a salvo.
const cuentan = (remoto, sube) => [...new Set([remoto, sube])].filter(Boolean).map((r) => `--remotes=${r}`)
async function enOtra(dir, ref, remotos, suyos) {
  const r = []
  for (const x of remotos.filter((x) => !suyos.includes(`--remotes=${x}`))) if (await texto(dir, 'rev-list', '--count', ref, '--not', ...suyos, `--remotes=${x}`, '--') === '0') r.push(x)
  return r.length ? ` (solo está en la copia de ${r.join(', ')})` : ''
}
const aDonde = async (raiz, remotos, remoto) => { const d = await texto(raiz, 'config', 'remote.pushDefault'); return remotos.includes(d) ? d : remoto === 'upstream' && remotos.includes('origin') ? 'origin' : remoto }        // «gh repo fork» deja el ajeno en upstream y la copia propia en origin

// Una rama que el servidor ya borró deja aquí su copia vieja. No cuenta como subida; tampoco se borra: por eso el fetch va sin --prune.
// Y al revés: un clon de una sola rama (--depth) no se entera de las otras que sí están en el servidor. Esas van con su número.
async function borradas(raiz, remoto, vivo) {
  if (!vivo?.ok) return []
  const vivas = new Map([...vivo.out.matchAll(/^([\da-f]{40,64})\trefs\/heads\/(.+)$/gm)].map((m) => [m[2], m[1]]))
  const aqui = new Map(lineas(await texto(raiz, 'for-each-ref', `refs/remotes/${remoto}`, '--format=%(refname:lstrip=3)%09%(objectname)')).map((l) => l.split('\t')))
  const lejos = [...vivas].filter(([r, id]) => aqui.get(r) !== id).map(([, id]) => id).slice(0, 500)
  const estan = lejos.length ? lineas((await correr('git', ['cat-file', '--batch-check'], { cwd: raiz, entrada: lejos.join('\n') + '\n' })).out).filter((l) => / commit \d+$/.test(l)).map((l) => l.split(' ')[0]) : []
  return [...estan, ...[...aqui.keys()].filter((r) => r !== 'HEAD' && !vivas.has(r)).map((r) => `--exclude=${remoto}/${r}`)]
}

async function foto(donde, ya = []) {
  const { dice, raiz, suelta } = await abrir(donde)
  if (dice) return suelta ? sinRepo(dice, suelta, ya) : [dice]
  const gd = real(resolve(raiz, await texto(raiz, 'rev-parse', '--git-common-dir'))), propia = real(await texto(raiz, 'rev-parse', '--absolute-git-dir')) === gd
  const comun = basename(gd) === '.git' ? dirname(gd) : propia ? real(raiz) : gd; MISMAS.clear(); conocer(gd, comun); HALLADAS.length = 0
  const cerebro = esCerebro(raiz) || esCerebro(comun)

  const { remotos, remoto, suelto } = await elegirRemoto(raiz), sube = await aDonde(raiz, remotos, remoto)
  const s = remoto ? await reconocer(await texto(raiz, 'remote', 'get-url', remoto)) : { tipo: 'ninguno' }
  const red = { cwd: raiz, env: await conRed(raiz) }
  const [bajada, vivo, lector] = await Promise.all(remoto ? [
    correr('git', ['-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=15', 'fetch', '-q', remoto], { ...red, espera: ESPERA * 1000 }),
    correr('git', ['ls-remote', '--symref', remoto, 'HEAD', 'refs/heads/*'], { ...red, espera: 30000 }), quienLee(raiz, remotos, remoto)] : [])
  const leido = !remoto || bajada.ok
  // Una referencia dañada (iCloud duplica archivos dentro de .git) deja a git mudo: parecería que no hay nada que subir.
  const lectura = (await git(raiz, 'rev-parse', '-q', '--verify', 'HEAD')).ok ? await git(raiz, 'rev-list', '--count', '--max-count=1', 'HEAD', '--not', '--remotes', '--') : { ok: true }, rota = lectura.ok ? '' : lectura.err.trim().split('\n').pop().slice(0, 160)
  const idas = await borradas(raiz, remoto, vivo), suyos = cuentan(remoto, sube), mesas = await mesasDe(raiz)

  // Rama principal: la que dice el servidor ahora; si no contesta, la última conocida; si no, main o master.
  const principal = vivo?.out.match(/^ref: refs\/heads\/(\S+)\tHEAD$/m)?.[1] ?? await ramaPrincipal(raiz, remoto)
  const hay = async (ref) => (await git(raiz, 'show-ref', '-q', '--verify', ref)).ok
  const base = remoto && !idas.includes(`--exclude=${remoto}/${principal}`) && await hay(`refs/remotes/${remoto}/${principal}`) ? `${remoto}/${principal}` : principal
  const tronco = await hay(`refs/heads/${principal}`) ? `refs/heads/${principal}` : base

  if (s.tipo === 'desconocido') s.tipo = await averiguar(s, raiz, base)
  const fijado = modoFijado(comun)
  let modo = fijado?.modo, por = 'repos.conf'
  if (!modo) {
    const historia = await texto(raiz, 'log', base, '-60', '--format=%s%n%b', '--')
    const n = lineas(historia).filter((l) => /\(#\d+\)$|^Merge pull request |\(pull request #\d+\)$|^Merged PR \d+|^See merge request .*!\d+/.test(l.trim())).length
    const corta = n < 3 && await texto(raiz, 'rev-parse', '--is-shallow-repository') === 'true'
    modo = (n >= 3 || corta) && !cerebro ? 'pr' : 'directo'
    por = cerebro ? 'es un cerebro' : corta ? 'esta copia no trae la historia: con revisión, por prudencia' : `deducido: ${n} de los últimos 60 commits vienen de una revisión`
  }
  if (!remoto) { modo = 'directo'; por = 'no hay servidor' }

  const arbol = new Set(await nombres(raiz, 'ls-tree', '-r', '-z', '--name-only', base))
  // Lo que publica: lo que ya está en el servidor y lo que se subiría ahora, también dentro de subcarpetas.
  const aqui = new Set(await nombres(raiz, 'ls-files', '-z', '-co', '--exclude-standard')); await lasDeAlla(raiz, remoto && base !== principal && base, [...aqui])
  const todo = [...new Set([...arbol, ...aqui])].filter((f) => !DE_MUESTRA.test(f))
  const senales = [...new Set([...PUBLICAN.filter((f) => existsSync(join(raiz, f)) || existsSync(join(comun, f))), ...todo.filter((f) => f.split('/').length < 5 && PUBLICAN.some((p) => f === p || f.endsWith('/' + p)))])]
  const ci = { GitLab: '.gitlab-ci.yml', Bitbucket: 'bitbucket-pipelines.yml', 'Bitbucket propio': 'bitbucket-pipelines.yml', 'Azure DevOps': 'azure-pipelines.yml' }[s.tipo]
  // Una receta que llama a otra de este repo publica si la otra publica.
  const conLlamadas = (x) => x.replace(/(\buses\s*:\s*["']?)\.\/(\.(?:github|gitea|forgejo)\/[\w./-]+)/g, (todo, antes, g) => [g, `${g}/action.yml`, `${g}/action.yaml`].some((h) => PUBLICA_CON.test(sinComentarios(leer(join(raiz, h))))) ? `${antes}deploy/${g}` : todo)
  const recetas = await Promise.all(todo.filter((f) => f === ci || /^\.(github|gitea|forgejo)\/workflows\/[^/]+\.ya?ml$/.test(f)).map(async (f) => {
    const v = [...new Set([arbol.has(f) ? await texto(raiz, 'show', `${base}:${f}`) : '', aqui.has(f) ? leer(join(raiz, f)).replace(/\r/g, '').trim() : ''])].filter(Boolean).map(conLlamadas)
    const publican = v.filter((x) => ((f !== ci && /(deploy|pages|release|publi[cs]|desp(lieg|leg))[^/]*$/i.test(f)) || PUBLICA_CON.test(sinComentarios(x))) && !(f !== ci && soloEtiquetas(x)))
    return { f: publican.length ? f : '', rama: publican.some((x) => enOtraRama(f, x, principal)), revision: publican.some((x) => enOtraRama(f, x, principal, true)) }
  }))
  senales.push(...recetas.map((r) => r.f).filter(Boolean))

  const mirarlas = async () => porTandas(lineas(await texto(raiz, 'worktree', 'list', '--porcelain')).filter((l) => l.startsWith('worktree ')).map((l) => l.slice(9)), (wt) => carpeta(real(wt) === gd && propia ? raiz : wt, principal, comun, base, tronco, sube, idas, { mesas, suyos, remotos }))
  const [pasos, contra, primeras, ramas, apartados, ultimo] = await Promise.all([
    remoto && !cerebro && s.tipo !== 'carpeta' ? revision(s, principal, remoto) : {},
    base !== principal && tronco !== base ? texto(raiz, 'rev-list', '--left-right', '--count', `${base}...${tronco}`, '--') : '',
    mirarlas(),
    texto(raiz, 'for-each-ref', 'refs/heads', '--format=%(refname:lstrip=2)%09%(worktreepath)%09%(upstream:track)%09%(upstream:short)'),
    texto(raiz, 'stash', 'list', '--format=- cambio apartado (stash) del %cs'),
    s.tipo === 'GitHub' && !senales.length && await sesion('gh', s.host) ? correr('gh', ['api', '--hostname', s.host, `repos/${s.ruta}/deployments?per_page=1`, '--jq', '.[0].environment // ""'], { espera: 15000 }) : null,
  ])
  let carpetas = primeras
  // La misma clave puede estar en otra nota, sin nada que la anuncie. Con una ya vista, se mira todo otra vez buscándola.
  const mismas = HALLADAS.length ? (await loQueBusca(raiz, base)).sueltas.filter((v) => !CONOCIDAS.has(v)) : []
  if (mismas.length) { mismas.slice(0, 200).forEach((v) => MISMAS.add(v)); HALLADAS.length = 0; tapadas.clear(); POR_DUDA.clear(); carpetas = await mirarlas() }
  if (ultimo?.ok && ultimo.out) senales.push(`GitHub registra despliegues: ${ultimo.out}`)
  let publica = senales.length ? `subir a ${principal} puede poner la web en línea (${senales.slice(0, 3).join(', ')})` : ''
  if (!publica && s.sitio && !cerebro && (todo.some((f) => PARECE_WEB.test(f)) || todo.filter((f) => /^([^/]+\/){0,3}package\.json$/.test(f)).slice(0, 20).some((f) => PAQUETE_WEB.test(leer(join(raiz, f)))))) publica = `no lo sé: parece una web y desde aquí no se ve si algún servicio publica ${principal} solo`
  const ramaWeb = remoto ? carpetas.find((c) => c.web && c.algo)?.rama ?? '' : ''
  if (!publica && (ramaWeb || RAMA_WEB.test(principal))) publica = `subir ${ramaWeb || principal} puede poner la web en línea`
  const otraRama = recetas.some((r) => r.rama), enRevision = recetas.some((r) => r.revision), dioOK = fijado?.publica === 'publica'
  if (publica && dioOK) publica += '. Ya dio su OK para este repo'

  const supe = lector?.ve ?? (s.sitio ? 'no sé' : undefined), ve = supe === 'no sé' && fijado?.privado ? 'cuenta' : supe
  const o = [`repo:       ${visto(comun)}${cerebro ? '  (es un cerebro)' : ''}`]
  if (remoto) {
    o.push(`servidor:   ${s.host || 'carpeta de este equipo'} (${s.tipo}), remoto ${remoto}`)
    if (bajada.cortado) o.push(`AVISO:      traer lo nuevo de ${remoto} pasó de ${ESPERA} segundos y lo corté: hay mucho por bajar o el servidor no contesta (¿VPN apagada?). Corre «git fetch ${remoto}» en segundo plano y vuelve a mirar.`)
    else if (/bad object refs\/\S.* \d+$/m.test(bajada.err)) o.push(`AVISO:      no pude leer ${remoto}: iCloud o OneDrive duplicó un archivo interno de git («${bajada.err.match(/bad object (refs\/\S.* \d+)$/m)[1]}»). Muévelo fuera de .git, sin borrarlo, y vuelve a mirar`)
    else if (!leido) o.push(`AVISO:      no pude leer ${remoto} (sin red, sin sesión o sin permiso). Lo de adelante y atrás puede ser viejo. Si tu agente corre sin red, repite esto con permiso de red. ${AYUDA[s.tipo] ?? ''}`.trim())
    if (ve) o.push(`visible:    ${VISIBLE[ve]}${!lector || lector.s.sitio === s.sitio ? '' : ` (sube a ${lector.s.host}/${lector.s.ruta})`}`)
    if (remotos.some((r) => r !== remoto && r !== sube)) o.push(`otros:      ${remotos.filter((r) => r !== remoto && r !== sube).join(', ')} (no se tocan: di que esa copia no recibe esto)`)
    if (sube !== remoto) o.push(`AVISO:      este repo sube a ${sube}, no a ${remoto}: usa ${sube} para subir y ${remoto} solo para traer`)
  } else o.push(suelto ? 'servidor:   la rama principal sigue a una dirección sin nombre. Dale uno antes de seguir: git remote add origin <dirección>' : 'servidor:   NINGUNO. Lo guardado queda solo en este equipo.')
  const [atras, adelante] = contra.split(/\s+/)
  o.push(`principal:  ${principal}${adelante !== undefined ? ` (${adelante} por subir, ${atras} por traer de ${base})` : remoto && vivo.ok && !vivo.out ? ` (nunca se subió a ${remoto})` : ''}`)
  o.push(`modo:       ${modo} (${por})`)
  if (pasos.abrir) o.push(`revisión:   ${pasos.abrir}`)
  if (pasos.cli) o.push(`o con:      ${pasos.cli}   (instalado; mira su --help antes)`)
  if (pasos.ver && modo === 'pr') o.push(`abiertas:   ${pasos.ver}`, `pruebas:    ${pasos.pruebas}`, `juntar:     ${pasos.juntar}`)
  // En un servidor vacío no hay web que cuidar, y la primera rama que recibe queda como la principal: tiene que ser esta. Una receta propia sí puede publicar desde la primera subida.
  const vacio = Boolean(remoto && vivo?.ok && !vivo.out.trim()), estrena = vacio && !recetas.some((r) => r.f), sinPrincipal = Boolean(remoto && vivo?.ok && vivo.out.trim() && !vivo.out.split('\n').some((l) => l.endsWith(`\trefs/heads/${principal}`)) && await hay(`refs/heads/${principal}`))
  const publicaria = remoto && publica && fijado?.publica !== 'no-publica', avisa = publicaria && !estrena
  if (publicaria) o.push(`publica:    ${avisa ? publica : `todavía nada, porque en ${sube} no hay ninguna rama. Más adelante, ${publica}`}`)
  // Lo que se puede subir sin preguntar. Una sola respuesta, para que nadie tenga que deducirla.
  const conSi = (x) => ya.some((f) => mismo(visto(f), suArchivo(x))), sitios = carpetas.map((c) => [c.ruta ?? '', (c.claves ?? []).filter((x) => !conSi(x))]), faltaron = carpetas.flatMap((c) => (c.claves ?? []).filter(conSi)), hayLinea = (x) => carpetas.flat().some((l) => l.startsWith(`    ${x}:`)), conClave = hayLinea('CLAVE')
  if (!remoto && (conClave || hayLinea('DOCUMENTO'))) o.push('al subir:   todavía no hay servidor. La primera copia en internet sube toda la historia: antes de crearla, resuelve con la persona lo de CLAVE y DOCUMENTO (abajo). No abras un archivo con una clave: quedaría escrita en esta conversación.' + preguntaClave(sitios).replace('Pregunta al final', 'Si quiere la copia, pregunta'))
  // Una clave que ya está en un commit frena esa rama siempre. Un documento, solo si por el nombre es delicado: eso lo decide el agente.
  const retenida = (c) => c.claveEnCommit, espera = carpetas.some(retenida), conDoc = carpetas.some((c) => c.docsEnCommit), quietas = espera && carpetas.every((c) => !c.algo || retenida(c)), pideClave = remoto && conClave && preguntaClave(sitios), candadoVa = o.length
  const suya = !remoto ? '' : ve === 'todos' ? 'PREGUNTA antes de subir nada, tampoco una rama. Haz el commit y, al final, di qué va a poder leer cualquiera y espera un sí'
    : ve === 'no sé' ? 'PREGUNTA antes de subir nada, tampoco una rama: no pude comprobar quién lo puede leer. Haz el commit y pregunta al final. Si dice que es privado, recuérdalo ' + (fijado ? 'agregando «privado» al final de su línea en ~/.config/sync/repos.conf' : `con esta línea en ~/.config/sync/repos.conf: ${visto(comun)} ${modo} privado`)
    : avisa && !dioOK ? (vacio ? `PREGUNTA antes de subir nada: la primera subida es ${principal}, y esa receta puede poner la web en línea. Haz el commit y pregunta al final` : ramaWeb ? `PREGUNTA antes de subir nada: ${ramaWeb} es la rama de la web, y subirla la cambia. Haz el commit y pregunta al final` : otraRama ? 'PREGUNTA antes de subir nada: esa receta corre al subir cualquier rama, no solo la principal. Haz el commit y pregunta al final' : quietas ? '' : `${principal} solo con un sí a «¿Lo pongo en línea?», porque puede cambiar la web; otro /guardar o /sync no es ese sí. ${`${espera ? 'Las demás ramas, sin esperar la respuesta' : 'No esperes la respuesta para subir'}${conDoc ? ' (salvo la rama con un documento delicado en un commit, que espera su sí)' : ''}: ${modo === 'pr' ? enRevision ? `sube ya ${espera ? 'cada una' : 'tu rama'} sin abrir la revisión, porque esa receta también publica desde una revisión` : `sube ya ${espera ? 'cada una' : 'tu rama'} y abre la revisión` : 'sube ya los commits en otra rama, sin juntarlos con ' + principal}, y pregunta al final`}`) : ''
  // Con una clave en un commit, una sola orden y sin ningún comando al lado: con «no la subas todavía» junto al que crea la copia, un agente la creó y la subió.
  const ramasDe = (l) => [...new Set(l.flatMap((c) => (retenida(c) ? c.frenan : [c.rama]).map((r) => r || `la carpeta ${basename(c.ruta)}`)))].map(visto).slice(0, 4).join(', '), frenadas = carpetas.filter(retenida), frenaPrincipal = frenadas.some((c) => c.frenan.includes(principal))
  // Una pregunta a la vez: mientras se resuelve la clave, lo demás solo sube si no hay que preguntar nada más.
  const pregunta = !espera || !(/^PREGUNTA/.test(suya) || (vacio && !suya)) ? suya : quietas ? '' : `NADA sube todavía, tampoco las ramas sin clave: ${ve === 'todos' ? 'cualquiera las podría leer' : ve === 'no sé' ? 'no pude comprobar quién las puede leer' : vacio ? 'el servidor está vacío, y la primera rama que reciba queda como la principal' : 'subirlas puede cambiar la web'}. Haz el commit, y eso se ve cuando lo de la clave esté resuelto`, nadaSube = /^(PREGUNTA|NADA)/.test(pregunta)
  if (rota) o.push(`al subir:   NO SUBAS nada: git no puede leer la historia de aquí («${rota}»), así que no sé qué falta subir ni si lleva una clave. Si nombra un archivo con un número o vacío dentro de .git/refs, muévelo fuera de .git, sin borrarlo, y vuelve a mirar`)
  else if (remoto && faltaron.length) o.push(`al subir:   NO SUBAS ${ramasDe(frenadas) || 'todavía lo que lleva la clave'}. La persona ya dijo que sí a sacarla de ${[...new Set(faltaron.map(suArchivo))].slice(0, 4).join(', ')}: no preguntes otra vez. Haz lo que dice arriba y corre esa orden de nuevo${sitios.some(([, l]) => deClave(l).length) ? `. Además,${preguntaClave(sitios)}` : ''}`)
  else if (remoto && conClave) o.push(`al subir:   ${paraClave(sitios, !pregunta && !espera, espera && `NO SUBAS ${ramasDe(frenadas)}, ni como copia, ni ${ramasDe(frenadas).includes(',') ? 'las' : 'la'} juntes con otra rama: ${carpetas.some((c) => (c.claves ?? []).some((x) => x.includes(EN_COMMIT))) ? 'un commit que falta subir lleva la clave y saldría con él' : 'su nombre lleva la clave y saldría con ella'}.`).replace('Pregunta al final con', cerebro ? 'Pregunta al final con' : 'Guarda y sube primero lo que anotaste en tu cerebro, y en el mensaje final pregunta con')}`)
  // Una sola orden: con PREGUNTA no se sube nada, tampoco «lo demás».
  if (rota) { /* ya está dicho */ } else if (remoto && hayLinea('DOCUMENTO')) o.push(espera && (nadaSube || carpetas.every((c) => !(c.docsEnCommit || c.docsSueltos) || retenida(c))) ? 'documentos: hay nuevos (mira DOCUMENTO abajo; por dentro no los miro). No suben todavía. Cuando lo de la clave esté resuelto, pide un sí para los que por el nombre puedan ser de un cliente, un contrato o una grabación' : nadaSube ? 'al subir:   hay documentos nuevos (mira DOCUMENTO abajo; por dentro no los miro). Nómbralos en la pregunta: también los podrían leer' : !carpetas.some((c) => c.docsSueltos) ? 'al subir:   hay documentos en un commit sin subir (mira DOCUMENTO abajo; por dentro no los miro). Si por el nombre alguno puede ser de un cliente, un contrato o una grabación, esa rama espera un sí para ese documento: pídelo al final. Si no, no la frenan' : 'al subir:   hay documentos nuevos (mira DOCUMENTO abajo; por dentro no los miro). Si por el nombre alguno puede ser de un cliente, un contrato o una grabación, guarda ' + (espera ? 'lo demás' : 'y sube ya lo demás') + ' sin él, y al final pide un sí para ese. Si ya está en un commit, esa rama espera el sí')
  const opacos = [...new Set(carpetas.flatMap((c) => c.opacos ?? []))]
  if (rota) { /* ya está dicho */ } else if (pregunta) o.push(`al subir:   ${pregunta}`)
  else if (remoto && !conClave && !hayLinea('DOCUMENTO')) o.push(`al subir:   no hay nada que preguntar: ${ve ? 'no es público' : 'la copia va a una carpeta'}, ${avisa ? 'ya dijo que sí a publicar desde aquí' : `no veo que publique una web${s.tipo === 'GitHub' && !cerebro && !ultimo?.ok ? ' (sin sesión de gh no pude preguntárselo a GitHub)' : ''}`} y no encontré claves en ${hayLinea('SIN MIRAR') ? 'lo que pude mirar (abajo dice qué no; ábrelo tú)' : 'lo pendiente'}${opacos.length ? `. Por dentro no miro un Word, un Excel ni un PDF: ${opacos.slice(0, 4).map(visto).join(', ')}${opacos.length > 4 ? ` y ${opacos.length - 4} más` : ''}` : ''}`)
  if (vacio && !pregunta && !espera && !rota) o.push(`al subir:   es la primera subida: empieza por ${principal}, con «git push -u ${sube} ${principal}»`)
  // Lo que no puede ir a la principal todavía, o está sin rama, va en una aparte. Con la orden exacta, para que no quede solo aquí ni desaparezca de la vista.
  const aparte = remoto && !vacio && !nadaSube && (modo === 'pr' || (avisa && !dioOK)), usadas = new Set([...lineas(ramas).map((l) => l.split('\t')[0]), ...[...(vivo?.out ?? '').matchAll(/\trefs\/heads\/(.+)$/gm)].map((m) => m[1]), ...lineas(await texto(raiz, 'for-each-ref', 'refs/remotes', '--format=%(refname:lstrip=3)'))]), hoy = dia()
  for (const c of carpetas) {
    const copia = /^guardado-\d/.test(c.rama), vieja = copia && c.propios && c.ya       // una copia que hizo esta skill, y que la principal ya recogió
    const volver = copia && c.casa && (vieja || !c.propios) && (!c.algo || (vieja && !aparte))
    if (c.medias) { c.splice(2, 0, `    al guardar aquí: todavía no se puede cambiar de rama ni guardar una nota suelta. Primero termina la unión que está a medias${comoTerminar(c, espera, !remoto || !(nadaSube || (aparte && (!c.rama || c.rama === principal))))}`); continue }
    if (volver) c.splice(2, 0, `    ${c.algo ? 'al guardar aquí: antes del commit' : 'al terminar'}, vuelve a la principal, que ya tiene lo de esta rama: ${Number(adelante) ? `«git switch ${principal}» y «git merge ${base}»` : `«git fetch . ${base}:${principal}» y «git switch ${principal}»`}`)
    if (remoto && retenida(c) && c.rama && !vieja) { if (c.archivos) c.splice(2, 0, '    al guardar aquí: haz el commit en esta misma rama, sin crear otra, y no la subas'); continue }
    if (remoto && frenaPrincipal && modo === 'directo' && !nadaSube && c.rama && c.rama !== principal && !c.web && (c.archivos || c.commits)) { c.splice(2, 0, `    al guardar aquí: haz el commit y sube solo esta rama, «git push -u ${sube} ${visto(c.rama)}». No la juntes con ${principal}, que lleva la clave`); continue }
    if (volver || !c.algo || !(vieja || !c.rama || (aparte && c.rama === principal))) continue
    let nueva = `guardado-${hoy}`; for (let i = 2; usadas.has(nueva); i++) nueva = `guardado-${hoy}-${i}`
    usadas.add(nueva)
    c.splice(2, 0, `    al guardar aquí: antes del commit, «git switch -c ${nueva}${vieja ? ` ${base}» (${principal} ya tiene lo de la rama de ahora)` : '»'}${c.rama === principal && Number(adelante) ? ` y «git branch -f ${principal} ${base}»` : ''}. ${retenida(c) ? 'NO LA SUBAS: ya lleva la clave en un commit. Deja' : c.docsEnCommit && !nadaSube ? 'Si el documento que ya está en un commit es delicado, no la subas todavía; si no, súbela. Deja' : nadaSube ? 'Deja' : cerebro && !c.casa && !aparte ? `Sube esa rama y júntala con ${principal} en ${visto(comun)}, que es la carpeta que la persona ve en Obsidian. Deja` : 'Sube esa rama y deja'} la carpeta en ella${cerebro && !c.casa && !aparte ? '' : ': así la persona sigue viendo sus cambios'}`)
  }
  if (!cerebro) o.push('cerebro:    no es esta carpeta. Si anotaste en otra, corre esto también ahí, guárdala y súbela')
  o.push('', 'carpetas de trabajo:', ...carpetas.flat())

  const conTronco = (await git(raiz, 'rev-parse', '-q', '--verify', tronco)).ok
  const solas = await porTandas(lineas(ramas), async (l) => {
    const [rama, wt, rastro, sigue] = l.split('\t'), ref = `refs/heads/${rama}`, esTronco = ref === tronco
    if ((wt && existsSync(wt)) || (esTronco && !remoto)) return null
    const n = Number(await texto(raiz, 'rev-list', '--count', '--no-merges', ref, '--not', ...idas, ...suyos, ...(conTronco && !esTronco ? [tronco] : []), '--'))
    if (!n) return null
    const ya = await yaEsta(raiz, ref, base)
    const ida = rastro === '[gone]' || idas.includes(`--exclude=${sigue}`)                                       // el servidor borró su copia, casi siempre porque ya se fusionó
    return ya && ida ? null : { ya, ref, rama, dice: `- rama ${visto(rama)}: ${n} commits, el último del ${await texto(raiz, 'log', '-1', '--format=%cs', ref, '--')}${ya || (ida ? ' (el servidor ya borró su copia y no la reconozco en la principal)' : await enOtra(raiz, ref, remotos, suyos))}` }
  })
  // Una carpeta de trabajo sin rama que alguien borró a mano: sus commits no están en ninguna rama, y git acaba por borrarlos.
  for (const b of (await texto(raiz, 'worktree', 'list', '--porcelain')).split(/\n\s*\n/)) {
    const ruta = b.match(/^worktree (.+)$/m)?.[1], id = b.match(/^HEAD ([\da-f]{40,64})$/m)?.[1]; if (!ruta || !id || !/^detached$/m.test(b) || existsSync(ruta)) continue
    const n = Number(await texto(raiz, 'rev-list', '--count', id, '--branches', '--not', ...idas, ...suyos, '--')) - Number(await texto(raiz, 'rev-list', '--count', '--branches', '--not', ...idas, ...suyos, '--')); if (!n) continue
    let nueva = `guardado-${hoy}`; for (let i = 2; usadas.has(nueva); i++) nueva = `guardado-${hoy}-${i}`
    usadas.add(nueva); solas.push({ ya: '', dice: `- ${visto(ruta)} ya no existe y su trabajo no quedó en ninguna rama (${n} commits). Antes de nada: «git branch ${nueva} ${id.slice(0, 12)}»` })
  }
  const sueltas = solas.filter(Boolean), stash = lineas(apartados)
  // Nadie abre esas ramas, así que nadie vería la clave hasta que ya subió con una de ellas.
  const enRamas = []; for (const x of sueltas) if (x.rama && !x.ya && visto(x.rama) !== x.rama) { x.dice += '. OJO: su nombre lleva una clave. No la subas ni la juntes'; const en = `la rama ${visto(x.rama)}`; enRamas.push(en); HALLADAS.push({ f: x.ref, nombre: x.rama, v: queTapa(x.rama), en }) }
  const mirables = sueltas.filter((x) => x.ref && !x.ya), cuantas = mirables.length ? Number(await texto(raiz, 'rev-list', '--count', ...sinSubir(mirables.map((x) => x.ref), sube, idas))) : 0
  if (cuantas > TOPE) sueltas.push({ ya: 'x', dice: `- no miré si esas ramas llevan una clave: son ${cuantas} commits. Antes de subir una, corre --claves estando en ella` })
  else if (cuantas && (await deCommits(raiz, sinSubir(mirables.map((x) => x.ref), sube, idas))).o.some(deVerdad)) for (const x of mirables) {
    const f = [...new Set((await deCommits(raiz, sinSubir([x.ref], sube, idas))).o.filter(deVerdad).map((y) => y.replace(/(:\d+)?: .*/, '')))]
    enRamas.push(...f); if (f.length) x.dice += `. OJO: lleva una clave en un commit, en ${f.slice(0, 3).join(', ')}. No la subas ni la juntes; con un sí a sacarla, corre este script con --sacar ${cita(visto(raiz))} ${f.slice(0, 4).map((y) => cita(y)).join(' ')}`
  }
  // El candado, --dejar y «todas» trabajan con la misma lista que ve la persona; lo que ya está en el servidor no se frena.
  const alaVista = new Set([...carpetas.flatMap((c) => c.claves ?? []).filter((x) => !x.includes(EN_SERVIDOR)).map(suArchivo), ...enRamas]), vistas = HALLADAS.filter((x) => alaVista.has(x.en)); HALLADAS.length = 0; for (const x of vistas) HALLADAS.push(x)
  const cerrojo = await candado(raiz, gd, base, Boolean(rota) || cuantas > TOPE || carpetas.flat().some((l) => /NO SE PUEDE LEER|git no pudo leer|commits sin subir \(corre --claves/.test(l)), idas); if (cerrojo) o.splice(candadoVa, 0, cerrojo)
  if (sueltas.length || stash.length) o.push('', 'solo en este equipo:', ...sueltas.map((x) => x.dice), ...stash)
  // El veredicto, lo último que se lee: para que nadie diga «todo guardado» con algo fuera. Un commit que está en varias carpetas cuenta una vez.
  const cabezas = [...new Set(carpetas.map((c) => c.cabeza).filter(Boolean))], unicos = cabezas.length ? Number(await texto(raiz, 'rev-list', '--count', ...cabezas, '--not', ...idas, ...suyos, '--')) : 0
  const fuera = await quedoFuera(raiz, [...new Set(['HEAD', ...(tronco.startsWith('refs/heads/') ? [tronco] : (await git(raiz, 'rev-parse', '-q', '--verify', `refs/heads/${principal}`)).ok ? [`refs/heads/${principal}`] : [])])])
  const perdio = fuera.filter((x) => x.eligio), conDos = [...new Set(carpetas.flatMap((c) => c.marcas ?? []))], sueltasDe = carpetas.filter((c) => !retenida(c) && Number(c.commits))
  const suma = (k) => carpetas.reduce((n, c) => n + (Number(c[k]) || 0), 0), sinGuardar = suma('archivos'), porSubir = remoto ? unicos || suma('commits') : 0, lejosDeCasa = cerebro && !frenaPrincipal && carpetas.some((c) => c.ruta === real(raiz) && !c.casa && c.porJuntar && !c.ya && !retenida(c)), limpios = suma('limpios'), mitades = carpetas.filter((c) => c.medias).map((c) => visto(c.ruta)), van = (n, uno, varios) => n && `${n} ${n === 1 ? uno : varios}`
  const solo = [van(sueltas.filter((x) => !x.ya).length, 'rama', 'ramas'), van(stash.length, 'cambio apartado', 'cambios apartados'), van(suma('aparte'), 'proyecto APARTE', 'proyectos APARTE'), van(suma('sueltos'), 'carpeta de RESULTADOS', 'carpetas de RESULTADOS'), van(suma('fuera'), 'archivo FUERA DE LA COPIA', 'archivos FUERA DE LA COPIA')].filter(Boolean).join(', ')
  o.push('', `resumen:    ${rota ? 'git no pudo leer la historia (arriba): no digas que está todo guardado ni subido' : suma('ciega') ? 'hay una carpeta que no pude leer (arriba): no digas que está todo guardado' : sinGuardar || porSubir || limpios || lejosDeCasa || mitades.length || sinPrincipal || perdio.length || conDos.length ? `FALTA ${[conDos.length && `resolver las dos versiones de ${conDos.slice(0, 3).join(', ')} (arriba)`, perdio.length && `devolver lo que se perdió al juntar dos versiones de ${[...new Set(perdio.map((x) => x.f))].slice(0, 3).join(', ')} (abajo)`, mitades.length && `terminar la unión que está a medias en ${mitades.join(', ')}`, sinPrincipal && `subir ${principal}, que todavía no está en el servidor`, sinGuardar && `guardar ${sinGuardar} archivos`, limpios && `agregar ${van(limpios, 'archivo que ya no tiene', 'archivos que ya no tienen')} clave (FUERA DE LA COPIA)`, porSubir && (espera ? `resolver la clave de ${ramasDe(frenadas)}, que hasta entonces NO SE SUBE${sueltasDe.length && !nadaSube ? `, y subir ${ramasDe(sueltasDe)}` : ''}` : `subir ${porSubir} commits`), lejosDeCasa && `juntar esta rama con ${principal} en ${visto(comun)}: hasta entonces la persona no ve la nota en Obsidian`].filter(Boolean).join(' y ')}. Si terminas así, di cuáles quedaron sin copia y por qué${solo && `. Además, solo en este equipo: ${solo}`}`
    : !remoto ? `${suma('fuera') ? `guardado solo en este equipo, menos ${van(suma('fuera'), 'archivo FUERA DE LA COPIA, que no está', 'archivos FUERA DE LA COPIA, que no están')} ni en git` : 'todo guardado, pero solo en este equipo'}` : !leido ? 'no pude leer el servidor: no digas que está todo al día' : solo ? `guardado y subido, menos lo que está solo en este equipo (arriba): ${solo}. Dilo; no digas «todo»` : 'todo guardado y subido: dilo así, no «en línea»'}`)
  // Si se quedó con una versión, lo de la otra se perdió: hay que devolverlo. Si las dos cambiaron, quizá la reescribió a propósito.
  if (fuera.length) o.push(`al juntar:  ${perdio.length ? `se quedó una sola de las dos versiones y se perdió lo de la otra, ${cuentaFuera(perdio)}. Agrégalo ahora al final de la línea que quedó, así: «(la otra versión decía …)». ${espera ? 'Guárdalo, sin subirlo todavía' : nadaSube || aparte ? 'Guárdalo y sigue lo que dice «al subir»' : 'Súbelo'}, y al final di las dos y pregunta cuál vale. Sáltalo solo si la persona ya eligió` : `quedó fuera, ${cuentaFuera(fuera)}. Si es algo que todavía vale, súmalo a la línea que quedó y ${espera ? 'guárdalo, sin subirlo todavía' : nadaSube || aparte ? 'sigue lo que dice «al subir»' : 'súbelo'}. Si no, sigue`}`)
  // Las frases para contarlo, ya escritas. Van al final porque casi siempre se lee solo el final.
  const enEspera = carpetas.filter((c) => c.rama !== undefined && !c.ya && (c.archivos || (c.rama === principal ? Number(adelante) : c.web ? c.commits : c.porJuntar))).map((c) => visto(c.rama) || 'la carpeta sin rama')
  if (avisa && !dioOK && (enEspera.length || Number(adelante) || sinPrincipal)) o.push(`al contarlo: la web sigue igual${carpetas.length > 1 && enEspera.length ? ` en lo de ${enEspera.slice(0, 3).join(', ')}` : ''}. ${pideClave ? 'Dilo, pero pregunta primero lo de la clave; «¿Lo pongo en línea?» va en el mensaje siguiente, y un sí a lo primero no vale para esto' : 'Pregunta «¿Lo pongo en línea?» y espera un sí claro; otro /guardar o /sync no lo es'}`)
  else if (avisa) o.push(`al contarlo: si subiste ${principal}, eso no prueba que la web ya cambió. Si no la abriste ni lo confirmó el servidor, anota y di «La mandé a publicar; no comprobé si ya se ve», no «En línea»`)
  const saco = await sacada(raiz)
  if (saco) o.push(`al contarlo: ${saco}`)
  return o
}
const cuentaFuera = (l) => l.slice(0, 3).map((x) => `en ${x.f}: «${x.l.length > 160 ? x.l.slice(0, 160) + '…' : x.l}» (ya no dice: ${x.faltan.slice(0, 8).join(', ')}${x.faltan.length > 8 ? '…' : ''})`).join('; ') + (l.length > 3 ? ` y ${l.length - 3} más` : '')
// Con dos versiones de una nota no se para ni se elige una: se queda lo de las dos, se sube, y se pregunta al final.
function comoTerminar({ medias, chocan, claves = [] }, espera, sube) {
  const nada = ' y NO la subas: lleva una clave en un commit, y eso va primero'
  if (!chocan.length) return `: ya no quedan dos versiones, así que basta «${medias}»${espera ? `,${nada}` : ''}`
  const conLlave = new Set(claves.map(suArchivo)), tapadas = chocan.filter((x) => conLlave.has(visto(x.f))); chocan = chocan.filter((x) => !tapadas.includes(x))
  const solos = chocan.filter((x) => CAMBIA_SOLO.test(x.f)), notas = chocan.filter((x) => esNota(x.f) && !solos.includes(x)), otros = chocan.filter((x) => !esNota(x.f) && !solos.includes(x)), van = (l) => l.slice(0, 5).map((x) => x.dice).join(', ') + (l.length > 5 ? ` y ${l.length - 5} más` : '')
  return `. ${solos.length ? `${solos.map((x) => visto(x.f)).slice(0, 4).join(', ')} lo cambia solo el programa: no hay nada que elegir ni que preguntar. ${solos.slice(0, 4).map((x) => `«${x.marcas ? `git checkout --ours -- ${cita(visto(x.f))}» y «` : ''}git rm -q --cached -- ${cita(visto(x.f))}»`).join(', ')}, y su nombre en .gitignore. ` : ''}${notas.length ? `Hay dos versiones en ${van(notas)}. ${notas.length > 1 ? 'Son notas' : 'Es una nota'}: no pares ni preguntes antes. Deja una sola línea, la que se escribió después, y súmale lo que solo diga la otra; si se contradicen, al final de la línea y así: «(la otra versión decía …)». Borra las marcas y agrega el archivo por su nombre. ` : ''}${otros.length ? `En ${van(otros)}, resuélvelo solo si es obvio; si no, para y dilo. ` : ''}${tapadas.length ? `Hay dos versiones en ${van(tapadas)}, y también una clave: primero la pregunta de la clave y --sacar; después ábrela, junta las dos versiones en una sola línea y borra las marcas. ` : ''}Termina con «${medias}»${espera ? `, guarda lo demás${nada}` : notas.length && !otros.length ? `, guarda lo demás y ${sube ? 'sube' : 'sigue lo que dice «al subir»'}. Al final di las dos versiones y pregunta cuál vale` : ''}`
}
const dia = (mas = 0) => new Date(Date.now() - new Date().getTimezoneOffset() * 60000 + mas * 86400000).toISOString().slice(0, 10)
// Si estos días se sacó una clave de un commit, la versión vieja queda en refs/respaldo. Al despedirse, un agente la escribió en el chat: por eso la frase va hecha.
async function sacada(raiz) {
  const cerca = [-1, 0, 1].map(dia).flatMap((d) => { const [a, m, x] = d.split('-'); return [a + m + x, x + m + a] })                 // hay quien pone el día primero
  const ref = lineas(await texto(raiz, 'for-each-ref', '--sort=-refname', '--format=%(refname)', 'refs/respaldo')).find((r) => !r.startsWith('refs/respaldo/etiquetas/') && cerca.some((d) => r.replace(/\D/g, '').startsWith(d)))
  if (!ref) return ''
  const { o, valores } = enDiff((await git(raiz, 'diff', 'HEAD', ref, ...FORMA, '--')).out), f = [...new Set(o.map((x) => x.replace(/:\d+: .*/, '')))]
  const que = f.length < 2 && COMO.find(([p]) => o.some((x) => p.test(x)))?.[3] || (f.length < 2 ? 'la contraseña' : 'las claves'), las = /^las/.test(que), la = las ? 'las' : /^el/.test(que) ? 'lo' : 'la'
  // «Quedó solo en .env» se dice si de verdad está ahí. Se compara en memoria; el valor no se imprime.
  const donde = ['.env', '.env.claves', '.env.local'].find((x) => { const t = leer(join(raiz, x)); return t && valores.length && valores.every((v) => t.includes(v)) })
  return `solo si la sacaste en esta conversación y todavía no lo dijiste: no escribas ${que}, tampoco para decir que ${la} cambie o que ${la} guarde. Di «Saqué ${que} de ${f.slice(0, 3).join(', ') || '<archivo>'}. ${donde ? `Qued${las ? 'aron' : 'ó'} solo en ${donde}, en esta computadora` : `Guárda${la} en tu gestor de contraseñas: la versión anterior sigue solo en esta computadora`}»`
}

// --- Claves y datos delicados en lo agregado y en lo que falta subir (nunca escribe el valor) ----
const luhn = (n) => [...n].reverse().reduce((t, c, i) => { let d = +c; if (i % 2) { d *= 2; if (d > 9) d -= 9 } return t + d }, 0) % 10 === 0
const iban = (v) => { const c = v.replace(/ /g, ''); let r = 0; for (const x of c.slice(4) + c.slice(0, 4)) for (const d of parseInt(x, 36).toString()) r = (r * 10 + +d) % 97; return c.length >= 15 && r === 1 }
const SERVICIO = /\b(sk-[\w-]{16,}|[sr]k_(live|test)_\w{10,}|gh[pousr]_\w{20,}|github_pat_\w{20,}|gl(pat|ptt|dt)-[\w-]{16,}|AKIA[0-9A-Z]{16}|AIza[\w-]{30,}|GOCSPX-[\w-]{20,}|xox[abprs]-[\w-]{10,}|ATATT3[\w=-]{20,}|ATBB\w{20,}|sb_secret_\w{10,}|sbp_\w{30,}|shp(at|ss|ca)_\w{20,}|hf_[A-Za-z]{20,}|npm_\w{30,}|ntn_\w{30,}|whsec_\w{16,}|SG\.[\w-]{16,}\.[\w-]{30,}|hooks\.slack\.com\/services\/\w+\/\w+\/\w+|AccountKey=[\w+/=]{40,}|\d{8,10}:AA[\w-]{30,}|[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}:[\da-f]{32})\b/
const deServicio = (l) => { const x = l.match(SERVICIO)?.[0]; return x && !/x{6}/i.test(x) ? x : undefined }
const TARJETA = /(?<![\d.])(?:(?:4\d{3}|5[1-5]\d{2}|2[2-7]\d{2}|6(?:011|5\d{2}))([ -]?)\d{4}\1\d{4}\1\d{4}|3[47]\d{2}[ -]?\d{6}[ -]?\d{5}|3(?:0[0-5]|[689]\d)\d[ -]?\d{6}[ -]?\d{4})(?!\.?\d)/g
const LUGAR = String.raw`(?:wi-?fi|router|m[oó]dem|internet|sol|sunat|correo|e?mail|gmail|hotmail|outlook|banco|bcp|bbva|interbank|scotiabank|yape|plin|cajero|tarjeta|admin|panel|portal|sistema|intranet|servidor|hosting|dominio|cpanel|alarma|puerta|port[oó]n|reja|candado|caja(?: fuerte)?|locker|laptop|computadora|pc|tablet|celular|tel[eé]fono|netflix|spotify|disney|instagram|facebook|tiktok|whatsapp|canva|zoom|icloud|apple|google|microsoft|shopify|wordpress|invitados)\b`, DEL = String.raw`(?:del?|de la|para(?: el| la)?)`
const PALABRA = String.raw`(?:contrase.{1,2}a|(?<![\wáéíóúüñ])(?<!\ben )contra(?=\s*:|\s+(?:del?|de la)\s+${LUGAR})|c.{1,2}digo de (?:acceso|entrada|la puerta)\b|llaves? (?:de )?(?:api|acceso|secreta|privada)\b|(?<!(?:palabras?|fechas?|puntos?|personas?|ideas?|mensajes?|clientes?|datos?|aprendizajes?|factor(?:es)?|resultados?|indicador(?:es)?|temas?|preguntas?|conceptos?|frases?|momentos?) )\bclave(?! (?:del?|de la|para(?: el| la)?) (?:éxito|trimestre|mes|año|semana|negocio|proyecto|reunión|ventas?|estrategia|crecimiento|cambio|todo|trato|equipo|d[ií]a|jornada|vida|juego|vender)\b)|passw(?:or)?d|passcode|passphrase|(?:db|smtp|mysql|pg|ftp|user|root|admin|mail|wifi)(?:pass|pwd)\b|(?<![a-z\d])(?:pwd|(?:pin|nip)(?![a-z\d]))|credencial(?:es)?\b|secret(?!ar[ií]|os?\b|as?\b)|token(?!s|iz|ify)|(?:api|auth|access|private|encryption)[ _-]?key|(?<![a-z\d])(?:pass|pw)\b(?=["'\x60]?\s*[:=→]|(?:\s+(?:del?|de la))?\s+${LUGAR}\s*[:=]|(?<=(?:\b(?:user|usuario|usr|login|correo|e?mail|cuenta|admin|root)\b|@)[^\n]{0,60}(?:pass|pw))\s+(?=[^\s\d]*\d)(?=\S*[a-z])\S{6,}(?:\s|$)))`
// De qué es la clave, entre la palabra y el valor: «clave del wifi …».
const DE_QUE = String.raw`(?:\s+(?:temporal|nueva|actual|inicial|provisional|maestra|anterior|vieja))?(?:(?:\s+${DEL})?\s+${LUGAR})?`
const CON_SIGNO = new RegExp(PALABRA + String.raw`(?:[\wáéíóúüñ\u0300-\u036f ()/@-]|[.,](?=\S)|, (?=(?:ahora|que|y|la nueva)\b)|["'\x60](?=\)[\w.()]{0,30}\s*[!=]==?)){0,60}?["'\x60]?(?:\](?=\s*=))?\s*(=>|::(?=\s)|:(?!:)|!?={1,3}|\||→|\s[-–—]\s|\bes\b|\bis\b)\s*(["'\x60]?)(?=(\S{4,}))`, 'gi')      // «clave: x», «| clave | x |»
const SIN_SIGNO = new RegExp(PALABRA + DE_QUE + String.raw`(?:\s+(?:a|qued[oó]|ahora))?()\s+(["'\x60]?)(?!https?:)(?=(\S{6,}))`, 'gi')                                      // «usuario ana, clave …» sin signo, con letras y números
const LEJOS = /(?:contrase.{1,2}a|password|passcode)(?:\s+(?!(?:en|para|al?|sus?|tus?|con|por|sin)\s)\(?[\wáéíóúüñ]{1,15}\)?){0,2}?\s+(?!(?:en|para|al?|sus?|tus?|mis?|con|por|sin|del?|las?|los?|el|una?|nuestr[ao]|archivos?|excel|word|pdf|documento|hoja|planilla|carpeta|impresora|modelo|versi[oó]n|equipo|celular|tel[eé]fono|c[aá]mara|tablet)\s)\(?[\wáéíóúüñ]{1,15}\)?()\s+(["'\x60]?)(?!https?:)(?=((?=\S*\d)\S{6,})(?!\S)(?:(?<=[.,;)])|\s*$|\s+(?:[(\[–—-]|(?:y|e|con|usuario|user|correo)\s)))/gi              // «contraseña de Instagram …»: hasta tres palabras en medio, y ahí termina la frase
// El PIN suele ir sin signo y son solo números; la contraseña de aplicación de Google son cuatro grupos de cuatro letras.
const SOLO_LUGAR = new RegExp('^' + DE_QUE + '\\W*$', 'i'), PIN_LUGAR = new RegExp(String.raw`\b(?:(?:clave|contrase.{1,2}a|pin)(?:\s+${DEL}\s+${LUGAR}){1,2}|c[oó]digo\s+${DEL}\s+(?:alarma|puerta|port[oó]n|reja|candado|caja fuerte|locker|cajero))(?:\s+es)?()\s*[:=]?\s*(["'\x60]?)(?!(?:19|20)\d\d\b)(?=(\d{4,8})(?![\d.,-]*\d|\s*(?:soles|d[oó]lares|mm|cm|und|unid)))`, 'gi')
const PIN_SUELTO = /\b(?:pin|nip|passcode)()\s+(["'\x60]?)(?!(?:19|20)\d\d\b)(?=(\d{4,8})(?![\d.,-]*\d|\s*(?:mm|cm|und|unid|piezas|pcs)))/gi, DE_GOOGLE = new RegExp(PALABRA + String.raw`[^:=\n]{0,40}?\s*([:=])\s*(["'\x60]?)(?=((?!x{4} x{4})[a-z]{4}(?: [a-z]{4}){3})(?![\wáéíóúñ]))`, 'gi')
// «Usuario y contraseña: ana / …», «Wifi: CasaAzul / …», «Contraseñas: Netflix …»: el primer trozo es el usuario, la red o el servicio.
const VARIOS = [
  [/(?:(?:usuario|user|cuenta|correo|e?mail)\s*(?:y|e|and|&|\/|,|-|–)\s*(?:la\s+)?(?:contrase.{1,2}a|clave|passw(?:or)?d|pass)|contrase.{1,2}as|passwords|credencial(?:es)?)\b[^:=\n]{0,40}?\s*[:=](?!\/\/)\s*/gi, /(?:\s*[\/|,;]\s*|\s+[-–—]\s+|\s+)(?=(\S{6,}))(?!\S*[:=](?:\s|$))/g, /./],
  [/(?:contrase.{1,2}a|passw(?:or)?d|accesos?)\b[^:=\n]{0,40}?\s*[:=](?!\/\/)\s*/gi, /(?:\s*[\/|;]\s*|\s+[-–—]\s+)(?=(\S{6,}))(?!\S*[:=](?:\s|$))/g, /./],
  [/\bwi-?fi\b[^:=\n]{0,30}?\s*[:=](?!\/\/)\s*/gi, /(?:\s*[\/|,;]\s*|\s+[-–—]\s+)(?=(\S{8,}))(?!\S*[:=](?:\s|$))/g, /^(?=.*\p{L}{3})(?=.*\d{2})/u],
  [/\bwi-?fi\s+(?=\S+\s*[\/|])/gi, /\s*[\/|]\s*(?=(\S{8,}))(?!\S*[:=](?:\s|$))/g, /^(?=.*\p{L}{3})(?=.*\d{2})/u]]
// Un hueco por rellenar: «<tu clave>», «${TOKEN}», «****», «string». Empezar con un símbolo no basta: «$x9Kd…» sí es una contraseña.
const VACIO = /^((process|env|os|config|import|this|self)[.([]|(await|new|get|null|none|nil|undefined|true|false|string|str|text|required|optional)\W*$|your(?=[_\s-]|\w*(?:pass|key|secret|token|api|domain|app))|tu[_-]|xxx|change[_-]?me|placeholder|(generate|generar?|replace|reemplaz[ae]r?|insert|paste|pega|pon|put|use|usar?)[_-]|\w+_here\W*$|[*•·._-]+$|\.\.\.|![01](?!\w)|\\*["']?\$[{(]|\$[a-z_]+\W*$|%\w+%|@[a-z._/-]+$|[<({[].*[>)}\]]\W*$)/i, CIERRA = { '<': '>', '(': ')', '{': '}', '[': ']' }
// Palabras que van después de «contraseña:» y no son una: el texto de un botón, un estado, el nombre de un gestor.
const COMUN = /^(pendiente|ninguna?|nueva|actual|misma|igual|vac[ií][ao]|olvidad[ao]|obligatori[ao]|requerid[ao]|incorrect[ao]|inv[aá]lid[ao]|correct[ao]|segur[ao]|d[eé]bil|fuerte|mostrar|ocultar|cambiar|cambiad[ao]|guardad[ao]|personal|privad[ao]|compartid[ao]|temporal|opcional|optional|generad[ao]|autom[aá]tic[ao]|[uú]nic[ao]|distint[ao]|diferente|secret[ao]|m[ií]nim[ao]|usuario|correo|invalid|required|missing|hidden|visible|forgot(ten)?|reset|changed?|show|hide|wrong|weak|strong|confirm|enter|example|ejemplo|default|(en|dis)abled|redacted|passwort|senha|bitwarden|1password|lastpass|dashlane|keychain|keepass\w*|llavero|gestor|enviad[ao]|entregad[ao]|cread[ao]|vencid[ao]|(in)?activ[ao]|expirad[ao]|(des)?bloquead[ao]|recibid[ao]|solicitad[ao]|confirmad[ao]|asignad[ao]|verificad[ao]|anotad[ao]|revisad[ao]|perdid[ao]|actualizad[ao]|renovad[ao]|(res|re)?(e?tea|tablec)\w*|configurad[ao]|probad[ao]|urgente|importante|necesari[ao]|confidencial|desconocid[ao]|list[ao]|hech[ao]|resuelt[ao]|funciona\w*|pronto|despu[eé]s|ma[nñ]ana|ayer|larg[ao]|cort[ao]|complej[ao]|f[aá]cil|dif[ií]cil)\W*$/i
// «Clave: puntualidad», «Clave 1: Ubicación», «La contraseña del correo es diferente»: virtudes y adjetivos.
const VIRTUD = /(dad|tad|tud|ci[oó]n|si[oó]n|ncia|nza|miento|ismo|eza|cio|[aei]r(se)?)$/i, ADJETIVO = /(d[ao]|[oi]s[ao]|iv[ao]|ri[ao]|ble|nte|al|il|ic[ao]|ur[ao]|or|ig[ao]|gu[ao]|ill[ao]|ct[ao])$/i, EN_LUGAR = new RegExp(String.raw`(?<![\p{L}\d])${LUGAR}`, 'iu')
const NUMERO = /^\d+([.,]\d+)?%$|^\d{1,3}[.,]\d+$|^20\d\d-\d\d-\d\d$|^\d{1,2}:\d\d$|^[\^~=<>v]*\d+(\.\d+)+/                          // 100%, 0.0025, una fecha, una hora, «^9.0.2»
// «Contraseña: girasol» en una nota es una contraseña. En un programa o su configuración, sin números, casi siempre es el texto de un botón.
const PROSA = /(^|\/)(?!(?:dockerfile|containerfile|makefile|procfile|justfile|jenkinsfile|vagrantfile|gemfile|rakefile|caddyfile)$)[^/.]+$|\.(md|markdown|txt|rtf|canvas|csv|tsv|org|html?)$/i, TRADUCCION = /(^|\/)(i18n|locales?|lang(uage)?s?|translations?|messages|idiomas)(\/|\.)|(^|\/)(en|es|de|fr|pt|it|pl|nl|ca|sv|da|fi|cs|sk|hu|ro|ru|uk|tr|el|ja|zh|ko|ar)([-_][a-z]{2,4})?\.(json|ya?ml|[jt]s|po)$/i
const CODIGO = /\.([cm]?[jt]sx?|py|rb|go|java|kts?|swift|php|cs|rs|c|cc|cpp|h|dart|scala|sql|vue|svelte|graphql|prisma)$/i, ETIQUETA = new RegExp('^' + PALABRA + '\\W*$', 'i'), INICIO = new RegExp('^' + PALABRA, 'i')
const COMENTARIO = /(^|\s)(\/\/|#|\/?\*|--|<!--)/, esCodigo = (f, antes) => CODIGO.test(f) && !COMENTARIO.test(antes)
const HUMANA = /^(contrase|contra\b|clave|c.{1,2}digo|passw|passcode|passphrase|pin|nip|pwd|pass|pw|(db|smtp|mysql|pg|ftp|user|root|admin|mail|wifi)p)/i     // la escribe una persona: puede ser solo números o solo letras. Un token no
const mezcla = (v) => /\p{L}/u.test(v) && /\d/.test(v)
// «accessTokenLifetime: 3600», «secretName: tls2», «password_hash: sha256»: el nombre sigue y ya habla de otra cosa.
const OTRA_COSA = /^(hash\w*|algor\w*|encod\w*|types?|policy|strength|provider|fields?|inputs?|labels?|placeholder|names?|ids?|ref|urls?|files?|path|hint|lifetime|expir\w*|ttl|min|max|minimum|maximum|length|size|count|limit|timeout|days|hours|minutes|seconds|rounds|version|attempts)$/, enPalabras = (s) => s.replace(/([a-z\d])([A-Z])/g, '$1 $2').toLowerCase().split(/[^\p{L}]+/u), CUANTO = /(m[ií]nim|m[aá]xim|largo|longitud|caduc|dura|vence|intentos|d[ií]as)/i
// El nombre del campo es justo ese: «password», «DB_PASSWORD», «dbPassword». «showPassword» no.
const CAMPO = new RegExp('^' + PALABRA + String.raw`(?:_?(?:admin|correct[ao]?|acceso|maestra|key))?["'\x60]?\]?\s*(=>|:|!?={1,3})\s*["'\x60]?$`, 'i'), DELANTE = /(^|[^\p{L}\d])$|(^|[^\p{L}\d])(db|user|admin|root|my|mysql|pg|postgres|smtp|mail|ftp|app|redis|mongo|default|initial|correct|valid|master)_?$/iu
// «Socios clave: …», «Claves del éxito: …», «Gestor de contraseñas: …»: ahí la palabra no anuncia una clave. Antes de «clave» sí lo hacen «mi», «nueva», «usuario» o «wifi».
const ANUNCIA = /(^|[^\p{L}])(usuario|user|nueva|misma|otra|esta|nuestra|vieja|antigua|actual|primera|segunda|como|para|poner|pon[eé]|puse|puso|pone|tiene|cambi[eéoóa]|cambiar|pide|usar|wi-?fi|router|m[oó]dem|correo|e?mail|gmail|hotmail|outlook|netflix|instagram|facebook|banco|admin|alarma|sunat|const|export|static|final|public|private|readonly)\s+$/iu
const dudosa = (rotulo, antes) => /^(claves|contrase.{1,2}as|passwords|credenciales)/i.test(rotulo) || (/^clave/i.test(rotulo) && /\p{L}{4,}\s+$/u.test(antes) && !ANUNCIA.test(antes))
const ENLACE = /^(https?:)?\/\//i, RUTA = /^(~|\.{1,2})?(\/[\w.@-]+){2,}\/?$|^(~|\.{1,2})\/|^\.?[\w-]+\.(txt|json|env|ya?ml|toml|md|sh|[cm]?[jt]sx?|py|pem|crt)$/i
const DE_MENTIRA = /(^|[-_.])(test(ing)?|fake|dummy|mock|sample|example|ejemplo|prueba|fixture|demo)([-_.\d]|$)/i
const deMuestra = (f) => DE_MUESTRA.test(f) || /[._-](test|spec|example|sample|ejemplo)s?\.|\.(example|sample|ejemplo)$|(^|\/)test_/i.test(f)
const SITIO = /@.+\.|^[\w-]+(\.[\w-]+)*\.[a-z]{2,6}(\/\S*)?$|^\d{1,2}[-/.]?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)/i                                       // un correo, una web o una fecha
const pieza = (l, m) => ({ rotulo: m[0], antes: l.slice(0, m.index), enlace: /^!?=+$/.test(m[1]) ? '=' : m[1] === '::' ? ':' : m[1], compara: /[!=]=/.test(m[1]), comillas: m[2], todo: m[3], desde: m.index + m[0].length })
function valorDe(c, l) {
  const { enlace, comillas, todo } = c, fin = comillas ? todo.indexOf(comillas) : enlace === '|' ? todo.indexOf('|') : todo.search(/(?<=[^<>])<(?:\/[a-z]|(?:br|p|div|span|t[dhr]|li|[uo]l|a|h\d|hr|img|input|button|label)(?![\p{L}\d]))/iu), v = fin < 0 ? todo : todo.slice(0, fin)
  return { enlace, comillas, valor: v.replace(/<\/?[a-z][^<>]*>/gi, '').replace(/[,;.|)"'\x60»”’\\]+$/, (x) => /^[<({[]/.test(v) ? x.replace(/[^)]/g, '') : ''), resto: l.slice(c.desde + v.length), coma: /[,;]$/.test(v) ? ',' : '' }
}
// Con números, o una palabra sola al final de la línea, sí. «la clave es que…», «password: string» y «TOKEN=OTRA_VARIABLE» no.
function esValor(c, l, f = '') {
  const { enlace, comillas, valor, resto, coma } = valorDe(c, l), { rotulo, antes } = c, prosa = !f || PROSA.test(f), humana = HUMANA.test(rotulo), conNumero = /\d/.test(valor)
  if (valor.length < 4 || (!comillas && esCodigo(f, antes))) return false                              // en código, un valor sin comillas es una variable o un tipo; en un comentario no
  if (ETIQUETA.test(valor) || COMUN.test(valor) || NUMERO.test(valor) || RUTA.test(valor)) return false                                  // «"password": "Contraseña"»
  if (ENLACE.test(valor)) return /[?&#][\w-]*(key|token|clave|pass|pwd|secret|sig)[\w-]*=[^&\s]{6,}/i.test(valor)     // un link no es una clave, salvo que la lleve dentro
  if (/^[a-z_$][\w$]*(\??\.[a-z_$]+){2,}$|^(req|res|request|response|opts|options|params|props|args|ctx|context|data|body|user|event|state|session|settings|cfg|input|form|payload|window|document)\??\.[a-z]/i.test(valor)) return false            // código: req.body.password
  if ((prosa || comillas ? /(^|[a-z\d](?=[A-Z])|[_.-])([Tt]oken|[Pp]assword|[Ss]ecret|[Kk]ey|TOKEN|PASSWORD|SECRET|KEY)$/ : /^[a-z_$][\w$.]*(token|password|secret|key)$/i).test(valor)) return false             // «apiKey», «req.password»; «monkey» no
  const dentro = valor.match(/^[(\[](.+)[)\]]$/)?.[1]; if (prosa && /^(contrase|clave|passw)/i.test(rotulo) && dentro && dentro.length >= 6 && !dentro.includes('](') && mezcla(dentro)) return true
  if (!(prosa && humana && conNumero) && /^[a-z_$][\w$.]*\(/i.test(valor) && /\)|\($/.test(valor + resto)) return false                                                    // firmar(user, …)
  if (VACIO.test(valor) || (CIERRA[valor[0]] && !valor.includes(CIERRA[valor[0]]) && resto.includes(CIERRA[valor[0]]))) return false
  if (/^\$?[A-Z]+(_[A-Z0-9]+)+$/.test(valor) && !(prosa && humana && conNumero && enlace !== '=')) return false                           // OTRA_VARIABLE
  if (!prosa && (DE_MENTIRA.test(valor) || (deMuestra(f) && /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(valor)))) return false
  if (/^(pin|nip)/i.test(rotulo) ? !/^\d{4,8}$/.test(valor) : /^c.{1,2}digo/i.test(rotulo) && !conNumero) return false                   // un PIN son números; «pin: 'madera'» es una pieza
  if (!humana && valor.length < 7) return false                                                           // la de un servicio es más larga que «key-1»
  if (/^PWD\b/.test(rotulo) && /\$\{?$/.test(antes)) return false                                         // «$PWD/…» es la carpeta de ahora
  if (enlace === '→' && /^\W*\d+$/.test(valor) && /[\d\x60]/.test(rotulo)) return false                    // «con 0 permisos → …»: el número de un error
  const medio = rotulo.replace(INICIO, ''), acaba = /^["'\x60]?(\W*$|[.,;]?\s*\(|\s*[,;]\s*(usuario|user|correo|e-?mail)\b)/i.test(coma + resto)
  if (/^contra(?!se)/i.test(rotulo) && !mezcla(valor)) return false
  if (enlace === '→' && (/[\d;,.]/.test(medio) || medio.length > 34 || (/^\W?\d{3,5}\W?$/.test(valor) && !SOLO_LUGAR.test(medio)))) return false       // «con la misma clave tras el 201 → 200», «clave reservada → 23505»
  if (!humana && /\.{3}|…/.test(c.todo)) return false
  if (/^clave/i.test(rotulo) && !conNumero && ((comillas && /^["'\x60]?\s*:/.test(medio) && /^\p{Ll}+([-_ ]\p{Ll}+)*$/u.test(valor)) || (/^\s+\d{1,2}\b/.test(medio)) || (VIRTUD.test(valor) && !EN_LUGAR.test(antes + medio)))) return false       // { clave: 'desayuno' }: en un programa en español es el nombre de un campo
  if (!conNumero && /(^|[^\p{L}])(responsables?|encargad[ao]s?|due[ñn][ao]s?|a cargo|qui[eé]n)([^\p{L}][^:]*)?$/iu.test(antes)) return false
  if (medio[0] === '@') return false                                                                      // la palabra es parte de una dirección
  if (!prosa && enPalabras(medio).some((x) => OTRA_COSA.test(x))) return false
  if (/^clave/i.test(rotulo) && !conNumero && /(^|[^\p{L}])la\s+$/iu.test(antes) && !/\p{Ll}\p{Lu}/u.test(valor)) return false              // «La clave: constancia»
  if (dudosa(rotulo, antes)) return valor.length >= 6 && /\p{Ll}/u.test(valor) && conNumero
  if (!enlace) return Boolean(c.pin) || (valor.length >= 6 && mezcla(valor) && !SITIO.test(valor))
  if (enlace === '/') return valor.length >= 6 && valor.length <= 60 && mezcla(valor) && !/[\/:]|@.+\.|^[\w-]+(\.[\w-]+)*\.[a-z]{2,6}(\/\S*)?$/i.test(valor)                    // ni un correo ni una web
  if (/^\d+$/.test(valor)) return humana && (valor.length > 5 || !/^pass\b/i.test(rotulo)) && !CUANTO.test(medio) && (!/^clave/i.test(rotulo) || /^["'\x60]?\s*($|[(),.;\/|}\]–—-])/.test(l.slice(c.desde + valor.length)))      // seis números tras la palabra, sí; «clave: 1200 pedidos» y «token: 3600», no
  if (conNumero) return true
  if (/^(es|is|\||→|\s[-–—]\s)$/i.test(enlace)) return /^(es|is)$/i.test(enlace) && /^(contrase|passw)/i.test(rotulo) && (/\p{Ll}\p{Lu}/u.test(valor) || (prosa && EN_LUGAR.test(medio) && /^\p{Ll}{7,}$/u.test(valor) && !ADJETIVO.test(valor))) && acaba        // una palabra con mayúsculas por dentro, o «la de Netflix es micasabonita»: «es obligatoria» no
  if (valor.length < 6 || TRADUCCION.test(f) || (!prosa && deMuestra(f)) || !(humana || /^secret/i.test(rotulo))) return false
  if (prosa && EN_LUGAR.test(medio) && /^\s\d{2,6}\W*$/.test(resto)) return true                           // «Clave wifi: girasol 2024»
  const cerrada = Boolean(comillas) && resto[0] === comillas
  return prosa ? acaba || (cerrada && /^.\s*[,;)}\]]/.test(resto)) : CAMPO.test(rotulo) && DELANTE.test(antes) && (comillas ? cerrada : acaba)
}
function hallar(l, f) {
  for (const r of [CON_SIGNO, SIN_SIGNO, PIN_SUELTO, PIN_LUGAR, LEJOS]) for (const m of l.matchAll(r)) { const c = { ...pieza(l, m), pin: r === PIN_SUELTO || r === PIN_LUGAR }; if ((r === LEJOS && /^[a-z\d]+(_[a-z\d]+){2,}\W*$/i.test(c.todo)) || (c.compara && /^(pass|pw)\b/i.test(c.rotulo) && !mezcla(c.todo))) continue; if (((!c.pin && r !== LEJOS) || !f || PROSA.test(f)) && esValor(c, l, f)) return c }
  for (const m of l.matchAll(DE_GOOGLE)) return { ...pieza(l, m), entero: true }
  const sinWeb = !f || PROSA.test(f) ? l.replace(/(?<!\S)\S*:\/\/\S*|\]\(\S*/g, (x) => ' '.repeat(x.length)) : ''                  // una dirección también lleva barras
  if (sinWeb) for (const [rotulo, separa, pide] of VARIOS) for (const m of sinWeb.matchAll(rotulo)) {
    const desde = m.index + m[0].length
    for (const s of sinWeb.slice(desde, desde + 120).matchAll(separa)) {
      const c = { rotulo: 'contraseña', antes: '', enlace: '/', comillas: '', todo: s[1], desde: desde + s.index + s[0].length }; if (pide.test(s[1]) && esValor(c, l, f)) return c
    }
  }
}
// Sin los adornos de una nota (negrita, cursiva, resaltado, HTML), y con el define() de PHP escrito como los demás.
const LA_NOMBRA = new RegExp(PALABRA, 'i'), deNombre = (n) => LA_NOMBRA.test(n + ':') ? n + ': ' : ''
// «token: str = "…"», «clave: string = "…"» y «clave := "…"» se leen como «token = "…"»: con el tipo en medio pasaban sin verse. Igual lo que va detrás de una condición con «?».
const sinTipo = (l) => /[=?]\s*["'\x60]/.test(l) ? l.replace(/(?<=[\w$"'\])])[?!]?\s{0,3}:(?:\s{0,3}(?:&'[a-z]{1,12} )?[&*A-Za-z_.<>[\]| ?]{1,40}?)?\s{0,3}=\s{0,3}(?=["'\x60])/g, ' = ').replace(/\{\s?get;[^{}]{0,40}\}\s?(?==)/g, '').replace(/(?<![=!<>])=\s{0,3}(?:[\w.!()&| ]|[=!]==?|[<>]|["'][\w-]{1,20}["']){1,60}?\?\s{0,3}(?=["'\x60][^"'\x60]{0,200}?\d)/g, '= ') : l
const sinDibujos = (l) => (/\p{Extended_Pictographic}|\.-/u.test(l) ? l.replace(/\s?\p{Extended_Pictographic}\uFE0F?/gu, '').replace(/(\p{L})\.-\s+/gu, '$1: ') : l)
// «Contrase\'f1a» en un .rtf y «Contrase&ntilde;a» en una página son «Contraseña».
const MARCA_DE = { acute: '\u0301', grave: '\u0300', uml: '\u0308', tilde: '\u0303', circ: '\u0302', cedil: '\u0327' }
const conTildes = (l) => (/\\'[\da-f]{2}|\\par\b|&(?:#|[a-z]+;)/i.test(l) ? l.replace(/\\'([\da-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))).replace(/\\par\b/g, ' ').replace(/&([a-z])(acute|grave|uml|tilde|circ|cedil);/gi, (_, a, m) => (a + MARCA_DE[m.toLowerCase()]).normalize('NFC')).replace(/&#(x[\da-f]{2,5}|\d{2,6});/gi, (x, n) => { try { return String.fromCodePoint(n[0] === 'x' || n[0] === 'X' ? parseInt(n.slice(1), 16) : Number(n)) } catch { return x } }) : l)
// La entrada de una página con la clave ya puesta: <input type="password" value="…">.
const conEntrada = (l) => (/<input\b/i.test(l) ? l.replace(/<input\b(?=[^<>]*\btype\s*=\s*["']?password\b)[^<>]*?\bvalue\s*=\s*(?=["'][^"'\s]{4,}["'])/gi, ' password: ') : l)
const limpia = (l) => sinTipo(sinDibujos(conEntrada(conTildes(l)))).replace(/(?:process\.env|import\.meta\.env)(?:\.(\w+)|\[["'](\w+)["']\])\s*(?:\|\||\?\?)\s*(?=["'\x60][^"'\x60]*\d)/g, (_, a, b) => deNombre(a ?? b)).replace(/\bos\.(?:getenv|environ\.get)\(\s*["'](\w+)["']\s*,\s*(?=["'][^"']*\d)/g, (_, a) => deNombre(a)).replace(/(^|\s)\/\*+/g, '$1//').replace(/<\/t[dh]>\s*<t[dh]\b[^<>]*>/gi, ' | ').replace(/\bdefine\(\s*(["'][\w-]+["'])\s*,/gi, '$1:').replace(/<\/?(?:b|strong|em|i|u|mark|code|span|font)\b[^<>]*>/gi, '').replace(/==(?=\S)([^=]{1,80})==/g, '$1').replace(/\*+|(?<=:)_+(?=\s)/g, '')
// Lo que una línea sola no dice: la columna «Contraseña» de una tabla y el valor escrito debajo de «Clave del wifi:». Devuelve línea → { rotulo, valor }.
const CABEZA = /^(?:(?:la|tu|mi|nueva)\s+)?(contrase.{1,2}a|passw(?:or)?d|pass|pwd|passcode|clave|pin|nip|api[ _-]?key|token|secret)(?![\p{L}\d])/iu, RENGLON = new RegExp(PALABRA + String.raw`[^:=|]{0,40}:\s*$`, 'i')
const NO_BANCO = /\bcuentas?\s+(?:(?:del?|en|de la)\s+)?(?:publicitarias?|contables?|google|meta|facebook|instagram|tiktok|amazon|ads|anuncios|analytics|resultados?|mayor|por\s+(?:cobrar|pagar)|enero|febrero|marzo|abril|mayo|junio|julio|agosto|se[pt]*iembre|octubre|noviembre|diciembre)\b/gi
const DE_CUENTA = /^(?:n[°ºuú.]*(?:mero)?\s*(?:de\s+)?)?(?:cuentas?|cta|cci|clabe|cbu|cvu)(?![\p{L}\d])(?!\s+(?:(?:del?|en|de la)\s+)?(?:publicitari|contabl|google|meta\b|facebook|ads\b|por\s))/iu, CUENTA = 'puede ser una cuenta bancaria', esCuenta = (v) => /^\d[\d -]*\d$/.test(v) && v.replace(/\D/g, '').length > 10
const TITULO = /^\s*(?:#{1,6}\s|>\s*\[!\w+\]|(?:[-+]\s+)?(\*\*|__)(?!\s)[^*_]+\1\s*$)/                                                       // un título, o una línea entera en negrita
// Con estas columnas al lado, «Clave» es el código de un producto, un curso o un empleado.
const CATALOGO = /^(valor|value|significado|descripci[oó]n|description|producto|art[ií]culo|precio|costo|sku|stock|unidad|color|cantidad|talla|modelo|concepto|importe|materia|marca|saldo)/i, DE_LISTA = /^(nombre|puesto|cliente|empleado|alumno|grupo|departamento|[aá]rea|categor[ií]a)/i, DE_ACCESO = /^(usuario|user|correo|e-?mail|red|wi-?fi|servicio|cuenta|sitio|p[aá]gina|web|app|login)/i
const pelada = (x) => limpia(x).trim().replace(/^(?:>\s*)+/, '').replace(/^(?:[-•]|\d+[.)])\s+/, '').replace(/^["'\x60]+|["'\x60]+$/g, '')
function sueltaVale(v, rotulo, titulo) {
  if (v.length < 4 || (titulo && !/\d/.test(v)) || /^(!?\[|<\w)/.test(v) || /\s|[:|]$|^#/.test(v) || VACIO.test(v) || COMUN.test(v) || ETIQUETA.test(v) || ENLACE.test(v) || RUTA.test(v) || NUMERO.test(v)) return false
  if (/^(contrase|passw|pass|pwd)/i.test(rotulo)) return /\d/.test(v) || v.length >= 6
  if (/^(clave|pin|nip)/i.test(rotulo)) return /^\d{4,8}$/.test(v) || (v.length >= 6 && mezcla(v) && /\p{Ll}/u.test(v))
  return v.length >= 16 && mezcla(v)
}
// Las que una web lleva a la vista por diseño (el mapa de Google o de Mapbox, la «anon» de Supabase, la configuración de Firebase): las ve cualquiera que abra la página, y sacarlas la rompe.
const rolDe = (x) => { try { return JSON.parse(Buffer.from(x.split('.')[1], 'base64url')).role } catch { return '' } }
const sinPublicas = (l, ctx) => !/AIza|eyJ/.test(l) ? l : (ctx?.publica ? l.replace(/AIza[\w-]{30,}/g, '<publica>') : l).replace(/(maps\.googleapis\.com\/maps\/api\/|google\.com\/maps\/embed)([^\s"'<>]*?\bkey=)AIza[\w-]{30,}/g, '$1$2<publica>')
  .replace(/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g, (x) => rolDe(x) === 'anon' ? '<publica>' : x).replace(/\bpk\.eyJ[\w-]{10,}\.[\w-]{10,}/g, '<publica>')
// «- Clave» y, debajo y con sangría, «  - X».
const deArriba = (a, b) => /^\s*[-*+]\s/.test(a) && /^\s*[-*+]\s+\S+\s*$/.test(b ?? '') && b.search(/\S/) > a.search(/\S/) && new RegExp('^\\s*[-*+]\\s+(?:(?:la|mi|nueva)\\s+)?' + PALABRA + DE_QUE + '\\W*$', 'i').test(limpia(a).replace(/^(\s*)(?=\S)(?![-+])/, '$1- '))
function porContexto(texto, f) {
  const r = new Map(); if (texto.includes('authDomain') && texto.includes('AIza')) texto.split('\n').forEach((x, i, t) => { if (/\bapi_?key\b.{0,8}AIza/i.test(x) && t.slice(Math.max(0, i - 8), i + 9).some((y) => /\bauthDomain\b/.test(y))) r.set(i, { publica: true }) })
  if (LOCK.test(f) || CODIGO.test(f)) return r
  const l = texto.split('\n'), corta = (x) => x !== undefined && x.length < 2000, celdas = (x) => x.trim().replace(/^\||\|$/g, '').split('|').map(pelada)
  const columnas = (h) => h.flatMap((x, k) => { const m = x.match(CABEZA); return m && !(/^clave/i.test(m[1]) && !h.some((y) => DE_ACCESO.test(y)) && h.some((y) => CATALOGO.test(y) || (!k && DE_LISTA.test(y)))) ? [[k, m[1]]] : DE_CUENTA.test(x) ? [[k, '']] : [] }).sort((a, b) => a[1].length - b[1].length)
  const filas = (cols, j, partir) => { for (const [k, rotulo] of cols) { const valor = partir(l[j])[k] ?? ''; if (!rotulo ? esCuenta(valor) : sueltaVale(valor, rotulo)) r.set(j, rotulo ? { rotulo, valor } : { rotulo: 'cuenta', valor, tipo: CUENTA }) } }
  const corte = /\.(csv|tsv|txt)$/i.test(f) && corta(l[0]) && [';', '\t', ','].find((x) => l[0].includes(x) && (!/\.txt$/i.test(f) || l[0].split(x).length === (l[1] ?? '').split(x).length))
  const celdasCsv = (x) => { const r = ['']; let dentro = false; for (const z of x) { if (z === '"') dentro = !dentro; if (z === corte && !dentro) r.push(''); else r[r.length - 1] += z } return r }
  if (corte) { const partir = (x) => (x.includes('"') ? celdasCsv(x) : x.split(corte)).map(pelada), cols = columnas(partir(l[0])); if (cols.length) for (let j = 1; j < l.length; j++) if (corta(l[j])) filas(cols, j, partir) }
  for (let i = 0; i + 1 < l.length; i++) {
    if (!corta(l[i])) continue
    if (l[i].includes('|') && corta(l[i + 1]) && /^[\s:|-]+$/.test(l[i + 1]) && l[i + 1].includes('--')) {
      const cols = columnas(celdas(l[i])); let j = i + 2
      for (; j < l.length && l[j].includes('|'); j++) if (cols.length && corta(l[j])) filas(cols, j, celdas)
      i = j - 1
    } else if (l[i].length < 300 && PROSA.test(f) && (TITULO.test(l[i]) || deArriba(l[i], l[i + 1]) || /:[^\p{L}\d]{0,12}$|:\s*<\/\w+>\s*$/u.test(l[i]))) {
      const titulo = TITULO.test(l[i]) && !/:[^\p{L}\d]*$/u.test(l[i]), x = limpia(l[i]).replace(/^\s*(#{1,6}\s+|>\s*(?:\[!\w+\][+-]?\s*)?|[-+]\s+)?/, '').replace(/:?\s*$/, ':'), m = x.match(RENGLON), cuenta = !m && DE_CUENTA.test(x); if (!cuenta && (!m || dudosa(m[0], x.slice(0, m.index)))) continue
      let j = i + 1; while (j < l.length && j < i + 4 && (!l[j].trim() || /^\s*(\x60{3}|~~~)/.test(l[j]))) j++
      const valor = corta(l[j]) ? pelada(l[j]) : ''
      if (cuenta) { if (esCuenta(valor)) r.set(j, { rotulo: 'cuenta', valor, tipo: CUENTA }); continue }
      const rotulo = m[0].match(INICIO)[0]; if (sueltaVale(valor, rotulo, titulo)) r.set(j, { rotulo, valor })
    }
  }
  return r
}
const DIBUJO = /\.svg$/i                                                   // los trazos son números seguidos
function delicado(l, f = '') {
  const t = [], p = limpia(l)
  if (deServicio(l) || (!deMuestra(f) && /\bBearer\s+(?=[\w.~+/-]*\d)(?!\S*\.\.\.)[\w.~+/-]{20,}/.test(l))) t.push('clave de un servicio')
  if (/-----BEGIN [A-Z ]*PRIVATE KEY( BLOCK)?-----/.test(l) && !(f && PROSA.test(f) && /-----BEGIN [A-Z ]*KEY( BLOCK)?-----(?:["'\x60»”)]*[,.;:)»”]|["'\x60»”)]+\s|["'\x60»”)]*\s+(?![A-Za-z\d+/=]{20})\p{L})/u.test(l))) t.push('llave privada')
  if (/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/.test(l)) t.push('token de sesión')
  if (/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@"'`<{$]*:(?!(pass(word)?|contrase.{1,2}a|clave|secret|token|x+|\*+|\.+|(your|tu|my|mi)[_-][\w-]*|\[[^\]\s]*\])@)[^\s/@"'`<{$]{3,}@(?!localhost\b|127\.|0\.0\.0\.0|host\.docker\.internal|(db|postgres|mysql|redis|mongo)[:\/])/i.test(l) || /\bcurl\b.{0,200}?\s(?:-u|--user)[\s=]+["']?[\w.@+-]+:(?=[^\s"']*\d)[^\s"'$<{]{6,}/.test(l)) t.push('dirección con usuario y contraseña')
  if (hallar(p, f)) t.push('parece una contraseña')
  if (!DIBUJO.test(f) && [...l.matchAll(TARJETA)].some((m) => luhn(m[0].replace(/\D/g, '')))) t.push('número de tarjeta')
  if ([...l.matchAll(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g)].some((m) => iban(m[0]) || iban(m[0].replace(/ \S+$/, '')))) t.push('cuenta bancaria')
  if (!t.length && !DIBUJO.test(f) && /(?<!\b(?:ten|tener|tengo|teniendo|toma|tomar|tomando) en )\b(cuentas?|cta|cci|clabe|cbu|cvu|account)\b[^\d+/]{0,60}\d[\d -]{9,24}\d|\b\d{3}-\d{7,8}-\d-\d{2}\b/i.test(l.replace(/\b(19|20)\d\d-\d\d-\d\d\b/g, '').replace(NO_BANCO, '').replace(/(?<![\d-])\d{1,4}(?: \d{1,4}){3,}(?![\d-])/g, (x) => (/\b(cci|cta|ahorros?|corriente|bcp|bbva|interbank|scotiabank|banco|soles|d[oó]lares)\b/i.test(l) ? x : '')))) t.push(CUENTA)
  if (/^(<{7}|>{7}) /.test(l)) t.push('quedaron dos versiones sin resolver')
  return t
}
// «Contraseñas.md»: adentro dice «Netflix: ana / …», que ninguna regla reconoce. Las «Credenciales» de una agencia son su presentación: ahí el nombre tiene que decir de qué.
const NOTA_CLAVES = /((^|[^\p{L}])(contrase.{1,3}as?|passwords?)([^\p{L}].*)?|^(mis |las )?(credenciales|accesos)( (de |a |del |al )?(accesos?|wi-?fi|servidor(es)?|hosting|bancos?|correos?|redes( sociales)?|apps?|web|cuentas?|sistemas?|plataformas?))?)\.(md|txt|csv|xlsx?|docx?|numbers|pages|rtf|canvas)$/iu
// «Política de contraseñas», «Cómo cambiar tu contraseña»: hablan de ellas, no las guardan. Y en «Contraseñas.md» tiene que haber algo anotado, no solo un párrafo.
const HABLA_DE = /pol[ií]tica|gestor|c[oó]mo(?![\p{L}])|cambi|olvid|recuper|gu[ií]a|taller|segur|curso|consejo|manual|procedim|protocolo|regla|norma|paso|crear|plantilla/iu
const conAnotado = (t) => t.replace(/^---\r?\n[\s\S]*?\n---\r?\n/, '').split('\n').some((l) => { if (/^\s*(#{1,6}\s|[-*+] \[.\]|-{3}|$)/.test(l)) return false; const x = l.replace(/^[\s>*+-]+|\|/g, ' ').trim(); const n = x.split(/\s+/).length; return x.length > 3 && n < 9 && !(n > 3 && /[.!?]$/.test(x) && !x.split(/\s+/).some((w) => mezcla(w) && w.length > 5)) })
const ES_CLAVE = (n) => (/^\.env|\.env$/i.test(n) && !/(example|sample|template|ejemplo)/i.test(n)) || /\.(pem|key|ppk|p12|pfx|keystore|jks|kdbx)$/i.test(n) || /^(id_(rsa|ed25519|ecdsa)|\.netrc|\.pgpass|credentials(\.json)?|.*service[-_]?account.*\.json)$/i.test(n)
// Las presentaciones de Keynote también terminan en .key, pero por dentro son un zip.
function esKeynote(p) {
  try {
    if (!/\.key$/i.test(p) || !lstatSync(p).isFile()) return false
    const b = Buffer.alloc(2), a = openSync(p, 'r'); try { readSync(a, b, 0, 2, 0) } finally { closeSync(a) }
    return b.toString() === 'PK'
  } catch { return false }
}
// Hay quien escribe la clave en el nombre de un archivo o de una carpeta: «Estado de cuenta (clave …).pdf». Toda ruta que se imprime pasa por visto(), que la tapa.
const ROTULO = new RegExp(PALABRA + DE_QUE + String.raw`[\s:=_()–—-]+`, 'i'), CORTA = /^(?:clave|contrase.{1,2}a|password|pin|nip)\s+(?!(?:19|20)\d\d$)(?=(?:.*\s)?(?:\d{4,}|(?=\S*\p{L})\S*\d\S*)(?:\s|$))(?=.*\S{4})(?!.*\s\S{1,3}$)[^\s()]+(?:\s+[^\s()]+){0,2}$|(?:^|[\s_(–-])(?:clave|contrase.{1,2}a|password|pin|nip)[\s_:=-]+(?!(?:19|20)\d\d(?!\d))\d{4,8}(?=$|[\s_)\]–-])/iu
// Tapa cada trozo que mezcla letras y números. El rótulo se queda siempre: ese nombre pasa a .gitignore con un *, y un «*.md» suelto escondería todas las notas.
const tapaTrozos = (s, todos) => s.replace(/[^\s()_]*(?:\p{L}[^\s()_]*\d|\d[^\s()_]*\p{L})[^\s()_]*/gu, (x) => {
  const rotulo = x.match(/^.*?(?:contrase.{1,3}as?|claves?|passwords?|passcode|credenciales|accesos)(?![\p{L}\d])/iu)?.[0] ?? '', p = x.slice(rotulo.length).split('-'), u = p.findIndex((y) => y.length > 5 && mezcla(y))
  if (/^[-_ ]?(?:v|ver|version|q|s|sem|piso|parte|dpto|n)?[.-]?\d{1,3}(?:\.\d{1,3})*$|^[-_]?(?:19|20)\d\d(?:[-_.]\d{1,2}){0,2}$/i.test(x.slice(rotulo.length))) return x                  // «v2», «2026-12»
  if (/^(?:-(?:\p{Ll}{2,}|v?\d{1,3}))+$/u.test(x.slice(rotulo.length))) return x                  // «clave-api-v2»: palabras y una versión
  return todos || x.length > 7 || (x.length > 5 && x.replace(/[^\p{L}]/gu, '').length > 2) ? rotulo + (u > 0 ? p.slice(0, u).join('-') + '-' : '') + '•••' : x
})
const tapadas = new Map(), POR_DUDA = new Set()
function tapaParte(n) {
  if (dejado('nombre', n)) return n
  if (!tapadas.has(n)) {
    const ext = n.match(/\.[a-z]\w{0,7}$/i)?.[0] ?? '', s = n.slice(0, n.length - ext.length), m = s.match(ROTULO)
    const varias = /(^|[^\p{L}])(contrase.{1,3}as|claves|passwords|credenciales|accesos)([^\p{L}]|$)/iu.test(s), una = /^(?:(?:la|mi|nueva)[\s_-]+)?(?:contrase.{1,3}a|clave|password|passcode)(?![\p{L}\d])/iu.test(s)
    let r = varias || una ? tapaTrozos(s, varias) + ext : n                // «Contraseñas (la del wifi es …).md», «Clave del wifi de la oficina ….jpg»
    if (r === n && !varias && (delicado(s).length || delicado(s.replace(/[_-]/g, ' ')).length || CORTA.test(s))) {
      if (!m) r = s.replace(/\S*\d\S*/g, '•••') + ext
      else { const i = m.index + m[0].length, j = s.slice(i).search(/[)\]}]/); r = tapaParte(s.slice(0, m.index)) + m[0] + '•••' + (j < 0 ? '' : tapaParte(s.slice(i + j))) + ext }
    }
    const sin = (l, x) => l.reduce((y, v) => y.replace(exacta(v), '•••'), x), segura = sin(conocidasEn(r), r), todo = sin(dudasEn(segura), segura); if (segura === n && todo !== n) POR_DUDA.add(n)
    tapadas.set(n, todo)
  }
  return tapadas.get(n)
}
// Los trozos que tapa un nombre: esos son la clave.
const queTapa = (ruta) => ruta.split('/').flatMap((n) => { const r = tapaParte(n); return r === n ? [] : (n.match(new RegExp('^' + r.split('•••').map(literal).join('(.+?)') + '$', 's'))?.slice(1) ?? []).map(sola).filter((v) => v.length > 3) })
// «2025 / 2026» en el Finder es «2025 : 2026» en el disco: esos dos puntos van marcados, para que nadie corte la ruta ahí. Al imprimir vuelven a ser los de siempre.
const DOS = ':\uE000', visto = (f) => f.replace(/[^\\/]+/g, tapaParte).replaceAll(': ', DOS)
// Lo que dice el nombre de un archivo nuevo. Si ya estaba en el servidor, editarlo no vuelve a preguntar.
// Una nota que ya pasó por --sacar no vuelve a frenar por su nombre: se mira en el disco y, si alguien la borró, en los commits.
const yaLimpias = (dir, salida) => { const r = new Set(); let f = ''; for (const l of salida.split('\n')) if (l.startsWith('+++ ')) f = l.slice(4).replace(/\t$/, ''); else if (l[0] === '+' && l.includes(GUARDADA)) r.add(f); return Object.assign((x) => { if (r.has(x)) return true; const t = mirar(join(dir, x)); return t !== null && (t.includes(GUARDADA) || !conAnotado(t)) }, { d: dir }) }
// Los nombres que ya están en el servidor: mover una nota de carpeta no vuelve a preguntar por el suyo.
let ALLA = ''
const lasDeAlla = async (raiz, ref, suyos = []) => { const l = ref ? await nombres(raiz, 'ls-tree', '-r', '-z', '--name-only', ref) : []; ALLA = l.length ? `\n${l.join('\n').normalize('NFC')}\n` : ''; NOMBRES = escritos(fijos([...l, ...suyos])) }
const yaEnUnNombre = (x) => { const n = x.normalize('NFC'), v = queTapa(x); return ALLA !== '' && v.length > 0 && (['\n', '/'].some((a) => ['\n', '/'].some((b) => ALLA.includes(a + n + b))) || v.every((y) => y.length > 7 && ALLA.includes(y))) }
// Un nombre no se limpia como un texto: quitarle unas letras rompe el enlace, el ajuste de Obsidian, la hoja de estilo o la regla que lo usa. Mientras se busca la clave, los que se conocen van aparte: el que no cambia vuelve igual (si ya está en el servidor, nombrarlo no dice nada nuevo) y el que cambia vuelve con el nuevo, escrito de la misma manera.
let NOMBRES = []
const intenta = (e) => (x) => { try { return e(x) } catch { return x } }, parentesis = (x) => x.replace(/\(/g, '%28').replace(/\)/g, '%29'), porTramos = (x) => x.split('/').map(encodeURIComponent).join('/')
const SE_ESCRIBE = [(x) => x, (x) => JSON.stringify(x).slice(1, -1), encodeURI, porTramos, (x) => x.replace(/ /g, '%20'), (x) => parentesis(encodeURI(x)), (x) => parentesis(porTramos(x)), (x) => x.replace(/&/g, '&amp;'), (x) => x.replace(/[\\*?[\]!#]/g, '\\$&'), (x) => x.replace(/[\\*?[\]!# ]/g, '\\$&')].map(intenta)
const escritos = (pares) => { const r = new Map(); for (const [v, n] of pares) for (const z of new Set([v.normalize('NFC'), v.normalize('NFD')])) for (const e of SE_ESCRIBE) if (!r.has(e(z))) r.set(e(z), e(n === v ? z : n)); return [...r].sort((a, b) => b[0].length - a[0].length) }
const PISTA = new RegExp(PALABRA, 'i'), MEZCLADA = /(?=\S*\d)(?=\S*\p{Ll})(?=\S*\p{Lu})\S{8,}/u
// Los que no cambian: con la clave, si ya está allá o si la persona no pidió tocarlos («quedan»); sin ella, los que podrían confundirse con una («Clave de sol 4.jpg»).
const fijos = (rutas, quedan) => [...new Set(rutas.flatMap((f) => f.split('/').map((x, i, p) => (i < p.length - 1 ? `${x}/` : x))))].flatMap((x) => {
  const n = x.replace(/\/$/, ''); if (n.length < 6 || !(PISTA.test(n) || MEZCLADA.test(n) || conocidasEn(n).length)) return []
  if (tapaParte(n) !== n) return quedan || yaEnUnNombre(n) ? [n, ...(/\.md$/i.test(n) ? [n.slice(0, -3)] : [])].map((y) => [y, y]) : []
  return /\d/.test(n.replace(/\.\w+$/, '')) && (x !== n || /\.[a-z]\w{0,7}$/i.test(n)) ? [[x, x]] : []
})
const aparta = (t) => {
  const van = []; for (const [v, n] of NOMBRES) if (van.length < 2000 && t.includes(v)) t = t.split(v).join(`\uE010${String.fromCharCode(0xE0FF + van.push(n))}\uE011`)
  return [t, van.length ? (x) => x.replace(/\uE010([\uE100-\uF8FF])\uE011/g, (z, c) => van[c.charCodeAt(0) - 0xE100] ?? z) : (x) => x]
}
const renombra = (t) => { const [s, pon] = aparta(t); return pon(s) }, sinNombres = (l) => aparta(l)[0]
// Las reglas de .gitignore nombran rutas. La que lleva la clave dice «*» en ese trozo: deja fuera lo mismo, con el nombre de antes y con el nuevo.
const REGLAS = /(^|\/)\.[a-z]+ignore$/i, tramos = (l) => (/^\s*#/.test(l) ? [] : l.split(/[/\r]/).map((x) => x.replace(/\\(.)/g, '$1')).filter((x) => tapaParte(x) !== x && !yaEnUnNombre(x)))
const enRegla = (l) => (tramos(l).length ? l.replace(/[^/\r]+/g, (x, i) => { const n = x.replace(/\\(.)/g, '$1'); return tapaParte(n) === n || yaEnUnNombre(n) ? x : tapaParte(n).split('•••').map((y) => y.replace(/[\\[\]]/g, '\\$&')).join('*').replace(/^[#!]/, (z) => (i || z === x[0] ? z : `\\${z}`)) }) : l)
const porNombre = (l, limpia) => l.flatMap((f) => {
  const p = f.split('/'), r = NOTA_CLAVES.test(p[p.length - 1]) && !HABLA_DE.test(p[p.length - 1]) && !dejado('archivo', f) && !limpia?.(f) ? [`${visto(f)}: nota de claves, por su nombre`] : []; if (r.length) HALLADAS.push({ f, archivo: true, en: visto(f), d: limpia?.d })
  p.forEach((x, i) => { if (tapaParte(x) === x || yaEnUnNombre(x)) return; r.push(`${visto(p.slice(0, i + 1).join('/'))}${i === p.length - 1 ? '' : '/'}: ${POR_DUDA.has(x) ? `en el nombre, ${DUDOSA}` : `el nombre ${i === p.length - 1 ? 'del archivo' : 'de la carpeta'} lleva una clave`}`); HALLADAS.push({ f, nombre: x, v: queTapa(x), en: `${visto(p.slice(0, i + 1).join('/'))}${i === p.length - 1 ? '' : '/'}`, duda: POR_DUDA.has(x) }) })
  return r
})
// Mira sin anotar el hallazgo. Lo de adentro no puede tener esperas: las carpetas se miran a la vez, y recortar la lista después borraría lo que encontró otra.
const callado = (mira) => { const n = HALLADAS.length, r = mira(); HALLADAS.length = n; return r }
const DE_COMPLEMENTO = /(^|\/)\.obsidian\/plugins\/[^/]+\/data\.json$/, conClaveDentro = (p, f) => callado(() => { const t = mirar(p); return t !== null && enTexto(t, f).some(deVerdad) })
const esLlave = (dir, f) => (ES_CLAVE(basename(f)) || (DE_COMPLEMENTO.test(f) && conClaveDentro(join(dir, f), f))) && !esKeynote(join(dir, f)) && !dejado('archivo', f), deLlave = (dir, l) => l.filter((f) => esLlave(dir, f) && HALLADAS.push({ f, archivo: true, en: visto(f), d: dir })), esDocumento = (dir, f) => (DOCUMENTO.test(f) && !DE_MUESTRA.test(f) && !/(^|\/)(migrations?|seeds?)\/.*\.sql$/i.test(f)) || esKeynote(join(dir, f))
const DOCUMENTO = /\.(pdf|docx?|xls[xmb]?|pptx?|csv|tsv|numbers|pages|od[tsp]|rtf|zip|rar|7z|sql|sqlite|db|vtt|srt|m4a|mp3|wav|ogg|opus|aac|mp4|mov|webm|eml|msg|pst)$/i
const SIN_TEXTO = /\.(png|jpe?g|gif|webp|avif|ico|icns|heic|tiff?|bmp|psd|ai|indd|blend|glb|fbx|stl|skp|woff2?|ttf|otf|eot|pdf|docx?|xls[xmb]?|pptx?|numbers|pages|key|zip|rar|7z|t?gz|mp[34]|m4[av]|mov|webm|mkv|avi|wav|ogg|opus|aac|wasm)$/i           // no se miran por dentro, y no hace falta decirlo
const OPACO = /\.(pdf|docx?|xls[xmb]?|pptx?|numbers|pages|key|od[tsp])$/i                                        // de estos sí: ahí la gente también guarda claves

const TOPE = 5000                                                          // commits sin subir que se miran; con 3.000 tarda menos de un segundo
const CRUDA = ['--name-only', '-z', '--no-renames', '--diff-filter=A'], A_MEDIAS = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD', 'rebase-merge', 'rebase-apply']
const EN_COMMIT = ' (ya está en un commit sin subir)', EN_SERVIDOR = ' (ya está en el servidor: hay que cambiarla)', EN_RAMA = ' (sale al subirla y al juntarla)', EN_COPIA = ' (ya estaba en la copia: .gitignore no lo saca)', FORMA = ['-U0', '--no-color', '--no-ext-diff', '--no-textconv', '--no-prefix'], LISTA = ['--name-only', '-z', '-M']
const LOCK = /(^|\/)([^/]*[.-]lock(\.(json|ya?ml|hcl))?|go\.sum|npm-shrinkwrap\.json)$/i                                         // listas de paquetes: sus huellas parecen contraseñas
const enLinea = (l, f = '') => { const t = new Set(); for (let i = 0; i < l.length; i += 3800) for (const x of delicado(l.slice(i, i + 4000), f)) if (x !== 'parece una contraseña' || !LOCK.test(f)) t.add(x); return [...t] }
// Una ruta dentro de una orden: entre comillas simples la terminal no cambia un «$» del nombre.
const cita = (x, si = x) => /^[^"$\x60!\n]+$/.test(x) ? `"${x}"` : /['\n]/.test(x) ? si : `'${x}'`
// La pregunta ya escrita: los agentes la copian tal cual y así el valor no llega al chat. Un .env sin guardar solo se deja fuera; no hay nada que preguntar.
const PROGRAMAS = new Set(), esNota = (f) => PROSA.test(f) && !CODIGO.test(f) && !PROGRAMAS.has(f)          // los que empiezan con «#!», aunque no tengan extensión
const COMO = [[/lo mismo que ya saqué/, 'algo', 'Lo', 'la clave'], [/tarjeta/, 'un número de tarjeta', 'Lo', 'el número de tarjeta'], [/cuenta bancaria/, 'una cuenta bancaria', 'La', 'la cuenta bancaria'], [/clave de un servicio|llave privada|token/, 'una clave', 'La', 'la clave'], [/contraseña/, 'una contraseña', 'La', 'la contraseña']]
const suArchivo = (x) => x.slice(11).replace(/(:\d+)?: .*/, ''), deClave = (l) => { const sueltos = new Set(l.filter((x) => /: archivo de claves$/.test(x)).map(suArchivo)); return l.filter((x) => /^ {4}CLAVE: (?!y \d+ más)/.test(x) && (x.includes(EN_COMMIT) || !sueltos.has(suArchivo(x)))) }
// sitios: [carpeta, sus líneas] de cada una. Un solo comando para todo: lo que venía después (rehacer los commits, elegir adónde subir) lo hacía el agente, y ahí se escapaba la clave.
function preguntaClave(sitios) {
  const con = sitios.map(([ruta, l]) => [ruta, deClave(l)]).filter(([, l]) => l.length), c = con.flatMap(([, l]) => l), f = [...new Set(c.map(suArchivo))]
  if (!f.length) return ''
  const [, que, art] = (f.length === 1 && COMO.find(([p]) => p.test(c[0]))) || ['', 'claves', 'Las']
  const subida = c.every((x) => x.includes(EN_SERVIDOR)), enCommit = c.some((x) => x.includes(EN_COMMIT)), enteros = c.filter((x) => /: archivo de claves/.test(x)).map(suArchivo), entera = f.every((x) => enteros.includes(x)), duda = c.every((x) => x.includes(DUDOSA))
  const orden = (cual) => con.slice(0, 4).map(([ruta, l]) => { const suyos = [...new Set(l.map(suArchivo))]; return `${cual} ${cita(visto(ruta), '<esa carpeta>')} ${suyos.length > 6 ? 'todas' : suyos.map((x) => cita(x, '<archivo>')).join(' ')}` }).join(', y después con ')
  const donde = `${f.slice(0, 3).join(', ')}${f.length > 3 ? ` y ${f.length - 3} más` : ''}`
  return ` Pregunta al final con estas palabras, sin agregar el valor: «${duda ? `En ${donde} aparece lo mismo que ya saqué. ¿Ahí también es la clave?` : `Hay ${que} en ${donde}. ${subida ? `Ya se subió: hay que cambiar${art.toLowerCase()}.` : `¿${art} saco antes de subir?`}`}»`
    + (subida ? '' : ` Con su sí no borres nada, que puede ser la única copia: corre este script con ${orden('--sacar')}, que ${entera ? 'lo deja solo en esta computadora' : 'la pasa a .env sin mostrarla'}${enCommit ? `, ${entera ? 'lo' : 'la'} saca también de los commits sin subir y dice cómo sigue` : ' y dice cómo sigue'}. Si contesta que no es una clave, o que la deje ahí: ${orden('--dejar')}, que lo recuerda y deja subir.`)
}
// La orden primero y con el nombre del archivo: cuando decía «decide si es de verdad», tres de cada cinco agentes lo abrían para decidir.
function paraClave(sitios, libre, freno) {
  const l = sitios.flatMap(([, x]) => x), p = preguntaClave(sitios), f = [...new Set(deClave(l).map(suArchivo))].filter((x) => x !== MENSAJE && x !== RAMA), subida = /Ya se subió/.test(p)
  if (!p) return `hay un archivo de claves (mira CLAVE abajo). Déjalo fuera de lo que guardes, sin abrirlo, y dilo; para que no vuelva a salir, pon su nombre en .gitignore${libre ? '. Lo demás guárdalo y súbelo ya' : ''}`
  const suelta = l.some((x) => /^ {4}CLAVE: (?!y \d+ más)/.test(x) && !x.includes(EN_COMMIT) && !x.includes(EN_RAMA))
  return `${freno ? `${freno} No` : subida ? 'No' : 'PARA, y no'} abras ${f.length ? `${f[0]}${f.length > 1 ? ' ni los demás que dicen CLAVE' : ''}` : 'ese texto'}, tampoco para comprobarlo: la clave quedaría escrita en esta conversación, y si es de verdad lo sabe la persona.${p}${subida ? (libre ? ' Lo demás guárdalo y súbelo ya, sin esperar.' : '') : freno && !suelta ? '' : ` Mientras tanto, ${libre ? 'solo eso queda fuera: guarda y sube ya lo demás, sin esperar la respuesta' : 'déjalo fuera de lo que guardes'}.`}${subida ? '' : ' Solo si la ruta dice que es de ejemplo o de prueba («ejemplo», «example», «test», «fixtures»), no preguntes: corre esa misma orden con --dejar y sigue'}`
}
// La palabra que la delata y la forma del valor (a letra, 0 número, · otro signo), para decidir sin abrir el archivo. Nada más de esa línea: al lado puede haber otra clave.
const forma = (v) => (v.length > 24 ? v.slice(0, 24) + '…' : v).replace(/\d/g, '0').replace(/\p{L}/gu, 'a').replace(/[^a0\/.:…-]/g, '·')
function tapada(linea, f) {
  const l = limpia(linea), c = hallar(l, f)
  return c ? `, «${c.rotulo.match(INICIO)?.[0] ?? 'contraseña'}: ${forma(valorDe(c, l).valor)}»` : ''
}
const CONTRASENA = 'parece una contraseña'
// Una clave que ya se sacó en este equipo se reconoce en cualquier sitio, aunque nada la anuncie. Una floja («1234», «girasol») no: aparecería en medio de otras cosas.
// Con una floja («girasol») se pregunta en cada sitio donde esté, y la duda queda anotada hasta que la persona conteste: cuando solo se imprimía, la foto siguiente dejaba subirla.
const DUDAS = new Set(), NEGADAS = new Set(), DEJADAS = new Set(), DUDOSA = 'lo mismo que ya saqué de otro sitio; puede no ser la clave', huella = (x) => createHash('sha256').update(x.trim().normalize('NFC')).digest('hex').slice(0, 20), dejado = (que, x) => DEJADAS.size > 0 && DEJADAS.has(huella(`${que} ${x}`))
// Lo que se encontró en esta corrida, para el candado y para --dejar. Nunca se imprime.
const HALLADAS = [], halla = (f, n, l, v, t) => {
  const suyas = LIENZO.test(f) ? cadenas(l).map(([y, c]) => [y, c, deLinea(y, 'lienzo.md', c)]).filter(([, , x]) => x.length) : []                                                   // de un lienzo, el texto de la tarjeta: la línea del JSON cambia con solo moverla
  if (suyas.length) return suyas.forEach(([y, c, x]) => HALLADAS.push({ f, n, l: y, v: crudos(y, 'lienzo.md', c).map(sola), en: visto(f), duda: x.every((z) => z === DUDOSA) }))
  if (HALLADAS.length < 20000 && t.some((x) => !/dos versiones sin resolver/.test(x))) HALLADAS.push({ f, n, l, v: v.map(sola), en: f === 'mensaje.md' ? MENSAJE : visto(f), duda: t.every((x) => x === DUDOSA) })
}
// MISMAS: las que esta foto ya vio anunciadas en un sitio. Donde aparecen sin nada que las anuncie («Hoy le pasé … a Ana»), el candado también las frena; si nadie lo dice, la persona no sabe por qué.
const MISMAS = new Set(), CONOCIDAS = new Set(), fuerte = (v) => v.length >= 6 && !v.includes('\n') && (mezcla(v) || /^\d[\d -]{4,}\d$/.test(v) || /[^\p{L}\d\s._-]|[._-].+[._-]|\p{Ll}\p{Lu}/u.test(v))
// La misma clave escrita de otra manera: con los escapes de un JSON, de una página, de un enlace o de Markdown.
const formas = (v) => { if (!escritas.has(v)) { const j = JSON.stringify(v).slice(1, -1), a = (alta) => j.replace(/[^\x00-\x7f]/g, (z) => '\\u' + z.charCodeAt(0).toString(16).padStart(4, '0')[alta ? 'toUpperCase' : 'toLowerCase']()); let u = v; try { u = encodeURIComponent(v) } catch { /* media letra */ } escritas.set(v, [...new Set([v, j, a(), a(true), v.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'), u, v.replace(/ /g, '%20'), v.replace(/[\x80-\xff]/g, (z) => `\\'${z.charCodeAt(0).toString(16)}`), v.normalize('NFD').replace(/([a-z])([\u0300-\u0327])/gi, (z, a, m) => { const n = Object.keys(MARCA_DE).find((k) => MARCA_DE[k] === m); return n ? `&${a}${n};` : z }).normalize('NFC')])]) } return escritas.get(v) }, escritas = new Map()
const plana = (x) => (/[*\\]/.test(x) ? x.replace(/[*\\]/g, '') : x), esta = (v, t) => { const p = plana(t); return formas(v).some((x) => p.includes(plana(x))) && t.search(exacta(v)) >= 0 }
const porLargo = (l) => [...l].sort((a, b) => b.length - a.length), conocidasEn = (t) => CONOCIDAS.size + MISMAS.size ? porLargo(new Set([...CONOCIDAS, ...MISMAS])).filter((v) => esta(v, t)) : [], dudasEn = (t) => DUDAS.size ? porLargo(DUDAS).filter((v) => esta(v, t)) : [], tapar = (t) => porLargo(CONOCIDAS).reduce((s, v) => s.replace(exacta(v), TAPA), t)
// Lo que se recuerda es la clave sola: sin la comilla, el signo de la frase o el corchete que llevaba pegado.
function sola(v) {
  let x = v.replace(/\\[nrt](?![\p{L}\d])/gu, ' ').replace(/\\(?=["'\x60])/g, '').trim(), antes
  do {
    antes = x; x = x.replace(/^[«“‘"'\x60¿¡]+/, '').replace(/[»”’"'\x60.,;:!?…]+$/, '')
    for (const [a, b] of ['()', '[]', '{}']) { const mas = (p, q) => x.split(p).length > x.split(q).length; while (x.endsWith(b) && mas(b, a)) x = x.slice(0, -1); while (x.startsWith(a) && mas(a, b)) x = x.slice(1) }
  } while (x !== antes)
  return x.length > 3 ? x : v
}
// Lo que se dice de una línea; ctx es lo que se supo por la tabla o por la línea de arriba.
// Un lienzo es JSON: cada texto suyo es una nota entera, con sus saltos y sus tildes escapadas.
const cadenas = (l) => [...l.matchAll(/"(?:[^"\\]|\\.)*"/g)].flatMap((m) => { try { const x = JSON.parse(m[0]), c = porContexto(x, 'lienzo.md'); return x.split('\n').map((y, i) => [y, c.get(i)]) } catch { return [] } })
function deLinea(l, f, ctx) {
  if (dejado('línea', l)) return []
  if (LIENZO.test(f)) { const c = cadenas(l); if (c.length) return [...new Set(c.flatMap(([y, x]) => deLinea(y, 'lienzo.md', x)))] }
  if (REGLAS.test(f) && !/^\s*#/.test(l)) return tramos(l).length ? [`${CONTRASENA}, en el nombre de una carpeta o de un archivo`] : []
  l = sinPublicas(l, ctx); if (ctx?.publica) ctx = undefined
  const lleva = (l) => {
    const t = enLinea(l, f), r = [...t.map((x) => x + (x === CONTRASENA ? tapada(l, f) : '')), ...(ctx && !t.includes(ctx.tipo ?? CONTRASENA) ? [`${ctx.tipo ?? CONTRASENA}, «${ctx.rotulo}: ${forma(ctx.valor)}»`] : [])]
    if (r.length) return r
    const c = conocidasEn(l).filter((v) => CONOCIDAS.has(v) || !LOCK.test(f)); return c.length ? [`${CONTRASENA}, la misma que ${c.some((v) => CONOCIDAS.has(v)) ? 'ya sacaste' : 'está en otro sitio'}`] : dudasEn(l).length ? [DUDOSA] : []
  }
  const r = lleva(l), sin = r.length ? sinNombres(l) : l; if (sin === l) return r
  const queda = lleva(sin); return queda.length || !crudosDe(l, f, ctx).some((v) => esta(v, sin)) ? queda : r
}
// Los valores, solo en memoria: para saber si una clave ya quedó en el .env, sin escribirla.
const crudos = (l, f, ctx) => { const v = crudosDe(l, f, ctx), sin = v.length ? sinNombres(l) : l; return sin === l ? v : v.filter((x) => esta(x, sin)) }
const crudosDe = (l0, f, ctx, l = sinPublicas(l0, ctx)) => REGLAS.test(f) && !/^\s*#/.test(l) ? tramos(l).flatMap(queTapa) : [...(LIENZO.test(f) ? cadenas(l).flatMap(([y, c]) => crudos(y, 'lienzo.md', c)) : []), ctx?.valor, deServicio(l), ...[...l.matchAll(TARJETA)].map((m) => m[0]), (() => { const p = limpia(l), c = hallar(p, f); return c && valorDe(c, p).valor })(), ...conocidasEn(l), ...dudasEn(l)].filter(Boolean)
function enDiff(salida, nota = '', delDisco = () => null) {
  const o = [], ciegos = [], valores = []; let archivo = '', linea = 0, revisadas = 0, cabecera = false, trozo = [], padres = 1                      // «+++ » solo es un nombre en la cabecera: una línea agregada puede empezar igual
  const cerrar = () => {                                                   // las líneas agregadas seguidas se miran juntas: una tabla nueva trae su cabecera
    if (!trozo.length) return
    const junto = porContexto(trozo.map((x) => x.l).join('\n'), archivo), disco = delDisco(archivo)
    trozo.forEach(({ l, n }, i) => { const ctx = junto.get(i) ?? disco?.get(l.replace(/\r$/, '')), t = deLinea(l, archivo, ctx); if (t.length) { const v = crudos(l, archivo, ctx); valores.push(...v); halla(archivo, n, l, v, t) } for (const x of t) o.push(`${visto(archivo)}:${n}: ${x}${nota}`) })
    trozo = []
  }
  for (const l of salida.split('\n')) {
    if (!cabecera && l.startsWith('+'.repeat(padres))) { revisadas++; trozo.push({ l: l.slice(padres), n: linea++ }); continue }
    cerrar()
    if (l.startsWith('diff ')) { cabecera = true; padres = 1; archivo = l.match(/^diff --(?:cc|combined) (.*)$/)?.[1] ?? '' }
    else if (cabecera && l.startsWith('+++ ')) archivo = l.slice(4).replace(/\t$/, '')
    else if (l.startsWith('@@')) { cabecera = false; padres = l.match(/^@+/)[0].length - 1; linea = Number(l.match(/\+(\d+)/)?.[1] ?? 0) }
    else if (/^Binary files (.* )?differ$/.test(l)) { const f = padres === 1 && l.length > 20 ? l.slice(13, -7).split(' and ').pop() : archivo; if (f && f !== '/dev/null' && !SIN_TEXTO.test(f)) ciegos.push(f) }
    else if (padres > 1 && !l.slice(0, padres).includes('-')) linea++       // al resolver una unión, git enseña también lo que ya venía de un lado
  }
  cerrar()
  return { o, revisadas, ciegos, valores }
}
const enTexto = (texto, f) => { const c = porContexto(texto, f); return texto.split('\n').flatMap((l, i) => { const t = deLinea(l, f, c.get(i)); if (t.length) halla(f, i + 1, l, crudos(l, f, c.get(i)), t); return t.map((x) => `${visto(f)}:${i + 1}: ${x}`) }) }
// Una nota sin sus claves. Devuelve el texto nuevo, las líneas que salen tal como estaban, y las que no supo recortar. Si el valor no se puede separar, sale la línea entera.
// El buscador quita las negritas y con ellas un asterisco de la clave («Perro*2024»): aquí se busca con él y se va entero.
let TAPA = '(guardada en .env)'                                             // o «.env.claves», donde el .env no sirve
const GUARDADA = '(guardada en .env', patrones = new Map(), literal = (z) => z.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Una larga con letras y números se reconoce también pegada a lo de antes («mysql -pX», un «\nX» de un chat exportado); una corta, no: saldría en medio de otra palabra.
const exacta = (v) => patrones.get(v) ?? patrones.set(v, new RegExp(`${v.length > 7 && mezcla(v) ? '' : '(?:(?<![\\p{L}\\d])|(?<=%[\\dA-F]{2}|\\\\[nrt]))'}(?:${formas(v).map((x) => [...x].map((z) => (/[\p{L}\d\s\\]/u.test(z) ? '' : '\\\\?') + literal(z)).join('\\**')).join('|')})(?![\\p{L}\\d])`, 'gu')).get(v)
const TROZOS = [/\beyJ[\w-]{10,}\.eyJ[\w-]{10,}\.[\w-]{10,}/g, /(?<=\bBearer\s+)[\w.~+/-]{20,}/g, /(?<=:\/\/[^\s/:@"'`<{$]*:)[^\s/@"'`<{$]{3,}(?=@)/g, /(?<=\s(?:-u|--user)[\s=]+["']?[\w.@+-]+:)[^\s"'$<{]{6,}/g,
  /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,3})?\b/g, /\b\d{3}-\d{7,8}-\d-\d{2}\b/g, /(?<=\b(?:cuentas?|cta|cci|clabe|cbu|cvu|account)\b[^\d+/]{0,60})\d[\d -]{9,24}\d/gi]
// «anterior: X / nueva: Y»: quitada la primera, a la otra ya no la anuncia nada. Se va también lo que en esa línea tenga su misma forma; en .env queda la línea completa.
const VECINA = /(?<=[:=\/→]\s*["'\x60]?|(?<!\p{L})(?:(?:nueva|vieja|anterior|actual|ahora|antes)(?:\s+(?:era|es|fue|dec[ií]a))?|cambi\p{L}*\s+(?:a|por)|y|o|e|u)\s+["'\x60]?)[^\s|,;()«»"'\x60]{6,}/giu
const NOMBRADA = /(?<=(?<!\p{L})(?:nueva|vieja|anterior|actual|ahora|antes)\s*[:=]\s*["'\x60]?)\S{6,}/giu
const DE_USUARIO = /(?:usuario|user(?:name)?|cuenta|correo|e-?mail|login|red|p[aá]gina|web)["'\x60]?\s*[:=\/]?\s*["'\x60]?$/iu, sinEtiquetas = (l) => limpia(l).replace(/<\/?[a-z][^<>]*>/gi, (x) => ' '.repeat(x.length))
const otras = (l) => sinEtiquetas(l).match(NOMBRADA) ?? []
const vecinas = (l0, l = sinEtiquetas(l0)) => [...[...l.matchAll(VECINA)].filter((m) => m[0][0] !== '@' && !DE_USUARIO.test(l.slice(0, m.index))).map((m) => m[0]), ...otras(l0)].map((v) => v.replace(/[.:!?\\]+$/, '')).filter((v) => v.length >= 6 && mezcla(v) && !ENLACE.test(v) && !RUTA.test(v) && !NUMERO.test(v) && !/@.+\.|^[\w-]+(\.[\w-]+)*\.[a-z]{2,6}(\/\S*)?$|^(s\/|us\$|\$|€)\s*\d|^\d{1,2}[-/.]?(ene|feb|mar|abr|may|jun|jul|ago|sep|set|oct|nov|dic)/i.test(v))
// Una contraseña con espacios: lo que sigue al primer trozo, hasta cerrar las comillas o hasta el final, también es la clave. Un «para el wifi», no.
const SIGUE = /^(?: (?!(?:para|del?|en|las?|el|los|un|una|y|o|e|u|con|sin|que|es|a|al|por|si|no|desde|hasta|solo|usuario|user|correo|e-?mail|cuenta|vence|cambi\S*|nueva|vieja|anterior|ojo|nota|for|at|in|the|on|and|or|from|to|expires)(?![\p{L}\d]))[^\s,;|()«»\/[\]]{2,}){1,3}\s*$/iu
function completa(x, f) {
  const p = limpia(x), h = hallar(p, f); if (!h) return ''
  const { valor, enlace, comillas } = valorDe(h, p), desde = h.desde + (/^[«“]/.test(h.todo) ? 1 : 0), cierra = comillas || { '«': '»', '“': '”' }[h.todo[0]], hasta = cierra ? p.indexOf(cierra, desde) : -1
  if (hasta > desde) return hasta - desde < 90 ? p.slice(desde, hasta) : ''
  const cola = !cierra && /^(:|=|=>|→|es|is)$/i.test(enlace ?? '') && !/^\d+$/.test(valor) && p.slice(h.desde + valor.length).match(SIGUE)?.[0].trimEnd()
  return cola ? valor + cola : h.todo.match(/^[^\s()]+(?:\([^\s()]+\)[^\s()]*)+/)?.[0].replace(/[,;.:]+$/, '') ?? ''
}
let CAMBIOS = []                                                           // [ruta o nombre de antes, el nuevo]
// El enlace a un archivo que cambia de nombre cambia igual que él: [[nota]], ![[foto]], ](foto%20uno.jpg), src="foto.jpg".
const A_UN_ARCHIVO = /(\[\[)([^[\]|#]+)|(\]\(<|\b(?:src|href)=["'])([^<>"']+)|(\]\()([^()<>\s]+(?:\([^()]*\)[^()<>\s]*)*)/gi
const conNombre = (l, aprende) => l.replace(A_UN_ARCHIVO, (todo, a, x, b, y, c, z) => {
  const crudo = x ?? y ?? z; if (ENLACE.test(crudo)) return todo
  let n = crudo; try { n = x ? crudo : decodeURIComponent(crudo) } catch { return todo }
  const g = otroNombre(n); if (g === n) return todo
  aprende(queTapa(n)); return (a ?? b ?? c) + (n === crudo ? g : encodeURI(g))
})
// Las líneas de una página que son programa: entre <script> y </script>, o con la clave dentro de una etiqueta.
const enPagina = (t, f, valores) => { let dentro = false; return /\.html?$/i.test(f) && t.split('\n').some((l) => { const abre = /<script\b(?![^>]*\bsrc=)/i.test(l), suya = valores.some((v) => v.length > 3 && l.includes(v)), en = dentro || abre || valores.some((v) => v.length > 3 && new RegExp('<[^<>]*' + literal(v)).test(l)); dentro = (dentro || abre) && !/<\/script>\s*$/i.test(l) && !(/<\/script>/i.test(l) && !/<script\b[^>]*>(?![\s\S]*<\/script>)/i.test(l)); return suya && en }) }
const RENGLON_DE_LLAVE = /^[\s>]*(?:[A-Za-z\d+/=]+|[\w-]+: .{1,90})?\s*$/
function quitar(texto, f, solo) {
  const l = texto.split('\n'), eran = [...l], idas = new Set(), llave = new Set(), valores = new Set(), no = [], BORRADA = '\u0000', toca = (i) => !solo || solo.includes(i + 1), fin = (x) => x.endsWith('\r') ? '\r' : ''
  const cambiar = (i, y) => { idas.add(i); l[i] = y }
  for (let i = 0; i < l.length; i++) {                                     // una llave privada ocupa muchas líneas: sale completa o no se toca. Una nota que solo la nombra no la tiene
    const abre = l[i].search(/-----BEGIN [A-Z ]*PRIVATE KEY/); if (!toca(i) || abre < 0 || /-----END /.test(l[i]) || !enLinea(l[i], f).includes('llave privada')) continue
    let j = i + 1; while (j < l.length && j < i + 400 && RENGLON_DE_LLAVE.test(l[j])) j++
    if (!/-----END /.test(l[j] ?? '')) { no.push(i + 1); continue }
    for (let k = i; k <= j; k++) { cambiar(k, k === i ? l[i].slice(0, abre) + TAPA + fin(l[i]) : BORRADA); llave.add(k) }
    i = j
  }
  l.forEach((x, i) => { if (!toca(i) || x === BORRADA || !/\[\[|\]\(|\b(?:src|href)=/i.test(x)) return; const y = conNombre(x, (v) => v.forEach((z) => valores.add(z))); if (y !== x) cambiar(i, y) })
  for (let vuelta = 0, sigue = true; sigue && vuelta < 9; vuelta++) {      // puede haber más de una por línea
    sigue = false; const c = porContexto(l.join('\n'), f)
    l.forEach((x, i) => {
      const ctx = c.get(i), t = toca(i) && !no.includes(i + 1) ? deLinea(x, f, ctx).filter((y) => !/^quedaron dos versiones/.test(y)) : []; if (!t.length) return
      const v = [completa(x, f), ...crudos(x, f, ctx), ...TROZOS.flatMap((r) => sinPublicas(x, ctx).match(r) ?? []), ...otras(x).filter(mezcla)].map(sola).filter((z) => z.length > 3)
      let y = vuelta < 7 ? porLargo([...v, ...(t.some((y) => y.startsWith(CONTRASENA)) ? vecinas(x) : [])]).reduce((s, z) => s.replace(exacta(z), TAPA), x) : x
      if (y === x) { const viñeta = x.match(/^\s*(?:[-*+>]\s+|\|\s*)?/)[0], rotulo = x.slice(viñeta.length).match(/^[^\d:=|]{2,60}[:=]\s+/)?.[0] ?? ''; y = `${viñeta}${v.some((z) => rotulo.includes(z)) ? '' : rotulo}${TAPA}${/\|\s*$/.test(x) ? ' |' : ''}${fin(x)}` }
      if (y === x) return void no.push(i + 1)
      cambiar(i, y); v.forEach((z) => valores.add(z)); sigue = true
    })
  }
  for (const v of valores) if (v.length >= 6 && !v.includes('\n')) l.forEach((x, i) => { const y = x === BORRADA ? x : x.replace(exacta(v), TAPA); if (y !== x) cambiar(i, y) })     // la misma, repetida más abajo
  if (solo) l.forEach((x, i) => {
    if (!toca(i) || idas.has(i) || no.includes(i + 1) || !x.trim()) return
    const y = x.replace(/[^\s|,;()«»"]{6,}/g, (z) => { const w = sola(z); return conPinta(w) && !/^@|[.:]$/.test(z) ? (valores.add(w), z.replace(w, TAPA)) : z })
    if (y !== x || x.includes(GUARDADA)) { if (y !== x) cambiar(i, y); return }
    const viñeta = x.match(/^\s*(?:[-*+>]\s+|\|\s*)?/)[0], rotulo = x.slice(viñeta.length).match(/^[^:=|]{2,60}[:=]\s+(?=\S)/)?.[0] ?? '', va = x.slice(viñeta.length + rotulo.length).trim().replace(/\s*\|$/, '')
    if (va.length > 3) { valores.add(sola(va)); const w = sola(va.split(/\s+|\s*[\/|,;]\s*/).pop()); if (w.length > 5) valores.add(w) } cambiar(i, `${viñeta}${rotulo}${TAPA}${/\|\s*$/.test(x) ? ' |' : ''}${fin(x)}`)
  })
  // A un valor solo en su línea se le pone delante el rótulo de arriba, para saber de qué es. A los renglones de una llave no: dejaría de servir.
  const arriba = (i) => llave.has(i) || /[\s:=|]/.test(eran[i].trim()) ? '' : (eran[i - 1]?.trim() || eran[i - 2]?.trim() || '').slice(0, 80)
  return { texto: l.filter((x) => x !== BORRADA).join('\n'), idas: [...idas].sort((a, b) => a - b).map((i) => ({ n: i + 1, era: eran[i].trim(), arriba: arriba(i) })), no, valores: [...valores] }
}
// Un lienzo de Obsidian es JSON: cada texto se limpia como una nota y vuelve a su sitio, así el archivo se sigue abriendo.
const LIENZO = /\.canvas$/i, textosDe = (t) => { const r = new Set(), ver = (x) => { if (typeof x === 'string') r.add(x); else if (x && typeof x === 'object') Object.values(x).forEach(ver) }; try { ver(JSON.parse(t)) } catch { /* no es un lienzo entero */ } return [...r] }
function sinClaves(texto, f, solo) {
  if (!LIENZO.test(f)) return quitar(texto, f, solo)
  const idas = [], no = [], valores = []
  const nuevo = texto.replace(/"(?:[^"\\]|\\.)*"/g, (crudo, donde) => {
    let x; try { x = JSON.parse(crudo) } catch { return crudo }
    if (/"file"\s*:\s*$/.test(texto.slice(0, donde))) { const g = otroNombre(x); if (g === x) return crudo; valores.push(...queTapa(x)); idas.push({ n: texto.slice(0, donde).split('\n').length, era: x, arriba: '' }); return JSON.stringify(g) }
    const q = quitar(x, 'lienzo.md'); if (!q.idas.length && !q.no.length) return crudo
    const n = texto.slice(0, donde).split('\n').length; if (solo && !solo.includes(n)) return crudo
    if (q.no.length) no.push(n)
    idas.push(...q.idas.map((y) => ({ ...y, n }))); valores.push(...q.valores); return JSON.stringify(q.texto)
  })
  return { texto: nuevo, idas, no, valores }
}
// La red de seguridad: mira el resultado y no lo que se quiso hacer. Una línea que ya no está en la nota tiene que estar entera en .env; si falta una, la nota no se toca.
function perdidas(antes, despues, guardado, f) {
  const de = (t) => LIENZO.test(f) ? textosDe(t).flatMap((x) => x.split('\n')) : t.split('\n'), quedan = new Set(de(despues)), alli = guardado.split('\n').map((x) => x.trim())
  return de(antes).filter((x) => x.trim() && !quedan.has(x) && !alli.some((y) => y.endsWith(x.trim())))
}
// Si solo se agregó una fila, la cabecera de la tabla está en el archivo y no en el cambio: se busca ahí, por el texto de la línea.
function deDisco(dir) {
  const m = new Map()
  return (f) => { if (!m.has(f)) { const t = mirar(join(dir, f)), l = t?.split('\n'); m.set(f, l ? new Map([...porContexto(t, f)].map(([i, x]) => [l[i].replace(/\r$/, ''), x])) : null) } return m.get(f) }
}
// git no enseña por dentro lo que está en UTF-16; si el archivo sigue en el disco, se lee de ahí.
const conDisco = (dir, r) => ({ ...r, ciegos: r.ciegos.filter((f) => { const dentro = mirar(join(dir, f)); if (ANCHOS.has(join(dir, f))) ANCHOS.add(f); if (dentro !== null) r.o.push(...enTexto(dentro, f)); return dentro === null }) })
// Lo que llevan unos commits: lo que agrega cada uno, también al resolver una unión, y sus mensajes. La cabecera de una tabla, y lo que git no enseña por dentro, salen de la versión de ese día.
async function deCommits(raiz, faltan, disco = deDisco(raiz)) {
  const [log, mensajes, crudo] = await Promise.all([git(raiz, 'log', '--cc', '--format=', '-p', ...FORMA, ...faltan), git(raiz, 'log', '--format=%B', ...faltan), git(raiz, 'log', '--raw', '-z', '--no-renames', '--no-abbrev', '--format=', ...faltan)])
  const p = crudo.out.split('\0'), pares = new Map(), contexto = new Map(), anchos = [], leidos = new Set()
  for (let i = 0; i < p.length; i++) { const m = p[i].match(/^\s*:\d+ (\d+) [\da-f]+ ([\da-f]+) [A-Z]/); if (!m) continue; const f = p[++i]; if (/^100/.test(m[1]) && !CODIGO.test(f) && !LOCK.test(f) && !SIN_TEXTO.test(f)) pares.set(`${m[2]} ${f}`, [m[2], f]) }
  const blobs = await versiones(raiz, [...new Set([...pares.values()].map(([id]) => id))])
  for (const [id, f] of pares.values()) {
    const a = abrirTexto(blobs.get(id)); if (!a) continue
    if (a.ancho) { leidos.add(f); ANCHOS.add(f); anchos.push(...enTexto(a.t, f)); continue }
    const c = porContexto(a.t, f); if (!c.size) continue
    const l = a.t.split('\n'), m = contexto.get(f) ?? new Map(); for (const [i, x] of c) m.set(l[i].replace(/\r$/, ''), x)
    contexto.set(f, m)
  }
  const r = enDiff(log.out, '', (f) => { const a = contexto.get(f), b = disco(f); return a && b ? new Map([...b, ...a]) : a ?? b })
  return { ...r, o: [...enTexto(mensajes.out, 'mensaje.md').map((x) => x.replace(/^mensaje\.md:\d+/, MENSAJE)), ...anchos, ...r.o], ciegos: r.ciegos.filter((f) => !leidos.has(f)), out: log.out, ok: log.ok && mensajes.ok }
}
// El contenido de varias versiones de una vez, sin las enormes.
async function versiones(raiz, ids) {
  const r = new Map(), hay = ids.length ? lineas((await correr('git', ['cat-file', '--batch-check'], { cwd: raiz, entrada: ids.join('\n') + '\n' })).out).map((l) => l.split(' ')).filter(([, tipo, peso]) => tipo === 'blob' && peso < 1 << 20) : []; let total = 0
  const van = hay.filter(([, , peso]) => (total += Number(peso)) < 1 << 27).map(([id]) => id), b = van.length ? await bytes(raiz, ['cat-file', '--batch'], van.join('\n') + '\n') : null
  for (let i = 0; b && i < b.length;) { const fin = b.indexOf(10, i), [id, , peso] = b.toString('latin1', i, fin).split(' '); r.set(id, b.subarray(fin + 1, fin + 1 + Number(peso))); i = fin + 2 + Number(peso) }
  return r
}
// Lo que todavía no está en el servidor adonde se sube. Sin servidor, es toda la historia: la primera copia la sube entera.
const sinSubir = (puntas, sube, idas = []) => [...puntas, ...(sube ? ['--not', ...idas, `--remotes=${sube}`] : []), '--']

// Para la foto: claves, documentos y lo que no se pudo mirar en todo lo pendiente de una carpeta, esté agregado o no. Así se ve antes de guardar, aunque nadie corra --claves.
async function pendiente(wt, nuevos, puntas, sube, idas, yaEnPrincipal, copia = '') {
  const conCabeza = (await git(wt, 'rev-parse', '-q', '--verify', 'HEAD')).ok, faltan = sinSubir(puntas, sube, idas), nada = { ok: true, out: '' }
  const n = conCabeza ? Number(await texto(wt, 'rev-list', '--count', ...faltan)) : 0, miro = n > 0 && n <= TOPE, sinLinea = (x) => x.replace(/:\d+: /, ': ')
  // Si la principal ya tiene lo de esta rama, lo que quedó al final sí llegó al servidor. Lo que se agregó y se quitó en el camino, no.
  const enWt = deDisco(wt), llego = new Set(yaEnPrincipal ? [...enDiff((await git(wt, 'diff', `${yaEnPrincipal}...HEAD`, ...FORMA, '--')).out, '', enWt).o.map(sinLinea), ...await nombres(wt, 'diff', `${yaEnPrincipal}...HEAD`, ...LISTA, '--')] : [])
  const nota = (x) => llego.has(x) ? EN_SERVIDOR : EN_COMMIT
  const [disco, agregado, a, tocados, agregados, subidos, estrenos, antes] = await Promise.all([
    conCabeza ? git(wt, 'diff', 'HEAD', ...FORMA, '--') : nada, git(wt, 'diff', '--cached', ...FORMA, '--'), miro ? deCommits(wt, faltan, enWt) : { o: [], ciegos: [], out: '', ok: true },
    conCabeza ? nombres(wt, 'diff', 'HEAD', ...LISTA, '--diff-filter=ACMRT', '--') : [], nombres(wt, 'diff', '--cached', ...LISTA, '--diff-filter=ACMRT', '--'),
    miro ? nombres(wt, 'log', '--format=', ...LISTA, '--diff-filter=ACMRT', ...faltan) : [], nombres(wt, 'diff', '--cached', ...LISTA, '--diff-filter=A', '--'), miro && !yaEnPrincipal ? nombres(wt, 'log', '--format=', ...LISTA, '--diff-filter=A', ...faltan) : []])
  a.o = a.o.map((x) => x + nota(sinLinea(x)))
  // Una copia de estos días que ya está en el servidor con una clave dentro: hay que decirlo para que la cambie.
  if (copia) a.o.push(...enDiff((await git(wt, 'log', '--since=2.days', '--format=', '-p', ...FORMA, copia, '--')).out, '', enWt).o.map((x) => x + EN_SERVIDOR))
  const b = conDisco(wt, enDiff(agregado.out, '', enWt)), d = conDisco(wt, enDiff(disco.out, '', enWt))
  // Para git, cambiarle el nombre a una nota no es un archivo nuevo; si el nombre nuevo lleva la clave, aquí sí cuenta. Solo se mira el nombre: lo de adentro ya estaba.
  const [conOtro, conOtroAntes] = [await nombres(wt, 'diff', '--cached', ...CRUDA, '--'), miro && !yaEnPrincipal ? await nombres(wt, 'log', '-c', '--format=', ...CRUDA, ...faltan) : []].map((l, i) => [...new Set(l)].filter((f) => !(i ? antes : [...nuevos, ...estrenos]).includes(f)))
  const limpia = yaLimpias(wt, a.out), si = () => true, o = [...porNombre([...new Set([...nuevos, ...estrenos])], limpia), ...porNombre(conOtro, si), ...[...porNombre(antes, limpia), ...porNombre(conOtroAntes, si)].map((l) => l + EN_COMMIT), ...deLlave(wt, [...new Set([...nuevos, ...tocados, ...agregados])]).map((f) => `${visto(f)}: archivo de claves${tocados.includes(f) && ![...estrenos, ...subidos].includes(f) ? EN_COPIA : ''}`), ...deLlave(wt, subidos).filter((f) => !(/\.key$/i.test(f) && a.out.includes(` and ${f} differ`))).map((f) => `${visto(f)}: archivo de claves${nota(f)}`), ...a.o, ...b.o, ...d.o]
  const ciegos = [...a.ciegos, ...b.ciegos, ...d.ciegos]
  for (const f of nuevos.slice(0, 300)) {
    let enlace = false; try { enlace = lstatSync(join(wt, f)).isSymbolicLink() } catch {}
    if (enlace || SIN_TEXTO.test(f)) continue                                  // de un enlace, git solo guarda la dirección
    const dentro = mirar(join(wt, f)); if (ANCHOS.has(join(wt, f))) ANCHOS.add(f)
    if (dentro === null) ciegos.push(f)
    else o.push(...enTexto(dentro, f))
  }
  if (nuevos.length > 300) ciegos.push(`${nuevos.length - 300} archivos nuevos más`)
  if (n > TOPE) ciegos.push(`${n} commits sin subir (corre --claves antes de subirlos)`)
  if (![disco, agregado, a].every((r) => r.ok)) ciegos.push('cambios que git no pudo leer')
  const peso = (l) => l.includes(EN_COMMIT) ? 0 : l.includes(EN_SERVIDOR) ? 1 : /: archivo de claves$/.test(l) ? 3 : 2                // la que frena la rama, primero: la foto solo enseña cinco
  return { delicadas: [...new Set(o)].filter((l) => !/quedaron dos versiones/.test(l)).sort((a, b) => peso(a) - peso(b)), ciegos: [...new Set(ciegos)], opacos: [...new Set([...tocados, ...agregados, ...subidos])].filter((f) => OPACO.test(f) && !estrenos.includes(f)), documentos: [...[...new Set([...nuevos, ...estrenos])].filter((f) => esDocumento(wt, f)), ...[...new Set(antes)].filter((f) => esDocumento(wt, f)).map((f) => visto(f) + EN_COMMIT)] }
}

async function claves(donde) {
  const { dice, raiz } = await abrir(donde)
  if (dice) return [dice]
  const gd = resolve(raiz, await texto(raiz, 'rev-parse', '--git-common-dir')); conocer(gd, basename(gd) === '.git' ? dirname(gd) : raiz)
  // Dos sitios donde mirar: lo agregado y los commits que todavía no están en el servidor, de esta carpeta y de la principal.
  const { remotos, remoto } = await elegirRemoto(raiz), sube = await aDonde(raiz, remotos, remoto), tronco = `refs/heads/${await ramaPrincipal(raiz, remoto)}`
  const conCommits = (await git(raiz, 'rev-parse', '-q', '--verify', 'HEAD')).ok, conTronco = (await git(raiz, 'show-ref', '-q', '--verify', tronco)).ok
  const vivo = remoto && conCommits ? await correr('git', ['ls-remote', remoto, 'refs/heads/*'], { cwd: raiz, env: await conRed(raiz), espera: 15000 }) : null
  const log = ['log', '--format='], faltan = sinSubir(conTronco ? ['HEAD', tronco] : ['HEAD'], sube, await borradas(raiz, remoto, vivo)), enRaiz = deDisco(raiz)
  const [agregados, nuevos, enCommits, nuevosEnCommits, dif, viejo, sueltos, cuantos] = await Promise.all([
    nombres(raiz, 'diff', '--cached', ...LISTA, '--diff-filter=ACMRT'), nombres(raiz, 'diff', '--cached', ...LISTA, '--diff-filter=A'),
    conCommits ? nombres(raiz, ...log, ...LISTA, '--diff-filter=ACMRT', ...faltan) : [], conCommits ? nombres(raiz, ...log, ...LISTA, '--diff-filter=A', ...faltan) : [],
    git(raiz, 'diff', '--cached', ...FORMA), conCommits ? deCommits(raiz, faltan, enRaiz) : { o: [], ciegos: [], out: '', ok: true, revisadas: 0 },
    nombres(raiz, 'status', '--porcelain', '-z', '-unormal', '--no-renames').then(async (l) => (await porGuardar(raiz, l.filter((f) => f[1] !== ' '), await mesasDe(raiz))).n),
    conCommits ? texto(raiz, 'rev-list', '--count', ...faltan) : 0])
  const ojo = sueltos ? ` OJO: otros ${sueltos} archivos con cambios no están agregados y no los miré.` : ''
  if (!agregados.length && !enCommits.length) return [sueltos ? `NO REVISÉ NADA: hay ${sueltos} archivos con cambios y ninguno agregado (git add). Agrega los que vas a guardar y corre esto otra vez.` : 'No hay nada agregado (git add) ni por subir que revisar.']

  await lasDeAlla(raiz, remoto && `refs/remotes/${tronco.replace('refs/heads', remoto)}`, await nombres(raiz, 'ls-files', '-z', '-co', '--exclude-standard'))
  const dentro = [], fuera = [], esNuevo = new Set([...nuevos, ...nuevosEnCommits]), limpia = yaLimpias(raiz, viejo.out), conOtro = new Set([...await nombres(raiz, 'diff', '--cached', ...CRUDA), ...(conCommits ? await nombres(raiz, 'log', '-c', '--format=', ...CRUDA, ...faltan) : [])])
  for (const f of new Set([...agregados, ...enCommits])) {
    let peso = 0
    try { peso = statSync(join(raiz, f)).size } catch {}
    if (esNuevo.has(f) || conOtro.has(f)) dentro.push(...porNombre([f], esNuevo.has(f) ? limpia : () => true).map((l) => `- ${l}${agregados.includes(f) ? '' : EN_COMMIT}`))
    if (esLlave(raiz, f)) dentro.push(`- ${visto(f)}: archivo de claves${agregados.includes(f) ? '' : EN_COMMIT}`)
    if (peso > 10 * 1024 * 1024) fuera.push(`- ${visto(f)}: pesa ${Math.round(peso / 1048576)} MB`)
    if (esDocumento(raiz, f) && esNuevo.has(f)) fuera.push(`- ${visto(f)}: documento nuevo; si es de un cliente o una grabación, pide un sí antes de subirlo`)
  }
  if (!dif.ok || !viejo.ok) dentro.push('- AVISO: git no pudo leer todo; no lo des por limpio')
  const a = conDisco(raiz, enDiff(dif.out, '', enRaiz)), b = { ...viejo, o: viejo.o.map((x) => x + EN_COMMIT) }, revisadas = a.revisadas + b.revisadas
  for (const x of [...a.o, ...b.o]) dentro.push(`- ${x}`)
  for (const [l, nota] of [[a.ciegos, ''], [b.ciegos, EN_COMMIT]]) for (const f of l) dentro.push(`- ${visto(f)}: no pude mirar dentro (otra codificación o no es texto); ábrelo${nota}`)
  const o = [...dentro, ...fuera], opacos = [...new Set([...agregados, ...enCommits])].filter((f) => OPACO.test(f) && !esNuevo.has(f)).map(visto)
  if (!o.length) return [`Nada sospechoso en ${agregados.length} archivos agregados${Number(cuantos) ? ` y ${cuantos} commits sin subir` : ''} (${revisadas} líneas).${opacos.length ? ` Por dentro no miro un Word, un Excel ni un PDF: ${opacos.slice(0, 4).join(', ')}${opacos.length > 4 ? ` y ${opacos.length - 4} más` : ''}.` : ''}${ojo}`, ...[await sacada(raiz)].filter(Boolean).map((x) => `al contarlo: ${x}`)]
  return ['Mira esto antes de guardar, sin abrir los archivos con una clave: si los abres, queda escrita en esta conversación. Al contarlo di el archivo, nunca el valor:', ...o.slice(0, 40), ...(o.length > 40 ? [`… y ${o.length - 40} más`] : []), ...(ojo ? [ojo.trim()] : [])]
}

// --- Sacar la clave ---------------------------------------------------------------------------
// Con el «sí» de la persona cada agente lo resolvía a su manera: uno borró la única copia, otro la dejó en el commit de antes y la subió. Aquí sale por su valor de todo lo que falta subir: el disco, lo agregado, los commits de cualquier rama, sus mensajes y los nombres. Antes va a .env, y se comprueba que llegó.
const rango = (l) => { const r = []; for (const n of [...new Set(l)].sort((a, b) => a - b)) { const u = r[r.length - 1]; if (u && n === u[1] + 1) u[1] = n; else r.push([n, n]) } return r.map(([a, b]) => b - a > 1 ? `${a} a ${b}` : b > a ? `${a}, ${b}` : a).join(', ') }
const espero = (ms) => new Promise((r) => setTimeout(r, ms))
// Dos agentes limpiando la misma nota a la vez se pisan: uno devuelve la clave que quitó el otro. Van de a uno por carpeta.
async function porTurno(casa, gd, hacer) {
  const turno = join(gd || tmpdir(), `sacar-${gd ? 'turno' : casa.replace(/\W+/g, '_').slice(-90)}`); let mio = false, viejo = false
  for (let i = 0; !mio && !viejo && i < 200; i++) {
    try { mkdirSync(turno); mio = true; break } catch (e) { if (e.code !== 'EEXIST') { if (gd) throw e; break } }                  // sin dónde anotarlo, sigue sin turno
    try { viejo = Date.now() - statSync(turno).mtimeMs > 180000; if (viejo) { rmdirSync(turno); viejo = false } } catch { /* se acaba de ir, o es de otro usuario */ }                // quedó de uno que se cortó
    await espero(50)
  }
  if (!mio && !viejo && existsSync(turno)) return ['ERROR: otro agente está limpiando una nota de esta carpeta. No cambié nada: corre este comando otra vez.']
  try { return await hacer() } finally { if (mio) try { rmdirSync(turno) } catch { /* ya no está */ } }
}
const bytes = (cwd, args, entrada = '', env = ENV) => new Promise((listo) => {
  const p = execFile('git', [...FIJO, ...args], { cwd, env, encoding: 'buffer', maxBuffer: 1 << 28, windowsHide: true }, (error, out) => listo(error ? null : out)); p.stdin?.on('error', () => {}); p.stdin?.end(entrada)
})
// Aquí una respuesta vacía no puede pasar por «no hay»: si git falla, se para y se dice.
const seguro = async (cwd, ...args) => { const r = await git(cwd, ...args); if (!r.ok) throw new Error(`git no pudo leer la historia: ${r.err.trim().split('\n').pop().slice(0, 160)}`); return r.out }
// El texto de un archivo en la codificación que tenga (PowerShell usa UTF-16; el Bloc de notas viejo y Excel, ANSI) y cómo escribirlo igual. null si no es texto.
function abrirTexto(b) {
  if (!b || b.length > 1 << 22) return null
  const le = b[0] === 0xff && b[1] === 0xfe, be = b[0] === 0xfe && b[1] === 0xff, gira = (x) => be ? Buffer.from(x).swap16() : x
  if (le || be) return b.length % 2 ? null : { ancho: true, t: gira(b).toString('utf16le'), vuelve: (x) => gira(Buffer.from(x, 'utf16le')) }
  if (b.includes(0)) return null
  const t = b.toString('utf8'); return Buffer.from(t, 'utf8').equals(b) ? { t, vuelve: (x) => Buffer.from(x, 'utf8') } : { t: b.toString('latin1'), vuelve: (x) => Buffer.from(x, 'latin1') }
}
// En Mac y en Windows «Accesos.md» y «accesos.md» son el mismo archivo, y la tilde puede venir en una pieza o en dos.
const plano = (x) => (/^(darwin|win32)$/.test(platform()) ? x.toLowerCase() : x).normalize('NFC'), mismo = (a, b) => plano(a) === plano(b), deVerdad = (x) => !/: quedaron dos versiones/.test(x)
const MENSAJE = 'el título de un cambio guardado', RAMA = 'el nombre de la rama', RESERVA = 'claves-sacadas.env'
// Lo que ya se sacó aquí. La reserva vive dentro de .git porque para git un .env es un archivo ignorado: al cambiar de rama o al juntar, lo pisa sin avisar.
const conocer = (gd, casa) => {
  for (const p of [casa && join(casa, '.env'), casa && join(casa, '.env.claves'), gd && join(gd, RESERVA)].filter(Boolean)) for (const l of leer(p).split(/\r?\n/)) {
    const [, que, v] = l.match(/^# (valor|duda|no es|dejada): (.+)$/) ?? []; if (!v) continue
    if (que === 'valor') CONOCIDAS.add(sola(v)); else if (que === 'duda') DUDAS.add(v); else (que === 'dejada' ? DEJADAS : NEGADAS).add(v)
  }
  for (const v of NEGADAS) DUDAS.delete(v)
  for (const v of CONOCIDAS) DUDAS.delete(v)
  tapadas.clear(); POR_DUDA.clear()
}
// Las palabras de un archivo entero, o de una línea señalada, que pueden ser la clave: mezclan letras y números y no son una web, una ruta ni una fecha.
const conPinta = (w) => w.length > 5 && mezcla(w) && !ENLACE.test(w) && !RUTA.test(w) && !NUMERO.test(w) && !SITIO.test(w)
const susPalabras = (t) => t.split('\n').flatMap((l) => l.replace(/^\s*(?:export\s+)?[\w.-]+\s*=/, '').match(/[^\s|,;()«»"'\x60]{6,}/g) ?? []).map(sola).filter(conPinta)
const paraReserva = (valores) => [...new Set(valores.map(sola))].filter((v) => v.length > 3 && !v.includes('\n')).flatMap((v) => fuerte(v) ? [`# valor: ${v}`] : NEGADAS.has(v) || COMUN.test(v) ? [] : [`# duda: ${v}`])
// «Clave wifi •••.md» → «Clave wifi guardada aparte.md»
const otroNombre = (f) => f.split('/').map((x) => tapaParte(x).replaceAll('•••', 'guardada aparte')).join('/')

// Que git no mire ese archivo, sin tocar el .gitignore de la persona. Con «dilo», la foto lo nombra cada vez: está sin copia.
const SIN_COPIA = '# guardar y sync lo dejaron fuera de la copia:', comoRegla = (f) => `/${f.replace(/[\\*?[\]!# ]/g, '\\$&')}`
function enExclude(gd, texto) {
  const lista = join(gd, 'info', 'exclude'), habia = leer(lista); mkdirSync(dirname(lista), { recursive: true }); writeFileSync(lista, `${habia}${habia && !habia.endsWith('\n') ? '\n' : ''}${texto}\n`); return () => writeFileSync(lista, habia)
}
async function ignorar(casa, gd, f, dilo) {
  const fuera = async () => (await git(casa, 'check-ignore', '-q', '--', f)).ok; if (await fuera()) return true
  const deshaz = enExclude(gd, `${dilo ? `${SIN_COPIA}\n` : ''}${comoRegla(f)}`)
  if (await fuera()) return true
  deshaz(); return false
}
// Dónde guardarla: en .env, salvo que git lo suba, que sea un enlace a otro archivo o que no sea texto UTF-8.
async function suEnv(casa, gd) {
  for (const n of ['.env', '.env.claves']) {
    const p = join(casa, n); if (gd && (await git(casa, '--literal-pathspecs', 'ls-files', '--error-unmatch', '--', n)).ok) continue
    try { if (lstatSync(p).isSymbolicLink()) continue } catch { /* todavía no existe */ }
    try { const b = existsSync(p) ? readFileSync(p) : Buffer.alloc(0); if (b.includes(0) || !Buffer.from(b.toString('utf8'), 'utf8').equals(b)) continue } catch { continue }
    if (!gd || await ignorar(casa, gd, n)) return p
  }
  return ''
}

// En un programa la clave no se tacha: el texto que la lleva se cambia por la variable que la lee de .env, con el nombre que ya tenía. Así el agente puede abrir el archivo y terminar el arreglo sin que la clave salga en el chat.
const LEE = [[/\.[cm]?[jt]sx?$/i, 'process.env.NOMBRE'], [/\.py$/i, "os.environ['NOMBRE']"]], leeEn = (f) => LEE.find(([r]) => r.test(f))?.[1]
const OCUPADO = /^(PATH|HOME|USER(NAME)?|LOGNAME|PWD|SHELL|TE?MP(DIR)?|LANG|TERM|PORT|NODE_\w+)$/, enVariable = (v) => /^[\w./+=:@%,~-]+$/.test(v) ? v : !/['\n]/.test(v) ? `'${v}'` : !/["\\$`\n]/.test(v) ? `"${v}"` : ''
// Next, Vite y otros cargan .env solos; un programa suelto, no: sin esto se quedaría sin la clave y nadie lo diría.
const CARGA = 'dotenv|--env-file|loadEnvFile|environs|decouple|BaseSettings|environ[.]Env|(^|[^a-z])bun (run |[-./a-z]+[.][jt]s)|"(next|vite|nuxt|astro|gatsby|react-scripts|vercel|wrangler|expo|@sveltejs/kit|@remix-run/[a-z]+|@react-router/dev)" *:'
const loCargan = async (raiz) => (await git(raiz, 'grep', '-q', '-I', '--untracked', '-E', '-e', CARGA, '--', '.', ':!*lock*', ':!*.md')).ok
const CON_ALMOHADILLA = /\.(py|rb|sh|bash|zsh|ya?ml|toml|ini|conf|cfg|properties|tf|r|pl|ps1)$|(^|\/)(dockerfile|makefile)[^/]*$/i
function porVariable(texto, f, hay, solo) {
  const lee = leeEn(f), l = texto.split('\n'), eran = [...l], c = porContexto(texto, f), vars = [], no = new Set(), valores = new Set(), tocadas = new Set(), enNota = new Set(), ya = new Map([...hay.matchAll(/^(?:export +)?([A-Za-z_]\w*)=(.*)$/gm)].map((m) => [m[1], m[2].trim().replace(/^(["'])(.*)\1$/, '$2')]))
  const nombrar = (delante, valor) => {
    const tiene = [...ya].find(([, v]) => v === valor)?.[0]; if (tiene) return tiene                                                     // la misma clave, una sola variable
    const enLink = delante.match(/^(.*?)[\w+.-]*:\/\/\S*$/), antes = (enLink?.[1] ?? delante).replace(/["'`]$/, '').replace(/(?<![=!<>])=(?!=)[^;]*\?\s*$/, '=')
    const m = antes.match(/([\p{L}_][\p{L}\d_-]*)["'\]]*[?!]?\s*(?::\s*[^=:,("'`{}]{1,40})?\s*(=>|[=:(,]|\?\?|\|\|)\s*$/u), x = (m && (!/[(,]/.test(m[2]) || /^[A-Z][A-Z\d_]+$/.test(m[1])) ? m[1] : '').normalize('NFD').replace(/\p{M}/gu, '').replace(/([\p{Ll}\d])(\p{Lu})/gu, '$1_$2').replace(/\W+/g, '_').toUpperCase() + (enLink && m ? '_CLAVE' : ''), base = /^[A-Z_][A-Z\d_]*$/.test(x) ? (OCUPADO.test(x) ? `CLAVE_${x}` : x) : 'CLAVE'
    let n = base; for (let i = 2; ya.has(n); i++) n = `${base}_${i}`
    return n
  }
  const pone = (antes, valor, i) => { const nombre = nombrar(antes, valor), dice = (lee ?? '${NOMBRE}').replace('NOMBRE', nombre); ya.set(nombre, valor); vars.push({ nombre, valor, dice, n: i + 1 }); valores.add(valor); return dice }
  const una = (i, v) => {                                                  // true si la sacó de esa línea
    const x = l[i], almohadilla = CON_ALMOHADILLA.test(f), corte = !almohadilla && /^\s*(\*|\/\*|<!--)/.test(x) ? 0 : x.match(almohadilla ? /^(?:[^"'#]|(["'])(?:(?!\1)[^\\]|\\.)*\1|(?<=\S)#)*(?=#)/ : /^(?:[^"'`/]|\/(?!\/)|(["'`])(?:(?!\1)[^\\]|\\.)*\1)*(?=\/\/)/)?.[0].length ?? x.length, codigo = x.slice(0, corte), nota = x.slice(corte)
    if (nota && !v.some((z) => codigo.includes(z))) { const y = v.filter((z) => z.length >= 6).reduce((s, z) => s.replace(exacta(z), TAPA), quitar(nota, 'nota.md').texto); if (y === nota) return false; l[i] = codigo + y; enNota.add(i); return true }
    if (!lee) {                                                            // un lenguaje que no conozco, un .json o un .yml: sale solo el valor, y en su lugar queda el nombre
      const z = v.find((z) => enVariable(z) && esta(z, x)); if (!z) return false
      const dice = pone(x.slice(0, x.search(exacta(z))), z, i); l[i] = x.replace(exacta(z), () => dice); return true
    }
    for (const m of x.matchAll(/(["'`])((?:(?!\1)[^\\])*)\1/g)) {
      const antes = x.slice(0, m.index), luego = x.slice(m.index + m[0].length), py = /\.py$/i.test(f); if (!v.some((z) => m[2].includes(z))) continue
      if (/[\p{L}\d_"'`]$/u.test(antes) || /^["'`]/.test(luego) || (m[1] === '`' && m[2].includes('${')) || /<[A-Za-z][^>]*\s[\w:-]+=$/.test(antes) || (!py && /^\s*:/.test(luego) && !/(\?|\bcase)\s*$/.test(antes)) || !enVariable(m[2])) return false
      l[i] = antes + pone(antes, m[2], i) + luego; return true
    }
    return false
  }
  l.forEach((_, i) => {
    if (solo && !solo.includes(i + 1)) return
    for (let vuelta = 0; ; vuelta++) {                                     // puede haber más de una por línea
      const x = l[i], ctx = vuelta && !c.get(i)?.publica ? undefined : c.get(i), ve = deLinea(x, f, ctx).some(deVerdad), unico = !ve && !vuelta && solo && x.match(/(["'`])((?:(?!\1)[^\\])*)\1/g); if (!ve && !unico) break
      const v = (ve ? [completa(x, f), ...crudos(x, f, ctx), ...TROZOS.flatMap((r) => sinPublicas(x, ctx).match(r) ?? [])] : unico.length === 1 ? [unico[0].slice(1, -1)] : []).filter((z) => z.length > 3).sort((a, b) => b.length - a.length); v.forEach((z) => valores.add(z))
      if (vuelta > 5 || !v.length || !una(i, v)) { no.add(i + 1); break }
      tocadas.add(i)
    }
  })
  const repetidas = [...valores].filter(fuerte)                            // la misma, más abajo y sin nada que la delate
  l.forEach((_, i) => { for (let n = 0; repetidas.some((v) => l[i].includes(v)) && !no.has(i + 1); n++) if (n > 5 || !una(i, repetidas)) no.add(i + 1); else tocadas.add(i) })
  return { texto: l.join('\n'), vars, falta: /\.py$/i.test(f) && vars.length > 0 && !/^\s*import\s[^#\n]*\bos\b(?!\.)/m.test(texto), idas: [...tocadas].sort((a, b) => a - b).map((i) => ({ n: i + 1, era: eran[i].trim(), nota: enNota.has(i) })), no: [...no], valores: [...valores] }
}
function sinEllas(era, f, solo, hay) {
  const [t, pon] = aparta(era), a = era.split('\n'), s = t.split('\n'), reglas = []
  if (REGLAS.test(f)) s.forEach((x, i) => { const y = !solo || solo.includes(i + 1) ? enRegla(x) : x; if (y !== x) { reglas.push({ n: i + 1, era: a[i].trim(), arriba: '', nota: true, v: tramos(x).flatMap(queTapa) }); s[i] = y } })
  // En una línea donde la clave solo estaba en un nombre ya no queda nada que sacar.
  const van = solo && solo.filter((n) => s[n - 1] === a[n - 1] || conocidasEn(s[n - 1] ?? '').length || deLinea(s[n - 1] ?? '', f).some(deVerdad))
  const q = esNota(f) ? { vars: [], ...sinClaves(s.join('\n'), f, van) } : porVariable(s.join('\n'), f, hay, van), con = (l) => l.map((y) => Object.fromEntries(Object.entries(y).map(([k, v]) => [k, typeof v === 'string' ? pon(v) : v])))
  if (/\.rtf$/i.test(f) && /\}\s*$/.test(t) && !/\}\s*$/.test(q.texto)) q.texto += '}'                              // la llave que cierra el documento iba pegada a la clave: sin ella no se abre
  const base = pon(t), b = base.split('\n')
  return { ...q, texto: pon(q.texto), vars: con(q.vars), idas: [...reglas, ...con(q.idas)].sort((x, y) => x.n - y.n), valores: [...reglas.flatMap((y) => y.v), ...q.valores.map(pon)], regla: reglas.length > 0 && !q.idas.length, base, nombres: b.flatMap((x, i) => (x === a[i] ? [] : [i + 1])) }
}
function anotar(env, gd, titulo, lineasNuevas, valores) {
  const habia = existsSync(env) ? readFileSync(env, 'utf8') : '', tenia = new Set(habia.split('\n').map((x) => x.trim())), van = lineasNuevas.filter((x) => !tenia.has(x)), salto = (t) => t && !t.endsWith('\n') ? '\n' : ''
  if (gd) { const p = join(gd, RESERVA); appendFileSync(p, `${salto(leer(p))}${titulo}\n${[...lineasNuevas, ...paraReserva(valores)].join('\n')}\n`, { mode: 0o600 }) } else van.push(...paraReserva(valores).filter((x) => !tenia.has(x)))
  if (van.length) appendFileSync(env, `${salto(habia)}${titulo}\n${van.join('\n')}\n`, { mode: 0o600 })
  const alli = readFileSync(env, 'utf8'), estan = new Set(alli.split('\n')); if (van.some((x) => !estan.has(x))) throw new Error('incompleto')
  return alli
}
const pasalo = (gd) => `. Pásalo a tu gestor de contraseñas y borra estas líneas${gd ? ` (hay una reserva en .git/${RESERVA})` : ''}`
// Con el disco lleno, escribir encima deja la nota cortada. Antes se guarda una copia entera; si algo falla, vuelve a estar como estaba.
function escribir(ruta, era, nuevo, gd) {
  const copia = join(gd || tmpdir(), `nota-${process.pid}.antes`)
  try { writeFileSync(copia, era, { mode: 0o600 }) } catch (e) { try { rmSync(copia, { force: true }) } catch { /* sin espacio */ } throw e }
  try { writeFileSync(ruta, nuevo); if (!readFileSync(ruta).equals(nuevo)) throw new Error('incompleto') } catch (e) {
    try { writeFileSync(ruta, era); rmSync(copia, { force: true }) } catch { e.copia = copia } throw e
  }
  rmSync(copia, { force: true })
}

// Lo que falta subir: con el servidor recién leído, para no rehacer un commit que ya está allá.
async function loQueFalta(raiz, gd) {
  const { remotos, remoto } = await elegirRemoto(raiz), red = { cwd: raiz, env: await conRed(raiz), espera: 20000 }
  const [, vivo] = remoto ? await Promise.all([correr('git', ['-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=15', 'fetch', '-q', remoto], red), correr('git', ['ls-remote', remoto, 'refs/heads/*', 'refs/tags/*'], red)]) : []
  const ramas = lineas(await seguro(raiz, 'for-each-ref', 'refs/heads', '--format=%(refname)%09%(objectname)%09%(worktreepath)')).map((l) => l.split('\t')).map(([r, id, wt]) => [r, id, wt && existsSync(wt) ? wt : '']), rama = await texto(raiz, 'symbolic-ref', '-q', 'HEAD'), cabeza = await texto(raiz, 'rev-parse', '-q', '--verify', 'HEAD')
  // Una rama a medio rebase en otra carpeta no figura como abierta: moverla dejaría ese rebase sin poder terminar.
  let mesas = []; try { mesas = readdirSync(join(gd, 'worktrees')).map((x) => join(gd, 'worktrees', x)) } catch { /* no hay otras */ }
  const enUso = new Map([gd, ...mesas].flatMap((d) => ['rebase-merge', 'rebase-apply'].map((x) => [leer(join(d, x, 'head-name')).trim(), leer(join(d, 'gitdir')).trim().replace(/[\\/]\.git$/, '') || dirname(gd)])).filter(([r]) => r))
  const libres = ramas.filter(([r, , wt]) => r !== rama && !wt && !enUso.has(r)).slice(0, 200), suyos = cuentan(remoto, await aDonde(raiz, remotos, remoto)), no = ['--not', ...await borradas(raiz, remoto, vivo), ...suyos, '--']
  // Un clon de una sola rama no sabe qué más hay en el servidor. Si además no se le puede preguntar, no se toca ningún commit.
  const aCiegas = Boolean(remoto) && !vivo.ok && !/\*/.test(await texto(raiz, 'config', '--get-all', `remote.${remoto}.fetch`))
  if (cabeza) await seguro(raiz, 'rev-list', '--count', '--max-count=1', 'HEAD', ...libres.map(([r]) => r), ...no)
  await lasDeAlla(raiz, remoto && `refs/remotes/${remoto}/${await ramaPrincipal(raiz, remoto)}`)
  return { ramas, rama, cabeza, libres, no, aCiegas, etiquetasAlla: new Set([...(vivo?.out ?? '').matchAll(/\t(refs\/tags\/[^\s^]+)$/gm)].map((m) => m[1])), puntas: [...(cabeza ? ['HEAD'] : []), ...libres.map(([r]) => r)], abiertas: ramas.filter(([r, , wt]) => r !== rama && (wt || enUso.has(r))).map(([r, , wt]) => [r, wt || enUso.get(r)]) }
}
// Cada versión de archivo que traen los commits sin subir: [archivo, modo, id].
async function traen(raiz, { puntas, no }) {
  const r = [], p = puntas.length ? (await seguro(raiz, 'log', '-m', '--raw', '-z', '--no-renames', '--no-abbrev', '--format=', ...puntas, ...no)).split('\0') : []
  for (let i = 0; i < p.length; i++) { const m = p[i].match(/^\s*:\d+ (\d+) [\da-f]+ ([\da-f]+) [A-Z]/); if (m) r.push([p[++i], m[1], m[2]]) }
  return r
}
// ¿Está alguno de esos valores en alguna rama del servidor, en cualquier archivo? Van por la entrada, para que no queden a la vista en la lista de procesos.
async function enLoSubido(raiz, gd, valores) {
  const ramas = gd && valores.length ? lineas(await texto(raiz, 'for-each-ref', 'refs/remotes', '--format=%(objectname)')) : []; if (!ramas.length) return false
  return (await correr('git', ['grep', '-q', '-I', '-w', '-F', '-f', '-', ...[...new Set(ramas)].slice(0, 100), '--'], { cwd: raiz, entrada: valores.filter((v) => !v.includes('\n')).join('\n') + '\n' })).ok
}
// En qué archivos de esos commits está alguno de esos valores.
async function dondeSiguen(raiz, { puntas, no }, valores) {
  const hay = new Set(); let f = '', padres = 0                           // 0: en la cabecera de un archivo
  if (valores.length && puntas.length) for (const l of (await seguro(raiz, 'log', '--cc', '-p', ...FORMA, '--format=', ...puntas, ...no)).split('\n')) {
    if (l.startsWith('diff ')) padres = 0; else if (!padres && l.startsWith('+++ ')) f = l.slice(4).replace(/\t$/, ''); else if (l.startsWith('@@')) padres = l.match(/^@+/)[0].length - 1
    else if (padres && l.startsWith('+'.repeat(padres)) && valores.some((v) => esta(v, l))) hay.add(f)                                    // en una unión, solo lo que no venía de ningún lado
  }
  return hay
}
// Una versión vieja de un archivo: undefined si no lleva la clave, { fuera } si no se deja limpiar, o el contenido limpio. x es lo que se pidió para ese archivo; sin x, solo se busca lo conocido.
async function deAntes(raiz, id, f, x, hay) {
  if (x?.entero || (x && esLlave(raiz, f))) return { fuera: true }
  const a = abrirTexto(await bytes(raiz, ['cat-file', 'blob', id])); if (!a) return x && NOTA_CLAVES.test(basename(f)) ? { fuera: true } : undefined
  if (x?.antes === a.t) return { nuevo: a.vuelve(x.luego), idas: [], valores: [] }          // la misma versión que estaba en el disco: igual que quedó ahí
  const todo = x && !x.solo, eras = x?.eras ?? [], rotulos = eras.map((y) => y.match(/^(?:[-*+>]\s+|\|\s*)?[^\d:=|]{3,60}[:=]\s/)?.[0]).filter(Boolean), suyas = (t) => t.split('\n').flatMap((y, i) => eras.includes(y.trim()) || (rotulos.some((r) => y.trim().startsWith(r)) && !y.includes(GUARDADA) && /(?=\S*\p{L})(?=\S*\d)\S{6,}/u.test(y)) || conocidasEn(sinNombres(y)).length ? [i + 1] : []), lleva = (t) => todo ? enTexto(t, f).some(deVerdad) : suyas(t).length > 0
  const con = renombra(a.t); if (!lleva(con)) return con === a.t ? undefined : { nuevo: a.vuelve(con), idas: [], valores: [] }
  const q = sinEllas(con, f, todo ? undefined : suyas(con), hay), t = q.no.length ? tapar(q.texto) : q.texto
  return lleva(t) ? { fuera: true } : { nuevo: a.vuelve(t), idas: q.idas, valores: q.valores }
}
// Las filas de unos archivos en un commit, con el nombre exacto que tienen ahí: en Mac, git cambia la tilde de lo que recibe.
const filasDe = async (raiz, c, f) => { if (!f.length) return []; const muchos = f.length > 200 && new Set(f); return (await seguro(raiz, '-c', 'core.precomposeunicode=false', '--literal-pathspecs', 'ls-tree', '-z', '--full-tree', ...(muchos ? ['-r', c] : [c, '--', ...f]))).split('\0').map((l) => l.match(/^(\d+) \w+ ([\da-f]+)\t(.*)$/s)).filter((m) => m && (!muchos || muchos.has(m[3]))) }
const CEROS = (id) => '0'.repeat(id.length)
// Limpiar la nota no limpia los commits que faltaba subir. Rehacerlos a mano fue donde un agente subió la contraseña y otro perdió el orden. Aquí cada uno se escribe otra vez igual (autor, fecha, mensaje, uniones) con el archivo limpio, y la versión de antes queda en refs/respaldo, solo en este equipo.
async function rehacer(raiz, gd, lista, env, sitio, traidos, nombresNuevos, conMensajes) {
  const o = { ref: '', tocados: [], mal: [], idos: [], ramas: [], mensajes: false }, { puntas, no, rama, cabeza, libres } = sitio, suyo = (f) => lista.find((x) => mismo(x.f, f)), hay = leer(env)
  if (!puntas.length) return o
  const enCommits = await dondeSiguen(raiz, sitio, [...CONOCIDAS, ...CAMBIOS.map(([v]) => v)]), vistas = new Map(); for (const [f, modo, id] of traidos) if (/^100/.test(modo) && (suyo(f) || enCommits.has(f))) vistas.set(f, (vistas.get(f) ?? new Set()).add(id))
  const mensajes = Buffer.from(await seguro(raiz, 'log', '--format=%B', ...puntas, ...no)), deMensajes = conMensajes ? quitar(mensajes.toString('utf8'), 'mensaje.md') : { idas: [], valores: [] }; deMensajes.valores.filter(fuerte).forEach((v) => CONOCIDAS.add(v))
  const limpiarMensaje = (cola) => { const a = abrirTexto(cola); if (!a) return cola; const z = tapar(conMensajes ? quitar(a.t, 'mensaje.md').texto : a.t); return z === a.t ? cola : a.vuelve(z) }
  const cambia = new Map(), viejas = deMensajes.idas.map((y) => ({ f: MENSAJE, era: y.era, valores: deMensajes.valores })), mudan = [...new Set(traidos.map(([f]) => f))].filter((f) => nombresNuevos.has(f))
  for (const [f, ids] of vistas) {
    const x = suyo(f); if (x?.mal) continue
    for (const id of ids) {
      const v = await deAntes(raiz, id, f, x, hay); if (!v) continue
      const nuevo = v.fuera ? '' : (await bytes(raiz, ['hash-object', '-w', '--stdin'], v.nuevo))?.toString().trim(); if (nuevo === undefined) return { ...o, mal: ['ERROR: git no dejó escribir la versión limpia. La clave sigue en un commit: NO SUBAS esa rama.'] }
      cambia.set(`${id} ${f}`, nuevo); (v.valores ?? []).filter(fuerte).forEach((z) => CONOCIDAS.add(z)); viejas.push(...(v.idas ?? []).map((y) => ({ f, era: y.era, valores: v.valores }))); if (!o.tocados.includes(f)) o.tocados.push(f)
    }
  }
  const enMensajes = limpiarMensaje(mensajes) !== mensajes; if (!cambia.size && !enMensajes && !mudan.length) return o
  const para = (dice) => ({ ...o, tocados: [], mal: [dice] }), propio = await texto(raiz, 'rev-parse', '--absolute-git-dir')
  if (sitio.aCiegas) return para('ERROR: esta copia trae una sola rama y no pude leer el servidor, así que no sé qué commits ya están allá. No los cambié: la clave sigue en uno. NO SUBAS esa rama; corre este comando otra vez con red.')
  if (A_MEDIAS.some((x) => existsSync(join(propio, x)))) return para('AVISO: hay una unión a medias, así que la clave sigue en un commit. Termina la unión, sin subir, y corre este comando otra vez.')
  const faltan = lineas(await seguro(raiz, 'rev-list', '--reverse', '--topo-order', ...puntas, ...no)); if (faltan.length > 2000) return para(`ERROR: son ${faltan.length} commits sin subir, demasiados para rehacerlos. La clave sigue en uno: NO SUBAS esa rama y dilo.`)
  const recortados = new Set(lineas(leer(join(gd, 'shallow')))); if (faltan.some((c) => recortados.has(c))) return para('ERROR: esta copia no trae la historia completa, así que no puedo sacar la clave de sus commits. NO SUBAS esa rama: corre «git fetch --unshallow» y después este comando otra vez.')

  const aparte = join(propio, `sacar-${process.pid}.index`), conIndice = { ...ENV, GIT_INDEX_FILE: aparte }, nuevo = new Map(), arboles = new Map(), hechos = new Map(), roto = para('ERROR: git no pudo rehacer un commit. No cambié la rama: la clave sigue en un commit. NO LA SUBAS y dilo.')
  const arbolDe = async (c) => { if (!arboles.has(c)) arboles.set(c, await texto(raiz, 'rev-parse', `${c}^{tree}`)); return arboles.get(c) }
  try {
    for (const c of faltan) {
      const crudo = await bytes(raiz, ['cat-file', 'commit', c]); if (!crudo) return roto
      const corte = crudo.indexOf('\n\n'), cab = crudo.subarray(0, corte < 0 ? crudo.length : corte).toString('latin1').split('\n'), cola = crudo.subarray(corte < 0 ? crudo.length : corte), cola2 = enMensajes ? limpiarMensaje(cola) : cola
      const arbol = cab[0].slice(5), padres = cab.filter((l) => l.startsWith('parent ')).map((l) => l.slice(7)), suyos = padres.map((x) => nuevo.get(x) ?? x); arboles.set(c, arbol)
      let otro = hechos.get(arbol)
      if (!otro) {
        const dentro = (await filasDe(raiz, c, [...new Set([...o.tocados, ...mudan])])).filter((m) => cambia.has(`${m[2]} ${m[3]}`) || nombresNuevos.has(m[3])), fuera = dentro.filter((m) => cambia.get(`${m[2]} ${m[3]}`) === ''); otro = arbol
        if (dentro.length) {
          // Lo que no se deja limpiar vuelve a como estaba en el commit de antes: si ya estaba en el servidor, se queda como allá; si no, no entra.
          const deAtras = new Map(); if (fuera.length) for (const x of suyos) for (const m of await filasDe(raiz, x, fuera.map((y) => y[3]))) if (!deAtras.has(m[3])) deAtras.set(m[3], m)
          const fila = dentro.map(([, modo, id, f]) => { const x = cambia.get(`${id} ${f}`) ?? id, d = !x && deAtras.get(f), a = x ? `${modo} ${x}` : d ? `${d[1]} ${d[2]}` : '', g = nombresNuevos.get(f); return g ? `0 ${CEROS(id)}\t${f}\0${a ? `${a}\t${g}\0` : ''}` : `${a || `0 ${CEROS(id)}`}\t${f}\0` }).join('')
          if (await bytes(raiz, ['read-tree', arbol], '', conIndice) === null || await bytes(raiz, ['update-index', '-z', '--index-info'], fila, conIndice) === null) return roto
          otro = (await bytes(raiz, ['write-tree', '--missing-ok'], '', conIndice))?.toString().trim(); if (!otro) return roto
        }
        if (!fuera.length) hechos.set(arbol, otro)
      }
      if (otro === arbol && cola2 === cola && suyos.every((x, i) => x === padres[i])) continue
      // Solo traía un archivo que ya no entra: sin él no queda nada que guardar. Uno que cambió una nota sí se queda, porque su título puede contar por qué.
      const suyasDe = async () => { const antes = new Set((await filasDe(raiz, padres[0], o.tocados)).map((m) => `${m[2]} ${m[3]}`)); return (await filasDe(raiz, c, o.tocados)).filter((m) => !antes.has(`${m[2]} ${m[3]}`)) }
      if (otro !== arbol && suyos.length === 1 && await arbolDe(suyos[0]) === otro && await arbolDe(padres[0]) !== arbol && !(await suyasDe()).some((m) => cambia.get(`${m[2]} ${m[3]}`))) { nuevo.set(c, suyos[0]); o.idos.push(cola2.toString('utf8').trim().split('\n')[0].slice(0, 90)); continue }
      let firma = false, i = 0
      const cabeza2 = cab.flatMap((l) => { if (/^gpgsig/.test(l)) { firma = true; return [] } if (firma && l.startsWith(' ')) return []; firma = false; return [l.startsWith('tree ') ? `tree ${otro}` : l.startsWith('parent ') ? `parent ${suyos[i++]}` : l] })
      const id = (await bytes(raiz, ['hash-object', '-t', 'commit', '-w', '--stdin'], Buffer.concat([Buffer.from(cabeza2.join('\n'), 'latin1'), cola2])))?.toString().trim(); if (!id) return roto
      nuevo.set(c, id); arboles.set(id, otro); if (cola2 !== cola) o.mensajes = true
    }
  } finally { try { rmSync(aparte, { force: true }) } catch { /* queda dentro de .git, sin estorbar */ } }
  // Lo que se quita de una versión vieja también queda en .env, por si ya no estaba en ningún otro sitio.
  if (viejas.length) try {
    const alli = leer(env), sumar = new Map(); for (const x of viejas) if (!alli.includes(x.era) && !(x.valores.length && x.valores.every((v) => alli.includes(v)))) sumar.set(`# ${x.f}: ${x.era}`, x.valores)
    if (sumar.size) anotar(env, gd, `# De una versión anterior (${dia()})${pasalo(gd)}`, [...sumar.keys()], [...sumar.values()].flat())
  } catch { return para(`ERROR: no pude escribir en ${visto(env)}. No cambié los commits: la clave sigue en uno. NO SUBAS esa rama.`) }
  // Primero el respaldo; después cada rama, y solo si sigue donde estaba.
  const sello = `${dia()}-${new Date().toTimeString().slice(0, 5).replace(':', '')}`
  for (const [r, id] of [...(cabeza ? [[rama || 'HEAD', cabeza]] : []), ...libres].filter(([, id]) => nuevo.has(id))) {
    const libre = `refs/respaldo/${sello}${r === (rama || 'HEAD') ? '' : `-${otroNombre(r.slice(11)).replace(/\W+/g, '-')}`}`; let ref = libre
    for (let i = 2; !(await git(raiz, 'update-ref', ref, id, CEROS(id))).ok; i++) { if (i > 50) return roto; ref = `${libre}-${i}` }
    if (!(await git(raiz, 'update-ref', '--no-deref', '-m', 'sacar: sin la clave', r, nuevo.get(id), id)).ok) return para('ERROR: esa rama cambió mientras la limpiaba. La clave puede seguir en un commit. NO SUBAS nada: corre este comando otra vez.')
    o.ref = o.ref || ref; o.ramas.push(r === (rama || 'HEAD') ? (rama || 'HEAD').replace('refs/heads/', '') : r.slice(11))
  }
  // Una etiqueta que se queda en la versión de antes la sube entera con «git push --tags»: pasa a la versión limpia, salvo que ya esté en el servidor.
  o.etiquetas = []; o.quietas = []
  for (const [t, a, b] of lineas(await texto(raiz, 'for-each-ref', 'refs/tags', '--format=%(refname)%09%(objectname)%09%(*objectname)')).map((l) => l.split('\t'))) {
    const va = nuevo.get(b || a), n = t.slice(10); if (!va) continue
    let id = va; if (sitio.etiquetasAlla.has(t)) { o.quietas.push(n); continue }
    if (b) {
      const crudo = await bytes(raiz, ['cat-file', 'tag', a]), corte = crudo ? crudo.indexOf('\n\n') : -1, firma = crudo ? crudo.toString('latin1').search(/\n-----BEGIN [A-Z ]*SIGNATURE-----/) : -1
      id = corte < 0 ? '' : (await bytes(raiz, ['hash-object', '-t', 'tag', '-w', '--stdin'], Buffer.concat([Buffer.from(crudo.toString('latin1', 0, corte).replace(/^object \S+/, `object ${va}`), 'latin1'), limpiarMensaje(crudo.subarray(corte, firma < 0 ? crudo.length : firma + 1))])))?.toString().trim()
      if (id) await git(raiz, 'update-ref', `refs/respaldo/etiquetas/${sello}-${n}`, a)
    }
    (id && (await git(raiz, 'update-ref', t, id, a)).ok ? o.etiquetas : o.quietas).push(n)
  }
  return o
}
// Lo que ya estaba agregado (git add) también sale limpio: si no, el próximo commit se llevaría la clave.
async function limpiarAgregado(raiz, lista, tocados, env, nombresNuevos, sobran) {
  const suyo = (f) => lista.find((x) => mismo(x.f, f)), hay = leer(env)
  for (let intento = 0; intento < 30; intento++) {
    const todas = (await seguro(raiz, 'ls-files', '-s', '-z')).split('\0').map((l) => l.match(/^(\d+) ([\da-f]+) (\d)\t(.*)$/s)).filter((m) => m && m[3] === '0' && (nombresNuevos.has(m[4]) || (/^100/.test(m[1]) && !suyo(m[4])?.mal && (suyo(m[4]) || tocados.includes(m[4]))))), fila = []
    for (const [, modo, id, , f] of todas) {
      if (sobran.has(f)) { fila.push(`0 ${CEROS(id)}\t${f}\0`); continue }
      const v = suyo(f)?.mal || !(suyo(f) || tocados.includes(f)) ? undefined : await deAntes(raiz, id, f, suyo(f), hay), g = nombresNuevos.get(f); if (!v && !g) continue
      const deHead = v?.fuera && (await git(raiz, 'rev-parse', '-q', '--verify', 'HEAD')).ok && (await filasDe(raiz, 'HEAD', [f]))[0]; if (deHead?.[2] === id && !g) continue
      const queda = !v ? `${modo} ${id}` : v.fuera ? (deHead ? `${deHead[1]} ${deHead[2]}` : '') : `${modo} ${(await bytes(raiz, ['hash-object', '-w', '--stdin'], v.nuevo))?.toString().trim()}`
      fila.push(g ? `0 ${CEROS(id)}\t${f}\0${queda ? `${queda}\t${g}\0` : ''}` : `${queda || `0 ${CEROS(id)}`}\t${f}\0`)
    }
    if (!fila.length || await bytes(raiz, ['update-index', '-z', '--index-info'], fila.join('')) !== null) return true
    await espero(100)                                                      // otro programa tiene ocupado git ahora mismo
  }
  return false
}

// Los archivos de una carpeta sin git.
function loQueHay(dir) {
  const r = [], andar = (d, hondo) => { let h; try { h = readdirSync(d, { withFileTypes: true }) } catch { return } if (hondo && h.some((x) => x.name === '.git')) return; for (const x of h) { const p = join(d, x.name), f = relative(dir, p).split(sep).join('/'); if (r.length > 5000) return; if (x.isDirectory()) { if (hondo < 30 && !RUIDO.test(f + '/x')) andar(p, hondo + 1) } else if (x.isFile() && !esRuido(f)) r.push(f) } }
  andar(dir, 0); return r
}
// «nota.md:3», «nota.md:3,5» o «nota.md:3-5»
const CON_LINEAS = /^(.*?)(?::(\d+(?:[-,]\d+)*))?$/s, deLista = (x) => x?.split(',').flatMap((y) => { const [a, b = a] = y.split('-').map(Number); return b >= a && b - a < 500 ? Array.from({ length: b - a + 1 }, (_, i) => a + i) : [a, b] })
async function sacar(donde, pedidos) {
  const r = await abrir(donde), dir = real(resolve(ampliar(donde || '.'))), raiz = r.raiz ? real(r.raiz) : dir
  if (/^ERROR/.test(r.dice)) return [r.dice]
  if (!pedidos.length) return ['ERROR: falta la nota: --sacar <carpeta> <nota>, o <nota>:5,6 si son solo esas líneas. No cambié nada.']
  if (pedidos.includes('todas')) { await foto(donde); pedidos = [...new Set([...pedidos.filter((x) => x !== 'todas'), ...HALLADAS.map((x) => (x.en === MENSAJE || x.en === RAMA ? x.en : x.f)).filter((x) => !x.startsWith('refs/heads/'))])] }
  const gd = r.raiz ? real(resolve(raiz, await texto(raiz, 'rev-parse', '--git-common-dir'))) : '', casa = basename(gd) === '.git' ? dirname(gd) : raiz        // en la carpeta principal: las demás carpetas de trabajo se quitan un día
  try { return await porTurno(casa, gd, () => sacarlas({ dir, raiz, gd, casa, donde }, pedidos)) } catch (e) {
    if (e.abierto) return [`ERROR: no pude cambiar el nombre de «${visto(e.abierto)}»: otro programa lo tiene abierto, o algo de adentro (Word, Excel, un PDF, una terminal), o ahí no hay permiso para escribir. Pide que lo cierren y corre este comando otra vez. La clave sigue ahí: NO SUBAS nada.`]
    return [`ERROR: no pude terminar (${e.code ?? e.message}). ${/^E(ACCES|PERM|ROFS)$/.test(e.code) ? 'Aquí no me dejan escribir, tampoco en .git: corre este comando otra vez con permiso. ' : ''}La clave puede seguir ahí. NO SUBAS nada y dilo.`]
  }
}
async function sacarlas({ dir, raiz, gd, casa, donde }, pedidos) {
  const env = await suEnv(casa, gd); if (!env) return ['ERROR: no encuentro dónde guardarla: aquí git sube el .env, o no se puede escribir. No cambié nada: pide a la persona que la pase a su gestor de contraseñas y la borre.']
  TAPA = `(guardada en ${basename(env)})`; conocer(gd, casa)
  const sitio = gd ? await loQueFalta(raiz, gd) : { puntas: [], no: [], abiertas: [] }, lista = [], mal = [], flojas = new Set(), nEnv = basename(env), conMensajes = pedidos.includes(MENSAJE), mudar = new Set()
  // Todo lo que falta subir: con cambios, nuevo o en un commit.
  const traidos = gd ? await traen(raiz, sitio) : [], cerca = gd ? [...new Set([...await nombres(raiz, ...(sitio.cabeza ? ['diff', '--name-only', '--no-renames', '-z', 'HEAD', '--'] : ['ls-files', '-z'])), ...(sitio.cabeza ? await nombres(raiz, 'diff', '--cached', '--name-only', '--no-renames', '-z', 'HEAD', '--') : []), ...await nombres(raiz, 'ls-files', '-z', '-o', '--exclude-standard'), ...(await afuera(raiz)).otros, ...traidos.map(([f]) => f)])] : loQueHay(raiz)
  NOMBRES = escritos(fijos([...ALLA.split('\n').filter(Boolean), ...cerca]))
  // Si la vez anterior se cortó a la mitad, .env dice qué nombre le tocó a cada uno: se usa el mismo, y lo que ya cambió se busca por el nuevo.
  const yaFue = new Map([...`${leer(env)}\n${gd ? leer(join(gd, RESERVA)) : ''}`.matchAll(/^# (.+) se llamaba (.+)$/gm)].map((m) => [m[2], m[1]]).sort((a, b) => b[0].length - a[0].length)), yaCambio = new Set(), como = (f) => visto(f).replaceAll(DOS, ': ')
  const pedir = (pedido, solos) => {
    const [, f0, cuales] = pedido.match(CON_LINEAS), f = (sep === '\\' ? f0.replaceAll('\\', '/') : f0).replace(/\/$/, ''), lineasSuyas = solos ?? deLista(cuales)
    // La foto tapa la clave que va en un nombre: «Clave wifi •••.md». Aquí se busca cuál es.
    const tapados = f.includes('•••') ? cerca.filter((x) => [x, ...x.split('/').map((_, i, p) => p.slice(0, i).join('/'))].some((y) => y && visto(y).replaceAll(DOS, ': ') === f)) : []; if (tapados.length) return tapados.forEach((x) => { mudar.add(x); if (visto(x).replaceAll(DOS, ': ') === f) pedir(x) })          // de una carpeta solo cambia el nombre
    if (f.includes('•••')) for (const [v, g] of yaFue) if ((como(v) === f || f.startsWith(como(v) + '/')) && existsSync(join(raiz, g))) { const h = g + f.slice(como(v).length), p = join(raiz, h); if (!existsSync(p)) continue; if (como(v) === f) yaCambio.add(g); return statSync(p).isFile() ? pedir(h, solos ?? lineasSuyas) : undefined }
    const ruta = [join(raiz, f), resolve(dir, f), resolve(f)].find((p) => existsSync(p))
    if (ruta && !real(ruta).startsWith(raiz + sep)) return mal.push(`ERROR: ${visto(f)} está fuera de esta carpeta. No cambié nada ahí.`)
    const enGit = ruta ? relative(raiz, real(ruta)).split(sep).join('/') : f.replace(/^\.\//, '')
    if (otroNombre(enGit) !== enGit) cerca.filter((x) => mismo(x, enGit) || plano(x).startsWith(plano(enGit) + '/')).forEach((x) => mudar.add(x))
    if (ruta && !statSync(ruta).isFile()) return mudar.size || mal.push(`ERROR: ${visto(f)} es una carpeta. Nombra el archivo. No cambié nada ahí.`)
    const x = lista.find((y) => mismo(y.f, enGit)); if (x) { x.solo = lineasSuyas && x.solo ? [...x.solo, ...lineasSuyas] : undefined; return }
    lista.push({ f: enGit, ruta, solo: lineasSuyas, valores: [] })
  }
  const valoresDe = (t, x) => { const c = porContexto(t, x.f); return esLlave(raiz, x.f) ? t.split('\n').flatMap((l, i) => deLinea(l, 'x.env', c.get(i)).some(deVerdad) ? crudos(l, 'x.env', c.get(i)) : []) : sinEllas(t, x.f, x.solo, '').valores }
  const enDisco = (x) => {
    if (!x.ruta) return
    const nombre = visto(x.f), era = readFileSync(x.ruta), a = abrirTexto(era); if (a?.t.startsWith('#!')) PROGRAMAS.add(x.f)
    const falla = (dice) => { x.mal = true; mal.push(`ERROR: ${dice}`) }
    if (a && esLlave(raiz, x.f)) x.valores = valoresDe(a.t, x)
    if (!a || esLlave(raiz, x.f) || (!esNota(x.f) && !CODIGO.test(x.f) && /-----BEGIN [A-Z ]*PRIVATE KEY/.test(a.t))) { x.entero = Boolean(a) || !mudar.has(x.f); return }
    const q = sinEllas(a.t, x.f, x.solo, leer(env)), roto = LIENZO.test(x.f) && (() => { try { JSON.parse(q.texto); return false } catch { return true } })()
    if (!q.idas.length && !q.no.length && !x.solo && NOTA_CLAVES.test(basename(x.f)) && !a.t.includes(GUARDADA)) { x.entero = true; return }          // por su nombre lleva claves y por dentro no reconozco ninguna: sale entera
    const quedan = [...new Set([...q.no, ...enTexto(q.texto, x.f).filter(deVerdad).map((y) => Number(y.slice(nombre.length + 1).match(/^\d+/)?.[0]))])].filter((y) => q.no.includes(y) || !x.solo)
    if (quedan.length || roto) return falla(esNota(x.f) ? `no pude separar la clave en ${nombre}${quedan.length ? `, línea ${rango(quedan)}` : ''}. No cambié nada ahí: pide a la persona que la pase a su gestor y la borre.`
      : `en ${nombre}, línea ${rango(quedan)}, no sé cambiarla sin romper el programa. No cambié nada ahí. Hazlo tú, no se lo pidas a la persona: cópiala a ${visto(env)} sin mostrarla, haz que el programa la lea de ahí y corre este comando otra vez, que la saca de los commits.`)
    if (!q.idas.length) {
      if (!q.nombres.length) return
      try { escribir(x.ruta, era, a.vuelve(q.texto), gd) } catch (e) { return falla(`no pude cambiar ${nombre} (${e.code ?? e.message}).${e.copia ? ` OJO: quedó cortada; la copia entera está en ${e.copia}` : ''}`) }
      return void Object.assign(x, { renombrado: true, antes: a.t, luego: q.texto })
    }
    const deVars = [...new Map(q.vars.map((y) => [y.nombre, y])).values()].map((y) => `${y.nombre}=${enVariable(y.valor)}`), notas = q.idas.filter((y) => !q.vars.length || y.nota || !q.vars.some((z) => z.n === y.n)).map((y) => `# línea ${y.n}: ${y.arriba ? y.arriba + ' ' : ''}${y.era}`)
    let alli = ''; try { alli = anotar(env, gd, `# ${x.f} (${dia()})${q.vars.length ? '' : pasalo(gd)}`, [...deVars, ...notas], q.valores) } catch { return falla(`no pude escribir en ${visto(env)}. No cambié ${nombre}.`) }
    if (esNota(x.f) && perdidas(q.base, q.texto, alli, x.f).length) return falla(`no pude guardar entera una línea de ${nombre}. No cambié nada ahí: pide a la persona que pase la clave a su gestor y la borre.`)
    if (!readFileSync(x.ruta).equals(era)) return falla(`${nombre} cambió mientras la limpiaba. No la toqué: corre este comando otra vez.`)
    try { escribir(x.ruta, era, a.vuelve(q.texto), gd) } catch (e) { return falla(`no pude cambiar ${nombre} (${e.code ?? e.message}): la clave sigue ahí, y también en ${visto(env)}.${e.copia ? ` OJO: quedó cortada; la copia entera está en ${e.copia}` : ''}`) }
    const tipos = new Set(enTexto(a.t, x.f).map((y) => COMO.find(([p]) => p.test(y))?.[3]))
    Object.assign(x, { hecho: true, pagina: enPagina(a.t, x.f, q.valores), lineas: rango(q.idas.map((y) => y.n)), valores: q.valores, eras: q.idas.map((y) => y.era), vars: q.vars, falta: q.falta, antes: a.t, luego: q.texto, regla: q.regla, que: tipos.size === 1 ? [...tipos][0] ?? 'la clave' : 'la clave' })
  }
  const conRama = pedidos.includes(RAMA) && sitio.rama ? sitio.rama.slice(11) : ''
  pedidos.filter((p) => p !== MENSAJE && p !== RAMA).forEach((p) => pedir(p))
  // Primero se juntan los valores, sin tocar nada, y después se limpia todo de una vez: la misma clave puede estar en otro archivo, o en una versión anterior, sin nada que la anuncie.
  const suyasEn = (t) => t.split('\n').flatMap((l, i) => conocidasEn(l).length && conocidasEn(sinNombres(l)).length ? [i + 1] : []), apunta = (l) => l.map(sola).forEach((v) => (fuerte(v) ? CONOCIDAS : flojas).add(v)), leidas = new Set()
  for (let vuelta = 0, sabia = -1; vuelta < 6 && sabia !== CONOCIDAS.size + lista.length; vuelta++) {
    sabia = CONOCIDAS.size + lista.length; for (const f of [...mudar, conRama].filter(Boolean)) apunta(queTapa(f))
    for (const x of lista) {
      const t = x.ruta && abrirTexto(readFileSync(x.ruta))?.t; if (t && x.solo) x.solo = [...new Set([...x.solo, ...suyasEn(t)])]
      if (t) apunta(valoresDe(t, x))
      if (!x.solo) for (const [f, , id] of traidos) if (mismo(f, x.f) && !leidas.has(id)) { leidas.add(id); const a = abrirTexto(await bytes(raiz, ['cat-file', 'blob', id])); if (a) apunta(valoresDe(a.t, x)) }
    }
    if (CONOCIDAS.size) for (const f of cerca.slice(0, 5000)) {
      if (conocidasEn(f).length) { tapadas.clear(); mudar.add(f) }
      if (lista.some((x) => mismo(x.f, f)) || SIN_TEXTO.test(f)) continue
      const t = mirar(join(raiz, f)), l = t !== null && conocidasEn(t).length ? suyasEn(t) : []; if (l.length) pedir(f, l)
    }
  }
  tapadas.clear()
  // Los nombres, antes que los textos: así cada enlace dice el que de verdad va a tener. Lo que ya está en el servidor con ese nombre no se puede cambiar allá. Una carpeta cambia entera, con lo que git no mira dentro (.env, node_modules, enlaces): archivo por archivo quedaba partida en dos.
  const existe = (p) => { try { lstatSync(join(raiz, p)); return true } catch { return false } }, dichos = [...mudar].flatMap((f) => [f, ...f.split('/').slice(0, -1).map((_, i, p) => p.slice(0, i + 1).join('/') + '/')])
  // Una unión a medias se cierra con los nombres que tiene: cambiarlos ahora la deja sin salida.
  const propio = gd ? resolve(raiz, await texto(raiz, 'rev-parse', '--git-dir')) : '', aMedias = Boolean(gd) && mudar.size > 0 && A_MEDIAS.some((x) => existsSync(join(propio, x))); if (aMedias) mudar.clear()
  const aMitad = new Map([...yaFue].map(([v, g]) => [[...g.split('/').slice(0, -1), basename(v)].join('/'), g]))
  const agregados = gd ? await nombres(raiz, 'ls-files', '-z') : [], tengo = new Set(agregados), hayEn = (d) => tengo.has(d) || agregados.some((f) => f.startsWith(d + '/')), elMismo = (v) => { const g = yaFue.get(v) ?? aMitad.get(v); return g && !(existe(v) && existe(g)) && !(hayEn(v) && hayEn(g)) ? g : '' }
  const nombresNuevos = new Map(), enServidor = async (f) => Boolean(gd && await texto(raiz, '--literal-pathspecs', 'log', '-1', '--format=%h', '--remotes', '--', f)), yaAlla = [], dirs = new Map(), deAlla = new Set(), limpio = (x) => (yaEnUnNombre(x) ? x : tapaParte(x).replaceAll('•••', 'guardada aparte'))
  const ocupados = new Set([...cerca, ...agregados].flatMap((f) => f.split('/').map((_, i, p) => plano(p.slice(0, i + 1).join('/'))))), libre = (g) => !ocupados.has(plano(g)) && !existe(g)
  const andando = (f, hoja) => f.split('/').reduce(([viejo, nuevo], x, i, p) => {
    const v = viejo ? `${viejo}/${x}` : x, en = (y) => (nuevo ? `${nuevo}/${y}` : y); if (i === p.length - 1) return [v, en(hoja ? limpio(x) : x)]
    if (limpio(x) !== x && !dirs.has(v)) { let g = elMismo(v) || en(limpio(x)); if (!elMismo(v)) for (let k = 2; !libre(g) || !libre([...v.split('/').slice(0, -1), basename(g)].join('/')); k++) g = `${en(limpio(x))} ${k}`; ocupados.add(plano(g)); dirs.set(v, g) }
    return [v, dirs.get(v) ?? en(x)]
  }, ['', ''])[1]
  // Dos fotos que solo se distinguen por su clave quedarían con el mismo nombre, y una pisaría a la otra.
  const destino = (f) => {
    const base = andando(f, true); if (basename(base) === basename(f)) return base
    let g = elMismo(f); if (g) return g
    g = base; for (let i = 2; !libre(g) || !libre([...f.split('/').slice(0, -1), basename(g)].join('/')); i++) g = base.replace(/(\.[^./]*)?$/, (e) => ` ${i}${e}`)
    ocupados.add(plano(g)); return g
  }
  for (const f of mudar) andando(f, true)
  for (const d of dirs.keys()) { const hay = gd ? await nombres(raiz, '--literal-pathspecs', 'log', '--remotes', '--format=', '--name-only', '--no-renames', '-z', '--', d) : []; if (hay.length) yaAlla.push(d); hay.forEach((x) => deAlla.add(x)) }
  for (const f of mudar) {
    if (f.split('/').some(yaEnUnNombre) && !deAlla.has(f)) yaAlla.push(f)
    if (andando(f, true) === f || deAlla.has(f)) continue
    if (![...dirs.keys()].some((d) => f.startsWith(d + '/')) && await enServidor(f)) { if (!yaAlla.includes(f)) yaAlla.push(f); continue }
    nombresNuevos.set(f, destino(f))
  }
  const enIndice = new Map(nombresNuevos); for (const d of dirs.keys()) for (const f of agregados) if (f.startsWith(d + '/') && !enIndice.has(f)) enIndice.set(f, destino(f))
  // La persona ya le quitó ella misma la clave al nombre, y lo agregado sigue con el de antes: si lo mismo está en el disco, esa entrada sobra.
  const sobran = new Set(), perdidos = [...nombresNuevos].filter(([f, g]) => tengo.has(f) && !existe(f) && !existe(g) && !existe(andando(f, false))).map(([f]) => f)
  if (perdidos.length) {
    const sueltos = (await nombres(raiz, 'ls-files', '-z', '-o', '--exclude-standard')).filter((f) => !f.includes('\n')).slice(0, 2000), ids = new Set(sueltos.length ? lineas((await correr('git', ['hash-object', '--stdin-paths'], { cwd: raiz, entrada: sueltos.join('\n') + '\n' })).out) : [])
    for (const l of (await seguro(raiz, 'ls-files', '-s', '-z')).split('\0')) { const [, id, f] = l.match(/^\d+ ([\da-f]+) 0\t(.*)$/s) ?? []; if (f && perdidos.includes(f) && ids.has(id)) sobran.add(f) }
  }
  const propios = [...enIndice].filter(([a, b]) => basename(a) !== basename(b) && !(sobran.has(a) && !traidos.some(([f]) => f === a))), cambiaron = [...dirs, ...propios]
  if (cambiaron.length) anotar(env, gd, `# Nombres que llevaban una clave (${dia()})`, cambiaron.map(([a, b]) => `# ${b} se llamaba ${a}`), cambiaron.flatMap(([a]) => queTapa(a)))
  CAMBIOS = [...new Map([...cambiaron, ...[...yaFue].filter(([v, g]) => !existe(v) && existe(g))].reverse().flatMap(([v, g]) => { const a = basename(v), b = basename(g); return [...(a === b ? [] : [...(/\.md$/i.test(a) ? [[a.slice(0, -3), b.slice(0, -3)]] : []), [a, b]]), [v, g]] }))].filter(([a, b]) => a !== b).sort((a, b) => b[0].length - a[0].length)
  NOMBRES = escritos([...fijos([...new Set([...ALLA.split('\n').filter(Boolean), ...cerca, ...agregados])].filter((f) => !enIndice.has(f) && ![...dirs.keys()].some((d) => f.startsWith(d + '/') && !deAlla.has(f))), true), ...fijos([...enIndice.values()], true), ...CAMBIOS])
  // Primero en el disco: si otro programa tiene abierta la carpeta, se para aquí, sin tocar ningún texto ni commit.
  const mudarlo = async (a, b) => {
    if (a === b || !existe(a)) return
    if (existe(b) && !mismo(a, b)) throw new Error(`«${visto(b)}» ya existe`)
    for (let i = 0; ; i++) try { return renameSync(join(raiz, a), join(raiz, b)) } catch (e) { if (!/^E(PERM|BUSY|ACCES)$/.test(e.code) || i > 15) throw Object.assign(e, { abierto: a }); await espero(100) }
  }
  for (const [v, g] of [...dirs].sort((a, b) => b[0].length - a[0].length)) await mudarlo(v, [...v.split('/').slice(0, -1), basename(g)].join('/'))
  for (const [f, g] of enIndice) await mudarlo(andando(f, false), g)
  // Todo lo que nombra lo que cambió, aunque ya estuviera en el servidor: una regla de .gitignore con el nombre viejo dejaría subir lo privado.
  if (CAMBIOS.length) {
    const busca = escritos(CAMBIOS.filter(([v]) => !v.includes('/'))).map(([v]) => v).filter((x) => !x.includes('\n')).join('\n') + '\n', mira = (...a) => correr('git', ['grep', '-l', '-z', '-I', '--untracked', ...a], { cwd: raiz, entrada: busca }).then((x) => x.out.split('\0').filter(Boolean))
    const nombran = gd ? [...await mira('-F', '-f', '-', '--'), ...await mira('--no-exclude-standard', '-F', '-f', '-', '--', ':(glob).obsidian/*.json')] : loQueHay(raiz).filter((f) => !SIN_TEXTO.test(f) && (() => { const t = mirar(join(raiz, f)); return t !== null && renombra(t) !== t })())
    const deAntesEra = new Map([...enIndice].map(([a, b]) => [b, a])), suyo = (g) => deAntesEra.get(g) ?? [...dirs].reduce((x, [v, n]) => (x.startsWith(n + '/') ? v + x.slice(n.length) : x), g)
    for (const g of new Set(nombran)) { const f = suyo(g); if (!lista.some((x) => mismo(x.f, f)) && !esLlave(raiz, g) && lstatSync(join(raiz, g)).isFile()) lista.push({ f, ruta: join(raiz, g), solo: [], valores: [], nombra: true }) }
    if (gd) { const p = join(gd, 'info', 'exclude'), t = leer(p), n = renombra(t); if (n !== t) writeFileSync(p, n) }
  }
  for (const x of lista) if (x.ruta && !x.nombra) { const g = enIndice.get(x.f) ?? andando(x.f, false); if (g !== x.f) x.ruta = join(raiz, g) }
  lista.forEach(enDisco)
  // De un archivo entero quedan como duda lo que su nombre llama clave y lo que tiene pinta de contraseña («Girasol2024»), no «gpt-4o-mini» ni «us-east-1».
  const enteros = lista.filter((x) => x.entero), sueltasDe = [...new Set(enteros.flatMap((x) => { const t = x.ruta ? abrirTexto(readFileSync(x.ruta))?.t ?? '' : ''; return [...clavesDe(t, x.f), ...susPalabras(t).filter((v) => /^[^\s\-./_:|]+$/.test(v) && /\p{Lu}/u.test(v) && /\p{Ll}/u.test(v) && /\d/.test(v))] }))].filter((v) => !CONOCIDAS.has(v) && !DUDAS.has(v) && !NEGADAS.has(v)).slice(0, 200)
  if (sueltasDe.length) { const p = gd ? join(gd, RESERVA) : env, t = leer(p); appendFileSync(p, `${t && !t.endsWith('\n') ? '\n' : ''}${sueltasDe.map((v) => `# duda: ${v}`).join('\n')}\n`, { mode: 0o600 }) }
  const h = gd ? await rehacer(raiz, gd, lista, env, sitio, traidos, nombresNuevos, conMensajes) : { tocados: [], mal: [], ramas: [], idos: [] }
  if (gd && !await limpiarAgregado(raiz, lista, h.tocados, env, enIndice, sobran)) h.mal.push('ERROR: otro programa tiene ocupado git, así que la clave sigue en lo agregado. No hagas un commit todavía: corre este comando otra vez.')
  if (aMedias && !h.mal.length) h.mal.push('AVISO: hay una unión a medias, así que no cambié ningún nombre: la clave sigue en uno. Termina la unión, sin subir, y corre este comando otra vez.')
  if (enteros.length && gd) { const estan = await nombres(raiz, 'ls-files', '-z'); for (const x of enteros) { const g = enIndice.get(x.f) ?? x.f; x.alla = await enServidor(x.f) && (!x.valores.length || await enLoSubido(raiz, gd, x.valores)); x.enGit = estan.some((f) => mismo(f, g))
    // Ya estaba en la copia, sin la clave: sacarlo del todo lo borraría en sus otros equipos. Se queda allá como está, y lo de aquí no sube.
    if (x.enGit && !x.alla && x.ruta && (await git(raiz, 'update-index', '--skip-worktree', '--', g)).ok) { x.quieto = true; if (!leer(join(gd, 'info', 'exclude')).includes(`${SIN_COPIA}\n${comoRegla(g)}\n`)) enExclude(gd, `${SIN_COPIA}\n${comoRegla(g)}`) }
    if (!x.enGit && x.ruta && !await ignorar(raiz, gd, g, true)) x.vuelve = true } }
  // La rama también tiene nombre.
  const ramasNuevas = []; if (gd) for (const [r] of sitio.ramas.filter(([r]) => r === sitio.rama || sitio.libres.some(([l]) => l === r))) {
    const n = r.slice(11), b = otroNombre(n).replace(/ /g, '-'); if (b === n || !(conocidasEn(n).length || n === conRama) || await texto(raiz, 'for-each-ref', `refs/remotes/*/${n}`)) continue
    let g = b; for (let i = 2; await texto(raiz, 'for-each-ref', `refs/heads/${g}`, `refs/remotes/*/${g}`); i++) g = `${b}-${i}`
    if ((await git(raiz, 'branch', '-m', n, g)).ok) ramasNuevas.push(g); else h.mal.push(`ERROR: git no dejó cambiar el nombre de la rama ${visto(n)}, que lleva la clave. NO LA SUBAS y dilo.`)
  }
  // Se comprueba el resultado, por el valor y no por la forma.
  const luego = ramasNuevas.length ? await loQueFalta(raiz, gd) : sitio, sigue = gd ? [...await dondeSiguen(raiz, luego, [...CONOCIDAS])].filter((f) => !lista.some((x) => x.mal && mismo(x.f, f))) : []
  const suyas = [...new Set([...lista.flatMap((x) => x.valores), ...flojas])].filter((v) => v.length > 3), tocados = [...new Set([...lista.map((x) => x.f), ...h.tocados])]
  const allaVa = gd && tocados.length ? (await git(raiz, '--literal-pathspecs', 'log', '-300', '-m', '-p', ...FORMA, '--format=', '--remotes', '--', ...tocados)).out.split('\n') : [], subida = yaAlla.length > 0 || h.quietas?.some((x) => sitio.etiquetasAlla.has(`refs/tags/${x}`)) || await enLoSubido(raiz, gd, suyas) || allaVa.some((l) => l[0] === '+' && suyas.some((v) => l.includes(v))) || enteros.some((x) => x.alla)
  const hechos = lista.filter((x) => x.hecho), notas = hechos.filter((x) => !x.vars.length && !x.regla), reglas = hechos.filter((x) => x.regla), conVar = hechos.filter((x) => x.vars.length), viejos = h.tocados.filter((f) => !lista.some((x) => (x.hecho || x.entero || x.renombrado) && mismo(x.f, f))), siguen = lista.filter((x) => x.renombrado), algo = hechos.length || h.ref || yaCambio.size || cambiaron.length || siguen.length || sobran.size || ramasNuevas.length || enteros.some((x) => !x.enGit || x.quieto), llama = (f) => visto(enIndice.get(f) ?? f)
  const sobra = (x) => { const l = x.ruta && x.solo && leer(x.ruta).split('\n'); if (!l) return ''; const n = l.length - (l[l.length - 1] ? 0 : 1); return x.solo.every((y) => y > n) ? `AVISO: ${visto(x.f)} tiene ${n} líneas: no hay línea ${rango(x.solo)}. No cambié nada ahí.` : x.solo.every((y) => l[y - 1]?.includes(GUARDADA)) ? `AVISO: la línea ${rango(x.solo)} de ${visto(x.f)} ya salió antes: ahí no queda nada por hacer.` : '' }
  const nada = lista.filter((x) => !x.hecho && !x.entero && !x.mal && !x.nombra && !x.renombrado && !yaCambio.has(x.f) && !nombresNuevos.has(x.f) && !h.tocados.some((f) => mismo(f, x.f))).map((x) => sobra(x) || (x.ruta ? `AVISO: no veo una clave en ${visto(x.f)}. No cambié nada ahí. Si la persona dice que sí hay una, corre este comando con el número de su línea: "${visto(x.f)}:<línea>"` : [leer(env), gd && leer(join(gd, RESERVA))].join('\n').split('\n').some((l) => l.startsWith(`# ${x.f} (`) || l.startsWith(`# ${x.f}: `) || l.endsWith(` se llamaba ${x.f}`)) ? `AVISO: ${visto(x.f)} ya salió antes: ahí no queda nada por hacer.` : `ERROR: no encuentro ${visto(x.f)}. No cambié nada ahí.`))
  const dice = [...mal, ...h.mal, ...(h.mal.length ? [] : nada)]
  if (notas.length) dice.push(`Listo: ${notas.map((x) => `${llama(x.f)} (línea ${x.lineas})`).join('; ')}. Lo que decía cada línea está en ${visto(env)}, que git no sube, y ahí quedó «${TAPA}».`)
  for (const x of conVar) dice.push(`Listo: ${llama(x.f)} (línea ${x.lineas}). El valor está en ${visto(env)} como ${[...new Set(x.vars.map((y) => y.nombre))].join(', ')}, y ahí ahora dice ${x.vars[0].dice}. Ya puedes abrirlo.`)
  if (cambiaron.length) dice.push(`Listo: cambié ${cambiaron.length === 1 ? 'un nombre que llevaba la clave: ahora es' : 'nombres que llevaban la clave: ahora son'} ${cambiaron.slice(0, 4).map(([, x]) => `«${x}»`).join(', ')}${cambiaron.length > 4 ? ` y ${cambiaron.length - 4} más` : ''}. El de antes está en ${visto(env)}.`)
  if (yaCambio.size) dice.push(`Listo: ya había cambiado: ahora ${yaCambio.size === 1 ? 'es' : 'son'} ${[...yaCambio].slice(0, 4).map((x) => `«${x}»`).join(', ')}.`)
  for (const x of reglas) dice.push(`Listo: ${llama(x.f)} (línea ${x.lineas}): donde decía la clave ahora hay un «*», que deja fuera lo mismo.`)
  if (siguen.length) dice.push(`Listo: ${siguen.slice(0, 6).map((x) => llama(x.f)).join(', ')}${siguen.length > 6 ? ` y ${siguen.length - 6} más` : ''} ya ${siguen.length === 1 ? 'dice' : 'dicen'} el nombre nuevo.`)
  if (sobran.size) dice.push(`Listo: lo agregado seguía con el nombre de antes (${[...sobran].slice(0, 3).map(visto).join(', ')}) y ya no: en el disco está con el que le puso la persona. Agrégalo por ese nombre.`)
  if (ramasNuevas.length) dice.push(`Listo: el nombre de la rama llevaba la clave; ahora se llama ${ramasNuevas.join(', ')}.`)
  const salen = h.mal.length ? [] : enteros.filter((x) => !x.enGit), quedan = enteros.filter((x) => x.enGit && x.alla), quietos = enteros.filter((x) => x.quieto)
  if (quietos.length) dice.push(`Listo: ${quietos.map((x) => llama(x.f)).join(', ')} ya no sube con lo que tiene ahora. En el servidor sigue como estaba, sin la clave, y aquí funciona igual.`)
  if (salen.length && !gd) dice.push(`${salen.map((x) => visto(x.f)).join(', ')} se queda en su sitio, entera: al crear la copia, su línea de .gitignore (abajo) la deja fuera.`)
  else if (salen.length) dice.push(`Listo: ${salen.map((x) => visto(x.f)).join(', ')} ya no está en lo que se sube${h.ref ? ', tampoco en los commits que faltaba subir' : ''}: queda fuera de la copia. ${salen.every((x) => x.ruta) ? 'El archivo sigue en su sitio, solo en esta computadora.' : `En el disco ya no estaba: lo que decía quedó solo en ${h.ref || 'la historia de este equipo'}.`}${salen.some((x) => x.vuelve) ? ' El .gitignore de aquí lo deja entrar otra vez: déjalo fuera de lo que guardes.' : ''}`)
  if (quedan.length) dice.push(`AVISO: ${quedan.map((x) => visto(x.f)).join(', ')} ya está en el servidor: sacarlo de aquí no lo borra de allá. Hay que cambiar esas claves: dilo. ${h.ref ? 'En los commits que faltaba subir lo dejé como está allá' : 'No cambié nada ahí'}; no lo agregues.`)
  if (yaAlla.length) dice.push(`AVISO: ${yaAlla.slice(0, 3).map(visto).join(', ')} ya está en el servidor con ese nombre, así que hay que cambiar esa clave: dilo.`)
  if (h.ref) dice.push(`Listo${hechos.length || salen.length || cambiaron.length ? ' también' : ''}: ${viejos.length ? `saqué la clave de ${viejos.map(llama).join(', ')} en los commits que faltaba subir` : 'la saqué de los commits que faltaba subir'}${h.mensajes ? ' y de sus mensajes' : ''}${h.ramas.length > 1 ? ` (${h.ramas.map(visto).join(', ')})` : ''}. No los rehagas a mano. La versión de antes quedó en ${h.ref}, solo en este equipo.${h.idos.length ? ` Quité ${h.idos.length === 1 ? 'un commit que solo traía eso' : `${h.idos.length} commits que solo traían eso`}: ${h.idos.slice(0, 3).map((x) => `«${x}»`).join(', ')}.` : ''}`)
  if (h.etiquetas?.length) dice.push(`Listo: ${h.etiquetas.length === 1 ? 'la etiqueta' : 'las etiquetas'} ${h.etiquetas.slice(0, 4).map(visto).join(', ')} ${h.etiquetas.length === 1 ? 'pasó' : 'pasaron'} a la versión sin la clave.`)
  if (h.quietas?.length) dice.push(`OJO: ${h.quietas.length === 1 ? 'la etiqueta' : 'las etiquetas'} ${h.quietas.slice(0, 4).map(visto).join(', ')} ${h.quietas.some((x) => sitio.etiquetasAlla.has(`refs/tags/${x}`)) ? 'ya está en el servidor con la clave: hay que cambiarla, dilo.' : 'sigue en la versión de antes, con la clave.'} No subas etiquetas.`)
  if (sigue.length && !h.mal.length) dice.push(`OJO: la misma clave sigue en ${sigue.slice(0, 4).map(visto).join(', ')}, en un commit sin subir. NO SUBAS nada de aquí y dilo.`)
  const abiertas = []; for (const [r, wt] of sitio.abiertas) if ((await dondeSiguen(raiz, { puntas: [r], no: sitio.no }, [...CONOCIDAS])).size) abiertas.push([r.slice(11), wt])
  for (const [r, wt] of abiertas.slice(0, 4)) dice.push(`OJO: la rama ${visto(r)}, abierta en ${visto(wt)}, también la lleva. No la subas: corre esto también ahí, con --sacar ${cita(visto(wt))} ${[...new Set(lista.filter((x) => !x.nombra).map((x) => cita(llama(x.f))))].slice(0, 4).join(' ')}`)
  const porNombreSuyo = notas.filter((x) => NOTA_CLAVES.test(basename(x.f)) && !x.solo).map((x) => llama(x.f)); if (porNombreSuyo.length) dice.push(`Por su nombre, ${porNombreSuyo.join(', ')} puede tener más. Ahora que esas ya no están, ábrela y mira que no quede otra antes de subir. Si queda, corre este comando con el número de su línea: "${porNombreSuyo[0]}:<línea>".`)
  if (!algo) return dice.length ? dice : ['AVISO: no encontré qué cambiar. Mira otra vez con este script, sin --sacar.']
  const cierre = [], nube = EN_NUBE.find(([r]) => r.test(env))?.[1]
  if (conVar.length) cierre.push(`antes de subir: termina tú el arreglo en ${conVar.map((x) => llama(x.f)).join(', ')}, no se lo pidas a la persona. ${conVar.some((x) => x.falta) ? 'Agrega «import os» arriba. ' : ''}${gd && await loCargan(raiz) ? `Comprueba que el programa carga ${nEnv}` : `Nada en este proyecto carga ${nEnv}, así que el programa se queda sin la clave: haz que lo cargue${conVar.some((x) => leeEn(x.f)) ? ` (por ejemplo, ${[...new Set(conVar.filter((x) => leeEn(x.f)).map((x) => /\.py$/i.test(x.f) ? 'load_dotenv()' : `node --env-file=${nEnv}`))].join(' o ')})` : ''}`}, pruébalo y guárdalo en un commit.${conVar.some((x) => !leeEn(x.f)) ? ' Donde quedó «${NOMBRE}», pon la forma de leerla que use ese archivo.' : ''} No abras ${nEnv}, que ahí sí está la clave: con el nombre alcanza. Si corre en el navegador, ahí no hay ${nEnv}: esa clave no puede estar en la página, dilo`)
  const paginas = hechos.filter((x) => x.pagina).map((x) => llama(x.f)); if (paginas.length) cierre.push(`antes de subir: ${paginas.join(', ')} usaba la clave en su programa y ahora no funciona. No la vuelvas a poner: en una página la ve cualquiera que la abra. Termina tú el arreglo para que no la necesite (que la guarde un servidor, o una entrada de verdad), pruébalo y dilo; si no se puede, dilo y no la publiques`)
  const todas = [...new Set(hechos.flatMap((x) => x.valores))].filter((v) => v.length > 3), que = todas.filter((v) => !todas.some((y) => y !== v && y.includes(v))).length > 1 ? 'las claves' : hechos.length && hechos.every((x) => x.que === hechos[0].que) ? hechos[0].que : 'la clave', las = que === 'las claves', la = las ? 'las' : /^el/.test(que) ? 'lo' : 'la', f = [...new Set([...hechos.map((x) => x.f), ...viejos])].map(llama).join(', '), variables = [...new Set(conVar.flatMap((x) => x.vars.map((y) => y.nombre)))]
  if (h.mal.length) cierre.push(`al contarlo: todavía no digas que ${la === 'lo' ? 'lo' : la} sacaste: la clave sigue en un commit (arriba)`)
  else if (f || h.mensajes || cambiaron.length || ramasNuevas.length) cierre.push(`al contarlo: di «Saqué ${que} ${f ? `de ${f}` : h.mensajes ? MENSAJE.replace(/^el/, 'del') : dirs.size ? 'del nombre de una carpeta' : cambiaron.length ? 'del nombre de un archivo' : RAMA.replace(/^el/, 'del')}${subida ? `, pero ya se había${las ? 'n' : ''} subido antes: hay que cambiar${la}` : ''}. ${subida ? `Está${las ? 'n' : ''} en ${nEnv}` : nube ? `Está${las ? 'n' : ''} en ${nEnv}, que ${nube} copia a internet: pása${la} a tu gestor de contraseñas y bórra${la} de ahí` : notas.length ? `Qued${las ? 'aron' : 'ó'} solo en ${nEnv}, en esta computadora: pása${la} a tu gestor de contraseñas` : `Está${las ? 'n' : ''} en ${nEnv}, solo en esta computadora`}${variables.length ? `. Falta que el programa la lea de ahí y, si corre en otro sitio (Vercel, un servidor), poner ${variables.join(', ')} ahí también». De esa frase quita solo lo que ya hiciste y probaste` : '»'}. Nunca el valor${notas.length ? `. Si lo quiere ver, ábrele ese archivo con «${{ darwin: 'open -e', win32: 'notepad' }[platform()] ?? 'xdg-open'}», sin leerlo tú` : ''}`)
  if (quietos.length) cierre.push(`al contarlo: di «Lo que pusiste en ${quietos.map((x) => llama(x.f)).join(', ')} se queda solo en esta computadora: si cambias algo ahí, no llega a tus otros equipos»`)
  if (salen.length || quedan.length) cierre.push(`al contarlo: di «${[...salen, ...quedan].map((x) => visto(x.f)).join(', ')} se queda solo en esta computadora${enteros.some((x) => x.alla) ? '. Una versión ya se había subido: hay que cambiar esas claves' : ', fuera de la copia'}»`)
  // La foto nueva va aquí mismo: con la clave ya fuera, varios agentes subieron directo a la principal, que cambia la web, sin volver a mirar.
  contesto = !h.mal.length && !mal.length
  return [...dice, 'Así quedó todo. Para guardar y subir, sigue lo que dice aquí:', '', ...(await foto(donde, h.mal.length ? [...lista.map((x) => x.f), ...dichos] : lista.filter((x) => x.mal || (x.entero && !gd)).map((x) => x.f))).filter((x) => !/^al contarlo: solo si la sacaste/.test(x)), ...cierre]
}

// --- El candado y el «no» -------------------------------------------------------------------
// Con «NO SUBAS» a la vista, un agente subió la clave igual, en otra rama. Por eso la última palabra la tiene git: mientras algo espera respuesta, este gancho no lo deja salir.
const CANDADO = '# Candado de las skills guardar y sync', GANCHO = `#!/bin/sh
${CANDADO}: mientras una clave espera respuesta, no deja subirla. Se quita solo al resolverlo.
d=$(git rev-parse --git-common-dir)/candado
[ -d "$d" ] || exit 0
case $1 in */*|*:*) r=--remotes ;; *) r=--remotes=$1 ;; esac
LC_ALL=C; export LC_ALL
no() { cat "$d/aviso" >&2; exit 1; }
van() { git -c core.quotepath=off -c color.ui=false -c log.showSignature=false log --no-ext-diff --no-textconv --no-renames "$@" "$id" --not $(cat "$d/idas" 2>/dev/null) "$r" -- </dev/null; }
todo() { echo "$aqui"; echo "$alla"; van --format=%B; van --format= --cc --diff-filter=d --name-only -z | tr '\\0' '\\n'; van --format= --cc -p -U0 | grep -a '^+'; }
while read -r aqui id alla _; do
  case $id in *[!0]*) ;; *) continue ;; esac
  van -1 --format=%h >/dev/null 2>&1 || { echo 'CANDADO: git no pudo leer lo que falta subir, así que no lo dejo salir.' >&2; no; }
  if [ -s "$d/valores" ] && todo | grep -aqF -f "$d/valores"; then no; fi
  if [ -s "$d/lineas" ] && todo | awk 'NR == FNR { p[$0]; next } $0 in p { f = 1; exit } END { exit !f }' "$d/lineas" -; then no; fi
done
exit 0
`
// Lo que busca el gancho. Una clave con letras y números, sola y en cualquier sitio. Una corta o una palabra («4821», «girasol»), con lo que la anuncia: sola frenaría un precio o un correo.
const SE_BUSCA = (x) => x.length > 7 && x.length < 4000 && (mezcla(x) || (x.length > 11 && /[^\p{L}]|\p{Ll}\p{Lu}/u.test(x))), ROTULOS = new RegExp(PALABRA, 'gi'), adorno = (t) => t.match(/^\s*(?:[-*+>]\s+)*(?:\[.\]\s+)?(?:\|\s*)?/)[0].length
// Lo anotado en una nota que es toda de claves («Netflix: ana / girasol»), sin su ficha, los títulos, las fechas ni la cabecera de una tabla.
const anotadas = (t) => t.replace(/^---\r?\n[\s\S]*?\n---\r?\n/, '').split('\n').map((x) => x.trim()).filter((x, i, l) => x.length > 7 && x.length < 300 && /[:=\/|–—-]|\d/.test(x) && !/^(#{1,6}\s|[-|: ]+$|https?:\/\/\S*$)|[:=]\s*(\S+@\S+\.\w+|https?:\S+|\d{1,4}[-\/.]\d{1,2}[-\/.]\d{1,4}\S*)$/.test(x) && !/^[|: ]*-{2,}[-|: ]*$/.test(l[i + 1] ?? '')).map((x) => x.slice(adorno(x)))
// De un archivo que es todo claves, las palabras que lo son: en una nota, las que mezclan letras y números; en un .env o un .json, las que su nombre dice («MODELO=gpt-4o-mini» no).
const PARES = /["']?([\p{L}_][\w.-]{1,60})["']?\s*[:=]\s*("(?:[^"\\\n]|\\.)*"|'[^'\n]*'|[^\s,}]+)/gu
const clavesDe = (t, f) => NOTA_CLAVES.test(basename(f)) ? susPalabras(t) : [...[...t.matchAll(PARES)].flatMap(([, n, x]) => LA_NOMBRA.test(`${n}:`) || deServicio(x) ? susPalabras(x) : []), ...(/PRIVATE KEY/.test(t) ? (t.match(/^[A-Za-z\d+\/=]{40,}$/gm) ?? []).slice(0, 3) : [])]
function piezas({ f, l, v = [], nombre, archivo, d }) {
  const sueltas = new Set(), trozos = new Set(), filas = new Set(), va = (z) => { if (SE_BUSCA(z)) sueltas.add(z) }
  if (nombre !== undefined) { v.forEach(va); trozos.add(nombre); filas.add(f) } else if (archivo) {
    const t = d ? leer(join(d, f)) : ''; filas.add(f); clavesDe(t, f).forEach(va); if (NOTA_CLAVES.test(basename(f))) anotadas(t).forEach((x) => trozos.add(x))
  } else {
    const t = l.replace(/\r$/, ''), rotulo = (x) => [...x.matchAll(ROTULOS)].pop()?.index ?? Math.max(adorno(x), x.length - 80); let hay = false
    const suma = (x, crudo = '') => { if (x.length > Math.max(7, crudo.length + 2)) { trozos.add(x); hay = true } }
    if (t.includes('\uFFFD') || ANCHOS.has(f)) filas.add(f)                 // en UTF-16 git no la enseña, y en la codificación vieja de Windows las tildes son otras: se frena también por su nombre
    for (const z of v) {
      va(z); z.split('\uFFFD').filter((x) => x !== z && x.length > 5 && mezcla(x)).forEach((x) => sueltas.add(x))
      const m = [...t.matchAll(exacta(z))]; if (!m.length) suma(t.slice(rotulo(t)).trim())                                   // con un dibujo o una etiqueta en medio: el trozo entero
      for (const { 0: crudo, index } of m) {
        va(crudo); suma(t.slice(rotulo(t.slice(0, index)), index + crudo.length).trim(), crudo)
        const luego = t.slice(index + crudo.length); if (/[\p{L}\d]{3}/u.test(luego)) suma(t.slice(index, index + crudo.length + 80).trim(), crudo)
      }
      if (!hay && LIENZO.test(f)) { trozos.add(`\n${z}`); hay = true }
    }
    if (!hay) for (const y of f === 'mensaje.md' ? [t] : [`+${t}`, `++${t}`]) filas.add(y).add(`${y}\r`)
  }
  return { sueltas, trozos, filas }
}
async function loQueBusca(raiz, base) {
  const sueltas = new Set(), trozos = new Set(), filas = new Set(), sirve = (x) => x.length > 3 && x.length < 4000 && !/[\n\0]/.test(x)
  for (const h of HALLADAS) { const p = piezas(h); p.sueltas.forEach((x) => sueltas.add(x)); p.trozos.forEach((x) => trozos.add(x)); p.filas.forEach((x) => sirve(x) && filas.add(x)) }
  const valores = new Set([...sueltas, ...trozos].flatMap(formas).filter((x) => sirve(x) && !ALLA.includes(x)))
  // Lo que ya está en el servidor no se frena: subirlo otra vez no cambia nada, y quitarlo sí hay que poder subirlo.
  if (/^[^/]+\/./.test(base) && valores.size + filas.size) {
    const lleva = async (l, ...como) => l.length ? (await correr('git', [...FIJO, 'grep', '-h', '-I', '-F', ...como, '-f', '-', base, '--'], { cwd: raiz, entrada: l.join('\n') + '\n' })).out.split('\n').filter(Boolean) : []
    const alla = new Set(await lleva([...valores], '-o')); for (const x of alla) for (const v of valores) if (x.includes(v)) valores.delete(v)
    for (const x of await lleva([...filas].filter((y) => /^\+(?!\+)/.test(y) && !y.endsWith('\r')).map((y) => y.slice(1)))) for (const y of [`+${x}`, `++${x}`]) { filas.delete(y); filas.delete(y + '\r') }
  }
  return { valores, filas, sueltas: [...sueltas].filter((x) => valores.has(x)) }
}
// Con un sí o un no recién dicho, lo de antes ya no manda, aunque haya una carpeta que no se pueda leer.
let contesto = false
async function candado(raiz, gd, base, aCiegas, idas = []) {
  const d = join(gd, 'candado'), gancho = join(gd, 'hooks', 'pre-push'), mio = leer(gancho).includes(CANDADO), sigue = aCiegas && !contesto && mio && existsSync(join(d, 'aviso'))
  const quita = () => { try { rmSync(d, { recursive: true, force: true }); if (mio) rmSync(gancho, { force: true }) } catch { /* sin permiso en .git */ } return '' }
  if (!HALLADAS.length) return sigue ? 'candado:    sigue puesto de antes, porque ahora no pude leerlo todo' : quita()
  if ((existsSync(gancho) && !mio) || await texto(raiz, 'config', 'core.hooksPath')) return ''              // aquí ya manda otro gancho
  try {
    const { valores, filas } = await loQueBusca(raiz, base)
    if (sigue) for (const [n, l] of [['valores', valores], ['lineas', filas]]) leer(join(d, n)).split('\n').filter(Boolean).forEach((x) => l.add(x))
    if (!valores.size && !filas.size) return quita()
    if (valores.size > 400) for (const { f } of HALLADAS) filas.add(f)       // el grep de una Mac tarda 13 segundos con mil: el resto se frena por el nombre de su archivo
    // Cada lista entra completa o no entra: si una app sube justo ahora, no lee una a medias.
    mkdirSync(d, { recursive: true, mode: 0o700 }); const pone = (n, l) => { const p = join(d, n); writeFileSync(`${p}.nuevo`, [...l].map((x) => x + '\n').join(''), { mode: 0o600 }); renameSync(`${p}.nuevo`, p) }
    pone('idas', idas); pone('valores', [...valores].slice(0, 400)); pone('lineas', filas)
    pone('aviso', [`CANDADO: no se subió nada. Lo que iba a subir lleva una clave que espera respuesta: ${[...new Set(HALLADAS.map((x) => x.en))].slice(0, 6).join(', ').replaceAll(DOS, ': ')}.`, 'No lo rodees con --no-verify, otra rama ni otro commit encima: la clave va en la historia y saldría igual.', `Corre esto y haz lo que dice en «al subir»: node ${cita(process.argv[1])} ${cita(visto(raiz).replaceAll(DOS, ': '))}`, 'El candado se quita solo cuando la clave sale de lo que falta subir, o cuando la persona dice que no lo es.', 'Si lees esto en Obsidian o en otra app: abre tu agente en esta carpeta, dile «guárdalo» y contesta lo que pregunte.'])
    if (leer(gancho) !== GANCHO) { mkdirSync(dirname(gancho), { recursive: true }); writeFileSync(gancho, GANCHO, { mode: 0o755 }) }
    return 'candado:    puesto. Hasta resolver lo de CLAVE, git no deja subirla desde aquí, tampoco en otra rama; lo demás sí sube. Se quita solo'
  } catch { return '' }
}
// La persona dijo que no es una clave, o que la deje. Se recuerda esa línea por su huella, sin copiarla; si la línea cambia, se vuelve a preguntar.
async function dejar(donde, pedidos) {
  const { dice, raiz } = await abrir(donde); if (dice) return [dice]
  if (!pedidos.length) return ['ERROR: falta el archivo: --dejar <carpeta> <archivo>. No cambié nada.']
  const gd = real(resolve(raiz, await texto(raiz, 'rev-parse', '--git-common-dir'))); await foto(donde)
  const nombre = (x) => x.en.replaceAll(DOS, ': ').replace(/\/$/, ''), van = new Set(), sin = []
  for (const p of pedidos) {
    const [, f, n] = p.match(CON_LINEAS), limpio = f.replaceAll('\\', '/').replace(/^\.\//, '').replace(/\/$/, ''), l = deLista(n)
    const suyas = HALLADAS.filter((x) => p === 'todas' || ([nombre(x), x.f].some((y) => mismo(y, limpio) || (x.nombre && plano(y).startsWith(plano(limpio) + '/'))) && (!l || l.includes(x.n)))); if (!suyas.length) sin.push(p); suyas.forEach((x) => van.add(x))
  }
  if (!van.size) return [`AVISO: no veo nada por resolver en ${sin.map(visto).join(', ')}. No cambié nada.`]
  const notas = new Set([...van].map((x) => `# dejada: ${huella(x.archivo ? `archivo ${x.f}` : x.nombre ? `nombre ${x.nombre}` : `línea ${x.l}`)}`)), quedan = HALLADAS.filter((x) => !van.has(x))
  // «Girasol» es una flor: si ya no hay otro sitio donde preguntarlo, no se vuelve a preguntar por esa palabra.
  for (const v of DUDAS) if ([...van].some((x) => x.duda && x.v?.includes(v)) && !quedan.some((x) => x.v?.includes(v))) notas.add(`# no es: ${v}`)
  const p = join(gd, RESERVA), habia = leer(p)
  try { appendFileSync(p, `${habia && !habia.endsWith('\n') ? '\n' : ''}${[...notas].join('\n')}\n`, { mode: 0o600 }) } catch (e) { return [`ERROR: no pude anotarlo en .git (${e.code}). No cambié nada: corre este comando otra vez con permiso.`] }
  contesto = true
  return [`Listo: no vuelvo a preguntar por ${[...new Set([...van].map(nombre))].slice(0, 6).join(', ')}, salvo que esa línea cambie.${sin.length ? ` En ${sin.map(visto).join(', ')} no vi nada por resolver.` : ''}`, 'Así quedó todo. Para guardar y subir, sigue lo que dice aquí:', '', ...await foto(donde)]
}

// --- Repos con algo pendiente ---------------------------------------------------------------
async function todos(raices) {
  const conf = lineas(leer(join(CASA, '.config', 'sync', 'roots'))).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')), avisos = []
  const elegidas = raices.length ? raices : conf, repos = new Set(), saltar = /^(node_modules|\.venv|\.worktrees|\.orca-worktree-trash|\.Trash|Library|AppData)$/
  const buscar = (d, hondo) => {
    let hijos; try { hijos = readdirSync(d, { withFileTypes: true }) } catch (e) { if (!hondo) avisos.push(e.code === 'ENOENT' ? `AVISO: no existe ${d}` : `AVISO: no pude leer ${d}; falta el permiso de disco`); return }
    if (hijos.some((h) => h.name === '.git' && h.isDirectory())) repos.add(real(d))
    if (hondo < 5) for (const h of hijos) if (h.isDirectory() && h.name !== '.git' && !saltar.test(h.name)) buscar(join(d, h.name), hondo + 1)
  }
  const nube = [process.env.OneDrive, process.env.OneDriveCommercial].filter(Boolean).flatMap((d) => [join(d, 'Documents', 'GitHub'), join(d, 'Documentos', 'GitHub')])
  const donde = elegidas.length ? elegidas : ['~/dev', '~/Documents/GitHub', '~/Projects', '~/proyectos', '~/code', '~/Developer', '~/repos', '~/source/repos', ...new Set(nube)].filter((d) => existsSync(ampliar(d)))
  for (const r of donde) buscar(resolve(ampliar(r)), 0)
  if (!elegidas.length) for (const b of bovedas()) if (existsSync(join(b, '.git'))) repos.add(real(b))   // la bóveda, no lo que haya dentro
  const o = await porTandas([...repos].sort(), async (r) => {
    if (!(await git(r, 'status', '--porcelain', '-uno')).ok) return `- ${visto(r)} | NO LO PUDE LEER (otro dueño, permisos o carpeta dañada): puede tener cambios sin guardar`
    const { remotos, remoto } = await elegirRemoto(r), suyos = cuentan(remoto, await aDonde(r, remotos, remoto)), mesas = await mesasDe(r), vivas = [], sueltos = new Set(); let archivos = 0, cabeza = ''
    for (const l of lineas(await texto(r, 'worktree', 'list', '--porcelain'))) {
      if (l.startsWith('HEAD ')) cabeza = l.slice(5)
      if (l === 'detached' && !/^0+$/.test(cabeza)) vivas.push(cabeza)
      if (!l.startsWith('worktree ') || !existsSync(l.slice(9))) continue
      const p = await porGuardar(l.slice(9), await nombres(l.slice(9), 'status', '--porcelain', '-z', '-unormal', '--no-renames'), mesas); archivos += p.n; p.sueltos.forEach((x) => sueltos.add(x))
    }
    const base = await texto(r, 'symbolic-ref', '-q', `refs/remotes/${remoto}/HEAD`) || `refs/remotes/${remoto}/main`
    for (const l of lineas(await texto(r, 'for-each-ref', 'refs/heads', '--format=%(refname)%09%(upstream:track)'))) { const [ref, rastro] = l.split('\t'); if (rastro !== '[gone]' || !await yaEsta(r, ref, base)) vivas.push(ref) }
    const apartados = lineas(await texto(r, 'stash', 'list')).length
    const contar = async (...mas) => remoto && vivas.length ? Number(await texto(r, 'rev-list', '--count', '--no-merges', ...vivas, '--not', ...mas, ...suyos, '--')) : 0
    let commits = await contar()
    // Un clon de una sola rama no sabe qué otras hay en el servidor: solo en ese caso, y si parece faltar algo, se le pregunta.
    if (commits && !/\*/.test(await texto(r, 'config', '--get-all', `remote.${remoto}.fetch`))) commits = await contar(...await borradas(r, remoto, await correr('git', ['ls-remote', remoto, 'refs/heads/*'], { cwd: r, env: await conRed(r), espera: 10000 })))
    return archivos || commits || apartados || sueltos.size || !remoto ? `- ${visto(r)}${visto(r) === r ? '' : ' (el nombre lleva una clave: pídele que lo cambie)'} | ${archivos} archivos sin guardar | ${remoto ? `${commits} commits sin subir` : 'SIN SERVIDOR'}${apartados ? ` | ${apartados} cambios apartados` : ''}${sueltos.size ? ` | carpetas de resultados sin guardar: ${[...sueltos].slice(0, 4).map(visto).join(', ')}` : ''}` : { limpio: visto(r) }
  })
  const con = o.filter((x) => typeof x === 'string'), limpios = o.filter((x) => x.limpio).map((x) => x.limpio)
  return [...avisos, ...(donde.length || repos.size ? [] : ['AVISO: no encontré ninguna de las carpetas habituales. Pregunta dónde guarda sus proyectos y pásame esa carpeta.']), `${repos.size} repos en ${[...donde, ...(elegidas.length ? [] : ['tus bóvedas de Obsidian'])].join(', ')}; ${con.length} con algo pendiente (sin hacer fetch):`, ...con, ...(limpios.length ? [`al día (${limpios.length}): ${limpios.join(', ')}`] : [])]
}

// La foto tapa la clave también en el nombre de la carpeta del proyecto: con «•••» en la orden, se busca cuál es.
const suCarpeta = (d) => { if (!d.includes('•••') || existsSync(d)) return d; const de = suCarpeta(dirname(d)); let h = []; try { h = readdirSync(de).filter((x) => tapaParte(x) === basename(d)) } catch { /* no está */ } return h.length === 1 ? join(de, h[0]) : d }
// «<carpeta> --dejar <archivo>» vale igual que «--dejar <carpeta> <archivo>»: un agente lo escribió así, y la orden se perdía en silencio.
const dados = process.argv.slice(2), cual = dados.findIndex((x) => /^--(claves|sacar|dejar|todos|cerebros)$/.test(x)), [orden, ...resto] = cual < 0 ? dados : [dados[cual], ...dados.filter((_, i) => i !== cual)]
if (resto[0] && /^--(claves|sacar|dejar)$/.test(orden ?? '')) resto[0] = suCarpeta(resolve(ampliar(resto[0])))
const salida = /^--/.test(orden ?? '') && cual < 0 ? [`ERROR: no conozco «${orden}». Son: --claves, --sacar, --dejar, --todos y --cerebros. No cambié nada.`] : orden === '--claves' ? await claves(resto[0]) : orden === '--sacar' ? await sacar(resto[0], resto.slice(1)) : orden === '--dejar' ? await dejar(resto[0], resto.slice(1)) : orden === '--todos' ? await todos(resto)
  : orden === '--cerebros' ? (bovedas().map((b) => `- ${visto(b)}`).concat(bovedas().length ? [] : ['No encontré bóvedas de Obsidian.'])) : await foto(orden)
console.log(salida.join('\n').replaceAll(DOS, ': '))
process.exitCode = /^(ERROR|AVISO|Mira esto|NO REVISÉ)/.test(salida[0]) || salida.some((l) => /^AVISO: +(no pude leer|traer lo nuevo)|\[NO SE PUEDE LEER\]|AVISO: git no pudo leer|\| NO LO PUDE LEER/.test(l)) ? 1 : 0
