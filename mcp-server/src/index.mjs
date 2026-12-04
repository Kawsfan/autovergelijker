// mcp-server/src/index.mjs
// Carkijker MCP-server: laat AI-agents (Claude, ChatGPT, ...) via het Model
// Context Protocol rechtstreeks zoeken in het actuele occasion-aanbod,
// i.p.v. zelf de losse JSON-bestanden van /voor-agents/ te moeten parsen.
//
// .mjs (i.p.v. .js): scripts/validate.js draait `node --check` op elk
// gewijzigd .js-bestand als CommonJS, wat op de import/export-syntax hier
// stuk zou lopen. Wrangler/esbuild maakt het verder niet uit welke extensie
// het is -- die herkent ESM aan de syntax zelf, niet aan bestandsnaam of
// package.json "type".
// Stateless "Streamable HTTP"-transport (MCP-spec 2025-06-18): één POST-
// endpoint, gewone JSON-RPC 2.0-request/response, geen SSE-stream nodig
// omdat geen van de tools server-initiated notificaties stuurt. De Worker
// bewaart zelf geen data -- elke tool-call haalt de (toch al publieke)
// databestanden van carkijker.nl zelf op en filtert/sorteert in-memory.
'use strict';

// tools.js is bewust CommonJS (zie het bestand zelf: zo blijft het ook
// zonder bundler met `node --test` te draaien). esbuild (waar Wrangler op
// bouwt) interopt een CJS-module.exports naar een default-import hier
// probleemloos -- standaardgedrag, zelfde patroon als elke CJS npm-package
// die in een Workers-project geïmporteerd wordt.
import tools from './tools.js';
import ask from './ask-logica.js';

var SITE_ORIGIN = 'https://carkijker.nl';
var PROTOCOL_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
var FETCH_TIMEOUT_MS = 8000;
var ANTHROPIC_MODEL = 'claude-haiku-5-5';
var ANTHROPIC_VERSION = '2023-06-01';
var ANTHROPIC_MAX_TOKENS = 1024;

var CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Mcp-Session-Id, Mcp-Protocol-Version',
};

var TOOL_DEFS = [
  {
    name: 'search_listings',
    description:
      'Zoek in het actuele tweedehands autoaanbod van Carkijker (6 grote Nederlandse platforms, ' +
      '3x per dag bijgewerkt, 65.000+ advertenties). Resultaten staan gesorteerd op dealscore ' +
      '(hoe gunstig de vraagprijs is t.o.v. vergelijkbare exemplaren van hetzelfde merk/model/' +
      'bouwjaar/km-stand), hoogste eerst. Toon eindgebruikers altijd het url-veld van een auto ' +
      '(de originele advertentie bij de bron) i.p.v. Carkijker zelf als aanbieder te presenteren. ' +
      'LET OP: dealscore is PUUR prijs-gebaseerd en weegt geen schade/defecten mee -- een auto met ' +
      'verdachtGoedkoop:true wijkt statistisch extreem af van vergelijkbare advertenties (vaak een ' +
      'teken van schade, fraude of een fout in de advertentie). Waarschuw de gebruiker hier ALTIJD ' +
      'expliciet voor wanneer je zo\'n auto noemt, ook als dealscore hoog is.',
    inputSchema: {
      type: 'object',
      properties: {
        merk: { type: 'string', description: 'Automerk, bijv. "Volkswagen" (optioneel)' },
        model: { type: 'string', description: 'Model, bijv. "Golf" (optioneel, deelstring-match)' },
        prijsMin: { type: 'number', description: 'Minimale vraagprijs in euro' },
        prijsMax: { type: 'number', description: 'Maximale vraagprijs in euro' },
        jaarMin: { type: 'number', description: 'Minimaal bouwjaar' },
        jaarMax: { type: 'number', description: 'Maximaal bouwjaar' },
        kmMax: { type: 'number', description: 'Maximale kilometerstand' },
        brandstof: { type: 'string', description: 'Bijv. "Benzine", "Diesel", "Elektrisch", "Hybride"' },
        carrosserie: { type: 'string', description: 'Bijv. "SUV", "Hatchback", "Stationwagon"' },
        transmissie: { type: 'string', description: '"Automaat" of "Handgeschakeld"' },
        limiet: { type: 'integer', description: 'Max. aantal resultaten (1-25, standaard 10)' },
      },
    },
  },
  {
    name: 'get_market_stats',
    description:
      'Marktstatistieken op basis van het actuele Carkijker-aanbod: aantal advertenties, ' +
      'gemiddelde/mediaan vraagprijs, prijsrange (p25/p75/min/max) en de prijstrend t.o.v. circa ' +
      '30 dagen geleden. Geef alleen "merk" op voor statistieken over het hele merk, of merk + ' +
      '"model" samen voor een specifiek model (bijv. merk "Volkswagen" + model "Golf"). Een ' +
      'merk/model-combinatie met minder dan 3 advertenties in het aanbod levert geen resultaat op.',
    inputSchema: {
      type: 'object',
      properties: {
        merk: { type: 'string', description: 'Automerk, bijv. "Volkswagen"' },
        model: { type: 'string', description: 'Model binnen dat merk, bijv. "Golf" (optioneel; exacte modelnaam, geen deelstring-match)' },
      },
      required: ['merk'],
    },
  },
  {
    name: 'get_listing_details',
    description:
      'Volledige gegevens van één specifieke advertentie by id, inclusief velden die ' +
      'search_listings weglaat: de volledige prijshistorie (datum + prijs per wijziging), ' +
      'eersteGezien, afschrijving per jaar/km en de prijstrend ("stijgend"/"dalend"/"stabiel"). ' +
      'Geef het merk erbij op als je dat weet (sneller en vindt ook advertenties buiten de ' +
      'huidige top-300 op dealscore); zonder merk wordt alleen in die top-300 gezocht.',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Het id-veld van de advertentie, zoals geretourneerd door search_listings' },
        merk: { type: 'string', description: 'Automerk van de advertentie, bijv. "Volkswagen" (optioneel, zie beschrijving)' },
      },
      required: ['id'],
    },
  },
  {
    name: 'get_dealscore_uitleg',
    description: 'Leg uit wat de Carkijker-dealscore betekent en hoe hij berekend wordt.',
    inputSchema: { type: 'object', properties: {} },
  },
];

