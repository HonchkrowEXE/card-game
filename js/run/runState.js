import {
  addMemberInstance,
  buildBattleDeck,
  canRecruit,
  createParty,
  getMemberDisplayName,
  makeInstanceId,
  pickRandomRecruitOptions,
  removeMemberInstance,
} from "./party.js";
import { CHARACTER_BY_ID, MAX_PARTY_SIZE } from "../data/characters.js";
import {
  collectDeckCardIds,
  getCardTemplate,
  getUpgradedCardStats,
  pickRandomUpgradeOptions,
} from "./cardUpgrade.js";

/** @typedef {'select' | 'village' | 'event' | 'battle' | 'gameover' | 'victory'} RunPhase */

/**
 * @typedef {Object} PartyMemberStatus
 * @property {string} id 實例 ID
 * @property {string} characterId 角色模板 ID
 * @property {number} hp
 * @property {number} maxHp
 */

/**
 * @typedef {Object} RunState
 * @property {RunPhase} phase
 * @property {number} floor
 * @property {number} memberSeq
 * @property {{ memberIds: string[], leaderId: string | null }} party
 * @property {Record<string, PartyMemberStatus>} partyStatus
 * @property {string[]} messages
 * @property {boolean} villageActionUsed 本趟村莊是否已選擇強化或招募
 * @property {Record<string, number>} cardUpgrades 卡牌模板 ID → 強化等級
 * @property {{
 *   type: 'recruit',
 *   step: 'choose' | 'replace',
 *   options: string[],
 *   replaceMode: boolean,
 *   pickedCharacterId?: string,
 * } | {
 *   type: 'upgrade',
 *   options: string[],
 * } | null} pendingEvent
 */

function sumPartyHp(partyStatus) {
  return Object.values(partyStatus).reduce((sum, m) => sum + m.hp, 0);
}

function sumPartyMaxHp(partyStatus) {
  return Object.values(partyStatus).reduce((sum, m) => sum + m.maxHp, 0);
}

/** @param {RunState} run */
function healPartyToFull(run) {
  /** @type {Record<string, PartyMemberStatus>} */
  const partyStatus = {};
  for (const [id, st] of Object.entries(run.partyStatus)) {
    partyStatus[id] = { ...st, hp: st.maxHp };
  }
  return partyStatus;
}

/**
 * @param {string[]} templateIds 開局選擇的角色模板（3 個）
 */
export function createRun(templateIds) {
  let memberSeq = 0;
  const memberIds = [];
  /** @type {Record<string, PartyMemberStatus>} */
  const partyStatus = {};

  for (const characterId of templateIds) {
    memberSeq += 1;
    const instanceId = makeInstanceId(characterId, memberSeq);
    const maxHp = CHARACTER_BY_ID[characterId]?.maxHp ?? 40;
    memberIds.push(instanceId);
    partyStatus[instanceId] = {
      id: instanceId,
      characterId,
      hp: maxHp,
      maxHp,
    };
  }

  const party = createParty(memberIds);
  const names = memberIds
    .map((id) => getMemberDisplayName({ party, partyStatus }, id))
    .join("、");

  return {
    phase: "battle",
    floor: 1,
    memberSeq,
    party,
    partyStatus,
    messages: [`${names} 組成初始隊伍，冒險開始。`],
    villageActionUsed: false,
    pendingEvent: null,
    cardUpgrades: {},
  };
}

/**
 * @param {RunState} run
 */
export function enterVillage(run) {
  return {
    ...run,
    phase: "village",
    partyStatus: healPartyToFull(run),
    villageActionUsed: false,
    pendingEvent: null,
    messages: [
      ...run.messages,
      "抵達村莊，全隊生命回滿。強化卡片或招募擇一，之後前往下一戰。",
    ],
  };
}

/**
 * @param {RunState} run
 */
