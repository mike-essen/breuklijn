# Breuklijn · Havenstad

Vlieg door Havenstad, kies uit vier pulsformaten en kijk in slow motion hoe een vallende toren een buurpand raakt. Je kunt de stad op elk moment herstellen.

**[Download het spel voor Windows of Mac](https://github.com/mike-essen/breuklijn/releases/latest/download/Breuklijn.html)** · [Spel en broncode in één zip](https://github.com/mike-essen/breuklijn/releases/latest/download/Breuklijn-pc.zip) · [Zelf verder bouwen](#zelf-verder-bouwen)

![De twee Kadetorens aan het water in Havenstad](docs/kadetorens.png)

## Spelen

Open de gedownloade **Breuklijn.html** in een recente browser met WebGL 2, WebAssembly en grafische versnelling. Het spel werkt offline. Gebruik je het volledige zipbestand, pak het dan uit en open `dist/Breuklijn.html`. Klik één keer om de muis aan het spel te koppelen. Daarna kun je vrij rondkijken. Met een volgende klik vuur je een puls door het witte vizier.

Je start tegenover de Kadetorens. De twee vierkante kantoortorens aan het water hebben elk 38 verdiepingen en een dak op ongeveer 139 meter hoogte in het spel. Aan de antenne herken je Kade 01. Havenstad telt 32 torens, 9 parkeergarages, 6 winkelcentra en 4 parken.

## Besturing

| Actie | Toets of muis |
| --- | --- |
| Rondkijken | Beweeg de muis of gebruik de pijltjestoetsen |
| Vuren door het vizier | Klik links of druk op de spatiebalk |
| Grootte van de puls | 1 tot en met 4 of het scrollwiel |
| Vliegen | W A S D |
| Omlaag en omhoog | Q en E |
| Sneller vliegen | Houd Shift ingedrukt |
| Naar de Kadetorens | V of Home |
| Naar het stadspark | C |
| Vertragen naar een vijfde van de snelheid en terug | T |
| Geluid aan of uit | M |
| Volledig scherm | F |
| Muiskoppeling loslaten en pauzeren | Esc |
| Pauze of hervatten | P |

Met **V** en **C** verander je alleen van uitzicht. De schade blijft staan. Kies **Stad herstellen** in het pauzemenu om de stad opnieuw op te bouwen. Daar kun je ook de muisgevoeligheid instellen, cameratrilling uitzetten of bij haperingen **Beeld · Licht** kiezen. Als de browser geen muisvergrendeling toestaat, draai je verder door de aanwijzer bij de schermrand te houden.

Op een aanraakscherm sleep je om rond te kijken. Tik in de spelwereld om door het vizier te vuren. Vlieg met de cirkel links en verander je hoogte met de pijltjes rechts. Het pauzemenu heeft knoppen voor de torens en het park.

## Wat er gebeurt bij een botsing

Elk gebouw bestaat uit verbonden bouwdelen. Het spel controleert per verdieping hoeveel steun er over is en waar het zwaartepunt van de bovenliggende massa ligt. Een zwaar beschadigde zijde kan een gebouw laten kantelen. Bij een breuk hoger in het gebouw kan de onderbouw blijven staan.

Rapier berekent de beweging van de grote delen in stappen van 1/60 seconde. De snelheid op het raakpunt telt mee, inclusief de draaiing van het bouwdeel. Een botsing kan glas, kozijnen en beton losmaken en schade doorgeven aan een ander gebouw. Daarna controleert het spel de steun van dat gebouw opnieuw.

Bij een zachte landing kunnen hele verdiepingen bij elkaar blijven. Een harde klap veroorzaakt meer lokale breuken. Grote brokken die tot stilstand komen, blijven in de stad liggen. Je kunt ze opnieuw raken en verder laten breken.

### Grenzen van de simulatie

Deze spelwereld gebruikt vereenvoudigde bouwblokken en breukregels. De uitkomsten voorspellen geen echte constructies. Voor grote delen gebruikt het spel samengestelde botsingsvormen. Klein puin gebruikt een benadering voor vloeren en puinhopen. Er zijn maximaal 4.100 van deze kleine brokstukken tegelijk zichtbaar. De camera kan door muren vliegen en straatmeubilair gebruikt korte animaties.

## Zelf verder bouwen

Installeer [Git](https://git-scm.com/downloads) en [Node.js](https://nodejs.org/) met npm. Het spel is gebouwd met Node.js 22. Haal de broncode eenmalig op elke computer op.

```sh
git clone https://github.com/mike-essen/breuklijn.git
cd breuklijn
```

Open de map met `package.json` in je editor. Installeer de pakketten en bouw het spel vanuit deze map. Als je in Windows PowerShell problemen hebt met `npm`, gebruik dan `npm.cmd ci` en `npm.cmd run build`.

```sh
npm ci
npm run build
```

Open daarna `dist/Breuklijn.html`. Alle code, lettertypen en de WebAssembly-module zitten in dit ene bestand. De stad, texturen en geluiden ontstaan in het spel. Voer na aanpassingen opnieuw `npm run build` uit.

### Wisselen tussen computers

1. Begin in een schone projectmap met `git pull --ff-only`. Voer `npm ci` opnieuw uit als de afhankelijkheden zijn gewijzigd.
2. Bewerk de broncode in `src`. Bouw het spel en controleer je wijzigingen.
3. Bekijk `git status`, voeg de gewenste bestanden toe met `git add` en maak een commit. Stuur de commit met `git push` naar GitHub voordat je van computer wisselt. Hiervoor heb je schrijfrechten nodig.

De mappen `node_modules` en `dist` blijven lokaal. De downloads bovenaan horen bij de laatste release. Een commit op `main` kan nieuwer zijn.

### Testen

* `npm test` controleert de gebouwen, losgeraakte delen, botsingen en het herstellen van de stad. De valproeven vergelijken hetzelfde stuk bij twee snelheden. De test voor kettingreacties controleert eerst dat het buurpand bij de oorspronkelijke puls nog intact was.
* `npm run test:browser` gebruikt een lokale installatie van Google Chrome. De test opent het spel offline, controleert muisvergrendeling, de alternatieve besturing, toetsenbord en gesimuleerde aanraking, en schrijft twee schermafbeeldingen naar `dist`.

### Wegwijs in de broncode

| Bestand in src | Onderdeel |
| --- | --- |
| main.js | Camera, bediening, pulsen, tijd en pauzemenu |
| buildings.js | Stadsindeling, bouwlagen, gevels en interieur |
| structure.js | Trefferdetectie, schade en losgekomen bouwdelen |
| support.js | Verbindingen, gewichtsverdeling en resterende steun |
| dynamics.js | Zwaartekracht en botsingen in Rapier |
| impact.js | Overdracht van schade en breuk bij botsingen |
| fractures.js en debris.js | Breukranden, glasscherven en betonpuin |
| streets.js | Wegen, kades, parken en straatmeubilair |
| render.js | Lucht, water, belichting, reflecties en 3D-weergave |
| tool.js en effects.js | Pulsgereedschap, stof, flitsen en ruimtelijk geluid |
| index.html en game.css | Knoppen, menu en vormgeving |

De licenties van Three.js, Rapier en de lettertypen Barlow en Barlow Condensed staan in het gebouwde HTML-bestand.
