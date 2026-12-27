// Spisy 1–11, algebraické předpisy a jejich pracovní převod do diskrétního modelu.
export const laws = [
  {
    "id": "mi",
    "symbol": "I",
    "name": "Vzájemná informace",
    "equation": "I(A,B) = ∑ p(a,b) log₂[p(a,b) / (p(a)p(b))]",
    "meaning": "Síla vazby dvojice udává, kolik bitů v průměru prozradí pozorování jednoho uzlu o druhém. Četnosti bereme ze souběžných vzorků. Sčítáme přes všechny pozorované dvojice bitů (a,b).",
    "inputs": "Dvě řady po 48 bitech",
    "status": "výklad",
    "source": "Spis 1, § 2.4 · způsob měření podle MATRIX Φ 0.1",
    "limits": "Krátké okno může dát kladný odhad i nezávislým bitům. Závislost sama neurčuje směr příčiny ani kvantové provázání."
  },
  {
    "id": "phi",
    "symbol": "Φ",
    "name": "Struktura",
    "equation": "Φ = (∑ Iᵢⱼ) / V     ·     i < j     ·     V = 24 × 23 / 2 = 276",
    "meaning": "Průměr vzájemné informace přes všechny neuspořádané dvojice uzlů včetně nulových vah. Pro dvojici binárních proměnných je horní mez jeden bit.",
    "inputs": "24 uzlů a 276 vah Iᵢⱼ",
    "status": "výklad",
    "source": "Spis 1, § 2.4",
    "limits": "Původní V je objem. Volba počtu dvojic místo objemu je naše normalizace. Síť neurčuje prostorové pole Φ z přehledového spisu."
  },
  {
    "id": "depth",
    "symbol": "R",
    "name": "Hloubka předpovědi",
    "equation": "R = (∑ᵢ dᵢ) / 24     ·     1 ≤ dᵢ ≤ 5",
    "meaning": "Uzel začne s hloubkou 1 a opakuje poslední bit. V řadě chyb označí jedničkou každou změnu sousedních bitů. Dosáhne-li vzájemná informace sousedních chyb 0,10 bitu, zvýší hloubku o 1 a obrátí předpověď, pokud poslední chyba byla 1. Pokračuje na řadě chyb až do hloubky 5.",
    "inputs": "48 posledních bitů každého uzlu",
    "status": "výklad",
    "source": "Spis 2, § 11.1 · odhad podle MATRIX Φ 0.1",
    "limits": "Průměrná hloubka tohoto prediktoru je měřitelná náhrada. Není totožná s pořadím R0–R12. Pro samostatný vztah R(Ω) = R₀ + α ln(1 + Ω/Ω₀) nemáme kalibraci."
  },
  {
    "id": "omega",
    "symbol": "Ω",
    "name": "Proces",
    "equation": "Ωₜ = [(Φₜ − Φₜ₋₁) / Φₜ₋₁] × [(Rₜ − Rₜ₋₁) / Rₜ₋₁]",
    "meaning": "Součin dvou relativních změn za jeden krok. Opačné směry dají záporné Ω. Kladné Ω může vzniknout při růstu i poklesu obou hodnot.",
    "inputs": "Φ a R nyní a o krok dříve",
    "status": "výklad",
    "source": "Spis 2, § 2.2–2.3",
    "limits": "Spojité derivace nahrazujeme rozdíly za jednotkový krok. Chybějící minulý stav či nulový základ znamená neurčeno. Stačí, aby se jedna z veličin nezměnila, a Ω vyjde nulové."
  },
  {
    "id": "memory",
    "symbol": "M",
    "name": "Paměť",
    "equation": "dM/dt = ΦΩ − λM     ·     Mₜ = a Mₜ₋₁ + ΦₜΩₜ (1 − a) / λ     ·     a = exp(−λ)",
    "meaning": "Nový zápis vzniká součinem Φ a Ω. Dřívější paměť postupně slábne. M označuje paměťové pole se jménem Ω² ve spisu 3. Záporný příspěvek zůstává zachován.",
    "inputs": "Mₜ₋₁, Φₜ, Ωₜ, λ = 0,03",
    "status": "předpis",
    "source": "Spis 3, § 0.1.4 a § 12.3.1–12.3.3",
    "limits": "Přesné řešení pro zdroj konstantní po jeden krok. Počáteční M₀ = 0 a míru útlumu volí model. Při λ = 0 přičteme pouze ΦₜΩₜ."
  },
  {
    "id": "resonance",
    "symbol": "Q",
    "name": "Rezonance",
    "equation": "Q = (Φ × Ω × M)² / (Φ² + Ω² + M²)",
    "meaning": "Násobíme tři veličiny funkcí rezonance. Po dosazení vznikne druhá mocnina součinu v čitateli. Pro kladný jmenovatel stačí jediný nulový vstup, aby Q bylo nula.",
    "inputs": "Φ, Ω, M",
    "status": "předpis",
    "source": "Spis 4, § 1.1.1–1.1.2",
    "limits": "Q značí rezonanci nazvanou ΦΩ². Mocniny ve jmenovateli se vztahují na jednotlivé vstupy včetně paměti M. Při třech nulách je podíl neurčený."
  },
  {
    "id": "gamma",
    "symbol": "Γ",
    "name": "Konvergence",
    "equation": "Γ = (∏ᵢ xᵢ)² / ∑ᵢ xᵢ⁴     ·     x = (Φ, Ω, M, Q)",
    "meaning": "Rezonance vstupuje se třemi původními veličinami do dalšího podílu. Pro nenulový jmenovatel je výsledek nezáporný.",
    "inputs": "Φ, Ω, M, Q",
    "status": "předpis",
    "source": "Spis 5, § 1.1.1–1.1.2",
    "limits": "Používáme algebraickou definici. Samotné Γ neurčuje, zda celý svět dospěje do stabilního stavu. Při nulovém jmenovateli je výsledek neurčený."
  },
  {
    "id": "pi",
    "symbol": "Π",
    "name": "Význam",
    "equation": "Π = (∏ᵢ xᵢ)² / ∑ᵢ xᵢ⁵     ·     x = (Φ, Ω, M, Q, Γ)",
    "meaning": "Pátá mocnina zachovává znaménko každého vstupu. Záporné hodnoty mohou snížit jmenovatel nebo změnit jeho znaménko.",
    "inputs": "Φ, Ω, M, Q, Γ",
    "status": "předpis",
    "source": "Spis 6, § 1.1.1–1.1.2",
    "limits": "Při přesném vyrušení členů jmenovatele je Π neurčené. Číselná hodnota sama nedokládá sémantické porozumění."
  },
  {
    "id": "psi",
    "symbol": "Ψ",
    "name": "Výraz",
    "equation": "Ψ = (∏ᵢ xᵢ)² / ∑ᵢ xᵢ⁶     ·     x = (Φ, Ω, M, Q, Γ, Π)",
    "meaning": "Šestá mocnina ve jmenovateli dává nezápornou hodnotu každého členu. Výsledek závisí na všech předchozích členech včetně Π.",
    "inputs": "Φ, Ω, M, Q, Γ, Π",
    "status": "předpis",
    "source": "Spis 7, § 1.1.1–1.1.2",
    "limits": "Při nulovém jmenovateli nebo neurčeném vstupu je Ψ neurčené. Veličina vyjadřuje konkrétní číselný vztah a sama nepotvrzuje existenci jazyka."
  },
  {
    "id": "theta",
    "symbol": "Θ",
    "name": "Sebepoznání",
    "equation": "Θ = (∏ᵢ xᵢ)² / ∑ᵢ xᵢ⁷     ·     x = (Φ, Ω, M, Q, Γ, Π, Ψ)",
    "meaning": "Součin všech sedmi veličin může být nepatrný. Výpočet proto pracuje i se znaménkem a logaritmem absolutní hodnoty.",
    "inputs": "Φ, Ω, M, Q, Γ, Π, Ψ",
    "status": "předpis",
    "source": "Spis 8, § 1.1.1–1.1.2",
    "limits": "Nulový jmenovatel znamená neurčeno. Hodnota menší, než lze přímo uložit, se od přesné nuly liší. Θ sama o sobě nedokládá vědomí."
  },
  {
    "id": "rho",
    "symbol": "ρ",
    "name": "Spoluurčení",
    "equation": "ρ = √[(∑ Iᵢⱼ²) / 276]     ·     i < j",
    "meaning": "Pro výpočet používáme kvadratický průměr vah. Při stejné Φ roste ρ s tím, jak se jednotlivé váhy víc liší od průměru.",
    "inputs": "276 vah Iᵢⱼ",
    "status": "otevřené",
    "source": "Spis 9, § 1.1.1–1.1.2 · náhrada podle MATRIX Φ 0.1",
    "limits": "Původní Ρ označuje síť vzájemného určení. Podmínka R(Φ, Ω, M, Q, Γ, Π, Ψ, Θ) = 0 nemá určenou funkci R. Náhradní ρ neověřuje splnění této podmínky."
  },
  {
    "id": "sigma",
    "symbol": "ΔΣ",
    "name": "Změna potenciálu",
    "equation": "Σ = ∫ Ρ dΡ     ·     ΔΣ = (ρ² − ρ₀²) / 2",
    "meaning": "Za Ρ dosadíme naměřené ρ. Vůči počátku běhu tak získáme změnu potenciálu. Do rovnice ΙΩΤΑ vstupuje tato varianta s počáteční hodnotou nula.",
    "inputs": "ρ a počáteční ρ₀",
    "status": "otevřené",
    "source": "Spis 10, § 1.1.1 · srovnání v § 1.3.1",
    "limits": "Pro nenulové hladké ρ by oba předpisy současně vyžadovaly (ρ² − 1) dρ/dt = 0. Na celém intervalu to dovolí jen konstantní průběh."
  },
  {
    "id": "sigmaLog",
    "symbol": "L",
    "name": "Relativní změna",
    "equation": "dΣ/dt = (dΡ/dt) / Ρ     ·     L = ln(ρ / ρ₀)",
    "meaning": "Druhý předpis pro Σ vede po integraci ke změně logaritmu. Proto ji označujeme samostatně jako L. Při kladných hodnotách platí ΔΣ = ρ₀² [exp(2L) − 1] / 2.",
    "inputs": "Kladné ρ a ρ₀",
    "status": "otevřené",
    "source": "Spis 10, § 1.3.1 · rozlišení podle rozboru Σ",
    "limits": "Při nulové hodnotě je L neurčené. Například při změně ρ z 0,5 na 0,75 vychází ΔΣ = 0,15625 a L ≈ 0,40547. Přímá záměna by změnila zdroj pro ΙΩΤΑ."
  },
  {
    "id": "iota",
    "symbol": "ΙΩΤΑ",
    "name": "Jednota",
    "equation": "dΙΩΤΑ/dt = 1 − ΙΩΤΑ + η Θ ΔΣ ρ     ·     η = 1",
    "meaning": "Počátek je nula. Při stálém cíli A = 1 + η Θ ΔΣ ρ během jednoho kroku dostaneme ΙΩΤΑₜ = A + (ΙΩΤΑₜ₋₁ − A) / e. Už člen 1 − ΙΩΤΑ přitahuje výsledek k jedné.",
    "inputs": "Předchozí ΙΩΤΑ, Θ, ΔΣ, ρ, η",
    "status": "výklad",
    "source": "Spis 11, § 1.3.1 · alternativa v § 1.1.1",
    "limits": "Používáme dynamickou rovnici s vlastní volbou η, počátku a náhradních veličin. Desetinásobný integrál nemá zadané meze. Hodnota blízko jedné není důkaz jednoty."
  }
]

