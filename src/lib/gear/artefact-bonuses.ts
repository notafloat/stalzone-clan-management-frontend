// Shared with client components: must not import server-only modules.
import { MAX_PERCENT } from "./artefact-quality";
import type { PropertyId } from "./properties";

/** All artefacts have a set of this many, except the Rubik, which can have any of 24. */
const USUAL_SET = 3;
/** An artefact gets one more of its additional properties at each of these levels. */
const LEVELS_PER_BONUS = 5;
/** How much of the nominal value each upgrade level adds. */
const SHARE_PER_LEVEL = 0.02;

/**
 * The additional properties each artefact can have, with their nominal values: at 100% and +0.
 * EXBO's database doesn't have them. The values are from the artefacts' pages at
 * stalcraftmeta.com/wiki/artefact, as of December 2026, whose main properties are the same as in
 * the database. What builds up is in the game's present units, 20 times those of the wiki.
 */
const BONUSES: Record<string, Partial<Record<PropertyId, number>>> = {
  // Атом
  wg53: {
    bleeding_accumulation: -13.96,
    stamina_regeneration_bonus: 1.2,
    health_bonus: 0.4,
  },
  // Батарейка
  zy32: { electra_dmg_factor: 10.7, speed_modifier: 0.3, stamina_bonus: 3.8 },
  // Белая роза
  wg62: {
    psycho_accumulation: -17.6,
    stamina_bonus: 2.6,
    max_weight_bonus: 2.5,
  },
  // Болотный гнилец
  zyo9: {
    biological_accumulation: -17.6,
    stamina_regeneration_bonus: 0.8,
    heal_efficiency: 1.2,
  },
  // Браслет
  kqgy: {
    stamina_bonus: 16.2,
    speed_modifier: 0.4,
    stamina_regeneration_bonus: 1.2,
  },
  // Бубльгум
  qodk: {
    bullet_dmg_factor: 6.5,
    tear_dmg_factor: 20.2,
    explosion_dmg_factor: 5,
  },
  // Ветка Калины
  wglp: { stamina_bonus: 16.2, heal_efficiency: 3.7, health_bonus: 0.5 },
  // Вехотка
  "9nvy": {
    tear_dmg_factor: 3.1,
    explosion_dmg_factor: 3.2,
    regeneration_bonus: 1.1,
  },
  // Висмут
  "4lrn": { heal_efficiency: 9.1, recoil_bonus: -1.6, wiggle_bonus: -4.4 },
  // Виток
  "04yr": {
    stamina_bonus: 5.2,
    regeneration_bonus: 1.2,
    bleeding_accumulation: -6,
  },
  // Вихрь
  y5k0: {
    electra_dmg_factor: 4.6,
    combustion_accumulation: -6,
    speed_modifier: 0.4,
  },
  // Волчьи слезы
  y5nz: { bullet_dmg_factor: 4.1, stamina_bonus: 3.1, max_weight_bonus: 1.5 },
  // Всполох
  j306: {
    speed_modifier: 0.35,
    regeneration_bonus: 0.5,
    electra_dmg_factor: 12.2,
  },
  // Гантель
  y5yw: { heal_efficiency: 3.3, tear_dmg_factor: 4.6, speed_modifier: 0.75 },
  // Гелий
  kqr0: {
    speed_modifier: 0.4,
    stamina_regeneration_bonus: 3.2,
    regeneration_bonus: 0.6,
  },
  // Гиря
  y54z: { burn_dmg_factor: 9.7, speed_modifier: 0.2, thermal_protection: 20 },
  // Глаз бури
  jkml: {
    thermal_protection: 20,
    biological_protection: 20,
    speed_modifier: 0.25,
  },
  // Гребешок
  "4l7p": {
    bullet_dmg_factor: 3.4,
    explosion_dmg_factor: 2.6,
    bleeding_accumulation: -18,
  },
  // Дезинтегратор
  wg3p: {
    speed_modifier: 0.45,
    stamina_bonus: 4.2,
    stamina_regeneration_bonus: 0.7,
  },
  // Ежик
  zy7y: { stamina_bonus: 3.5, tear_dmg_factor: 9.7, radiation_protection: 20 },
  // Ершик
  gy06: {
    stamina_regeneration_bonus: 1.1,
    biological_accumulation: -17.6,
    heal_efficiency: 1.6,
  },
  // Жабры
  q1lk: {
    stamina_regeneration_bonus: 3.2,
    regeneration_bonus: 0.8,
    health_bonus: 0.5,
  },
  // Жар-птица
  kqp0: {
    bleeding_accumulation: -20,
    regeneration_bonus: 0.5,
    heal_efficiency: 2.9,
  },
  // Жвачка
  qo59: {
    radiation_accumulation: -17.6,
    regeneration_bonus: 0.4,
    bleeding_accumulation: -8,
  },
  // Желе
  "7z77": {
    max_weight_bonus: 2.9,
    bullet_dmg_factor: 3.9,
    tear_dmg_factor: 12.2,
  },
  // Жильник
  y5jk: {
    bullet_dmg_factor: 1.9,
    stamina_regeneration_bonus: 2,
    max_weight_bonus: 2.9,
  },
  // Звено
  q10k: { health_bonus: 0.7, max_weight_bonus: 3.7, regeneration_bonus: 1.8 },
  // Зеркало
  zyrm: {
    speed_modifier: 0.25,
    radiation_protection: 20,
    psycho_protection: 20,
  },
  // Змеиный глаз
  "4lml": { stamina_bonus: 14.6, speed_modifier: 0.25, health_bonus: 0.7 },
  // Золотистая Прима
  zypm: { speed_modifier: 0.25, max_weight_bonus: 4.2, stamina_bonus: 13 },
  // Изюм
  jky6: {
    stamina_bonus: 7.2,
    speed_modifier: 0.55,
    stamina_regeneration_bonus: 4.8,
  },
  // Иней
  gyln: { tear_dmg_factor: 4.4, stamina_bonus: 9.7, heal_efficiency: 1.6 },
  // Каблук
  kqoj: {
    explosion_dmg_factor: 4.5,
    tear_dmg_factor: 18.2,
    heal_efficiency: 4.4,
  },
  // Канифоль
  w4no: { max_weight_bonus: 2.9, health_bonus: 1.2, regeneration_bonus: 0.7 },
  // Катушка
  lj0j: { speed_modifier: 0.4, burn_dmg_factor: 5.1, bleeding_protection: 4.3 },
  // Кисель
  zyv9: {
    tear_dmg_factor: 2.1,
    stamina_regeneration_bonus: 0.7,
    health_bonus: 0.6,
  },
  // Кислотный кристалл
  gyjg: {
    chemical_burn_dmg_factor: 7.3,
    biological_protection: 10,
    regeneration_bonus: 0.3,
  },
  // Ключик
  "5rm0": { bullet_dmg_factor: 12.2, recoil_bonus: -2.2, wiggle_bonus: -3.1 },
  // Комета
  gyn0: {
    stamina_regeneration_bonus: 2.5,
    stamina_bonus: 5.4,
    speed_modifier: 0.2,
  },
  // Корка
  "5rzo": {
    tear_dmg_factor: 3.6,
    bullet_dmg_factor: 3.4,
    explosion_dmg_factor: 7.8,
  },
  // Красный кристалл
  gy10: { burn_dmg_factor: 7.3, thermal_protection: 10, stamina_bonus: 2.6 },
  // Креветка
  gyg5: {
    bullet_dmg_factor: 2.4,
    explosion_dmg_factor: 7.8,
    max_weight_bonus: 3.7,
  },
  // Криоген
  y5m3: {
    stamina_regeneration_bonus: 0.9,
    bullet_dmg_factor: 5.4,
    max_weight_bonus: 2,
  },
  // Кристалл Изнанки
  "1kw1": {
    stamina_bonus: 4.4,
    max_weight_bonus: 4.2,
    stamina_regeneration_bonus: 2.9,
  },
  // Куриный бог
  qo94: {
    health_bonus: 0.6,
    max_weight_bonus: 2.9,
    stamina_regeneration_bonus: 2.9,
  },
  // Лампочка Ильича
  "4lkp": {
    max_weight_bonus: 2.4,
    psycho_protection: 20,
    electra_dmg_factor: 9.7,
  },
  // Ледяной ежик
  "5r5g": {
    stamina_bonus: 13,
    speed_modifier: 0.35,
    stamina_regeneration_bonus: 1,
  },
  // Липкий репях
  "1kdg": {
    radiation_accumulation: -17.6,
    stamina_bonus: 3.6,
    speed_modifier: 0.15,
  },
  // Личинка
  yq3o: { health_bonus: 1.2, stamina_bonus: 4.4, heal_efficiency: 2.9 },
  // Магма
  jkq7: { health_bonus: 0.7, stamina_bonus: 16.2, stopping_protection: 1.7 },
  // Многогранник
  ljpq: {
    stamina_regeneration_bonus: 1.1,
    stamina_bonus: 7,
    speed_modifier: 0.75,
  },
  // Морозец
  ljn2: {
    health_bonus: 0.9,
    combustion_accumulation: -4,
    explosion_dmg_factor: 14.9,
  },
  // Нервяк
  "49zn": { speed_modifier: 0.25, heal_efficiency: 2.9, max_weight_bonus: 8.7 },
  // Обруч
  k3yv: {
    bullet_dmg_factor: 3.1,
    stamina_bonus: 14.6,
    regeneration_bonus: 0.8,
  },
  // Огонек
  zyw2: {
    thermal_accumulation: -17.6,
    stamina_regeneration_bonus: 0.8,
    regeneration_bonus: 0.3,
  },
  // Опал
  rn1z: {
    stamina_bonus: 7.2,
    bullet_dmg_factor: 6.5,
    stopping_protection: 6.5,
  },
  // Осколок
  "5rwq": {
    health_bonus: 0.7,
    stamina_regeneration_bonus: 3.2,
    heal_efficiency: 2.3,
  },
  // Остов
  wgzd: {
    psycho_accumulation: -25.6,
    max_weight_bonus: 3.1,
    stamina_regeneration_bonus: 0.8,
  },
  // Петля
  "6goy": {
    speed_modifier: 0.4,
    bleeding_accumulation: -20,
    recoil_bonus: -1.3,
  },
  // Пиявка
  "5rog": {
    max_weight_bonus: 1.8,
    reaction_to_tear: 1.6,
    radiation_protection: 10,
  },
  // Плод
  gypg: {
    stamina_regeneration_bonus: 0.5,
    bleeding_accumulation: -6,
    speed_modifier: 0.35,
  },
  // Полено
  zjzn: {
    regeneration_bonus: 1.4,
    stamina_regeneration_bonus: 1.4,
    bullet_dmg_factor: 2.7,
  },
  // Призма
  y5w3: {
    bullet_dmg_factor: 4.9,
    explosion_dmg_factor: 3.8,
    stamina_regeneration_bonus: 3.6,
  },
  // Призрачный кристалл
  "9nd0": {
    electra_dmg_factor: 7.3,
    psycho_protection: 10,
    stamina_regeneration_bonus: 0.6,
  },
  // Прима
  "1kv2": {
    tear_dmg_factor: 3.1,
    max_weight_bonus: 3.1,
    bleeding_accumulation: -16,
  },
  // Проклятая роза
  "5rg1": {
    bullet_dmg_factor: 3.9,
    explosion_dmg_factor: 3,
    stamina_regeneration_bonus: 2.9,
  },
  // Протоцибуля
  "4l1r": {
    regeneration_bonus: 1,
    stamina_regeneration_bonus: 0.9,
    heal_efficiency: 1.4,
  },
  // Радиатор
  ljrj: {
    combustion_accumulation: -2,
    speed_modifier: 0.2,
    thermal_accumulation: -17.6,
  },
  // Репях
  "9nml": {
    stamina_bonus: 3.1,
    speed_modifier: 0.15,
    stamina_regeneration_bonus: 1.5,
  },
  // Роза
  gyv6: {
    bullet_dmg_factor: 2.9,
    explosion_dmg_factor: 2.3,
    max_weight_bonus: 6.5,
  },
  // Роза Изнанки
  wgko: {
    stamina_regeneration_bonus: 4.3,
    bullet_dmg_factor: 4.1,
    stopping_protection: 2.8,
  },
  // Рубик
  "9n7z": {
    bullet_dmg_factor: 8.1,
    explosion_dmg_factor: 8.9,
    tear_dmg_factor: 12.2,
    reaction_to_tear: 2.7,
    reaction_to_electroshock: 3.3,
    reaction_to_burn: 2.2,
    reaction_to_chemical_burn: 3.3,
    electra_dmg_factor: 12.2,
    burn_dmg_factor: 12.2,
    chemical_burn_dmg_factor: 12.2,
    recoil_bonus: -3.1,
    bleeding_protection: 3.4,
    radiation_accumulation: -25.6,
    thermal_accumulation: -25.6,
    biological_accumulation: -25.6,
    psycho_accumulation: -25.6,
    bleeding_accumulation: -20,
    speed_modifier: 1.4,
    max_weight_bonus: 8.7,
    heal_efficiency: 6.1,
    health_bonus: 1.2,
    regeneration_bonus: 1.4,
    stamina_bonus: 13,
    stamina_regeneration_bonus: 2.9,
  },
  // Ряска
  jkj4: {
    chemical_burn_dmg_factor: 9.7,
    regeneration_bonus: 0.5,
    biological_protection: 20,
  },
  // Сало
  "1k4q": { stamina_bonus: 9.7, regeneration_bonus: 0.5, heal_efficiency: 1.6 },
  // Сердце
  "5r34": {
    heal_efficiency: 6.3,
    stamina_regeneration_bonus: 0.8,
    regeneration_bonus: 0.9,
  },
  // Сетчатка
  gy7p: {
    speed_modifier: 0.35,
    stamina_regeneration_bonus: 1,
    bleeding_accumulation: -20,
  },
  // Силки
  rnkl: { speed_modifier: 0.25, regeneration_bonus: 1.4, tear_dmg_factor: 5.8 },
  // Скорлупа
  y5vw: {
    bleeding_accumulation: -6,
    bleeding_protection: 2.6,
    regeneration_bonus: 0.5,
  },
  // Смалец
  zymn: {
    regeneration_bonus: 0.5,
    heal_efficiency: 2.9,
    explosion_dmg_factor: 7.2,
  },
  // Смольник
  j3p6: {
    stamina_regeneration_bonus: 3.6,
    artefakt_heal: 0.2,
    health_bonus: 0.7,
  },
  // Солнце
  qoq6: {
    regeneration_bonus: 0.6,
    bleeding_protection: 3.9,
    health_bonus: 0.7,
  },
  // Спираль
  gyq5: { max_weight_bonus: 2.9, speed_modifier: 0.35, heal_efficiency: 6.1 },
  // Стальной Ежик
  "5rd1": { bullet_dmg_factor: 4.4, tear_dmg_factor: 13.7, stamina_bonus: 4.9 },
  // Статик
  "4lpo": { stamina_bonus: 16.2, bullet_dmg_factor: 3.4, recoil_bonus: -1.9 },
  // Темная калина
  kq4v: {
    regeneration_bonus: 1.1,
    speed_modifier: 1.15,
    stamina_regeneration_bonus: 1.6,
  },
  // Темный кристалл
  wgr3: {
    regeneration_bonus: 0.6,
    health_bonus: 0.4,
    stamina_regeneration_bonus: 0.8,
  },
  // Трансформатор
  qo06: {
    stamina_bonus: 4.7,
    max_weight_bonus: 2.2,
    psycho_accumulation: -17.6,
  },
  // Трещотка
  "1k96": {
    stamina_regeneration_bonus: 2.2,
    stamina_bonus: 4.7,
    speed_modifier: 0.2,
  },
  // Тыква
  qokj: {
    health_bonus: 1,
    max_weight_bonus: 2.5,
    stamina_regeneration_bonus: 1.2,
  },
  // Улитка
  kqj3: {
    bleeding_protection: 2.3,
    stamina_bonus: 4.2,
    regeneration_bonus: 0.4,
  },
  // Фаренгейт
  wgwz: { bullet_dmg_factor: 3.1, stamina_bonus: 3.5, regeneration_bonus: 1.2 },
  // Флегма
  "5r04": {
    bleeding_accumulation: -16,
    bleeding_protection: 0.9,
    heal_efficiency: 2.2,
  },
  // Харя
  "51l0": {
    health_bonus: 0.6,
    regeneration_bonus: 1.4,
    explosion_dmg_factor: 3,
  },
  // Хрусталь
  zyqk: {
    combustion_accumulation: -2,
    regeneration_bonus: 0.41,
    health_bonus: 0.6,
  },
  // Цибуля
  zyly: {
    bullet_dmg_factor: 1.7,
    stamina_bonus: 3.7,
    bleeding_protection: 2.1,
  },
  // Черная дыра
  w4jo: {
    bullet_dmg_factor: 3.4,
    stamina_regeneration_bonus: 1.7,
    regeneration_bonus: 1.8,
  },
  // Чернильница
  wgvd: { tear_dmg_factor: 12.2, regeneration_bonus: 0.7, health_bonus: 0.4 },
  // Чертов еж
  k3rv: { stamina_bonus: 4.7, speed_modifier: 0.2, psycho_accumulation: -25.6 },
  // Шишка
  rnvg: {
    stamina_regeneration_bonus: 0.8,
    heal_efficiency: 2.5,
    speed_modifier: 0.6,
  },
  // Юла
  g34p: {
    bullet_dmg_factor: 6.8,
    tear_dmg_factor: 3.4,
    explosion_dmg_factor: 3.6,
  },
  // Ягодка
  "9n1w": {
    bleeding_accumulation: -4,
    regeneration_bonus: 1.1,
    health_bonus: 0.5,
  },
  // Яйцо
  y5ro: { stamina_bonus: 6.5, max_weight_bonus: 6.2, bleeding_protection: 5.1 },
  // Янтарник
  "5rpq": {
    speed_modifier: 0.6,
    stamina_regeneration_bonus: 0.9,
    max_weight_bonus: 3.8,
  },
};

