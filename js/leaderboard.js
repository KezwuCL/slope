// Leaderboard page: render the local top 10 and allow clearing it.
import { getLeaderboard, clearLeaderboard } from './storage.js';
import { showToast } from './toast.js';

const table = document.getElementById('board-table');
const body = document.getElementById('board-body');
const empty = document.getElementById('board-empty');
const clearBtn = document.getElementById('board-clear');

const dateFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

function formatDate(iso) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : dateFmt.format(d);
}

function render() {
  const rows = getLeaderboard();
  body.replaceChildren();
  const newest = rows.reduce((acc, r) => (!acc || r.date > acc.date ? r : acc), null);
  rows.forEach((row, i) => {
    const tr = document.createElement('tr');
    if (row === newest && Date.now() - new Date(row.date).getTime() < 10 * 60 * 1000) tr.classList.add('is-new');
    const cells = [
      ['rank', String(i + 1).padStart(2, '0')],
      ['name', row.name],
      ['date', formatDate(row.date)],
      ['score', `${row.score.toLocaleString()} m`],
    ];
    for (const [cls, text] of cells) {
      const td = document.createElement('td');
      td.className = cls;
      td.textContent = text;
      tr.append(td);
    }
    if (row.date) tr.querySelector('.date').setAttribute('title', row.date);
    body.append(tr);
  });
  const hasRows = rows.length > 0;
  table.hidden = !hasRows;
  empty.hidden = hasRows;
  clearBtn.hidden = !hasRows;
}

clearBtn.addEventListener('click', () => {
  if (!window.confirm('Clear all saved runs from this browser? This cannot be undone.')) return;
  clearLeaderboard();
  render();
  showToast('Leaderboard cleared');
});

// Keep in sync if a run finishes in another tab.
window.addEventListener('storage', (e) => {
  if (!e.key || e.key.startsWith('neonroll.leaderboard')) render();
});

render();
