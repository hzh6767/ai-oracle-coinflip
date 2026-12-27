const test = require('node:test');
const assert = require('node:assert');
const { VERDICT_CAP, PROMPT_MAX, QUESTION_LIMIT, questionSize, createReading, verdicts, pick, truncatePrompt, pushHistory } = require('../oracle.js');

test('判词表覆盖三种气质与是/否两侧', () => {
  assert.deepStrictEqual(Object.keys(verdicts), ['absurd', 'kind', 'serious']);
  for (const tone of Object.keys(verdicts)) {
    for (const side of ['yes', 'no']) {
      const list = verdicts[tone][side];
      assert.ok(Array.isArray(list) && list.length > 0, `${tone}.${side} 应为非空数组`);
      for (const text of list) {
        assert.strictEqual(typeof text, 'string');
        assert.ok(text.trim().length > 0, `${tone}.${side} 不应包含空判词`);
      }
    }
  }
});

test('pick 依据给定随机数选择元素', () => {
  const list = ['a', 'b', 'c'];
  assert.strictEqual(pick(list, () => 0), 'a');
  assert.strictEqual(pick(list, () => 0.5), 'b');
  assert.strictEqual(pick(list, () => 0.999), 'c');
});

test('pick 只返回表内元素', () => {
  const list = verdicts.absurd.yes;
  for (let i = 0; i < 200; i += 1) {
    assert.ok(list.includes(pick(list)), '取出的判词必须来自原列表');
  }
});

test('truncatePrompt 仅在超出上限时截断并补省略号', () => {
  assert.strictEqual(truncatePrompt('短问题'), '短问题');
  const exact = 'x'.repeat(PROMPT_MAX);
  assert.strictEqual(truncatePrompt(exact), exact);
  const overflow = 'x'.repeat(PROMPT_MAX + 1);
  assert.strictEqual(truncatePrompt(overflow), 'x'.repeat(PROMPT_MAX) + '…');
  assert.strictEqual(truncatePrompt(overflow).length, PROMPT_MAX + 1);
});

test('truncatePrompt 不拆开组合字符与代理对', () => {
  const cluster = 'é';
  const text = 'x'.repeat(PROMPT_MAX - 1) + cluster + 'y';
  const out = truncatePrompt(text);
  assert.strictEqual(out, 'x'.repeat(PROMPT_MAX - 1) + cluster + '…');
  const astral = '\u{1F600}'.repeat(PROMPT_MAX + 1);
  const astralOut = truncatePrompt(astral);
  assert.strictEqual(Array.from(astralOut).length, PROMPT_MAX + 1);
  assert.ok(astralOut.endsWith('…'));
});

test('pushHistory 新的在前且不超过上限', () => {
  let items = [];
  for (let i = 1; i <= VERDICT_CAP + 3; i += 1) items = pushHistory(items, `第 ${i} 条`);
  assert.strictEqual(items.length, VERDICT_CAP);
  assert.deepStrictEqual(items, ['第 8 条', '第 7 条', '第 6 条', '第 5 条', '第 4 条']);
});

test('pushHistory 不修改传入的数组', () => {
  const before = ['旧判词'];
  const after = pushHistory(before, '新判词');
  assert.deepStrictEqual(before, ['旧判词']);
  assert.deepStrictEqual(after, ['新判词', '旧判词']);
});

test('pushHistory 支持自定义上限', () => {
  assert.deepStrictEqual(pushHistory(['b', 'c'], 'a', 2), ['a', 'b']);
});

test('app.js 复用 VERDICT_CAP，而非硬编码历史上限', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const src = fs.readFileSync(path.join(__dirname, '..', 'app.js'), 'utf8');
  // 上限必须来自 oracle.js 的单一事实来源
  assert.match(src, /VERDICT_CAP/, 'app.js 应引用 VERDICT_CAP');
  assert.doesNotMatch(src, /children\.length\s*>\s*5\b/, 'app.js 不应硬编码历史上限 5');
});

