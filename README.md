# Skills en español

Skills para Claude Code, Codex y otros agentes, escritas en español para gente que
usa la IA en su trabajo y no quiere pelearse con la parte técnica.

Una skill es un manual que tu agente guarda y abre solo cuando lo necesita. La
instalas una vez y desde ahí la llamas por su nombre.

## Las skills

| Skill | Qué hace |
|---|---|
| [`guardar`](skills/guardar/SKILL.md) | Cierra tu trabajo del día sin que toques nada técnico: anota en tu cerebro (tus notas de Obsidian) lo que se decidió y lo que sigue, guarda los cambios y los sube a tu copia en internet. |
| [`sync`](skills/sync/SKILL.md) | Lo mismo, para quien trabaja con varios agentes a la vez (por ejemplo con [Orca](https://github.com/stablyai/orca)): junta el trabajo de todas las carpetas, lo sube y las pone al día. |
| [`semana`](skills/semana/SKILL.md) | Revisión semanal de tu cerebro: busca lo que nadie anotó, cierra lo hecho, junta lo repetido, archiva sin borrar y te deja lo que sigue. |
| [`nueva-skill`](skills/nueva-skill/SKILL.md) | «Esto lo voy a repetir»: convierte lo que acabas de hacer en una skill tuya y la prueba contigo. |

`guardar` y `sync` sirven para tus notas y para cualquier proyecto, con GitHub, GitLab,
Bitbucket, Azure DevOps, Gitea, Forgejo u otro servidor de git. Sin git también anotan.

## Así se ve

Escribes `/guardar` y te responde algo así:

> **Anotado:** Ana aprobó el diseño de la carta y falta que mande las fotos (desde el
> 3 de marzo), en `negocios/panadería.md`.
> **Guardado:** la página de pedidos, con copia privada en tu GitHub. Dejé fuera `.env`
> porque tiene claves.
> **Sigue:** pedirle las fotos a Ana. La web todavía no está en línea: ¿la publico?

## Instalar

Necesitas [Node.js](https://nodejs.org) 22.20 o más nuevo y [Git](https://git-scm.com/downloads),
el programa que guarda las versiones de tus archivos; no tienes que aprender a usarlo.
Para la copia en internet, también una cuenta en GitHub, GitLab u otro servidor; sin ella,
anotan y guardan en tu computadora. En la Terminal (en Windows, PowerShell):

```bash
npx -y skills@latest add matiascam02/skills -g -y -a claude-code codex
```

Instala estas cuatro skills y nada más, para todos tus proyectos. Viven en esa computadora, no
en la app del teléfono. Después abre una sesión nueva de tu agente para que las vea.

**¿Ya las tenías?** El mismo comando las actualiza. O pégale esto a tu agente: «Actualiza mis
skills con `npx -y skills@latest add matiascam02/skills -g -y -a claude-code codex`».

- **Usarlas:** `/guardar` en Claude Code, `$guardar` en Codex. En Claude Code también basta
  con decir «guárdalo».
- **Solo una:** agrega `--skill guardar`.
- **Quitarlas:** `npx -y skills@latest remove guardar semana sync nueva-skill -g -y`. Si un proyecto
  quedó con el candado de una clave sin resolver, borra ahí `.git/hooks/pre-push` y `.git/candado`.
- **Si PowerShell dice que los scripts están deshabilitados:** escribe `npx.cmd` en lugar de
  `npx`.
- **Si tu agente pide permiso** para guardar, subir o escribir en tu cerebro, es normal.

## Reglas que siguen todas

- Nunca pagan, envían, publican ni borran nada sin tu OK.
- Las contraseñas, claves y números de tarjeta o de cuenta no se anotan, no se suben ni se
  escriben en el chat. `guardar` y `sync` los buscan en tus notas y archivos de texto antes de
  subir. Si hay una, te preguntan y, con tu sí, la pasan a un archivo que no se sube (`.env`), sin
  perderla. Mientras esperan tu respuesta, un candado en ese proyecto no deja subirla desde tu
  computadora; se quita solo. No las encuentran todas ni miran dentro de un Word, un Excel o un PDF:
  guarda tus contraseñas en un gestor, no en tus notas.
- La copia en internet se crea privada y en tu cuenta.
- Al terminar te cuentan, corto y en tu idioma, qué hicieron.

## Quién las hace

[Matías Cam](https://matiascam.com) · [@matiasecam](https://x.com/matiasecam) en X.
Son las que uso yo y las que les dejo a las personas que capacito. Si una te sirve,
dale una estrella; si algo no funciona,
[cuéntalo aquí](https://github.com/matiascam02/skills/issues). Qué cambió en cada versión:
[CHANGELOG.md](CHANGELOG.md).

Licencia [MIT](LICENSE): úsalas, cámbialas y compártelas.
