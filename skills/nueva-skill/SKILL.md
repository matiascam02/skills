---
name: nueva-skill
description: 'Convierte en una skill algo que la persona acaba de hacer con el agente y va a repetir, con los pasos que funcionaron y lo aprendido en el camino, y la prueba una vez con ella. Úsala con /nueva-skill, «conviértelo en skill», «esto lo voy a repetir», «guarda esto como skill» o «haz una skill para esto».'
---

# Nueva skill

La persona acaba de hacer algo contigo y lo quiere repetir sin volver a
explicarlo. Tu trabajo es escribir el manual que tú mismo leerías la próxima vez.

## 1. Entiende qué se repite

De la conversación, saca:
- **qué se logra** (el resultado, no los clics);
- **cuándo se usa**: las frases con que la persona lo pediría;
- **los pasos que funcionaron**, en orden, y los que fallaron con su corrección. Si crees que
  falta uno, proponlo; no lo agregues por tu cuenta;
- **qué cambia cada vez** (un archivo, una fecha, un cliente) y qué es siempre igual;
- **qué nunca se hace sin permiso**: pagar, enviar, publicar, borrar.

Si falta algo de eso, pregunta en una sola tanda, con opciones concretas.

## 2. Escríbela

- Nombre corto en minúsculas con guiones (`facturas-del-mes`). Elígelo tú y dilo al final; si no
  le gusta, se cambia.
- Carpeta: Claude Code lee `~/.claude/skills/<nombre>/SKILL.md` y Codex
  `~/.agents/skills/<nombre>/SKILL.md`. Si la persona usa los dos, guárdala en
  `~/.agents/skills/<nombre>/` y enlázala desde `~/.claude/skills/` (en Windows, copia
  la carpeta en los dos sitios).
- Encabezado, con la descripción en una sola línea y entre comillas:

  ```markdown
  ---
  name: <nombre>
  description: 'Qué hace en una frase. Úsala con «<frases con que la piden>».'
  ---
  ```

  La descripción es lo único que el agente lee para decidir si la usa: que diga
  qué hace y cuándo, con las palabras de la persona.
- Cuerpo: los pasos como instrucciones directas, lo que cambia cada vez como
  "pregunta X si no lo dijo", los errores conocidos con su solución y una sección
  de qué nunca hacer sin permiso. Corto: lo que no ayuda a hacer la tarea, sobra.
- Nada de contraseñas, claves ni datos privados dentro de la skill. Si la tarea
  necesita una clave, la skill dice dónde está guardada, no cuál es.
- Si hay un paso mecánico que se repite igual (renombrar archivos, armar un
  reporte), puede ir como script junto al SKILL.md. Si hay gente en Mac y en Windows,
  escríbelo en Node o Python, no en bash.

## 3. Pruébala

Prueba en una sesión nueva, sobre una copia de los archivos y sin enviar, publicar, pagar ni
borrar nada: pide la tarea con las palabras de la persona y comprueba que el agente encuentra y
sigue la skill. Si no puedes abrirla tú, dile a la persona qué escribir en un chat nuevo. Corrige
lo que se trabe y dile qué cambiaste.

## Al final

Dile el nombre, cómo llamarla (`/<nombre>` en Claude Code, `$<nombre>` en Codex), dónde quedó
guardada y si solo funciona desde una carpeta. Recuérdale que la puede mejorar diciendo
"actualiza la skill <nombre>" cuando algo cambie.
