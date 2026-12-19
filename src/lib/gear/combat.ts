// Shared with client components: must not import server-only modules.
//
// EXBO publishes the base regeneration and what taking damage does to it, how periodic healing
// works, which consumables replace each other, and how bullets slow down. The formulas for damage, armour and plates are
// the players': see stalcraftmeta.com/guides/ttk-calculator-guide and /build-calculator-guide.
import type { AuctionItem } from "@/lib/auction/auction";
import { numberOf } from "./compare";
import { damageAt, damageCurve, type DamageCurve } from "./damage";
import type { ItemStats } from "./item-stats";
import { PROPERTIES, type Totals } from "./properties";

const BASE_HEALTH = 100;
/** In percent of health a second. */
const BASE_REGENERATION = 2.5;
/** What is left of regeneration for five seconds after any damage. */
const REGENERATION_UNDER_FIRE = 0.2;
/** A fight that isn't over by then never is. */
const MAX_SHOTS = 500;
const MAX_SECONDS = 60;

/** Characteristics by their labels in the game. */
export type Numbers = Record<string, number>;

/** The card comes first, and the full list adds what it leaves out. */
export function readNumbers({ sections, details }: ItemStats): Numbers {
  const numbers: Numbers = {};
  for (const { rows } of [...sections, ...details]) {
    for (const { label, value } of rows) {
      const number = numberOf(value);
      if (number !== null) numbers[label] ??= number;
    }
  }
  return numbers;
}

export const totalsToNumbers = (totals: Totals): Numbers =>
  Object.fromEntries(
    PROPERTIES.flatMap(({ id, label }) => {
      const value = totals[id];
      return value === undefined ? [] : [[label, value]];
    }),
  );

// Consumables

export type Consumable = {
  id: string;
  name: string;
  /** "Назначение": of one purpose, only one works at a time. */
  purpose: string;
  priority: number;
  seconds: number;
  numbers: Numbers;
};

export function readConsumable(
  { id, name }: AuctionItem,
  stats: ItemStats,
): Consumable {
  const numbers = readNumbers(stats);
  const purpose = stats.sections
    .flatMap(({ rows }) => rows)
    .find(({ label }) => label === "Назначение");
  return {
    id,
    name,
    purpose: purpose?.value ?? "",
    priority: numbers["Приоритет эффекта"] ?? 0,
    seconds: numbers["Время действия"] ?? 0,
    numbers,
  };
}

/** Those that work at a moment. Of equal priority, the one taken last does. */
export function activeConsumables(consumables: Consumable[], second: number) {
  const lasting = consumables.filter(({ seconds }) => seconds > second);
  return lasting.filter(
    (one, i) =>
      !lasting.some(
        (other, k) =>
          other.purpose === one.purpose &&
          (other.priority > one.priority ||
            (other.priority === one.priority && k > i)),
      ),
  );
}

// The target

export type Target = {
  /** Armour, what is in the container, and the plate. They last. */
  worn: Numbers[];
  consumables: Consumable[];
};

/** Everything the target has at a moment, counted from when the consumables were taken. */
export function sumNumbers({ worn, consumables }: Target, second = 0): Numbers {
  const sum: Numbers = {};
  const active = activeConsumables(consumables, second);
  for (const numbers of [...worn, ...active.map(({ numbers }) => numbers)]) {
    for (const [label, value] of Object.entries(numbers)) {
      sum[label] = (sum[label] ?? 0) + value;
    }
  }
  return sum;
}

/** One percent of vitality is one more unit of health. */
export const healthOf = (numbers: Numbers) =>
  Math.max(1, BASE_HEALTH + (numbers["Живучесть"] ?? 0));

/** What is left of damage once a protection has reduced it. Penetration is in percent. */
const shareThrough = (protection: number, penetration = 0) =>
  100 / Math.max(1, 100 + protection * (1 - Math.min(100, penetration) / 100));

/** How much bullet damage before any protection the target withstands, without a plate. */
export const effectiveHealth = (numbers: Numbers, penetration = 0) =>
  healthOf(numbers) / shareThrough(numbers["Пулестойкость"] ?? 0, penetration);

// Slowing down, all from EXBO: vk.ru/@stalzone-ostanavlivauschee-deistvie

