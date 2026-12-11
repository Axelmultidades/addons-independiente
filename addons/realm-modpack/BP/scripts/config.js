export const DEV_MODE = false;

export const DAY_MS = 86_400_000;
// Corte diario a las 18:00 Bolivia (UTC-4).
export const DAY_RESET_OFFSET_MS = 22 * 60 * 60 * 1000;

// Lista opcional de gamertags autorizados para emergencias; si queda vacía, se fija el primer Operator que abra emergencias.
export const ALLOWED_OWNERS = [];

export const PHASE_DAYS = [0, 3, 7, 14];
export const PHASE_NAMES = ["Arranque", "Frontera", "Asedio", "Abismo y Cielos"];

export const SPAWN_PROTECT_RADIUS = 64;
export const MAX_PRIVATE_PINS = 15;
export const SLEEP_PERCENT = 0.4;

export const SHOP_CATALOG = [
  // Fase 0: utilidades básicas, nunca ítems OP al inicio.
  { id: "minecraft:cooked_beef", name: "Filete x8", count: 8, price: 8, phase: 0 },
  { id: "minecraft:torch", name: "Antorchas x32", count: 32, price: 6, phase: 0 },
  { id: "minecraft:arrow", name: "Flechas x24", count: 24, price: 10, phase: 0 },
  { id: "realm_modpack:ponche_invernal", name: "Ponche Invernal x2", count: 2, price: 16, phase: 0 },
  // Fase 1: Tier Raro y utilidades de exploración.
  { id: "realm_modpack:hoja_cazador", name: "§9Hoja del Cazador [Raro]", count: 1, price: 90, phase: 1 },
  { id: "realm_modpack:escudo_choque", name: "§9Escudo de Choque [Raro]", count: 1, price: 85, phase: 1 },
  { id: "realm_modpack:catalizador_jefe", name: "§cCatalizador de Jefe", count: 1, price: 75, phase: 1 },
  { id: "realm_modpack:caja_navidad", name: "§aCaja Festiva Invernal", count: 1, price: 45, phase: 1 },
  // Fase 2: Viaje no crafteable y Tier Épico.
  { id: "realm_modpack:piedra_enlace", name: "§5Piedra de Enlace", count: 1, price: 140, phase: 2 },
  { id: "realm_modpack:pergamino_retorno", name: "§bPergamino de Retorno x2", count: 2, price: 55, phase: 2 },
  { id: "realm_modpack:arco_escarcha", name: "§5Arco de Escarcha [Épico]", count: 1, price: 220, phase: 2 },
  { id: "realm_modpack:amuleto_vitalidad", name: "§5Amuleto de Vitalidad [Épico]", count: 1, price: 200, phase: 2 },
  // Fase 3: Armas Míticas a precio competitivo alto.
  { id: "realm_modpack:espada_matadragones", name: "§6Espada Matadragones [Mítico]", count: 1, price: 620, phase: 3 },
  { id: "realm_modpack:hoja_marchita", name: "§6Hoja Marchita [Mítico]", count: 1, price: 580, phase: 3 },
  { id: "realm_modpack:maza_sonica", name: "§6Maza Sónica [Mítico]", count: 1, price: 600, phase: 3 },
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
