---
name: semana
description: 'Revisión semanal del cerebro de la persona (sus notas de Obsidian): busca lo que se decidió y nadie anotó, cierra las tareas que ya se cumplieron, junta lo repetido en su nota, archiva lo viejo sin borrar, arregla links rotos y deja lo que sigue. Úsala con /semana, «revisión semanal», «ordena mi cerebro» u «ordena la bóveda».'
---

# Semana

Una revisión de 10 a 20 minutos que deja el cerebro al día.

**Cuál.** La carpeta que diga la persona. Si no dice, esta carpeta si tiene `.obsidian/` o si
su `AGENTS.md` o `CLAUDE.md` dice que es el cerebro; si no, el que nombran tus instrucciones
globales; si no, pregunta. Lee primero sus reglas (`AGENTS.md` o `CLAUDE.md`): dicen dónde va
cada cosa y qué es confidencial, y mandan sobre esta skill.

Si no puedes leer la carpeta, para y dilo: la revisión no se hizo. No escribas que se hizo ni
cambies la fecha de la próxima.

## 1. Qué cambió

- Con git: trae primero lo nuevo del servidor (`git fetch` y, si no hay choque, `git merge`);
  después `git log --since="7 days ago" --name-only` y `git status`. Sin git: los `.md`
  modificados en los últimos 7 días.
- No toques `.obsidian/`: es la configuración de la app.

## 2. Lo que nadie anotó

Por cada proyecto que nombra el cerebro, búscalo en la ruta que diga la nota, junto al cerebro o
donde la persona guarda sus proyectos (no recorras todo el equipo) y mira si hubo trabajo esta
semana (`git -C <ruta> log --since="7 days ago" --format=%s`). Si lo hubo y el cerebro no dice en
qué quedó, compruébalo en el proyecto y anota una línea en su nota. El título de un commit no
prueba que algo esté en línea: si no se puede comprobar, escribe «sin comprobar». Si el proyecto
no está en este equipo, no anotes nada: dilo al final.

## 3. Tareas

- La lista de pendientes es la que use el cerebro (`Pendientes.md`, `Tareas.md`, `QUEUE.md`).
- Cierra solo la tarea que tiene prueba: un resultado, una fecha, un link. Sin prueba, queda
  abierta.
- En lo que espera a otra persona, escribe a quién y desde cuándo.
- Lo cerrado que valga la pena recordar pasa a la nota de su tema o al archivo.

## 4. Orden

- El mismo dato en dos notas: déjalo en la nota dueña y pon un link en la otra. Cambia solo la
  línea repetida o vieja, no la redacción, y no vacíes la nota que dice quién es quién. Si los dos
  datos chocan y no sabes cuál vale, no toques ninguno: va a las preguntas. No crees notas de
  resumen.
- Lo viejo o terminado va a la carpeta de archivo (`Archivo/`, `archive/` o la que use). Mover,
  nunca borrar.
- Arregla los links `[[...]]` que apuntan a notas movidas o renombradas.
- Si una nota tiene una contraseña, una tarjeta o una cuenta, dilo sin copiar el valor, pregunta si
  la quitas y no subas esa nota mientras tanto. Si ya estaba subida, dile que además la cambie.

## 5. Decisiones

Resuelve tú lo que tenga respuesta en las notas. De lo que solo la persona sabe, o de algo
importante o confidencial que habría que mover, pregunta lo que más cambia el resultado: tres
preguntas como máximo, contando la de la copia en internet, numeradas al final del mensaje y con
los datos que chocan. El resto queda como estaba y lo dices. Si una nota confidencial está entre
las de trabajo, nómbrala sin contar lo que dice.

## Al final

Si el cerebro tiene una nota de inicio o de mantenimiento, deja ahí la fecha de hoy y la de la
próxima revisión; si no, no crees archivos.

Guarda y sube los cambios con `guardar` si está instalada, sin pedir permiso para eso ni esperar las
respuestas: fuera queda solo lo que depende de ellas. Si no está instalada, ofrécelo. Después manda
un solo mensaje corto, sin repetir las tres líneas de `guardar`: qué cerraste, moviste y anotaste,
dónde quedó la copia, lo que toca la próxima semana (cinco puntos como máximo, con fecha cuando la
haya) y las preguntas.