/** The share of stopping power that the target's protection takes away, in percent. */
export function stoppingReduction(numbers: Numbers) {
  const laceration = Math.max(0, numbers["Защита от разрыва"] ?? 0);
  const resilience = Math.min(100, numbers["Стойкость"] ?? 0);
  return (1 - (100 / (100 + laceration)) * (1 - resilience / 100)) * 100;
}

const MAX_STOPPING_POINTS = 200;
/** What is left of the points after a second. */
const STOPPING_LEFT = 0.4;
/** They are all gone after so many seconds without a hit. */
const STOPPING_SECONDS = 1.25;
/** Penalties in percent, each from its number of points on. */
const STOPPING_LEVELS = [
  { from: 0, speed: 5, stamina: 0 },
  { from: 12, speed: 10, stamina: 0 },
  { from: 25, speed: 15, stamina: 0 },
  { from: 38, speed: 20, stamina: 0 },
  { from: 51, speed: 25, stamina: 0 },
  { from: 64, speed: 30, stamina: 5 },
  { from: 77, speed: 35, stamina: 10 },
  { from: 90, speed: 40, stamina: 15 },
  { from: 102, speed: 45, stamina: 20 },
  { from: 115, speed: 50, stamina: 25 },
  { from: 128, speed: 55, stamina: 25 },
  { from: 141, speed: 60, stamina: 30 },
];

/** How much speed and stamina recovery so many points take away. */
export const slowdownOf = (points: number) =>
  (points > 0 && STOPPING_LEVELS.findLast(({ from }) => points >= from)) || {
    speed: 0,
    stamina: 0,
  };

export type Healing = {
  /** All in units of health a second. */
  periodic: number;
  regeneration: number;
  regenerationUnderFire: number;
};

export function healingOf(numbers: Numbers): Healing {
  const unit = healthOf(numbers) / 100;
  const efficiency = numbers["Эффективность лечения"] ?? 0;
  const regeneration =
    Math.max(0, BASE_REGENERATION + (numbers["Регенерация здоровья"] ?? 0)) *
    unit;
  return {
    periodic:
      Math.max(
        0,
        (numbers["Периодическое лечение"] ?? 0) * (1 + efficiency / 100),
      ) * unit,
    regeneration,
    regenerationUnderFire: regeneration * REGENERATION_UNDER_FIRE,
  };
}

const healRate = (numbers: Numbers, isUnderFire: boolean) => {
  const healing = healingOf(numbers);
  return (
    healing.periodic +
    (isUnderFire ? healing.regenerationUnderFire : healing.regeneration)
  );
};

/** Times between which nothing about the target changes, up to the end of time. */
type Phase = { from: number; to: number; numbers: Numbers };

function phasesOf(target: Target): Phase[] {
  const ends = [
    ...new Set([
      ...target.consumables.map(({ seconds }) => seconds),
      Number.POSITIVE_INFINITY,
    ]),
  ].sort((a, b) => a - b);
  let from = 0;
  return ends
    .filter((end) => end > 0)
    .map((to) => {
      const phase = { from, to, numbers: sumNumbers(target, from) };
      from = to;
      return phase;
    });
}

const healedIn = (
  phases: Phase[],
  from: number,
  to: number,
  isUnderFire: boolean,
) =>
  phases.reduce((sum, phase) => {
    const seconds = Math.min(to, phase.to) - Math.max(from, phase.from);
    return seconds > 0
      ? sum + seconds * healRate(phase.numbers, isUnderFire)
      : sum;
  }, 0);

/** How much is healed between two moments, if nothing stops at full health. */
export const healedBetween = (
  target: Target,
  from: number,
  to: number,
  isUnderFire: boolean,
) => healedIn(phasesOf(target), from, to, isUnderFire);

/** From a single unit of health to full. */
export function secondsToHeal(target: Target, isUnderFire: boolean) {
  let missing = healthOf(sumNumbers(target)) - 1;
  for (const { from, to, numbers } of phasesOf(target)) {
    const rate = healRate(numbers, isUnderFire);
    if (rate > 0 && missing / rate <= to - from) return from + missing / rate;
    missing -= rate * (to - from);
  }
  return null;
}

// The shooter

/** Part of a bullet's damage that isn't from the bullet, with the protection from it. */
const OTHER_DAMAGE: Record<string, string | null> = {
  "Урон от разрыва": "Защита от разрыва",
  "Огненный урон": "Защита от огня",
  "Химический урон": "Химзащита",
  "Электрический урон": "Электрозащита",
  "Морозный урон": "Защита от холода",
  // Nothing protects from it.
  "Чистый урон": null,
};

