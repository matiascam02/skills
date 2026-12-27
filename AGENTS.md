# Para el agente que cambie este repo

Este repo es público y lo usa gente que no es técnica, en Mac y en Windows, con Claude Code o
con Codex.

- Nada de nombres de clientes, empresas ni rutas personales. Revisa el diff antes de subir.
- Las skills no dependen unas de otras: `guardar` y `sync` llevan el mismo paso 1 y el mismo
  `scripts/estado.mjs`. Si cambias uno, copia el cambio en el otro.
- Los scripts van en Node, sin dependencias y sin bash. Los comandos de una skill, uno por
  llamada, sin `&&`, `$()` ni `~` donde los corra PowerShell.
- No cambies el nombre de una skill: la copia vieja se queda instalada en cada equipo.
- Antes de subir: `bash pruebas/probar.sh` (Mac o Linux, unos 40 segundos) y una línea en
  `CHANGELOG.md`.
- Las claves, tarjetas y cuentas que salen en `pruebas/` son inventadas: `estado.mjs` las marca y no
  hay que sacarlas: si agregas una, corre `estado.mjs --dejar <este repo> <archivo de pruebas>` para que
  el candado la deje subir. Nunca pongas ahí una de verdad.
- `estado.mjs` escribe fuera de `.git` solo con `--sacar`. Lo que deja en `.git` lo quita él mismo.
