const VERDICT_CAP = 5;
const PROMPT_MAX = 54;
const QUESTION_LIMIT = 140;

const verdicts = {
  absurd: {
    yes: ['当然要！宇宙已经替你把购物车加购了。', '是的，理由是今天的云长得像一只同意的鸭子。', '冲吧。最坏的结果是你得到一个精彩的故事。'],
    no: ['先别。你的未来版本正在礼貌地摇头。', '不建议，除非你能用三根胡萝卜解释它。', '今天的命运按钮卡住了，明天再试一次。']
  },
  kind: {
    yes: ['可以试试。你已经想了这么久，心里其实有答案。', '倾向于可以，记得给自己留一点轻松的空间。', '去做吧，小步也算前进。'],
    no: ['先缓一缓也很好，你不需要现在做决定。', '今天可以对自己温柔一点，暂缓也是选择。', '不做也没关系，休息同样有价值。']
  },
  serious: {
    yes: ['倾向：是。预计收益略高于成本。', '结论：可以执行，建议设置一个小型止损线。', '判断：是。请用可逆的小步骤开始。'],
    no: ['倾向：否。当前信息不足以支持行动。', '结论：暂缓，先补充关键事实。', '判断：否。建议 24 小时后重新评估。']
  }
};

function pick(list, random = Math.random) {
  return list[Math.floor(random() * list.length)];
}

const segmenter = typeof Intl !== 'undefined' && Intl.Segmenter
  ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  : null;

function* characters(text) {
  if (segmenter) {
    for (const item of segmenter.segment(text)) yield item.segment;
  } else yield* text;
}

function questionSize(text) {
  let length = 0;
  for (const unit of characters(text)) {
    if (++length > QUESTION_LIMIT) return { length, tooLong: true };
  }
  return { length, tooLong: false };
}

function truncatePrompt(text, max = PROMPT_MAX) {
  let length = 0;
  let end = 0;
  for (const unit of characters(text)) {
    if (++length > max) return text.slice(0, end) + '…';
    end += unit.length;
  }
  return text;
}

// Keep the typed question distinct from the fallback shown for an empty one.
function createReading(input, requestedTone, random = Math.random) {
  if (typeof input !== 'string' || questionSize(input).tooLong) return null;
  const tone = Object.prototype.hasOwnProperty.call(verdicts, requestedTone) ? requestedTone : 'kind';
  const prompt = input.trim() || '一个还没说出口的问题';
  const side = random() >= 0.5 ? 'yes' : 'no';
  return {
    input, prompt, tone, side,
    verdict: pick(verdicts[tone][side], random)
  };
}

function pushHistory(items, text, cap = VERDICT_CAP) {
  return [text, ...items].slice(0, cap);
}

const oracle = {
  VERDICT_CAP, PROMPT_MAX, QUESTION_LIMIT, verdicts, pick,
  truncatePrompt, pushHistory, questionSize, createReading
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = oracle;
} else if (typeof window !== 'undefined') {
  Object.assign(window, oracle);
}
