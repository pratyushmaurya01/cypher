import React, { useMemo, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';

const NODE_COLORS = {
  repo: { bg: '#3b0764', border: '#a855f7', text: '#f3e8ff', badge: 'Repository' },
  module: { bg: '#0c4a6e', border: '#0ea5e9', text: '#e0f2fe', badge: 'File / Module' },
  class: { bg: '#78350f', border: '#f59e0b', text: '#fef3c7', badge: 'Class' },
  function: { bg: '#064e3b', border: '#10b981', text: '#d1fae5', badge: 'Function / Method' },
  route: { bg: '#164e63', border: '#06b6d4', text: '#cffafe', badge: 'API Route' },
  dead: { bg: '#4c0519', border: '#f43f5e', text: '#ffe4e6', badge: 'Dead Code' },
};

export function classifyEntity(ent) {
  const rawKind = (
    ent.kind ||
    ent.type ||
    ent.entity_type ||
    ent.label ||
    (Array.isArray(ent.labels) ? ent.labels.join(' ') : '')
  ).toLowerCase();

  if (rawKind.includes('class')) return 'class';
  if (rawKind.includes('func') || rawKind.includes('method')) return 'function';
  if (rawKind.includes('route') || rawKind.includes('endpoint')) return 'route';
  if (rawKind.includes('mod') || rawKind.includes('file')) return 'module';

  // Heuristic fallback by name if Neo4j label wasn't returned
  const name = ent.name || ent.qualified_name || '';
  if (name.endsWith('.py')) return 'module';
  if (name && /^[A-Z]/.test(name) && !name.includes('.')) return 'class';
  if (name && (name.includes('(') || /^[a-z_]/.test(name))) return 'function';
  return 'module';
}

export function GraphCanvas({
  repoName,
  entities = [],
  routes = [],
  deadCode = [],
  selectedNode,
  onSelectNode,
}) {
  const [zoom, setZoom] = useState(1);
  const [filter, setFilter] = useState('all'); // 'all' | 'module' | 'code' | 'dead'
  const [hoveredEdge, setHoveredEdge] = useState(null);

  const deadNames = useMemo(() => {
    const s = new Set();
    deadCode.forEach((d) => {
      if (d.name) s.add(d.name);
      if (d.qualified_name) s.add(d.qualified_name);
    });
    return s;
  }, [deadCode]);

  const { nodes, edges } = useMemo(() => {
    const center = {
      id: 'root',
      type: 'repo',
      label: repoName || 'Repository',
      sub: 'Repository',
      x: 420,
      y: 230,
      raw: { name: repoName, type: 'Repository' },
    };

    const builtNodes = [center];
    const builtEdges = [];

    const filteredEntities = entities.filter((ent) => {
      const t = classifyEntity(ent);
      const isDead = deadNames.has(ent.name) || deadNames.has(ent.qualified_name);
      if (filter === 'module') return t === 'module';
      if (filter === 'code') return t === 'class' || t === 'function';
      if (filter === 'dead') return isDead;
      return true;
    });

    const maxEntities = filteredEntities.slice(0, 24);
    const maxRoutes = filter === 'all' ? routes.slice(0, 6) : [];

    maxRoutes.forEach((rt, idx) => {
      const label = `${rt.method || 'GET'} ${rt.path || rt.url || '/endpoint'}`;
      const x = 160 + idx * 175;
      const y = 65;
      const id = `route-${idx}`;
      builtNodes.push({
        id,
        type: 'route',
        label: label.length > 24 ? `${label.slice(0, 22)}…` : label,
        sub: 'API Route',
        x,
        y,
        raw: rt,
      });
      builtEdges.push({ from: 'root', to: id, label: 'EXPOSES' });
    });

    maxEntities.forEach((ent, idx) => {
      const angle = (idx / Math.max(maxEntities.length, 1)) * Math.PI * 2 + 0.25;
      const radiusX = 285;
      const radiusY = 150;
      const x = Math.round(420 + Math.cos(angle) * radiusX);
      const y = Math.round(245 + Math.sin(angle) * radiusY);
      const isDead = deadNames.has(ent.name) || deadNames.has(ent.qualified_name);
      const nodeType = isDead && filter === 'dead' ? 'dead' : classifyEntity(ent);
      const subLabel = NODE_COLORS[nodeType]?.badge || 'Module';
      const label = ent.name || ent.qualified_name || ent.file_path || `entity_${idx}`;
      const id = `ent-${idx}`;
      builtNodes.push({
        id,
        type: nodeType,
        label: label.length > 22 ? `${label.slice(0, 20)}…` : label,
        sub: subLabel,
        x,
        y,
        raw: { ...ent, detected_type: subLabel, is_dead_code: isDead },
      });
      const edgeLabel = nodeType === 'module' ? 'CONTAINS' : nodeType === 'class' ? 'DEFINES' : 'CALLS';
      builtEdges.push({ from: 'root', to: id, label: edgeLabel });
    });

    return { nodes: builtNodes, edges: builtEdges };
  }, [repoName, entities, routes, filter, deadNames]);

  const nodeMap = useMemo(() => {
    const map = {};
    nodes.forEach((n) => {
      map[n.id] = n;
    });
    return map;
  }, [nodes]);

  return (
    <div className="space-y-2.5">
      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            { id: 'all', label: 'All Nodes' },
            { id: 'module', label: 'Files Only' },
            { id: 'code', label: 'Classes & Functions' },
            { id: 'dead', label: `Dead Code (${deadCode.length})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors ${
                filter === f.id
                  ? 'bg-indigo-600 text-white'
                  : 'bg-slate-900 text-slate-400 border border-slate-800 hover:text-slate-200'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
        {hoveredEdge && (
          <span className="text-[11px] px-2 py-0.5 rounded bg-slate-800 text-indigo-300 font-mono">
            Edge: {hoveredEdge}
          </span>
        )}
      </div>

      <div className="relative w-full h-[420px] rounded-xl border border-slate-800 bg-[#070b14] overflow-hidden select-none">
        <div
          className="absolute inset-0 opacity-20 pointer-events-none"
          style={{
            backgroundImage: 'radial-gradient(#334155 1px, transparent 1px)',
            backgroundSize: '20px 20px',
          }}
        />

        {/* Zoom Controls */}
        <div className="absolute top-3 right-3 z-10 flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900/90 p-1">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(1.4, +(z + 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.1).toFixed(2)))}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="p-1.5 rounded hover:bg-slate-800 text-slate-300"
            title="Fit View"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Legend */}
        <div className="absolute bottom-3 left-3 z-10 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2 text-[11px] text-slate-300 space-y-1">
          <div className="font-semibold text-slate-200 mb-1">Graph Legend</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-purple-500" /> Repository</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-sky-500" /> File / Module</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Class</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Function / Method</div>
          <div className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-cyan-500" /> API Route</div>
        </div>

        <svg
          viewBox="0 0 840 460"
          className="w-full h-full"
          style={{ transform: `scale(${zoom})`, transformOrigin: 'center center', transition: 'transform 150ms ease' }}
        >
          <defs>
            <marker id="arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
              <path d="M 0 1 L 10 5 L 0 9 z" fill="#475569" />
            </marker>
          </defs>

          {edges.map((e, i) => {
            const from = nodeMap[e.from];
            const to = nodeMap[e.to];
            if (!from || !to) return null;
            const midX = (from.x + to.x) / 2;
            return (
              <path
                key={i}
                d={`M ${from.x} ${from.y} Q ${midX} ${from.y} ${to.x} ${to.y}`}
                fill="none"
                stroke={hoveredEdge === `${e.label} → ${to.label}` ? '#818cf8' : '#334155'}
                strokeWidth="1.8"
                markerEnd="url(#arrow)"
                onMouseEnter={() => setHoveredEdge(`${e.label} → ${to.label}`)}
                onMouseLeave={() => setHoveredEdge(null)}
                className="cursor-pointer transition-colors"
              />
            );
          })}

          {nodes.map((n) => {
            const palette = NODE_COLORS[n.type] || NODE_COLORS.module;
            const isSelected = selectedNode?.id === n.id;
            const width = n.type === 'repo' ? 168 : 154;
            const height = 48;
            return (
              <g
                key={n.id}
                transform={`translate(${n.x - width / 2}, ${n.y - height / 2})`}
                onClick={() => onSelectNode(n)}
                className="cursor-pointer"
              >
                <rect
                  width={width}
                  height={height}
                  rx="10"
                  fill={palette.bg}
                  stroke={isSelected ? '#ffffff' : palette.border}
                  strokeWidth={isSelected ? '2.5' : '1.5'}
                />
                <text
                  x={width / 2}
                  y="21"
                  textAnchor="middle"
                  fill={palette.text}
                  fontSize="12"
                  fontWeight="600"
                >
                  {n.label}
                </text>
                <text
                  x={width / 2}
                  y="37"
                  textAnchor="middle"
                  fill="#94a3b8"
                  fontSize="10"
                >
                  ({n.sub})
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
