# umkc-chatbot

![verification suite](https://github.com/OumaCavin/umkc-chatbot/actions/workflows/verify.yml/badge.svg)

**UMKC Chatbot** - a doctor advice and appointment system built as three
subsystems: a chat service, appointment pages and an administrator
application.

> Authored by **Cavin Otieno** (`OumaCavin`) - <cavin.otieno012@gmail.com>
> Every diagram on this page is Mermaid. The same diagrams are also shipped as
> standalone `.mmd` files in [docs/architecture](docs/architecture).

## Table of contents

- [What the system does](#what-the-system-does)
- [System context](#system-context)
- [Container view](#container-view)
- [Repository layout](#repository-layout)
- [The three subsystems](#the-three-subsystems)
- [Configuration](#configuration)
- [Running the system](#running-the-system)
- [Public deployment](#public-deployment)
- [Verification](#verification)
- [Architecture diagram index](#architecture-diagram-index)
- [Known gaps](#known-gaps)
- [Licence](#licence)

## What the system does

A patient opens the appointment pages, picks one of the four faculty members
and sees the doctor's degree, specialisation and consultation fee. A guest
asks the chatbot a question in the browser; the chatbot forwards the text to
the IBM watsonx Assistant, which recognises the `Doctors`, `heart` and
`hospital` intents and answers. Without an assistant, the same questions are
answered from the workspace data that ships with the repository. The
interface offers the questions it can answer below the greeting, and it
answers by text or by voice. A conversation is written to the Firebase
Realtime Database when the message log is turned on, where an administrator
signs in on a phone to read the message stream.

## System context

```mermaid
flowchart LR
    Patient["Patient<br/>Picks a doctor and books an appointment"]
    Guest["Guest<br/>Asks the chatbot for medical advice"]
    Admin["Administrator<br/>Monitors the conversations"]

    System["UMKC Chatbot<br/>Doctor advice and appointment system"]

    Watson["IBM Watson Conversation Service<br/>Recognises the Doctors, heart and hospital intents"]
    Firebase["Firebase<br/>Authentication and Realtime Database"]
    MySQL[("MySQL chatbotdb<br/>Doctors and faculty")]
    Speech["Web Speech API<br/>Microphone input in the browser"]

    Patient --> System
    Guest --> System
    Admin --> System
    System <--> Watson
    System <--> Firebase
    System <--> MySQL
    Guest -.-> Speech
```

## Container view

```mermaid
flowchart TB
    subgraph Device["Mobile device"]
        AdminApp["Admin application<br/>Ionic 1, AngularJS and Cordova<br/>Admin/www"]
    end

    subgraph Browser["Web browser"]
        ChatUI["Chat interface<br/>Static assets from Chat Bot/public"]
        AppointmentUI["Appointment pages<br/>JSP pages from Appointment page/WebContent"]
    end

    subgraph NodeHost["Node.js server"]
        ChatBot["Chat Bot service<br/>Express and watson-developer-cloud<br/>Chat Bot/app.js"]
    end

    subgraph JvmHost["Application server"]
        Tomcat["Apache Tomcat<br/>JSP compilation and servlet container"]
    end

    subgraph Data["Data stores"]
        RTDB[("Firebase Realtime Database<br/>messages and users")]
        ChatDB[("MySQL chatbotdb<br/>doctor_table and appointment_table")]
    end

    AdminApp -->|Firebase SDK over HTTPS| RTDB
    ChatUI -->|POST /api/message| ChatBot
    ChatBot -->|Conversation API| Watson["IBM Watson Conversation Service"]
    ChatBot -->|stores every message| RTDB
    Tomcat -.->|serves| AppointmentUI
    AppointmentUI -->|JDBC| ChatDB
    ChatUI -.->|links to| AppointmentUI
```

## Repository layout

```mermaid
flowchart TB
    Root["umkc-chatbot"]
    Root --> Readme["README.md"]
    Root --> License["LICENSE<br/>GPL-3.0"]
    Root --> Env[".env.example"]
    Root --> Gitignore[".gitignore"]
    Root --> Scripts["scripts/verify.sh"]
    Root --> Docs["docs/architecture"]
    Root --> Admin["Admin<br/>Ionic and Cordova application"]
    Root --> Appointment["Appointment page<br/>Java and JSP"]
    Root --> Chat["Chat Bot<br/>Node.js and Express"]

    Admin --> AdminWww["Admin/www<br/>Application sources"]
    Admin --> AdminPlugins["Admin/plugins<br/>Cordova plugins"]
    Admin --> AdminPlatforms["Admin/platforms<br/>Committed platform builds"]

    Appointment --> WebContent["Appointment page/WebContent<br/>JSP pages"]
    Appointment --> Src["Appointment page/src<br/>MySQLConnection"]
    Appointment --> Db["Appointment page/db/schema.sql"]

    Chat --> Public["Chat Bot/public<br/>Chat interface"]
    Chat --> Training["Chat Bot/training<br/>Workspace definitions"]
    Chat --> Tests["Chat Bot/test<br/>Mocha and CasperJS"]

    Docs --> Mmd["Mermaid .mmd files"]
```

## The three subsystems

### Admin - Ionic 1 and Cordova administrator application

An AngularJS 1.5.8 single page application that ships as a Cordova hybrid for
Android and iOS. It signs an administrator in with Firebase Authentication
(`FirebaseController`) and then lists the chat messages that the Chat Bot
writes to the Realtime Database (`AdminHomeController`). A third state,
`SecureController`, uploads camera pictures to
`users/{uid}/images` through `cordova-plugin-camera`.

### Appointment page - Java, JSP and MySQL

An Eclipse dynamic web project (`com.pavan.chatbot`) that runs on Apache
Tomcat. `index.jsp` offers the doctor list, `appointment.jsp` reads the
doctor details from `doctor_table` and `DrLee.jsp`, `DrBeard.jsp`,
`DrHarn.jsp` and `DrMitchell.jsp` read the faculty records from
`appointment_table`. All database access goes through
`com.pavan.chatbot.Utility.MySQLConnection`.

### Chat Bot - Node.js, Express and IBM Watson

An Express server that serves the chat interface and exposes a single
`POST /api/message` endpoint. The browser side is split into four small
modules: `api.js` performs the request, `conversation.js` drives the chat
panel and writes each message to Firebase, `payload.js` renders the raw
request and response, and `common.js` holds the DOM helpers. The Watson
client is created lazily so that the server still boots when the service has
not been configured yet.

## Configuration

No credential is stored in the application code any more. Copy the template
and fill in the values:

```bash
cp .env.example .env
```

| Variable | Used by | Default | Purpose |
| --- | --- | --- | --- |
| `WATSONX_API_KEY` | Chat Bot | empty | API key of the watsonx Assistant instance |
| `WATSONX_ASSISTANT_ID` | Chat Bot | empty | Id of the assistant that answers the questions |
| `WATSONX_ENVIRONMENT_ID` | Chat Bot | `draft` | Environment of the assistant |
| `WATSONX_URL` | Chat Bot | `https://api.us-south.assistant.watson.cloud.ibm.com` | Endpoint of the watsonx runtime |
| `CHAT_LOCAL_ANSWERS` | Chat Bot | `1` | Answer from the workspace data when no assistant is configured |
| `CHAT_MAX_MESSAGE_LENGTH` | Chat Bot | `2000` | The length of a question that the endpoint accepts |
| `CHAT_RATE_LIMIT` | Chat Bot | `30` | The questions of one address within a minute |
| `WATSON_USERNAME` | Chat Bot | empty | IBM Watson service account name |
| `WATSON_PASSWORD` | Chat Bot | empty | IBM Watson service account password |
| `WATSON_WORKSPACE_ID` | Chat Bot | empty | Workspace that holds the doctor intents |
| `WATSON_URL` | Chat Bot | `https://api.watsonplatform.net/conversation/api` | Watson endpoint |
| `WATSON_VERSION_DATE` | Chat Bot | `2016-09-20` | Watson API version date |
| `PORT` | Chat Bot | `8080` | Port the Express server listens on |
| `DB_URL` | Appointment pages | `jdbc:mysql://localhost:8090/chatbotdb` | JDBC URL |
| `DB_USER` | Appointment pages | `root` | Database account |
| `DB_PASSWORD` | Appointment pages | empty | Database password |
| `DB_DRIVER` | Appointment pages | `com.mysql.jdbc.Driver` | JDBC driver class |

The Chat Bot reads `.env` from the repository root and from its own folder.
The appointment pages read their settings from the environment of the
application server, for example as system properties on the Tomcat command
line:

```bash
-DDB_URL=jdbc:mysql://127.0.0.1:3306/chatbotdb \
-DDB_USER=chatbot -DDB_PASSWORD=your-password \
-DDB_DRIVER=com.mysql.cj.jdbc.Driver
```

The Firebase *web* configuration is public by design, because it is delivered
to every browser that opens the page. It lives in two clearly marked files
that are replaced with your own Firebase project before deployment:

- `Chat Bot/public/js/config.js`
- `Admin/www/js/config.js`

The message log of the administrator application is off by default, so that
no question of a visitor leaves the deployment. The chat service writes a
question to the log only when `Chat Bot/public/js/config.js` holds the web
configuration of a Firebase project, and the page loads the script of that
project when the log is turned on. The administrator application reads the
log from its own project, so both applications have to point at the same
project before the administrator sees the questions.

### Answer sources of the chat service

The chat endpoint answers from the first source that is configured:

1. **watsonx Assistant v2.** The runtime that replaced the retired Watson
   Conversation Service. `WATSONX_API_KEY` and `WATSONX_ASSISTANT_ID` are
   enough; the client exchanges the key for an access token and keeps one
   session for the conversation.
2. **The retired Watson Conversation Service.** `WATSON_USERNAME`,
   `WATSON_PASSWORD` and `WATSON_WORKSPACE_ID` select the version 1
   service, which was retired on 26 May 2021.
3. **The workspace data of the repository.** `Chat Bot/lib/localAnswers.js`
   answers from `Chat Bot/training/hackathon.json`, the workspace that
   holds the intents and the answers of the project. Every such answer is
   marked as a local answer, so it is never confused with an answer of the
   assistant. `CHAT_LOCAL_ANSWERS=0` turns the local answers off.

To use the watsonx runtime, the instance and the assistant are set up in
IBM Cloud:

1. Create the service from the catalog. watsonx Assistant is now watsonx
   Orchestrate. The **Lite** plan is the free one. The region decides the
   endpoint of the runtime:

   | Region | `WATSONX_URL` |
   | --- | --- |
   | Dallas (us-south) | `https://api.us-south.assistant.watson.cloud.ibm.com` |
   | Washington DC (us-east) | `https://api.us-east.assistant.watson.cloud.ibm.com` |
   | Frankfurt (eu-de) | `https://api.eu-de.assistant.watson.cloud.ibm.com` |
   | London (eu-gb) | `https://api.eu-gb.assistant.watson.cloud.ibm.com` |
   | Sydney (au-syd) | `https://api.au-syd.assistant.watson.cloud.ibm.com` |
   | Tokyo (jp-tok) | `https://api.jp-tok.assistant.watson.cloud.ibm.com` |

2. In the instance, create an assistant and activate the dialog feature.
3. Import the workspace of the repository as a skill. The file
   `Chat Bot/training/hackathon.json` holds the intents, the entities and
   the dialog nodes of the project.
4. Create an API key of the instance under IAM, and read the id of the
   assistant from its settings.

The deployment then needs two values:

```bash
WATSONX_API_KEY=your-api-key
WATSONX_ASSISTANT_ID=your-assistant-id
```

### The endpoints of the chat service

| Method | Path | Answer |
| --- | --- | --- |
| `POST` | `/api/message` | The answer to the question of `input.text` |
| `GET` | `/api/health` | The state of the service and the source that answers the questions |
| `GET` | `/api/suggestions` | The questions that the assistant can answer |

The endpoint of a question answers with a document:

```json
{
  "output": { "text": ["The answer of the assistant"] },
  "context": { "session_id": "the session of the conversation" }
}
```

The status of the answer tells what happened:

| Status | Meaning |
| --- | --- |
| `200` | The question was answered |
| `400` | The question was not a text |
| `413` | The question was longer than `CHAT_MAX_MESSAGE_LENGTH` |
| `429` | The address asked more questions than `CHAT_RATE_LIMIT` within a minute |
| `502` | The assistant returned an error |
| `503` | No assistant is configured and the local answers are off |
| `504` | The service did not answer in time |

The limits are checked before a call of an assistant is made, so a question
that is too long and a client that asks too often never use up a call of the
assistant. The answers of the service are not cached.

Both limits are counted in the memory of the process. A deployment that runs
several instances of the service counts them separately, so the limit of the
rate is a limit per instance.

The greeting of the interface carries the questions that the assistant can
answer, so that a visitor can ask one of them with a single click.

## Running the system

### Chat Bot

```bash
cd "Chat Bot"
npm install
npm start          # serves the chat interface on http://localhost:8080
```

```bash
npm run lint        # eslint
npm run test-unit   # mocha with istanbul coverage
```

### Appointment pages

```bash
mysql -u root -p < "Appointment page/db/schema.sql"
javac -cp "Appointment page/WebContent/WEB-INF/lib/mysql-connector-java-5.1.21.jar" \
  -d build/classes "Appointment page/src/com/pavan/chatbot/Utility/MySQLConnection.java"
```

Deploy the contents of `Appointment page/WebContent` as an exploded web
application, with the compiled class in `WEB-INF/classes`. The bundled
MySQL Connector/J 5.1.21 only talks to MySQL 5.x. For MySQL 8.x or MariaDB
10.x, replace the jar in `WEB-INF/lib` with Connector/J 8.x and set
`DB_DRIVER=com.mysql.cj.jdbc.Driver`.

### Admin application

```bash
cd Admin
npm install
gulp sass          # compiles scss/ionic.app.scss into www/css
```

The committed `platforms/android` and `platforms/ios` folders hold the
generated platform projects. Building an APK or an iOS archive additionally
requires the Android SDK or Xcode.

## Public deployment

### Live URLs

| What | URL |
| --- | --- |
| Chat service on Vercel, with the chat endpoint | https://umkc-chatbot.vercel.app/ |
| Chat interface on GitHub Pages | https://oumacavin.github.io/umkc-chatbot/ |

The Vercel address serves the interface and the `POST /api/message` endpoint
from one deployment. It answers from the workspace data of the repository
until the watsonx credentials of the project are set, and from the assistant
after that.

The GitHub Pages address serves the chat interface from the `public` folder. A
static host has no `POST /api/message` endpoint, so the answer to a question
explains that the deployment publishes the interface only and points at the
local run.

The interface itself needs no backend: the header, the conversation and the
composer are static, the message box and the speech controls stay inside the
viewport on a phone, and the assistant placeholder is shown while an answer
is prepared.

### Full stack deployment

The static hosts above serve the interface only. A full stack deployment adds
the `POST /api/message` endpoint, so the assistant can answer. The repository
is prepared for Vercel and for Render, and both are one click away:

| Host | One click | What it runs |
| --- | --- | --- |
| Vercel | [Deploy to Vercel](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FOumaCavin%2Fumkc-chatbot&root-directory=Chat%20Bot&env=WATSON_USERNAME%2CWATSON_PASSWORD%2CWATSON_WORKSPACE_ID) | the interface as static assets and the Express application as a serverless function |
| Render | [Deploy to Render](https://render.com/deploy?repo=https://github.com/OumaCavin/umkc-chatbot) | the Express application as a Node web service |

The running deployment is the Vercel project `umkc-chatbot` of the team
`cavins-projects`. Its Root Directory is the root of the repository, so the
root `vercel.json` applies: it runs `scripts/build_static.js` to copy the
chat interface into `public/` and exposes the root `api/message.js` as the
serverless function under `/api/message`.

The entry point sits at the root of the repository on purpose. Vercel derives
the name of a function from its path, and a name must not contain a space,
which rules out the `Chat Bot` folder. `Chat Bot/vercel.json` still holds
the configuration for a deployment whose root is that folder, which is what
the Render blueprint below uses.

The Render deployment uses the blueprint in `render.yaml`, which builds the
chat service from the `Chat Bot` folder and starts it with `npm start`.

The Watson credentials are added as environment variables of the deployment.
Both deploy buttons ask for them, and the command line uses:

```bash
cd "Chat Bot"
npx vercel --prod
npx vercel env add WATSON_USERNAME production
npx vercel env add WATSON_PASSWORD production
npx vercel env add WATSON_WORKSPACE_ID production
```

Without those variables the interface still loads and the chat endpoint
answers with 503 and a message that names the missing setting.

### Appointment pages as a container

The appointment pages need a JVM and MySQL, which Vercel cannot host. The
image in `Appointment page/Dockerfile` carries Tomcat, the JSP pages, the
compiled JDBC connection class and MySQL Connector/J 8.x, and it runs on any
container platform such as Render, Railway or Fly.io.

```bash
cd "Appointment page"
docker compose up --build     # http://localhost:8080/appointment/
```

For a hosted deployment, build the same image and point `DB_URL`, `DB_USER`,
`DB_PASSWORD` and `DB_DRIVER` at the managed MySQL instance of the platform.

## Verification

```bash
bash scripts/verify.sh
```

The script checks that no file contains a Chinese character or a reference
to the authoring assistant, that every commit is authored by OumaCavin with a
`<type>(<scope>): <description>` message, that every `.mmd` file parses as
Mermaid, that the Chat Bot passes lint and its unit tests, and that the
Java source compiles.

The same suite runs on every push to the main branch and on every pull
request, in the workflow `.github/workflows/verify.yml`.

## Architecture diagram index

Every diagram is available as a standalone Mermaid file that contains nothing
but the diagram itself, so GitHub renders it directly.

| File | Diagram |
| --- | --- |
| [01-system-context.mmd](docs/architecture/01-system-context.mmd) | System context |
| [02-container-view.mmd](docs/architecture/02-container-view.mmd) | Container view |
| [03-component-admin-application.mmd](docs/architecture/03-component-admin-application.mmd) | Admin application components |
| [04-component-chatbot-service.mmd](docs/architecture/04-component-chatbot-service.mmd) | Chat Bot components |
| [05-component-appointment-pages.mmd](docs/architecture/05-component-appointment-pages.mmd) | Appointment page components |
| [06-sequence-chat-exchange.mmd](docs/architecture/06-sequence-chat-exchange.mmd) | Chat exchange sequence |
| [07-sequence-appointment-booking.mmd](docs/architecture/07-sequence-appointment-booking.mmd) | Appointment booking sequence |
| [08-sequence-administrator-login.mmd](docs/architecture/08-sequence-administrator-login.mmd) | Administrator login sequence |
| [09-state-administrator-application.mmd](docs/architecture/09-state-administrator-application.mmd) | Administrator application states |
| [10-state-appointment-booking.mmd](docs/architecture/10-state-appointment-booking.mmd) | Appointment booking states |
| [11-class-frontend-modules.mmd](docs/architecture/11-class-frontend-modules.mmd) | Front end module classes |
| [12-data-model-firebase.mmd](docs/architecture/12-data-model-firebase.mmd) | Firebase data model |
| [13-data-model-mysql.mmd](docs/architecture/13-data-model-mysql.mmd) | MySQL data model |
| [14-deployment-view.mmd](docs/architecture/14-deployment-view.mmd) | Deployment view |
| [15-build-and-release-pipeline.mmd](docs/architecture/15-build-and-release-pipeline.mmd) | Build and release pipeline |
| [16-security-trust-boundaries.mmd](docs/architecture/16-security-trust-boundaries.mmd) | Security and trust boundaries |
| [17-repository-structure.mmd](docs/architecture/17-repository-structure.mmd) | Repository structure |
| [18-answer-routing.mmd](docs/architecture/18-answer-routing.mmd) | Routing of an answer |
| [19-chat-request-sequence.mmd](docs/architecture/19-chat-request-sequence.mmd) | Chat request sequence |
| [20-continuous-integration.mmd](docs/architecture/20-continuous-integration.mmd) | Continuous integration |

## Known gaps

These are the issues that the verification run uncovered. They are recorded
here rather than silently fixed, because each one changes the behaviour of the
application and belongs to a separate change.

1. **The message log is off.** The chat service writes a question to the
   log only when the configuration of the interface holds a Firebase
   project, and the administrator application reads the log from its own
   project. The administrator therefore sees an empty message list until
   both applications point at the same project.
2. **The administrator reads the database root.** `firebase.database().ref()`
   without a path needs a read rule at the root, because read permissions only
   cascade downwards. A rule that only grants access below `users/{uid}`
   rejects the read.
3. **The booking form has no endpoint.** `appointment.jsp` posts to
   `DoctorsDisplay`, a servlet that does not exist in this repository, so a
   booking is never persisted.
4. **The Watson Conversation service was retired.** The Watson platform
   endpoint moved from `gateway.watsonplatform.net` to
   `api.watsonplatform.net`, and the old host was retired on 26 May 2021.
   The chat service speaks the watsonx Assistant v2 runtime, which needs an
   instance, an assistant and an API key of its own, so a live answer needs
   those. Until they are set, the workspace data of the repository answers.
5. **The default ports collide.** Express, Tomcat and MySQL all default to
   port 8080 or 8090, so the three services need separate hosts or
   reconfigured ports.
6. **Two licences apply.** The repository root carries GPL-3.0 while
   `Chat Bot/LICENSE` is Apache-2.0, because the chat application was
   imported from the IBM Watson sample project.
7. **The static deployments have no chat backend.** GitHub Pages and the
   platform host serve the interface only, so the host answers
   `POST /api/message` with 405. The interface says so in the conversation
   instead of leaving the question unanswered. The Vercel deployment serves the
   endpoint and answers from the workspace data of the repository.

## Licence

GPL-3.0, see [LICENSE](LICENSE). The chat application keeps its original
Apache-2.0 licence in [Chat Bot/LICENSE](Chat%20Bot/LICENSE).
