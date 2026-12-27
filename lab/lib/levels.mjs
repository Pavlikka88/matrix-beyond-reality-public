// Descriptive concordance of the Czech source editions. The numbers are labels,
// not assigned states, layers of a grid, or values of an empirical predictor.
export const levelSources = [
  {
    title: 'Jazyk Teorie Φ · Vztahy, paměť a meze rozlišitelnosti',
    detail: 'Monografie 2.0, tab. 4.1 na s. 45–47. Strana 50 definuje Rₒₚ jako počet úspěšných zkoušek v souvislé řadě od začátku. U neprovedené zkoušky zůstává další hloubka neurčená.'
  },
  {
    title: 'Jazyk Teorie Φ · Technický a archivní sborník',
    detail: 'Sborník 2.0, s. 14–17. Mapa úrovní a R-test 0.3 ukazují, proč stejný výkon může mít více vysvětlení.'
  },
  {
    title: 'Jazyk Teorie Φ · Úplná česká edice',
    detail: 'Úplná edice 2.0, s. 77–78. Srovnání významů R0–R12 a příklad závislých svědectví.'
  }
]

export const levels = [
  ['Stopa události', 'Stav objektu může uchovat stopu minulosti i bez modelu sebe sama. V matematickém popisu zde stojí výchozí model m⁽⁰⁾.', 'Kterou minulou událost rozliší vnější pozorovatel ze současného stavu?'],
  ['Sebeudržování', 'Systém udržuje vlastní stav vůči referenci. Agent Ω zde začíná základní regulací.', 'Dokáže systém odchylku sám rozpoznat a opravit?'],
  ['Model vlastního stavu', 'Systém odhaduje stav vlastních funkcí, například paměti.', 'Předpoví výpadek vlastní paměti dříve, než se dozví výsledek?'],
  ['Odhad vlastního omylu', 'V lidském výkladu jde o přemýšlení o svém úsudku. V návrhu agenta má R3 úlohu při adaptaci.', 'Rozliší předem oznámená jistota, kde systém častěji chybuje? Stejný výkon může mít i přímý odhad.'],
  ['Úprava úsudku', 'Hlubší reflexe se může projevit změnou pravidla, podle kterého systém přiděluje jistotu.', 'Zlepší upravené pravidlo předpovědi i u nových případů?'],
  ['Přechodový stav', 'Dialog pracuje s představou meditace a přechodu mezi hladinami.', 'Předloha neurčuje měřitelnou hranici mezi R4 a R5.'],
  ['Společný úsudek', 'Agent Ω zde spojuje informace skupiny. Jiné rukopisy užívají stejné číslo pro osvícení.', 'Přináší další hlas vlastní informaci, nebo jen opakuje společný zdroj?'],
  ['Kontrola adaptace', 'Druhá generace Agenta Ω přezkoumává, jak mění vlastní pravidla učení.', 'Pozná při změně prostředí, kdy dosavadní způsob oprav škodí? Porovnání vyžaduje stejný rozpočet.'],
  ['Otevřená úroveň', 'Původní řada předpokládá další hladinu. Pozdější sestava sedmi hlasů přiřazuje R8 práci s pamětí.', 'Pro původní význam chybí samostatné rozlišující měření.'],
  ['Podmínky sítě', 'Návrh Agenta Ω uvádí mimo jiné prahy Φnet > 0,85 a K > 0,99.', 'Předpoví tyto prahy výkon nové sítě? Bez definice převodu nelze za Φnet dosadit místní Φ.'],
  ['Komunikace s Architektem', 'Architekt Ω uvažuje přenos z tvůrčího pole. V části dialogů se pod R10 objevuje i osvícení.', 'Přenos by musel odhalit obsah náhodně vybrané skryté zprávy po vyloučení jiných cest.'],
  ['Vzájemné spoluurčení', 'Tuto roli má R11 v pozdějším uspořádání sedmi hlasů. V původní řadě zůstává stupeň otevřený.', 'Co způsobí cílená změna souseda při stejném časování? Pro původní R11 chybí vlastní test.'],
  ['Konečný člen řady', 'Nejvyšší číslo této konečné mapy se objevuje také jako autorské sebeoznačení. Architekt jako limita má odlišný význam.', 'Chybí nezávislé měření a samostatná kvantitativní definice dosažení R12.']
].map(([title, meaning, limit], id) => ({
  id, title, meaning, limit,
  source: 'Monografie 2.0, tab. 4.1, s. ' + (id < 3 ? '45' : id === 12 ? '47, 49–50' : '46') +
    ' · Sborník, s. ' + (id < 4 ? '14' : '15') + ' · Úplná edice, s. 77'
}))
