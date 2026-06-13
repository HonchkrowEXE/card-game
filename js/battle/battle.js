import { CHARACTER_BY_ID } from "../data/characters.js";
import {
  getCardTarget,
  getValidTargets,
  getDefaultTarget,
} from "./targeting.js";

/**
 * @typedef {Object} BattleCard
 * @property {string} uid
 * @property {string} ownerId
 * @property {string} [ownerCharacterId]
 * @property {string} id
 * @property {string} name
 * @property {number} cost
 * @property {string} type
 * @property {number} value
 * @property {string} desc
 * @property {import('./targeting.js').TargetKind} [target]
 */

/**
 * @typedef {Object} BattleTarget
 * @property {'enemy' | 'ally'} kind
 * @property {number} index
 */

/**
 * @typedef {Object} BattleState
 * @property {{ id: string, characterId: string, hp: number, maxHp: number, block: number, taunt?: boolean }[]} partyMembers
 * @property {number} energy 本回合可用能量
 * @property {number} maxEnergy 每回合能量上限（= 隊伍人數，3～5）
 * @property {{ id: string, hp: number, maxHp: number, attack: number, rank?: string }[]} enemies
 * @property {BattleCard[]} drawPile
 * @property {BattleCard[]} hand
 * @property {BattleCard[]} discardPile
 * @property {string[]} eliminatedCharacterIds 本場已剔除的職業（不再抽取）
 * @property {'playing' | 'won' | 'lost'} status
 * @property {string[]} log
 */

/** 每回合能量 = 隊伍人數（3 人 3 點、4 人 4 點、5 人 5 點） */
export function getTurnEnergy(partyMembers) {
  return partyMembers.length;
}

/**
 * @param {BattleCard[]} deck
 * @param {{ id: string, hp: number, maxHp: number, block: number }[]} partyMembers
 * @param {{ id: string, hp: number, attack: number, rank?: string }[]} enemies
 */
export function createBattle(deck, partyMembers, enemies) {
  const drawPile = shuffle([...deck]);
  const members = partyMembers.map((m) => ({ ...m }));
  const maxEnergy = getTurnEnergy(members);

  return {
    partyMembers: members,
    energy: maxEnergy,
    maxEnergy,
    enemies: enemies.map((e, i) => ({
      id: e.id ?? `enemy-${i}`,
      hp: e.hp,
      maxHp: e.hp,
      attack: e.attack,
      rank: e.rank,
    })),
    drawPile,
    hand: [],
    discardPile: [],
    eliminatedCharacterIds: [],
    status: "playing",
    log: ["新戰鬥開始，全隊生命回滿。"],
  };
}

/**
 * @param {unknown[]} array
 */
