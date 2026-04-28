import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, where, db, auth, doc, updateDoc, getDoc, handleFirestoreError, OperationType, onAuthStateChanged } from '../firebase';
import { Individual, FamilyTreeModel, UserProfile } from '../types';
import { Search, ZoomIn, ZoomOut, Maximize2, TreePine, Filter, X, User, Briefcase, GraduationCap, Users, Plus, Minus, Download, FileImage, FileText, ArrowUpDown, ChevronDown, UserPlus, Home, LayoutDashboard } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import Tippy from '@tippyjs/react';
import 'tippy.js/dist/tippy.css';
import 'tippy.js/animations/shift-away.css';
import { jsPDF } from 'jspdf';

// --- Vertical Tree Types ---
type VNodeType = 'tribe' | 'clan' | 'branch' | 'family' | 'individual';

interface VHierarchyNode {
  id: string;
  name: string;
  type: VNodeType;
  data: any;
  children: VHierarchyNode[];
  depth: number;
}

const VT_IslamicPattern = `url("data:image/svg+xml,%3Csvg width='160' height='160' viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='160' height='160' fill='%23fdf6e3'/%3E%3Cpolygon points='80,25 89,59 119,41 101,71 135,80 101,89 119,119 89,101 80,135 71,101 41,119 59,89 25,80 59,71 41,41 71,59' fill='%23b8860b' fill-opacity='0.07' stroke='%23b8860b' stroke-width='1.6' opacity='0.45'/%3E%3Cpolygon points='89,59 101,71 101,89 89,101 71,101 59,89 59,71 71,59' fill='%23b8860b' fill-opacity='0.05' stroke='%23b8860b' stroke-width='1' opacity='0.35'/%3E%3Cline x1='80' y1='0' x2='80' y2='25' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='80' y1='135' x2='80' y2='160' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='0' y1='80' x2='25' y2='80' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='135' y1='80' x2='160' y2='80' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='0' y1='0' x2='41' y2='41' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='160' y1='0' x2='119' y2='41' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='160' y1='160' x2='119' y2='119' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='0' y1='160' x2='41' y2='119' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Ccircle cx='80' cy='80' r='6' fill='%23b8860b' fill-opacity='0.3'/%3E%3Ccircle cx='80' cy='80' r='12' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.22'/%3E%3Ccircle cx='0' cy='0' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='160' cy='0' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='160' cy='160' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='0' cy='160' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Cpolygon points='0,0 8,20 20,8' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='160,0 152,20 140,8' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='160,160 152,140 140,152' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='0,160 8,140 20,152' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3C/svg%3E")`;

const HIER_TYPE_LABEL: Record<string, string> = { tribe: 'قبيلة', clan: 'عشيرة', branch: 'فخذ', family: 'أسرة' };
const HIER_TYPE_COLOR: Record<string, string> = {
  tribe:  'linear-gradient(135deg,#1a1400 0%,#2d2000 60%,#1a1400 100%)',
  clan:   'linear-gradient(135deg,#0e1a2b 0%,#162238 60%,#0e1a2b 100%)',
  branch: 'linear-gradient(135deg,#0d1f13 0%,#152b1c 60%,#0d1f13 100%)',
  family: 'linear-gradient(135deg,#1a0e1a 0%,#2a1530 60%,#1a0e1a 100%)',
};
const HIER_ACCENT: Record<string, string> = {
  tribe: '#f59e0b', clan: '#60a5fa', branch: '#34d399', family: '#c084fc',
};

