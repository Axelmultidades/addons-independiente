export const DEV_MODE = false;

export const DAY_MS = 86_400_000;
// Corte diario a las 18:00 Bolivia (UTC-4).
export const DAY_RESET_OFFSET_MS = 22 * 60 * 60 * 1000;

export const ALLOWED_OWNERS = [];

export const PHASE_DAYS = [0, 3, 7, 14];
export const PHASE_NAMES = ["Arranque", "Frontera", "Asedio", "Abismo y Cielos"];

export const SPAWN_PROTECT_RADIUS = 64;
export const MAX_PRIVATE_PINS = 15;
export const SLEEP_PERCENT = 0.4;

export const ITEM_META = {
  "realm_modpack:diario_servidor": {
    icon: "textures/items/diario_servidor",
    rarity: "§eGuía",
    summary: "Abre el radar táctico, mapa 2D, pines privados y estado real del servidor.",
    lore: [
      "§7Guía oficial del Realm",
      "§bUsar: §fRadar, Mapa 2D y Pines",
      "§eEstado automático por días reales",
    ],
  },
  "realm_modpack:hoja_cazador": {
    icon: "textures/items/hoja_cazador",
    rarity: "§9Raro",
    summary: "Espada de caza ágil: inflige +5 de daño extra a Hostiles Élites y permite embestir.",
    lore: [
      "§9Rareza: Raro §8| §7Daño base: 7",
      "§bPasiva: §f+5 daño contra Élites",
      "§eUsar: §fEmbestida frontal + Velocidad II (CD 6s)",
    ],
  },
  "realm_modpack:escudo_choque": {
    icon: "textures/items/escudo_choque",
    rarity: "§9Raro",
    summary: "Libera una onda de choque que repele monstruos cercanos y otorga Resistencia II.",
    lore: [
      "§9Rareza: Raro §8| §7Mano principal o secundaria",
      "§eUsar: §fOnda repulsiva 7m + Resistencia II",
      "§7Enfriamiento: 8s",
    ],
  },
  "realm_modpack:arco_escarcha": {
    icon: "textures/items/arco_escarcha",
    rarity: "§5Épico",
    summary: "Arco real tensable: dispara flechas de escarcha que explotan en hielo al impactar.",
    lore: [
      "§5Rareza: Épico §8| §7Arco real con flechas",
      "§eMantén Usar: §fTensa y dispara flecha glacial",
      "§7Impacto en área (3.5m): Lentitud III + Debilidad",
    ],
  },
  "realm_modpack:amuleto_vitalidad": {
    icon: "textures/items/amuleto_vitalidad",
    rarity: "§5Épico",
    summary: "Regeneración pasiva en mano secundaria y pulso curativo con Absorción II e Ignífugo.",
    lore: [
      "§5Rareza: Épico §8| §7Pasiva en mano secundaria",
      "§bPasiva: §fRegeneración I constante",
      "§eUsar: §fPulso vital (Absorción II + Regen II) · CD 20s",
    ],
  },
  "realm_modpack:espada_matadragones": {
    icon: "textures/items/espada_matadragones",
    rarity: "§6Mítico",
    summary: "Hoja legendaria: +12 daño a dragones; al usar lanza aliento frontal y cae un rayo donde miras.",
    lore: [
      "§6Rareza: Mítico §8| §7Daño base: 9",
      "§bPasiva: §f+12 daño a Dragones · +6 a Jefes",
      "§eUsar: §fAliento frontal + Rayo en mira · CD 10s",
    ],
  },
  "realm_modpack:hoja_marchita": {
    icon: "textures/items/hoja_marchita",
    rarity: "§6Mítico",
    summary: "Aplica Descomposición II al golpear y dispara una Calavera Wither que drena vida.",
    lore: [
      "§6Rareza: Mítico §8| §7Daño base: 8",
      "§bPasiva: §fDescomposición II + Debilidad",
      "§eUsar: §fDispara Calavera Wither + robo vida · CD 8s",
    ],
  },
  "realm_modpack:maza_sonica": {
    icon: "textures/items/maza_sonica",
    rarity: "§6Mítico",
    summary: "Dispara un rayo sónico del Warden de 18m que atraviesa y destruye bloques en esa dirección.",
    lore: [
      "§6Rareza: Mítico §8| §7Daño base: 9",
      "§bPasiva: §fRalentiza al impactar",
      "§eUsar: §fBoom Sónico 18m (destruye bloques) · CD 10s",
    ],
  },
  "realm_modpack:piedra_enlace": {
    icon: "textures/items/piedra_enlace",
    rarity: "§5Viaje",
    summary: "Crea un nodo de teletransporte privado o público sincronizado con tu radar.",
    lore: [
      "§5Reliquia de Viaje (No crafteable)",
      "§eUsar en suelo: §fColocar piedra de enlace",
      "§7Agachado + Usar: Recoger piedra",
    ],
  },
  "realm_modpack:pergamino_retorno": {
    icon: "textures/items/pergamino_retorno",
    rarity: "§bViaje",
    summary: "Teletransporta tras 3s de canalización al Spawn o a cualquier Piedra accesible.",
    lore: [
      "§bConsumible de Viaje (No crafteable)",
      "§eUsar: §fElegir destino (cancela si te mueves/dañan)",
    ],
  },
  "realm_modpack:catalizador_jefe": {
    icon: "textures/items/catalizador_jefe",
    rarity: "§cRitual",
    summary: "Invoca un jefe competitivo en un Altar Antiguo o en terreno abierto lejos del spawn.",
    lore: [
      "§cCatalizador Ritual (No crafteable)",
      "§eUsar: §fElegir jefe según fase real del Realm",
    ],
  },
  "realm_modpack:caja_navidad": {
    icon: "textures/items/caja_navidad",
    rarity: "§aFestivo",
    summary: "Otorga monedas de temporada, Ponche Invernal y posibilidad de manzana dorada.",
    lore: [
      "§aBotín Festivo Invernal",
      "§eUsar: §fAbrir recompensa aleatoria",
    ],
  },
  "realm_modpack:ponche_invernal": {
    icon: "textures/items/ponche_invernal",
    rarity: "§eConsumible",
    summary: "Bebida caliente con Velocidad, Resistencia y Regeneración breve para expediciones.",
    lore: [
      "§eBebida de Expedición",
      "§eUsar: §fVelocidad 45s + Resistencia 30s + Regen",
    ],
  },
  "realm_modpack:trineo": {
    icon: "textures/items/trineo",
    rarity: "§bVehículo",
    summary: "Trineo tirado por tu lobo domesticado; sube bloques enteros al avanzar.",
    lore: [
      "§bVehículo Invernal",
      "§eUsar: §fColocar y enganchar lobo de pie",
    ],
  },
};