export function startUpgradeEvent(run) {
  if (run.villageActionUsed) {
    return {
      ...run,
      messages: [...run.messages, "本次村莊已做出選擇。"],
    };
  }

  const deckIds = collectDeckCardIds(run.party, run.partyStatus);
  const options = pickRandomUpgradeOptions(deckIds, 3);
  if (options.length === 0) {
    return {
      ...run,
      messages: [...run.messages, "沒有可強化的卡牌。"],
    };
  }

  const optionNames = options
    .map((id) => getCardTemplate(id)?.name ?? id)
    .join(" / ");

  return {
    ...run,
    villageActionUsed: true,
    phase: "event",
    pendingEvent: { type: "upgrade", options },
    messages: [...run.messages, `鍛造師提供強化：${optionNames}（三選一，全隊同名卡同步提升）。`],
  };
}

/**
 * @param {RunState} run
 * @param {string} cardId
 */
export function chooseCardUpgrade(run, cardId) {
  const ev = run.pendingEvent;
  if (!ev || ev.type !== "upgrade" || !ev.options.includes(cardId)) return run;

  const template = getCardTemplate(cardId);
  const prevLevel = run.cardUpgrades?.[cardId] ?? 0;
  const nextLevel = prevLevel + 1;
  const upgraded = template ? getUpgradedCardStats(template, nextLevel) : null;
  const name = upgraded?.name ?? cardId;

  return {
    ...run,
    phase: "battle",
    pendingEvent: null,
    cardUpgrades: { ...run.cardUpgrades, [cardId]: nextLevel },
    messages: [
      ...run.messages,
      `強化「${name}」：全隊 ${template?.name ?? cardId} 效果提升（Lv.${nextLevel}）。出發下一戰。`,
    ],
  };
}

/** @deprecated 使用 startUpgradeEvent */
export function restInVillage(run) {
  return startUpgradeEvent(run);
}

/**
 * @param {RunState} run
 * @param {string} characterId
 */
function addCharacterInstance(run, characterId) {
  const nextSeq = run.memberSeq + 1;
  const instanceId = makeInstanceId(characterId, nextSeq);
  const maxHp = CHARACTER_BY_ID[characterId]?.maxHp ?? 40;
  const name = CHARACTER_BY_ID[characterId]?.name ?? characterId;

  return {
    ...run,
    memberSeq: nextSeq,
    party: addMemberInstance(run.party, instanceId),
    partyStatus: {
      ...run.partyStatus,
      [instanceId]: { id: instanceId, characterId, hp: maxHp, maxHp },
    },
    messages: [
      ...run.messages,
      `${name} 加入隊伍（${run.party.memberIds.length + 1}/${MAX_PARTY_SIZE}）。`,
    ],
  };
}

/**
 * @param {RunState} run
 */
export function startRecruitEvent(run) {
  if (run.villageActionUsed) {
    return {
      ...run,
      messages: [...run.messages, "本次村莊已做出選擇。"],
    };
  }

  const options = pickRandomRecruitOptions(2);
  const replaceMode = !canRecruit(run.party);

  const optionNames = options
    .map((id) => CHARACTER_BY_ID[id]?.name ?? id)
    .join(" / ");

  return {
    ...run,
    villageActionUsed: true,
    phase: "event",
    pendingEvent: {
      type: "recruit",
      step: "choose",
      options,
      replaceMode,
    },
    messages: [
      ...run.messages,
      replaceMode
        ? `隊伍已滿，流浪同伴現身：${optionNames}（可擇一替換隊友）。`
        : `流浪同伴現身：${optionNames}（全角色池隨機二選一，可重複類型）。`,
    ],
  };
}

/**
 * @param {RunState} run
 * @param {string} characterId
 */
export function chooseRecruitCandidate(run, characterId) {
  const ev = run.pendingEvent;
  if (!ev || ev.type !== "recruit" || ev.step !== "choose") return run;
  if (!ev.options.includes(characterId)) return run;

  const name = CHARACTER_BY_ID[characterId]?.name ?? characterId;

  if (!ev.replaceMode) {
    const next = addCharacterInstance(run, characterId);
    return {
      ...next,
      phase: "battle",
      pendingEvent: null,
      messages: [...next.messages, "出發下一戰。"],
    };
  }

  return {
    ...run,
    phase: "event",
    pendingEvent: {
      ...ev,
      step: "replace",
      pickedCharacterId: characterId,
    },
    messages: [...run.messages, `選擇 ${name}，請點選要替換的隊友。`],
  };
}

