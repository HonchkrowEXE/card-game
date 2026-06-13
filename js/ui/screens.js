import {
  getCharacterPool,
  CHARACTER_BY_ID,
  MAX_PARTY_SIZE,
  OPENING_PARTY_SIZE,
} from "../data/characters.js";
import { getPartyRosterEntries, getMemberDisplayName } from "../run/party.js";
import {
  createRun,
  enterVillage,
  startUpgradeEvent,
  chooseCardUpgrade,
  startRecruitEvent,
  chooseRecruitCandidate,
  replacePartyMember,
  cancelReplaceStep,
  skipRecruitEvent,
  advanceFloor,
  getRunDeck,
  getRunPartyForBattle,
  applyBattleResultToRun,
  getRunHpSummary,
} from "../run/runState.js";
import { getCardTemplate, getUpgradedCardStats } from "../run/cardUpgrade.js";
import {
  createBattle,
  initBattleOpening,
  playCard,
  endPlayerTurn,
  getCardTarget,
  getValidTargets,
  getDefaultTarget,
  getTargetHint,
} from "../battle/battle.js";

/** @type {import('../run/runState.js').RunState | null} */
let run = null;

/** @type {import('../battle/battle.js').BattleState | null} */
let battle = null;

/** @type {string[]} */
let openingSelection = [];

/** @type {number | null} */
let aimingHandIndex = null;

/** @type {{ x: number, y: number } | null} */
let arrowOrigin = null;

/** @type {HTMLElement | null} */
let activeAimCardEl = null;

const $ = (id) => document.getElementById(id);

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function onDocumentPointerMove(e) {
  if (aimingHandIndex === null) return;
  moveCardAim(e);
}

function onDocumentPointerUp(e) {
  if (aimingHandIndex === null || !activeAimCardEl) return;
  endCardAim(activeAimCardEl, e);
  document.removeEventListener("pointermove", onDocumentPointerMove);
  document.removeEventListener("pointerup", onDocumentPointerUp);
  document.removeEventListener("pointercancel", onDocumentPointerCancel);
}

function onDocumentPointerCancel() {
  activeAimCardEl?.classList.remove("dragging");
  clearAimState();
  document.removeEventListener("pointermove", onDocumentPointerMove);
  document.removeEventListener("pointerup", onDocumentPointerUp);
  document.removeEventListener("pointercancel", onDocumentPointerCancel);
}

function getBattleLayoutEl() {
  return document.querySelector('[data-screen="battle"] .battle-layout');
}

function clearAimState() {
  aimingHandIndex = null;
  arrowOrigin = null;
  activeAimCardEl = null;
  hideTargetArrow();
  clearDropHighlights();
  const banner = $("targetingBanner");
  if (banner) banner.classList.add("hidden");
}

function showAimBanner(handIndex) {
  const banner = $("targetingBanner");
  const text = $("targetingText");
  if (!banner || !battle) return;
  const card = battle.hand[handIndex];
  banner.classList.remove("hidden");
  if (text && card) {
    text.textContent = `以箭頭指向：${getTargetHint(card)}（放開施放）`;
  }
}

function showTargetArrow(x1, y1, x2, y2) {
  const layout = getBattleLayoutEl();
  const svg = $("targetArrowLayer");
  const line = $("targetArrowLine");
  if (!layout || !svg || !line) return;

  const rect = layout.getBoundingClientRect();
  line.setAttribute("x1", String(x1 - rect.left));
  line.setAttribute("y1", String(y1 - rect.top));
  line.setAttribute("x2", String(x2 - rect.left));
  line.setAttribute("y2", String(y2 - rect.top));
  svg.classList.remove("hidden");
}

function hideTargetArrow() {
  $("targetArrowLayer")?.classList.add("hidden");
}

function updateDropHighlights() {
  if (aimingHandIndex === null) return;
  document.querySelectorAll("[data-drop-kind]").forEach((el) => {
    const kind = /** @type {'enemy'|'ally'} */ (el.getAttribute("data-drop-kind"));
    const index = Number(el.getAttribute("data-drop-index"));
    el.classList.toggle("drop-target", canDropOn(aimingHandIndex, kind, index));
  });
}

function clearDropHighlights() {
  document.querySelectorAll(".drop-target, .drag-over").forEach((el) => {
    el.classList.remove("drop-target", "drag-over");
  });
}

