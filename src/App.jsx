import React, { useEffect, useMemo, useRef, useState } from 'react';

const COLS = 60;
const ROWS = 60;
const HEX_SIZE = 8;
const SQRT3 = Math.sqrt(3);
const HEX_W = SQRT3 * HEX_SIZE;
const HEX_H = HEX_SIZE * 2;
const H_STEP = HEX_W;
const V_STEP = HEX_SIZE * 1.5;
const ROW_X_SHIFT = HEX_W / 2;
const PAD = HEX_SIZE * 2;
const STORAGE_KEY = 'hex-map-workspace-v3';
const PALETTE_KEY = 'hex-map-palette-v3';
const SNAPSHOTS_KEY = 'hex-map-snapshots-v3';
const PALETTE_SIZE = 8;
const MAPS_URL = '/maps.json';

const PRESET_CELLS = {
  '2,26': { fill: '#94a3b8', label: 'Dormant' },
  '10,34': { fill: '#94a3b8', label: 'Dormant' },
  '18,6': { fill: '#94a3b8', label: 'Dormant' },
  '26,10': { fill: '#94a3b8', label: 'Dormant' },
  '30,58': { fill: '#94a3b8', label: 'Dormant' },
  '30,54': { fill: '#94a3b8', label: 'Dormant' },
  '34,54': { fill: '#94a3b8', label: 'Dormant' },
  '50,54': { fill: '#94a3b8', label: 'Dormant' },
  '23,24': { fill: '#f59e0b', label: 'Hunt AC1' },
  '23,51': { fill: '#22c55e', label: 'Farm AC3' },
  '43,52': { fill: '#22c55e', label: 'Farm AC2' },
  '43,23': { fill: '#22c55e', label: 'Farm AC3' },
};

const EMPTY_CELLS = {};

const DEFAULT_PUBLISHED_MAPS = [
  {
    id: 'default-map',
    title: 'Default public map',
    description: 'Read-only sample map with preset HQs and farms.',
    cells: PRESET_CELLS,
    palette: [null, null, null, null, null, null, null, null],
    fillColor: '#dbeafe',
  },
];

