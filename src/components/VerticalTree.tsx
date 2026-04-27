import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, where, db } from '../firebase';
import { Individual, Tribe, Clan, Branch, Family } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Plus, 
  Minus, 
  User, 
  Search,
  Eye,
  ArrowUpDown,
  ChevronDown
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';

// --- Types ---
type NodeType = 'tribe' | 'clan' | 'branch' | 'family' | 'individual';

interface HierarchyNode {
  id: string;
  name: string;
  type: NodeType;
  data: any;
  children: HierarchyNode[];
  depth: number;
}

// --- Constants & Config ---
const DEPTH_LABELS: Record<number, string> = {
  0: 'القبيلة',
  1: 'العشيرة',
  2: 'الفخذ',
  3: 'العائلة',
  4: 'الجيل 1',
  5: 'الجيل 2',
  6: 'الجيل 3',
  7: 'الجيل 4',
  8: 'الجيل 5',
};

// --- CSS Pattern ---
const IslamicPattern = `url("data:image/svg+xml,%3Csvg width='80' height='80' viewBox='0 0 80 80' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M40 0l10 30 30 10-30 10-10 30-10-30-30-10 30-10z' fill='%23b8860b' fill-opacity='0.05'/%3E%3Ccircle cx='40' cy='40' r='5' fill='%23b8860b' fill-opacity='0.1'/%3E%3C/svg%3E")`;

// --- Card Component ---
const TreeCard = React.memo(({ 
  node, 
  onToggleChildren, 
  onToggleFocus,
  isExpanded,
  isFocused
}: { 
  node: HierarchyNode; 
  onToggleChildren: () => void;
  onToggleFocus: () => void;
  isExpanded: boolean;
  isFocused: boolean;
}) => {
  const isIndividual = node.type === 'individual';
  const indData = isIndividual ? (node.data as Individual) : null;

  if (!isIndividual) {
    // Structural Node Design: Dark Navy Box
    return (
      <div className="relative flex flex-col items-center">
        <motion.div 
          layout
          className={`relative px-10 py-5 rounded-2xl border-2 shadow-2xl transition-all w-72 min-h-[80px] flex items-center justify-center ${isFocused ? 'ring-4 ring-amber-400 bg-[#0f172a] border-amber-500 z-20' : 'bg-[#1a2332] border-[#2d3a4f]'}`}
        >
          {/* Focus Toggle (Top) */}
          <button 
            onClick={onToggleFocus}
            className={`absolute -top-3 left-1/2 -translate-x-1/2 w-7 h-7 flex items-center justify-center rounded-full shadow-lg border transition-all ${isFocused ? 'bg-amber-500 text-white border-amber-600' : 'bg-neutral-800 text-neutral-400 border-neutral-700 hover:bg-neutral-700'}`}
          >
            {isFocused ? <ArrowUpDown size={12} className="rotate-45" /> : <Plus size={12} />}
          </button>

          <h3 className="text-center font-black text-white leading-tight text-lg font-amiri tracking-wider">
            {node.name}
          </h3>

          {/* Expansion Toggle (Bottom) */}
          <button 
            onClick={onToggleChildren}
            className={`absolute -bottom-3 left-1/2 -translate-x-1/2 w-8 h-8 flex items-center justify-center rounded-full shadow-xl border transition-all ${isExpanded ? 'bg-neutral-800 text-neutral-400 border-neutral-700' : 'bg-amber-600 text-white border-amber-700 hover:bg-amber-500'}`}
          >
            {isExpanded ? <Minus size={14} /> : <Plus size={14} />}
          </button>
        </motion.div>
        {isExpanded && node.children.length > 0 && <div className="w-px h-16 bg-[#b8860b]/30" />}
      </div>
    );
  }

  // Individual Node Design: Circle Avatar + Blue Tag
  return (
    <div className="relative flex flex-col items-center">
      <motion.div layout className="relative flex flex-col items-center">
        {/* Circle Avatar */}
        <div className={`relative w-24 h-24 rounded-full border-4 shadow-xl mb-2 overflow-hidden flex items-center justify-center bg-white ${indData?.gender === 'female' ? 'border-rose-400' : 'border-indigo-400'}`}>
          {indData?.photo ? (
            <img src={indData.photo} alt={node.name} className="w-full h-full object-cover" />
          ) : (
            <div className="flex flex-col items-center justify-center opacity-40">
              <User size={32} />
            </div>
          )}
          
          {/* Focus Toggle (Top corner of circle) */}
          <button 
            onClick={onToggleFocus}
            className={`absolute top-0 right-0 w-6 h-6 flex items-center justify-center rounded-full shadow-lg border text-white ${isFocused ? 'bg-amber-500 border-amber-600' : 'bg-neutral-800 border-neutral-700'}`}
          >
            <ArrowUpDown size={10} />
          </button>
        </div>

        {/* Name Tag (Blue/Purple) */}
        <div className={`px-6 py-2 rounded-xl shadow-lg border-b-4 border-indigo-800/20 flex flex-col items-center min-w-[120px] ${indData?.gender === 'female' ? 'bg-rose-500 text-white' : 'bg-[#5c67f2] text-white'}`}>
          <span className="text-xs font-black font-amiri whitespace-nowrap">{node.name}</span>
          {indData?.profession && <span className="text-[8px] opacity-70 font-bold">{indData.profession}</span>}
        </div>

        {/* Expansion Toggle (Small button below name) */}
        <button 
          onClick={onToggleChildren}
          className={`absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 flex items-center justify-center rounded-full shadow-md border text-white transition-all bg-[#2d3a4f] hover:bg-neutral-700 border-[#b8860b]/30`}
        >
          {isExpanded ? <Minus size={10} /> : <Plus size={10} />}
        </button>
      </motion.div>
      {isExpanded && node.children.length > 0 && <div className="w-px h-16 bg-[#b8860b]/30" />}
    </div>
  );
});

