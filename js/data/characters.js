import { CARD_TEMPLATES } from "./cards.js";

/** @type {{ id: string, name: string, title: string, blurb: string, maxHp: number, isStarter: boolean, deckCardIds: string[] }[]} */
export const CHARACTERS = [
  {
    id: "warrior",
    name: "劍士",
    title: "前線輸出",
    blurb: "橫掃全體與重擊，適合快速清場。",
    maxHp: 48,
    isStarter: true,
    deckCardIds: ["strike", "strike", "cleave", "cleave", "bash"],
  },
  {
    id: "guardian",
    name: "守護者",
    title: "格擋專家",
    blurb: "高格擋與挑釁，可迫敵優先攻擊指定隊友。",
    maxHp: 52,
    isStarter: true,
    deckCardIds: ["taunt", "defend", "guard", "guard", "strike"],
  },
  {
    id: "mage",
    name: "術師",
    title: "靈活施法",
    blurb: "低費攻防兼備，牌組節奏快。",
    maxHp: 40,
    isStarter: true,
    deckCardIds: ["bolt", "bolt", "focus", "focus", "strike"],
  },
  {
    id: "ranger",
    name: "遊俠",
    title: "遠程游擊",
    blurb: "穿刺傷害，補充隊伍的單體爆發。",
    maxHp: 42,
    isStarter: false,
    deckCardIds: ["pierce", "pierce", "strike", "defend", "defend"],
  },
  {
    id: "cleric",
    name: "牧師",
    title: "戰地支援",
    blurb: "可回復生命，延長整隊續戰力。",
    maxHp: 44,
    isStarter: false,
    deckCardIds: ["mend", "mend", "defend", "strike", "strike"],
  },
  {
    id: "assassin",
    name: "刺客",
    title: "爆發刺客",
    blurb: "高費高傷，強化後期斬殺能力。",
    maxHp: 38,
    isStarter: false,
    deckCardIds: ["ambush", "strike", "strike", "pierce", "defend"],
  },
];

export const MAX_PARTY_SIZE = 5;

/** 開局從角色池挑選的人數 */
export const OPENING_PARTY_SIZE = 3;

/** @type {Record<string, (typeof CHARACTERS)[number]>} */
export const CHARACTER_BY_ID = Object.fromEntries(
  CHARACTERS.map((c) => [c.id, c])
);

/** 全部可選角色（開局與招募共用池） */
export function getCharacterPool() {
  return CHARACTERS;
}

export { CARD_TEMPLATES };
