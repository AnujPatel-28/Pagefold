# Pagefold

Pagefold is a personal design agent for freelancers. It reads client briefs and feedback from Box through the Fly.io Sprites Box connector, asks the Grok CLI on the Sprite to turn a brief into a clickable HTML prototype, and cites each design decision against the brief. New feedback produces a revised version. A before-and-after slider compares versions. Only an explicit **Approve** writes the approved prototype and a changelog to Box as **new** files. Original Box files stay untouched.

This is a Fly.io Hack-mas 2026 entry. Source: [https://github.com/AnujPatel-28/Pagefold](https://github.com/AnujPatel-28/Pagefold).

## What it uses

- **Fly.io Sprite** as the computer that runs the agent
- **Sprites Box connector** so the Box token stays off the Sprite
- **Grok CLI** already installed on Sprites, signed in with an existing Grok / X subscription (`grok login --device-auth`)
- Node, React, and SQLite, serving on port 8080

Pinecone memory is omitted from this first version.

## Requirements

- Node.js 22 or newer
- For live mode on a Sprite: a Fly.io Sprite, a Box connector granted to that Sprite, and a Grok CLI login

## Clone and install

```bash
git clone https://github.com/AnujPatel-28/Pagefold.git
cd Pagefold
npm install
```

## Run the demo locally

Demo mode uses only fictional client briefs. The UI labels them as demo data. Demo mode never reads Box and never calls Grok.

```bash
npm run demo
```

Open [http://127.0.0.1:8080](http://127.0.0.1:8080).

The demo inbox includes:

- Northline Ceramics
- Marigold & Rye
- Brightpath Tutoring

Try this path:

1. Select a brief.
2. Click **Generate prototype**.
3. Read the cited decisions on the right.
4. Click **Apply feedback**.
5. Click **Compare** and drag the before-and-after slider.
6. Switch **Desktop** and **Mobile** previews.
7. **Approve** or **Reject**. Demo approve stays local and writes nothing to Box.

`npm run demo` sets `PAGEFOLD_DEMO_ONLY=1`, which also blocks owner login.

## Run the full app locally

```bash
npm run build
npm start
```

The server listens on `0.0.0.0:8080`.

Unauthenticated visitors still only see demo data. Live Box files and Grok usage stay locked until the owner signs in.

On first start, Pagefold prints an owner secret and writes it to `data/owner-secret`. Use **Unlock studio** and paste that secret. You can also set `PAGEFOLD_OWNER_SECRET`.

Local live mode still needs a Box gateway URL, because the Sprites gateway only answers from inside a Sprite. Use demo mode locally, and use a Sprite for live Box.

## Deploy to a Fly.io Sprite

These commands assume `fly` is already logged in and that a Box connector can be added in the Fly.io dashboard.

1. Create a Sprite:

   ```bash
   fly sprites create pagefold --skip-console
   ```

2. Open a shell on the Sprite, clone the public repo, install, and build:

   ```bash
   fly sprites console -s pagefold
   git clone https://github.com/AnujPatel-28/Pagefold.git
   cd Pagefold
   npm install
   npm run build
   ```

3. Sign in to Grok with the existing subscription. Sprites are remote, so use device auth:

   ```bash
   grok login --device-auth
   grok version
   ```

   Pagefold calls Grok headlessly with `--prompt-file`, `--output-format json`, and no shell. It does not require a separately billed model API key.

4. Connect Box in the Fly.io dashboard:

   1. Open **Sprites → Connectors → Add connector**.
   2. Choose **Box** and approve file access. Box requires `root_readwrite`, even for downloads.
   3. Grant this Sprite access by name prefix or labels. A connector with no access policy denies every Sprite.

5. Back in the Sprite shell, confirm the connector:

   ```bash
   sprite-env connectors find box
   ```

   `match` should be `connected`. Pagefold then calls `connector.gateway_base_url`. It never sends an `Authorization` header and never stores the Box token.

6. Put these files in Box, or let Pagefold create the folders on first sync:

   - `Pagefold/Inbox/<slug>-brief.md`
   - `Pagefold/Inbox/<slug>-feedback.md`

   Approve writes new files under `Pagefold/Approved/`. Uploads use the connector path `upload/files/content`, with the `attributes` part before `file`.

7. Register the web app on port 8080 from the project directory:

   ```bash
   sprite-env service register http --port 8080 --protocol http -- npm start
   ```

   The Sprite URL stays private to the Fly.io organization until it is made public. If the URL is later made public, keep owner unlock in place so visitors cannot read real Box files or spend Grok usage.

8. Open the Sprite URL, unlock the studio with the owner secret from the service logs or `data/owner-secret`, then **Sync Box**.

Useful environment variables:

| Variable | Purpose |
| --- | --- |
| `PORT` | Defaults to `8080` |
| `HOST` | Defaults to `0.0.0.0` |
| `PAGEFOLD_OWNER_SECRET` | Optional fixed owner secret |
| `PAGEFOLD_BOX_INBOX` | Defaults to `Pagefold/Inbox` |
| `PAGEFOLD_BOX_APPROVED` | Defaults to `Pagefold/Approved` |
| `PAGEFOLD_BOX_GATEWAY` | Optional Box gateway override |
| `PAGEFOLD_GROK_BIN` | Defaults to `grok` |
| `PAGEFOLD_DEMO_ONLY=1` | Demo data only |

## Tests

```bash
npm test
```

The automated tests cover:

- Demo generate, revise, reject, approve, and version history
- Auth gates that keep unauthenticated visitors on demo data
- Grok CLI argument construction and mock CLI invocation without a shell
- Box list, download, and new-file upload against a mock gateway
- HTML sanitization and iframe sandbox flags

Live Box, a real Sprite gateway, and a real Grok login were not available while this project was built. Those paths follow current Sprites and Grok CLI docs and have only been tested with mocks.

## Safety notes

- Prototypes render in a sandboxed iframe (`allow-scripts allow-forms`) with a restrictive Content-Security-Policy.
- Grok is invoked with `spawn(..., { shell: false })` and `--prompt-file`, so brief text never becomes a shell command.
- Approve is the only action that writes to Box, and it uploads new files.
- Reject keeps version history and writes nothing to Box.
