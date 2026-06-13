/** @typedef {'enemy' | 'ally' | 'self' | 'allEnemies' | 'allAllies'} TargetKind */

/**
 * @param {{ type: string, target?: TargetKind }} card
 */
export function getCardTarget(card) {
  if (card.target) return card.target;
  if (card.type === "attack") return "enemy";
  if (card.type === "block" || card.type === "heal" || card.type === "taunt") return "ally";
  return "enemy";
}

/**
 * @param {import('./battle.js').BattleState} state
 * @param {{ type: string, target?: TargetKind, ownerId?: string }} card
 * @returns {{ kind: 'enemy' | 'ally', index: number }[]}
 */
export function getValidTargets(state, card) {
  const kind = getCardTarget(card);

  if (kind === "enemy" || kind === "allEnemies") {
    return state.enemies
      .map((e, index) => ({ kind: /** @type {'enemy'} */ ("enemy"), index }))
      .filter((_, index) => state.enemies[index].hp > 0);
  }

  if (kind === "ally" || kind === "allAllies") {
    return state.partyMembers
      .map((m, index) => ({ kind: /** @type {'ally'} */ ("ally"), index }))
      .filter((_, index) => state.partyMembers[index].hp > 0);
  }

  if (kind === "self") {
    const index = state.partyMembers.findIndex((m) => m.id === card.ownerId && m.hp > 0);
    if (index >= 0) return [{ kind: "ally", index }];
    const fallback = state.partyMembers.findIndex((m) => m.hp > 0);
    if (fallback >= 0) return [{ kind: "ally", index: fallback }];
    return [];
  }

  return [];
}

/**
 * @param {import('./battle.js').BattleState} state
 * @param {{ type: string, target?: TargetKind, ownerId?: string }} card
 */
export function needsTargetSelection(state, card) {
  const kind = getCardTarget(card);
  if (kind === "self" || kind === "allEnemies" || kind === "allAllies") return false;
  return getValidTargets(state, card).length > 1;
}

/**
 * @param {import('./battle.js').BattleState} state
 * @param {{ type: string, target?: TargetKind, ownerId?: string }} card
 * @returns {{ kind: 'enemy' | 'ally', index: number } | null}
 */
export function getDefaultTarget(state, card) {
  const valid = getValidTargets(state, card);
  if (valid.length === 0) return null;
  if (getCardTarget(card) === "self") {
    const ownerIdx = state.partyMembers.findIndex((m) => m.id === card.ownerId && m.hp > 0);
    if (ownerIdx >= 0) return { kind: "ally", index: ownerIdx };
  }
  return valid[0];
}

/**
 * @param {{ type: string, target?: TargetKind }} card
 */
export function getTargetHint(card) {
  if (card.type === "taunt") return "選擇嘲諷目標";
  const kind = getCardTarget(card);
  const map = {
    enemy: "選擇 1 名敵人",
    ally: "選擇 1 名隊友",
    self: "自身",
    allEnemies: "所有敵人",
    allAllies: "所有隊友",
  };
  return map[kind] ?? "選擇目標";
}