export type Attack = {
  curve: DamageCurve;
  /** Shares of the weapon's damage. The ammunition's come on top of the bullet. */
  bulletShare: number;
  others: { protection: string | null; share: number }[];
  penetration: number;
  platePenetration: number;
  plateDamage: number;
  /** Of the weapon and the ammunition together. */
  stopping: number;
  ignoresPlates: boolean;
  zones: Record<Zone, number>;
  magazine: number;
  /** Seconds between shots of one magazine. Null if every shot needs a reload. */
  interval: number | null;
  /** Seconds between the last shot of a magazine and the next. */
  reload: number;
  /** Shotguns that load one shell at a time can shoot after each. */
  loadsOneByOne: boolean;
  /** More damage for every percent of health the target is missing. */
  finishing: { per: number; max: number } | null;
  /** More damage with every hit in a row. */
  streak: { per: number; max: number } | null;
};

export const ZONES = [
  { id: "head", label: "Голова" },
  { id: "body", label: "Тело" },
  { id: "limbs", label: "Конечности" },
] as const;
export type Zone = (typeof ZONES)[number]["id"];

/** Every weapon that says nothing of reloading takes this long, as the players assume. */
const DEFAULT_RELOAD = 3;

function bonusFrom(stats: ItemStats, pattern: RegExp) {
  const text = stats.sections
    .flatMap(({ rows }) => rows)
    .map(({ label }) => label.match(pattern))
    .find(Boolean);
  if (!text) return null;
  const [per, max] = text.slice(1).map((value) => numberOf(value) ?? 0);
  return { per, max };
}

/** Null for what has no damage of its own, such as a grenade launcher. */
export function readAttack(
  weapon: ItemStats,
  ammo: ItemStats | null,
): Attack | null {
  const base = damageCurve(weapon);
  if (!base) return null;
  const own = readNumbers(weapon);
  const added = ammo ? readNumbers(ammo) : {};
  const of = (numbers: Numbers, label: string, otherwise = 0) =>
    numbers[label] ?? otherwise;

  const farther = 1 + of(added, "Дистанция") / 100;
  const others = [own, added].flatMap((numbers) =>
    Object.entries(OTHER_DAMAGE).flatMap(([label, protection]) => {
      const share = of(numbers, label) / 100;
      return share > 0 ? [{ protection, share }] : [];
    }),
  );
  // What a weapon has itself, such as a flamethrower, is instead of bullets.
  const ownOthers = Object.keys(OTHER_DAMAGE).reduce(
    (sum, label) => sum + of(own, label) / 100,
    0,
  );
  const rate = of(own, "Скорострельность");
  const oneRound = of(own, "Дозарядка одного патрона");
  const fullReload = own["Перезарядка"];
  const loadsOneByOne = fullReload === undefined && oneRound > 0;
  const bonus = (label: string) => 1 + of(added, label) / 100;

  return {
    curve: {
      ...base,
      effective: base.effective * farther,
      fallsUntil: base.fallsUntil * farther,
      max: base.max * farther,
    },
    bulletShare: Math.max(0, 1 - ownOthers) * Math.max(0, bonus("Урон")),
    others,
    penetration: of(own, "Бронебойность") + of(added, "Бронебойность"),
    platePenetration:
      of(own, "Пробитие пластин") + of(added, "Пробитие пластин"),
    plateDamage:
      of(
        own,
        "Множ. урона по прочности пластин",
        of(own, "Урон по прочности пластин", 1),
      ) * Math.max(0, bonus("Урон по прочности пластин")),
    stopping:
      of(own, "Останавливающее действие") +
      of(added, "Останавливающее действие"),
    ignoresPlates: weapon.sections.some(({ rows }) =>
      rows.some(({ label }) => label === "Игнорирует защиту пластин"),
    ),
    zones: {
      head: of(own, "Множ. урона в голову", of(own, "Урон в голову", 1)),
      body: 1,
      limbs:
        of(
          own,
          "Множ. урона по конечностям",
          of(own, "Урон по конечностям", 1),
        ) * bonus("Модификатор урона по конечностям"),
    },
    magazine: Math.max(1, of(own, "Объем магазина", 1)),
    interval: rate > 0 ? 60 / rate : null,
    reload: loadsOneByOne ? oneRound : (fullReload ?? DEFAULT_RELOAD),
    loadsOneByOne,
    finishing: bonusFrom(
      weapon,
      /увеличивается на ([\d,]+)% за каждый % отсутствующего здоровья цели, максимум \+([\d,]+)%/,
    ),
    streak: bonusFrom(
      weapon,
      /Каждое попадание по одной цели \+([\d,]+)% урона, максимум \+([\d,]+)%/,
    ),
  };
}

