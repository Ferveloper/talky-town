# TalkyTown

[![CI](https://github.com/Ferveloper/talky-town/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/Ferveloper/talky-town/actions/workflows/ci.yml)
[![CodeQL](https://github.com/Ferveloper/talky-town/actions/workflows/codeql.yml/badge.svg?branch=develop)](https://github.com/Ferveloper/talky-town/actions/workflows/codeql.yml)

**Demo pública:** <https://vnic-devenger.taild97742.ts.net> (pide usuario y contraseña, ver [Usuario demo](#usuario-demo))

TalkyTown es una aplicación web para que niños de 5 a 12 años practiquen inglés conversando con personajes animados. Es un Trabajo de Fin de Máster.

![Conversación con un personaje: progreso de la misión, corrección, voz y puntos ganados](docs/screenshots/desktop-04-conversation-correction-voice.png)

## Contenido

- **El proyecto:** [Descripción general](#descripción-general) · [Objetivos](#objetivos-del-proyecto) · [Público](#público-objetivo) · [Funcionalidades](#funcionalidades-principales)
- **Cómo está hecho:** [Stack](#stack-tecnológico) · [Arquitectura](#arquitectura) · [Estructura](#estructura-del-proyecto) · [Datos](#modelo-de-datos) · [IA](#uso-de-ia) · [Proveedores](#proveedores-soportados) · [Seguridad infantil](#seguridad-infantil) · [Gamificación](#gamificación)
- **Ponerlo en marcha:** [Instalación](#instalación) · [Variables](#variables-de-entorno) · [Ejecución local](#ejecución-local) · [Docker](#ejecución-con-docker) · [Testing](#testing) · [Despliegue](#despliegue)
- **Verlo:** [Usuario demo](#usuario-demo) · [Capturas](#capturas) · [Vídeo](#vídeo-demo)
- **Balance:** [Limitaciones](#limitaciones-conocidas) · [Roadmap](#roadmap-futuro) · [Documentación](#documentación) · [Licencia](#licencia)

## Descripción general

Un adulto entra en la aplicación y crea un perfil para el niño con un alias, su edad y su nivel. El niño elige una misión, por ejemplo pedir un helado, o una conversación libre. Escribe o dicta en inglés, y un personaje le responde, le corrige con amabilidad y le propone el siguiente paso. Al practicar gana puntos, insignias y días de racha. El adulto consulta después qué ha practicado y qué errores se repiten.

Funciona completa **sin claves de IA ni coste**, gracias a un proveedor simulado llamado Mock. También puede conectarse a un modelo real, en la nube o en el propio equipo.

## Objetivos del proyecto

- Practicar inglés conversando, en un entorno donde equivocarse no tiene castigo.
- Tratar la seguridad infantil como parte de la arquitectura, no como una frase en el prompt.
- Poder cambiar de proveedor de IA sin tocar la lógica de la conversación.
- Usar puntos e insignias para motivar, con reglas que decide el servidor y no la IA.
- Entregar un producto acotado, probado, desplegado y fácil de evaluar.

El alcance completo está en [product-scope.md](docs/product-scope.md).

## Público objetivo

| Quién                                  | Qué hace en TalkyTown                                                      |
| -------------------------------------- | -------------------------------------------------------------------------- |
| Niños de 5 a 12 años, hispanohablantes | Practican inglés. El lenguaje se adapta a tres franjas: 5–7, 8–10 y 11–12. |
| Adultos responsables                   | Crean los perfiles, revisan el progreso y configuran la IA y la voz.       |
| Evaluador del TFM                      | Prueba el recorrido completo en la demo o en su equipo.                    |

## Funcionalidades principales

- **Perfiles infantiles** con alias, edad, nivel de inglés y personaje: Luna o Max.
- **Cuatro misiones guiadas**, según la edad, con tres objetivos, pistas y barra de progreso.
- **Conversación libre** con el personaje.
- **Correcciones amables**: muestran la frase corregida y, si la hay, una explicación breve.
- **Voz opcional**: dictado con revisión del texto antes de enviarlo y lectura en voz alta de las respuestas. Siempre se puede escribir y leer.
- **Recompensas**: puntos de experiencia (XP), niveles, siete insignias y racha de días.
- **Resumen de cada sesión** con objetivos, palabras practicadas e insignias.
- **Panel del adulto**: resumen semanal, errores frecuentes, palabras y sesiones. La conversación no se muestra hasta que el adulto la abre.
- **Configuración de IA**: guardar, probar y activar un proveedor desde la interfaz.

La interfaz está en español y la práctica, en inglés. El recorrido por pantallas está en [ux-flow.md](docs/ux-flow.md).

## Stack tecnológico

| Capa       | Tecnología                                                                                     |
| ---------- | ---------------------------------------------------------------------------------------------- |
| Monorepo   | pnpm workspaces y Turborepo, sobre Node.js 24                                                  |
| Lenguaje   | TypeScript 5 en modo estricto                                                                  |
| Web        | Next.js 16 y React 19                                                                          |
| Interfaz   | Tailwind CSS 3, componentes al estilo de shadcn/ui e iconos Lucide                             |
| Animación  | Transiciones y `@keyframes` de CSS, sin librería. Respeta la opción de reducir movimiento.     |
| API        | NestJS 12, con documentación Swagger                                                           |
| Datos      | PostgreSQL 16 y Prisma 7                                                                       |
| IA         | Adaptador propio para API compatibles con OpenAI y validación con Zod 4. Sin SDK de proveedor. |
| Voz        | Web Speech API del navegador y, opcional, un servicio en Python 3.12 (FastAPI) con Kokoro      |
| Pruebas    | Vitest 5, Supertest, Testing Library, Playwright, axe y pytest                                 |
| Calidad    | ESLint, Prettier, GitHub Actions, CodeQL y Dependabot                                          |
| Despliegue | Docker Compose y Tailscale Funnel                                                              |

## Arquitectura

```mermaid
flowchart LR
    nav["Navegador"] -->|"mismo origen, cookie HttpOnly"| web["Web<br/>Next.js + BFF"]
    web -->|"HTTP + JWT"| api["API<br/>NestJS"]
    api --> db[("PostgreSQL")]
    api --> mock["Mock<br/>dentro de la API"]
    api -.->|opcional| ia["Modelo real<br/>nube o local"]
    api -.->|opcional| voz["Servicio de voz<br/>Python"]
```

El navegador solo habla con la web. Esta tiene una capa de servidor, o BFF (_backend for frontend_), que guarda la sesión en una cookie y reenvía las peticiones a la API. Las reglas de negocio están en la API: permisos, seguridad, misiones, recompensas y elección del proveedor.

[architecture.md](docs/architecture.md) detalla los componentes, el recorrido de un mensaje paso a paso y el despliegue. Las decisiones están en los [ADR](docs/architecture/adr/README.md) (registros de decisiones de arquitectura).

## Estructura del proyecto

```txt
apps/
  web/           Aplicación Next.js y BFF
  api/           API NestJS, esquema Prisma, migraciones y datos de demo
  speech/        Servicio de voz opcional en Python
packages/
  shared/        Tipos, contratos y catálogo de misiones
  ai-core/       Interfaz de proveedores, Mock, adaptador y prompt
config/          Destinos de IA permitidos
deploy/demo/     Docker Compose y scripts de la demo
docs/            Documentación técnica
```

Todos los scripts y el detalle por carpetas están en [project-structure.md](docs/development/project-structure.md).

## Modelo de datos

```mermaid
erDiagram
    User ||--o{ ChildProfile : "tiene"
    User |o--o{ AiProviderConfig : "configura"
    Avatar |o--o{ ChildProfile : "acompaña"
    ChildProfile ||--o{ ConversationSession : "practica"
    Mission |o--o{ ConversationSession : "guía"
    ConversationSession ||--o{ ConversationTurn : "contiene"
    ChildProfile ||--o{ XpEvent : "gana"
    ChildProfile ||--o{ ChildBadge : "consigue"
    Badge ||--o{ ChildBadge : "define"
    ChildProfile ||--o{ VocabularyItem : "usa"
    ChildProfile |o--o{ SafetyEvent : "puede generar"
```

`User` es siempre un adulto. `XpEvent` es el registro que manda sobre los puntos: los totales se pueden reconstruir a partir de él. `SafetyEvent` registra un incidente sin el texto original. Las reglas y restricciones están en [domain-model.md](docs/architecture/domain-model.md).

## Uso de IA

La IA redacta la respuesta del personaje y, si procede, una corrección. No decide puntos, insignias, avance de las misiones ni qué se guarda.

En cada mensaje:

1. La API revisa el texto del niño. Si no es adecuado, el modelo no llega a recibirlo.
2. Construye un prompt según la edad, el nivel, el personaje y la misión, con un historial ya filtrado.
3. El modelo debe devolver un JSON con un formato exacto. Si no lo cumple, el resultado es un error controlado, nunca un texto sin validar.
4. La API revisa los textos generados.
5. Solo entonces guarda el turno y calcula las recompensas.

Más detalle en [prompts.md](docs/prompts.md).

## Proveedores soportados

| Tipo                      | Para qué sirve                                        | Necesita                           |
| ------------------------- | ----------------------------------------------------- | ---------------------------------- |
| `mock`                    | Demo, pruebas y evaluación                            | Nada                               |
| `local-openai-compatible` | Un modelo en tu equipo: Ollama, LM Studio o llama.cpp | El servidor en marcha              |
| `openai-compatible-cloud` | Un servicio en la nube con la API Chat Completions    | Una clave y autorizar su dirección |

- Los datos de demo dejan activo el Mock. El adulto puede elegir otro en **Adultos → Configurar IA**. Las claves solo se leen de variables de entorno.
- Cada conversación conserva hasta el final el proveedor y el modelo con los que empezó.
- Si un proveedor real falla, el niño ve un aviso y puede reintentar. **Nunca se sustituye por el Mock a escondidas.**
- Solo se permiten los destinos de [`config/ai-runtime-policy.json`](config/ai-runtime-policy.json). De fábrica acepta servidores locales y ninguno en la nube.

Más detalle en [ai-providers.md](docs/ai-providers.md).

## Seguridad infantil

- **Pocos datos.** Se usan alias. El personaje nunca pide datos personales. El niño puede decir su nombre de pila al presentarse, pero se bloquean apellidos, dirección, teléfono, colegio y ubicación.
- **Doble revisión.** Se comprueba lo que escribe el niño y lo que genera la IA, con reglas en español e inglés.
- **Respuestas de apoyo.** Un tema inadecuado se redirige con amabilidad. Si el niño cuenta que lo está pasando mal, recibe un mensaje de apoyo en español.
- **Sin rastro del texto bloqueado.** No se guarda ni da puntos.
- **Voz con control.** La aplicación no guarda audio. El dictado funciona en el propio dispositivo, salvo que un adulto elija el servicio del navegador, que puede enviar el audio fuera.

Son reglas de detección para una demo educativa, no una certificación: pueden fallar, no avisan a la familia y no hay supervisión humana. La política completa está en [safety.md](docs/safety.md).

## Gamificación

- **XP:** se gana al practicar y al completar misiones. Equivocarse no resta.
- **Nivel:** sube con los XP. Es independiente del nivel de inglés, que elige el adulto.
- **Racha:** días seguidos de práctica, en hora de Madrid.
- **Insignias:** siete, por hechos concretos como el primer mensaje, una misión completada o tres días seguidos.

Todo se calcula en el servidor, y repetir una petición no duplica puntos. Las cantidades y reglas exactas están en [gamification.md](docs/gamification.md).

## Instalación

Necesitas **Git**, **Node.js 24**, **pnpm 9** (`npm install -g pnpm@9`) y **Docker** con Docker Compose. Los comandos son para una terminal bash; en Windows usa Git Bash o WSL y clona en una carpeta de ruta corta, como `C:\dev`, porque las rutas muy largas hacen fallar la instalación.

```bash
git clone https://github.com/Ferveloper/talky-town.git
cd talky-town
pnpm install
```

La instalación también genera el cliente de Prisma y debe terminar sin errores. Ahora crea el fichero de configuración y escribe en él una clave de sesión aleatoria:

```bash
cp .env.example .env
node -e "const fs=require('fs');fs.writeFileSync('.env',fs.readFileSync('.env','utf8').replace(/^JWT_SECRET=.*$/m,'JWT_SECRET='+require('crypto').randomBytes(32).toString('hex')))"
```

Estos dos comandos no muestran nada. Para comprobarlos, abre `.env`: la línea `JWT_SECRET=` ya tiene valor.

## Variables de entorno

Para probar la aplicación basta con `JWT_SECRET`, que acabas de generar. El resto ya tiene un valor válido o es opcional:

| Variable                                     | Para qué sirve                                                      | Valor inicial           |
| -------------------------------------------- | ------------------------------------------------------------------- | ----------------------- |
| `JWT_SECRET`                                 | Firma las sesiones. **Obligatoria**, de 32 caracteres o más.        | Vacía                   |
| `DATABASE_URL`, `POSTGRES_PORT`              | Conexión con PostgreSQL. Si cambias el puerto, cámbialo en las dos. | Puerto 15432            |
| `WEB_APP_ORIGIN`                             | Dirección exacta de la web en el navegador                          | `http://localhost:3000` |
| `DEMO_AUTH_MODE`                             | `open` entra sin contraseña; `password` la exige                    | `open`                  |
| `AI_CLOUD_API_KEY`, `AI_LOCAL_API_KEY`       | Claves de los proveedores reales                                    | Opcionales              |
| `SPEECH_SERVICE_URL`, `SPEECH_SERVICE_TOKEN` | Servicio de voz                                                     | Opcionales              |

La lista completa está en [`.env.example`](.env.example). El fichero `.env` no se sube al repositorio.

## Ejecución local

**1. Arranca la base de datos.** El comando termina cuando PostgreSQL está listo.

```bash
docker compose up -d --wait postgres
```

Si Docker avisa de que el puerto no está disponible, elige otro y cámbialo en `POSTGRES_PORT` y en `DATABASE_URL`, dentro de `.env`.

**2. Crea las tablas y carga los datos de demo.** `db:seed` acaba con `TalkyTown demo seed complete.` y `db:verify` muestra un resumen en JSON con dos perfiles y cuatro misiones.

```bash
pnpm db:migrate
pnpm db:seed
pnpm db:verify
```

**3. Arranca la web y la API.** Deja la terminal abierta; se para con `Ctrl+C`.

```bash
pnpm dev
```

| Dirección                            | Qué debes ver                                    |
| ------------------------------------ | ------------------------------------------------ |
| <http://localhost:3000>              | La portada de TalkyTown                          |
| <http://localhost:3001/docs>         | La documentación Swagger de la API               |
| <http://localhost:3001/health/ready> | La confirmación de que la API llega a PostgreSQL |

Usa `localhost`, no `127.0.0.1`: la web rechaza peticiones de un origen distinto al configurado.

**4. Prueba el recorrido principal:**

1. En la portada pulsa **Entrar** y después **Entrar en la demo**. No pide contraseña.
2. Crea un perfil con un alias inventado y 8 años. También puedes usar los de ejemplo, Sofia y Leo.
3. Abre la misión **Animal Adventure** y envía, uno a uno, `dog`, `I likes dogs` y `cat`.
4. La misión avanza a 33 %, 67 % y 100 %. El segundo mensaje recibe la corrección «I like dogs». Al final, el perfil nuevo tiene 45 XP y cuatro insignias.
5. Entra en **Adultos** y abre el perfil para ver el resumen semanal y el error detectado.

Si algo no arranca, consulta [local-development.md](docs/setup/local-development.md). La voz del servidor es opcional y se explica en [phase9-enhanced-voices.md](docs/setup/phase9-enhanced-voices.md). Sin ella se usan las voces instaladas en el navegador.

## Ejecución con Docker

Esta opción levanta todo en contenedores, como la demo pública: PostgreSQL, API, web y voz. Exige contraseña y tarda más, porque construye las imágenes y descarga unos 120 MB de voces. Para una primera prueba es más sencilla la [ejecución local](#ejecución-local).

Necesita una terminal bash con Docker, el comando `docker-compose` (con guion, versión 1.29 o posterior), `git`, `curl`, `openssl`, Node.js y `uv` o Python 3. Reserva unos 4 GB de memoria y 12 GB de disco para la primera construcción; después, `docker builder prune -a` recupera la mitad. Desde la raíz del repositorio clonado:

```bash
cd deploy/demo
./init-env.sh http://127.0.0.1:3100
./set-password.sh
TALKYTOWN_DEMO_DIR="$(git rev-parse --show-toplevel)" ./deploy.sh develop
```

1. `init-env.sh` crea `deploy/demo/.env` con secretos aleatorios.
2. `set-password.sh` pide la contraseña que tú elijas, de 12 caracteres o más, y guarda solo su hash.
3. `deploy.sh` construye, aplica las migraciones y arranca. Al terminar muestra `Deployed commit` y `Local URL`.

`TALKYTOWN_DEMO_DIR` indica que se use esta copia del repositorio. `deploy.sh` la cambia a la última versión de `develop` y se niega a seguir si tienes cambios sin confirmar. Para volver a tu rama, usa `git switch develop`.

Abre <http://127.0.0.1:3100> y entra con el correo de `DEMO_USER_EMAIL`, que está en `deploy/demo/.env`, y tu contraseña. `./down.sh` lo detiene y `./down.sh --purge` borra también los datos. Hay más opciones en el [README del stack](deploy/demo/README.md).

## Testing

| Comando                                            | Qué comprueba                                                         | Necesita                 |
| -------------------------------------------------- | --------------------------------------------------------------------- | ------------------------ |
| `pnpm test`                                        | Reglas, API y componentes web                                         | Solo la instalación      |
| `pnpm test:coverage`                               | Lo mismo, con umbrales de cobertura                                   | Solo la instalación      |
| `pnpm test:db`                                     | Restricciones y transacciones de la base de datos                     | Una base de datos aparte |
| `pnpm e2e`                                         | Recorridos en Chromium, en cinco tamaños de pantalla, y accesibilidad | Una base de datos aparte |
| `pnpm lint`, `pnpm typecheck`, `pnpm format:check` | Estilo y tipos                                                        | Solo la instalación      |

Las pruebas automáticas nunca llaman a una IA real. El 24 de diciembre de 2026, tras actualizar a Node.js 24, pasaban en GitHub Actions 1264 pruebas unitarias, HTTP y de componentes, 176 de base de datos y 121 de navegador, con 4 omitidas ([pull request 47](https://github.com/Ferveloper/talky-town/pull/47/checks)).

`pnpm test:db` borra los perfiles de la base de datos que usa. Para conservar los tuyos, crea otra y úsala solo en esa terminal:

```bash
docker compose exec -T postgres createdb -U talkytown talkytown_test
export DATABASE_URL='postgresql://talkytown:talkytown@localhost:15432/talkytown_test?schema=public'
pnpm db:migrate
pnpm db:seed
pnpm test:db
unset DATABASE_URL
```

La estrategia está en [testing-strategy.md](docs/development/testing-strategy.md), y la preparación de `pnpm e2e`, en la [guía de la web](docs/setup/phase8-frontend-walkthrough.md).

## Despliegue

La demo está en **<https://vnic-devenger.taild97742.ts.net>**. Funciona en un único servidor con Docker Compose, y Tailscale Funnel le da la dirección pública con HTTPS. Solo la web es accesible desde fuera.

Usa únicamente el proveedor Mock y la voz Kokoro, que se ejecuta en el mismo servidor, así que no necesita claves de IA. Cómo se despliega, actualiza y recupera está en [deployment.md](docs/deployment.md).

## Usuario demo

La demo pública pide un correo y una contraseña. **El autor los entrega al evaluador en privado y no están en este repositorio.** Sin ellos solo se ven la portada, la guía de uso seguro y la pantalla de acceso. Se admiten cinco intentos de acceso por minuto.

Si no los tienes, usa la [ejecución local](#ejecución-local): entra sin contraseña y ofrece las mismas funciones. Solo la voz del servidor se instala aparte.

La cuenta es compartida: todos los que entran ven los mismos perfiles ficticios. Usa alias, nunca nombres reales.

## Capturas

![Inicio del niño con su personaje, nivel, racha y misión recomendada](docs/screenshots/desktop-02-child-home.png)

![Panel del adulto](docs/screenshots/desktop-06-parent-dashboard.png)

Todas las pantallas, en ordenador y móvil, con alias ficticios:

| Pantalla                       | Ordenador                                                            | Móvil                                                               |
| ------------------------------ | -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Acceso                         | [ver](docs/screenshots/desktop-01-login.png)                         | [ver](docs/screenshots/mobile-01-login.png)                         |
| Inicio del niño                | [ver](docs/screenshots/desktop-02-child-home.png)                    | [ver](docs/screenshots/mobile-02-child-home.png)                    |
| Elección de misión             | [ver](docs/screenshots/desktop-03-mission-picker.png)                | [ver](docs/screenshots/mobile-03-mission-picker.png)                |
| Conversación, corrección y voz | [ver](docs/screenshots/desktop-04-conversation-correction-voice.png) | [ver](docs/screenshots/mobile-04-conversation-correction-voice.png) |
| Recompensas                    | [ver](docs/screenshots/desktop-05-rewards.png)                       | [ver](docs/screenshots/mobile-05-rewards.png)                       |
| Panel del adulto               | [ver](docs/screenshots/desktop-06-parent-dashboard.png)              | [ver](docs/screenshots/mobile-06-parent-dashboard.png)              |
| Progreso de un perfil          | [ver](docs/screenshots/desktop-07-parent-profile-progress.png)       | [ver](docs/screenshots/mobile-07-parent-profile-progress.png)       |
| Proveedores de IA              | [ver](docs/screenshots/desktop-08-ai-providers.png)                  | [ver](docs/screenshots/mobile-08-ai-providers.png)                  |

## Vídeo demo

![Fragmento del vídeo: el niño escribe «I likes dogs» y recibe una corrección amable](docs/screenshots/walkthrough.gif)

El vídeo completo dura 2 minutos y 16 segundos y tiene narración en español, subtítulos y música. Se adjunta a la release `v1.0-tfm`, en la [página de releases](https://github.com/Ferveloper/talky-town/releases).

Música: «Daily Beetle», de Kevin MacLeod ([incompetech.com](https://incompetech.com)), con licencia [Creative Commons Atribución 4.0](https://creativecommons.org/licenses/by/4.0/). Narración: voz sintética de Microsoft (`es-ES-XimenaNeural`).

## Limitaciones conocidas

**De la demo**

- Usa el Mock, que responde con textos fijos. Sirve para ver las misiones y las recompensas, no una conversación abierta.
- Todos los visitantes comparten un adulto. No hay registro ni cuentas separadas.
- Hay un solo servidor, sin alta disponibilidad ni copias de seguridad de los datos.

**Técnicas**

- Cerrar sesión borra la cookie, pero no anula el token ya emitido, que caduca en un máximo de dos horas.
- Los límites de peticiones se guardan en memoria, así que solo valen para una instancia de la API.
- El dictado depende del navegador, y el reconocimiento de voz falla más con niños pequeños que con adultos, según los [estudios consultados](docs/research/realtime-voice.md).
- Las misiones y la seguridad usan listas y reglas finitas: una respuesta válida puede no avanzar, una frase inofensiva puede bloquearse y una inadecuada puede pasar.

**Sin medir**

- Los proveedores reales se han probado poco. Hay una sola prueba manual completa, con un modelo local (Qwen3-4B): tardó entre 14 y 22 segundos por respuesta y no corrigió «I likes dogs». No hay ninguna registrada con un servicio de pago en la nube.
- No se ha probado con niños: no se conoce su efecto en el aprendizaje ni cuánto acierta el dictado con ellos.
- No hay pruebas de carga, ni en Firefox, Safari o dispositivos táctiles reales, ni una revisión manual con lector de pantalla.

## Roadmap futuro

1. **Voz en tiempo real.** Está estudiada en el [ADR 0023](docs/architecture/adr/0023-realtime-voice.md), en estado _Proposed_: no hay nada implementado.
2. **Cuentas por adulto**, con consentimiento parental.
3. **Más misiones y más idiomas.**
4. **Proveedores reales en la demo.**

## Documentación

El [índice de documentación](docs/README.md) reúne todos los documentos técnicos, en su mayoría en inglés. Para evaluar el proyecto, lo más útil es:

- [Arquitectura](docs/architecture.md) y [decisiones (ADR)](docs/architecture/adr/README.md)
- [Proveedores de IA](docs/ai-providers.md) y [prompts](docs/prompts.md)
- [Seguridad infantil](docs/safety.md) y [gamificación](docs/gamification.md)
- [Pruebas](docs/development/testing-strategy.md) y [despliegue](docs/deployment.md)
- [Historia por fases](docs/development/phase-history.md), con los informes de cada una

## Licencia

[MIT](LICENSE).