export const SHOP_CATALOG = [
  // Provisiones y Navidad
  { id: "minecraft:cooked_beef", name: "Filete x8", count: 8, price: 8, phase: 0, category: "provisiones", icon: "textures/items/beef_cooked", desc: "Comida sólida para exploraciones largas." },
  { id: "minecraft:arrow", name: "Flechas x24", count: 24, price: 10, phase: 0, category: "provisiones", icon: "textures/items/arrow", desc: "Munición para arcos y Arco de Escarcha." },
  { id: "minecraft:golden_apple", name: "Manzana Dorada x2", count: 2, price: 24, phase: 0, category: "provisiones", icon: "textures/items/apple_golden", desc: "Curación de emergencia en combates contra élites." },
  { id: "realm_modpack:ponche_invernal", name: "Ponche Invernal x2", count: 2, price: 16, phase: 0, category: "provisiones", icon: "textures/items/ponche_invernal", desc: "Buff de velocidad, resistencia y regeneración." },
  { id: "realm_modpack:caja_navidad", name: "Caja Festiva Invernal", count: 1, price: 45, phase: 1, category: "provisiones", icon: "textures/items/caja_navidad", desc: "Contiene monedas, ponches y chance de manzana dorada." },

  // Viaje y Catalizadores
  { id: "realm_modpack:catalizador_jefe", name: "Catalizador de Jefe", count: 1, price: 75, phase: 1, category: "viaje", icon: "textures/items/catalizador_jefe", desc: "Invoca Frostbite Alfa, Wither, Warden o Dragones según fase." },
  { id: "realm_modpack:piedra_enlace", name: "Piedra de Enlace", count: 1, price: 140, phase: 2, category: "viaje", icon: "textures/items/piedra_enlace", desc: "Nodo permanente de teletransporte privado o público." },
  { id: "realm_modpack:pergamino_retorno", name: "Pergamino de Retorno x2", count: 2, price: 55, phase: 2, category: "viaje", icon: "textures/items/pergamino_retorno", desc: "Viaje instantáneo tras 3s de canalización segura." },

  // Arsenal y Reliquias
  { id: "realm_modpack:hoja_cazador", name: "Hoja del Cazador [Raro]", count: 1, price: 90, phase: 1, category: "arsenal", icon: "textures/items/hoja_cazador", desc: "+5 daño a Élites y embestida rápida frontal." },
  { id: "realm_modpack:escudo_choque", name: "Escudo de Choque [Raro]", count: 1, price: 85, phase: 1, category: "arsenal", icon: "textures/items/escudo_choque", desc: "Onda de choque repulsiva + Resistencia II." },
  { id: "realm_modpack:arco_escarcha", name: "Arco de Escarcha [Épico]", count: 1, price: 220, phase: 2, category: "arsenal", icon: "textures/items/arco_escarcha", desc: "Rayo glacial perforante que congela hasta 3 enemigos." },
  { id: "realm_modpack:amuleto_vitalidad", name: "Amuleto de Vitalidad [Épico]", count: 1, price: 200, phase: 2, category: "arsenal", icon: "textures/items/amuleto_vitalidad", desc: "Regeneración pasiva en mano secundaria + pulso vital." },
  { id: "realm_modpack:espada_matadragones", name: "Espada Matadragones [Mítico]", count: 1, price: 620, phase: 3, category: "arsenal", icon: "textures/items/espada_matadragones", desc: "+12 daño a Dragones e invoca tormenta de rayos." },
  { id: "realm_modpack:hoja_marchita", name: "Hoja Marchita [Mítico]", count: 1, price: 580, phase: 3, category: "arsenal", icon: "textures/items/hoja_marchita", desc: "Descomposición II y pulso que drena vida en área." },
  { id: "realm_modpack:maza_sonica", name: "Maza Sónica [Mítico]", count: 1, price: 600, phase: 3, category: "arsenal", icon: "textures/items/maza_sonica", desc: "Explosión sónica devastadora de 9m con cráter controlado." },
];