test('按页面顺序加载经典脚本后可以抛出硬币', () => {
  const { readFileSync } = require('node:fs');
  const { join } = require('node:path');
  const vm = require('node:vm');
  const root = join(__dirname, '..');
  const nodes = new Map();
  function node(selector) {
    if (!nodes.has(selector)) nodes.set(selector, {
      addEventListener(event, handler) { this[event] = handler; },
      classList: { add() {}, remove() {} },
      setAttribute() {},
      querySelector() { return null; },
      children: [],
      prepend(item) { this.children.unshift(item); },
      get lastElementChild() { return { remove: () => this.children.pop() }; },
      replaceChildren(...items) { this.children = items; },
      focus() { this.focused = true; }
    });
    return nodes.get(selector);
  }
  const context = vm.createContext({ document: { querySelector: node, createElement: tag => ({
    tag, children: [], addEventListener(event, handler) { this[event] = handler; },
    append(...items) { this.children.push(...items); }
  }) } });
  vm.runInContext('window = globalThis', context);
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const [, src] of html.matchAll(/<script src="([^"]+)"><\/script>/g)) {
    vm.runInContext(readFileSync(join(root, src), 'utf8'), context, { filename: src });
  }
  node('#tone').value = 'kind';
  node('#question').value = '测试问题';
  node('#flip').click();
  assert.match(node('#coin').textContent, /^(YES|NO)$/);
  assert.ok(node('#result').textContent);
  const list = node('#history');
  const entry = list.children[0].children[0];
  assert.strictEqual(entry.tag, 'details');
  assert.match(entry.children[0].textContent, /测试问题/);
  assert.strictEqual(entry.children[1].textContent, node('#result').textContent);
  assert.strictEqual(node('#clearHistory').disabled, false);
  const shortcut = { key: 'Enter', metaKey: true, preventDefault() {} };
  for (const ignore of [{repeat: true}, {isComposing: true}, {metaKey: false}]) {
    node('#question').keydown({...shortcut, ...ignore});
  }
  assert.strictEqual(list.children.length, 1);
  for (let i = 0; i < VERDICT_CAP + 2; i++) {
    node('#question').value = '新问题' + i;
    node('#question').keydown(shortcut);
  }
  assert.strictEqual(list.children.length, VERDICT_CAP);
  assert.ok(list.children[0].children[0].children[0].textContent.endsWith('新问题' + (VERDICT_CAP + 1)));
  node('#clearHistory').click();
  assert.strictEqual(list.children.length, 1);
  assert.strictEqual(list.children[0].className, 'empty');
  assert.strictEqual(node('#clearHistory').disabled, true);
  assert.strictEqual(node('#question').focused, true);
});

test('完整字素计数，超过 140 字后停止计数', () => {
  assert.strictEqual(QUESTION_LIMIT, 140);
  const text = '🧑🏿‍🚀e\u0301'.repeat(70);
  assert.deepStrictEqual(questionSize(text), { length: 140, tooLong: false });
  assert.deepStrictEqual(questionSize(text + '。'), { length: 141, tooLong: true });
  assert.deepStrictEqual(questionSize('国'.repeat(100000)), { length: 141, tooLong: true });
  assert.strictEqual(truncatePrompt(text, 1), '🧑🏿‍🚀…');
});

test('随机数只决定正反面和对应气质的判词', () => {
  for (const tone of Object.keys(verdicts)) {
    for (const [r, side] of [[0, 'no'], [0.499, 'no'], [0.5, 'yes'], [0.999, 'yes']]) {
      for (const [next, index] of [[0, 0], [0.999, 2]]) {
        const values = [r, next];
        const actual = createReading('  取回\n完整输入  ', tone, () => values.shift());
        assert.deepStrictEqual(actual, {
          input: '  取回\n完整输入  ', prompt: '取回\n完整输入', tone, side, verdict: verdicts[tone][side][index]
        });
        assert.strictEqual(values.length, 0);
      }
    }
  }
});

test('空白输入可回填原文，未知气质使用温柔鼓励', () => {
  const reading = createReading('  ', 'missing', () => 0);
  assert.strictEqual(reading.input, '  ');
  assert.strictEqual(reading.prompt, '一个还没说出口的问题');
  assert.strictEqual(reading.tone, 'kind');
  assert.strictEqual(reading.verdict, verdicts.kind.no[0]);
});

test('过长或无效输入不会抽取判词', () => {
  const never = () => assert.fail('invalid input consumed a draw');
  for (const input of [null, undefined, '😀'.repeat(141)]) {
    assert.strictEqual(createReading(input, 'kind', never), null);
  }
  assert.ok(createReading('😀'.repeat(140), 'absurd'));
});