function highlightTargetAtPoint(clientX, clientY) {
  document.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
  if (aimingHandIndex === null) return;

  const hit = document.elementFromPoint(clientX, clientY)?.closest("[data-drop-kind]");
  if (!hit) return;

  const kind = /** @type {'enemy'|'ally'} */ (hit.getAttribute("data-drop-kind"));
  const index = Number(hit.getAttribute("data-drop-index"));
  if (canDropOn(aimingHandIndex, kind, index)) {
    hit.classList.add("drag-over");
  }
}

/**
 * @param {number} handIndex
 * @param {HTMLElement} cardEl
 * @param {PointerEvent} e
 */
function startCardAim(handIndex, cardEl, e) {
  aimingHandIndex = handIndex;
  activeAimCardEl = cardEl;
  const rect = cardEl.getBoundingClientRect();
  arrowOrigin = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  cardEl.classList.add("dragging");
  showAimBanner(handIndex);
  updateDropHighlights();
  showTargetArrow(arrowOrigin.x, arrowOrigin.y, e.clientX, e.clientY);
  document.addEventListener("pointermove", onDocumentPointerMove);
  document.addEventListener("pointerup", onDocumentPointerUp);
  document.addEventListener("pointercancel", onDocumentPointerCancel);
}

/**
 * @param {PointerEvent} e
 */
function moveCardAim(e) {
  if (aimingHandIndex === null || !arrowOrigin) return;
  showTargetArrow(arrowOrigin.x, arrowOrigin.y, e.clientX, e.clientY);
  highlightTargetAtPoint(e.clientX, e.clientY);
}

/**
 * @param {HTMLElement} cardEl
 * @param {PointerEvent} e
 */
function endCardAim(cardEl, e) {
  if (aimingHandIndex === null) return;

  const handIndex = aimingHandIndex;
  const card = battle?.hand[handIndex];
  cardEl.classList.remove("dragging");
  activeAimCardEl = null;

  const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest("[data-drop-kind]");
  clearAimState();

  if (!card || !battle) return;

  const tk = getCardTarget(card);
  if (!hit) {
    if (tk === "allEnemies" || tk === "allAllies" || tk === "self") {
      tryPlayCard(handIndex, getDefaultTarget(battle, card));
    }
    return;
  }

  const kind = /** @type {'enemy'|'ally'} */ (hit.getAttribute("data-drop-kind"));
  const index = Number(hit.getAttribute("data-drop-index"));
  if (!canDropOn(handIndex, kind, index)) return;

  const target =
    tk === "allEnemies" || tk === "allAllies"
      ? getDefaultTarget(battle, card)
      : { kind, index };

  tryPlayCard(handIndex, target);
}

/**
 * @param {number} handIndex
 * @param {'enemy' | 'ally'} kind
 * @param {number} index
 */
function canDropOn(handIndex, kind, index) {
  if (!battle) return false;
  const card = battle.hand[handIndex];
  if (!card) return false;

  const targetKind = getCardTarget(card);
  if (targetKind === "allEnemies" && kind === "enemy") {
    return battle.enemies[index]?.hp > 0;
  }
  if (targetKind === "allAllies" && kind === "ally") {
    return battle.partyMembers[index]?.hp > 0;
  }

  const valid = getValidTargets(battle, card);
  return valid.some((v) => v.kind === kind && v.index === index);
}

function tryPlayCard(handIndex, target = null) {
  if (!battle || battle.status !== "playing") return;

  const card = battle.hand[handIndex];
  if (!card) return;

  if (battle.energy < card.cost) {
    battle = { ...battle, log: ["能量不足。", ...battle.log] };
    renderBattle();
    return;
  }

  if (!target) {
    target = getDefaultTarget(battle, card);
  }

  if (!target) {
    battle = { ...battle, log: ["沒有可施放的目標。", ...battle.log] };
    renderBattle();
    return;
  }

  battle = playCard(battle, handIndex, target);
  clearAimState();
  renderBattle();
  if (battle.status !== "playing") onBattleEnd();
}

function showScreen(name) {
  document.querySelectorAll(".screen").forEach((el) => {
    el.classList.toggle("hidden", el.dataset.screen !== name);
  });
}