const VTreeCard = React.memo(({
  node,
  onToggleChildren,
  onToggleFocus,
  onSelect,
  onAdd,
  isExpanded,
  isFocused,
}: {
  node: VHierarchyNode;
  onToggleChildren: () => void;
  onToggleFocus: () => void;
  onSelect: (node: VHierarchyNode) => void;
  onAdd: (node: VHierarchyNode) => void;
  isExpanded: boolean;
  isFocused: boolean;
}) => {
  const isIndividual = node.type === 'individual';
  const indData      = isIndividual ? node.data : null;

  /* ── Hierarchy node (tribe / clan / branch / family) ───────────────── */
  if (!isIndividual) {
    const accent = HIER_ACCENT[node.type] ?? '#f59e0b';
    const bg     = HIER_TYPE_COLOR[node.type] ?? HIER_TYPE_COLOR.tribe;
    const label  = HIER_TYPE_LABEL[node.type] ?? '';
    const count  = node.children.length;

    return (
      <div className="relative flex flex-col items-center">
        <motion.div
          layout
          whileHover={{ y: -3, transition: { duration: 0.18 } }}
          className="relative rounded-3xl overflow-hidden w-64 cursor-pointer select-none node-box"
          style={{
            background: bg,
            border: isFocused ? `2px solid ${accent}` : '1px solid rgba(255,255,255,0.08)',
            boxShadow: isFocused
              ? `0 0 0 4px ${accent}55, 0 24px 48px rgba(0,0,0,0.55)`
              : '0 16px 40px rgba(0,0,0,0.45)',
          }}
          onClick={() => onSelect(node)}
        >
          {/* Top accent stripe */}
          <div style={{ height: 4, background: `linear-gradient(90deg, transparent, ${accent}, transparent)` }} />

          {/* Faint radial glow behind name */}
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            background: `radial-gradient(ellipse at 50% 60%, ${accent}18 0%, transparent 70%)`,
          }} />

          {/* Action buttons */}
          <div className="absolute top-3 left-3 flex gap-1.5 z-10">
            <button
              onClick={e => { e.stopPropagation(); onToggleFocus(); }}
              title="تركيز"
              className="w-6 h-6 rounded-full flex items-center justify-center transition-all"
              style={{
                background: isFocused ? accent : 'rgba(255,255,255,0.12)',
                color: '#fff',
                boxShadow: '0 2px 6px rgba(0,0,0,0.3)',
              }}
            >
              <ArrowUpDown size={10} />
            </button>
            <button
              onClick={e => { e.stopPropagation(); onAdd(node); }}
              title="إضافة"
              className="w-6 h-6 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{ background: '#10b981', color: '#fff', boxShadow: '0 2px 6px rgba(0,0,0,0.3)' }}
            >
              <Plus size={10} />
            </button>
          </div>

          {/* Type badge */}
          <div className="flex justify-end pt-3 px-3">
            <span className="text-[10px] font-black tracking-widest px-2.5 py-0.5 rounded-full"
              style={{ background: `${accent}22`, color: accent, border: `1px solid ${accent}44` }}>
              {label}
            </span>
          </div>

          {/* Name */}
          <div className="px-5 pt-2 pb-1 text-center">
            <h3 className="font-black leading-tight break-words"
              style={{ color: '#fff', fontFamily: 'Amiri, serif', fontSize: 'clamp(22px,4vw,34px)', textShadow: `0 0 30px ${accent}66` }}>
              {node.name}
            </h3>
          </div>

          {/* Footer: member count */}
          <div className="flex items-center justify-center gap-2 px-5 pb-4 pt-1">
            {count > 0 && (
              <span className="text-[11px] font-bold px-2 py-0.5 rounded-full"
                style={{ background: 'rgba(255,255,255,0.08)', color: 'rgba(255,255,255,0.5)' }}>
                {count} {count === 1 ? 'عنصر' : 'عناصر'}
              </span>
            )}
          </div>
        </motion.div>

        {/* Expand / collapse toggle */}
        {count > 0 && (
          <button
            onClick={e => { e.stopPropagation(); onToggleChildren(); }}
            className="relative z-10 -mt-0.5 flex items-center justify-center rounded-full border-2 transition-all hover:scale-110"
            style={{
              width: 28, height: 28,
              background: isExpanded ? '#1e293b' : accent,
              borderColor: isExpanded ? 'rgba(255,255,255,0.15)' : accent,
              color: '#fff',
              boxShadow: `0 4px 12px ${accent}55`,
            }}
          >
            {isExpanded ? <Minus size={12} /> : <Plus size={12} />}
          </button>
        )}

        {isExpanded && count > 0 && (
          <div className="w-1.5 h-12" style={{ background: `linear-gradient(to bottom, ${accent}, #2563eb)`, borderRadius: 4 }} />
        )}
      </div>
    );
  }

  /* ── Individual node ────────────────────────────────────────────────── */
  const isFemale   = indData?.gender === 'female';
  const ringColor  = isFemale ? '#fb7185' : '#818cf8';
  const cardBg     = isFemale
    ? 'linear-gradient(160deg,#881337 0%,#be123c 50%,#9f1239 100%)'
    : 'linear-gradient(160deg,#0f172a 0%,#1e293b 50%,#0f172a 100%)';
  const cardBorder = isFemale ? 'rgba(251,113,133,0.35)' : 'rgba(129,140,248,0.35)';
  const firstName  = node.name.split(' ')[0];
  const hasChildren = node.children.length > 0;

  return (
    <div className="relative flex flex-col items-center">
      <motion.div layout className="relative flex flex-col items-center cursor-pointer" onClick={() => onSelect(node)}>

        {/* Avatar */}
        <div className="relative z-10 mb-[-18px]">
          {/* Outer glow ring */}
          <div className="absolute inset-0 rounded-full"
            style={{ boxShadow: `0 0 0 4px ${ringColor}33, 0 0 0 8px ${ringColor}11`, borderRadius: '50%' }} />
          <div className="w-[88px] h-[88px] rounded-full overflow-hidden border-[3px] flex items-center justify-center"
            style={{
              borderColor: ringColor,
              background: isFemale ? '#881337' : '#1e293b',
              boxShadow: `0 8px 24px rgba(0,0,0,0.45), 0 0 0 2px ${ringColor}66`,
            }}>
            {indData?.photos?.[0] ? (
              <img src={indData.photos[0]} alt={node.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
            ) : (
              <User size={34} style={{ color: ringColor, opacity: 0.7 }} />
            )}
          </div>

          {/* Action buttons on avatar edge */}
          <div className="absolute -top-1 -left-1 flex flex-col gap-1">
            <button
              onClick={e => { e.stopPropagation(); onToggleFocus(); }}
              title="تركيز"
              className="w-5 h-5 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{ background: isFocused ? '#f59e0b' : 'rgba(15,23,42,0.85)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }}
            >
              <ArrowUpDown size={8} />
            </button>
            <button
              onClick={e => { e.stopPropagation(); onAdd(node); }}
              title="إضافة ابن"
              className="w-5 h-5 rounded-full flex items-center justify-center transition-all hover:scale-110"
              style={{ background: '#10b981', color: '#fff', border: '1px solid #059669', boxShadow: '0 2px 6px rgba(0,0,0,0.4)' }}
            >
              <Plus size={8} />
            </button>
          </div>
        </div>

        {/* Info card */}
        <motion.div
          whileHover={{ y: -2, transition: { duration: 0.15 } }}
          className="relative rounded-3xl pt-7 pb-4 px-4 w-56 node-box"
          style={{
            background: cardBg,
            border: isFocused ? `2px solid ${ringColor}` : `1px solid ${cardBorder}`,
            boxShadow: isFocused
              ? `0 0 0 3px ${ringColor}44, 0 16px 40px rgba(0,0,0,0.5)`
              : `0 16px 40px rgba(0,0,0,0.4)`,
          }}
        >
          {/* Top edge stripe */}
          <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, borderRadius: '12px 12px 0 0', background: `linear-gradient(90deg, transparent, ${ringColor}, transparent)` }} />

          <h3 className="text-center font-black break-words"
            style={{ color: '#fff', fontFamily: 'Amiri, serif', fontSize: 'clamp(18px,3vw,26px)', lineHeight: 1.2, textShadow: `0 0 20px ${ringColor}55` }}>
            {firstName}
          </h3>

          {indData?.profession && (
            <div className="flex items-center justify-center gap-1 mt-1.5">
              <span className="text-[11px] font-medium truncate max-w-[140px]"
                style={{ color: 'rgba(255,255,255,0.55)' }}>
                {indData.profession}
              </span>
            </div>
          )}
        </motion.div>

        {/* Expand toggle */}
        {hasChildren && (
          <button
            onClick={e => { e.stopPropagation(); onToggleChildren(); }}
            className="relative z-10 -mt-0.5 flex items-center justify-center rounded-full border-2 transition-all hover:scale-110"
            style={{
              width: 26, height: 26,
              background: isExpanded ? '#1e293b' : ringColor,
              borderColor: isExpanded ? 'rgba(255,255,255,0.15)' : ringColor,
              color: '#fff',
              boxShadow: `0 4px 12px ${ringColor}55`,
            }}
          >
            {isExpanded ? <Minus size={11} /> : <Plus size={11} />}
          </button>
        )}
      </motion.div>

      {isExpanded && hasChildren && (
        <div className="w-1.5 h-12" style={{ background: `linear-gradient(to bottom, ${ringColor}, #2563eb)`, borderRadius: 4 }} />
      )}
    </div>
  );
});

interface VRecursiveNodeProps {
  node: VHierarchyNode;
  expandedMap: Record<string, boolean>;
  focusedNodeId: string | null;
  onToggleChildren: (id: string) => void;
  onToggleFocus: (id: string) => void;
  onSelect: (node: VHierarchyNode) => void;
  onAdd: (node: VHierarchyNode) => void;
  key?: React.Key;
}

