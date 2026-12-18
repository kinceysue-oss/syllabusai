'use client';
import { useState } from 'react';

const LETTER_TARGETS = [
  ['A', 93], ['A-', 90], ['B+', 87], ['B', 83],
  ['B-', 80], ['C+', 77], ['C', 73],
];

const TONE_STYLES = {
  ok: 'bg-blue-50 text-blue-800',
  good: 'bg-green-50 text-green-800',
  bad: 'bg-red-50 text-red-700',
  neutral: 'bg-gray-100 text-gray-600',
};

function visibleItems(c) {
  return c.items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) => !item.section || !c.selectedSection || item.section === c.selectedSection
    );
}

function pctOf(entry) {
  const e = parseFloat(entry.earned);
  const p = parseFloat(entry.possible);
  return Number.isFinite(e) && Number.isFinite(p) && p > 0 ? e / p : null;
}

function dropCountFor(c, name) {
  const a = (c.adjustments || []).find((x) => x.kind === 'drop_lowest' && x.category === name);
  return a ? Number(a.count) || 0 : 0;
}

function listScore(item, drop) {
  const pcts = (item.scores || []).map(pctOf).filter((v) => v !== null);
  if (pcts.length === 0) return null;
  const dropped = Math.max(0, Math.min(drop, pcts.length - 1));
  const kept = [...pcts].sort((a, b) => a - b).slice(dropped);
  return {
    value: kept.reduce((a, b) => a + b, 0) / kept.length,
    dropped,
    total: pcts.length,
  };
}

function pointsGrade(c) {
  let earned = 0;
  let possible = 0;
  visibleItems(c).forEach(({ item }) => {
    const entries = dropCountFor(c, item.name) > 0 ? item.scores || [] : [item];
    entries.forEach((en) => {
      const e = parseFloat(en.earned);
      const p = parseFloat(en.possible);
      if (Number.isFinite(e) && Number.isFinite(p) && p > 0) {
        earned += e;
        possible += p;
      }
    });
  });
  return possible > 0 ? { earned, possible, pct: (earned / possible) * 100 } : null;
}

function weightedGrade(c) {
  const applied = [];
  const rows = visibleItems(c)
    .map(({ item }) => {
      const drop = dropCountFor(c, item.name);
      let s;
      if (drop > 0) {
        const r = listScore(item, drop);
        s = r ? r.value : null;
        if (r && r.dropped > 0 && parseFloat(item.weight_pct) > 0) {
          applied.push(`Dropped the lowest ${r.dropped} of ${r.total} ${item.name} scores`);
        }
      } else {
        s = pctOf(item);
      }
      return { name: item.name, w: parseFloat(item.weight_pct), s, adj: null };
    })
    .filter((r) => Number.isFinite(r.w) && r.w > 0);
  if (rows.length === 0) return null;

  (c.adjustments || []).forEach((a) => {
    if (a.kind !== 'replace_lowest') return;
    const src = rows.find((r) => r.name === a.source);
    if (!src || src.s === null) return;
    const targets = rows.filter((r) => (a.targets || []).includes(r.name) && r.s !== null);
    if (targets.length === 0) return;
    const lowest = targets.reduce((m, r) => (r.s < m.s ? r : m));
    if (lowest.s < src.s) {
      applied.push(
        `${src.name} replaced ${lowest.name} (${(lowest.s * 100).toFixed(0)}% → ${(src.s * 100).toFixed(0)}%)`
      );
      lowest.adj = src.s;
    }
  });

  let totalW = 0;
  let gradedW = 0;
  let earnedPts = 0;
  rows.forEach((r) => {
    totalW += r.w;
    const s = r.adj !== null ? r.adj : r.s;
    if (s !== null) {
      gradedW += r.w;
      earnedPts += r.w * s;
    }
  });

  return {
    totalW,
    gradedW,
    earnedPts,
    remainingW: totalW - gradedW,
    pct: gradedW > 0 ? (earnedPts / gradedW) * 100 : null,
    applied,
  };
}