function renderPartyRoster(containerId) {
  const el = $(containerId);
  if (!el || !run) return;

  const entries = getPartyRosterEntries(run.party, run.partyStatus);
  el.innerHTML = "";

  entries.forEach((entry, i) => {
    const st = entry.status;
    const displayName = getMemberDisplayName(run, entry.instanceId);
    const chip = document.createElement("div");
    chip.className = "party-member" + (i === 0 ? " is-leader" : "");
    chip.innerHTML = `
      <strong>${displayName}</strong>
      <span>${entry.def?.title ?? ""}</span>
      <small>HP ${st ? `${st.hp}/${st.maxHp}` : "?"}</small>
    `;
    el.appendChild(chip);
  });

  for (let i = entries.length; i < MAX_PARTY_SIZE; i++) {
    const empty = document.createElement("div");
    empty.className = "party-member empty";
    empty.textContent = "空位";
    el.appendChild(empty);
  }
}

function toggleOpeningPick(characterId) {
  const idx = openingSelection.indexOf(characterId);
  if (idx >= 0) {
    openingSelection.splice(idx, 1);
  } else if (openingSelection.length < OPENING_PARTY_SIZE) {
    openingSelection.push(characterId);
  }
  renderSelectScreen();
}

function confirmOpeningParty() {
  if (openingSelection.length !== OPENING_PARTY_SIZE) return;
  run = createRun([...openingSelection]);
  battle = null;
  openingSelection = [];
  startBattleFromRun();
}

function renderSelectScreen() {
  const list = $("starterList");
  if (!list) return;
  list.innerHTML = "";

  const countEl = $("selectCount");
  if (countEl) countEl.textContent = String(openingSelection.length);

  const confirmBtn = $("btnConfirmParty");
  if (confirmBtn) {
    confirmBtn.disabled = openingSelection.length !== OPENING_PARTY_SIZE;
  }

  const full = openingSelection.length >= OPENING_PARTY_SIZE;

  getCharacterPool().forEach((char) => {
    const selected = openingSelection.includes(char.id);
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "character-pick" + (selected ? " selected" : "");
    btn.disabled = full && !selected;
    btn.innerHTML = `
      <h3>${char.name}</h3>
      <p class="role">${char.title}</p>
      <p>${char.blurb}</p>
      <p class="stat">生命 ${char.maxHp} · 起始 ${char.deckCardIds.length} 張牌</p>
      ${selected ? '<p class="picked-tag">已選</p>' : ""}
    `;
    btn.onclick = () => toggleOpeningPick(char.id);
    list.appendChild(btn);
  });
}

function goToVillage() {
  if (!run) return;
  if (run.phase !== "village") {
    run = enterVillage(run);
  }
  if (run.pendingEvent) {
    renderEventScreen();
    showScreen("event");
    return;
  }
  renderVillage();
  showScreen("village");
}

function proceedToNextBattle() {
  if (!run) return;
  run = { ...run, phase: "battle", pendingEvent: null };
  startBattleFromRun();
}

function renderVillage() {
  if (!run) return;

  if (run.pendingEvent) {
    renderEventScreen();
    showScreen("event");
    return;
  }

  const sum = getRunHpSummary(run);
  const clearedFloor = Math.max(0, run.floor - 1);
  setText("villageFloor", String(clearedFloor));
  setText("villageNextFloor", String(run.floor));
  setText("villageHp", `${sum.hp} / ${sum.maxHp}`);
  setText("villagePartyCount", `${run.party.memberIds.length} / ${MAX_PARTY_SIZE}`);
  renderPartyRoster("villageParty");

  const used = run.villageActionUsed;
  const upgradeBtn = $("btnVillageUpgrade");
  const recruitBtn = $("btnVillageRecruit");
  if (upgradeBtn) {
    upgradeBtn.disabled = used;
    upgradeBtn.textContent = used ? "已選擇（本趟村莊）" : "強化卡片（三選一）";
  }
  if (recruitBtn) {
    recruitBtn.disabled = used;
    recruitBtn.textContent = used ? "已選擇（本趟村莊）" : "招募";
  }

  if (used && run.phase === "village") {
    const resume = document.createElement("button");
    resume.type = "button";
    resume.textContent = "繼續（前往下一戰）";
    resume.onclick = () => proceedToNextBattle();
    const actions = document.querySelector(".village-actions");
    if (actions && !$("btnVillageResume")) {
      resume.id = "btnVillageResume";
      actions.appendChild(resume);
    }
  } else {
    $("btnVillageResume")?.remove();
  }

  const log = $("villageLog");
  if (log) log.textContent = run.messages.slice(-6).join("\n");
}