interface RecursiveNodeProps {
  key?: string | number;
  node: HierarchyNode;
  expandedMap: Record<string, boolean>;
  focusedNodeId: string | null;
  onToggleChildren: (id: string) => void;
  onToggleFocus: (id: string) => void;
}

// --- Recursive Node ---
const RecursiveNode = ({ node, expandedMap, focusedNodeId, onToggleChildren, onToggleFocus }: RecursiveNodeProps) => {
  const isExpanded = expandedMap[node.id];
  
  return (
    <div className="flex flex-col items-center">
      <TreeCard 
        node={node} 
        onToggleChildren={() => onToggleChildren(node.id)}
        onToggleFocus={() => onToggleFocus(node.id)}
        isExpanded={isExpanded}
        isFocused={focusedNodeId === node.id}
      />

      {isExpanded && node.children.length > 0 && (
        <div className="flex justify-center gap-16 pt-16 relative">
          {/* Horizontal Connector Line for siblings */}
          {node.children.length > 1 && (
            <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[2px] bg-[#b8860b]/20" 
                 style={{ width: `calc(100% - ${node.type === 'individual' ? 120 : 288}px)` }} />
          )}
          
          {node.children.map((child: any) => (
            <div key={child.id} className="relative">
              {/* Vertical link segment */}
              <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-[2px] h-16 bg-[#b8860b]/20" />
              
              <RecursiveNode 
                node={child} 
                expandedMap={expandedMap}
                focusedNodeId={focusedNodeId}
                onToggleChildren={onToggleChildren}
                onToggleFocus={onToggleFocus}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// --- Main Page ---
export default function VerticalTree() {
  const [data, setData] = useState<any>({ tribes: [], clans: [], branches: [], families: [], individuals: [] });
  const [expandedMap, setExpandedMap] = useState<any>({});
  const [focusedNodeId, setFocusedNodeId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [loading, setLoading] = useState(true);

  const [searchParams] = useSearchParams();

  useEffect(() => {
    const tribeId = searchParams.get('tribeId');
    const clanId = searchParams.get('clanId');
    const branchId = searchParams.get('branchId');
    const familyId = searchParams.get('familyId');
    const individualId = searchParams.get('individualId');

    const targetId = individualId || familyId || branchId || clanId || tribeId;
    if (targetId) {
      setFocusedNodeId(targetId);
    }
  }, [searchParams]);

  useEffect(() => {
    const unsubscribes = ['tribes', 'clans', 'branches', 'families', 'individuals'].map(col => {
      return onSnapshot(collection(db, col), (snapshot) => {
        const docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setData((prev: any) => ({ ...prev, [col]: docs }));
      });
    });
    setTimeout(() => setLoading(false), 2000);
    return () => unsubscribes.forEach(u => u());
  }, []);

  const hierarchy = useMemo(() => {
    const nodeMap = new Map<string, HierarchyNode>();
    const roots: HierarchyNode[] = data.tribes.map((t: any) => {
      const n = { id: t.id, name: t.name, type: 'tribe' as NodeType, data: t, children: [], depth: 0 };
      nodeMap.set(n.id, n); return n;
    });

    data.clans.forEach((c: any) => {
      const n = { id: c.id, name: c.name, type: 'clan' as NodeType, data: c, children: [], depth: 1 };
      nodeMap.set(n.id, n); (nodeMap.get(c.tribeId))?.children.push(n);
    });

    data.branches.forEach((b: any) => {
      const n = { id: b.id, name: b.name, type: 'branch' as NodeType, data: b, children: [], depth: 2 };
      nodeMap.set(n.id, n); (nodeMap.get(b.clanId))?.children.push(n);
    });

    data.families.forEach((f: any) => {
      const n = { id: f.id, name: f.name, type: 'family' as NodeType, data: f, children: [], depth: 3 };
      nodeMap.set(n.id, n); (nodeMap.get(f.branchId))?.children.push(n);
    });

    const indMap = new Map<string, HierarchyNode>();
    data.individuals.forEach((ind: any) => {
      const n = { id: ind.id, name: ind.fullName, type: 'individual' as NodeType, data: ind, children: [], depth: 4 };
      indMap.set(n.id, n); nodeMap.set(n.id, n);
    });

    data.individuals.forEach((ind: any) => {
      const n = indMap.get(ind.id)!;
      if (ind.fatherId && indMap.has(ind.fatherId)) {
        const fatherNode = indMap.get(ind.fatherId)!;
        n.depth = fatherNode.depth + 1;
        fatherNode.children.push(n);
      } else if (ind.familyId && nodeMap.has(ind.familyId)) {
        nodeMap.get(ind.familyId)!.children.push(n);
      }
    });

    return { roots, nodeMap };
  }, [data]);

  const onToggleChildren = useCallback((id: string) => setExpandedMap((p: any) => ({ ...p, [id]: !p[id] })), []);
  const onToggleFocus = useCallback((id: string) => setFocusedNodeId(p => p === id ? null : id), []);

  const rootsToRender = useMemo(() => {
    if (focusedNodeId) return [hierarchy.nodeMap.get(focusedNodeId)!];
    return hierarchy.roots;
  }, [hierarchy, focusedNodeId]);

  if (loading) return (
    <div className="flex flex-col items-center justify-center h-screen bg-[#fdfbf7]" style={{backgroundImage: IslamicPattern}}>
      <div className="w-16 h-16 border-4 border-[#b8860b] border-t-transparent rounded-full animate-spin" />
    </div>
  );

  return (
    <div className="relative min-h-screen bg-[#fdfbf7] flex flex-col font-amiri overflow-hidden" dir="rtl">
      {/* Background Pattern Overlay */}
      <div className="fixed inset-0 pointer-events-none opacity-40 z-0" style={{backgroundImage: IslamicPattern}} />

      {/* Golden Side Borders */}
      <div className="fixed top-0 bottom-0 left-0 w-8 z-40 bg-gradient-to-r from-[#b8860b] via-[#8b5e34] to-transparent opacity-60 shadow-inner" />
      <div className="fixed top-0 bottom-0 right-0 w-8 z-40 bg-gradient-to-l from-[#b8860b] via-[#8b5e34] to-transparent opacity-60 shadow-inner" />

      {/* Header */}
      <div className="relative z-50 p-8 flex flex-col items-center gap-2">
        <h1 className="text-3xl font-black text-[#1a2332] tracking-widest drop-shadow-sm">شجرة قبيلة البوسرايا</h1>
        <p className="text-xs text-[#b8860b] font-bold opacity-80">تم التحديث بتاريخ: ٢٠٢٤/٤/٨</p>
        
        <div className="mt-8 flex items-center gap-4">
           <div className="relative">
             <Search size={16} className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400" />
             <input 
               type="text" 
               placeholder="ابحث..." 
               value={searchTerm}
               onChange={(e) => setSearchTerm(e.target.value)}
               className="pr-12 pl-6 py-2.5 bg-white/90 border border-[#b8860b]/20 rounded-2xl text-sm outline-none focus:ring-2 focus:ring-[#b8860b] w-72 shadow-lg"
             />
           </div>
           {focusedNodeId && (
             <button onClick={() => setFocusedNodeId(null)} className="px-6 py-2.5 bg-[#b8860b] text-white rounded-2xl text-sm font-black shadow-xl">رجوع للكل</button>
           )}
        </div>
      </div>

      {/* Main Tree Canvas */}
      <div className="relative flex-1 overflow-auto pb-64 px-20">
        <div className="relative min-w-max flex justify-center py-20">
          
          {/* Side Labels */}
          <div className="absolute left-10 top-20 flex flex-col gap-[350px] opacity-20 pointer-events-none">
            {Object.values(DEPTH_LABELS).map((txt, i) => (
              <span key={i} className="text-sm font-black text-[#1a2332] whitespace-nowrap rotate-90">{txt}</span>
            ))}
          </div>
          <div className="absolute right-10 top-20 flex flex-col gap-[350px] opacity-20 pointer-events-none">
            {Object.values(DEPTH_LABELS).map((txt, i) => (
              <span key={i} className="text-sm font-black text-[#1a2332] whitespace-nowrap -rotate-90">{txt}</span>
            ))}
          </div>

          <div className="flex flex-col items-center gap-32 relative z-10">
            {rootsToRender.map(node => (
              <RecursiveNode 
                key={node.id} 
                node={node} 
                expandedMap={expandedMap} 
                focusedNodeId={focusedNodeId}
                onToggleChildren={onToggleChildren}
                onToggleFocus={onToggleFocus}
              />
            ))}
          </div>
        </div>
      </div>

      {/* Legend / Tip */}
      <div className="fixed bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-10 bg-[#1a2332] text-white px-10 py-4 rounded-full shadow-2xl z-50 border border-[#b8860b]/30">
        <div className="flex items-center gap-2 text-xs">
          <div className="w-4 h-4 rounded-full bg-amber-500" />
          <span className="opacity-80">الزر العلوي: تركيز / تفصيل</span>
        </div>
        <div className="w-px h-4 bg-white/20" />
        <div className="flex items-center gap-2 text-xs">
          <div className="w-4 h-4 rounded-full bg-blue-500" />
          <span className="opacity-80">الزر السفلي: عرض الأبناء</span>
        </div>
      </div>
    </div>
  );
}