async function fetchJson(path) {
  var controller = new AbortController();
  var timer = setTimeout(function () { controller.abort(); }, FETCH_TIMEOUT_MS);
  try {
    var res = await fetch(SITE_ORIGIN + path, { signal: controller.signal });
    if (!res.ok) return null;
    return await res.json();
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function listingsVoorMerk(merkNaam) {
  if (merkNaam) {
    var slug = tools.slugifyMerk(merkNaam);
    var merkData = slug ? await fetchJson('/data/merken/' + slug + '.json') : null;
    if (merkData && Array.isArray(merkData.listings)) return merkData.listings;
  }
  // Geen merk opgegeven, of merk-bestand niet gevonden (onbekend merk/typo):
  // terugvallen op de al-op-dealscore-gesorteerde top-300 over alle merken.
  var top = await fetchJson('/data/listings-top.json');
  return (top && Array.isArray(top.listings)) ? top.listings : [];
}

async function callTool(name, args) {
  args = args || {};
  if (name === 'search_listings') {
    var listings = await listingsVoorMerk(args.merk);
    var resultaat = tools.zoekListings(listings, args);
    return { ok: true, data: resultaat };
  }
  if (name === 'get_market_stats') {
    if (!args.merk) return { ok: false, error: 'Het veld "merk" is verplicht.' };
    var historie = await fetchJson('/data/markt-history.json');
    if (!historie) return { ok: false, error: 'Kon marktdata niet ophalen, probeer het later opnieuw.' };
    var stats = tools.marktStatsVoorMerk(historie, args.merk, args.model);
    if (!stats) {
      var omschrijving = args.model ? ('merk "' + args.merk + '" + model "' + args.model + '"') : ('merk "' + args.merk + '"');
      return { ok: false, error: 'Geen marktdata gevonden voor ' + omschrijving + '.' };
    }
    return { ok: true, data: stats };
  }
  if (name === 'get_listing_details') {
    if (!args.id) return { ok: false, error: 'Het veld "id" is verplicht.' };
    var listingsVoorDetail = await listingsVoorMerk(args.merk);
    var detail = tools.vindListingById(listingsVoorDetail, args.id);
    if (!detail) {
      var hint = args.merk ? '' : ' (zonder "merk" is alleen de top-300 op dealscore doorzocht -- geef het merk erbij op voor een vollediger zoekgebied)';
      return { ok: false, error: 'Geen advertentie gevonden met id "' + args.id + '"' + hint + '.' };
    }
    return { ok: true, data: detail };
  }
  if (name === 'get_dealscore_uitleg') {
    return { ok: true, data: { uitleg: tools.DEALSCORE_UITLEG } };
  }
  return { ok: false, error: 'Onbekende tool: ' + name, notFound: true };
}

// callToolMetImg: wrapper om callTool() die specifiek voor search_listings
// óók de imgSrc-variant ophaalt (tools.zoekListings met metImg:true) voor
// het frontend-gebruik van /ask -- haalt de merk-/top-data een tweede keer
// op, bewust: zo blijft callTool() zelf ongewijzigd voor het MCP-protocol
// (agents krijgen nooit imgSrc, zie tools.js), en kost de AI-call zelf geen
// extra tokens aan beeld-URL's (zie ask-logica.js: dataVoorFrontend).
async function callToolMetImg(name, args) {
  var uitkomst = await callTool(name, args);
  if (name === 'search_listings' && uitkomst.ok) {
    var listings = await listingsVoorMerk(args && args.merk);
    var metImg = tools.zoekListings(listings, args || {}, { metImg: true });
    return Object.assign({}, uitkomst, { dataVoorFrontend: metImg });
  }
  return uitkomst;
}

// ===== AI-zoekassistent (Route B): POST /ask, los van het MCP-protocol
// hierboven. Zelfde tool-definities en callTool() als de MCP-tools, maar
// hier is Claude zelf de client -- de Worker voert de agentic tool-use-loop
// uit (zie ask-logica.js) i.p.v. dat aan een externe MCP-client over te
// laten. Gebruikt op /ai-zoeken/ zodat gewone sitebezoekers (geen
// AI-agents) in gewone taal kunnen zoeken.
async function anthropicCall(env, berichten, toolDefs) {
  var res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': env.ANTHROPIC_API_KEY,
      'anthropic-version': ANTHROPIC_VERSION,
    },
    body: JSON.stringify({
      model: ANTHROPIC_MODEL,
      max_tokens: ANTHROPIC_MAX_TOKENS,
      system: ask.SYSTEEM_PROMPT,
      tools: toolDefs.map(function (t) {
        return { name: t.name, description: t.description, input_schema: t.inputSchema };
      }),
      messages: berichten,
    }),
  });
  if (!res.ok) throw new Error('Anthropic API-fout: ' + res.status);
  return await res.json();
}