function renderEventScreen() {
  if (!run?.pendingEvent) return;

  const title = $("eventTitle");
  const body = $("eventBody");
  const actions = $("eventActions");
  if (!title || !body || !actions) return;

  actions.innerHTML = "";

  if (run.pendingEvent.type === "upgrade") {
    const ev = run.pendingEvent;
    title.textContent = "強化卡片";
    body.textContent =
      "從牌組中隨機三選一。強化後全隊同名卡牌效果提升（每級 +3 數值）。";

    ev.options.forEach((cardId) => {
      const template = getCardTemplate(cardId);
      if (!template) return;

      const curLevel = run.cardUpgrades?.[cardId] ?? 0;
      const next = getUpgradedCardStats(template, curLevel + 1);

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "character-pick";
      btn.innerHTML = `
        <h3>${next.name}</h3>
        <p class="role">${
          template.type === "attack"
            ? "攻擊"
            : template.type === "heal"
              ? "治療"
              : template.type === "taunt"
                ? "嘲諷"
                : "格擋"
        } · 費用 ${template.cost}</p>
        <p>${next.desc}</p>
        <p class="stat">${curLevel > 0 ? `目前 Lv.${curLevel} → ` : ""}強化後 Lv.${curLevel + 1}</p>
      `;
      btn.onclick = () => {
        run = chooseCardUpgrade(run, cardId);
        proceedToNextBattle();
      };
      actions.appendChild(btn);
    });
    return;
  }

  if (run.pendingEvent.type === "recruit") {
    const ev = run.pendingEvent;

    if (ev.step === "choose") {
      title.textContent = ev.replaceMode ? "隊伍已滿 · 替換招募" : "招募同伴";
      body.textContent = ev.replaceMode
        ? `從全部角色中隨機二選一（可重複類型）。選定後請指定要替換的隊友。`
        : `從全部角色中隨機二選一（可重複類型）。隊伍 ${run.party.memberIds.length}/${MAX_PARTY_SIZE}。`;

      ev.options.forEach((id) => {
        const c = CHARACTER_BY_ID[id];
        if (!c) return;

        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "character-pick";
        btn.innerHTML = `
          <h3>${c.name}</h3>
          <p class="role">${c.title}</p>
          <p>${c.blurb}</p>
          <p class="stat">+${c.maxHp} 生命 · +${c.deckCardIds.length} 張牌</p>
        `;
        btn.onclick = () => {
          run = chooseRecruitCandidate(run, id);
          if (run.pendingEvent?.step === "replace") {
            renderEventScreen();
          } else {
            proceedToNextBattle();
          }
        };
        actions.appendChild(btn);
      });

      const skip = document.createElement("button");
      skip.type = "button";
      skip.className = "btn-secondary";
      skip.textContent = "不招募，前往下一戰";
      skip.onclick = () => {
        run = skipRecruitEvent(run);
        proceedToNextBattle();
      };
      actions.appendChild(skip);
      return;
    }

    if (ev.step === "replace" && ev.pickedCharacterId) {
      const picked = CHARACTER_BY_ID[ev.pickedCharacterId];
      title.textContent = "選擇替換對象";
      body.textContent = `將由「${picked?.name ?? ev.pickedCharacterId}」接替被替換的隊友（其卡牌自牌組移除）。`;

      run.party.memberIds.forEach((instanceId) => {
        const st = run.partyStatus[instanceId];
        const def = st ? CHARACTER_BY_ID[st.characterId] : null;
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "character-pick";
        btn.innerHTML = `
          <h3>${getMemberDisplayName(run, instanceId)}</h3>
          <p class="role">${def?.title ?? ""}</p>
          <p class="stat">目前 HP ${st?.hp ?? 0}/${st?.maxHp ?? 0}</p>
        `;
        btn.onclick = () => {
          run = replacePartyMember(run, instanceId);
          proceedToNextBattle();
        };
        actions.appendChild(btn);
      });

      const back = document.createElement("button");
      back.type = "button";
      back.className = "btn-secondary";
      back.textContent = "返回重選";
      back.onclick = () => {
        run = cancelReplaceStep(run);
        renderEventScreen();
      };
      actions.appendChild(back);
    }
  }
}

