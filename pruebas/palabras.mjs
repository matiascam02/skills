// Qué líneas parecen llevar una contraseña y cuáles no. Todas las claves son inventadas. Lo corre probar.sh.
import { readFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
const texto = readFileSync(process.argv[2], 'utf8'), de = (a, b) => texto.slice(texto.indexOf(a), texto.indexOf(b, texto.indexOf(a)))
const { enTexto, porNombre } = new Function('basename', 'dirname', 'extname', 'join', 'mirar', de('const DE_MUESTRA = ', '\n') + '\n' + de('const luhn = ', '// git no enseña por dentro') + '\nreturn { enTexto, porNombre }')(basename, dirname, extname, join, () => null)
const P = 'Perro2024', G = 'SolecitoAzul', H = '8f3a9c2b7d6e' + '5f4a1b0c'

// Deben salir. Lo que va entre ‹ › es la clave: no puede aparecer en lo que se escribe.
const SALEN = {
  'nota.md': [
    `Correo ventas@tienda.example usuario admin pass ‹${P}›`, 'clave del wifi → ‹48213›', `Contraseña de la oficina → ‹${P}›`, `clave:: ‹${P}›`,
    `Contraseña: ‹${P}›`, `contraseña:‹${P}›`, `Contraseña : ‹${P}›`, `**Contraseña**: \`‹${P}›\``, `*Contraseña:* ‹${P}›`, `_Contraseña:_ ‹${P}›`, `__Contraseña:__ ‹${P}›`, `==Contraseña:== ‹${P}›`, `<b>Contraseña:</b> ‹${P}›`,
    `Contraseña — ‹${P}›`, `Contraseña → ‹${P}›`, `pass → ‹${P}›`, `Contraseña: “‹${P}›”`, `Contraseña: «‹${P}›»`, `Contraseña: (‹${P}›)`, `Contraseña: [‹${P}›]`, 'Contraseña: ‹PERRO_2024›', 'Clave: ‹ADMIN_2024›', 'Contraseña: ‹ventas2024key›',
    `La contraseña del wifi ‹${P}›`, `clave wifi ‹${P}›`, `Contraseña temporal ‹${P}›`, `usuario ana, clave ‹${P}›`, `Cambié la contraseña, ahora es ‹${P}›`, `Contraseña de la cuenta de administrador del portal de SUNAT: ‹${P}›`, `Contraseña de Ana (Gmail) = ‹${P}›`, 'La contraseña es ‹SolDeVerano›!',
    `Usuario y contraseña: ana / ‹${P}›`, `Usuario/contraseña: admin / ‹${P}›`, `Usuario y clave: ventas - ‹${P}›`, `Credenciales: admin / ‹${P}›`, `Contraseñas: Netflix ‹${P}›, Gmail ‹Gato2025›`, `Wifi: CasaAzul / ‹${P}›`, `Acceso: ana / ‹${P}›`, 'Contraseña anterior: ‹Perro2023› / nueva: ‹Perro2024›',
    `Contraseña: ‹${G}›`, `Contraseña: ‹${G}› (cambiar en enero)`, `Contraseña: ‹${G}›, usuario: ana`, 'password: ‹monkeys›', 'password: ‹YourHome2024›!', 'Contraseña: ‹482193›', 'PIN: ‹4821›', 'PIN ‹4821›', 'Mi NIP es ‹4821›', 'Passcode: ‹482193›', 'Código de acceso: ‹482193›',
    `API key: ‹${H}›`, `La API key es ‹${H}›`, `Llave de API: ‹${H}›`, 'contraseña de aplicación de Gmail: ‹abcd efgh ijkl mnop›', `| Netflix | ana@x.com | contraseña | ‹${P}› |`, `| Contraseña wifi | \`‹${P}›\` |`, `curl -u ana:‹${P}› https://api.x.com`,
    'Clave de internet: ‹482193›, DNI 45871236', 'Clave: ‹482193›. Cambiarla en enero', 'La clave es ‹482193›, no la compartas', 'Clave del wifi: ‹12345678›, red CasaAzul', 'PIN ‹4821›\nPIN ‹5933›',
    `Cambié la contraseña a ‹${P}›`, `Cambié la clave a ‹${P}›`, `La contraseña quedó ‹${P}›`, `contraseña de Instagram ‹${P}›`, `Contraseña hosting ‹${P}›`, `Contraseña (wifi) ‹${P}›`, `contraseña de Ana ‹${P}›`,
    `**Contraseña:**\n‹${P}›`, `**Clave del wifi:**\n\n‹${P}›`, `- **Contraseña:**\n  - ‹${P}›`, `## Contraseña\n‹${P}›`, `### Clave del wifi\n\n‹${P}›`, `Contraseña:\n\x60\x60\x60\n‹${P}›\n\x60\x60\x60`,
    'Contraseña: ‹Luna(2024)x›', 'Clave: ‹Ma(r)2025›', `**Contraseña de Gmail**\n‹${P}›`, `**Contraseña**\n‹${P}›`, '**BCP**\nCuenta:\n‹19111111111111›\nCCI:\n‹00211111111111111111›', 'CLABE interbancaria:\n‹012111111111111111›', `La contraseña de Instagram ‹${P}›, usuario ana`, `contraseña del correo ‹${P}› (cambiarla)`,
    `| Nombre | Usuario | Clave |\n|---|---|---|\n| Ana | ana1 | ‹${P}› |`, `| Clave | Servicio |\n|---|---|\n| ‹${P}› | Netflix |`, '-----BEGIN RSA PRIVATE KEY-----\nMIIabc', 'llave: -----BEGIN PRIVATE KEY----- MIIEvQIBADANBgkqhkiG9w0BAQEFAASC',
    'CLABE: ‹012111111111111111›', 'CBU: ‹2851111111111111111111›', '| Banco | CCI |\n|---|---|\n| BCP | ‹00211111111111111111› |', '| Banco | Cuenta |\n|---|---|\n| BCP | ‹19111111111111› |',
    `Clave del wifi:\n‹${P}›`, `Clave del wifi:\n\n- ‹${P}›`, `| Servicio | Usuario | Contraseña |\n|---|---|---|\n| Netflix | ana@x.com | ‹${P}› |\n| Wifi | casa | ‹solecito99› |`],
  'accesos.csv': [`servicio;usuario;clave\nLuz;eva;"‹Gato;2025x›"`, `servicio,usuario,contraseña\nNetflix,ana,‹${P}›`, `servicio;clave\nNetflix;‹${P}›`],
  'index.html': [`<p><strong>Clave:</strong> ‹${P}›</p>`, `<td>Contraseña</td><td>‹${P}›</td>`],
  'docker-compose.yml': [`  DB_PASS: ‹${P}›`, `  SMTP_PASS: ‹${P}›`, `  MYSQL_PWD: ‹${P}›`, `  DB_PWD=‹${P}›`, `  POSTGRES_PASSWORD: ‹${P}›`],
  'deploy.sh': [`export DB_PASS=‹${P}›`, `# clave = ‹${P}›`],
  'wp-config.php': [`define('DB_PASSWORD', '‹${P}›');`, `define( "DB_PASS", "‹${P}›" );`],
  'db.js': [`const db = connect({ host: 'db.x.com', password: '‹girasolazul›', database: 'ventas' })`, `const smtpPass = '‹${P}›'`, `const dbPass = "‹${P}›"`, `// clave admin ‹${P}›`, `/* pass: ‹${P}› */`, `headers: { Authorization: 'Bearer ‹9f8e7d6c5b4a39281706f5e4›' }`, `headers: { 'x-api-key': '‹${H}›' }`],
  'tipos.py': [`token: str = "‹${P}›"`, `password: Optional[str] = "‹${P}›"`, `clave: str | None = '‹${P}›'`, `clave: Final = "‹${P}›"`],
  'tipos.ts': [`const token: string = "‹${P}›"`, `  private readonly apiKey: string = '‹${P}›';`, `  password?: string = "‹${P}›"`, `let clave: string | undefined = "‹${P}›"`],
  'condicion.js': [`const password = enLinea ? "‹${P}›" : "nada"`, `const token = process.env.NODE_ENV === 'production' ? "‹${P}›" : ""`, `const apiKey = (a && b) ? '‹${P}›' : 'otro'`],
  'tipos.kt': [`val password: String = "‹${P}›"`], 'tipos.go': [`password := "‹${P}›"`], 'tipos.rs': [`let password: &str = "‹${P}›";`, `const PASSWORD: &'static str = "‹${P}›";`], 'tipos.cs': [`public string Password { get; set; } = "‹${P}›";`],
  'ajustes.py': [`password = os.getenv("P", "‹${P}›")`, `X = os.environ.get('ADMIN_PASSWORD', '‹${P}›')`],
  'server.js': [`const clave = process.env.X || '‹${P}›'`, `const CORRECTA = process.env.ADMIN_PASSWORD || '‹${P}›'`, `if (req.body.clave === (process.env.ADMIN_PASSWORD || '‹${P}›')) {`, `mysql.createConnection('localhost', 'root', process.env["DB_PASSWORD"] ?? '‹${P}›')`],
  'app.js': [`if (clave === '‹${P}›') {`, `if (password === "‹${P}›") entrar()`, `if (clave !== '‹${P}›') return`, `const password = process.env.PASSWORD || '‹${P}›'`, `password: process.env.DB_PASS ?? '‹${P}›',`, "const clave = '‹girasol›'", "const contrasenaCorrecta = '‹girasol›'", "const correctPassword = '‹girasol›'", "const claveAdmin = '‹girasol›'", "const PASSWORD_ADMIN = '‹girasol›'"],
  'pagina.html': [`<script>if (password == '‹${P}›') entrar()</script>`],
  'ajustes.yml': ['secret_key: ‹girasolazul›'],
  'app.py': [`if password == "‹${P}›":`, `os.environ["DB_PASSWORD"] = "‹${P}›"`, `clave = os.getenv("DB_PASSWORD", "‹${P}›")`, `password = "‹${P}›"`, "login('ana', password='‹solecito›')", "EMAIL_HOST_PASSWORD = '‹abcd efgh ijkl mnop›'", "DATABASES = {'default': {'PASSWORD': '‹solecito›', 'HOST': 'x'}}"],
  'config.json': ['{"host":"db.x.com","password":"‹SolDeVerano!›","database":"ventas"}', `  "password": "‹${P}›",`]
}
// Deben callar: notas de reuniones, plantillas, textos de botones, versiones y código normal.
const CALLAN = {
  'nota.md': ['insert con clave reservada → 23505', 'con la misma clave mientras renderiza → `409`', 'replay con la misma clave tras el 201 → 200', 'bloquea otra clave y un run sobre el mismo caso → 40901;', 'Consistencia-Pass `galeria.ts:1851-1868`, revisor :1703', 'hay que pasar pass `modelo/imagen/v2.6` al llamar', '**18 pasos PASS** caso2026b: Caja no cuenta', 'Otra vez PASS feriados1prueba:14casos finales', '## Cambiar la contraseña del correo\n\n![](img/paso-1.png)\n\nLuego Ajustes.', '## Cambio de contraseña\n![[error-2.png]]', '### Cambio de contraseña\nResuelto', '- [ ] Restablecer la contraseña en Office365', 'Restablecer la contraseña de Office365',
    'La contraseña de la impresora HP2050 la tiene Ana', 'La contraseña de la impresora HP2050', 'Ana no recuerda la contraseña de su iPhone15', 'Poner contraseña al Excel Costos2026', 'Pedir a Luis la contraseña del archivo planilla2026', '**Cambiar la contraseña**\nMartes',
    '| Clave | Nombre |\n|---|---|\n| 41123 | Colador |', '| Clave | Concepto | Importe |\n|---|---|---|\n| 84111506 | Servicio | 1200 |', 'La llave es el archivo que empieza con -----BEGIN RSA PRIVATE KEY-----, la tiene Luis.', 'Busca `-----BEGIN PRIVATE KEY-----` en el archivo', 'Cuenta:\nPendiente', 'Cuenta:\n12 de enero',
    '- Socios clave: proveedores', '- Actividades clave: producción', '- Recursos clave: personal', '- Métrica clave: 1200 pedidos al mes', '- Proveedor clave: Alicorp', '- La clave: constancia', '- Claves del éxito: constancia', '- Palabras clave: cocina, hogar', 'Palabra clave: cuchara2024', '- Fecha clave: 15/01/2027',
    'Decisión clave: contratar', 'Hito clave: 3000 unidades antes de mayo.', 'Próximo paso clave: seguimiento', 'Producto clave: cuchara', 'La clave es que el cliente entienda el precio.', '- Gestor de contraseñas: Bitwarden', '- Gestor de contraseñas: 1Password', '- Contraseña: pendiente', 'Contraseña: opcional (mínimo 8 letras)', 'La contraseña es obligatoria', 'Contraseña incorrecta: intenta otra vez',
    'Ana preguntó si la contraseña del portal la cambia sistemas o la cambia cada uno.', 'Presupuesto: 45 000 soles. Finanzas dio el visto bueno el 12/03/2026.', 'Costo por token: 0.0025 centavos. Límite de tokens: 128000.', 'Pon tu clave en `.env`: `OPENAI_API_KEY=tu-clave`.', 'clave: {{clave}}', 'Contraseña: ______', 'Contraseña: <% tp.system.prompt("Contraseña") %>', 'PIN: ____', 'password: $DB_PASSWORD', 'token: process.env.TOKEN',
    'Le di acceso: https://ejemplo.com/a1b2c3d4/guia', 'Página privada (Ana le da acceso): <https://ejemplo.com/9abcd8efgh7>', 'API con credenciales por [cuenta](https://docs.ejemplo.com/v2/auth-6-es)', 'Wifi: WPA2, 802.11ac', 'Un pin de 12 mm y otro de 8 mm', 'First pass: 1024', '| Campo | Tipo |\n|---|---|\n| password | string |', '| Palabra clave | Valor |\n|---|---|\n| cocina | 1200 |', 'Lo más importante es la clave:\nescuchar al cliente',
    '| Clave | Producto | Precio |\n|---|---|---|\n| 41123 | Colador | 19.90 |', '| Persona | Contraseña |\n|---|---|\n| Ana | Enviada |\n| Luis | Vencida |', '| Cuenta | Saldo |\n|---|---|\n| Caja | 1200 |', 'Métrica clave: 1200, sube', 'Contraseña de 8 a 12 letras', 'Contraseña para entrar en ejemplo2024.com', '## Puntos clave\nproveedores2027', 'Cambiar la contraseña antes del 15ene2027', 'clave de producto 41123A', '| `APP_E2E_PASSWORD` | password fixture user `first_e2e_gated` |',
    'Clave de la reunión:\nproveedores', '| Clave | Valor |\n|---|---|\n| cocina2024 | 12 |', 'Contraseña: https://ejemplo.com/cambiar'],
  'package.json': ['    "jsonwebtoken": "^9.0.2",', '    "@azure/keyvault-secrets": "^4.8.0",', '    "password-validator": "~5.3.0",'],
  'precios.csv': ['clave,producto,precio\n41123,Colador,19.90'],
  'estilo.css': ['.pw .cap{font-size:12px;font-weight:600}', '.pass::before{content:none;top:12px}', 'input[type="password"]:where(:not([data-tono])) {'],
  'comparar.js': ['if (paso.pass === "tienda-pedidos") {', 'typeof fila.pass === "boolean"', 'if (password === password2) {', "if (token === 'string') {", 'if (clave === otra.clave) return', 'const token = process.env.TOKEN ?? leer()'],
  'requirements.txt': ['tiktoken==0.7.0', 'tokenizers==0.19.1', 'python-dotenv==1.0.1'],
  'src/i18n/es.json': ['  "password": "Contraseña",', '  "showPassword": "Mostrar",', '  "changePassword": "Cambiar",', '  "forgotPassword": "¿Olvidaste tu contraseña?"', '  "password": "Escríbela"'],
  'Login.jsx': ["const [password, setPassword] = useState('')", "const token = localStorage.getItem('token')", '<input type="password" name="password" placeholder="Contraseña" value={password} autoComplete="current-password" />', 'onLogin({ email, password })', "pin: 'madera'", 'accessToken: string;', 'password: form.password,', '<Boton showPassword="Mostrar" />'],
  'config.yml': ['  accessTokenLifetime: 3600', '  password_min_length: 8', '  ACCESS_TOKEN_EXPIRE_MINUTES: 11520', '  secretName: tls-ejemplo2', '  password_hash: sha256', '  password: ${DB_PASSWORD}', '  image: postgres:16', '  password_file: ./clave-2024.txt'],
  'sin-condicion.js': ['const pass = nota > 8 ? "strong" : "weak"', 'const password = visible ? "text" : "password"', "const token = hay ? 'activo' : 'vencido'", "const tipo = campo.type === 'password' ? 'text' : 'password'"],
  'con-tipos.ts': ['type T = { password: string }', 'const password: string = pedirClave()', 'password: z.string().min(8)', 'let clave: string = ""'],
  'contar.py': ['password: str', 'def entra(password: str = None):', 'API_KEY = os.environ["OPENAI_API_KEY"]', 'MAX_TOKENS = 4096', 'def entrar(user, password=None, token: str = ""):', '    token = token or os.getenv("TOKEN")', 'enc = tiktoken.encoding_for_model(modelo)'],
  'tests/entrar.test.ts': ["const token = '00000000-0000-4000-8000-000000000001'", "password: 'clave-de-mentira',", "headers: { Authorization: 'Bearer sesion-de-prueba-numero-0001' }", "secret: 'test-secret-2024'"],
  'pnpm-lock.yaml': ['  jsonwebtoken@9.0.2: {integrity: sha512-PRp66vJ865SSqOlgqS8hujT5U4AOgMfhrwYIuIhfKaoSCZcirrmASQr8CX7cUg}']
}
const NOMBRES = { salen: [`Contraseña del wifi de la oficina ‹${P}›.md`, `Contraseña del correo de la tienda ‹${P}›.txt`, `Contraseña de la computadora de mamá ‹${P}›.txt`, `Clave del wifi de la oficina ‹${P}›.jpg`, `Contraseña-del-wifi-de-la-oficina-‹${P}›.md`, `Estado de cuenta (clave ‹${P}›).pdf`, 'Banco clave ‹4821›/enero.pdf', `Wifi clave ‹${P}›.png`, `Estado de cuenta_clave_‹${P}›.md`, 'wifi-clave-‹Gato2025›.md', `password_‹${P}›.zip`, 'Tarjeta ‹4111 1111 1111 1111› pin ‹4821›.md', 'Cuenta BCP ‹193-0000000-0-00› clave ‹482193›.md', 'Contrato (clave ‹Zorro2024›) y anexo (clave ‹Lobo2025›).md', 'Contraseña ‹admin2024›.md', 'clave ‹Sol2024›.pdf', 'Contraseñas.md', 'Mis accesos.xlsx', 'Credenciales del banco.docx'], callan: ['Palabras clave.md', 'Puntos clave 2026.pdf', 'Credenciales de la agencia 2026.pdf', 'Accesorios de cocina.xlsx', 'passwordReset.ts', 'palabras-clave-cocina2027.md', 'puntos-clave-2026.md', 'token-refresh-v2.ts', 'Reunión 2026-12-01.md'] }

let mal = 0, n = 0
const dice = (que, f, l) => { mal++; console.log(`FALLA ${que}: ${f}: ${l.replace(/\n/g, '⏎').slice(0, 110)}`) }
const revisa = (f, l, sale) => {
  const secretos = [...l.matchAll(/‹(.*?)›/g)].map((m) => m[1]), limpia = l.replace(/[‹›]/g, ''), r = sale(limpia).join('\n'); n++
  if (!r) return dice('debía salir', f, l)
  for (const s of secretos) if (r.includes(s) || (s.match(/[\p{L}\d]{4,}/gu) ?? []).some((x) => r.includes(x))) dice('escribe la clave', f, l)
}
for (const [f, ls] of Object.entries(SALEN)) for (const l of ls) revisa(f, l, (x) => enTexto(x, f))
for (const [f, ls] of Object.entries(CALLAN)) for (const l of ls) { n++; const r = enTexto(l, f); if (r.length) dice(`debía callar y dice «${r[0].replace(/^.*?: /, '')}»`, f, l) }
for (const x of NOMBRES.salen) revisa('nombre', x, (y) => porNombre([y]))
for (const x of NOMBRES.callan) { n++; if (porNombre([x]).length) dice('debía callar', 'nombre', x) }
console.log(mal ? `${mal} fallas en ${n} líneas` : `palabras: ${n}`)
process.exitCode = mal ? 1 : 0