export const CONTRACTS = [
  { key: "elites", label: "Derrotar 5 hostiles élites", goal: 5, reward: 40 },
  { key: "blood_moon", label: "Derrotar 10 refuerzos de Luna de Sangre", goal: 10, reward: 55 },
  { key: "boss", label: "Participar en la derrota de 1 jefe", goal: 1, reward: 85 },
];

export const BOSS_DEFS = {
  frostbite_alfa: {
    typeId: "realm_modpack:frostbite_alfa",
    name: "§bFrostbite Alfa",
    tag: "srv_boss_frostbite",
    minPhase: 1,
    baseHp: 160,
    coins: 55,
    desc: "Coloso glacial que congela en área. Suelta equipo Raro y cajas festivas.",
    drops: [
      { item: "realm_modpack:hoja_cazador", chance: 0.14, rarity: "§9Raro" },
      { item: "realm_modpack:escudo_choque", chance: 0.14, rarity: "§9Raro" },
      { item: "realm_modpack:caja_navidad", chance: 0.3, rarity: "§aFestivo" },
    ],
  },
  wither_ceniza: {
    typeId: "realm_modpack:wither_ceniza",
    name: "§8Wither de Ceniza",
    tag: "srv_boss_wither",
    minPhase: 2,
    baseHp: 280,
    coins: 110,
    desc: "Jefe volador con ráfagas explosivas controladas (lejos del spawn). Suelta Hoja Marchita.",
    drops: [
      { item: "realm_modpack:hoja_marchita", chance: 0.05, rarity: "§6MÍTICO" },
      { item: "realm_modpack:amuleto_vitalidad", chance: 0.1, rarity: "§5Épico" },
      { item: "realm_modpack:pergamino_retorno", chance: 0.25, rarity: "§bViaje" },
    ],
  },
  warden_abismo: {
    typeId: "realm_modpack:warden_abismo",
    name: "§3Warden del Abismo",
    tag: "srv_boss_warden",
    minPhase: 3,
    baseHp: 340,
    coins: 145,
    desc: "Guardián blindado de oscuridad y boom sónico. Suelta Maza Sónica.",
    drops: [
      { item: "realm_modpack:maza_sonica", chance: 0.05, rarity: "§6MÍTICO" },
      { item: "realm_modpack:arco_escarcha", chance: 0.1, rarity: "§5Épico" },
      { item: "realm_modpack:piedra_enlace", chance: 0.08, rarity: "§5Viaje" },
    ],
  },
  dragon_errante: {
    typeId: "realm_modpack:dragon_errante",
    name: "§5Dragón Errante",
    tag: "srv_boss_dragon",
    minPhase: 3,
    baseHp: 360,
    coins: 180,
    desc: "Dragón del Overworld en 3 variantes elementales (Escarcha, Ceniza, Ancestral).",
    variants: [
      { key: "escarcha", title: "§bDragón de Escarcha", hpBonus: 0, effect: "slowness" },
      { key: "ceniza", title: "§cDragón de Ceniza", hpBonus: 40, effect: "wither" },
      { key: "ancestral", title: "§5Dragón Ancestral", hpBonus: 80, effect: "weakness" },
    ],
    drops: [
      { item: "realm_modpack:espada_matadragones", chance: 0.05, rarity: "§6MÍTICO" },
      { item: "realm_modpack:arco_escarcha", chance: 0.12, rarity: "§5Épico" },
      { item: "realm_modpack:piedra_enlace", chance: 0.1, rarity: "§5Viaje" },
    ],
  },
};