function enemyForFloor(floor) {
  const count = 5;
  const baseHp = 26 + floor * 6;
  const baseAtk = 5 + Math.floor(floor / 2) * 2;

  const hasSmallBoss = floor % 3 === 0;
  const hasBigBoss = floor % 6 === 0;
  const bossIndex = 2; // 固定第 3 位為 BOSS（0-based）

  return Array.from({ length: count }, (_, i) => {
    const isBigBoss = hasBigBoss && i === bossIndex;
    const isSmallBoss = !isBigBoss && hasSmallBoss && i === bossIndex;

    const hpMult = isBigBoss ? 2.4 : isSmallBoss ? 1.7 : 1;
    const atkMult = isBigBoss ? 1.8 : isSmallBoss ? 1.35 : 1;

    const hp = Math.floor((baseHp + i * 4) * hpMult);
    const attack = Math.max(1, Math.floor((baseAtk + (i % 2)) * atkMult));

    return {
      id: `enemy-${floor}-${i + 1}`,
      hp,
      attack,
      rank: isBigBoss ? "bigBoss" : isSmallBoss ? "smallBoss" : "mob",
    };
  });
}

function startBattleFromRun() {
  if (!run) {
    console.error("startBattleFromRun: run 為空");
    return;
  }

  try {
    clearAimState();
    const deck = getRunDeck(run);
    const partyMembers = getRunPartyForBattle(run);
    if (partyMembers.length === 0) {
      throw new Error("隊伍為空，無法開始戰鬥");
    }
    const enemies = enemyForFloor(run.floor);
    battle = createBattle(deck, partyMembers, enemies);
    battle = initBattleOpening(battle);

    showScreen("battle");
    renderBattle();
  } catch (err) {
    console.error("進入戰鬥失敗", err);
    alert(`進入戰鬥失敗：${err instanceof Error ? err.message : String(err)}`);
  }
}

function renderBattle() {
  if (!battle || !run) return;

  const partyHp = battle.partyMembers.reduce((sum, m) => sum + m.hp, 0);
  const partyMaxHp = battle.partyMembers.reduce((sum, m) => sum + m.maxHp, 0);
  setText("partyHp", `${partyHp} / ${partyMaxHp}`);
  setText(
    "playerEnergy",
    `${battle.energy} / ${battle.maxEnergy ?? battle.partyMembers.length}`
  );
  setText("battleFloor", String(run.floor));

  const enemyList = $("enemyList");
  const dragIdx = aimingHandIndex;

  if (enemyList) {
    enemyList.innerHTML = "";
    battle.enemies.forEach((e, idx) => {
      const rank = e.rank ?? "mob";
      const title =
        rank === "bigBoss" ? `大BOSS ${idx + 1}` : rank === "smallBoss" ? `小BOSS ${idx + 1}` : `敵人 ${idx + 1}`;
      const chip = document.createElement("div");
      const dead = e.hp <= 0;
      const canDrop =
        dragIdx !== null && !dead && canDropOn(dragIdx, "enemy", idx);
      chip.className =
        "enemy-chip" + (dead ? " dead" : "") + (canDrop ? " drop-target" : "");
      chip.dataset.dropKind = "enemy";
      chip.dataset.dropIndex = String(idx);
      chip.innerHTML = `
        <strong>${title}</strong>
        <div>HP ${e.hp}/${e.maxHp}</div>
        <div class="intent">意圖：攻擊 ${e.attack}</div>
      `;
      enemyList.appendChild(chip);
    });
  }

  setText("drawPileCount", String(battle.drawPile.length));
  setText("handCount", String(battle.hand.length));
  setText("discardPileCount", String(battle.discardPile.length));

  // 戰鬥中顯示戰鬥用的 hp/block（非 run.partyStatus）
  const partyEl = $("battleParty");
  if (partyEl) {
    partyEl.innerHTML = "";
    battle.partyMembers.forEach((m, idx) => {
      const st = run.partyStatus[m.id];
      const def = st ? CHARACTER_BY_ID[st.characterId] : null;
      const displayName = getMemberDisplayName(run, m.id);
      const dead = m.hp <= 0;
      const canDrop =
        dragIdx !== null && !dead && canDropOn(dragIdx, "ally", idx);
      const chip = document.createElement("div");
      chip.className =
        "party-member" +
        (dead ? " dead" : "") +
        (m.taunt ? " has-taunt" : "") +
        (canDrop ? " drop-target" : "");
      chip.dataset.dropKind = "ally";
      chip.dataset.dropIndex = String(idx);
      chip.innerHTML = `
        <strong>${displayName}${m.taunt ? '<span class="taunt-tag">嘲諷</span>' : ""}</strong>
        <small>${def?.title ?? ""} · HP ${m.hp}/${m.maxHp} · 格擋 ${m.block}</small>
      `;
      partyEl.appendChild(chip);
    });
  }

  const handEl = $("hand");
  if (!handEl) {
    console.error("找不到 #hand 元素");
    return;
  }
  handEl.innerHTML = "";
  const disabled = battle.status !== "playing";

  battle.hand.forEach((card, index) => {
    const owner = run ? getMemberDisplayName(run, card.ownerId) : "";
    const cardEl = document.createElement("div");
    const noEnergy = battle.energy < card.cost;
    const isAiming = aimingHandIndex === index;
    cardEl.className =
      "card" +
      (disabled || noEnergy ? " disabled" : "") +
      (isAiming ? " dragging" : "");
    const targetLabel = getTargetHint(card);
    cardEl.innerHTML = `
      <div class="card-cost">費用 ${card.cost}</div>
      <div class="card-owner">${owner} · ${targetLabel}</div>
      <h3>${card.name}</h3>
      <p>${card.desc}</p>
    `;

    if (!disabled && !noEnergy) {
      cardEl.addEventListener("pointerdown", (e) => {
        if (e.button !== 0 || aimingHandIndex !== null) return;
        e.preventDefault();
        startCardAim(index, cardEl, e);
      });
    }

    handEl.appendChild(cardEl);
  });

  const endBtn = $("endTurnBtn");
  if (endBtn) endBtn.disabled = disabled || aimingHandIndex !== null;
  setText("log", battle.log.join("\n"));

  if (aimingHandIndex !== null) updateDropHighlights();
}

