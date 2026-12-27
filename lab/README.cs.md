# MATRIX Φ · Jak si ověřit, co síť dělá

Může minulost vztahů ovlivnit, co se stane dál? V této simulaci ano. Uzel si vybírá souseda podle podobnosti jejich historie měřené vzájemnou informací. Paměť celé sítě pak ovlivní, jak často uzel převezme sousedův bit. Nový bit se zapíše do historie a v dalším kole se všechny vazby přepočítají.

Tuto zpětnou vazbu jsme do programu vložili. Měřit můžeme, co způsobí, jak silný je její účinek a kdy zmizí. Zda obdobný mechanismus popisuje fyzický svět, zůstává otevřené.

## MATRIX v chatu

Plugin **MATRIX Φ** je zatím soukromý. Pokud k němu máš přístup, otevři [Pluginy](https://chatgpt.com/plugins), případně připoj MATRIX Φ a v chatu ho vyber přes `@`. Vyzkoušej třeba jednu z těchto zpráv.

> `@MATRIX Φ` Otoč bit uzlu 11 a porovnej výsledek s kontrolou, ve které změníš jen diagnostiku. Kdy se kopie poprvé rozejdou?

> `@MATRIX Φ` Připrav mi benchmark dvou modelů se stejným nastavením.

První pokus proběhne přímo v chatu. U druhého dostaneš odkaz na [benchmark](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=cs&mode=models). Nech jeho kartu otevřenou. Každému modelu pošli stejné zadání v samostatném čistém chatu bez pluginu a nástrojů. Odpovědi vlož zpět do původní karty a společně je vyhodnoť.

**Bez pluginu** můžeš rovnou otevřít [veřejnou laboratoř](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=cs) nebo benchmark. Po vyhodnocení benchmarku či série pokusů si stáhni JSON, zkontroluj soukromé poznámky a přilož ho do nového chatu. Zkus se zeptat „Které výsledky podporují moji předpověď a co zůstává nejisté?“

## Otoč jeden bit

1. Otevři [pokus s uzlem 11](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=cs&experiment=bit&node=11). V obou kopiích probíhají stejné náhodné tahy. V kopii B změníš poslední bit jediného uzlu.
2. Projdi první čtyři kroky. V prvních třech vytvoří obě kopie stejné nové bity. Ve čtvrtém kroku se poprvé rozejdou. Za 48 kroků se liší 583 z 1 152 porovnaných hodnot.
3. Přepni na [kontrolu diagnostiky](https://matrix-omega-a.slopedgate6.chatgpt.site/?lang=cs&experiment=sigma). Tři změněné ukazatele se do výběru bitů nevracejí. V obou kopiích se proto všech 1 152 hodnot shoduje.

## Vyzkoušej vlastní hypotézu

V [sérii pokusů](https://matrix-omega-a.slopedgate6.chatgpt.site/experiments?lang=cs) si před spuštěním vyber veličinu, směr a mez. Výchozí série začíná po 12 krocích a dalších 24 měří. U 16 dvojic se po otočení bitu lišilo v průměru 20,92 % hodnot. Orientační 95% interval je 15,19 až 26,65 %. Jednotkou pro výpočet intervalu je dvojice simulací.

Zkus také vypnout vliv paměti na kopírování. Vznikne 1 013 rozdílů z 9 216 porovnání, ale interval pro průměrný rozdíl Φ zahrnuje nulu. Vidíme tedy změnu trajektorií. Směr přínosu pro Φ zůstává neurčený.

Pro [vlastní měření](https://matrix-omega-a.slopedgate6.chatgpt.site/experiments?mode=data&lang=cs) vlož dvojice A a B do dvou sloupců. Každý řádek musí představovat samostatnou dvojici. Postupné kroky jedné časové řady tuto podmínku obvykle nesplňují.

## Porovnej AI

V [benchmarku](https://matrix-omega-a.slopedgate6.chatgpt.site/benchmark?lang=cs) můžeš porovnat dva až šest modelů nebo nastavení. Každému dej stejné zadání v čistém chatu. Zaznamenej verzi a povolené nástroje. Vlož odpovědi a porovnej, jak přesně modely odhadly pravděpodobnost změny. Nižší Brierovo skóre znamená přesnější předpovědi v této úloze. Web modely sám nevolá.

## Spusť kopii u sebe

V adresáři `lab` s Node.js 24 spusť `node scripts/reproduce.mjs`. Bez dalších balíčků zkontroluješ [referenční čísla](reference.json). Pro lokální web spusť postupně následující příkazy.

```sh
npm ci
npm test
npm run build
npm run preview
```

Na adrese, kterou vypíše Vite, přidej cestu `/observatory`. Vznikne dočasná kopie světa s ovládáním času, 14 položkami katalogu, mapou R0 až R12, párovými zkouškami a panelem Teri. Obnovení stránky začne nový běh. Teri je vnější pozorovatelka. Pro samostatný rozbor můžeš stáhnout snímek JSON.

Čtyři výchozí skupiny po šesti uzlech jsou součástí nastavení. Kolik propojených skupin naměříme při zvoleném prahu, se může v čase měnit. Úrovně R0 až R12 popisují otázky a možné testy. Dosud jsme nedoložili vznik všech úrovní ani jejich odvození z jediného principu. [Popis modelu](MODEL.md) vysvětluje jednotlivé vztahy a omezení.
