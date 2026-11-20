'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  Search,
  X,
  Network,
  ShieldAlert,
  ArrowRight,
  Layers,
  Activity,
  Sliders,
} from 'lucide-react';
import { DEMO_GRAPH_DATA } from '@/data/mockData';
import { GraphNode, GraphEdge, NodeType } from '@/types';
import { Button } from '@/components/common/Button';
import { Badge } from '@/components/common/Badge';
import { fetchProjects, fetchProjectGraph } from '@/services/api';

export const GraphCanvas: React.FC = () => {
  const router = useRouter();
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
  const [isLiveGraph, setIsLiveGraph] = useState(false);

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
        return { bg: '#F59E0B', border: '#D97706', text: '#0D0F14', label: 'Decision' };
      case 'evidence':
        return { bg: '#10B981', border: '#059669', text: '#0D0F14', label: 'Evidence' };
      case 'assumption':
        return { bg: '#FBBF24', border: '#B45309', text: '#0D0F14', label: 'Assumption' };
      case 'risk':
        return { bg: '#F43F5E', border: '#BE123C', text: '#FFFFFF', label: 'Risk' };
      case 'outcome':
        return { bg: '#3B82F6', border: '#2563EB', text: '#FFFFFF', label: 'Outcome' };
      case 'alternative':
        return { bg: '#64748B', border: '#475569', text: '#FFFFFF', label: 'Alternative' };
      default:
        return { bg: '#1F2636', border: '#262F3E', text: '#F8FAFC', label: 'Node' };
    }
  };

  const getEdgeColor = (type?: string) => {
    switch (type) {
      case 'supports':
        return '#10B981'; // Phosphor Emerald
      case 'contradicts':
        return '#F43F5E'; // Inquest Crimson
      case 'depends_on':
        return '#3B82F6'; // Causal Blueprint
      case 'leads_to':
        return '#F59E0B'; // Archival Ochre
      default:
        return '#475569';
    }
  };

  const selectedNodeEdges = selectedNode
    ? edges.filter((e) => e.source === selectedNode.id || e.target === selectedNode.id)
    : [];

  return (
    <div className="relative w-full h-[700px] rounded-[4px] border border-[#262F3E] bg-[#0A0D13] overflow-hidden flex flex-col select-none font-mono">
      {/* Top Toolbar */}
      <div className="h-12 px-3 sm:px-4 border-b border-[#262F3E] bg-[#11151D] flex items-center justify-between gap-3 z-10 text-xs">
        {/* Search */}
        <div className="flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] w-48 sm:w-64">
          <Search className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter lineage nodes..."
            className="w-full bg-transparent text-xs text-slate-200 placeholder-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-white">
              <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Filter Badges */}
        <div className="hidden lg:flex items-center gap-1 overflow-x-auto text-[10px]">
          {['all', 'decision', 'evidence', 'assumption', 'risk', 'outcome'].map((type) => (
            <button
              key={type}
              onClick={() => setActiveFilter(type)}
              className={`px-2 py-0.5 rounded-[2px] uppercase tracking-wider transition-colors ${
                activeFilter === type
                  ? 'bg-amber-950/60 text-amber-300 border border-amber-800/80 font-bold'
                  : 'bg-[#161B26] text-slate-400 hover:text-slate-200 border border-[#262F3E]'
              }`}
            >
              {type}
            </button>
          ))}
        </div>

        {/* Blast Radius Slider & Zoom Controls */}
        <div className="flex items-center gap-3">
          {/* Blast Radius Depth Slider */}
          <div className="hidden sm:flex items-center gap-2 px-2.5 py-1 rounded-[2px] bg-[#161B26] border border-[#262F3E] text-[11px]">
            <Sliders className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="text-slate-400">Blast Depth:</span>
            <input
              type="range"
              min={1}
              max={6}
              value={blastDepth}
              onChange={(e) => setBlastDepth(Number(e.target.value))}
              className="w-16 h-1 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-400"
              title="Downstream Propagation Depth"
            />
            <span className="text-amber-400 font-bold text-xs">{blastDepth} hops</span>
          </div>

          {/* Zoom Controls */}
          <div className="flex items-center gap-1 bg-[#161B26] p-0.5 rounded-[2px] border border-[#262F3E]">
            <button
              onClick={handleZoomIn}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1F2636] transition-colors"
              title="Zoom In"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <span className="text-[10px] text-slate-400 px-1">{Math.round(zoom * 100)}%</span>
            <button
              onClick={handleZoomOut}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1F2636] transition-colors"
              title="Zoom Out"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={handleResetZoom}
              className="p-1 rounded text-slate-400 hover:text-white hover:bg-[#1F2636] transition-colors"
              title="Reset View"
            >
              <Maximize2 className="h-3.5 w-3.5" />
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
          {/* Technical Blueprint Coordinate Grid */}
          <defs>
            <pattern id="forensicGrid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#161B26" strokeWidth="0.8" />
              <circle cx="0" cy="0" r="1" fill="#262F3E" />
            </pattern>
            {/* Arrowhead marker for causal vectors */}
            <marker
              id="vectorArrow"
              viewBox="0 0 10 10"
              refX="18"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#3B82F6" />
            </marker>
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

            const strokeColor = isConnectedToSelected || isInBlastRadius
              ? getEdgeColor(edge.type)
              : '#1F2636';

            return (
              <g key={edge.id} className="transition-all duration-150">
                <line
                  x1={sourceNode.x + 90}
                  y1={sourceNode.y + 35}
                  x2={targetNode.x + 90}
                  y2={targetNode.y + 35}
                  stroke={strokeColor}
                  strokeWidth={isConnectedToSelected ? 2.5 : isInBlastRadius ? 2 : 1}
                  strokeDasharray={edge.type === 'contradicts' ? '4 3' : 'none'}
                />
                {edge.label && (
                  <text
                    x={(sourceNode.x + targetNode.x) / 2 + 90}
                    y={(sourceNode.y + targetNode.y) / 2 + 28}
                    fill={isConnectedToSelected ? strokeColor : '#475569'}
                    fontSize="9"
                    fontFamily="monospace"
                    textAnchor="middle"
                    className="font-bold uppercase tracking-wider"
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
                transform={`translate(${node.x}, ${node.y})`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedNode(node);
                }}
                className="cursor-pointer group"
              >
                {/* Blast Radius Halo Indicator */}
                {isInBlast && (
                  <rect
                    x="-4"
                    y="-4"
                    width="188"
                    height="78"
                    rx="4"
                    fill="none"
                    stroke={isSelected ? '#F59E0B' : '#3B82F6'}
                    strokeWidth="1.5"
                    strokeDasharray={isSelected ? 'none' : '3 3'}
                    opacity={isSelected ? 1 : 0.6}
                  />
                )}

                {/* Node Box */}
                <rect
                  width="180"
                  height="70"
                  rx="3"
                  fill="#131720"
                  stroke={isSelected ? '#F59E0B' : style.border}
                  strokeWidth={isSelected ? 2 : 1}
                  className="transition-colors"
                />

                {/* Left accent bar */}
                <rect width="4" height="70" rx="1" fill={style.bg} />

                {/* Type Badge Tag */}
                <text
                  x="14"
                  y="20"
                  fill={style.bg}
                  fontSize="8.5"
                  fontFamily="monospace"
                  fontWeight="bold"
                  letterSpacing="1"
                >
                  [{style.label.toUpperCase()}]
                </text>

                {/* Label */}
                <text
                  x="14"
                  y="38"
                  fill="#F8FAFC"
                  fontSize="11"
                  fontWeight="600"
                  fontFamily="sans-serif"
                >
                  {node.label.length > 22 ? `${node.label.substring(0, 20)}...` : node.label}
                </text>

                {/* Subtitle / Metadata */}
                {node.subtitle && (
                  <text x="14" y="54" fill="#94A3B8" fontSize="8.5" fontFamily="monospace">
                    {node.subtitle.length > 25 ? `${node.subtitle.substring(0, 23)}...` : node.subtitle}
                  </text>
                )}
              </g>
            );
          })}
        </svg>

        {/* Legend Overlay */}
        <div className="absolute bottom-3 left-3 p-3 rounded-[3px] bg-[#11151D]/95 border border-[#262F3E] text-[10px] space-y-1.5 z-10 shadow-xl max-w-xs hidden sm:block">
          <span className="font-bold text-slate-400 uppercase tracking-wider block">
            Causal Lineage Vector Legend
          </span>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1">
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-[#F59E0B]" />
              <span className="text-slate-300">Decision Record</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-[#10B981]" />
              <span className="text-slate-300">Empirical Proof</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-[#FBBF24]" />
              <span className="text-slate-300">Active Axiom</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="h-2 w-2 rounded-[2px] bg-[#F43F5E]" />
              <span className="text-slate-300">Fault / Contradiction</span>
            </div>
          </div>
        </div>

        {/* Selected Node Details Drawer */}
        {selectedNode && (
          <div className="absolute top-3 right-3 w-80 max-h-[92%] rounded-[4px] bg-[#131720]/95 border border-[#262F3E] shadow-2xl p-3.5 text-xs space-y-3 z-10 overflow-y-auto backdrop-blur">
            <div className="flex items-start justify-between pb-2 border-b border-[#262F3E]">
              <div>
                <span className="text-[10px] uppercase text-amber-400 font-bold tracking-wider">
                  [{selectedNode.type.toUpperCase()}] SPECIMEN
                </span>
                <h4 className="text-xs font-bold text-slate-100 font-sans mt-0.5">{selectedNode.label}</h4>
              </div>
              <button
                onClick={() => setSelectedNode(null)}
                className="p-1 text-slate-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {selectedNode.subtitle && (
              <p className="text-[11px] text-slate-300 bg-[#161B26] p-2.5 rounded-[2px] border border-[#262F3E] leading-relaxed">
                {selectedNode.subtitle}
              </p>
            )}

            {/* Blast Radius Impact Metric */}
            <div className="p-2.5 rounded-[2px] bg-[#161B26] border border-[#262F3E] space-y-1">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">
                Blast Propagation Reach
              </span>
              <div className="flex items-baseline gap-1.5">
                <span className="text-base font-bold text-amber-400">{blastRadiusNodes.size}</span>
                <span className="text-slate-400 text-[10px]">nodes reachable within {blastDepth} hops</span>
              </div>
            </div>

            <div>
              <span className="text-[10px] uppercase text-slate-400 block mb-1 font-bold">
                Causal Relationships ({selectedNodeEdges.length})
              </span>
              <div className="space-y-1 max-h-36 overflow-y-auto">
                {selectedNodeEdges.map((edge) => {
                  const isSource = edge.source === selectedNode.id;
                  const otherNodeId = isSource ? edge.target : edge.source;
                  const otherNode = nodes.find((n) => n.id === otherNodeId);

                  return (
                    <div
                      key={edge.id}
                      className="p-2 rounded-[2px] bg-[#161B26] border border-[#262F3E] flex items-center justify-between text-[10px]"
                    >
                      <div className="truncate">
                        <span className="text-amber-400 mr-1 font-bold">
                          {edge.label || edge.type} &rarr;
                        </span>
                        <span className="text-slate-200">{otherNode?.label}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-2 border-t border-[#262F3E]">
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
                Inspect Primary Dossier &rarr;
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