function pointyHexPoints(cx, cy, size) {
  const w = Math.sqrt(3) * size;
  const dx = w / 2;
  const dy = size;
  return [
    [cx, cy - dy],
    [cx + dx, cy - dy / 2],
    [cx + dx, cy + dy / 2],
    [cx, cy + dy],
    [cx - dx, cy + dy / 2],
    [cx - dx, cy - dy / 2],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ');
}

function safeParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function normalizePalette(value) {
  if (!Array.isArray(value)) return Array(PALETTE_SIZE).fill(null);
  return Array.from({ length: PALETTE_SIZE }, (_, i) => {
    const v = value[i];
    return typeof v === 'string' && v ? v : null;
  });
}

function mergePresets(savedCells) {
  const next = { ...PRESET_CELLS };
  if (savedCells && typeof savedCells === 'object') {
    Object.entries(savedCells).forEach(([key, value]) => {
      if (value && typeof value === 'object' && typeof value.fill === 'string') {
        next[key] = {
          fill: value.fill,
          label: typeof value.label === 'string' ? value.label : next[key]?.label,
        };
      }
    });
  }
  return next;
}

function makeDownloadUrl(data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  return URL.createObjectURL(blob);
}

function emptyWorkspace() {
  return {
    selectedKeys: ['0,0'],
    fillColor: '#dbeafe',
    cells: PRESET_CELLS,
    palette: Array(PALETTE_SIZE).fill(null),
    snapshots: [],
  };
}

function workspaceFromMap(map) {
  return {
    selectedKeys: ['0,0'],
    fillColor: typeof map.fillColor === 'string' ? map.fillColor : '#dbeafe',
    cells: mergePresets(map.cells || {}),
    palette: normalizePalette(map.palette),
    snapshots: [],
  };
}

function downloadText(filename, text) {
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function HexBoard({ cells, selectedKeys, onCellClick, readOnly }) {
  const width = PAD * 2 + (COLS - 1) * H_STEP + HEX_W + ROW_X_SHIFT;
  const height = PAD * 2 + (ROWS - 1) * V_STEP + HEX_H;

  const grid = useMemo(() => {
    const items = [];
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        const cx = PAD + HEX_SIZE + x * H_STEP + (y % 2) * ROW_X_SHIFT;
        const cy = PAD + HEX_SIZE + y * V_STEP;
        items.push({ x, y, cx, cy, points: pointyHexPoints(cx, cy, HEX_SIZE) });
      }
    }
    return items;
  }, []);

  return (
    <div className="board-shell">
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="board" role="img" aria-label="Hex map board">
        <defs>
          <style>{`
            .axis-label { font: 10px sans-serif; fill: #475569; }
            .cell-label { font: 8px sans-serif; fill: #0f172a; pointer-events: none; }
          `}</style>
        </defs>

        {Array.from({ length: COLS }, (_, x) => (
          <text key={`xt-${x}`} x={PAD + HEX_SIZE + x * H_STEP + HEX_SIZE / 2} y={14} textAnchor="middle" className="axis-label">
            {x % 5 === 0 ? x : ''}
          </text>
        ))}
        {Array.from({ length: ROWS }, (_, y) => (
          <text key={`yt-${y}`} x={6} y={PAD + HEX_SIZE + y * V_STEP + 3} textAnchor="start" className="axis-label">
            {y % 5 === 0 ? y : ''}
          </text>
        ))}

        <text x={PAD + 10} y={28} className="axis-label">x axis →</text>
        <text x={6} y={PAD + 30} className="axis-label">y axis ↓</text>

        {grid.map((cell) => {
          const key = `${cell.x},${cell.y}`;
          const isSelected = selectedKeys.includes(key);
          const fill = cells[key]?.fill ?? '#ffffff';
          const label = cells[key]?.label;
          return (
            <g
              key={key}
              onClick={(e) => {
                if (readOnly) return;
                onCellClick?.(key, e.shiftKey);
              }}
              style={{ cursor: readOnly ? 'default' : 'pointer' }}
            >
              <polygon
                points={cell.points}
                fill={fill}
                stroke={isSelected ? '#ef4444' : '#cbd5e1'}
                strokeWidth={isSelected ? 2.5 : 1}
              />
              {label && (
                <text x={cell.cx} y={cell.cy - 10} textAnchor="middle" className="cell-label">
                  {label}
                </text>
              )}
              {isSelected && (
                <text x={cell.cx} y={cell.cy + 2} textAnchor="middle" className="cell-label">
                  {cell.x},{cell.y}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function MapCard({ map, onView, onCopy }) {
  return (
    <div className="card">
      <div className="card-title">{map.title}</div>
      <div className="card-text">{map.description}</div>
      <div className="card-actions">
        <button className="btn" onClick={() => onView(map)}>View read-only</button>
        <button className="btn primary" onClick={() => onCopy(map)}>Copy to my editor</button>
      </div>
    </div>
  );
}

export default function App() {
  const [publishedMaps, setPublishedMaps] = useState(DEFAULT_PUBLISHED_MAPS);
  const [mode, setMode] = useState('gallery');
  const [viewerMap, setViewerMap] = useState(null);
  const [activeMapId, setActiveMapId] = useState('local-workspace');
  const [selectedKeys, setSelectedKeys] = useState(['0,0']);
  const [fillColor, setFillColor] = useState('#dbeafe');
  const [cells, setCells] = useState(PRESET_CELLS);
  const [palette, setPalette] = useState(() => Array(PALETTE_SIZE).fill(null));
  const [snapshots, setSnapshots] = useState([]);
  const [selectedSnapshotId, setSelectedSnapshotId] = useState('');
  const [snapshotName, setSnapshotName] = useState('');
  const [exportJson, setExportJson] = useState('');
  const [downloadUrl, setDownloadUrl] = useState('');
  const fileInputRef = useRef(null);

  useEffect(() => {
    fetch(MAPS_URL)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (Array.isArray(json) && json.length) setPublishedMaps(json);
      })
      .catch(() => {
        // Keep defaults.
      });
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = safeParseJson(saved);
        if (parsed && typeof parsed === 'object') {
          if (parsed.cells) setCells(mergePresets(parsed.cells));
          if (parsed.palette) setPalette(normalizePalette(parsed.palette));
          if (Array.isArray(parsed.selectedKeys) && parsed.selectedKeys.length) {
            setSelectedKeys(parsed.selectedKeys.filter((k) => typeof k === 'string'));
          }
          if (typeof parsed.fillColor === 'string') setFillColor(parsed.fillColor);
        }
      }
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify({ cells, palette, selectedKeys, fillColor }));
    } catch {
      // Ignore storage errors.
    }
  }, [cells, palette, selectedKeys, fillColor]);

  useEffect(() => {
    try {
      window.localStorage.setItem(PALETTE_KEY, JSON.stringify(palette));
    } catch {
      // Ignore storage errors.
    }
  }, [palette]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(PALETTE_KEY);
      if (saved) setPalette(normalizePalette(safeParseJson(saved)));
    } catch {
      // Ignore storage errors.
    }
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SNAPSHOTS_KEY);
      const parsed = saved ? safeParseJson(saved) : null;
      if (Array.isArray(parsed)) {
        const cleaned = parsed
          .filter((s) => s && typeof s === 'object')
          .map((s) => ({
            id: typeof s.id === 'string' ? s.id : String(Date.now()),
            name: typeof s.name === 'string' && s.name.trim() ? s.name.trim() : 'Snapshot',
            createdAt: typeof s.createdAt === 'string' ? s.createdAt : new Date().toISOString(),
            data:
              s.data && typeof s.data === 'object'
                ? {
                    cells: s.data.cells ? mergePresets(s.data.cells) : PRESET_CELLS,
                    palette: s.data.palette ? normalizePalette(s.data.palette) : Array(PALETTE_SIZE).fill(null),
                    selectedKeys: Array.isArray(s.data.selectedKeys) ? s.data.selectedKeys.filter((k) => typeof k === 'string') : ['0,0'],
                    fillColor: typeof s.data.fillColor === 'string' ? s.data.fillColor : '#dbeafe',
                  }
                : {
                    cells: PRESET_CELLS,
                    palette: Array(PALETTE_SIZE).fill(null),
                    selectedKeys: ['0,0'],
                    fillColor: '#dbeafe',
                  },
          }));
        setSnapshots(cleaned);
        if (cleaned.length && !selectedSnapshotId) setSelectedSnapshotId(cleaned[0].id);
      }
    } catch {
      // Ignore storage errors.
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(snapshots));
    } catch {
      // Ignore storage errors.
    }
  }, [snapshots]);

  useEffect(() => {
    return () => {
      if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    };
  }, [downloadUrl]);

  const activeMap = publishedMaps.find((m) => m.id === activeMapId) || null;

  const selectCell = (key, additive) => {
    setSelectedKeys((prev) => {
      if (!additive) return [key];
      return prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key];
    });
  };

  const applyColor = () => {
    setCells((prev) => {
      const next = { ...prev };
      selectedKeys.forEach((key) => {
        next[key] = { fill: fillColor, label: prev[key]?.label };
      });
      return next;
    });
  };

  const rememberColor = () => {
    setPalette((prev) => {
      const next = [...prev];
      const emptyIndex = next.findIndex((c) => !c);
      if (emptyIndex >= 0) next[emptyIndex] = fillColor;
      else next[0] = fillColor;
      return next;
    });
  };

  const restorePresets = () => {
    setCells(PRESET_CELLS);
    setSelectedKeys(['0,0']);
  };

  const wipeMap = () => {
    setCells(EMPTY_CELLS);
    setSelectedKeys(['0,0']);
  };

  const usePaletteColor = (color) => {
    if (color) setFillColor(color);
  };

  const exportSave = () => {
    const payload = {
      version: 1,
      cells,
      palette,
      selectedKeys,
      fillColor,
      snapshots,
      activeMapId,
    };
    const json = JSON.stringify(payload, null, 2);
    setExportJson(json);
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setDownloadUrl(makeDownloadUrl(payload));
  };

  const copyExportJson = async () => {
    if (!exportJson) return;
    try {
      await navigator.clipboard.writeText(exportJson);
    } catch {
      // Ignore clipboard errors.
    }
  };

  const importSave = async (file) => {
    const text = await file.text();
    const parsed = safeParseJson(text);
    if (!parsed || typeof parsed !== 'object') return;
    if (parsed.cells) setCells(mergePresets(parsed.cells));
    if (parsed.palette) setPalette(normalizePalette(parsed.palette));
    if (Array.isArray(parsed.selectedKeys) && parsed.selectedKeys.length) {
      setSelectedKeys(parsed.selectedKeys.filter((k) => typeof k === 'string'));
    }
    if (typeof parsed.fillColor === 'string') setFillColor(parsed.fillColor);
  };

  const saveSnapshot = () => {
    const cleanName = snapshotName.trim();
    if (!cleanName) return;

    const snapshot = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      name: cleanName,
      createdAt: new Date().toISOString(),
      data: { cells, palette, selectedKeys, fillColor },
    };

    setSnapshots((prev) => [snapshot, ...prev]);
    setSelectedSnapshotId(snapshot.id);
    setSnapshotName('');
  };

  const loadSnapshot = () => {
    const snapshot = snapshots.find((s) => s.id === selectedSnapshotId);
    if (!snapshot) return;
    setCells(mergePresets(snapshot.data.cells));
    setPalette(normalizePalette(snapshot.data.palette));
    setSelectedKeys(Array.isArray(snapshot.data.selectedKeys) && snapshot.data.selectedKeys.length ? snapshot.data.selectedKeys : ['0,0']);
    setFillColor(typeof snapshot.data.fillColor === 'string' ? snapshot.data.fillColor : '#dbeafe');
  };

  const deleteSnapshot = () => {
    if (!selectedSnapshotId) return;
    setSnapshots((prev) => {
      const next = prev.filter((s) => s.id !== selectedSnapshotId);
      setSelectedSnapshotId(next[0]?.id ?? '');
      return next;
    });
  };

  const duplicateToLocal = (map) => {
    setActiveMapId(map.id);
    setCells(mergePresets(map.cells || {}));
    setPalette(normalizePalette(map.palette));
    setFillColor(typeof map.fillColor === 'string' ? map.fillColor : '#dbeafe');
    setSelectedKeys(['0,0']);
    setMode('editor');
  };

  const openViewer = (map) => {
    setViewerMap(map);
    setMode('viewer');
  };

  if (mode === 'viewer' && viewerMap) {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div>
            <div className="title">Hex Map Studio</div>
            <div className="subtitle">Read-only public viewer</div>
          </div>
          <div className="topbar-actions">
            <button className="btn" onClick={() => setMode('gallery')}>Back to gallery</button>
            <button className="btn primary" onClick={() => duplicateToLocal(viewerMap)}>Copy to my editor</button>
          </div>
        </header>
        <section className="content">
          <div className="hero-row">
            <div>
              <h1>{viewerMap.title}</h1>
              <p>{viewerMap.description}</p>
            </div>
            <div className="notice">Read-only. Use copy to create your own editable version.</div>
          </div>
          <HexBoard cells={mergePresets(viewerMap.cells)} selectedKeys={['0,0']} readOnly />
        </section>
      </div>
    );
  }

  if (mode === 'gallery') {
    return (
      <div className="app-shell">
        <header className="topbar">
          <div>
            <div className="title">Hex Map Studio</div>
            <div className="subtitle">Public gallery and local editor workflow</div>
          </div>
          <div className="topbar-actions">
            <button className="btn" onClick={() => setMode('editor')}>Open my editor</button>
          </div>
        </header>
        <section className="content">
          <div className="hero-row">
            <div>
              <h1>Published maps</h1>
              <p>View a master map read-only, then duplicate it to your own editor on this device.</p>
            </div>
            <div className="notice">Master maps are not editable here.</div>
          </div>
          <div className="grid-cards">
            {publishedMaps.map((map) => (
              <MapCard key={map.id} map={map} onView={openViewer} onCopy={duplicateToLocal} />
            ))}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="title">Hex Map Studio</div>
          <div className="subtitle">Local editor for your copied map</div>
        </div>
        <div className="topbar-actions">
          <button className="btn" onClick={() => setMode('gallery')}>Public gallery</button>
          <button className="btn" onClick={() => setMode('viewer')} disabled={!activeMap}>View master</button>
        </div>
      </header>

      <section className="content">
        <div className="hero-row">
          <div>
            <h1>Local working copy</h1>
            <p>Your edits autosave in this browser. Use duplicate from the public gallery to start from a master map.</p>
          </div>
          <div className="notice">This version is editable only on this device unless you export it.</div>
        </div>

        <div className="toolbar">
          <label className="field">
            Fill color
            <input type="color" value={fillColor} onChange={(e) => setFillColor(e.target.value)} />
          </label>
          <button className="btn primary" onClick={applyColor}>Fill selected hex(es)</button>
          <button className="btn" onClick={rememberColor}>Remember color</button>
          <button className="btn" onClick={exportSave}>Prepare export</button>
          {downloadUrl && (
            <a href={downloadUrl} download="hex-map-save.json" className="btn link-btn">Download save file</a>
          )}
          <button className="btn" onClick={copyExportJson} disabled={!exportJson}>Copy export JSON</button>
          <button className="btn" onClick={() => fileInputRef.current?.click()}>Import save</button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            className="hidden-input"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (file) {
                try { await importSave(file); } catch { /* ignore */ }
              }
              e.target.value = '';
            }}
          />
          <button className="btn" onClick={restorePresets}>Restore presets</button>
          <button className="btn" onClick={wipeMap}>Wipe map blank</button>
        </div>

        <div className="toolbar secondary">
          <div className="selected-text">Selected: <strong>{selectedKeys.join(', ')}</strong></div>
          <div className="helper">Shift-click adds or removes cells from the selection.</div>
        </div>

        <div className="palette-row">
          <div className="label">Palette tray</div>
          {palette.map((color, index) => (
            <button key={index} className="palette-slot" onClick={() => usePaletteColor(color)} title={color ? `Use ${color}` : 'Empty slot'}>
              {color ? <span className="swatch" style={{ background: color }} /> : index + 1}
            </button>
          ))}
        </div>

        <div className="snapshot-row">
          <div className="label">Snapshots</div>
          <input className="text-input" type="text" value={snapshotName} onChange={(e) => setSnapshotName(e.target.value)} placeholder="Snapshot name" />
          <button className="btn" onClick={saveSnapshot}>Save snapshot</button>
          <select className="text-input" value={selectedSnapshotId} onChange={(e) => setSelectedSnapshotId(e.target.value)}>
            <option value="">Select snapshot</option>
            {snapshots.map((snapshot) => (
              <option key={snapshot.id} value={snapshot.id}>
                {snapshot.name} — {new Date(snapshot.createdAt).toLocaleString()}
              </option>
            ))}
          </select>
          <button className="btn" onClick={loadSnapshot} disabled={!selectedSnapshotId}>Load snapshot</button>
          <button className="btn" onClick={deleteSnapshot} disabled={!selectedSnapshotId}>Delete snapshot</button>
        </div>

        {exportJson && (
          <div className="export-box">
            <div className="label">Export JSON</div>
            <textarea readOnly value={exportJson} className="export-textarea" />
          </div>
        )}

        <HexBoard cells={cells} selectedKeys={selectedKeys} onCellClick={selectCell} readOnly={false} />
      </section>
    </div>
  );
}
