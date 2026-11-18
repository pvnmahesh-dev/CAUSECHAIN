'use client';

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Search,
  X,
} from 'lucide-react';
import { DEMO_GRAPH_DATA } from '@/data/mockData';
import { GraphNode, GraphEdge, NodeType } from '@/types';
import { Button } from '@/components/common/Button';
import { fetchProjects, fetchProjectGraph } from '@/services/api';

export const GraphCanvas: React.FC = () => {
  const router = useRouter();
  const [nodes, setNodes] = useState<GraphNode[]>(DEMO_GRAPH_DATA.nodes);
  const [edges, setEdges] = useState<GraphEdge[]>(DEMO_GRAPH_DATA.edges);
  const [selectedNode, setSelectedNode] = useState<GraphNode | null>(nodes[0]);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<string>('all');
  const [isDragging, setIsDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [isLoading, setIsLoading] = useState(false);
  const [isLiveGraph, setIsLiveGraph] = useState(false);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let isMounted = true;
    async function loadGraph() {
      try {
        setIsLoading(true);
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
      } finally {
        if (isMounted) setIsLoading(false);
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
    if (e.target === containerRef.current || (e.target as HTMLElement).tagName === 'svg') {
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
        return { bg: '#8B5CF6', border: '#A78BFA', text: '#FFFFFF', label: 'Decision' };
      case 'evidence':
        return { bg: '#22D3EE', border: '#67E8F9', text: '#080B16', label: 'Evidence' };
      case 'assumption':
        return { bg: '#F59E0B', border: '#FBBF24', text: '#080B16', label: 'Assumption' };
      case 'risk':
        return { bg: '#EF4444', border: '#F87171', text: '#FFFFFF', label: 'Risk' };
      case 'outcome':
        return { bg: '#22C55E', border: '#4ADE80', text: '#FFFFFF', label: 'Outcome' };
      case 'alternative':
        return { bg: '#64748B', border: '#94A3B8', text: '#FFFFFF', label: 'Alternative' };
      default:
        return { bg: '#172036', border: '#273249', text: '#F8FAFC', label: 'Node' };
    }
  };

  const getEdgeColor = (type?: string) => {
    switch (type) {
      case 'supports':
        return '#22D3EE';
      case 'contradicts':
        return '#EF4444';
      case 'depends_on':
        return '#F59E0B';
      case 'leads_to':
        return '#22C55E';
      default:
        return '#64748B';
    }
  };

  const selectedNodeEdges = selectedNode
    ? edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  return (
    <div className="relative w-full h-[680px] rounded-2xl border border-[#273249] bg-[#0A0E1C] overflow-hidden flex flex-col select-none">
      {/* Top Toolbar */}
      <div className="h-14 px-4 border-b border-[#273249] bg-[#0D1222]/90 backdrop-blur flex items-center justify-between gap-3 z-10">
        {/* Search */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#11182A] border border-[#273249] w-52 sm:w-72">
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search graph nodes..."
            className="w-full bg-transparent text-xs text-slate-200 placeholder-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-white">
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Filter Badges */}
        <div className="hidden md:flex items-center gap-1.5 overflow-x-auto text-[11px] font-mono">
          {['all', 'decision', 'evidence', 'assumption', 'risk', 'outcome', 'alternative'].map(
            (type) => (
              <button
                key={type}
                onClick={() => setActiveFilter(type)}
                className={`px-2.5 py-1 rounded-lg uppercase tracking-wider transition-colors ${
                  activeFilter === type
                    ? 'bg-cyan-950 text-cyan-300 border border-cyan-800/80 font-bold'
                    : 'bg-[#11182A] text-slate-400 hover:text-slate-200 border border-[#273249]'
                }`}
              >
                {type}
              </button>
            )
          )}
        </div>

        {/* Zoom Controls & Status */}
        <div className="flex items-center gap-2">
          {isLiveGraph ? (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono bg-emerald-950/60 border border-emerald-800/60 text-emerald-400">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> Live Graph
            </span>
          ) : (
            <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[10px] font-mono bg-amber-950/60 border border-amber-800/60 text-amber-400">
              Sample Graph
            </span>
          )}

          <div className="flex items-center gap-1 bg-[#11182A] p-1 rounded-xl border border-[#273249]">
            <button
              onClick={handleZoomIn}
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
            <span className="font-mono text-[10px] text-slate-400 px-1">{Math.round(zoom * 100)}%</span>
            <button
              onClick={handleZoomOut}
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1.5 rounded text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
              title="Reset View"
            >
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* SVG Canvas Area */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        className="flex-1 relative cursor-grab active:cursor-grabbing overflow-hidden"
      >
        <svg
          className="w-full h-full"
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: 'top left',
            transition: isDragging ? 'none' : 'transform 0.1s ease-out',
          }}
        >
          {/* Background Grid Pattern */}
          <defs>
            <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#172036" strokeWidth="0.8" />
            </pattern>
            {/* Arrow marker for edges */}
            <marker
              id="arrow"
              viewBox="0 0 10 10"
              refX="18"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#64748B" />
            </marker>
          </defs>
          <rect width="1000%" height="1000%" fill="url(#grid)" />

          {/* Render Edges */}
          {edges.map((edge) => {
            const sourceNode = nodes.find((n) => n.id === edge.source);
            const targetNode = nodes.find((n) => n.id === edge.target);
            if (!sourceNode || !targetNode) return null;

            const isHighlighted =
              selectedNode &&
              (selectedNode.id === sourceNode.id || selectedNode.id === targetNode.id);

            const strokeColor = isHighlighted ? getEdgeColor(edge.type) : '#273249';

            return (
              <g key={edge.id} className="transition-all duration-200">
                <line
                  x1={sourceNode.x + 90}
                  y1={sourceNode.y + 35}
                  x2={targetNode.x + 90}
                  y2={targetNode.y + 35}
                  stroke={strokeColor}
                  strokeWidth={isHighlighted ? 2.5 : 1.5}
                  strokeDasharray={edge.type === 'contradicts' ? '4 4' : 'none'}
                />
                {edge.label && (
                  <text
                    x={(sourceNode.x + targetNode.x) / 2 + 90}
                    y={(sourceNode.y + targetNode.y) / 2 + 30}
                    fill={isHighlighted ? strokeColor : '#64748B'}
                    fontSize="9"
                    fontFamily="monospace"
                    textAnchor="middle"
                    className="font-bold"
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
            const style = getNodeColor(node.type);

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(node);
                }}
                className="cursor-pointer group"
              >
                {/* Node Box */}
                <rect
                  width="180"
                  height="70"
                  rx="12"
                  fill="#11182A"
                  stroke={isSelected ? '#22D3EE' : style.border}
                  strokeWidth={isSelected ? 3 : 1.5}
                  filter={isSelected ? 'drop-shadow(0 0 10px rgba(34, 211, 238, 0.4))' : 'none'}
                  className="transition-all duration-150"
                />

                {/* Left accent bar */}
                <rect width="6" height="70" rx="3" fill={style.bg} />

                {/* Type Badge */}
                <text
                  x="16"
                  y="22"
                  fill={style.bg}
                  fontSize="9"
                  fontFamily="monospace"
                  fontWeight="bold"
                  letterSpacing="1"
                >
                  {style.label.toUpperCase()}
                </text>

                {/* Label */}
                <text
                  x="16"
                  y="42"
                  fill="#F8FAFC"
                  fontSize="11"
                  fontWeight="600"
                  className="truncate"
                >
                  {node.label.length > 22 ? `${node.label.substring(0, 20)}...` : node.label}
                </text>

                {/* Subtitle */}
                {node.subtitle && (
                  <text x="16" y="58" fill="#94A3B8" fontSize="9">
                    {node.subtitle.length > 26 ? `${node.subtitle.substring(0, 24)}...` : node.subtitle}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Graph Legend Overlay */}
        <div className="absolute bottom-4 left-4 p-3 rounded-xl bg-[#0D1222]/90 border border-[#273249] backdrop-blur text-xs space-y-2 z-10 shadow-xl max-w-xs hidden sm:block">
          <span className="font-mono text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
            Archaeology Relationship Legend
          </span>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#8B5CF6]" />
              <span className="text-slate-300">Decision Node</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#22D3EE]" />
              <span className="text-slate-300">Empirical Evidence</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#F59E0B]" />
              <span className="text-slate-300">Active Assumption</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#EF4444]" />
              <span className="text-slate-300">Contradiction / Risk</span>
            </div>
          </div>
        </div>

        {/* Selected Node Details Drawer / Side Panel */}
        {selectedNode && (
          <div className="absolute top-4 right-4 w-80 max-h-[90%] rounded-2xl bg-[#0D1222]/95 border border-[#273249] shadow-2xl p-4 text-xs space-y-3 z-10 overflow-y-auto backdrop-blur">
            <div className="flex items-start justify-between pb-2 border-b border-[#273249]">
              <div>
                <span className="font-mono text-[10px] uppercase text-cyan-400 font-bold">
                  {selectedNode.type}
                </span>
                <h4 className="text-sm font-bold text-slate-100 mt-0.5">{selectedNode.label}</h4>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedNode.subtitle && (
              <p className="text-xs text-slate-300 bg-[#11182A] p-2.5 rounded-lg border border-[#273249]">
                {selectedNode.subtitle}
              </p>
            )}

            <div>
              <span className="font-mono text-[10px] uppercase text-slate-400 block mb-1.5 font-bold">
                Connected Relationships ({selectedNodeEdges.length})
              </span>
              <div className="space-y-1.5">
                {selectedNodeEdges.map((edge) => {
                  const isSource = edge.source === selectedNode.id;
                  const otherNodeId = isSource ? edge.target : edge.source;
                  const otherNode = nodes.find((n) => n.id === otherNodeId);

                  return (
                    <div
                      key={edge.id}
                      className="p-2 rounded-lg bg-[#11182A] border border-[#273249] flex items-center justify-between text-[11px]"
                    >
                      <div className="truncate">
                        <span className="font-mono text-cyan-400 mr-1.5 uppercase text-[9px] font-bold">
                          {edge.label || edge.type}
                        </span>
                        <span className="text-slate-200">{otherNode?.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#273249]">
              <Button
                variant="outline"
                size="sm"
                className="w-full text-xs"
                onClick={() => {
                  if (selectedNode.type === 'decision') {
                    router.push('/decisions');
                  } else if (selectedNode.type === 'evidence') {
                    router.push('/evidence');
                  }
                }}
              >
                Inspect Full Document Records
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