/** Seconds before a shot. The first is at once, others wait for a reload if it's their turn. */
function delayBefore(attack: Attack, shot: number) {
  const { magazine, interval, reload, loadsOneByOne } = attack;
  if (shot === 1) return 0;
  const between = interval ?? reload;
  const isReloaded = loadsOneByOne
    ? shot > magazine
    : (shot - 1) % magazine === 0;
  return isReloaded ? Math.max(between, reload) : between;
}

// The fight

export type Plate = {
  /** How much damage it takes before it breaks. */
  durability: number;
  /** In percent of the damage to the body. */
  absorption: number;
};

/** What a hit does to health, and to a plate in front of it. */
function hit(
  attack: Attack,
  numbers: Numbers,
  damage: number,
  plate: Plate | null,
) {
  let bullet = damage * attack.bulletShare;
  let worn = 0;
  if (plate && plate.durability > 0) {
    const share = Math.min(
      1,
      Math.max(
        0,
        (plate.absorption / 100) * (1 - attack.platePenetration / 100),
      ),
    );
    // The hit that breaks it is only absorbed by what is left of it.
    worn = Math.min(plate.durability, bullet * share * attack.plateDamage);
    if (worn > 0) bullet = Math.max(0, bullet - worn / attack.plateDamage);
  }
  const taken =
    bullet * shareThrough(numbers["Пулестойкость"] ?? 0, attack.penetration) +
    attack.others.reduce(
      (sum, { protection, share }) =>
        sum +
        damage *
          share *
          shareThrough(protection ? (numbers[protection] ?? 0) : 0),
      0,
    );
  // Armour doesn't make it less, unlike a plate.
  const passed =
    bullet + attack.others.reduce((sum, { share }) => sum + damage * share, 0);
  const points =
    ((passed * attack.stopping) / 100) * (1 - stoppingReduction(numbers) / 100);
  return { taken, worn, points: Math.max(0, points) };
}

/** Where a shot lands. Null is a miss. */
type Landing = { zone: Zone; isOnPlate: boolean } | null;

type Fight = {
  /** Null if the target outlives it. */
  kill: { shots: number; seconds: number; reloads: number } | null;
  /** Which hit breaks the plate. Null if none does before the fight is over. */
  plateBreaksAt: number | null;
  /** The most points of stopping power gathered at once. */
  stopping: number;
  shots: number;
};

/** One fight to the end, with every shot landing where it's told. */
function simulate(
  attack: Attack,
  phases: Phase[],
  fromDistance: number,
  plate: Plate | null,
  land: () => Landing,
): Fight {
  const full = healthOf(phases[0].numbers);
  const { magazine, loadsOneByOne, finishing, streak, zones } = attack;
  let left = plate && !attack.ignoresPlates ? { ...plate } : null;
  let health = full;
  let seconds = 0;
  let reloads = 0;
  let hits = 0;
  let hitAt = 0;
  let points = 0;
  let stopping = 0;
  let plateBreaksAt: number | null = null;
  let shots = 0;
  for (let shot = 1; shot <= MAX_SHOTS; shot++) {
    const delay = delayBefore(attack, shot);
    if (seconds + delay > MAX_SECONDS) break;
    shots = shot;
    if (shot > magazine && (loadsOneByOne || (shot - 1) % magazine === 0)) {
      reloads++;
    }
    health = Math.min(
      full,
      health + healedIn(phases, seconds, seconds + delay, true),
    );
    seconds += delay;
    const landing = land();
    if (!landing) continue;

    const { numbers } = phases.find(({ to }) => to > seconds)!;
    const bonus =
      Math.min(
        finishing?.max ?? 0,
        (finishing?.per ?? 0) * 100 * (1 - health / full),
      ) + Math.min(streak?.max ?? 0, (streak?.per ?? 0) * hits);
    const impact = hit(
      attack,
      numbers,
      fromDistance * zones[landing.zone] * (1 + bonus / 100),
      landing.isOnPlate ? left : null,
    );
    const since = seconds - hitAt;
    points = Math.min(
      MAX_STOPPING_POINTS,
      (since < STOPPING_SECONDS ? points * STOPPING_LEFT ** since : 0) +
        impact.points,
    );
    stopping = Math.max(stopping, points);
    hits++;
    hitAt = seconds;
    if (left && landing.isOnPlate) {
      left.durability -= impact.worn;
      if (left.durability <= 1e-9) {
        plateBreaksAt = hits;
        left = null;
      }
    }
    health -= impact.taken;
    // Rounding must not cost another shot.
    if (health <= 1e-9) {
      return {
        kill: { shots: shot, seconds, reloads },
        plateBreaksAt,
        stopping,
        shots,
      };
    }
  }
  return { kill: null, plateBreaksAt, stopping, shots };
}

