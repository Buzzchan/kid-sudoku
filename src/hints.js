// 提示文案：把求解器找到的"下一步技巧"翻译成一年级孩子能懂的话。
//
// 核心设计：提示分三档，逐步加码，而不是一上来就给答案。
//   第 1 档  指区域   —— "看看这一行"            （只给方向）
//   第 2 档  讲道理   —— "这一行只缺一个数"       （给思路）
//   第 3 档  给答案   —— "所以这一格填 3"         （兜底，不卡死）
// 孩子点一次提示只前进一档。这样提示是在"教"，不是在"代做"。
//
// 每档返回：{ text, cells, target }
//   text   —— 要显示/朗读的话
//   cells  —— 需要高亮的格子
//   target —— 最终要填的那一格（第 1、2 档为 null）

const UNIT_NAME = { row: '行', col: '列', box: '宫' };

/** 单元的中文说法：第 2 行 / 第 3 列 / 这一宫 */
function unitLabel(unit) {
  if (unit.type === 'box') return '这一宫';
  return `第 ${unit.index + 1} ${UNIT_NAME[unit.type]}`;
}

function unitCells(step) {
  if (step.unitCells) return step.unitCells;
  if (step.unit) return step.unitCells || [];
  return [];
}

/**
 * 为求解器的一步生成三档提示。
 * @param {object} step   humanSolve 返回的 first 步骤
 * @param {number} n      边长
 * @returns {{stages: Array<{text:string, cells:number[], target:number|null}>, tech:string}}
 */
export function buildHint(step, n) {
  const tech = step.tech;

  // ── tier 1：只缺一格 ──
  if (tech === 'lastCell') {
    const label = unitLabel(step.unit);
    const cells = step.unitCells;
    return {
      tech,
      stages: [
        { text: `看看${label}。`, cells, target: null },
        { text: `${label}只缺一个数，别的都填好了。`, cells, target: null },
        { text: `缺的是 ${step.digit}，填在这里。`, cells, target: step.cell },
      ],
    };
  }

  // ── tier 2/3：排除法（宫内 / 行列） ──
  if (tech === 'hiddenSingleBox' || tech === 'hiddenSingleLine') {
    const label = unitLabel(step.unit);
    const cells = step.unitCells;
    const blockers = step.blockers || [];
    return {
      tech,
      stages: [
        { text: `在${label}里找一找 ${step.digit}。`, cells, target: null },
        {
          text: `别的地方都放不下 ${step.digit}，只剩这一格。`,
          cells: [...new Set([...cells, ...blockers])],
          target: null,
        },
        { text: `所以这里填 ${step.digit}。`, cells: [step.cell], target: step.cell },
      ],
    };
  }

  // ── tier 4：唯一余数 ──
  if (tech === 'nakedSingle') {
    const all = step.units.flatMap((u) => u.cells);
    const cells = [...new Set(all)];
    const seen = step.seen.join('、');
    return {
      tech,
      stages: [
        { text: '看看这一格。', cells: [step.cell], target: null },
        { text: `它所在的行、列、宫里已经有 ${seen}。`, cells, target: null },
        { text: `只剩下 ${step.digit}，填在这里。`, cells: [step.cell], target: step.cell },
      ],
    };
  }

  // ── tier 5：区块排除 ──
  if (tech === 'locked') {
    const boxLabel = '这一宫';
    const lineLabel = unitLabel(step.line);
    const cells = [...new Set([...step.box.cells, ...step.line.cells])];
    return {
      tech,
      stages: [
        { text: `看看${boxLabel}里的 ${step.digit}。`, cells: step.box.cells, target: null },
        {
          text: `${boxLabel}里的 ${step.digit} 都挤在${lineLabel}，所以${lineLabel}别处不能放 ${step.digit}。`,
          cells,
          target: null,
        },
        { text: `划掉这些格里的 ${step.digit}，再找找看。`, cells: step.elimCells, target: null },
      ],
    };
  }

  // ── tier 6：数对 ──
  if (tech === 'nakedPair') {
    const label = unitLabel(step.unit);
    const [a, b] = step.pairCells;
    const d = step.digits.join(' 和 ');
    return {
      tech,
      stages: [
        { text: `看看${label}里的这两格。`, cells: [a, b], target: null },
        { text: `这两格只能是 ${d}，别的格子就不能再放这两个数。`, cells: step.unitCells, target: null },
        { text: `把别的格子里的 ${step.digits.join('、')} 划掉。`, cells: step.elimCells, target: null },
      ],
    };
  }

  return {
    tech,
    stages: [{ text: '再仔细看看这一格。', cells: [step.cell ?? 0], target: step.cell ?? null }],
  };
}

/** 鼓励语：完成一局时随机挑一句 */
export const PRAISE = [
  '棒极了！',
  '太厉害了！',
  '又过一关！',
  '真聪明！',
  '好样的！',
  '越来越熟练了！',
  '全部填对啦！',
];

export function randomPraise(rnd = Math.random) {
  return PRAISE[Math.floor(rnd() * PRAISE.length)];
}