function onBattleEnd() {
  if (!battle || !run) return;

  if (battle.status === "won") {
    run = applyBattleResultToRun(run, battle.partyMembers);
    if (run.phase === "gameover") {
      showScreen("gameover");
      return;
    }
    run = advanceFloor(run);
    if (run.phase === "victory") {
      showScreen("victory");
      return;
    }
    goToVillage();
  } else if (battle.status === "lost") {
    run = applyBattleResultToRun(run, battle.partyMembers);
    run = { ...run, phase: "gameover" };
    showScreen("gameover");
  }
}

function bindVillageActions() {
  $("btnVillageUpgrade")?.addEventListener("click", () => {
    if (!run || run.villageActionUsed) return;
    run = startUpgradeEvent(run);
    if (!run.pendingEvent) {
      renderVillage();
      return;
    }
    renderEventScreen();
    showScreen("event");
  });

  $("btnVillageRecruit")?.addEventListener("click", () => {
    if (!run || run.villageActionUsed) return;
    run = startRecruitEvent(run);
    if (!run.pendingEvent) {
      renderVillage();
      return;
    }
    renderEventScreen();
    showScreen("event");
  });

  $("btnRestart")?.addEventListener("click", resetToSelect);
  $("btnRestartVictory")?.addEventListener("click", resetToSelect);
  $("btnRestartGameover")?.addEventListener("click", resetToSelect);
}

function resetToSelect() {
  run = null;
  battle = null;
  openingSelection = [];
  clearAimState();
  renderSelectScreen();
  showScreen("select");
}

export function initApp() {
  $("btnConfirmParty")?.addEventListener("click", confirmOpeningParty);

  $("btnCancelTarget")?.addEventListener("click", () => {
    clearAimState();
    renderBattle();
  });

  $("endTurnBtn")?.addEventListener("click", () => {
    if (!battle || battle.status !== "playing" || aimingHandIndex !== null) return;
    clearAimState();
    battle = endPlayerTurn(battle);
    renderBattle();
    if (battle.status !== "playing") onBattleEnd();
  });

  bindVillageActions();
  renderSelectScreen();
  showScreen("select");
}