function letterFor(pct) {
  if (pct >= 93) return 'A';
  if (pct >= 90) return 'A-';
  if (pct >= 87) return 'B+';
  if (pct >= 83) return 'B';
  if (pct >= 80) return 'B-';
  if (pct >= 77) return 'C+';
  if (pct >= 73) return 'C';
  if (pct >= 70) return 'C-';
  if (pct >= 67) return 'D+';
  if (pct >= 63) return 'D';
  if (pct >= 60) return 'D-';
  return 'F';
}

function pointsMessage(g, entry) {
  if (!entry || !entry.target || !entry.remaining) return null;
  if (!g) return { tone: 'neutral', text: 'Enter at least one score above first.' };
  const t = parseFloat(entry.target);
  const r = parseFloat(entry.remaining);
  if (!Number.isFinite(r) || r <= 0) {
    return { tone: 'neutral', text: 'Enter points still to come as a number above 0.' };
  }
  const needed = (((t / 100) * (g.possible + r) - g.earned) / r) * 100;
  if (needed > 100) {
    return {
      tone: 'bad',
      text: `Not reachable: you'd need ${needed.toFixed(1)}% on the rest, which is over 100%.`,
    };
  }
  if (needed <= 0) {
    return {
      tone: 'good',
      text: `Already secured: even a 0 on the rest keeps you at or above ${entry.target}%.`,
    };
  }
  const points = (needed / 100) * r;
  return {
    tone: 'ok',
    text: `You need ${needed.toFixed(1)}% on the remaining ${entry.remaining} points (about ${points.toFixed(1)} points).`,
  };
}

function weightedMessage(w, entry) {
  if (!entry || !entry.target) return null;
  if (!w || w.gradedW === 0) {
    return { tone: 'neutral', text: 'Enter at least one score above first.' };
  }
  if (w.remainingW <= 0.0001) {
    return { tone: 'neutral', text: 'Every weighted item has a score, so your grade is final.' };
  }
  const t = parseFloat(entry.target);
  const needed = (((t / 100) * w.totalW - w.earnedPts) / w.remainingW) * 100;
  if (needed > 100) {
    return {
      tone: 'bad',
      text: `Not reachable: you'd need an average of ${needed.toFixed(1)}% on the rest, which is over 100%.`,
    };
  }
  if (needed <= 0) {
    return {
      tone: 'good',
      text: `Already secured: even a 0 on the rest keeps you at or above ${entry.target}%.`,
    };
  }
  return {
    tone: 'ok',
    text: `You need an average of ${needed.toFixed(1)}% on the rest, which is ${w.remainingW.toFixed(1)}% of your grade.`,
  };
}

