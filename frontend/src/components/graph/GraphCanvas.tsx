'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Search,
  X,
  Sliders,
} from 'lucide-react';
import { DEMO_GRAPH_DATA } from '@/data/mockData';
import { GraphNode, GraphEdge, NodeType } from '@/types';
import { Button } from '@/components/common/Button';
import { fetchProjects, fetchProjectGraph } from '@/services/api';
import { usePrefersReducedMotion } from '@/lib/motion/useReducedMotion';

const FILTER_TYPES: Array<{ value: string; label: string }> = [
  { value: 'all', label: 'All nodes' },
  { value: 'decision', label: 'Decision' },
  { value: 'evidence', label: 'Evidence' },
  { value: 'assumption', label: 'Assumption' },
  { value: 'risk', label: 'Risk' },
  { value: 'outcome', label: 'Outcome' },
];

export const GraphCanvas: React.FC = () => {
  const router = useRouter();
  const prefersReducedMotion = usePrefersReducedMotion();
  const [nodes, setNodes] = useState<GraphNode[]>(DEMO_GRAPH_DATA.nodes);
  const [edges, setEdges] = useState<GraphEdge[]>(DEMO_GRAPH_DATA.edges);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(nodes[0] || null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [blastDepth, setBlastDepth] = useState<number>(3);
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [, setIsLiveGraph] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadGraph() {
      try {
        const projects = await fetchProjects();
        if (projects && projects.length > 0) {
          const graphData = await fetchProjectGraph(projects[0].id);
          if (isMounted && graphData.nodes && graphData.nodes.length > 0) {
            setNodes(graphData.nodes);
            setEdges(graphData.edges);
            setSelectedNode(graphData.nodes[0] || null);
            setIsLiveGraph(true);
          }
        }
      } catch {
        // Fallback to DEMO_GRAPH_DATA
      }
    }
    loadGraph();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleZoomIn = () => setZoom((prev) => Math.min(prev + 0.15, 2.0));
  const handleZoomOut = () => setZoom((prev) => Math.max(prev - 0.15, 0.5));
  const handleResetZoom = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    const tag = (e.target as HTMLElement).tagName.toLowerCase();
    if (e.target === containerRef.current || tag === 'svg' || tag === 'rect') {
      setIsDragging(true);
      setDragStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isDragging) {
      setPan({ x: e.clientX - dragStart.x, y: e.clientY - dragStart.y });
    }
  };

  const handleMouseUp = () => setIsDragging(false);

  // Compute blast radius reachable nodes from selected node up to blastDepth hops
  const blastRadiusNodes = useMemo(() => {
    if (!selectedNode) return new Set<string>();
    const reachable = new Set<string>([selectedNode.id]);
    let currentLevel = new Set<string>([selectedNode.id]);

    for (let depth = 0; depth < blastDepth; depth++) {
      const nextLevel = new Set<string>();
      for (const nodeId of currentLevel) {
        for (const edge of edges) {
          if (edge.source === nodeId && !reachable.has(edge.target)) {
            reachable.add(edge.target);
            nextLevel.add(edge.target);
          }
          if (edge.target === nodeId && !reachable.has(edge.source)) {
            reachable.add(edge.source);
            nextLevel.add(edge.source);
          }
        }
      }
      currentLevel = nextLevel;
      if (currentLevel.size === 0) break;
    }

    return reachable;
  }, [selectedNode, edges, blastDepth]);

  const filteredNodes = nodes.filter((n) => {
    const matchesFilter = activeFilter === 'all' || n.type === activeFilter;
    const matchesSearch =
      searchQuery.trim() === '' ||
      n.label.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (n.subtitle && n.subtitle.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesFilter && matchesSearch;
  });

  const getNodeColor = (type: NodeType) => {
    switch (type) {
      case 'decision':
        return { bg: 'var(--color-accent)', border: 'var(--color-accent)', label: 'Decision' };
      case 'evidence':
        return { bg: 'var(--color-accent-2)', border: 'var(--color-accent-2)', label: 'Evidence' };
      case 'assumption':
        return { bg: 'var(--color-ink-2)', border: 'var(--color-ink-2)', label: 'Assumption' };
      case 'risk':
        return { bg: 'var(--color-crt-r)', border: 'var(--color-crt-r)', label: 'Risk' };
      case 'outcome':
        return { bg: 'var(--color-crt-c)', border: 'var(--color-crt-c)', label: 'Outcome' };
      case 'alternative':
        return { bg: 'var(--color-muted)', border: 'var(--color-muted)', label: 'Alternative' };
      default:
        return { bg: 'var(--color-ink-2)', border: 'var(--color-rule)', label: 'Node' };
    }
  };

  const getEdgeColor = (type?: string) => {
    switch (type) {
      case 'supports':
        return 'var(--color-accent-2)';
      case 'contradicts':
        return 'var(--color-crt-r)';
      case 'depends_on':
        return 'var(--color-crt-c)';
      case 'leads_to':
        return 'var(--color-accent)';
      default:
        return 'var(--color-muted)';
    }
  };

  const selectedNodeEdges = selectedNode
    ? edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  const isRoutableEntity =
    selectedNode?.type === 'decision' || selectedNode?.type === 'evidence';

  return (
    <section
      aria-label="Causal lineage graph explorer"
      className="arcade-well overflow-hidden flex flex-col select-none font-body bg-paper"
    >
      {/* Top Toolbar */}
      <div className="p-3 border-b-2 border-rule bg-paper-2 flex flex-wrap items-center justify-between gap-2.5 z-10 text-xs">
        {/* Search */}
        <div className="relative flex-1 min-w-[180px] sm:max-w-xs">
          <Search
            className="h-3.5 w-3.5 text-accent absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            id="graph-node-search"
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Filter lineage nodes"
            placeholder="Filter lineage nodes…"
            className="arcade-input w-full min-h-[36px] pl-9 pr-8 py-1.5 text-xs text-ink placeholder:text-muted"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear node filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-focus"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Entity Filter Controls: Select on narrow screens, button bar on lg+ */}
        <select
          id="graph-type-filter-select"
          aria-label="Filter node type"
          value={activeFilter}
          onChange={(e) => setActiveFilter(e.target.value)}
          className="lg:hidden arcade-input min-h-[36px] px-2.5 py-1.5 text-xs font-bold text-ink"
        >
          {FILTER_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>

        <div
          role="group"
          aria-label="Filter graph nodes by entity type"
          className="hidden lg:flex items-center gap-1"
        >
          {FILTER_TYPES.map((t) => {
            const isActive = activeFilter === t.value;
            return (
              <button
                key={t.value}
                type="button"
                aria-pressed={isActive}
                onClick={() => setActiveFilter(t.value)}
                className={`px-2.5 py-1 min-h-[32px] rounded-none border-2 text-xs font-bold whitespace-nowrap [transition:background-color_var(--dur-micro)_steps(1),color_var(--dur-micro)_steps(1)] focus-visible:outline-2 focus-visible:outline-focus ${isActive
                  ? 'bg-accent text-accent-ink border-ink'
                  : 'bg-paper border-rule text-ink-2 hover:text-ink hover:border-accent-2'
                  }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Blast Radius Slider & Zoom Controls */}
        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-between sm:justify-end">
          {/* Blast Radius Depth Slider */}
          <div className="flex items-center gap-2 px-2.5 py-1 min-h-[36px] rounded-none bg-paper border-2 border-rule text-xs">
            <Sliders className="h-3.5 w-3.5 text-accent shrink-0" aria-hidden="true" />
            <label htmlFor="graph-blast-depth" className="text-ink-2 font-bold whitespace-nowrap">
              Blast depth:
            </label>
            <input
              id="graph-blast-depth"
              type="range"
              min={1}
              max={6}
              value={blastDepth}
              onChange={(e) => setBlastDepth(Number(e.target.value))}
              className="w-20 cursor-pointer accent-[var(--color-accent)] focus-visible:outline-2 focus-visible:outline-focus"
              title="Downstream Propagation Depth"
            />
            <span className="text-accent-2 font-bold num whitespace-nowrap">
              {blastDepth} hops
            </span>
          </div>

          {/* Zoom Controls */}
          <div
            role="group"
            aria-label="Graph viewport zoom controls"
            className="flex items-center gap-1 bg-paper p-0.5 min-h-[36px] rounded-none border-2 border-rule"
          >
            <button
              type="button"
              onClick={handleZoomIn}
              aria-label="Zoom in"
              title="Zoom In"
              className="arcade-motion-icon-btn min-h-[30px] min-w-[30px] flex items-center justify-center rounded-none text-ink-2 hover:text-ink hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span
              data-testid="graph-zoom-value"
              className="text-xs font-bold text-ink num px-1.5 min-w-[44px] text-center"
            >
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={handleZoomOut}
              aria-label="Zoom out"
              title="Zoom Out"
              className="arcade-motion-icon-btn min-h-[30px] min-w-[30px] flex items-center justify-center rounded-none text-ink-2 hover:text-ink hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={handleResetZoom}
              aria-label="Reset view"
              title="Reset View"
              className="arcade-motion-icon-btn min-h-[30px] min-w-[30px] flex items-center justify-center rounded-none text-ink-2 hover:text-accent-2 hover:bg-paper-3 focus-visible:outline-2 focus-visible:outline-focus"
            >
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>

      {/* Interactive SVG Stage + Responsive Inspector */}
      <div className="relative flex flex-col lg:block">
        <div
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          data-testid="graph-svg-viewport"
          className="relative w-full h-[380px] sm:h-[460px] lg:h-[620px] bg-paper cursor-grab active:cursor-grabbing overflow-hidden"
        >
          <svg
            role="img"
            aria-label="Causal decision lineage graph"
            className="w-full h-full"
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: 'top left',
              transition:
                isDragging || prefersReducedMotion
                  ? 'none'
                  : 'transform var(--dur-fast) var(--ease-arcade)',
            }}
          >
            <defs>
              <pattern id="forensicGrid" width="40" height="40" patternUnits="userSpaceOnUse">
                <path
                  d="M 40 0 L 0 0 0 40"
                  fill="none"
                  stroke="var(--color-rule)"
                  strokeWidth="0.75"
                  strokeOpacity="0.55"
                />
                <circle cx="0" cy="0" r="1.2" fill="var(--color-rule)" />
              </pattern>
            </defs>
            <rect width="1000%" height="1000%" fill="url(#forensicGrid)" />

            {/* Render Causal Edges */}
            {edges.map((edge) => {
              const sourceNode = nodes.find((n) => n.id === edge.source);
              const targetNode = nodes.find((n) => n.id === edge.target);
              if (!sourceNode || !targetNode) return null;

              const isConnectedToSelected =
                selectedNode &&
                (selectedNode.id === sourceNode.id || selectedNode.id === targetNode.id);

              const isInBlastRadius =
                blastRadiusNodes.has(sourceNode.id) && blastRadiusNodes.has(targetNode.id);

              const strokeColor =
                isConnectedToSelected || isInBlastRadius
                  ? getEdgeColor(edge.type)
                  : 'var(--color-rule)';

              return (
                <g key={edge.id}>
                  <line
                    x1={sourceNode.x + 90}
                    y1={sourceNode.y + 35}
                    x2={targetNode.x + 90}
                    y2={targetNode.y + 35}
                    stroke={strokeColor}
                    strokeWidth={isConnectedToSelected ? 2.5 : isInBlastRadius ? 2 : 1.25}
                    strokeDasharray={edge.type === 'contradicts' ? '5 3' : 'none'}
                    opacity={isConnectedToSelected || isInBlastRadius ? 1 : 0.65}
                  />
                  {edge.label && (
                    <text
                      x={(sourceNode.x + targetNode.x) / 2 + 90}
                      y={(sourceNode.y + targetNode.y) / 2 + 27}
                      fill={isConnectedToSelected ? strokeColor : 'var(--color-muted)'}
                      fontSize="10"
                      fontFamily="var(--font-body)"
                      fontWeight="700"
                      textAnchor="middle"
                    >
                      {edge.label}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Render Nodes */}
            {filteredNodes.map((node) => {
              const isSelected = selectedNode?.id === node.id;
              const isInBlast = blastRadiusNodes.has(node.id);
              const style = getNodeColor(node.type);

              return (
                <g
                  key={node.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`${style.label}: ${node.label}`}
                  aria-pressed={isSelected}
                  transform={`translate(${node.x}, ${node.y})`}
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedNode(node);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedNode(node);
                    }
                  }}
                  className="cursor-pointer focus:outline-none"
                >
                  {/* Hard Acid Offset Accent when Selected */}
                  {isSelected && (
                    <rect
                      x="4"
                      y="4"
                      width="180"
                      height="70"
                      rx="4"
                      fill="var(--color-accent-2)"
                    />
                  )}

                  {/* Blast Radius Halo Indicator */}
                  {isInBlast && !isSelected && (
                    <rect
                      x="-4"
                      y="-4"
                      width="188"
                      height="78"
                      rx="4"
                      fill="none"
                      stroke="var(--color-crt-c)"
                      strokeWidth="1.5"
                      strokeDasharray="4 3"
                      opacity="0.8"
                    />
                  )}

                  {/* Node Box */}
                  <rect
                    width="180"
                    height="70"
                    rx="4"
                    fill="var(--color-paper-2)"
                    stroke={isSelected ? 'var(--color-ink)' : style.border}
                    strokeWidth={isSelected ? 2.2 : 1.5}
                  />

                  {/* Left accent bar */}
                  <rect width="5" height="70" rx="1" fill={style.bg} />

                  {/* Type Badge Tag */}
                  <text
                    x="14"
                    y="20"
                    fill={style.bg}
                    fontSize="10"
                    fontFamily="var(--font-body)"
                    fontWeight="700"
                  >
                    {style.label}
                  </text>

                  {/* Label */}
                  <text
                    x="14"
                    y="38"
                    fill="var(--color-ink)"
                    fontSize="12"
                    fontWeight="700"
                    fontFamily="var(--font-body)"
                  >
                    {node.label.length > 22 ? `${node.label.substring(0, 20)}…` : node.label}
                  </text>

                  {/* Subtitle / Metadata */}
                  {node.subtitle && (
                    <text
                      x="14"
                      y="55"
                      fill="var(--color-muted)"
                      fontSize="10"
                      fontFamily="var(--font-body)"
                    >
                      {node.subtitle.length > 25 ? `${node.subtitle.substring(0, 23)}…` : node.subtitle}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>

          {/* Floating Legend on Desktop / Tablet SVG corner */}
          <div className="hidden lg:block absolute bottom-3 left-3 p-3 rounded-card bg-paper-2 border-2 border-rule text-xs space-y-2 z-10 max-w-xs">
            <span className="font-bold text-ink block">
              Causal lineage legend
            </span>
            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-none bg-accent shrink-0" aria-hidden="true" />
                <span className="text-ink-2">Decision</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-none bg-accent-2 shrink-0" aria-hidden="true" />
                <span className="text-ink-2">Evidence</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-none bg-ink-2 shrink-0" aria-hidden="true" />
                <span className="text-ink-2">Assumption</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-none bg-crt-r shrink-0" aria-hidden="true" />
                <span className="text-ink-2">Contradiction</span>
              </div>
            </div>
          </div>
        </div>

        {/* Compact In-Flow Legend for < lg Viewports */}
        <div className="lg:hidden px-3.5 py-2.5 border-t-2 border-rule bg-paper-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
          <span className="font-bold text-muted">Legend:</span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 bg-accent shrink-0" aria-hidden="true" /> Decision
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 bg-accent-2 shrink-0" aria-hidden="true" /> Evidence
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 bg-ink-2 shrink-0" aria-hidden="true" /> Assumption
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 bg-crt-r shrink-0" aria-hidden="true" /> Risk
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-2">
            <span className="h-2.5 w-2.5 bg-crt-c shrink-0" aria-hidden="true" /> Outcome
          </span>
        </div>

        {/* Selected Node Details Inspector (Overlay on lg+, clean stacked panel below canvas on < lg) */}
        {selectedNode && (
          <aside
            key={selectedNode.id}
            aria-label="Selected graph entity details"
            className="arcade-tab-panel border-t-2 border-rule lg:border-2 lg:border-ink lg:rounded-card bg-paper-2 lg:shadow-[var(--shadow-card)] lg:absolute lg:top-3 lg:right-3 lg:w-80 lg:max-h-[92%] p-4 text-xs space-y-3.5 z-10 overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-2 pb-2.5 border-b border-rule">
              <div className="min-w-0">
                <span className="text-xs text-accent font-bold block capitalize">
                  {selectedNode.type} node
                </span>
                <h2 className="text-sm font-black text-ink tracking-[-0.02em] mt-0.5 leading-snug">
                  {selectedNode.label}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedNode(null)}
                aria-label="Close node details"
                className="arcade-motion-icon-btn min-h-[32px] min-w-[32px] flex items-center justify-center rounded-none border border-rule bg-paper text-ink-2 hover:text-ink hover:border-accent-2 focus-visible:outline-2 focus-visible:outline-focus shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {selectedNode.subtitle && (
              <p className="text-xs text-ink-2 bg-paper p-2.5 border-l-2 border-rule leading-relaxed">
                {selectedNode.subtitle}
              </p>
            )}

            {/* Blast Radius Impact Metric */}
            <div className="p-2.5 bg-paper border-l-2 border-accent space-y-1">
              <span className="text-xs text-muted font-bold block">
                Blast propagation reach
              </span>
              <div className="flex items-baseline gap-1.5 num">
                <span className="text-lg font-black text-accent">{blastRadiusNodes.size}</span>
                <span className="text-ink-2 text-xs">
                  nodes reachable within {blastDepth} hops
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <span className="text-xs text-muted font-bold block">
                Causal relationships ({selectedNodeEdges.length})
              </span>
              <div className="divide-y divide-rule border border-rule bg-paper max-h-36 overflow-y-auto">
                {selectedNodeEdges.map((edge) => {
                  const isSource = edge.source === selectedNode.id;
                  const otherNodeId = isSource ? edge.target : edge.source;
                  const otherNode = nodes.find((n) => n.id === otherNodeId);

                  return (
                    <div key={edge.id} className="p-2 text-xs truncate">
                      <span className="text-accent mr-1.5 font-bold">
                        {edge.label || edge.type} →
                      </span>
                      <span className="text-ink">{otherNode?.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2.5 pb-1.5 border-t border-rule">
              <Button
                variant="outline"
                size="sm"
                className="w-full min-h-[36px] text-xs"
                disabled={!isRoutableEntity}
                onClick={() => {
                  if (selectedNode.type === 'decision') {
                    router.push('/decisions');
                  } else if (selectedNode.type === 'evidence') {
                    router.push('/evidence');
                  }
                }}
              >
                {selectedNode.type === 'evidence'
                  ? 'Inspect Empirical Evidence Vault'
                  : selectedNode.type === 'decision'
                    ? 'Inspect Decision Docket Folio'
                    : 'Entity detail view in canvas'}
              </Button>
            </div>
          </aside>
        )}
      </div>
    </section>
  );
};