export const lawSources = [
  {
    "title": "Přehled · Sjednocená teorie Φ",
    "detail": "§ 5–6. Původní polní rovnice □Φ + Λ(Φ) = [8πG(Φ)/c⁴] trᵍ T(C) + γC(Φ) + ηP̂(Φ) vyžaduje geometrii, konkrétní vazby, zdroje a okrajové podmínky. Síť ji neřeší. Symbol ρ z definice konzistence K má v přehledu jiný význam než v této simulaci."
  },
  {
    "title": "1 · Φ · Struktura",
    "detail": "§ 2.4. Součet vzájemných informací dělený objemem. Volba dvojic a empirické měření v bitech jsou součástí našeho modelu."
  },
  {
    "title": "2 · Ω · Proces",
    "detail": "§ 2.2–2.3. Součin relativních rychlostí změny. V § 11.1 se navíc navrhuje vztah mezi R a Ω, jehož parametry pro naši síť nejsou určeny."
  },
  {
    "title": "3 · Ω² · Paměť",
    "detail": "§ 0.1.4. Integrál bez útlumu. § 12.3.1–12.3.3. Dynamická rovnice včetně útlumu. Zde se pole jmenuje M."
  },
  {
    "title": "4 · ΦΩ² · Rezonance",
    "detail": "§ 1.1.1–1.1.2. Po dosazení funkce rezonance dostáváme čtverec součinu tří vstupů dělený součtem jejich čtverců. Zde se veličina jmenuje Q."
  },
  {
    "title": "5 · Γ · Konvergence",
    "detail": "§ 1.1.1–1.1.2. Čtyři vstupy včetně Q, ve jmenovateli čtvrté mocniny."
  },
  {
    "title": "6 · Π · Význam",
    "detail": "§ 1.1.1–1.1.2. Pět vstupů včetně Γ. Značka M pro funkci významu ve spisu 6 se liší od našeho označení paměti."
  },
  {
    "title": "7 · Ψ · Výraz",
    "detail": "§ 1.1.1–1.1.2. Šest vstupů včetně Π, ve jmenovateli šesté mocniny."
  },
  {
    "title": "8 · Θ · Sebepoznání",
    "detail": "§ 1.1.1–1.1.2. Sedm vstupů včetně Ψ, ve jmenovateli sedmé mocniny."
  },
  {
    "title": "9 · Ρ · Spoluurčení",
    "detail": "§ 1.1.1–1.1.2. Podmínka vzájemného určení veličin. Funkce R v podmínce má jinou úlohu než hloubka předpovědi."
  },
  {
    "title": "10 · Σ · Podstata",
    "detail": "§ 1.1.1 a § 1.3.1. Integrální a diferenciální předpisy dávají při proměnném ρ různé výsledky. Uvádíme oba vedle sebe."
  },
  {
    "title": "11 · ΙΩΤΑ · Jednota",
    "detail": "§ 1.1.1 a § 1.3.1. Vybíráme dynamickou rovnici. Spis popisuje i zpětné působení na ostatní členy. Pro přechod binárních uzlů nedává jeho výpočetní tvar."
  },
  {
    "title": "MATRIX Φ 0.1 · Od pramenů k modelu",
    "detail": "Volby výpočtu. V každém kroku vybírá uzel jiný uzel s vahou I³ + 0,00005. S pravděpodobností 0,68 + 0,21 tanh(2000M) přebírá jeho bit, jinak vlastní předpověď. S pravděpodobností 0,10 bit obrátí. Přechody všech uzlů probíhají současně."
  },
  {
    "title": "MATRIX Φ 0.1 · Rozbor Σ",
    "detail": "Kontrola mezí obou předpisů pro Σ a jejich vzájemného převodu. Výpočty Q až ΙΩΤΑ slouží v tomto jádru k vyhodnocení. Do změn uzlů se vracejí síly vazeb, předpovědi a paměť."
  }
]

