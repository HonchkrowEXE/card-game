import { CARD_TEMPLATES } from "../data/cards.js";
import { CHARACTER_BY_ID } from "../data/characters.js";

/** 每級強化增加的數值 */
export const UPGRADE_VALUE_PER_LEVEL = 3;

/**
 * @param {{ id: string, name: string, value: number, desc: string, type: string, target?: string }} template
 * @param {number} level 已強化次數（0 = 未強化）
 */
export function getUpgradedCardStats(template, level) {
  if (!level) return { ...template, upgradeLevel: 0 };

  const bonus = level * UPGRADE_VALUE_PER_LEVEL;
  const value = template.value + bonus;
  const name = `${template.name}+${level}`;

  let desc = template.desc;
  if (template.type === "attack") {
    desc =
      template.target === "allEnemies"
        ? `對所有敵人造成 ${value} 點傷害。`
        : `對 1 名敵人造成 ${value} 點傷害。`;
  } else if (template.type === "block") {
    desc =
      template.target === "self"
        ? `自身獲得 ${value} 點格擋。`
        : `使 1 名隊友獲得 ${value} 點格擋。`;
  } else if (template.type === "heal") {
    desc = `使 1 名隊友回復 ${value} 點生命。`;
  } else if (template.type === "taunt") {
    desc = `使 1 名隊友獲得嘲諷並 ${value} 點格擋，敵人本回合優先攻擊該目標（至你下回合開始）。`;
  } else {
    desc = `${template.desc}（強化+${level}）`;
  }

  return { ...template, name, value, desc, upgradeLevel: level };
}

/**
 * @param {string[]} deckCardIds 牌組內出現的卡牌模板 ID
 * @param {number} count
 */
export function pickRandomUpgradeOptions(deckCardIds, count = 3) {
  const unique = [...new Set(deckCardIds)];
  const pool = [...unique];
  const picks = [];

  while (picks.length < count && pool.length > 0) {
    const i = Math.floor(Math.random() * pool.length);
    picks.push(pool.splice(i, 1)[0]);
  }

  return picks;
}

/**
 * @param {{ memberIds: string[] }} party
 * @param {Record<string, { characterId: string }>} partyStatus
 */
export function collectDeckCardIds(party, partyStatus) {
  const ids = [];
  for (const instanceId of party.memberIds) {
    const st = partyStatus[instanceId];
    if (!st) continue;
    const def = CHARACTER_BY_ID[st.characterId];
    if (!def) continue;
    ids.push(...def.deckCardIds);
  }
  return ids;
}

/**
 * @param {string} cardId
 */
export function getCardTemplate(cardId) {
  return CARD_TEMPLATES[cardId] ?? null;
}
