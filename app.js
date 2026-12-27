const $ = (selector) => document.querySelector(selector);
const question = $('#question');
const tone = $('#tone');
const coin = $('#coin');
const result = $('#result');
const subresult = $('#subresult');
const historyList = $('#history');
const flipBtn = $('#flip');
const clearBtn = $('#clearHistory');

if (!question || !tone || !coin || !result || !subresult || !historyList || !flipBtn || !clearBtn) {
  console.error('Error: Required elements missing in DOM. Check element ids in index.html');
}

const oracleCore = typeof module !== 'undefined' && module.exports
  ? require('./oracle.js')
  : window;
function addHistory(text, verdict) {
  if (!historyList) return;
  historyList.querySelector('.empty')?.remove();
  const item = document.createElement('li');
  const details = document.createElement('details');
  const summary = document.createElement('summary');
  const answer = document.createElement('p');
  summary.textContent = text;
  answer.textContent = verdict;
  details.append(summary, answer);
  item.append(details);
  historyList.prepend(item);
  while (historyList.children.length > oracleCore.VERDICT_CAP) historyList.lastElementChild.remove();
  clearBtn.disabled = false;
}

question?.addEventListener('keydown', event => {
  if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey) || event.isComposing) return;
  event.preventDefault();
  if (!event.repeat) flipBtn?.click();
});

if (flipBtn) {
  flipBtn.addEventListener('click', () => {
    const prompt = (question?.value || '').trim() || '一个还没说出口的问题';
    const side = Math.random() > .5 ? 'yes' : 'no';
    const face = side === 'yes' ? 'YES' : 'NO';
    if (coin) {
      coin.classList.remove('flipping');
      void coin.offsetWidth;
      coin.classList.add('flipping');
      coin.textContent = face;
      coin.setAttribute('aria-label', `硬币结果：${face}`);
    }
    const verdict = oracleCore.pick(oracleCore.verdicts[tone?.value || 'kind'][side]);
    if (result) result.textContent = verdict;
    if (subresult) {
      subresult.textContent = `关于“${oracleCore.truncatePrompt(prompt)}”的判词`;
    }
    addHistory(`${face === 'YES' ? '是' : '否'} · ${prompt}`, verdict);
  });
}

if (clearBtn) {
  clearBtn.addEventListener('click', () => {
    if (!historyList) return;
    const empty = document.createElement('li');
    empty.className = 'empty';
    empty.textContent = '还没有判词，先抛一次吧。';
    historyList.replaceChildren(empty);
    clearBtn.disabled = true;
    question?.focus();
  });
}