export function shuffle(array) {
  const result = [...array];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/**
 * @param {BattleState} state
 * @param {number} count
 */
export function drawCards(state, count) {
  let next = filterEliminatedCards(cloneState(state));

  let drawn = 0;
  let safety = 0;
  const maxOps = (next.drawPile.length + next.discardPile.length + 1) * count + 20;

  while (drawn < count && safety < maxOps) {
    safety += 1;
    next = filterEliminatedCards(next);

    if (next.drawPile.length === 0) {
      if (next.discardPile.length === 0) break;
      const recycled = filterEliminatedCards({
        ...next,
        drawPile: shuffle(next.discardPile),
        discardPile: [],
      });
      next = recycled;
      if (recycled.drawPile.length > 0) {
        next.log = ["棄牌堆洗回抽牌堆。", ...next.log];
      }
      continue;
    }

    const card = next.drawPile.pop();
    if (!card || isCardEliminated(next, card)) continue;

    next.hand.push(card);
    drawn += 1;
  }

  return next;
}

/**
 * @param {BattleState} state
 */
export function startPlayerTurn(state) {
  let next = cloneState(state);
  next.maxEnergy = getTurnEnergy(next.partyMembers);
  next.energy = next.maxEnergy;
  next.partyMembers = next.partyMembers.map((m) => ({
    ...m,
    block: 0,
    taunt: false,
  }));
  next = drawCards(next, 5);
  next.log = [`你的回合開始，能量 ${next.maxEnergy}，抽 5 張牌。`, ...next.log];
  return next;
}

function clampHp(hp) {
  return Math.max(0, hp);
}

function aliveMemberIndices(members) {
  const idx = [];
  for (let i = 0; i < members.length; i++) if (members[i].hp > 0) idx.push(i);
  return idx;
}

/**
 * @param {{ taunt?: boolean }[]} partyMembers
 * @param {number[]} aliveIdx
 */
function pickEnemyAttackTarget(partyMembers, aliveIdx) {
  const tauntPool = aliveIdx.filter((i) => partyMembers[i].taunt);
  const pool = tauntPool.length > 0 ? tauntPool : aliveIdx;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * @param {BattleCard} card
 * @param {{ id: string, characterId?: string }[]} partyMembers
 */
function getCardCharacterId(card, partyMembers) {
  if (card.ownerCharacterId) return card.ownerCharacterId;
  return partyMembers.find((m) => m.id === card.ownerId)?.characterId ?? null;
}

/**
 * @param {BattleState} state
 * @param {BattleCard} card
 */
function isCardEliminated(state, card) {
  const cid = getCardCharacterId(card, state.partyMembers);
  return Boolean(cid && state.eliminatedCharacterIds.includes(cid));
}

/**
 * @param {BattleState} state
 */
function filterEliminatedCards(state) {
  const keep = (pile) => pile.filter((c) => !isCardEliminated(state, c));
  return {
    ...state,
    drawPile: keep(state.drawPile),
    hand: keep(state.hand),
    discardPile: keep(state.discardPile),
  };
}

/**
 * @param {{ hp: number, characterId?: string }[]} partyMembers
 * @param {string} characterId
 */
function hasAliveMemberWithCharacterId(partyMembers, characterId) {
  return partyMembers.some((m) => m.hp > 0 && m.characterId === characterId);
}

/**
 * @param {BattleState} state
 * @param {string} characterId
 */
function purgeProfessionCards(state, characterId) {
  const professionName = CHARACTER_BY_ID[characterId]?.name ?? characterId;
  const eliminatedCharacterIds = state.eliminatedCharacterIds.includes(characterId)
    ? state.eliminatedCharacterIds
    : [...state.eliminatedCharacterIds, characterId];

  const before =
    state.drawPile.length + state.hand.length + state.discardPile.length;
  const next = filterEliminatedCards({ ...state, eliminatedCharacterIds });
  const removed =
    before - next.drawPile.length - next.hand.length - next.discardPile.length;

  return {
    ...next,
    log: [
      `${professionName} 無存活隊員，${removed} 張職業卡自本場戰鬥移除（不再抽取）。`,
      ...state.log,
    ],
  };
}

/**
 * 隊員陣亡時：若場上無同職業存活者，剔除該職業所有卡牌。
 * @param {BattleState} state
 * @param {string} instanceId
 */
function handleMemberDeath(state, instanceId) {
  const member = state.partyMembers.find((m) => m.id === instanceId);
  if (!member || member.hp > 0 || !member.characterId) return state;

  const professionName = CHARACTER_BY_ID[member.characterId]?.name ?? member.characterId;

  if (hasAliveMemberWithCharacterId(state.partyMembers, member.characterId)) {
    return {
      ...state,
      log: [`${professionName} 陣亡，隊伍仍有同職業成員，職業卡牌保留。`, ...state.log],
    };
  }

  return purgeProfessionCards(state, member.characterId);
}

/**
 * @param {BattleState} state
 * @param {BattleCard} card
 * @param {BattleTarget | null} target
 */
function applyCardEffect(state, card, target) {
  const next = state;
  const kind = getCardTarget(card);

  if (card.type === "attack") {
    if (kind === "allEnemies") {
      let hit = 0;
      next.enemies = next.enemies.map((e) => {
        if (e.hp <= 0) return e;
        hit++;
        return { ...e, hp: clampHp(e.hp - card.value) };
      });
      next.log = [`使用 ${card.name}，對所有敵人造成 ${card.value} 點傷害。`, ...next.log];
      return next;
    }
    if (target?.kind === "enemy") {
      const t = next.enemies[target.index];
      if (t && t.hp > 0) {
        next.enemies[target.index] = { ...t, hp: clampHp(t.hp - card.value) };
        next.log = [`使用 ${card.name}，對敵人造成 ${card.value} 點傷害。`, ...next.log];
      } else {
        next.log = [`使用 ${card.name}，目標無效。`, ...next.log];
      }
    }
    return next;
  }

  if (card.type === "block") {
    if (kind === "allAllies") {
      next.partyMembers = next.partyMembers.map((m) =>
        m.hp > 0 ? { ...m, block: m.block + card.value } : m
      );
      next.log = [`使用 ${card.name}，全隊獲得 ${card.value} 點格擋。`, ...next.log];
      return next;
    }
    if (target?.kind === "ally") {
      const m = next.partyMembers[target.index];
      if (m && m.hp > 0) {
        next.partyMembers[target.index] = { ...m, block: m.block + card.value };
        next.log = [`使用 ${card.name}，獲得 ${card.value} 點格擋。`, ...next.log];
      }
    }
    return next;
  }

  if (card.type === "taunt") {
    if (target?.kind === "ally") {
      const m = next.partyMembers[target.index];
      if (m && m.hp > 0) {
        const blockGain = card.value || 0;
        next.partyMembers[target.index] = {
          ...m,
          taunt: true,
          block: m.block + blockGain,
        };
        const blockText = blockGain > 0 ? `並獲得 ${blockGain} 點格擋` : "";
        next.log = [
          `使用 ${card.name}，目標獲得嘲諷${blockText}（敵人本回合優先攻擊）。`,
          ...next.log,
        ];
      } else {
        next.log = [`使用 ${card.name}，目標無效。`, ...next.log];
      }
    }
    return next;
  }

  if (card.type === "heal") {
    if (kind === "allAllies") {
      next.partyMembers = next.partyMembers.map((m) =>
        m.hp > 0 ? { ...m, hp: Math.min(m.maxHp, m.hp + card.value) } : m
      );
      next.log = [`使用 ${card.name}，全隊回復 ${card.value} 點生命。`, ...next.log];
      return next;
    }
    if (target?.kind === "ally") {
      const m = next.partyMembers[target.index];
      if (m && m.hp > 0) {
        next.partyMembers[target.index] = { ...m, hp: Math.min(m.maxHp, m.hp + card.value) };
        next.log = [`使用 ${card.name}，回復 ${card.value} 點生命。`, ...next.log];
      }
    }
    return next;
  }

  return next;
}

/**
 * @param {BattleState} state
 * @param {number} index
 * @param {BattleTarget | null} [target]
 */
export function playCard(state, index, target = null) {
  if (state.status !== "playing") return state;

  const card = state.hand[index];
  if (!card) return state;

  if (isCardEliminated(state, card)) {
    return { ...state, log: ["該職業卡牌已剔除，無法打出。", ...state.log] };
  }

  const ownerCharId = getCardCharacterId(card, state.partyMembers);
  if (ownerCharId && !hasAliveMemberWithCharacterId(state.partyMembers, ownerCharId)) {
    return { ...state, log: ["該職業已無存活隊員，無法打出此卡。", ...state.log] };
  }

  if (state.energy < card.cost) {
    return { ...state, log: ["能量不足。", ...state.log] };
  }

  const cardTargetKind = getCardTarget(card);
  let resolvedTarget = target;

  if (cardTargetKind === "self" || cardTargetKind === "allEnemies" || cardTargetKind === "allAllies") {
    resolvedTarget = getDefaultTarget(state, card);
  } else if (!resolvedTarget) {
    resolvedTarget = getDefaultTarget(state, card);
  }

  if (cardTargetKind === "enemy" || cardTargetKind === "ally") {
    const valid = getValidTargets(state, card);
    if (valid.length === 0) {
      return { ...state, log: ["沒有可選擇的目標。", ...state.log] };
    }
    if (!resolvedTarget || !valid.some((v) => v.kind === resolvedTarget.kind && v.index === resolvedTarget.index)) {
      return { ...state, log: ["請選擇有效目標。", ...state.log] };
    }
  }

  let next = cloneState(state);
  next.energy -= card.cost;
  next = applyCardEffect(next, card, resolvedTarget);

  const used = next.hand.splice(index, 1)[0];
  next.discardPile.push(used);

  return checkBattleEnd(next);
}

/**
 * @param {BattleState} state
 */
export function endPlayerTurn(state) {
  if (state.status !== "playing") return state;

  let next = filterEliminatedCards(cloneState(state));
  while (next.hand.length > 0) {
    const card = next.hand.pop();
    if (card && !isCardEliminated(next, card)) {
      next.discardPile.push(card);
    }
  }

  next = enemyTurn(next);
  if (next.status === "playing") {
    next = startPlayerTurn(next);
  }

  return next;
}

/**
 * @param {BattleState} state
 */
function enemyTurn(state) {
  let next = cloneState(state);
  const aliveIdx = aliveMemberIndices(next.partyMembers);
  if (aliveIdx.length === 0) return checkBattleEnd(next);

  for (const e of next.enemies) {
    if (e.hp <= 0) continue;
    if (aliveIdx.length === 0) break;

    const pick = pickEnemyAttackTarget(next.partyMembers, aliveIdx);
    let damage = e.attack;

    const m = next.partyMembers[pick];
    let block = m.block;
    if (block > 0) {
      const blocked = Math.min(block, damage);
      block -= blocked;
      damage -= blocked;
    }

    const newHp = clampHp(m.hp - damage);
    next.partyMembers[pick] = { ...m, block, hp: newHp };
    const tauntNote = m.taunt ? "（嘲諷目標）" : "";
    next.log = [`敵人攻擊${tauntNote}（${e.attack}），造成 ${damage} 點傷害。`, ...next.log];

    if (newHp <= 0) {
      const idx = aliveIdx.indexOf(pick);
      if (idx >= 0) aliveIdx.splice(idx, 1);
      next = handleMemberDeath(next, m.id);
    }
  }

  return checkBattleEnd(next);
}

/**
 * @param {BattleState} state
 */
function checkBattleEnd(state) {
  const allEnemiesDown = state.enemies.every((e) => e.hp <= 0);
  const allMembersDown = state.partyMembers.every((m) => m.hp <= 0);

  if (allEnemiesDown) {
    return { ...state, status: "won", log: ["戰鬥勝利！", ...state.log] };
  }
  if (allMembersDown) {
    return { ...state, status: "lost", log: ["隊伍全滅……", ...state.log] };
  }
  return state;
}

/**
 * @param {BattleState} state
 */
function cloneState(state) {
  return {
    ...state,
    enemies: state.enemies.map((e) => ({ ...e })),
    partyMembers: state.partyMembers.map((m) => ({ ...m })),
    drawPile: [...state.drawPile],
    hand: [...state.hand],
    discardPile: [...state.discardPile],
    eliminatedCharacterIds: [...(state.eliminatedCharacterIds ?? [])],
    log: [...state.log],
  };
}

/**
 * @param {BattleState} state
 */
export function initBattleOpening(state) {
  return startPlayerTurn(state);
}

export { getCardTarget, getValidTargets, needsTargetSelection, getDefaultTarget, getTargetHint } from "./targeting.js";
