import {
  CARD_TEMPLATES,
  CHARACTER_BY_ID,
  CHARACTERS,
  MAX_PARTY_SIZE,
} from "../data/characters.js";
import { getUpgradedCardStats } from "./cardUpgrade.js";

/**
 * @param {string[]} memberIds 隊員實例 ID
 */
export function createParty(memberIds) {
  return {
    memberIds: [...memberIds],
    leaderId: memberIds[0] ?? null,
  };
}

/**
 * @param {{ memberIds: string[] }} party
 */
export function getPartySize(party) {
  return party.memberIds.length;
}

/**
 * @param {{ memberIds: string[] }} party
 */
export function canRecruit(party) {
  return party.memberIds.length < MAX_PARTY_SIZE;
}

/**
 * @param {number} seq
 * @param {string} characterId
 */
export function makeInstanceId(characterId, seq) {
  return `${characterId}#${seq}`;
}

/**
 * @param {{ memberIds: string[] }} party
 * @param {string} instanceId
 */
export function addMemberInstance(party, instanceId) {
  return {
    ...party,
    memberIds: [...party.memberIds, instanceId],
  };
}

/**
 * @param {{ memberIds: string[] }} party
 * @param {string} instanceId
 */
export function removeMemberInstance(party, instanceId) {
  const memberIds = party.memberIds.filter((id) => id !== instanceId);
  return {
    memberIds,
    leaderId: memberIds[0] ?? null,
  };
}

/**
 * @param {Record<string, { id: string, characterId: string, hp: number, maxHp: number }>} partyStatus
 * @param {string} instanceId
 */
export function getMemberStatus(partyStatus, instanceId) {
  return partyStatus[instanceId] ?? null;
}

/**
 * @param {{ party: { memberIds: string[] }, partyStatus: Record<string, { characterId: string }> }} run
 * @param {string} instanceId
 */
export function getMemberDisplayName(run, instanceId) {
  const st = run.partyStatus[instanceId];
  if (!st) return instanceId;
  const def = CHARACTER_BY_ID[st.characterId];
  const base = def?.name ?? st.characterId;
  const same = run.party.memberIds.filter(
    (id) => run.partyStatus[id]?.characterId === st.characterId
  );
  if (same.length <= 1) return base;
  const n = same.indexOf(instanceId) + 1;
  return `${base} #${n}`;
}

/**
 * @param {{ memberIds: string[] }} party
 * @param {Record<string, { id: string, characterId: string, hp: number, maxHp: number }>} partyStatus
 */
/**
 * @param {{ memberIds: string[] }} party
 * @param {Record<string, { characterId: string }>} partyStatus
 * @param {Record<string, number>} [cardUpgrades] 卡牌模板 ID → 強化等級
 */
export function buildBattleDeck(party, partyStatus, cardUpgrades = {}) {
  const deck = [];

  for (const instanceId of party.memberIds) {
    const st = partyStatus[instanceId];
    if (!st) continue;
    const def = CHARACTER_BY_ID[st.characterId];
    if (!def) continue;

    for (const cardId of def.deckCardIds) {
      const template = CARD_TEMPLATES[cardId];
      if (!template) continue;

      const level = cardUpgrades[cardId] ?? 0;
      const stats = getUpgradedCardStats(template, level);

      deck.push({
        ...stats,
        uid: `${instanceId}-${cardId}-${deck.length}`,
        ownerId: instanceId,
        ownerCharacterId: st.characterId,
      });
    }
  }

  return deck;
}

/** 從全部角色模板中隨機抽 N 個（可重複類型） */
export function pickRandomRecruitOptions(count = 2) {
  const options = [];
  for (let i = 0; i < count; i++) {
    const pick = CHARACTERS[Math.floor(Math.random() * CHARACTERS.length)];
    options.push(pick.id);
  }
  return options;
}

/**
 * @param {{ memberIds: string[] }} party
 * @param {Record<string, { characterId: string }>} partyStatus
 */
export function getPartyRosterEntries(party, partyStatus) {
  return party.memberIds.map((instanceId) => {
    const st = partyStatus[instanceId];
    const def = st ? CHARACTER_BY_ID[st.characterId] : null;
    return { instanceId, status: st, def };
  });
}