/** In a fixed order. Empty for what isn't known, such as an artefact added later. */
export const possibleBonuses = (itemId: string) =>
  Object.keys(BONUSES[itemId] ?? {}) as PropertyId[];

/** Which of them it gets first is up to chance, so a usual artefact has all of them at +15. */
export const hasUsualBonuses = (itemId: string) =>
  possibleBonuses(itemId).length === USUAL_SET;

/** How many of them it has. The Rubik has one more than the others, by the same site. */
export function bonusCount(itemId: string, level: number) {
  const possible = possibleBonuses(itemId).length;
  const usual = Math.floor(level / LEVELS_PER_BONUS);
  return Math.min(
    possible,
    usual > 0 && possible > USUAL_SET ? usual + 1 : usual,
  );
}

/** The level that adds the nth one. The Rubik's extra one comes with its first. */
export const bonusLevel = (itemId: string, index: number) =>
  LEVELS_PER_BONUS * (hasUsualBonuses(itemId) ? index + 1 : Math.max(1, index));

/** Grows with quality and level the way the main properties do. */
export const bonusValue = (
  itemId: string,
  property: PropertyId,
  { level, percent }: { level: number; percent: number },
) =>
  (((BONUSES[itemId]?.[property] ?? 0) * Math.min(MAX_PERCENT, percent)) /
    100) *
  (1 + SHARE_PER_LEVEL * level);