/**
 * @param {RunState} run
 */
export function cancelReplaceStep(run) {
  const ev = run.pendingEvent;
  if (!ev || ev.type !== "recruit" || ev.step !== "replace") return run;
  return {
    ...run,
    pendingEvent: {
      type: "recruit",
      step: "choose",
      options: ev.options,
      replaceMode: true,
    },
    messages: [...run.messages, "返回招募選項。"],
  };
}

/**
 * @param {RunState} run
 * @param {string} instanceIdToReplace
 */
export function replacePartyMember(run, instanceIdToReplace) {
  const ev = run.pendingEvent;
  if (!ev || ev.type !== "recruit" || ev.step !== "replace" || !ev.pickedCharacterId) {
    return run;
  }
  if (!run.party.memberIds.includes(instanceIdToReplace)) return run;

  const newCharId = ev.pickedCharacterId;
  const oldName = getMemberDisplayName(run, instanceIdToReplace);
  const newName = CHARACTER_BY_ID[newCharId]?.name ?? newCharId;

  const nextSeq = run.memberSeq + 1;
  const newInstanceId = makeInstanceId(newCharId, nextSeq);
  const maxHp = CHARACTER_BY_ID[newCharId]?.maxHp ?? 40;

  const { [instanceIdToReplace]: _removed, ...restStatus } = run.partyStatus;
  const party = removeMemberInstance(run.party, instanceIdToReplace);
  const partyWithNew = addMemberInstance(party, newInstanceId);

  return {
    ...run,
    phase: "battle",
    memberSeq: nextSeq,
    party: partyWithNew,
    partyStatus: {
      ...restStatus,
      [newInstanceId]: {
        id: newInstanceId,
        characterId: newCharId,
        hp: maxHp,
        maxHp,
      },
    },
    pendingEvent: null,
    messages: [
      ...run.messages,
      `${oldName} 離隊，由 ${newName} 接替（隊伍 ${partyWithNew.memberIds.length}/${MAX_PARTY_SIZE}）。出發下一戰。`,
    ],
  };
}

/** @deprecated 使用 chooseRecruitCandidate */
export function resolveRecruit(run, characterId) {
  return chooseRecruitCandidate(run, characterId);
}

/**
 * @param {RunState} run
 */
export function skipRecruitEvent(run) {
  return {
    ...run,
    phase: "battle",
    pendingEvent: null,
    messages: [...run.messages, "未招募同伴，出發下一戰。"],
  };
}

/**
 * @param {RunState} run
 */
export function dismissEvent(run) {
  return { ...run, pendingEvent: null };
}

/**
 * @param {RunState} run
 */
export function advanceFloor(run) {
  const nextFloor = run.floor + 1;
  if (nextFloor > 8) {
    return { ...run, phase: "victory", floor: nextFloor };
  }
  return { ...run, floor: nextFloor, phase: run.phase === "gameover" ? "gameover" : run.phase };
}

/**
 * @param {RunState} run
 */
export function getRunDeck(run) {
  return buildBattleDeck(run.party, run.partyStatus, run.cardUpgrades ?? {});
}

/**
 * @param {RunState} run
 */
export function getRunPartyForBattle(run) {
  return run.party.memberIds
    .map((id) => run.partyStatus[id])
    .filter(Boolean)
    .map((m) => ({ ...m, hp: m.maxHp, block: 0, taunt: false }));
}

/**
 * @param {RunState} run
 */
export function applyBattleResultToRun(run, partyMembers) {
  const nextStatus = { ...run.partyStatus };
  for (const m of partyMembers) {
    if (!nextStatus[m.id]) continue;
    nextStatus[m.id] = {
      ...nextStatus[m.id],
      hp: Math.max(0, Math.min(nextStatus[m.id].maxHp, m.hp)),
    };
  }

  const totalHp = sumPartyHp(nextStatus);
  const nextPhase = totalHp <= 0 ? "gameover" : run.phase;
  return { ...run, partyStatus: nextStatus, phase: nextPhase };
}

export function getRunHpSummary(run) {
  return { hp: sumPartyHp(run.partyStatus), maxHp: sumPartyMaxHp(run.partyStatus) };
}
