// Grafici (Chart.js): marcatori sottili, griglia discreta, tooltip al passaggio
import { money0, money } from './util.js';

const charts = new Map();
const css = v => getComputedStyle(document.documentElement).getPropertyValue(v).trim();

export function destroyAll() { charts.forEach(c => c.destroy()); charts.clear(); }

function base() {
  const text2 = css('--text-2'), grid = css('--grid');
  return {
    responsive: true, maintainAspectRatio: false, animation: { duration: 250 },
    interaction: { mode: 'index', intersect: false },
    plugins: {
      legend: { display: false },
      tooltip: {
        backgroundColor: css('--surface-3'), titleColor: css('--text-1'), bodyColor: css('--text-1'), borderColor: css('--border'), borderWidth: 1,
        padding: 10, cornerRadius: 8, boxPadding: 4, usePointStyle: true,
        callbacks: { label: ctx => ` ${ctx.dataset.label}: ${money(ctx.parsed.y ?? ctx.parsed.x)}` },
      },
    },
    scales: {
      x: { grid: { display: false }, border: { color: grid }, ticks: { color: text2, font: { size: 11 }, maxRotation: 0, autoSkipPadding: 8 } },
      y: { grid: { color: grid }, border: { display: false }, ticks: { color: text2, font: { size: 11 }, callback: v => money0(v), maxTicksLimit: 5 } },
    },
  };
}

function make(canvas, cfg) {
  if (!canvas || !window.Chart) return;
  const id = canvas.id;
  charts.get(id)?.destroy();
  charts.set(id, new window.Chart(canvas, cfg));
}

// Entrate vs uscite per mese (barre raggruppate)
export function incomeExpenseChart(canvas, labels, income, expense) {
  const o = base();
  make(canvas, {
    type: 'bar',
    data: {
      labels, datasets: [
        { label: 'Entrate', data: income, backgroundColor: css('--series-1'), borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 18, categoryPercentage: 0.7, barPercentage: 0.9 },
        { label: 'Uscite', data: expense, backgroundColor: css('--series-2'), borderRadius: { topLeft: 4, topRight: 4 }, borderSkipped: 'bottom', maxBarThickness: 18, categoryPercentage: 0.7, barPercentage: 0.9 },
      ],
    },
    options: o,
  });
}

// Una o più linee (es. patrimonio, trend categorie)
export function lineChart(canvas, labels, series) {
  const o = base();
  o.elements = { point: { radius: 0, hoverRadius: 5, hitRadius: 12 }, line: { borderWidth: 2, tension: 0.3 } };
  make(canvas, {
    type: 'line',
    data: {
      labels, datasets: series.map((s, i) => ({
        label: s.label, data: s.data, borderColor: css(`--series-${(s.slot ?? i) + 1}`), backgroundColor: css(`--series-${(s.slot ?? i) + 1}`),
        spanGaps: true, fill: false, pointBackgroundColor: css(`--series-${(s.slot ?? i) + 1}`), pointBorderColor: css('--surface-1'), pointBorderWidth: 2,
      })),
    },
    options: o,
  });
}
