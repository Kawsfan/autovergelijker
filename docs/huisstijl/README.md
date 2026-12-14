# Carkijker huisstijl + promptkit voor Nano Banana

Doel: Instagram-materiaal (feed, carrousel, story/reel-cover) dat herkenbaar Carkijker is.

**Waarom alleen de URL niet werkt:** Nano Banana bezoekt geen websites. Met "maak iets in de stijl van carkijker.nl" raadt het model, dus krijg je willekeurige kleuren en een verzonnen logo. Geef het model daarom drie dingen mee:

1. **Referentiebeelden** (uploaden): `carkijker-brand-board.png` en een van de logo-PNG's.
2. **Het masterblok** (§6) bovenaan elke prompt.
3. **Een templateprompt** (§7) voor het specifieke beeld.

---

## 1. Merk in één alinea

Carkijker is een gratis Nederlandse zoekmachine voor tweedehands auto's. Het aanbod van 6 grote platforms staat op één plek: 51.000+ advertenties, dagelijks bijgewerkt, zonder account. Per auto zie je of de prijs onder, op of boven de marktwaarde ligt.

**Positionering:** de nuchtere, eerlijke kijker naast je. Niet de verkoper.
**Belofte:** minder tabbladen, meer overzicht, en weten of je goed zit.

| Kernwaarde | Visueel vertaald |
|---|---|
| Overzicht | Rustige vlakken, veel lucht, één focuspunt per beeld |
| Eerlijkheid | Echte cijfers, echte Nederlandse context, geen glitter |
| Slim/data | UI-kaarten, prijslabels, deal-badges als overlay |
| Nederlands | Polders, rijtjeshuizen, grijze luchten, natte straten |

## 2. Logo

Woordmerk in Inter ExtraBold (800), tracking ongeveer −3%: **Car** in oranje + **kijker** in navy (of wit op donker).