/** Damage a second with a full magazine, and over a long time with reloads. */
function ratesOf(attack: Attack, damage: number) {
  const { magazine, interval, reload, loadsOneByOne } = attack;
  const pause = Math.max(interval ?? 0, reload);
  const cycle = loadsOneByOne
    ? pause
    : (interval ?? reload) * (magazine - 1) + pause;
  return {
    dps: interval === null || magazine === 1 ? null : damage / interval,
    dpsWithReloads: ((loadsOneByOne ? 1 : magazine) * damage) / cycle,
  };
}

export type Outcome = Omit<Fight, "shots"> & {
  /** What the first hit takes, in units of health. */
  damage: number;
  /** A second while there is something in the magazine. Null if every shot needs a reload. */
  dps: number | null;
  /** The same over a long time, reloads included. */
  dpsWithReloads: number;
  /** Points of stopping power from the first hit. */
  firstStopping: number;
};

/** Every shot hits the same zone, and the plate if there is one. Null beyond the weapon's reach. */
export function fight(
  attack: Attack,
  target: Target,
  {
    zone,
    distance,
    plate,
  }: { zone: Zone; distance: number; plate: Plate | null },
): Outcome | null {
  const fromDistance = damageAt(attack.curve, distance);
  if (fromDistance === null) return null;
  const isOnPlate = zone === "body";
  const first = hit(
    attack,
    sumNumbers(target),
    fromDistance * attack.zones[zone],
    isOnPlate && !attack.ignoresPlates ? plate : null,
  );
  const { kill, plateBreaksAt, stopping } = simulate(
    attack,
    phasesOf(target),
    fromDistance,
    plate,
    () => ({ zone, isOnPlate }),
  );
  return {
    damage: first.taken,
    ...ratesOf(attack, first.taken),
    kill,
    plateBreaksAt,
    stopping,
    firstStopping: Math.min(MAX_STOPPING_POINTS, first.points),
  };
}

/** Shares of the shots, in any unit. */
export type Accuracy = Record<Zone | "miss", number> & {
  /** How many of the hits to the body are on the plate, in percent. */
  plate: number;
};

const FIGHTS = 2000;
/** Fewer fights if they are long, so that the page doesn't freeze. */
const MAX_SIMULATED_SHOTS = 150_000;

/** The same numbers every time, so that the same settings give the same result. */
function createRandom() {
  let state = 1;
  return () => {
    state = (state * 48271) % 2147483647;
    return state / 2147483647;
  };
}

