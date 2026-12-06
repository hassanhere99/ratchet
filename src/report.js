import fs from 'node:fs';

const pct = (hits, n) => (n ? Math.round((hits / n) * 1000) / 10 : null);
const fmt = (v) => (v == null ? '-' : `${v}%`);

/**
 * Summarise one bench from a runs.jsonl file (default: the latest benchId in it).
 * @param {string} runsFile
 * @param {{benchId?: string}} [opts]
 * @returns {{markdown: string, svg: string, rows: Array<object>}}
 */
export function buildReport(runsFile, { benchId } = {}) {
  const all = fs
    .readFileSync(runsFile, 'utf8')
    .split('\n')
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l));
  if (!all.length) throw new Error(`no runs in ${runsFile}`);
  const id = benchId ?? all[all.length - 1].benchId;
  const runs = all.filter((r) => r.benchId === id);
  if (!runs.length) throw new Error(`no runs for bench ${id}`);

  const epochs = [...new Set(runs.map((r) => r.epoch))].sort((a, b) => a - b);
  const rows = epochs.map((epoch) => {
    const rs = runs.filter((r) => r.epoch === epoch);
    const train = rs.filter((r) => r.split === 'train');
    const hold = rs.filter((r) => r.split === 'holdout');
    return {
      epoch,
      trainFirstTry: pct(train.filter((r) => r.firstTryPass).length, train.length),
      holdoutFirstTry: pct(hold.filter((r) => r.firstTryPass).length, hold.length),
      holdoutFinal: pct(hold.filter((r) => r.finalPass).length, hold.length),
      avgIterations: Math.round((rs.reduce((s, r) => s + r.iterations, 0) / rs.length) * 100) / 100,
      activeLessons: rs[rs.length - 1].activeLessons,
      costUsd: Math.round(rs.reduce((s, r) => s + r.costUsd, 0) * 100) / 100,
      nTrain: train.length,
      nHoldout: hold.length,
    };
  });

  const lines = [
    `Bench ${id}`,
    '',
    '| epoch | train first-try | holdout first-try | holdout final | avg iters | active lessons | cost |',
    '|---|---|---|---|---|---|---|',
    ...rows.map(
      (r) =>
        `| ${r.epoch} | ${fmt(r.trainFirstTry)} | ${fmt(r.holdoutFirstTry)} | ${fmt(r.holdoutFinal)} | ` +
        `${r.avgIterations} | ${r.activeLessons} | $${r.costUsd.toFixed(2)} |`,
    ),
    '',
  ];
  const first = rows[0];
  const last = rows[rows.length - 1];
  const n = Math.min(first.nHoldout, last.nHoldout);
  lines.push(
    `holdout first-try: ${fmt(first.holdoutFirstTry)} (epoch ${first.epoch}) → ${fmt(last.holdoutFirstTry)} ` +
      `(epoch ${last.epoch}), n=${n}${n < 10 ? ' (small n, treat as noisy)' : ''}`,
  );
  return { markdown: lines.join('\n') + '\n', svg: chart(rows), rows };
}

function chart(rows) {
  const W = 600, H = 300, L = 50, R = 20, T = 20, B = 60;
  const pw = W - L - R, ph = H - T - B;
  const maxE = Math.max(1, rows[rows.length - 1].epoch);
  const x = (e) => L + (e / maxE) * pw;
  const y = (v) => T + ph - (v / 100) * ph;
  const series = [
    { name: 'train first-try', key: 'trainFirstTry', color: '#2a7ae2' },
    { name: 'holdout first-try', key: 'holdoutFirstTry', color: '#e8710a' },
  ];
  const out = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="sans-serif" font-size="12" fill="currentColor">`,
    `<line x1="${L}" y1="${T}" x2="${L}" y2="${T + ph}" stroke="currentColor"/>`,
    `<line x1="${L}" y1="${T + ph}" x2="${L + pw}" y2="${T + ph}" stroke="currentColor"/>`,
  ];
  for (const v of [0, 25, 50, 75, 100]) {
    out.push(`<line x1="${L}" y1="${y(v)}" x2="${L + pw}" y2="${y(v)}" stroke="currentColor" stroke-opacity="0.15"/>`);
    out.push(`<text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}%</text>`);
  }
  for (let e = 0; e <= maxE; e++) out.push(`<text x="${x(e)}" y="${T + ph + 16}" text-anchor="middle">${e}</text>`);
  out.push(`<text x="${L + pw / 2}" y="${T + ph + 34}" text-anchor="middle">epoch</text>`);
  out.push(`<text x="14" y="${T + ph / 2}" text-anchor="middle" transform="rotate(-90 14 ${T + ph / 2})">first-try pass rate</text>`);
  series.forEach((s, i) => {
    const pts = rows.filter((r) => r[s.key] != null);
    if (pts.length > 1) {
      out.push(`<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts.map((r) => `${x(r.epoch)},${y(r[s.key])}`).join(' ')}"/>`);
    }
    for (const r of pts) out.push(`<circle cx="${x(r.epoch)}" cy="${y(r[s.key])}" r="3" fill="${s.color}"/>`);
    const lx = L + i * 170;
    out.push(`<line x1="${lx}" y1="${H - 12}" x2="${lx + 20}" y2="${H - 12}" stroke="${s.color}" stroke-width="2"/>`);
    out.push(`<text x="${lx + 26}" y="${H - 8}">${s.name}</text>`);
  });
  out.push('</svg>');
  return out.join('\n') + '\n';
}
