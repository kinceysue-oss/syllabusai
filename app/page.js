'use client';
import { useState, useEffect } from 'react';

const STORAGE_KEY = 'syllabusai.classes';

const TYPE_STYLES = {
  exam: 'bg-red-100 text-red-700',
  quiz: 'bg-amber-100 text-amber-700',
  assignment: 'bg-blue-100 text-blue-700',
};

function typeStyle(type) {
  return TYPE_STYLES[type] || TYPE_STYLES.assignment;
}

function typeLetter(type) {
  return type === 'exam' ? 'E' : type === 'quiz' ? 'Q' : 'A';
}

function isIsoDate(str) {
  return typeof str === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(str);
}

function parseLocal(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function formatDate(dateStr, timeStr) {
  const text = parseLocal(dateStr).toLocaleDateString('en-US', {
    weekday: 'short', month: 'short', day: 'numeric', year: 'numeric',
  });
  return timeStr ? `${text} · ${timeStr}` : text;
}

const TEST_DAYS_BACK = 0; 

function isPast(item) {
  if (!isIsoDate(item.due_date)) return false;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return parseLocal(item.due_date) < today;
}

function daysUntil(dateStr) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  today.setDate(today.getDate() - TEST_DAYS_BACK);
  return Math.round((parseLocal(dateStr) - today) / 86400000);
}

function countdownLabel(days) {
  if (days === 0) return 'Today';
  if (days === 1) return 'Tomorrow';
  return `In ${days} days`;
}

function urgencyStyle(days, type) {
  if (days <= 2 || (type === 'exam' && days <= 4)) {
    return 'bg-red-100 text-red-700';
  }
  return 'bg-amber-100 text-amber-700';
}

function sectionsOf(c) {
  return [...new Set(c.items.map((i) => i.section).filter(Boolean))];
}

function visibleItems(c) {
  return c.items
    .map((item, index) => ({ item, index }))
    .filter(
      ({ item }) => !item.section || !c.selectedSection || item.section === c.selectedSection
    );
}

