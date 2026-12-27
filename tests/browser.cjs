// Run a throwaway copy of the real static page in Chrome. No npm dependencies.
'use strict';

const { spawnSync } = require('node:child_process');
const { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { pathToFileURL } = require('node:url');

const chrome = process.env.CHROME_BIN ||
  (process.env.GITHUB_ACTIONS && process.platform === 'linux' ? 'google-chrome' : '');
if (!chrome) {
  console.log('Browser tests skipped. Set CHROME_BIN to a Chrome or Chromium executable to run them.');
  process.exit(0);
}

function exercise() {
  const $ = (selector) => {
    const element = document.querySelector(selector);
    if (!element) throw new Error('Missing element ' + selector);
    return element;
  };
  const click = (selector) => $(selector).click();
  const enter = (selector, value, event = 'input') => {
    const el = $(selector);
    el.value = value;
    el.dispatchEvent(new Event(event, { bubbles: true }));
  };
  let passed = 0;
  const check = (ok, message) => {
    if (!ok) throw new Error('Check ' + (passed + 1) + ' failed. ' + message);
    passed++;
  };
  const question = $('#question');
  const launch = opts => question.dispatchEvent(new KeyboardEvent('keydown',
    { key: 'Enter', bubbles: true, cancelable: true, ...opts }));
  const initialResult = $('#result').textContent;
  const initialExplanation = $('#subresult').textContent;
  const history = $('#history');
  check($('#clearHistory').disabled && $('#undoRecall').hidden, 'empty history');
  const original = '  明天去看海吗？\n带上茶具  ';
  enter('#question', original);
  enter('#tone', 'serious', 'change');
  launch({ metaKey: true, isComposing: true });
  launch({ ctrlKey: true, repeat: true });
  launch({});
  check(history.querySelector('.empty'), 'IME, repeat and Enter ignored');
  launch({ ctrlKey: true });
  check(['YES', 'NO'].includes($('#coin').textContent), 'one flip');
  check($('#result').textContent !== initialResult && !$('#clearHistory').disabled, 'answer visible');
  check($('#subresult').textContent.includes('一本正经'), 'tone is recorded');
  check($('details p').textContent === $('#result').textContent, 'history keeps exact answer');
  enter('#question', '换个问题');
  enter('#tone', 'kind', 'change');
  launch({ metaKey: true });
  check(history.children.length === 2, 'one flip per shortcut');
  enter('#question', '未提交的输入');
  enter('#tone', 'absurd', 'change');
  click('li:nth-child(2) summary');
  click('li:nth-child(2) .recall');
  check(question.value === original && $('#tone').value === 'serious', 'recover exact text and tone');
  check(document.activeElement === question && !$('#undoRecall').hidden, 'focus and undo');
  check(history.children.length === 2, 'recall has no side effects on history');
  click('li:nth-child(1) summary');
  click('li:nth-child(1) .recall');
  check(question.value === '换个问题', 'browse recovered text');
  click('#undoRecall');
  check(question.value === '未提交的输入' && $('#tone').value === 'absurd', 'original draft restored');
  check($('#undoRecall').hidden, 'single undo');
  const long = '🧑🏿‍🚀e\u0301'.repeat(70);
  enter('#question', long + '。');
  check($('#flip').disabled && $('#warning').textContent, 'over-limit summary');
  launch({ ctrlKey: true });
  check(history.children.length === 2 && question.value === long + '。', 'draft intact');
  enter('#question', long);
  check(!$('#flip').disabled && $('#count').textContent === '140 / 140', 'exact limit accepted');
  click('#flip');
  check($('summary').textContent.endsWith(long), 'full text recorded');
  check($('#subresult').textContent.includes(long.slice(0, '🧑🏿‍🚀e\u0301'.length * 27) + '…'), 'preview clips only after complete characters');
  const root = document.documentElement;
  check(root.scrollWidth <= root.clientWidth + 1, 'full-length emoji in history fits');
  for (let i = 0; i < 8; i++) {
    enter('#question', '序号' + i);
    click('#flip');
  }
  check(history.children.length === 5, 'history limit');
  check($('summary').textContent.endsWith('序号7') && $('li:nth-child(5) summary').textContent.endsWith('序号3'), 'most recent first');
  const lastResult = $('#result').textContent;
  click('#clearHistory');
  check($('#clearHistory').disabled && history.querySelector('.empty'), 'clear list');
  check(question.value === '序号7' && $('#result').textContent === lastResult, 'keep current reading');
  enter('#question', '需要移除的问题');
  click('#flip');
  enter('#question', '需要移除的草稿');
  click('summary');
  click('.recall');
  click('#resetPage');
  check($('#coin').textContent === '?' && !$('#coin').classList.contains('flipping'), 'reset coin');
  check($('#result').textContent === initialResult && $('#subresult').textContent === initialExplanation, 'reset answer');
  check(!question.value && $('#tone').value === 'absurd' && $('#count').textContent === '0 / 140', 'reset fields');
  check($('#clearHistory').disabled && $('#undoRecall').hidden, 'clear history and draft state');
  check(document.activeElement === question, 'return focus to question');
  click('#undoRecall');
  check(!question.value && !$('main').textContent.includes('需要移除'), 'cannot recall a cleared draft');
  click('#flip');
  check($('summary').textContent.includes('还没说出口'), 'empty prompt fallback');
  enter('#question', '下一题');
  click('summary');
  click('.recall');
  check(question.value === '', 'recover actual empty input');
  return passed;
}

function report() {
  try {
    const n = exercise();
    const root = document.documentElement;
    if (root.scrollWidth > root.clientWidth + 1) {
      throw new Error('Page overflow. Width ' + root.clientWidth + ' content ' + root.scrollWidth);
    }
    if (window.firstPageError) throw new Error(window.firstPageError);
    window.parent.document.body.textContent = 'Checks passed ' + n + ' at ' + window.innerWidth;
  } catch (err) {
    window.parent.document.body.textContent = 'Check failure ' + encodeURIComponent(err.stack || err.message);
  }
}

const root = join(__dirname, '..');
const temp = mkdtempSync(join(tmpdir(), 'static-ui-'));
try {
  for (const file of ["app.js","oracle.js","style.css"]) {
    copyFileSync(join(root, file), join(temp, file));
  }
  const entry = join(temp, 'index.html');
  const html = readFileSync(join(root, 'index.html'), 'utf8')
    .replace('<head>', () => '<head><script>addEventListener("error", e => { window.firstPageError ||= e.message || "Script error"; });</script>')
    .replace('</body>', () => '<script>' + exercise + '\nwindow.addEventListener(\'load\', ' + report + ', { once: true });</script></body>');
  for (const width of [320,768,1280]) {
    // A desktop Chrome window may silently clamp 320px to 500px. A same-origin
    // inline frame gives the page the requested CSS viewport, even on a laptop.
    const escaped = html.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    const frame = '<!doctype html><meta charset="utf-8"><body><iframe width="' +
      width + '" height="900" srcdoc="' + escaped + '"></iframe></body>';
    writeFileSync(entry, width < 500 ? frame : html);
    const result = spawnSync(chrome, [
      '--headless', '--window-size=' + width + ',900', '--no-first-run', '--disable-background-networking', '--disable-sync',
      '--user-data-dir=' + join(temp, 'profile-' + width), '--dump-dom', pathToFileURL(entry).href,
    ], { encoding: 'utf8', timeout: 45000, maxBuffer: 8 * 1024 * 1024 });
    if (result.error) throw result.error;
    if (result.status !== 0) throw new Error('Chrome exited early. ' + result.stderr.slice(-800));
    const output = result.stdout.match(/<body[^>]*>Checks passed (\d+) at (\d+)\s*<\/body>/);
    if (!output) {
      const error = result.stdout.match(/<body[^>]*>Check failure ([^<]*)<\/body>/);
      throw new Error(error ? decodeURIComponent(error[1].trim()) : 'No test result from Chrome');
    }
    if (Number(output[2]) !== width) {
      throw new Error('Expected viewport ' + width + 'px but got ' + output[2] + 'px');
    }
    console.log('Browser checks passed ' + output[1] + ' at ' + output[2] + 'px');
  }
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