const VRecursiveNode = ({ node, expandedMap, focusedNodeId, onToggleChildren, onToggleFocus, onSelect, onAdd }: VRecursiveNodeProps) => {
  const isExpanded = expandedMap[node.id];
  return (
    <div className="flex flex-col items-center">
      <VTreeCard
        node={node}
        onToggleChildren={() => onToggleChildren(node.id)}
        onToggleFocus={() => onToggleFocus(node.id)}
        onSelect={onSelect}
        onAdd={onAdd}
        isExpanded={isExpanded}
        isFocused={focusedNodeId === node.id}
      />
      {isExpanded && node.children.length > 0 && (
        <div className="flex justify-center gap-20 pt-16 relative">
          {node.children.length > 1 && (
            <div className="absolute top-0 left-1/2 -translate-x-1/2 h-[6px]"
                 style={{ width: `calc(100% - ${(node.children[0]?.type === 'individual') ? 224 : 256}px)`, backgroundColor: '#2563eb' }} />
          )}
          {node.children.map((child) => (
            <div key={child.id} className="relative">
              <div className="absolute -top-16 left-1/2 -translate-x-1/2 w-[6px] h-16" style={{ backgroundColor: '#2563eb' }} />
              <VRecursiveNode
                key={child.id}
                node={child}
                expandedMap={expandedMap}
                focusedNodeId={focusedNodeId}
                onToggleChildren={onToggleChildren}
                onToggleFocus={onToggleFocus}
                onSelect={onSelect}
                onAdd={onAdd}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default function InteractiveTree() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [allApprovedIndividuals, setAllApprovedIndividuals] = useState<Individual[]>([]);
  const [allTribes, setAllTribes] = useState<any[]>([]);
  const [allClans, setAllClans] = useState<any[]>([]);
  const [allBranches, setAllBranches] = useState<any[]>([]);
  const [allFamilies, setAllFamilies] = useState<any[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const [selectedTribe, setSelectedTribe] = useState(searchParams.get('tribeId') || '');
  const [selectedClan, setSelectedClan] = useState(searchParams.get('clanId') || '');
  const [selectedBranch, setSelectedBranch] = useState(searchParams.get('branchId') || '');
  const [selectedFamily, setSelectedFamily] = useState(searchParams.get('familyId') || '');
  const [selectedIndividual, setSelectedIndividual] = useState(searchParams.get('individualId') || '');

  useEffect(() => {
    setSelectedTribe(searchParams.get('tribeId') || '');
    setSelectedClan(searchParams.get('clanId') || '');
    setSelectedBranch(searchParams.get('branchId') || '');
    setSelectedFamily(searchParams.get('familyId') || '');
    setSelectedIndividual(searchParams.get('individualId') || '');
  }, [searchParams]);

  const [activeTooltipNode, setActiveTooltipNode] = useState<VHierarchyNode | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('vt_tree_expanded');
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem('vt_tree_expanded', JSON.stringify(expanded));
  }, [expanded]);
  const [isExporting, setIsExporting] = useState(false);
  const [showDownloadMenu, setShowDownloadMenu] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => {
    return localStorage.getItem('vt_tree_focused_node');
  });
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [zoomScale, setZoomScale] = useState(() => {
    const saved = localStorage.getItem('vt_tree_zoom');
    return saved ? parseFloat(saved) : 1;
  });

  useEffect(() => {
    if (selectedNodeId) localStorage.setItem('vt_tree_focused_node', selectedNodeId);
    else localStorage.removeItem('vt_tree_focused_node');
  }, [selectedNodeId]);

  useEffect(() => {
    localStorage.setItem('vt_tree_zoom', zoomScale.toString());
  }, [zoomScale]);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const vtTreeContentRef = useRef<HTMLDivElement>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (!scrollContainerRef.current) return;
    setIsDragging(true);
    setStartX(e.pageX - scrollContainerRef.current.offsetLeft);
    setStartY(e.pageY - scrollContainerRef.current.offsetTop);
    setScrollLeft(scrollContainerRef.current.scrollLeft);
    setScrollTop(scrollContainerRef.current.scrollTop);
  };

  const handleMouseLeaveOrUp = () => {
    setIsDragging(false);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging || !scrollContainerRef.current) return;
    e.preventDefault();
    const x = e.pageX - scrollContainerRef.current.offsetLeft;
    const y = e.pageY - scrollContainerRef.current.offsetTop;
    const walkX = (x - startX) * 1.5;
    const walkY = (y - startY) * 1.5;
    scrollContainerRef.current.scrollLeft = scrollLeft - walkX;
    scrollContainerRef.current.scrollTop = scrollTop - walkY;
  };

  // Mouse-wheel zoom — must be a native listener (passive: false) so preventDefault works
  useEffect(() => {
    const container = scrollContainerRef.current;
    if (!container) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoomScale(prev => {
        const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
        return Math.min(3, Math.max(0.08, prev * factor));
      });
    };
    container.addEventListener('wheel', onWheel, { passive: false });
    return () => container.removeEventListener('wheel', onWheel);
  }, []);

  // Reset zoom to 1 and scroll to root node (centered horizontally, top vertically)
  const centerOnRoot = useCallback(() => {
    setZoomScale(1);
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const content   = vtTreeContentRef.current;
      if (!container || !content) return;

      const firstNode = content.querySelector('.node-box');
      if (firstNode) {
        const nodeRect      = firstNode.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const scrollLeft    = container.scrollLeft + (nodeRect.left + nodeRect.width / 2) - (containerRect.left + containerRect.width / 2);
        container.scrollTo({ top: 0, left: scrollLeft, behavior: 'smooth' });
      } else {
        const centerScrollLeft = Math.max(0, (content.scrollWidth - container.clientWidth) / 2);
        container.scrollTo({ top: 0, left: centerScrollLeft, behavior: 'smooth' });
      }
    });
  }, []);

  const navigate = useNavigate();

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setIsAuthReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (isAuthReady && auth.currentUser) {
      const unsubscribe = onSnapshot(doc(db, 'users', auth.currentUser.uid), (doc) => {
        if (doc.exists()) setProfile(doc.data() as UserProfile);
      });
      return unsubscribe;
    }
  }, [isAuthReady]);

  useEffect(() => {
    if (!isAuthReady) return;
    const unsubTribes = onSnapshot(collection(db, 'tribes'), (s) => setAllTribes(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const unsubClans = onSnapshot(collection(db, 'clans'), (s) => setAllClans(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const unsubBranches = onSnapshot(collection(db, 'branches'), (s) => setAllBranches(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const unsubFamilies = onSnapshot(collection(db, 'families'), (s) => setAllFamilies(s.docs.map(d => ({ id: d.id, ...d.data() }))));
    const qInd = query(collection(db, 'individuals'), where('status', '==', 'approved'));
    const unsubInd = onSnapshot(qInd, (s) => setAllApprovedIndividuals(s.docs.map(d => ({ id: d.id, ...d.data() } as Individual)).filter(i => !i.isDeleted)));
    
    return () => { unsubTribes(); unsubClans(); unsubBranches(); unsubFamilies(); unsubInd(); };
  }, [isAuthReady]);

  const vtHierarchy = useMemo(() => {
    const tribeId = searchParams.get('tribeId');
    const clanId = searchParams.get('clanId');
    const branchId = searchParams.get('branchId');
    const familyId = searchParams.get('familyId');
    const individualId = searchParams.get('individualId');

    const nodeMap = new Map<string, VHierarchyNode>();

    const tribesToShow = (tribeId && tribeId !== 'all') ? allTribes.filter(t => t.id === tribeId) : allTribes;
    const roots: VHierarchyNode[] = [];
    tribesToShow.forEach(t => {
      const n: VHierarchyNode = { id: t.id, name: t.name, type: 'tribe', data: t, children: [], depth: 0 };
      nodeMap.set(n.id, n);
      roots.push(n);
    });

    const clansToShow = (clanId && clanId !== 'all') ? allClans.filter(c => c.id === clanId) : allClans;
    clansToShow.forEach(c => {
      const n: VHierarchyNode = { id: c.id, name: c.name, type: 'clan', data: c, children: [], depth: 1 };
      nodeMap.set(n.id, n);
      nodeMap.get(c.tribeId)?.children.push(n);
    });

    const branchesToShow = (branchId && branchId !== 'all') ? allBranches.filter(b => b.id === branchId) : allBranches;
    branchesToShow.forEach(b => {
      const n: VHierarchyNode = { id: b.id, name: b.name, type: 'branch', data: b, children: [], depth: 2 };
      nodeMap.set(n.id, n);
      nodeMap.get(b.clanId)?.children.push(n);
    });

    const familiesToShow = (familyId && familyId !== 'all') ? allFamilies.filter(f => f.id === familyId) : allFamilies;
    familiesToShow.forEach(f => {
      const n: VHierarchyNode = { id: f.id, name: f.name, type: 'family', data: f, children: [], depth: 3 };
      nodeMap.set(n.id, n);
      nodeMap.get(f.branchId)?.children.push(n);
    });

    const indMap = new Map<string, VHierarchyNode>();
    allApprovedIndividuals.forEach(ind => {
      const n: VHierarchyNode = { id: ind.id!, name: ind.fullName, type: 'individual', data: ind, children: [], depth: 4 };
      indMap.set(n.id, n);
    });

    // Link individuals
    allApprovedIndividuals.forEach(ind => {
      const n = indMap.get(ind.id!);
      if (!n) return;
      if (ind.fatherId && indMap.has(ind.fatherId)) {
        const fatherNode = indMap.get(ind.fatherId)!;
        n.depth = fatherNode.depth + 1;
        fatherNode.children.push(n);
      } else {
        // Link to hierarchy
        if (ind.familyId && nodeMap.has(ind.familyId)) nodeMap.get(ind.familyId)!.children.push(n);
        else if (ind.branchId && nodeMap.has(ind.branchId)) nodeMap.get(ind.branchId)!.children.push(n);
        else if (ind.clanId && nodeMap.has(ind.clanId)) nodeMap.get(ind.clanId)!.children.push(n);
        else if (ind.tribeId && nodeMap.has(ind.tribeId)) nodeMap.get(ind.tribeId)!.children.push(n);
      }
    });

    // Special behavior: If a filter is applied, only show that entity as the root
    if (individualId && individualId !== 'all') {
      const node = indMap.get(individualId);
      if (node) return { roots: [node], nodeMap };
    }
    if (familyId && familyId !== 'all') {
      const node = nodeMap.get(familyId);
      if (node) return { roots: [node], nodeMap };
    }
    if (branchId && branchId !== 'all') {
      const node = nodeMap.get(branchId);
      if (node) return { roots: [node], nodeMap };
    }
    if (clanId && clanId !== 'all') {
      const node = nodeMap.get(clanId);
      if (node) return { roots: [node], nodeMap };
    }
    if (tribeId && tribeId !== 'all') {
      const node = nodeMap.get(tribeId);
      if (node) return { roots: [node], nodeMap };
    }

    return { roots, nodeMap };
  }, [allTribes, allClans, allBranches, allFamilies, allApprovedIndividuals, searchParams]);

  const treeTitle = useMemo(() => {
    const tId = searchParams.get('tribeId');
    const cId = searchParams.get('clanId');
    const bId = searchParams.get('branchId');
    const fId = searchParams.get('familyId');
    const iId = searchParams.get('individualId');

    if (iId && iId !== 'all') {
      const ind = allApprovedIndividuals.find(i => i.id === iId);
      return `شجرة عائلة ${ind?.fullName || ''}`;
    }
    if (fId && fId !== 'all') {
      const fam = allFamilies.find(f => f.id === fId);
      return `شجرة عائلة ${fam?.name || ''}`;
    }
    if (bId && bId !== 'all') {
      const br = allBranches.find(b => b.id === bId);
      return `شجرة فخذ ${br?.name || ''}`;
    }
    if (cId && cId !== 'all') {
      const cl = allClans.find(c => c.id === cId);
      return `شجرة عشيرة ${cl?.name || ''}`;
    }
    if (tId && tId !== 'all') {
      const tr = allTribes.find(t => t.id === tId);
      return `شجرة قبيلة ${tr?.name || ''}`;
    }
    return '';
  }, [searchParams, allApprovedIndividuals, allFamilies, allBranches, allClans, allTribes]);

  const currentTitle = useMemo(() => {
    if (selectedIndividual && selectedIndividual !== 'all') {
      const ind = allApprovedIndividuals.find(i => i.id === selectedIndividual);
      return `شجرة عائلة ${ind?.fullName || ''}`;
    }
    if (selectedFamily && selectedFamily !== 'all') {
      const fam = allFamilies.find(f => f.id === selectedFamily);
      return `شجرة عائلة ${fam?.name || ''}`;
    }
    if (selectedBranch && selectedBranch !== 'all') {
      const br = allBranches.find(b => b.id === selectedBranch);
      return `شجرة فخذ ${br?.name || ''}`;
    }
    if (selectedClan && selectedClan !== 'all') {
      const cl = allClans.find(c => c.id === selectedClan);
      return `شجرة عشيرة ${cl?.name || ''}`;
    }
    if (selectedTribe && selectedTribe !== 'all') {
      const tr = allTribes.find(t => t.id === selectedTribe);
      return `شجرة قبيلة ${tr?.name || ''}`;
    }
    return 'شجرة العائلة الرقمية';
  }, [selectedTribe, selectedClan, selectedBranch, selectedFamily, selectedIndividual, allApprovedIndividuals, allFamilies, allBranches, allClans, allTribes]);

  const vtRootsToRender = useMemo(() => {
    if (selectedNodeId) {
      const node = vtHierarchy.nodeMap.get(selectedNodeId);
      return node ? [node] : vtHierarchy.roots;
    }
    return vtHierarchy.roots;
  }, [vtHierarchy, selectedNodeId]);

  const vtToggleChildren = useCallback((id: string) => setExpanded(p => ({ ...p, [id]: !p[id] })), []);
  const vtToggleFocus = useCallback((id: string) => setSelectedNodeId(p => p === id ? null : id), []);
  const handleSelectVNode = useCallback((node: VHierarchyNode) => setActiveTooltipNode(node), []);

  const handleAddFromTree = useCallback((node: VHierarchyNode) => {
     let params = new URLSearchParams();
     if (node.type === 'individual') {
        const d = node.data;
        params.set('fatherId', d.id);
        if (d.tribeId) params.set('tribeId', d.tribeId);
        if (d.clanId) params.set('clanId', d.clanId);
        if (d.branchId) params.set('branchId', d.branchId);
        if (d.familyId) params.set('familyId', d.familyId);
     } else {
        const entityId = node.id;
        const d = node.data;
        if (d.headId) {
           params.set('fatherId', d.headId);
        } else {
           params.set('fatherName', d.sheikhName || d.leaderName || d.name || node.name);
        }

        if (node.type === 'tribe') params.set('tribeId', entityId);
        else if (node.type === 'clan') { params.set('clanId', entityId); params.set('tribeId', d.tribeId); }
        else if (node.type === 'branch') { params.set('branchId', entityId); params.set('clanId', d.clanId); const cl = allClans.find(c => c.id === d.clanId); if (cl) params.set('tribeId', cl.tribeId); }
        else if (node.type === 'family') { 
          params.set('familyId', entityId); 
          params.set('branchId', d.branchId); 
          const br = allBranches.find(b => b.id === d.branchId); 
          if (br) { 
            params.set('clanId', br.clanId); 
            const cl = allClans.find(c => c.id === br.clanId); 
            if (cl) params.set('tribeId', cl.tribeId); 
          } 
        }
      }
      navigate(`/add?${params.toString()}`);
   }, [allClans, allBranches, navigate]);

   const downloadVTree = useCallback(async (format: 'png' | 'pdf') => {
    if (vtRootsToRender.length === 0) {
      alert('لا توجد بيانات للتصدير');
      return;
    }

    setIsExporting(true);
    setShowDownloadMenu(false);

    try {
      await document.fonts.ready;
      try { await document.fonts.load('bold 60px Amiri'); } catch { /* fall back to serif */ }
      const nameFont = document.fonts.check('bold 60px Amiri') ? 'Amiri' : 'serif';

      // Prune tree to only include what is currently expanded/visible in the UI
      const pruneVisible = (nodes: VHierarchyNode[]): VHierarchyNode[] =>
        nodes.map(n => ({
          ...n,
          children: expanded[n.id] ? pruneVisible(n.children) : [],
        }));
      const visibleRoots = pruneVisible(vtRootsToRender);

      // ── Layout constants (heritage style) ────────────────────────────────
      const SCALE      = 2;
      const HIER_W     = 300;
      const HIER_H     = 130;
      const IND_W      = 240;
      const IND_H      = 85;
      const H_GAP      = 110;
      const V_GAP      = 160;
      const PAD        = 90;
      const TITLE_H    = currentTitle ? 160 : 0;
      const PAGE_CONTENT_H = 860;

      const nodeW = (n: VHierarchyNode) => n.type === 'individual' ? IND_W : HIER_W;
      const nodeH = (n: VHierarchyNode) => n.type === 'individual' ? IND_H : HIER_H;

      // ── Shared helpers ────────────────────────────────────────────────────
      interface LN { node: VHierarchyNode; cx: number; cy: number; children: LN[]; }

      function subtreeW(n: VHierarchyNode): number {
        if (!n.children.length) return nodeW(n);
        const s = n.children.reduce((a, c) => a + subtreeW(c), 0) + H_GAP * (n.children.length - 1);
        return Math.max(nodeW(n), s);
      }

      function buildLayout(n: VHierarchyNode, left: number, y: number): LN {
        const sw = subtreeW(n);
        const ln: LN = { node: n, cx: left + sw / 2, cy: y, children: [] };
        if (n.children.length) {
          let cl = left;
          const childY = y + nodeH(n) + V_GAP;
          for (const c of n.children) { ln.children.push(buildLayout(c, cl, childY)); cl += subtreeW(c) + H_GAP; }
        }
        return ln;
      }

      let totalW = 0;
      const layouts: LN[] = visibleRoots.map(root => {
        const ln = buildLayout(root, totalW, 0);
        totalW += subtreeW(root) + H_GAP;
        return ln;
      });
      if (totalW > 0) totalW -= H_GAP;

      function maxBottom(ln: LN): number {
        const b = ln.cy + nodeH(ln.node);
        return ln.children.length ? Math.max(b, ...ln.children.map(maxBottom)) : b;
      }
      const totalH = Math.max(...layouts.map(maxBottom));
      const canvasW = totalW + PAD * 2;

      // (PAGE_CONTENT_H retained for future use but pagination is disabled — full tree fits one page)

      // ── Canvas factory ────────────────────────────────────────────────────
      const makeCanvas = (w: number, h: number) => {
        const c = document.createElement('canvas');
        c.width = Math.round(w * SCALE); c.height = Math.round(h * SCALE);
        const cx = c.getContext('2d')!; cx.scale(SCALE, SCALE);
        return { c, cx };
      };

      // ── Background ────────────────────────────────────────────────────────
      const drawBg = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
        const g = ctx.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.hypot(W, H) * 0.65);
        g.addColorStop(0,   '#fffef7');
        g.addColorStop(0.5, '#fdf6e3');
        g.addColorStop(1,   '#f4e5c2');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // Diagonal linen texture
        ctx.save();
        ctx.strokeStyle = 'rgba(184,134,11,0.035)'; ctx.lineWidth = 1;
        for (let d = -H; d < W + H; d += 24) {
          ctx.beginPath(); ctx.moveTo(d, 0); ctx.lineTo(d + H, H); ctx.stroke();
        }
        ctx.restore();
      };

      // ── Ornamental border ─────────────────────────────────────────────────
      const drawBorder = (ctx: CanvasRenderingContext2D, W: number, H: number, pg: number, total: number) => {
        const dd = (dx: number, dy: number, sz: number) => {
          ctx.beginPath();
          ctx.moveTo(dx, dy - sz); ctx.lineTo(dx + sz, dy);
          ctx.lineTo(dx, dy + sz); ctx.lineTo(dx - sz, dy);
          ctx.closePath(); ctx.fill();
        };
        // Frame lines
        ctx.strokeStyle = '#b8860b';    ctx.lineWidth = 5;   ctx.strokeRect(8,  8,  W - 16, H - 16);
        ctx.strokeStyle = 'rgba(184,134,11,0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(17, 17, W - 34, H - 34);
        ctx.strokeStyle = 'rgba(184,134,11,0.28)'; ctx.lineWidth = 1;   ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.strokeStyle = 'rgba(184,134,11,0.15)'; ctx.lineWidth = 1;   ctx.strokeRect(32, 32, W - 64, H - 64);

        // Corner ornaments
        ctx.fillStyle = '#b8860b';
        [[17,17],[W-17,17],[W-17,H-17],[17,H-17]].forEach(([x,y]) => dd(x, y, 14));
        ctx.fillStyle = '#fdf6e3';
        [[17,17],[W-17,17],[W-17,H-17],[17,H-17]].forEach(([x,y]) => dd(x, y, 7));
        ctx.fillStyle = '#b8860b';
        [[17,17],[W-17,17],[W-17,H-17],[17,H-17]].forEach(([x,y]) => dd(x, y, 4));

        // Edge diamond chain — top & bottom
        ctx.fillStyle = 'rgba(184,134,11,0.40)';
        for (let ex = 52; ex < W - 42; ex += 42) { dd(ex, 17, 4); dd(ex, H - 17, 4); }
        for (let ey = 52; ey < H - 42; ey += 42) { dd(17, ey, 4); dd(W - 17, ey, 4); }

        // Decorative corner scrolls (quarter-arc lines)
        const scrollLen = 40;
        ctx.strokeStyle = 'rgba(184,134,11,0.45)'; ctx.lineWidth = 1.5;
        [[36,36],[W-36,36],[W-36,H-36],[36,H-36]].forEach(([x,y],i) => {
          const sx = i % 2 === 0 ? 1 : -1;
          const sy = i < 2 ? 1 : -1;
          ctx.beginPath();
          ctx.moveTo(x + sx * scrollLen, y);
          ctx.quadraticCurveTo(x, y, x, y + sy * scrollLen);
          ctx.stroke();
        });

        // Page indicator
        if (total > 1) {
          ctx.font = 'bold 13px sans-serif'; ctx.fillStyle = 'rgba(184,134,11,0.65)'; ctx.textAlign = 'center';
          ctx.fillText(`${pg} / ${total}`, W / 2, H - 12);
        }
      };

      // ── Rounded rect ──────────────────────────────────────────────────────
      const rr = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
        ctx.beginPath();
        ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
        ctx.arc(x + w - r, y + r, r, -Math.PI/2, 0);
        ctx.lineTo(x + w, y + h - r);
        ctx.arc(x + w - r, y + h - r, r, 0, Math.PI/2);
        ctx.lineTo(x + r, y + h);
        ctx.arc(x + r, y + h - r, r, Math.PI/2, Math.PI);
        ctx.lineTo(x, y + r);
        ctx.arc(x + r, y + r, r, Math.PI, 3*Math.PI/2);
        ctx.closePath();
      };

      // ── Tree section renderer (heritage style) ───────────────────────────
      const renderTree = (
        ctx: CanvasRenderingContext2D,
        OX: number, OY: number,
        clipTop: number, clipBot: number,
      ) => {
        const drawLines = (ln: LN) => {
          if (!ln.children.length) return;
          const px   = ln.cx + OX;
          const pBot = ln.cy + OY + nodeH(ln.node);
          const midY = pBot + V_GAP / 2;
          ctx.strokeStyle = '#3d2b1f'; ctx.lineWidth = 3; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.beginPath(); ctx.moveTo(px, pBot); ctx.lineTo(px, midY); ctx.stroke();
          if (ln.children.length > 1) {
            ctx.beginPath();
            ctx.moveTo(ln.children[0].cx + OX, midY);
            ctx.lineTo(ln.children[ln.children.length - 1].cx + OX, midY);
            ctx.stroke();
          }
          for (const ch of ln.children) {
            ctx.beginPath(); ctx.moveTo(ch.cx + OX, midY); ctx.lineTo(ch.cx + OX, ch.cy + OY); ctx.stroke();
            drawLines(ch);
          }
        };

        const drawNode = (ln: LN) => {
          const n  = ln.node;
          const cx = ln.cx + OX;
          const cy = ln.cy + OY;
          if (cy + nodeH(n) < clipTop || cy > clipBot) { for (const ch of ln.children) drawNode(ch); return; }
          ctx.save();

          const W    = nodeW(n);
          const H    = nodeH(n);
          const midY = cy + H / 2;

          if (n.type === 'tribe') {
            // Gold-rimmed cream ellipse (root)
            ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 7;
            ctx.beginPath(); ctx.ellipse(cx, midY, W / 2 + 9, H / 2 + 9, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#b8860b'; ctx.fill();
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            ctx.beginPath(); ctx.ellipse(cx, midY, W / 2, H / 2, 0, 0, Math.PI * 2);
            ctx.fillStyle = '#f5e6c8'; ctx.fill();
            ctx.font = `bold 30px ${nameFont}`; ctx.fillStyle = '#2c1a0e';
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            const nm0 = n.name.length > 16 ? n.name.slice(0, 15) + '…' : n.name;
            ctx.fillText(nm0, cx, midY + 11);

          } else if (n.type === 'clan') {
            // Dark maroon diamond with gold border
            const b = 9;
            ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
            ctx.beginPath();
            ctx.moveTo(cx, cy - b); ctx.lineTo(cx + W / 2 + b * 0.65, midY);
            ctx.lineTo(cx, cy + H + b); ctx.lineTo(cx - W / 2 - b * 0.65, midY); ctx.closePath();
            ctx.fillStyle = '#b8860b'; ctx.fill();
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            ctx.beginPath();
            ctx.moveTo(cx, cy); ctx.lineTo(cx + W / 2, midY);
            ctx.lineTo(cx, cy + H); ctx.lineTo(cx - W / 2, midY); ctx.closePath();
            ctx.fillStyle = '#4a1520'; ctx.fill();
            ctx.font = `bold 27px ${nameFont}`; ctx.fillStyle = '#f5e6c8';
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            const nm1 = n.name.length > 12 ? n.name.slice(0, 11) + '…' : n.name;
            ctx.fillText(nm1, cx, midY + 10);

          } else if (n.type === 'branch') {
            // Dark green diamond with gold border
            const b = 8;
            ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
            ctx.beginPath();
            ctx.moveTo(cx, cy - b); ctx.lineTo(cx + W / 2 + b * 0.65, midY);
            ctx.lineTo(cx, cy + H + b); ctx.lineTo(cx - W / 2 - b * 0.65, midY); ctx.closePath();
            ctx.fillStyle = '#b8860b'; ctx.fill();
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            ctx.beginPath();
            ctx.moveTo(cx, cy); ctx.lineTo(cx + W / 2, midY);
            ctx.lineTo(cx, cy + H); ctx.lineTo(cx - W / 2, midY); ctx.closePath();
            ctx.fillStyle = '#1a3a1e'; ctx.fill();
            ctx.font = `bold 26px ${nameFont}`; ctx.fillStyle = '#d4e8d0';
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            const nm2 = n.name.length > 12 ? n.name.slice(0, 11) + '…' : n.name;
            ctx.fillText(nm2, cx, midY + 10);

          } else {
            // Family / Individual: dark rounded rect with gold/rose border
            const bx = cx - W / 2;
            const isFemale   = n.type === 'individual' && n.data?.gender === 'female';
            const fillColor  = isFemale ? '#4a1020' : n.type === 'family' ? '#1a0e00' : '#0f1830';
            const accentColor = isFemale ? '#f43f5e' : '#b8860b';
            ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
            rr(ctx, bx - 6, cy - 4, W + 12, H + 8, 18); ctx.fillStyle = accentColor; ctx.fill();
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            rr(ctx, bx, cy, W, H, 13); ctx.fillStyle = fillColor; ctx.fill();
            ctx.globalAlpha = 0.55;
            rr(ctx, bx, cy, W, 5, 3); ctx.fillStyle = accentColor; ctx.fill();
            ctx.globalAlpha = 1;
            const fn0 = n.name.split(' ')[0];
            const nm3 = fn0.length > 13 ? fn0.slice(0, 12) + '…' : fn0;
            ctx.font = `bold 26px ${nameFont}`; ctx.fillStyle = '#fff';
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            ctx.fillText(nm3, cx, midY + 10);
            if (n.data?.profession) {
              ctx.font = '500 13px sans-serif'; ctx.fillStyle = 'rgba(255,255,255,0.55)';
              ctx.fillText((n.data.profession as string).slice(0, 22), cx, midY + 28);
            }
          }

          ctx.restore();
          for (const ch of ln.children) drawNode(ch);
        };

        for (const ln of layouts) drawLines(ln);
        for (const ln of layouts) drawNode(ln);
      };

      // ── Export ────────────────────────────────────────────────────────────
      const dateStr  = new Date().toISOString().split('T')[0];
      const slug     = (currentTitle || 'family-tree').replace(/\s+/g, '-');
      const filename = `${slug}-${dateStr}`;
      const mmPerPx  = 25.4 / 96;

      const drawTitle = (ctx: CanvasRenderingContext2D, W: number, baseY: number) => {
        if (!currentTitle) return;
        ctx.save();
        ctx.font = `bold 64px ${nameFont}`; ctx.fillStyle = '#432818';
        ctx.textAlign = 'center'; ctx.direction = 'rtl';
        ctx.fillText(currentTitle, W / 2, baseY + 72);
        ctx.fillStyle = '#b8860b'; ctx.globalAlpha = 0.55;
        ctx.fillRect(W/2 - 240, baseY + 92, 480, 5);
        ctx.globalAlpha = 1; ctx.restore();
      };

      if (format === 'png') {
        const H = totalH + PAD * 2 + TITLE_H;
        const { c, cx } = makeCanvas(canvasW, H);
        drawBg(cx, canvasW, H);
        drawBorder(cx, canvasW, H, 1, 1);
        drawTitle(cx, canvasW, PAD);
        renderTree(cx, PAD, PAD + TITLE_H, -Infinity, Infinity);
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png'); a.download = `${filename}.png`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);

      } else {
        // Render the full tree onto one canvas, then scale it to fit A3 landscape (one page).
        const fullH = totalH + PAD * 2 + TITLE_H;
        const { c: fullCanvas, cx: fCtx } = makeCanvas(canvasW, fullH);
        drawBg(fCtx, canvasW, fullH);
        drawBorder(fCtx, canvasW, fullH, 1, 1);
        drawTitle(fCtx, canvasW, PAD);
        renderTree(fCtx, PAD, PAD + TITLE_H, -Infinity, Infinity);

        // A3 landscape in mm — gives ≈ 2× more area than A4
        const PAGE_W_MM = 420;
        const PAGE_H_MM = 297;
        const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a3' });

        // Scale the image to fill the page while keeping aspect ratio
        const treeAspect = canvasW / fullH;
        const pageAspect = PAGE_W_MM / PAGE_H_MM;
        let imgW = PAGE_W_MM;
        let imgH = PAGE_H_MM;
        if (treeAspect > pageAspect) {
          imgH = PAGE_W_MM / treeAspect;   // wide tree → fit width, letterbox height
        } else {
          imgW = PAGE_H_MM * treeAspect;   // tall tree → fit height, pillarbox width
        }
        const offX = (PAGE_W_MM - imgW) / 2;
        const offY = (PAGE_H_MM - imgH) / 2;

        pdf.addImage(fullCanvas.toDataURL('image/jpeg', 0.93), 'JPEG', offX, offY, imgW, imgH);
        pdf.save(`${filename}.pdf`);
      }

    } catch (err) {
      console.error('Export failed:', err);
      alert('حدث خطأ أثناء التصدير: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsExporting(false);
    }
  }, [vtRootsToRender, currentTitle, expanded]);

  const stats = useMemo(() => {
     const counts = { doctors: 0, engineers: 0, grads: 0, uni: 0, high: 0, illiterate: 0 };
     allApprovedIndividuals.filter(ind => {
        const tId = searchParams.get('tribeId');
        const cId = searchParams.get('clanId');
        const bId = searchParams.get('branchId');
        const fId = searchParams.get('familyId');
        const iId = searchParams.get('individualId');
        
        if (tId && tId !== 'all' && ind.tribeId !== tId) return false;
        if (cId && cId !== 'all' && ind.clanId !== cId) return false;
        if (bId && bId !== 'all' && ind.branchId !== bId) return false;
        if (fId && fId !== 'all' && ind.familyId !== fId) return false;
        if (iId && iId !== 'all' && ind.id !== iId && ind.fatherId !== iId) return false;
        
        return true;
     }).forEach(ind => {
        const e = ind.educationLevel;
        if (e === 'طبيب') counts.doctors++;
        else if (e === 'مهندس') counts.engineers++;
        else if (e === 'جامعي') counts.grads++;
        else if (e === 'ثانوي') counts.high++;
        else if (e === 'أمي') counts.illiterate++;
     });
     return counts;
  }, [allApprovedIndividuals, searchParams]);

  return (
    <div className="flex flex-col gap-6 min-h-screen" dir="rtl">
      {/* Top Navigation Bar */}
      <div className="bg-white p-5 rounded-3xl border border-[#e5e5e5] sticky top-0 z-50" style={{ boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)' }}>
        <div className="flex flex-wrap items-center gap-4">
          <div className="flex-1 min-w-[150px]">
            <label className="text-[10px] font-black text-[#a3a3a3] block mb-1">القبيلة</label>
            <select 
              value={selectedTribe}
              onChange={(e) => { 
                const val = e.target.value;
                setSelectedTribe(val); 
                setSelectedClan(''); 
                setSelectedBranch(''); 
                setSelectedFamily('');
                setSelectedIndividual('');
                
                const p = new URLSearchParams();
                if (val && val !== 'all') p.set('tribeId', val);
                setSearchParams(p);
              }}
              className="w-full px-3 py-2 bg-[#f5f5f5] border border-[#f0f0f0] rounded-xl outline-none text-sm font-bold"
            >
              <option value="all">الكل</option>
              {allTribes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="text-[10px] font-black text-[#a3a3a3] block mb-1">العشيرة</label>
            <select 
              value={selectedClan}
              onChange={(e) => { 
                const val = e.target.value;
                setSelectedClan(val); 
                setSelectedBranch(''); 
                setSelectedFamily('');
                setSelectedIndividual('');

                const p = new URLSearchParams();
                if (selectedTribe && selectedTribe !== 'all') p.set('tribeId', selectedTribe);
                if (val && val !== 'all') p.set('clanId', val);
                setSearchParams(p);
              }}
              className="w-full px-3 py-2 bg-[#f5f5f5] border border-[#f0f0f0] rounded-xl outline-none text-sm font-bold disabled:opacity-50"
              disabled={!selectedTribe || selectedTribe === 'all'}
            >
              <option value="all">الكل</option>
              {allClans.filter(c => c.tribeId === selectedTribe).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="text-[10px] font-black text-[#a3a3a3] block mb-1">الفخذ</label>
            <select 
              value={selectedBranch}
              onChange={(e) => { 
                const val = e.target.value;
                setSelectedBranch(val); 
                setSelectedFamily('');
                setSelectedIndividual('');

                const p = new URLSearchParams();
                if (selectedTribe && selectedTribe !== 'all') p.set('tribeId', selectedTribe);
                if (selectedClan && selectedClan !== 'all') p.set('clanId', selectedClan);
                if (val && val !== 'all') p.set('branchId', val);
                setSearchParams(p);
              }}
              className="w-full px-3 py-2 bg-[#f5f5f5] border border-[#f0f0f0] rounded-xl outline-none text-sm font-bold disabled:opacity-50"
              disabled={!selectedClan || selectedClan === 'all'}
            >
              <option value="all">الكل</option>
              {allBranches.filter(b => b.clanId === selectedClan).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="text-[10px] font-black text-[#a3a3a3] block mb-1">العائلة</label>
            <select 
              value={selectedFamily}
              onChange={(e) => { 
                const val = e.target.value;
                setSelectedFamily(val); 
                setSelectedIndividual('');

                const p = new URLSearchParams();
                if (selectedTribe && selectedTribe !== 'all') p.set('tribeId', selectedTribe);
                if (selectedClan && selectedClan !== 'all') p.set('clanId', selectedClan);
                if (selectedBranch && selectedBranch !== 'all') p.set('branchId', selectedBranch);
                if (val && val !== 'all') p.set('familyId', val);
                setSearchParams(p);
              }}
              className="w-full px-3 py-2 bg-[#f5f5f5] border border-[#f0f0f0] rounded-xl outline-none text-sm font-bold disabled:opacity-50"
              disabled={!selectedBranch || selectedBranch === 'all'}
            >
              <option value="all">الكل</option>
              {allFamilies.filter(f => f.branchId === selectedBranch).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </div>

          <div className="flex-1 min-w-[150px]">
            <label className="text-[10px] font-black text-[#a3a3a3] block mb-1">الفرد</label>
            <select 
              value={selectedIndividual}
              onChange={(e) => {
                const val = e.target.value;
                setSelectedIndividual(val);

                const p = new URLSearchParams();
                if (selectedTribe && selectedTribe !== 'all') p.set('tribeId', selectedTribe);
                if (selectedClan && selectedClan !== 'all') p.set('clanId', selectedClan);
                if (selectedBranch && selectedBranch !== 'all') p.set('branchId', selectedBranch);
                if (selectedFamily && selectedFamily !== 'all') p.set('familyId', selectedFamily);
                if (val && val !== 'all') p.set('individualId', val);
                setSearchParams(p);
              }}
              className="w-full px-3 py-2 bg-[#f5f5f5] border border-[#f0f0f0] rounded-xl outline-none text-sm font-bold disabled:opacity-50"
              disabled={!selectedFamily || selectedFamily === 'all'}
            >
              <option value="all">الكل</option>
              {allApprovedIndividuals.filter(ind => ind.familyId === selectedFamily && !ind.fatherId).map(ind => <option key={ind.id} value={ind.id}>{ind.fullName}</option>)}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <button 
              onClick={() => {
                const container = scrollContainerRef.current;
                const content = vtTreeContentRef.current;
                if (container && content) {
                  // Find the first node box to center on it
                  const firstNode = content.querySelector('.node-box');
                  if (firstNode) {
                    const nodeRect = firstNode.getBoundingClientRect();
                    const containerRect = container.getBoundingClientRect();
                    
                    // Goal: make the center of the node aligned with center of the container
                    const scrollLeft = container.scrollLeft + (nodeRect.left + nodeRect.width / 2) - (containerRect.left + containerRect.width / 2);
                    
                    container.scrollTo({ 
                      top: 0, 
                      left: scrollLeft, 
                      behavior: 'smooth' 
                    });
                  } else {
                    const centerScrollLeft = (content.scrollWidth - container.clientWidth) / 2;
                    container.scrollTo({ 
                      top: 0, 
                      left: centerScrollLeft, 
                      behavior: 'smooth' 
                    });
                  }
                }
              }}
              className="px-8 py-2 bg-[#432818] text-white rounded-xl font-black hover:bg-[#5a3a2a] transition-all shadow-lg active:scale-95"
            >
              عرض الشجرة
            </button>
            <button 
              onClick={() => {
                setSelectedTribe('all'); setSelectedClan(''); setSelectedBranch(''); setSelectedFamily(''); setSelectedIndividual('');
                setSearchParams(new URLSearchParams());
              }}
              className="px-6 py-2 bg-neutral-200 text-neutral-600 rounded-xl font-bold hover:bg-neutral-300 transition-all shadow-sm active:scale-95"
            >
              تصفير
            </button>
          </div>
        </div>
      </div>

      {currentTitle && (
        <div className="text-center py-4">
          <h2 className="text-6xl font-black font-amiri text-[#432818] tracking-tight drop-shadow-sm">{currentTitle}</h2>
        </div>
      )}

      <div className="flex-1 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-3xl font-black text-[#171717] font-amiri tracking-tight">شجرة العائلة الكريمة</h2>
            <p className="text-sm text-[#737373] font-medium">تصفح الهيكل التفاعلي والأنساب</p>
          </div>
          <div className="flex items-center gap-3">
             <div className="relative">
                <button 
                  onClick={() => setShowDownloadMenu(!showDownloadMenu)}
                  className="flex items-center gap-2 px-6 py-2.5 bg-[#b8860b] text-white rounded-2xl font-black shadow-xl hover:bg-[#9a720a] transition-all"
                >
                  <Download size={18} />
                  تحميل الشجرة
                </button>
                <AnimatePresence>
                   {showDownloadMenu && (
                     <motion.div 
                       initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}
                       className="absolute top-full mt-2 left-0 w-64 bg-white rounded-2xl border border-[#f5f5f5] overflow-hidden z-[70]" style={{ boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}
                     >
                       <div className="px-5 py-2 bg-[#fafafa] border-b border-[#f5f5f5]">
                          <p className="text-[10px] font-black text-[#a3a3a3] uppercase">تحميل كصورة</p>
                       </div>
                       <button onClick={() => downloadVTree('png')} className="w-full px-5 py-3 text-sm font-bold text-right hover:bg-[#fafafa] flex items-center gap-3 border-b border-[#fafafa]">
                         <FileImage size={16} className="text-[#3b82f6]" /> صورة عالية الجودة (PNG)
                       </button>
                       
                       <div className="px-5 py-2 bg-[#fafafa] border-b border-[#f5f5f5] border-t">
                          <p className="text-[10px] font-black text-[#a3a3a3] uppercase">تحميل كـ PDF</p>
                       </div>
                       <button onClick={() => downloadVTree('pdf')} className="w-full px-5 py-3 text-sm font-bold text-right hover:bg-[#fafafa] flex items-center gap-3">
                         <FileText size={16} className="text-[#ef4444]" /> PDF شجرة متناظرة
                       </button>
                     </motion.div>
                   )}
                </AnimatePresence>
             </div>
          </div>
        </div>

        {/* The Tree Visualization */}
        <div className="relative flex-1 bg-[#fdf6e3] rounded-[3rem] border-4 border-[rgba(184,134,11,0.3)] overflow-hidden" 
             style={{ minHeight: '800px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}>
           <div className="absolute inset-0 z-0 opacity-40 pointer-events-none" style={{ backgroundImage: VT_IslamicPattern, backgroundSize: '200px 200px' }} />
           
           <div 
             ref={scrollContainerRef}
             onMouseDown={handleMouseDown}
             onMouseLeave={handleMouseLeaveOrUp}
             onMouseUp={handleMouseLeaveOrUp}
             onMouseMove={handleMouseMove}
             className={`absolute inset-0 overflow-auto custom-scrollbar p-20 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
           >
              <div 
                ref={vtTreeContentRef} 
                id="tree-content"
                className="min-w-max flex justify-center py-20 px-20 origin-top transition-transform duration-500"
                style={{ transform: `scale(${zoomScale})` }}
              >
                <div className="flex flex-col items-center gap-32 relative z-10">
                  {vtRootsToRender.length === 0 ? (
                    <div className="font-bold text-xl py-40" style={{ color: '#d4d4d4' }}>لم يتم العثور على بيانات...</div>
                  ) : (
                    vtRootsToRender.map(node => (
                      <VRecursiveNode
                        key={node.id}
                        node={node}
                        expandedMap={expanded}
                        focusedNodeId={selectedNodeId}
                        onToggleChildren={vtToggleChildren}
                        onToggleFocus={vtToggleFocus}
                        onSelect={handleSelectVNode}
                        onAdd={handleAddFromTree}
                      />
                    ))
                  )}
                </div>
              </div>
           </div>

           {/* Zoom UI */}
           <div className="absolute bottom-10 left-10 flex flex-col gap-2 z-[60]">
             <button
               onClick={() => setZoomScale(s => Math.min(3, +(s * 1.12).toFixed(3)))}
               title="تكبير"
               className="w-12 h-12 bg-white/90 backdrop-blur rounded-2xl flex items-center justify-center text-[#171717] font-black text-xl hover:bg-white active:scale-95 transition-transform"
               style={{ boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}>+</button>
             <button
               onClick={() => setZoomScale(s => Math.max(0.08, +(s / 1.12).toFixed(3)))}
               title="تصغير"
               className="w-12 h-12 bg-white/90 backdrop-blur rounded-2xl flex items-center justify-center text-[#171717] font-black text-xl hover:bg-white active:scale-95 transition-transform"
               style={{ boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}>−</button>
             <button
               onClick={() => setZoomScale(1)}
               title="إعادة الحجم الأصلي"
               className="w-12 h-12 bg-white/90 backdrop-blur rounded-2xl flex items-center justify-center text-[#b8860b] hover:bg-white active:scale-95 transition-transform"
               style={{ boxShadow: '0 4px 14px rgba(0,0,0,0.12)' }}><Maximize2 size={18} /></button>
             <button
               onClick={centerOnRoot}
               title="العودة إلى بداية الشجرة"
               className="w-12 h-12 bg-[#432818] text-white rounded-2xl flex items-center justify-center hover:bg-[#5a3a2a] active:scale-95 transition-transform"
               style={{ boxShadow: '0 4px 14px rgba(67,40,24,0.35)' }}><Home size={18} /></button>
             <button
               onClick={() => navigate('/')}
               title="الرئيسية"
               className="w-12 h-12 bg-[#432818] text-white rounded-2xl flex items-center justify-center hover:bg-[#5a3a2a] active:scale-95 transition-transform"
               style={{ boxShadow: '0 4px 14px rgba(67,40,24,0.35)' }}><LayoutDashboard size={18} /></button>
           </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4">
           <StatSquare label="أطباء" value={stats.doctors} color="indigo" icon={<Briefcase size={16} />} />
           <StatSquare label="مهندسين" value={stats.engineers} color="blue" icon={<Briefcase size={16} />} />
           <StatSquare label="جامعيين" value={stats.grads} color="emerald" icon={<GraduationCap size={16} />} />
           <StatSquare label="ثانوي" value={stats.high} color="neutral" icon={<GraduationCap size={16} />} />
           <StatSquare label="أمي" value={stats.illiterate} color="red" icon={<X size={16} />} />
        </div>
      </div>

      <AnimatePresence>
        {activeTooltipNode && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm" onClick={() => setActiveTooltipNode(null)}>
            <motion.div initial={{ opacity: 0, scale: 0.9, y: 20 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-[3rem] p-0 max-w-lg w-full border border-[#f5f5f5] overflow-hidden" 
              style={{ boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)' }}
              dir="rtl" onClick={(e) => e.stopPropagation()}
            >
              <div className="relative h-56 bg-[#1a2332] overflow-hidden">
                {activeTooltipNode.data?.photos?.[0] ? (
                  <img src={activeTooltipNode.data.photos[0]} alt="" className="w-full h-full object-cover opacity-60" referrerPolicy="no-referrer" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center opacity-20"><User size={100} className="text-white" /></div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                <button onClick={() => setActiveTooltipNode(null)} className="absolute top-6 left-6 p-2 bg-white/10 hover:bg-white/20 rounded-full text-white backdrop-blur-md"><X size={20} /></button>
                <div className="absolute bottom-8 right-10">
                  <h3 className="text-3xl font-black text-[#171717] font-amiri mb-1">{activeTooltipNode.name}</h3>
                  <p className="text-amber-400 text-sm font-black uppercase tracking-widest">{activeTooltipNode.data?.profession || activeTooltipNode.type}</p>
                </div>
              </div>
              <div className="p-10 space-y-8">
                 <div className="grid grid-cols-2 gap-4">
                    <div className="p-5 bg-neutral-50 rounded-3xl border border-neutral-100 text-center">
                       <p className="text-[10px] font-black text-[#a3a3a3] uppercase mb-1">المستوى التعليمي</p>
                       <p className="text-md font-bold text-neutral-900">{activeTooltipNode.data?.educationLevel || '-'}</p>
                    </div>
                    <div className="p-5 bg-neutral-50 rounded-3xl border border-neutral-100 text-center">
                       <p className="text-[10px] font-black text-[#a3a3a3] uppercase mb-1">تاريخ الميلاد</p>
                       <p className="text-md font-bold text-neutral-900">{activeTooltipNode.data?.dateOfBirth || '-'}</p>
                    </div>
                 </div>
                 <div className="flex flex-col gap-3">
                    {activeTooltipNode.type === 'individual' && (
                      <button onClick={() => navigate(`/member-profile/${activeTooltipNode.id}`)} className="w-full py-4 bg-neutral-900 text-white rounded-2xl font-black shadow-lg hover:bg-black transition-all">الملف الكامل</button>
                    )}
                    <button onClick={() => handleAddFromTree(activeTooltipNode)} className="w-full py-4 bg-emerald-600 text-white rounded-2xl font-black shadow-lg hover:bg-emerald-700 transition-all flex items-center justify-center gap-2">
                       <Plus size={20} /> إضافة ابن
                    </button>
                 </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {isExporting && (
          <motion.div 
            initial={{ opacity: 0 }} 
            animate={{ opacity: 1 }} 
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[200] bg-[#1a2332]/80 backdrop-blur-md flex flex-col items-center justify-center text-white"
          >
            <div className="w-24 h-24 border-4 border-[#b8860b] border-t-transparent rounded-full animate-spin mb-6" />
            <h3 className="text-2xl font-black font-amiri mb-2">جاري تصدير الشجرة...</h3>
            <p className="text-[#a3a3a3] font-bold">يرجى الانتظار، قد يستغرق ذلك بضع ثوانٍ</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function StatSquare({ label, value, color, icon }: any) {
  const colors: any = { 
    indigo: { bg: '#eef2ff', text: '#4f46e5', border: '#e0e7ff' }, 
    blue: { bg: '#eff6ff', text: '#2563eb', border: '#dbeafe' }, 
    emerald: { bg: '#ecfdf5', text: '#059669', border: '#d1fae5' }, 
    red: { bg: '#fef2f2', text: '#dc2626', border: '#fee2e2' }, 
    rose: { bg: '#fff1f2', text: '#e11d48', border: '#ffe4e6' }, 
    neutral: { bg: '#fafafa', text: '#525252', border: '#f5f5f5' } 
  };
  const c = colors[color];
  return (
    <div 
      className="p-5 rounded-3xl border flex flex-col gap-2 transition-all"
      style={{ backgroundColor: c.bg, color: c.text, borderColor: c.border, boxShadow: '0 1px 2px 0 rgba(0, 0, 0, 0.05)' }}
    >
       <div className="flex items-center justify-between opacity-70">
          <span className="text-[10px] font-black uppercase">{label}</span>
          {icon}
       </div>
       <span className="text-3xl font-black leading-none">{value}</span>
    </div>
  );
}