const average = (values: number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

export type MixedOutcome = Pick<
  Outcome,
  "damage" | "dps" | "dpsWithReloads"
> & {
  /** Of the fights with a kill. Null if there were none. */
  kill: { shots: number; seconds: number; secondsOfMost: number } | null;
  /** In how many fights the target dies, in percent. */
  killedShare: number;
  /** The most points of stopping power in a typical fight. */
  stopping: number;
  fights: number;
};

/** Many fights with shots landing at random. Null beyond the weapon's reach, or without shots. */
export function fightAtRandom(
  attack: Attack,
  target: Target,
  {
    accuracy,
    distance,
    plate,
  }: { accuracy: Accuracy; distance: number; plate: Plate | null },
): MixedOutcome | null {
  const fromDistance = damageAt(attack.curve, distance);
  const { head, body, limbs, miss } = accuracy;
  const all = head + body + limbs + miss;
  if (fromDistance === null || all <= 0) return null;

  const onPlate = (body * accuracy.plate) / 100;
  const landings: { share: number; landing: Landing }[] = [
    { share: head, landing: { zone: "head", isOnPlate: false } },
    { share: onPlate, landing: { zone: "body", isOnPlate: true } },
    { share: body - onPlate, landing: { zone: "body", isOnPlate: false } },
    { share: limbs, landing: { zone: "limbs", isOnPlate: false } },
    { share: miss, landing: null },
  ];
  const random = createRandom();
  const land = () => {
    let at = random() * all;
    for (const { share, landing } of landings) {
      if (at < share) return landing;
      at -= share;
    }
    return null;
  };

  const phases = phasesOf(target);
  const fights: Fight[] = [];
  let shots = 0;
  while (fights.length < FIGHTS && shots < MAX_SIMULATED_SHOTS) {
    const one = simulate(attack, phases, fromDistance, plate, land);
    shots += one.shots;
    fights.push(one);
  }
  const kills = fights.flatMap(({ kill }) => kill ?? []);
  const seconds = kills.map((kill) => kill.seconds).sort((a, b) => a - b);
  const peaks = fights.map(({ stopping }) => stopping).sort((a, b) => a - b);
  // An average shot while the plate is whole.
  const damage =
    landings.reduce((sum, { share, landing }) => {
      if (!landing) return sum;
      const { taken } = hit(
        attack,
        phases[0].numbers,
        fromDistance * attack.zones[landing.zone],
        landing.isOnPlate && !attack.ignoresPlates ? plate : null,
      );
      return sum + taken * share;
    }, 0) / all;

  return {
    damage,
    ...ratesOf(attack, damage),
    kill:
      kills.length > 0
        ? {
            shots: average(kills.map((kill) => kill.shots)),
            seconds: average(seconds),
            secondsOfMost: seconds[Math.ceil(seconds.length * 0.9) - 1],
          }
        : null,
    killedShare: (kills.length / fights.length) * 100,
    stopping: peaks[Math.floor(peaks.length / 2)],
    fights: fights.length,
  };
}

// What can be chosen

const isBag = (name: string) => /^(Сумка|item\.)/.test(name);

/** The database gives a calibre to weapons, but only a name to ammunition. */
const AMMO_NAMES: Record<string, RegExp> = {
  "Горючая смесь": /горючей смесью/,
  Аккумулятор: /[Аа]ккумулятор/,
  // Leaves out the one that puts its target to sleep.
  "Крупный калибр": /^Крупнокалиберн/,
  "12 калибр": /12 калибра/,
};

export function ammoFor(weapon: ItemStats, bullets: AuctionItem[]) {
  const calibre = weapon.sections
    .flatMap(({ rows }) => rows)
    .find(({ label }) => label === "Тип боеприпасов")?.value;
  if (!calibre) return [];
  const names =
    AMMO_NAMES[calibre] ??
    // "9 мм" isn't part of "9x39 мм".
    new RegExp(`(^|\\s)${calibre.replace(/\./g, "\\.")}(\\s|$)`);
  return bullets
    .filter(({ name }) => !isBag(name) && names.test(name))
    .sort(
      (a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name),
    );
}

const signed = (value: number) =>
  `${value > 0 ? "+" : "−"}${Math.abs(value).toLocaleString("ru-RU")}%`;

/** Some ammunition shares a name, so its effect has to tell it apart. */
export function describeAmmo(stats: ItemStats) {
  const numbers = readNumbers(stats);
  return [
    ["Урон", "урон"],
    ["Бронебойность", "бронебойность"],
    ["Пробитие пластин", "пробитие пластин"],
    ["Урон по прочности пластин", "урон пластинам"],
    ["Дистанция", "дистанция"],
    ...Object.keys(OTHER_DAMAGE).map((label) => [label, label.toLowerCase()]),
  ]
    .flatMap(([label, text]) =>
      numbers[label] ? [`${signed(numbers[label])} ${text}`] : [],
    )
    .join(", ");
}

export const isPlate = ({ category, name }: AuctionItem) =>
  category === "other" && /пластина/i.test(name);

export const isShooting = ({ category }: Pick<AuctionItem, "category">) =>
  category.startsWith("weapon/") && category !== "weapon/melee";

export const isWearable = ({ category }: Pick<AuctionItem, "category">) =>
  category.startsWith("armor/") && category !== "armor/device";

/** What the calculator starts with from an item's page. Null if it has no use for it. */
export const combatHref = (item: AuctionItem) =>
  isShooting(item)
    ? `/items/combat?weapon=${item.id}`
    : isWearable(item)
      ? `/items/combat?armor=${item.id}`
      : null;