export default function GradesSection({ classes, setClasses }) {
  const [calc, setCalc] = useState({});

  function updateItem(classId, index, fn) {
    setClasses((prev) =>
      prev.map((c) =>
        c.id !== classId
          ? c
          : { ...c, items: c.items.map((it, i) => (i === index ? fn(it) : it)) }
      )
    );
  }

  function updateScore(classId, index, field, value) {
    updateItem(classId, index, (it) => ({ ...it, [field]: value }));
  }

  function addListScore(classId, index) {
    updateItem(classId, index, (it) => ({
      ...it,
      scores: [...(it.scores || []), { earned: '', possible: '' }],
    }));
  }

  function updateListScore(classId, index, i, field, value) {
    updateItem(classId, index, (it) => ({
      ...it,
      scores: (it.scores || []).map((s, j) => (j === i ? { ...s, [field]: value } : s)),
    }));
  }

  function removeListScore(classId, index, i) {
    updateItem(classId, index, (it) => ({
      ...it,
      scores: (it.scores || []).filter((_, j) => j !== i),
    }));
  }

  function setMode(classId, mode) {
    setClasses((prev) => prev.map((c) => (c.id === classId ? { ...c, gradeMode: mode } : c)));
  }

  function setCalcField(id, field, value) {
    setCalc((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  }

  if (classes.length === 0) return null;

  return (
    <div className="mt-10">
      <h2 className="text-xl font-bold text-gray-900 mb-3">Grades</h2>
      <div className="space-y-3">
        {classes.map((c) => {
          const w = weightedGrade(c);
          const mode = w && c.gradeMode !== 'points' ? 'weighted' : 'points';
          const points = pointsGrade(c);
          const pct = mode === 'weighted' ? (w ? w.pct : null) : points ? points.pct : null;
          const rows = visibleItems(c).filter(
            ({ item }) => mode === 'points' || parseFloat(item.weight_pct) > 0
          );
          const entry = calc[c.id];
          const msg = mode === 'weighted' ? weightedMessage(w, entry) : pointsMessage(points, entry);

          return (
            <details key={c.id} className="bg-white border border-gray-200 rounded-xl">
              <summary className="flex items-center justify-between gap-4 p-4 cursor-pointer">
                <span className="font-medium text-gray-900">{c.course_name}</span>
                <span className="text-sm text-gray-600 shrink-0">
                  {pct !== null ? `${pct.toFixed(1)}% · ${letterFor(pct)}` : 'No scores yet'}
                </span>
              </summary>

              {w && (
                <div className="flex gap-2 px-4 pt-3">
                  {['weighted', 'points'].map((m) => (
                    <button
                      key={m}
                      onClick={() => setMode(c.id, m)}
                      className={`px-3 py-1 rounded-full text-sm border ${
                        mode === m
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
                      }`}
                    >
                      {m === 'weighted' ? 'Weighted' : 'Points'}
                    </button>
                  ))}
                </div>
              )}

              {mode === 'weighted' && w && (w.totalW < 95 || w.totalW > 105) && (
                <p className="px-4 pt-3 text-xs text-amber-700">
                  The weights found add up to {w.totalW.toFixed(0)}% of the grade, not 100%, so
                  results are approximate.
                </p>
              )}
              {mode === 'weighted' && (
                <p className="px-4 pt-3 text-xs text-gray-400">
                  Only items with a weight count. For categories like Homework, enter your average
                  score.
                </p>
              )}

              {mode === 'weighted' && w && w.applied.length > 0 && (
                <div className="mx-4 mt-3 rounded-lg bg-green-50 px-3 py-2 text-xs text-green-800">
                  {w.applied.map((t, i) => (
                    <p key={i}>Applied: {t}</p>
                  ))}
                </div>
              )}

              {c.rules && c.rules.length > 0 && (
                <div className="mx-4 mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                  <p className="font-medium mb-1">Syllabus rules</p>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {c.rules.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                  <p className="mt-1 text-amber-700">
                    Replace-lowest and drop-lowest rules are applied in Weighted mode.
                  </p>
                </div>
              )}

              <div className="mt-3 border-t border-gray-100 divide-y divide-gray-100">
                {rows.map(({ item, index }) => {
                  const drop = dropCountFor(c, item.name);
                  if (drop > 0) {
                    const list = item.scores || [];
                    const res = listScore(item, drop);
                    const droppedIdx = new Set(
                      list
                        .map((sc, i) => ({ i, p: pctOf(sc) }))
                        .filter((x) => x.p !== null)
                        .sort((a, b) => a.p - b.p)
                        .slice(0, res ? res.dropped : 0)
                        .map((x) => x.i)
                    );
                    return (
                      <div key={index} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-3">
                          <p className="text-sm text-gray-800">
                            {item.name}
                            {mode === 'weighted' && (
                              <span className="ml-2 text-xs text-gray-400">{item.weight_pct}%</span>
                            )}
                          </p>
                          <span className="text-xs text-gray-500">
                            {res ? `${(res.value * 100).toFixed(1)}% average` : 'No scores yet'}
                          </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-1">
                          Lowest {drop} dropped. Add each score below.
                        </p>
                        <div className="mt-2 space-y-1">
                          {list.map((sc, i) => (
                            <div
                              key={i}
                              className={`flex items-center gap-1 ${droppedIdx.has(i) ? 'opacity-40' : ''}`}
                            >
                              <span className="text-xs text-gray-400 w-16">
                                #{i + 1}
                                {droppedIdx.has(i) ? ' dropped' : ''}
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={sc.earned ?? ''}
                                onChange={(e) =>
                                  updateListScore(c.id, index, i, 'earned', e.target.value)
                                }
                                aria-label={`Points earned on ${item.name} ${i + 1}`}
                                className="w-16 border border-gray-300 rounded px-2 py-1 text-sm text-right"
                              />
                              <span className="text-gray-400">/</span>
                              <input
                                type="number"
                                min="0"
                                step="any"
                                value={sc.possible ?? ''}
                                onChange={(e) =>
                                  updateListScore(c.id, index, i, 'possible', e.target.value)
                                }
                                aria-label={`Points possible on ${item.name} ${i + 1}`}
                                className="w-16 border border-gray-300 rounded px-2 py-1 text-sm text-right"
                              />
                              <button
                                onClick={() => removeListScore(c.id, index, i)}
                                aria-label={`Remove ${item.name} ${i + 1}`}
                                className="text-gray-400 hover:text-red-600 px-1"
                              >
                                ×
                              </button>
                            </div>
                          ))}
                        </div>
                        <button
                          onClick={() => addListScore(c.id, index)}
                          className="mt-2 text-sm text-blue-600 hover:underline"
                        >
                          + Add score
                        </button>
                      </div>
                    );
                  }

                  return (
                    <div key={index} className="flex items-center justify-between gap-3 px-4 py-2">
                      <p className="text-sm text-gray-800">
                        {item.name}
                        {mode === 'weighted' && (
                          <span className="ml-2 text-xs text-gray-400">{item.weight_pct}%</span>
                        )}
                      </p>
                      <div className="flex items-center gap-1 shrink-0">
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.earned ?? ''}
                          onChange={(e) => updateScore(c.id, index, 'earned', e.target.value)}
                          aria-label={`Points earned on ${item.name}`}
                          className="w-16 border border-gray-300 rounded px-2 py-1 text-sm text-right"
                        />
                        <span className="text-gray-400">/</span>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={item.possible ?? ''}
                          onChange={(e) => updateScore(c.id, index, 'possible', e.target.value)}
                          aria-label={`Points possible on ${item.name}`}
                          className="w-16 border border-gray-300 rounded px-2 py-1 text-sm text-right"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-gray-100 p-4 bg-gray-50 rounded-b-xl">
                <p className="text-sm font-medium text-gray-900 mb-2">What do I need?</p>
                <div className="flex flex-wrap items-end gap-3">
                  <label className="text-xs text-gray-500">
                    Target grade
                    <select
                      value={entry?.target ?? ''}
                      onChange={(e) => setCalcField(c.id, 'target', e.target.value)}
                      className="block mt-1 border border-gray-300 rounded px-2 py-1 text-sm text-gray-900 bg-white"
                    >
                      <option value="">Choose…</option>
                      {LETTER_TARGETS.map(([letter, p]) => (
                        <option key={letter} value={p}>
                          {letter} ({p}%)
                        </option>
                      ))}
                    </select>
                  </label>
                  {mode === 'points' && (
                    <label className="text-xs text-gray-500">
                      Points still to come
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="e.g. 200"
                        value={entry?.remaining ?? ''}
                        onChange={(e) => setCalcField(c.id, 'remaining', e.target.value)}
                        className="block mt-1 w-28 border border-gray-300 rounded px-2 py-1 text-sm text-gray-900"
                      />
                    </label>
                  )}
                </div>
                {mode === 'points' && (
                  <p className="text-xs text-gray-400 mt-2">
                    Add up the points possible on everything you haven't done yet.
                  </p>
                )}
                {msg && (
                  <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${TONE_STYLES[msg.tone]}`}>
                    {msg.text}
                  </p>
                )}
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}