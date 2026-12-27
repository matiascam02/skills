// Internet de mentira para probar.sh: solo contesta lo que dice esta lista.
const GIT = { 'content-type': 'application/x-git-upload-pack-advertisement' }
const RED = {
  'https://github.com/o/abierto.git/info/refs?service=git-upload-pack': [200, GIT],
  'https://github.com/o/r.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/cf.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/wf.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/cp.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/dentro.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/ag.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/da.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/vuelta.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/copia.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/v10.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/k1.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e1.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e2.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e8.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e15.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e18.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e19.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e20.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e21.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e22.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/e23.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m1.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m2.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m3.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m4.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m5.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m6.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m7.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m8.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/m9.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/ajeno.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/mio.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/f3.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/revi.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/llama.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/s3.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/mono.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/muestra.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/porvenir.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/web.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/pagina.git/info/refs?service=git-upload-pack': [401],
  'https://bitbucket.org/eq/sola.git/info/refs?service=git-upload-pack': [401],
  'https://github.com/o/bloqueado.git/info/refs?service=git-upload-pack': [403],   // el filtro de una oficina, no GitHub
  'https://dev.azure.com/org/proy/_git/repo/info/refs?service=git-upload-pack': [203, { 'content-type': 'text/html' }],
  'https://codeberg.org/u/p.git/info/refs?service=git-upload-pack': [200, { 'content-type': 'text/html' }],   // la página de un proxy, no git
  'https://git.empresa.example/eq/p.git/info/refs?service=git-receive-pack': [401, { 'www-authenticate': 'Basic realm="Gitea"' }],
  'https://codigo.empresa.example/eq/p.git/info/refs?service=git-receive-pack': [401, { 'www-authenticate': 'Basic realm="GitLab"' }],
}
globalThis.fetch = async (url) => {
  const r = RED[url] ?? (/^https:\/\/github\.com\/o\/(rh|fu|bo|od)\d+\.git\/info\/refs\?service=git-upload-pack$/.test(url) ? [401] : null)          // privados
  if (!r) throw new TypeError('sin red')
  return new Response('', { status: r[0], headers: r[1] ?? {} })
}