function gradeOf(c) {
  let earned = 0;
  let possible = 0;
  visibleItems(c).forEach(({ item }) => {
    const e = parseFloat(item.earned);
    const p = parseFloat(item.possible);
    if (Number.isFinite(e) && Number.isFinite(p) && p > 0) {
      earned += e;
      possible += p;
    }
  });
  return possible > 0 ? { earned, possible, pct: (earned / possible) * 100 } : null;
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

const LETTER_TARGETS = [
  ['A', 93], ['A-', 90], ['B+', 87], ['B', 83],
  ['B-', 80], ['C+', 77], ['C', 73],
];

function neededScore(g, targetPct, remaining) {
  const t = parseFloat(targetPct);
  const r = parseFloat(remaining);
  if (!g || !Number.isFinite(t) || !Number.isFinite(r) || r <= 0) return null;
  return (((t / 100) * (g.possible + r) - g.earned) / r) * 100;
}

function calcMessage(g, entry) {
  if (!entry || !entry.target || !entry.remaining) return null;
  if (!g) return { tone: 'neutral', text: 'Enter at least one score above first.' };
  const needed = neededScore(g, entry.target, entry.remaining);
  if (needed === null) {
    return { tone: 'neutral', text: 'Enter points still to come as a number above 0.' };
  }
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
  const points = (needed / 100) * parseFloat(entry.remaining);
  return {
    tone: 'ok',
    text: `You need ${needed.toFixed(1)}% on the remaining ${entry.remaining} points (about ${points.toFixed(1)} points).`,
  };
}

const TONE_STYLES = {
  ok: 'bg-blue-50 text-blue-800',
  good: 'bg-green-50 text-green-800',
  bad: 'bg-red-50 text-red-700',
  neutral: 'bg-gray-100 text-gray-600',
};

function ItemCard({ item }) {
  return (
    <div className={`relative mb-4 pl-10 ${isPast(item) ? 'opacity-50' : ''}`}>
      <div className={`absolute left-0 top-3 w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${typeStyle(item.type)}`}>
        {typeLetter(item.type)}
      </div>
      <div className="bg-white border border-gray-200 rounded-xl p-4">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="font-medium text-gray-900">{item.name}</p>
            <p className="text-xs text-gray-400 mt-0.5">{item.course}</p>
            {isIsoDate(item.due_date) && (
              <p className="text-sm text-gray-500 mt-1">{formatDate(item.due_date, item.due_time)}</p>
            )}
          </div>
          <div className="flex flex-col items-end gap-1">
            <span className={`px-2 py-1 rounded-full text-xs font-medium ${typeStyle(item.type)}`}>
              {item.type}
            </span>
            {item.weight_pct ? (
              <span className="text-xs text-gray-400">{item.weight_pct}%</span>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const [classes, setClasses] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [calc, setCalc] = useState({});

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) setClasses(JSON.parse(saved));
    } catch (e) {}
    setLoaded(true);
  }, []);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(classes));
    } catch (e) {}
  }, [classes, loaded]);

  function handleDrop(e) {
    e.preventDefault();
    setDragging(false);
    const dropped = e.dataTransfer.files[0];
    if (dropped && dropped.type === 'application/pdf') {
      setFile(dropped);
      setError('');
    }
  }

  function handleFileInput(e) {
    const selected = e.target.files[0];
    if (selected) {
      setFile(selected);
      setError('');
    }
  }

  async function handleUpload() {
    if (!file) return;
    setLoading(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch('/api/extract', { method: 'POST', body: formData });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch (e) {}

      if (!res.ok || !data || data.error || !Array.isArray(data.items)) {
        setError('Something went wrong. Try uploading again.');
      } else {
        setClasses((prev) => [
          ...prev,
          { id: Date.now(), course_name: data.course_name || file.name, items: data.items },
        ]);
        setFile(null);
      }
    } catch (e) {
      setError('Something went wrong. Try uploading again.');
    }
    setLoading(false);
  }

  function removeClass(id) {
    setClasses((prev) => prev.filter((c) => c.id !== id));
  }

  function setSection(id, section) {
    setClasses((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selectedSection: section } : c))
    );
  }

    function updateScore(classId, index, field, value) {
    setClasses((prev) =>
      prev.map((c) =>
        c.id !== classId
          ? c
          : {
              ...c,
              items: c.items.map((it, i) => (i === index ? { ...it, [field]: value } : it)),
            }
      )
    );
  }

  function setCalcField(id, field, value) {
    setCalc((prev) => ({ ...prev, [id]: { ...prev[id], [field]: value } }));
  }

  const allItems = classes.flatMap((c) =>
    c.items
      .filter((item) => !item.section || !c.selectedSection || item.section === c.selectedSection)
      .map((item) => ({ ...item, course: c.course_name }))
  );
  const dated = allItems
    .filter((i) => isIsoDate(i.due_date))
    .sort((a, b) => parseLocal(a.due_date) - parseLocal(b.due_date));
  const undated = allItems.filter((i) => !isIsoDate(i.due_date));
  const upcoming = dated.filter((i) => {
  const d = daysUntil(i.due_date);
  return d >= 0 && d <= 7;
});

  return (
    <main className="min-h-screen bg-gray-50 flex justify-center p-8">
      <div className="w-full max-w-2xl">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">SyllabusAI</h1>
        <p className="text-gray-500 mb-8">Upload a syllabus. See your semester in seconds.</p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`border-2 border-dashed rounded-xl p-10 text-center transition-colors ${
            dragging ? 'border-blue-400 bg-blue-50' : 'border-gray-300 bg-white'
          }`}
        >
          {file ? (
            <p className="text-gray-800 font-medium">{file.name}</p>
          ) : (
            <>
              <p className="text-gray-500 mb-4">
                {classes.length > 0
                  ? 'Add another class: drag and drop a syllabus PDF here'
                  : 'Drag and drop your syllabus PDF here'}
              </p>
              <label className="cursor-pointer bg-blue-600 text-white px-5 py-2 rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors">
                Or browse files
                <input type="file" accept=".pdf" onChange={handleFileInput} className="hidden" />
              </label>
            </>
          )}
        </div>

        {file && (
          <button
            onClick={handleUpload}
            disabled={loading}
            className="mt-4 w-full bg-blue-600 text-white py-3 rounded-xl font-medium hover:bg-blue-700 transition-colors disabled:opacity-50"
          >
            {loading ? 'Reading syllabus…' : 'Add this class'}
          </button>
        )}

        {error && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            {error}
          </div>
        )}

                {classes.length > 0 && (
          <div className="mt-8">
            <h2 className="text-xl font-bold text-gray-900 mb-3">This week</h2>
            {upcoming.length === 0 ? (
              <div className="bg-white border border-gray-200 rounded-xl p-4 text-sm text-gray-500">
                Nothing due in the next 7 days.
              </div>
            ) : (
              <div className="bg-white border border-gray-200 rounded-xl divide-y divide-gray-100">
                {upcoming.map((item, i) => (
                  <div key={i} className="flex items-center justify-between gap-4 p-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-gray-900">{item.name}</p>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${typeStyle(item.type)}`}>
                          {item.type}
                        </span>
                      </div>
                      <p className="text-xs text-gray-400 mt-0.5">{item.course}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span
                        className={`inline-block px-2 py-1 rounded-full text-xs font-medium ${urgencyStyle(
                          daysUntil(item.due_date),
                          item.type
                        )}`}
                      >
                        {countdownLabel(daysUntil(item.due_date))}
                      </span>
                      <p className="text-xs text-gray-500 mt-1">
                        {formatDate(item.due_date, item.due_time)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {classes.length > 0 && (
          <div className="mt-8">
            <h2 className="text-sm font-medium text-gray-500 mb-2">Your classes</h2>
            <div className="flex flex-wrap gap-2">
              {classes.map((c) => (
                <span
                  key={c.id}
                  className="inline-flex items-center gap-2 bg-white border border-gray-200 rounded-full pl-3 pr-2 py-1 text-sm text-gray-800"
                >
                  {c.course_name}
                  <button
                    onClick={() => removeClass(c.id)}
                    aria-label={`Remove ${c.course_name}`}
                    className="text-gray-400 hover:text-red-600 px-1"
                  >
                    ×
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}

                {classes.some((c) => sectionsOf(c).length > 1) && (
          <div className="mt-6 space-y-3">
            {classes
              .filter((c) => sectionsOf(c).length > 1)
              .map((c) => (
                <div key={c.id} className="bg-white border border-gray-200 rounded-xl p-4">
                  <p className="text-sm font-medium text-gray-900 mb-2">
                    {c.selectedSection
                      ? `${c.course_name}: section ${c.selectedSection}`
                      : `Which section are you in for ${c.course_name}?`}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {sectionsOf(c).map((s) => (
                      <button
                        key={s}
                        onClick={() => setSection(c.id, s)}
                        className={`px-3 py-1 rounded-full text-sm border ${
                          c.selectedSection === s
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white text-gray-700 border-gray-300 hover:border-gray-400'
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
          </div>
        )}

        {classes.length > 0 && (
          <div className="mt-8">
            <h2 className="text-xl font-bold text-gray-900 mb-1">Timeline</h2>
            <p className="text-sm text-gray-500 mb-6">
              {allItems.length} items across {classes.length} {classes.length === 1 ? 'class' : 'classes'}
            </p>

            <div className="relative">
              <div className="absolute left-3 top-0 bottom-0 w-px bg-gray-200"></div>
              {dated.map((item, i) => (
                <ItemCard key={`d-${i}`} item={item} />
              ))}
            </div>

            {undated.length > 0 && (
              <div className="mt-6">
                <p className="text-sm text-gray-400 mb-3">No specific due date</p>
                <div className="relative">
                  {undated.map((item, i) => (
                    <ItemCard key={`u-${i}`} item={item} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
              {classes.length > 0 && (
          <div className="mt-10">
            <h2 className="text-xl font-bold text-gray-900 mb-3">Grades</h2>
            <div className="space-y-3">
              {classes.map((c) => {
                const g = gradeOf(c);
                return (
                  <details key={c.id} className="bg-white border border-gray-200 rounded-xl">
                    <summary className="flex items-center justify-between gap-4 p-4 cursor-pointer">
                      <span className="font-medium text-gray-900">{c.course_name}</span>
                      <span className="text-sm text-gray-600 shrink-0">
                        {g ? `${g.pct.toFixed(1)}% · ${letterFor(g.pct)}` : 'No scores yet'}
                      </span>
                    </summary>
                    <div className="border-t border-gray-100 divide-y divide-gray-100">
                      {visibleItems(c).map(({ item, index }) => (
                        <div key={index} className="flex items-center justify-between gap-3 px-4 py-2">
                          <p className="text-sm text-gray-800">{item.name}</p>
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
                      ))}
                    </div>
                                        <div className="border-t border-gray-100 p-4 bg-gray-50 rounded-b-xl">
                      <p className="text-sm font-medium text-gray-900 mb-2">What do I need?</p>
                      <div className="flex flex-wrap items-end gap-3">
                        <label className="text-xs text-gray-500">
                          Target grade
                          <select
                            value={calc[c.id]?.target ?? ''}
                            onChange={(e) => setCalcField(c.id, 'target', e.target.value)}
                            className="block mt-1 border border-gray-300 rounded px-2 py-1 text-sm text-gray-900 bg-white"
                          >
                            <option value="">Choose…</option>
                            {LETTER_TARGETS.map(([letter, pct]) => (
                              <option key={letter} value={pct}>
                                {letter} ({pct}%)
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="text-xs text-gray-500">
                          Points still to come
                          <input
                            type="number"
                            min="0"
                            step="any"
                            placeholder="e.g. 200"
                            value={calc[c.id]?.remaining ?? ''}
                            onChange={(e) => setCalcField(c.id, 'remaining', e.target.value)}
                            className="block mt-1 w-28 border border-gray-300 rounded px-2 py-1 text-sm text-gray-900"
                          />
                        </label>
                      </div>
                      <p className="text-xs text-gray-400 mt-2">
                        Add up the points possible on everything you haven't done yet.
                      </p>
                      {(() => {
                        const msg = calcMessage(g, calc[c.id]);
                        return msg ? (
                          <p className={`mt-3 rounded-lg px-3 py-2 text-sm ${TONE_STYLES[msg.tone]}`}>
                            {msg.text}
                          </p>
                        ) : null;
                      })()}
                    </div>
                  </details>
                );
              })}
            </div>
          </div>
        )}  
      </div>
    </main>
  );
}