| Bestand | Gebruik |
|---|---|
| `carkijker-logo-licht.png` | Op lichte achtergrond (#F5F5F0) |
| `carkijker-logo-donker.png` | Op navy achtergrond (#1A1A2E) |
| `carkijker-logo-transparant.png` | Over foto's met een rustige lichte zone |
| `carkijker-logo-wit.png` | Volledig wit, transparant: op het oranje vlak en op donkere foto's |

- **Vaste positie: altijd linksonder**, op ongeveer 8% van de linker- en onderrand. Op elk beeld dezelfde plek, ook op quote-slides, zodat je Instagram-grid als één reeks leest.
- **Vaste breedte: 22% van de beeldbreedte**, op elk formaat. Bij 1080 px breed is dat ongeveer 240 px. Niet groter maken voor "meer merk": een rustig logo oogt premium.
- **Kleurversie volgt de achtergrond:** tweekleurig (oranje "Car") op navy, licht papier en foto's; volledig wit (`carkijker-logo-wit.png`) alleen op het oranje vlak.
- **Drukke foto's (klinkers, baksteen, bladeren, veel detail):** leg een donkere verloopband onder het logo, navy `#1A1A2E` van transparant naar ongeveer 60% dekking, alleen over het onderste deel van de foto. Het tweekleurige logo blijft dan leesbaar en het oranje "Car" valt niet weg tegen warme tinten.
- Laat Nano Banana het logo **niet** zelf tekenen. Zet het er achteraf in Canva/Figma op, of upload de PNG en zeg "place the provided logo exactly as-is, do not redraw it".
- Geen auto-icoon, emoji of symbool aan het woordmerk toevoegen. `og-image.jpg` (1200×630, deelpreview) volgt deze huisstijl. Bron: `bron/og-image.html`.

## 3. Kleuren

Bron: CSS-variabelen van carkijker.nl (`--oranje`, `--donker`, `--bg`, `--rand`).

| Rol | Naam | HEX | Verhouding in een beeld |
|---|---|---|---|
| Primair | Carkijker oranje | `#D14413` | ±10% (accent, CTA, één highlight) |
| Primair | Nacht-navy | `#1A1A2E` | ±50% (vlakken, koppen) |
| Basis | Warm papier | `#F5F5F0` | ±30% (lichte achtergrond) |
| Basis | Wit | `#FFFFFF` | Kaarten |
| Steun | Zacht oranje | `#F2A074` | Gloed, verlopen |
| Steun | Oranje tint | `#FFF3E0` | Lichte vlakken |
| Steun | Rand | `#E2E2DA` | Lijnen, kaartranden |
| Tekst | Tekst / subtekst | `#333333` / `#6B7280` | Body |

**Deal-indicatoren** (alleen voor prijsoordelen, nooit decoratief):

| Label | Tekst | Achtergrond |
|---|---|---|
| Goede deal | `#15803D` | `#DCFCE7` |
| Marktconform | `#854D0E` | `#FEF3C7` |
| Boven marktprijs | `#B91C1C` | `#FEE2E2` |

Regel: **één** oranje accent per beeld. Oranje is een signaal, geen achtergrond (uitzondering: een volvlak-quote-slide).

## 4. Typografie

- **Inter** (gratis, Google Fonts). Dichtste match met het systeemfont van de site.
- Koppen: ExtraBold 800, tracking −3%, line-height 1.0–1.1, zinnen eindigen vaak met een punt ("51.000 auto’s.").
- **Apostrof: altijd de gekrulde `’`** (auto’s, foto’s), nooit de rechte `'`. Op alle beelden hetzelfde.
- Tekst in beeld altijd **scherp**: geen gloed, halo of waas rond letters. Ziet AI-tekst er wazig uit, zet hem dan opnieuw in Canva/Figma.
- Body: Medium 500.
- Labels: SemiBold 600, KAPITALEN, tracking +12%, klein en grijs.
- Cijfers: altijd groot, tabular, met Nederlandse notatie: `€ 18.950`, `68.400 km`, `51.000+`.

## 5. Beeldtaal

**Wel**
- Echte Nederlandse setting: rijtjeshuizen, grachten, polderwegen, parkeerterrein bij een dealer, natte klinkers na regen.
- Licht: bewolkt zacht daglicht, blauw uur of gouden uur. Nooit studio-glans.
- Auto's: alledaagse occasions (hatchback, stationwagen, compacte SUV, EV), schoon maar niet showroom-perfect. Driekwart vooraanzicht, camerahoogte ongeveer 1 meter.
- Overlay: witte UI-kaarten met afgeronde hoeken (radius ~16–22px), zachte schaduw, deal-badge in pilvorm.
- Compositie: veel negatieve ruimte, één onderwerp, tekst in een rustig vlak.

**Niet**
- Leesbare kentekens (AI verzint tekst). Gebruik: "fully blank yellow Dutch license plate with a clean blue EU strip, no characters".
- Weggepoetste emblemen (zwarte schijf, lege plek op de grille): dat valt meer op dan het logo zelf.

**Merklogo's op auto's**
- Algemene sfeerbeelden (geen model genoemd): generieke auto zonder embleem, bij voorkeur van opzij of van achteren, zodat er geen lege plek op de grille opvalt.
- Posts over een specifiek model (deal spotlight, prijscheck): **laat het originele embleem staan**, op grille én wielnaven. Een "Golf" zonder VW-logo ziet er nep uit.
- Close-ups van emblemen als hoofdonderwerp: niet doen.
- Sportwagens, supercars, neon, gaming-esthetiek, lensflares, "luxe"-clichés.
- Stockfoto-mensen die naar een laptop wijzen of handen schudden.
- Meer dan ~8 woorden tekst in de gegenereerde afbeelding.
- Grafieken zonder labels of waarden.

**Data: alleen echte cijfers**
Prijzen, km-standen, percentages, aantallen en labels als "Goede deal" komen **altijd uit echte Carkijker-data** (een echte advertentie of eigen marktanalyse). De `[...]`-waarden in de templates hieronder zijn voorbeelden, geen feiten. Een post met verzonnen cijfers of een verzonnen "Goede deal" is misleidend.

## 6. Masterblok voor Nano Banana

Zet dit bovenaan **elke** prompt en upload `carkijker-brand-board.png` als eerste referentie. De prompt staat in het Engels (dat volgt het model het nauwkeurigst). De tekst die in het beeld moet komen staat in het Nederlands, tussen aanhalingstekens.

```
BRAND: Carkijker – a free Dutch search engine for used cars (51,000+ listings from 6 platforms, updated daily).
Use the attached brand board as the strict style reference for colors, typography and UI style.

STYLE RULES
- Palette: deep night navy #1A1A2E (dominant), warm paper off-white #F5F5F0, white #FFFFFF,
  ONE accent in Carkijker burnt orange #D14413. Soft orange #F2A074 only for subtle glow.
- Typography: clean geometric sans-serif like Inter, extra-bold headlines with tight letter-spacing,
  large tabular numbers. Dutch number format (€ 18.950, 68.400 km).
- UI elements: white rounded cards (radius ~20px), subtle soft shadow, pill-shaped badges.
  Green pill "Goede deal" = green text #15803D on light green #DCFCE7.
- Photography: realistic, editorial, natural Dutch light (overcast or golden hour), real Netherlands
  locations, everyday used cars, eye-level 3/4 front view, shallow depth of field.
- Composition: minimal, lots of negative space, one focal point, generous margins,
  text placed on a calm area. Premium but honest, not flashy.

FIXED RULES
- Carkijker logo always bottom-left (about 8% margin), width about 22% of the image width,
  exactly as provided, never redrawn. Two-color version (orange "Car"), except all-white on an orange background.
- On busy photos: add a subtle dark navy (#1A1A2E) gradient at the bottom of the photo,
  from transparent to about 60% opacity, behind the logo, so the logo stays legible.
- Use curly apostrophes (’), e.g. auto’s, foto’s.
- All on-image text razor-sharp with clean edges, no glow or halo.
- Every chart has labels and values.
- Named car model: keep its original emblem on grille and wheels. Generic car: no emblem,
  but never a black disc or blank patch where an emblem would be.
- License plates: fully blank yellow Dutch plate with a clean blue EU strip, no characters.

AVOID: readable license plates, removed or covered emblems, supercars, neon, lens flares,
cluttered layouts, extra text, invented logos, watermarks, emoji, stock-photo people.
Render all on-image text exactly as written between quotes, spelled exactly, nothing else.
```

## 7. Templateprompts

Elke prompt = **masterblok + template**. Vul `[...]` in. Formaat staat er telkens bij (Instagram feed 4:5 = 1080×1350, story/reel 9:16 = 1080×1920, square 1:1).

### 7.1 Merkstatement (feed 4:5)
```
Aspect ratio 4:5. Night navy #1A1A2E background with a very subtle warm orange glow at the bottom.
A thin vertical burnt orange #D14413 bar on the left edge.
Large left-aligned extra-bold white headline, filling about 85% of the width: "51.000 auto’s. Eén zoekopdracht."
Below it, smaller light grey text: "6 platforms · dagelijks bijgewerkt · gratis"
In the lower-middle area one floating white rounded car listing card, slightly rotated, soft shadow:
a green pill "Goede deal" and a simple line drawing of a hatchback, no other text.
Place the provided Carkijker logo bottom-left, exactly as-is. Editorial poster feel.
```

### 7.2 Deal spotlight (feed 4:5), het belangrijkste format
```
Aspect ratio 4:5. Realistic photo of a [dark grey 2020 compact hatchback] parked on a wet
cobblestone street in front of Dutch brick row houses, overcast soft light, 3/4 front view,
with its original manufacturer emblem on grille and wheels, fully blank yellow Dutch license plate
with a clean blue EU strip. The car fills the top 60% of the frame.
In the lower third, a floating white rounded UI card with soft shadow containing:
a green pill badge "Goede deal", bold title "[Volkswagen Golf 1.5 TSI]",
small grey line "[2020 · 68.400 km · Benzine]", and on the right a large bold navy price "[€ 18.950]".
Add a subtle dark navy gradient at the very bottom of the photo (transparent to about 60%).
Place the provided Carkijker logo bottom-left below the card on that gradient, exactly as-is.
Clean, premium, like a product screenshot laid over an editorial photo.
```
> Tip: genereer eerst foto + lege kaart ("empty white card, no text") en zet de echte data er zelf op in Canva. Cijfers blijven dan 100% kloppen.

### 7.3 Datafeit / marktinzicht (feed 4:5)
```
Aspect ratio 4:5. Warm paper off-white #F5F5F0 background. Small uppercase grey label at top:
"MARKTANALYSE". Huge extra-bold navy number in the center: "[€ 2.400]".
Below in medium navy text: "[gemiddeld verschil tussen goedkoopste en duurste Golf 7 met dezelfde km-stand]".
One minimal horizontal bar chart beneath, navy bars, one bar highlighted in burnt orange #D14413.
Each bar has a small grey label above it on the left and a bold navy value at its right end:
"[Platform A]" "[€ 17.200]", "[Platform B]" "[€ 16.400]", "[Platform C]" "[€ 15.900]" (orange),
"[Platform D]" "[€ 15.100]", "[Platform E]" "[€ 14.800]".
Correct, clean € glyph in the same bold font. Provided Carkijker logo bottom-left, exactly as-is.
Swiss editorial infographic style, lots of whitespace.
```

### 7.4 Carrousel-cover (feed 4:5)
```
Aspect ratio 4:5. Split composition: top 55% realistic photo of a person's hand holding a phone
showing a clean car listing app (generic UI, white cards), blurred Dutch street with cars behind,
golden hour. Bottom 45% solid night navy #1A1A2E panel with bold white headline:
"[5 checks vóór je een occasion koopt]" and a small burnt orange arrow "→" bottom right.
```
Vervolgslides (1 tip per slide):
```
Aspect ratio 4:5. Warm paper #F5F5F0 background. Top-left a large burnt orange number "[2]".
Bold navy headline "[Check de APK-historie]". Below, a simple minimal line icon of [a document with a checkmark]
in navy. Lots of whitespace. No other text.
```

### 7.5 Probleem → oplossing (story 9:16)
```
Aspect ratio 9:16. Top half: chaotic grey desaturated illustration of a laptop screen with
many overlapping browser tabs of car websites (no real logos), slightly blurred, text "Voor".
Bottom half: the same laptop, now showing ONE clean white interface with neat car cards,
navy and burnt orange accents, crisp and calm, text "Met Carkijker".
Keep top 250px and bottom 340px free of important content (Instagram UI safe zones).
```

### 7.6 Model-spotlight (feed 4:5 of 1:1)
```
Aspect ratio 1:1. Night navy #1A1A2E background. A realistic studio-free cutout of a
[silver compact SUV] on a subtle soft reflective floor, lit by soft orange rim light #F2A074.
Above it, small uppercase label "PRIJSCHECK", bold white headline "[Kia Niro EV]".
Below the car three small white stat columns: "[€ 21.500] gem. prijs", "[312] te koop", "[−6%] dit kwartaal".
Keep the car’s original manufacturer emblem. Provided Carkijker logo bottom-left, exactly as-is.
```

### 7.7 Lifestyle / sfeer (feed 4:5 of reel-cover 9:16)
```
Aspect ratio 4:5. Cinematic realistic photo, a young Dutch couple in their 30s walking around a
[used blue station wagon] at a small outdoor dealer lot on a Dutch polder road, overcast sky,
windmill far in the background, natural candid moment, muted colors with one burnt orange
detail (a jacket). No text, no logos, leave sky area free for a headline.
```

### 7.8 Quote / tip (feed 4:5, volvlak oranje)
```
Aspect ratio 4:5. Solid burnt orange #D14413 background. Large extra-bold white headline
left-aligned: "[Vergelijk de prijs, niet de foto’s.]" Razor-sharp letters, no glow.
Provided Carkijker logo (white version) bottom-left, exactly as-is, with "carkijker.nl" next to it
in small white text. Nothing else. Swiss poster typography.
```

## 8. Werkwijze in Nano Banana

1. **Upload eerst** `carkijker-brand-board.png` (+ eventueel een eerder geslaagd beeld als tweede stijlreferentie).
2. Plak **masterblok + template**. Noem de aspect ratio expliciet.
3. **Itereer met edits, niet met nieuwe prompts:** "Keep everything identical, only change the headline to "…"" of "Make the orange accent smaller". Zo blijft de stijl consistent.
4. **Tekst:** max. ~8 woorden per beeld, altijd tussen aanhalingstekens. Prijzen en km-standen liever achteraf zelf zetten (Inter 800 in Canva/Figma).
5. **Logo altijd achteraf** of als geüploade PNG met "do not redraw".
6. **Serie bouwen:** sla het beste beeld per template op als vaste referentie ("match the style of image 2 exactly") voor visuele consistentie op je grid.
7. **Controle voor posten:**
   - [ ] Alle cijfers en labels komen uit echte data
   - [ ] Logo linksonder, 22% breed, juiste kleurversie, niet hertekend
   - [ ] Logo goed leesbaar (bij drukke foto: verloopband eronder)
   - [ ] Eén oranje accent
   - [ ] Gekrulde apostrof `’`, spelling klopt
   - [ ] Tekst scherp, geen waas
   - [ ] Grafieken hebben labels en waarden
   - [ ] Kenteken leeg en geel, met een schone EU-strook
   - [ ] Embleem: origineel bij een genoemd model, geen weggepoetste plek

## 8b. Correctieprompts

Plak in hetzelfde Gemini-gesprek, met het beeld erbij. Begin altijd met "Keep everything identical", zodat alleen het genoemde verandert.

| Probleem | Correctieprompt |
|---|---|
| Wazige tekst / halo | `Keep everything identical. Re-render all text razor-sharp with clean edges, no glow or halo, Inter ExtraBold.` |
| Logo verkeerd of hertekend | `Keep everything identical. Place the provided Carkijker logo bottom-left, exactly as-is, do not redraw it.` |
| Logo te groot of te klein | `Keep everything identical. Resize the Carkijker logo to about 22% of the image width, same position bottom-left.` |
| Logo onleesbaar op drukke foto | `Keep everything identical. Add a subtle dark navy (#1A1A2E) gradient at the very bottom of the photo, from transparent to about 60% opacity, covering only the area below the card. Keep the Carkijker logo bottom-left, two-color, exactly as-is.` |
| Logo in verkeerde kleur | `Keep everything identical. Replace the logo with the provided two-color Carkijker logo (orange "Car"), exactly as-is, same size and position.` |
| Rechte apostrof | `Keep everything identical. Replace the straight apostrophe with a curly apostrophe ’.` |
| Grafiek zonder labels | `Keep everything identical. Add a small grey label above each bar and a bold navy value at the right end of each bar: "[…]" "[…]", …` |
| Vreemd €-teken | `Keep everything identical. Fix the euro sign so it is a correct, clean € glyph in the same bold font.` |
| Zwarte schijf / weggepoetst embleem | `Keep everything identical. Remove the black disc on the grille and restore a natural front grille with the original emblem.` |
| Kenteken met rare tekens | `Keep everything identical. Make the license plate a fully blank yellow Dutch plate with a clean blue EU strip, no characters.` |
| Te veel lege ruimte | `Keep everything identical. Make the headline about 20% larger.` |

Lukt een correctie na twee pogingen niet, genereer het beeld dan opnieuw. Blijven corrigeren maakt het beeld vaak slechter.

## 9. Toon voor captions

Nuchter, direct, cijfers voorop. Je-vorm. Korte zinnen.
**Nooit:** ontdek, uniek, revolutionair, must-have, droomauto, "game changer", uitroeptekens in reeksen.

Formule: **cijfer of observatie → wat het betekent voor de koper → zachte CTA.**

```
Een Golf 7 met 80.000 km kost tussen de € 13.900 en € 17.200. Zelfde bouwjaar, zelfde motor.
Dat verschil zie je pas als je alle platforms naast elkaar zet.
Carkijker doet dat voor je, gratis → link in bio

#tweedehandsauto #occasion #autokopen #autovergelijken #carkijker
```

```
6 platforms. 51.000 auto’s. Eén zoekbalk.
Bij elke auto zie je direct of de prijs onder of boven de markt zit.
carkijker.nl
```

## 10. Bestanden

| Bestand | Wat |
|---|---|
| `carkijker-brand-board.png` | Stijlreferentie voor Nano Banana (2400×1500) |
| `carkijker-logo-{licht,donker,transparant,wit}.png` | Woordmerk |
| `bron/og-image.html` | Bron van `/og-image.jpg` (1200×630). Renderen op viewport 1200×630 en opslaan als JPEG q88 |
| `bron/*.html` | Bron van board en logo's. Aanpassen en opnieuw renderen met Playwright |
