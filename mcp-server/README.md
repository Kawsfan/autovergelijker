# Carkijker MCP-server

Losse Cloudflare Worker die het Model Context Protocol (MCP) praat, zodat AI-agents
(Claude, ChatGPT, ...) rechtstreeks tegen Carkijker's occasion-data kunnen "praten"
i.p.v. zelf de losse JSON-bestanden van [`/voor-agents/`](https://carkijker.nl/voor-agents/)
te moeten parsen.

Geen eigen database of opslag: elke tool-call haalt gewoon de bestaande, publieke
JSON-bestanden van carkijker.nl zelf op (`/data/merken/<merk>.json`,
`/data/listings-top.json`, `/data/markt-history.json`) en filtert/sorteert
server-side in de Worker.

## Tools (MCP, voor AI-agents)

| Tool | Wat |
|---|---|
| `search_listings` | Zoek/filter in het actuele aanbod (merk, model, prijs, jaar, km, brandstof, carrosserie, transmissie), gesorteerd op dealscore. |
| `get_market_stats` | Marktstatistieken per merk, of per merk+model voor een specifiek model: gemiddelde/mediaan prijs, prijsrange, trend t.o.v. ~30 dagen terug. |
| `get_listing_details` | Volledige gegevens van één advertentie by id: prijshistorie, eersteGezien, afschrijving per jaar/km, prijstrend -- velden die `search_listings` bewust weglaat. |
| `get_dealscore_uitleg` | Uitleg van de dealscore-methodiek. |

## Gebruiksstatistieken (wie gebruikt deze server, hoe vaak)

Elke `initialize`- en `tools/call`-aanroep via het MCP-protocol (POST `/`, dus
alleen echte AI-agents, niet /ask-bezoekers van de website) logt een regel
gestructureerde JSON via `console.log()`:

```json
{"event":"mcp_initialize","ts":"...","protocolVersion":"...","clientNaam":"...","clientVersie":"..."}
{"event":"mcp_tool_call","ts":"...","tool":"search_listings","ok":true,"merk":"Volkswagen","model":"Golf"}
```

`clientNaam`/`clientVersie` komen uit de `clientInfo` die de MCP-client zelf
meestuurt bij `initialize` (bijv. welke agent/tool verbinding maakt).
`merk`/`model` alleen bij `search_listings`/`get_market_stats`, nooit
vrije tekst -- geen van deze velden is tot een individuele gebruiker
herleidbaar.

Bewust via `console.log()` i.p.v. een KV/Analytics Engine-binding: geen extra
Cloudflare-dashboard-stap of kosten nodig, "Workers Logs" staat al standaard
aan voor deze Worker. Bekijken/doorzoeken: Cloudflare-dashboard -> Workers &
Pages -> **carkijker-mcp** -> **Observability** -> **Logs**.

## AI-zoekassistent voor sitebezoekers (`POST /ask`)

Naast het MCP-protocol hierboven (bedoeld voor AI-agents) heeft deze Worker een
tweede, eenvoudigere route voor gewone sitebezoekers: `POST /ask` met body
`{"vraag": "zuinige SUV onder 20000 euro"}`. Gebruikt op
[`/ai-zoeken/`](https://carkijker.nl/ai-zoeken/). De Worker voert zelf een
"agentic tool-use"-loop uit tegen de Anthropic Messages API (model
`claude-haiku-5-5`), met dezelfde `TOOL_DEFS`/`callTool()` als de MCP-tools
hierboven (zie `src/ask-logica.js` voor de los-testbare orchestratie-logica,
`src/index.mjs` voor de echte Anthropic-call). Response:
`{"antwoord": "...", "resultaten": [...] | null}`.

**Vereist de secret `ANTHROPIC_API_KEY`** (zie wrangler.toml). Zonder die
secret geeft `/ask` netjes een `503` i.p.v. te crashen -- de MCP-tools
(`POST /`) blijven zonder deze secret gewoon werken.

> Geen rate limiting op dit endpoint vanuit de Worker zelf (geen KV/Durable
> Object-binding in dit project). Dit is een publiek endpoint dat per vraag
> een betaalde Anthropic-call doet -- overweeg een Cloudflare **Rate
> Limiting rule** op `/ask` in het dashboard (Security → WAF →
> Rate limiting rules) als misbruik/kosten een zorg worden. Kon dat niet
> vanuit deze sandbox instellen (geen dashboard-toegang) -- vereist sowieso
> eerst een custom domain op deze Worker (zie hieronder), want Rate
> Limiting rules werken alleen op verkeer door een zone die je zelf beheert,
> niet op het kale `*.workers.dev`-adres.

## Lokaal draaien / testen

```bash
cd mcp-server
npm install
npm run dev        # start een lokale Worker op http://localhost:8787
```

Pure logica (filteren/sorteren/marktstats, los van de Workers-runtime) heeft
eigen tests die meedraaien met de rest van de repo:

```bash
node --test         # vanuit de repo-root -- pakt ook mcp-server/test/*.test.js op
```

> Deze sessie kon `wrangler` zelf niet installeren (npm-registry geblokkeerd
> in de sandbox), dus een echte `wrangler dev`/`deploy`-run is hier niet
> getest. Doe dat als eerste check voor je live gaat.

## Deployen (Cloudflare-dashboard)

Dit is een **los** Worker-project, niet onderdeel van de bestaande
"Workers Builds: autovergelijker" (die blijft puur de statische site
deployen -- zie `.assetsignore`, die deze map daar nu expliciet van uitsluit).

1. Cloudflare-dashboard → Workers & Pages → **Create** → Workers → verbind met
   deze GitHub-repo (`Kawsfan/autovergelijker`).
2. Projectnaam: alleen kleine letters/cijfers/streepjes (bijv. `carkijker-mcp`).
3. Build command: leeg laten. Deploy command:
   `npx wrangler deploy --config mcp-server/wrangler.toml`
   (root directory kan op `/` blijven staan -- de `--config`-vlag wijst
   wrangler direct naar de juiste map, ongeacht vanuit welke directory
   Cloudflare het commando uitvoert).
4. **Zet preview-builds uit.** Er is een aparte "Previews Base"-tab in
   Settings → Builds met een eigen "Preview command", die Cloudflare
   voor PR-/niet-productie-branches gebruikt i.p.v. het production
   deploy-commando. De default daarvan is het verouderde `npx wrangler
   preview` (vereist een `previews`-blok dat wij niet hebben), en dat
   veld overschrijven bleek niet te werken: zelfs na aanpassen en
   meerdere verse builds bleef Cloudflare het oude commando draaien --
   dus een echte fix van dat veld lukte niet vanuit deze sessie. Omdat
   deze Worker geen zinvolle per-PR-preview nodig heeft (stateless API,
   geen UI om te bekijken), is de pragmatische oplossing: zet de toggle
   **"Builds for Preview branches"** (bovenaan diezelfde "Previews
   Base"-tab) gewoon **uit**. Dan probeert Cloudflare niet meer te
   bouwen bij een PR-push, en verdwijnt de storende "Workers Builds:
   carkijker-mcp"-check op elke PR in deze repo -- productie-deploys via
   `main` (stap 3 hierboven) blijven onveranderd werken.
5. Na de eerste deploy krijg je een `*.workers.dev`-URL. Koppel er een custom
   domain aan (bijv. `mcp.carkijker.nl`) via **Settings → Domains & Routes**
   op het nieuwe Worker-project -- **Add Domain**, dan het subdomein
   invullen op het volgende scherm (niet de volledige hostname in één keer
   in het zoekveld typen, dat matcht niet als de zone zelf al wel bestaat).

   > **Val op:** als een ANDERE Worker in dezelfde zone een brede Route heeft
   > staan (bijv. `*.carkijker.nl/*`, zoals de hoofdsite-Worker hier had),
   > vangt die stilletjes ook het nieuwe custom domain af -- je krijgt dan
   > een kale `405` terug i.p.v. een JSON-antwoord, zonder duidelijke
   > foutmelding. Check **Websites → carkijker.nl → Custom Domains and
   > Routes op de andere Worker(s)** en maak die route specifiek (bijv.
   > `carkijker.nl/*` + een losse `www.carkijker.nl/*` i.p.v. de wildcard)
   > voor je verder zoekt naar wat er mis is met het nieuwe domein zelf.
6. Test de live endpoint, bijv.:
   ```bash
   curl -X POST https://mcp.carkijker.nl/ \
     -H 'Content-Type: application/json' \
     -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
   ```

Live op `https://mcp.carkijker.nl/` (sinds 12 nov 2026) -- staat verwerkt in
`/voor-agents/`, `llms.txt` en `ASK_URL` in `ai-zoeken/index.html`.

## Registreren in de officiële MCP-registry

`server.json` in deze map staat klaar om de server aan te melden bij de
officiële MCP-registry (`registry.modelcontextprotocol.io`) -- dat is de
bron die Smithery, PulseMCP en Docker Hub automatisch van voeden, dus één
keer hier publiceren is in principe genoeg. Geen review, geen auth/OAuth
nodig op de server zelf -- de registry checkt alleen dat je het domein
`carkijker.nl` bezit.

**Dit moet buiten deze sandbox gebeuren** (de `mcp-publisher` CLI vereist
een npm-install, en package-managers staan in deze cloud-omgeving uit):

1. Installeer de CLI lokaal: `npm install -g @modelcontextprotocol/publisher`
   (of de huidige aanbevolen manier op
   [modelcontextprotocol.io/registry](https://modelcontextprotocol.io/registry) --
   het pakket/commando kan inmiddels anders heten, dit is een preview-product).
2. Genereer een sleutelpaar en log in met de domeinnaam-methode:
   ```bash
   mcp-publisher login dns --domain=carkijker.nl
   ```
   Dit commando geeft een regel terug in de vorm
   `v=MCPv1; k=ed25519; p=<base64-sleutel>`.
3. Zet die regel als **DNS TXT-record op de apex van `carkijker.nl`** (dus
   direct op `carkijker.nl`, niet op een subdomein zoals `_mcp.carkijker.nl`)
   via het Cloudflare DNS-dashboard. Propagatie kan een paar minuten tot
   (in uitzonderingsgevallen) 24 uur duren.
4. Valideer en publiceer vanuit deze map:
   ```bash
   cd mcp-server
   mcp-publisher validate
   mcp-publisher publish
   ```
5. Check het resultaat op `https://registry.modelcontextprotocol.io` en meld
   de server daarna (vrijwillig, lage moeite) ook aan bij
   [glama.ai/mcp/servers](https://glama.ai/mcp/servers) (GitHub-login, indexeert
   publieke repo's automatisch) en [mcp.so](https://mcp.so) (Submit-knop).

> **Let op:** de exacte CLI-commando's/schema-URL hierboven komen uit de
> documentatie van begin december 2026 -- de officiële registry is nog in
> preview en kan tussentijds breken. Check `mcp-publisher --help` en
> [modelcontextprotocol.io/registry](https://modelcontextprotocol.io/registry)
> voor de actuele syntax voor je publiceert.

Bij een nieuwe versie van deze server (gewijzigde tools/beschrijving):
`version` in `server.json` ophogen en stap 4 herhalen -- gepubliceerde
versies zijn onveranderlijk, net als bij npm.