function jsonResponse(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status,
    headers: Object.assign({ 'Content-Type': 'application/json' }, CORS_HEADERS),
  });
}

async function handleAsk(request, env) {
  if (request.method !== 'POST') {
    return new Response('Method Not Allowed -- gebruik POST.', { status: 405, headers: CORS_HEADERS });
  }
  // Geen secret geconfigureerd (bv. net na deploy, vóór handmatige setup in
  // het Cloudflare-dashboard): netjes 503 i.p.v. een kale 500 op een
  // ontbrekende env.ANTHROPIC_API_KEY.
  if (!env || !env.ANTHROPIC_API_KEY) {
    return jsonResponse({ error: 'AI-zoeken is momenteel niet beschikbaar.' }, 503);
  }

  var body;
  try {
    body = await request.json();
  } catch (e) {
    return jsonResponse({ error: 'Ongeldige JSON in request-body.' }, 400);
  }

  var validatie = ask.valideerVraag(body && body.vraag);
  if (!validatie.ok) return jsonResponse({ error: validatie.error }, 400);

  try {
    var resultaat = await ask.voerAskLoop(
      validatie.vraag,
      function (berichten, toolDefs) { return anthropicCall(env, berichten, toolDefs); },
      callToolMetImg,
      TOOL_DEFS
    );
    return jsonResponse(resultaat, 200);
  } catch (e) {
    return jsonResponse({ error: 'Er ging iets mis bij het verwerken van je vraag, probeer het later opnieuw.' }, 502);
  }
}

function jsonRpcResult(id, result) {
  return { jsonrpc: '2.0', id: id, result: result };
}
function jsonRpcError(id, code, message) {
  return { jsonrpc: '2.0', id: id, error: { code: code, message: message } };
}

// Gebruiksstatistieken (welke agents gebruiken deze MCP-server, hoe vaak,
// voor welke tools): bewust via console.log() i.p.v. een KV/Analytics
// Engine-binding -- geen extra Cloudflare-dashboard-stap of kosten nodig,
// "Workers Logs" staat al standaard aan voor deze Worker en is zo in het
// Cloudflare-dashboard (Workers & Pages -> carkijker-mcp -> Observability ->
// Logs) terug te vinden/te doorzoeken. Alleen voor het echte MCP-protocol
// (tools/call via POST /), NIET voor /ask's interne tool-gebruik -- dat is
// website-bezoekersverkeer, geen agent-adoptie, en zou deze cijfers
// vertroebelen. Nooit user-vrije-tekst loggen (geen "vraag"-velden), alleen
// gestructureerde, niet-herleidbare velden.
function logMcpGebruik(event, details) {
  try {
    console.log(JSON.stringify(Object.assign({ event: event, ts: new Date().toISOString() }, details || {})));
  } catch (e) {
    // loggen mag de eigenlijke tool-call/request nooit laten falen
  }
}

