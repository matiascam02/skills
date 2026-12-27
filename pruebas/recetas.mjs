// Recetas que publican una web: ¿corren también al subir otra rama? true = sí, y entonces hay que preguntar antes de subir cualquier cosa.
// Saca la función del script, que no exporta nada, y la prueba con cada caso. Uso: node pruebas/recetas.mjs <estado.mjs>
import { readFileSync } from 'node:fs'
const texto = readFileSync(process.argv[2], 'utf8')
const { enOtraRama } = new Function(texto.slice(texto.indexOf('function bloque('), texto.indexOf('const PARECE_WEB')) + '; return { enOtraRama }')()
const casos = [
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n    tags: [\"*\"]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n    tags:\n      - \"*\"\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    tags: [\"*\"]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    tags: [\"v*\"]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches:\n      - main\n      - \"guardado-*\"\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches-ignore: [main]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n  push:\n    paths: [\"web/**\"]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n  # al subir\n  - push\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n\n  push:\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n  push: {}\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\n  push: { branches: [main] }\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on: { push: { branches: [main] } }\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on: workflow_dispatch # not on push\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on: push\njobs:\n  test:\n    if: github.ref == 'refs/heads/main'\n    steps:\n      - run: npm test\n  deploy:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on: push\njobs:\n  deploy:\n    steps:\n      - run: npx vercel deploy --prod\n      - if: github.ref == 'refs/heads/main'\n        run: echo avisa\n", true],
  [".github/workflows/deploy.yml", "on: push\n# antes: if: github.ref == 'refs/heads/main'\njobs:\n  deploy:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on: push\njobs:\n  deploy:\n    if: github.ref == 'refs/heads/main' || github.ref == 'refs/heads/dev'\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on: push\njobs:\n  deploy:\n    if: \"github.ref_name=='main'\"\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on: push\njobs:\n  deploy:\n    if: startsWith(github.ref, 'refs/tags/')\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches:\n      - \"**\"\n      - \"!main\"\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", true],
  [".github/workflows/deploy.yml", "on:\r\n  push:\r\n    branches: [main]\r\n\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "'on':\n  push:\n    branches: ['main']\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches:    # solo main\n      - main  # la principal\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n    push:\n        branches: [ main ]\n    workflow_dispatch:\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".github/workflows/deploy.yml", "on:\n  workflow_dispatch:\n  release:\n    types: [published]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false],
  [".gitlab-ci.yml", "pages:\n  script: x\n  rules:\n    - if: $CI_COMMIT_BRANCH == $CI_DEFAULT_BRANCH\n", false],
  [".gitlab-ci.yml", "pages:\n  script: x\n", true],
  [".gitlab-ci.yml", "pages:\n  script: x\n  only:\n    - main\n", false],
  [".gitlab-ci.yml", "pages:\n  script: x\n  only:\n    - branches\n", true],
  [".gitlab-ci.yml", "deploy:staging:\n  script: deploy.sh s\n  only: [main]\ndeploy:prod:\n  script: deploy.sh p\n", true],
  [".gitlab-ci.yml", "subir:\n  stage: deploy\n  script: rsync x\n  except:\n    - main\n", true],
  [".gitlab-ci.yml", ".solo:\n  only: [main]\npages:\n  extends: .solo\n  script: x\n", false],
  [".gitlab-ci.yml", "workflow:\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"main\"\ndeploy:\n  script: x\n", false],
  [".gitlab-ci.yml", "deploy:\n  script: x\n  rules:\n    - if: $CI_PIPELINE_SOURCE == \"push\"\n", true],
  [".gitlab-ci.yml", "default:\n  image: node\nstages: [build, deploy]\nbuild:\n  script: npm run build\n", false],
  ["bitbucket-pipelines.yml", "pipelines:\n  default:\n    - step:\n        script:\n          - ./deploy.sh\n", true],
  ["bitbucket-pipelines.yml", "pipelines:\n  branches:\n    main:\n      - step:\n          script:\n            - ./deploy.sh\n", false],
  ["bitbucket-pipelines.yml", "pipelines:\n  branches:\n    '**':\n      - step:\n          script:\n            - ./deploy.sh\n", true],
  ["bitbucket-pipelines.yml", "pipelines:\n  branches:\n    '*':\n      - step:\n          deployment: production\n", true],
  ["bitbucket-pipelines.yml", "definitions:\n  steps:\n    - step: &web\n        name: Deploy\n        script:\n          - ./deploy.sh\npipelines:\n  default:\n    - step: *web\n", true],
  ["bitbucket-pipelines.yml", "pipelines:\n    default:\n    - step:\n        deployment: production\n        script: [x]\n", true],
  ["azure-pipelines.yml", "steps:\n- script: deploy\n", true],
  ["azure-pipelines.yml", "trigger:\n- main\nsteps:\n- script: deploy\n", false],
  ["azure-pipelines.yml", "trigger: none\nsteps:\n- script: deploy\n", false],
  ["azure-pipelines.yml", "trigger:\n  branches:\n    include: ['*']\nsteps:\n- script: deploy\n", true],
  ["azure-pipelines.yml", "trigger:\n  branches:\n    include:\n    - '*'\nsteps:\n- script: deploy\n", true],
  ["azure-pipelines.yml", "trigger:\n  batch: true\nsteps:\n- script: deploy\n", true],
  ["azure-pipelines.yml", "trigger:\n  paths:\n    include:\n    - web\nsteps:\n- script: deploy\n", true],
  // el cuarto dato: ¿publica al abrir una revisión, sin fusionarla?
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false, true],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false, false],
  [".github/workflows/deploy.yml", "on:\n  pull_request:\n    branches: [main]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false, true],
  [".github/workflows/deploy.yml", "on: [workflow_dispatch, pull_request_target]\njobs:\n  d:\n    steps:\n      - run: npx vercel deploy --prod\n", false, true],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  d:\n    if: github.event_name == 'push'\n    steps:\n      - run: npx vercel deploy --prod\n", false, false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  d:\n    if: github.event_name != 'pull_request'\n    steps:\n      - run: npx vercel deploy --prod\n", false, false],
  [".github/workflows/deploy.yml", "on:\n  pull_request:\n    types: [closed]\njobs:\n  d:\n    if: github.event.pull_request.merged == true\n    steps:\n      - run: npx vercel deploy --prod\n", false, false],
  [".github/workflows/deploy.yml", "on:\n  push:\n    branches: [main]\n  pull_request:\njobs:\n  prueba:\n    steps:\n      - run: npm test\n  d:\n    if: github.ref == 'refs/heads/main'\n    steps:\n      - run: npx vercel deploy --prod\n", false, false],
  ["bitbucket-pipelines.yml", "pipelines:\n  pull-requests:\n    '**':\n      - step:\n          script:\n            - ./deploy.sh\n", false, true],
  ["azure-pipelines.yml", "trigger:\n- main\npr:\n- main\nsteps:\n- script: ./deploy.sh\n", false, true],
  ["azure-pipelines.yml", "trigger:\n- main\npr: none\nsteps:\n- script: ./deploy.sh\n", false, false],
  // GitLab: cada regla por su cuenta
  [".gitlab-ci.yml", "deploy:\n  script: ./deploy.sh\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"main\"\n      when: manual\n    - if: $CI_COMMIT_BRANCH\n", true, false],
  [".gitlab-ci.yml", "pages:\n  script: x\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"main\"\n      variables: { ENV: prod }\n    - when: always\n", true, false],
  [".gitlab-ci.yml", "pages:\n  script: x\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"main\"\n    - changes: [web/**]\n", true, false],
  [".gitlab-ci.yml", "pages:\n  script: x\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"main\"\n    - when: never\n", false, false],
  [".gitlab-ci.yml", "deploy:\n  script: ./deploy.sh\n  when: manual\n", false, false],
  [".gitlab-ci.yml", "deploy:\n  script: ./deploy.sh\n  rules:\n    - if: $CI_COMMIT_BRANCH == \"otra\"\n", true, false],
  // otras formas de publicar
  [".github/workflows/web.yml", "on: push\njobs:\n  web:\n    steps:\n      - run: aws s3 sync ./dist s3://mi-web --delete\n", true, false],
  [".github/workflows/web.yml", "on: push\njobs:\n  web:\n    steps:\n      - run: railway up --service web\n", true, false],
  [".github/workflows/web.yml", "on: push\njobs:\n  web:\n    steps:\n      - run: scp -r dist/* ana@mi-web.example:/var/www/html\n", true, false],
  [".github/workflows/web.yml", "on: push\njobs:\n  web:\n    steps:\n      - run: npx surge ./dist mi-web.surge.sh\n", true, false],
  [".github/workflows/web.yml", "on: push\njobs:\n  web:\n    steps:\n      - uses: cloudflare/pages-action@v1\n", true, false],
]
let mal = 0
for (const [f, t, real, enRevision] of casos) {
  const dice = enOtraRama(f, t, 'main')
  if (enRevision !== undefined && enOtraRama(f, t, 'main', true) !== enRevision) { mal++; console.log(`FALLA receta: en una revisión es ${enRevision}: ${f} ${JSON.stringify(t)}`) }
  if (dice === real) continue
  // Preguntar de más se tolera en este caso (dos ramas en la condición); publicar sin preguntar, nunca.
  if (dice && t.includes("|| github.ref == 'refs/heads/dev'")) continue
  mal++; console.log(`FALLA receta: dice ${dice}, es ${real}: ${f} ${JSON.stringify(t)}`)
}
if (!mal) console.log(`recetas: ${casos.length}`)
