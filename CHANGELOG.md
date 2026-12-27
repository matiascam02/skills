# Cambios

Para tener la última versión, corre otra vez el comando de instalar del README.

## 2.0 — 27.12.2026

- `guardar` y `sync` anotan primero en tu cerebro lo que se decidió y lo que sigue, también
  desde la carpeta de un proyecto y aunque no haya git.
- Sirven con GitHub, GitLab, Bitbucket, Azure DevOps, Gitea, Forgejo y servidores propios.
- Guardan primero tus notas y no se quedan esperando una respuesta: lo que no depende de ella ya
  queda guardado, y la pregunta va al final.
- Si subir puede poner la web en línea, dejan una copia aparte y te preguntan. En un repositorio
  público, o si no pueden comprobar que es privado, no suben nada sin tu sí.
- Buscan claves, tarjetas y cuentas en las notas y archivos de texto que se van a subir, sin
  escribir nunca el valor. Si hay una, preguntan y, con tu sí, la pasan a un archivo que no se sube,
  sin perderla. La quitan de todo lo que faltaba subir: versiones anteriores, otras notas donde estaba
  la misma, títulos y nombres de archivo, carpeta o rama. Los enlaces a lo que cambia de nombre siguen
  funcionando, y un programa queda leyéndola de ese archivo.
  No las encuentran todas y no miran dentro de un Word, un Excel ni un PDF: dicen cuáles son.
- Mientras esa pregunta espera, un candado en la carpeta del proyecto (`.git/hooks/pre-push`) no deja
  subir la clave desde tu computadora. Lo demás sí sube, y se quita solo al resolverla. Si dices que
  no es una clave, lo recuerdan y no vuelven a preguntar.
- Si una nota tiene dos versiones (por ejemplo, la del celular y la de la computadora), se quedan con
  lo de las dos y te preguntan cuál vale. Si al juntarlas se pierde algo, lo dicen.
- Al terminar dicen qué quedó solo en tu computadora. «Todo guardado» es que no falta nada
  de lo que va en la copia.
- Solo necesitan Node y Git, igual en Mac, Windows y Linux. En Windows falta la primera prueba en
  un equipo real.
- `sync` avisa cuando no pudo leer el servidor y qué archivos se perderían al quitar una
  carpeta de trabajo.
- `semana` busca lo que nadie anotó y hace tres preguntas como máximo.

## 1.0 — 08.11.2026

- Primera versión: `guardar`, `semana`, `sync` y `nueva-skill`.