async function handleRpc(body) {
  // Notificaties (geen "id"-veld) krijgen bewust geen JSON-RPC-response --
  // zie MCP Streamable HTTP transport: server antwoordt met 202 zonder body.
  var isNotification = !Object.prototype.hasOwnProperty.call(body, 'id');
  var id = isNotification ? null : body.id;

  if (body.jsonrpc !== '2.0' || typeof body.method !== 'string') {
    return isNotification ? null : jsonRpcError(id, -32600, 'Invalid Request');
  }

  if (isNotification) return null;

  if (body.method === 'initialize') {
    var gevraagd = body.params && body.params.protocolVersion;
    var versie = PROTOCOL_VERSIONS.indexOf(gevraagd) !== -1 ? gevraagd : PROTOCOL_VERSIONS[0];
    var clientInfo = body.params && body.params.clientInfo;
    logMcpGebruik('mcp_initialize', {
      protocolVersion: versie,
      clientNaam: (clientInfo && clientInfo.name) || null,
      clientVersie: (clientInfo && clientInfo.version) || null,
    });
    return jsonRpcResult(id, {
      protocolVersion: versie,
      capabilities: { tools: {} },
      serverInfo: { name: 'carkijker-mcp', version: '1.0.0' },
    });
  }

  if (body.method === 'ping') return jsonRpcResult(id, {});

  if (body.method === 'tools/list') {
    return jsonRpcResult(id, { tools: TOOL_DEFS });
  }

  if (body.method === 'tools/call') {
    var params = body.params || {};
    var naam = params.name;
    if (!naam) return jsonRpcError(id, -32602, 'Invalid params: "name" ontbreekt');
    var toolArgs = params.arguments || {};
    var uitkomst;
    try {
      uitkomst = await callTool(naam, toolArgs);
    } catch (e) {
      logMcpGebruik('mcp_tool_call', { tool: naam, ok: false, fout: 'exception' });
      return jsonRpcResult(id, {
        content: [{ type: 'text', text: 'Onverwachte fout bij uitvoeren van tool "' + naam + '".' }],
        isError: true,
      });
    }
    logMcpGebruik('mcp_tool_call', {
      tool: naam,
      ok: !!uitkomst.ok,
      // Alleen merk/model loggen (nooit vrije tekst) -- geeft inzicht in
      // welke merken/modellen via agents bevraagd worden, zonder dat dit
      // tot een individuele gebruiker/sessie herleidbaar is.
      merk: toolArgs.merk || null,
      model: toolArgs.model || null,
    });
    if (!uitkomst.ok && uitkomst.notFound) {
      return jsonRpcError(id, -32602, uitkomst.error);
    }
    if (!uitkomst.ok) {
      return jsonRpcResult(id, { content: [{ type: 'text', text: uitkomst.error }], isError: true });
    }
    return jsonRpcResult(id, {
      content: [{ type: 'text', text: JSON.stringify(uitkomst.data) }],
    });
  }

  return jsonRpcError(id, -32601, 'Method not found: ' + body.method);
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    var url = new URL(request.url);
    if (url.pathname === '/ask') {
      return handleAsk(request, env);
    }

    if (request.method !== 'POST') {
      return new Response('Method Not Allowed -- gebruik POST met een JSON-RPC 2.0-body.', {
        status: 405,
        headers: CORS_HEADERS,
      });
    }

    var body;
    try {
      body = await request.json();
    } catch (e) {
      return new Response(JSON.stringify(jsonRpcError(null, -32700, 'Parse error')), {
        status: 400,
        headers: Object.assign({ 'Content-Type': 'application/json' }, CORS_HEADERS),
      });
    }

    if (Array.isArray(body)) {
      return new Response(
        JSON.stringify(jsonRpcError(null, -32600, 'Batch-requests worden niet ondersteund (MCP-spec 2025-06-18)')),
        { status: 400, headers: Object.assign({ 'Content-Type': 'application/json' }, CORS_HEADERS) }
      );
    }
    if (typeof body !== 'object' || body === null) {
      return new Response(JSON.stringify(jsonRpcError(null, -32600, 'Invalid Request')), {
        status: 400,
        headers: Object.assign({ 'Content-Type': 'application/json' }, CORS_HEADERS),
      });
    }

    var response = await handleRpc(body);
    if (response === null) {
      return new Response(null, { status: 202, headers: CORS_HEADERS });
    }
    return new Response(JSON.stringify(response), {
      status: 200,
      headers: Object.assign({ 'Content-Type': 'application/json' }, CORS_HEADERS),
    });
  },
};
