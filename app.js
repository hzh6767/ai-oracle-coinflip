const $ = (selector) => document.querySelector(selector);
const question = $('#question');
const tone = $('#tone');
const coin = $('#coin');
const result = $('#result');
const subresult = $('#subresult');
const historyList = $('#history');
const flipBtn = $('#flip');
const clearBtn = $('#clearHistory');

const resetBtn = $('#resetPage');
const undoRecall = $('#undoRecall');
const notice = $('#notice');
const warning = $('#warning');
const count = $('#count');
const toneNames = { absurd: '荒谬但自信', kind: '温柔鼓励', serious: '一本正经' };

const oracleCore = typeof module !== 'undefined' && module.exports
  ? require('./oracle.js')
  : window;
const initial = { result: result.textContent, subresult: subresult.textContent };
let savedDraft = null;

function updateCount() {
  const { length, tooLong } = oracleCore.questionSize(question.value || '');
  const max = oracleCore.QUESTION_LIMIT;
  count.textContent = (tooLong ? max + '+' : length) + ' / ' + max;
  warning.textContent = tooLong ? '已保留全文，请把问题缩短到 ' + max + ' 个字以内。' : '';
  question.setAttribute('aria-invalid', String(tooLong));
  flipBtn.disabled = tooLong;
  return !tooLong;
}

function forgetDraft() {
  savedDraft = null;
  undoRecall.hidden = true;
}

function fillDraft(draft) {
  question.value = draft.input;
  tone.value = draft.tone;
  updateCount();
  question.focus();
}

function recall(reading) {
  // Switching between saved questions must not overwrite the first draft.
  if (!savedDraft) savedDraft = { input: question.value, tone: tone.value };
  fillDraft(reading);
  undoRecall.hidden = false;
  notice.textContent = '已取回问题和气质，可以编辑后再抛一次。';
}

function addHistory(reading) {
  historyList.querySelector('.empty')?.remove();
  const item = document.createElement('li');
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  const answer = document.createElement('p');
  const actions = document.createElement('div');
  const label = document.createElement('span');
  const reuse = document.createElement('button');
  summary.textContent = (reading.side === 'yes' ? '是' : '否') + ' · ' + reading.prompt;
  answer.textContent = reading.verdict;
  actions.className = 'reading-actions';
  label.textContent = toneNames[reading.tone];
  reuse.className = 'quiet recall';
  reuse.type = 'button';
  reuse.textContent = '取回问题';
  reuse.addEventListener('click', () => recall(reading));
  actions.append(label, reuse);
  details.append(summary, answer, actions);
  item.append(details);
  historyList.prepend(item);
  while (historyList.children.length > oracleCore.VERDICT_CAP) historyList.lastElementChild.remove();
  clearBtn.disabled = false;
}

question.addEventListener('input', () => {
  notice.textContent = '';
  updateCount();
});
question.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
  event.preventDefault();
  if (!event.repeat && updateCount()) flipBtn.click();
});

flipBtn.addEventListener('click', () => {
  if (!updateCount()) return;
  const reading = oracleCore.createReading(question.value || '', tone.value);
  if (!reading) return;
  const face = reading.side === 'yes' ? 'YES' : 'NO';
  coin.classList.remove('flipping');
  void coin.offsetWidth;
  coin.classList.add('flipping');
  coin.textContent = face;
  coin.setAttribute('aria-label', '硬币结果为' + (reading.side === 'yes' ? '是' : '否'));
  result.textContent = reading.verdict;
  subresult.textContent = '关于“' + oracleCore.truncatePrompt(reading.prompt) + '”的判词 · ' + toneNames[reading.tone];
  notice.textContent = '';
  addHistory(reading);
});

undoRecall.addEventListener('click', () => {
  if (!savedDraft) return;
  fillDraft(savedDraft);
  forgetDraft();
  notice.textContent = '已恢复取回问题前的输入。';
});

function clearHistory() {
  const empty = document.createElement('li');
  empty.className = 'empty';
  empty.textContent = '还没有判词，先抛一次吧。';
  historyList.replaceChildren(empty);
  clearBtn.disabled = true;
  forgetDraft();
}

clearBtn.addEventListener('click', () => {
  clearHistory();
  notice.textContent = '已清除记录。当前输入和硬币结果仍在，可用“清空本页”一并清除。';
  question.focus();
});

resetBtn.addEventListener('click', () => {
  clearHistory();
  coin.classList.remove('flipping');
  coin.textContent = '?';
  coin.setAttribute('aria-label', '尚未抛掷的硬币');
  result.textContent = initial.result;
  subresult.textContent = initial.subresult;
  fillDraft({ input: '', tone: 'absurd' });
  notice.textContent = '已清空本页的问题、判词和记录。';
});

updateCount();
