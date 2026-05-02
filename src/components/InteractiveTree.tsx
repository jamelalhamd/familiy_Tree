import React, { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { collection, onSnapshot, query, where, db, auth, doc, updateDoc, getDoc, handleFirestoreError, OperationType, onAuthStateChanged } from '../firebase';
import { Individual, FamilyTreeModel, UserProfile } from '../types';
import { Search, ZoomIn, ZoomOut, Maximize2, TreePine, Filter, X, User, Briefcase, GraduationCap, Users, Plus, Minus, Download, FileImage, FileText, ArrowUpDown, ChevronDown, UserPlus, Home, LayoutDashboard, SlidersHorizontal, RotateCcw, Upload } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import Tippy from '@tippyjs/react';
import 'tippy.js/dist/tippy.css';
import 'tippy.js/animations/shift-away.css';
import { jsPDF } from 'jspdf';

// --- Vertical Tree Types ---
type VNodeType = 'tribe' | 'clan' | 'branch' | 'family' | 'individual';

// Returns true when the node already has a parent assigned (so "Add Father" should be hidden)
const nodeHasFather = (node: VHierarchyNode): boolean => {
  const d = node.data;
  switch (node.type) {
    case 'individual': return !!d?.fatherId;
    case 'family':     return !!d?.branchId;
    case 'branch':     return !!d?.clanId;
    case 'clan':       return !!d?.tribeId;
    case 'tribe':      return true; // tribes are root entities — no parent concept
    default:           return true;
  }
};

interface VHierarchyNode {
  id: string;
  name: string;
  type: VNodeType;
  data: any;
  children: VHierarchyNode[];
  depth: number;
}

interface TreeCustomization {
  // Background
  bgColor: string;
  bgStyle: 'parchment' | 'solid' | 'gradient';
  bgGradientEnd: string;
  // Hierarchy nodes
  hierBg: string;
  hierBorder: string;
  accentColor: string;
  nodeStyle: 'flat' | 'gradient' | 'glass';
  // Decorations
  islamicDecor: boolean;
  showBismillah: boolean;
  showHierPhoto: boolean;
  // Individual nodes
  indMaleBg: string;
  indFemaleBg: string;
  indMaleRing: string;
  indFemaleRing: string;
  // Lines
  lineColor: string;
  lineWidth: number;
  lineStyle: 'solid' | 'dashed' | 'dotted';
  // Background image
  bgImage: string;
  // Box sizing
  hierScale: number;
  indScale: number;
  // Typography
  hierFontColor: string;
  indFontColor: string;
  hierFontSizePct: number;
  indFontSizePct: number;
  // Layout (export spacing)
  hGap: number;
  vGap: number;
  showTypeLabel: boolean;
  showProfession: boolean;
  // Node shape & map overlay
  nodeShape: 'rect' | 'diamond' | 'oval';
  bgMapOverlay: boolean;
}

const DEFAULT_CUSTOMIZATION: TreeCustomization = {
  bgColor: '#fdf6e3', bgStyle: 'parchment', bgGradientEnd: '#f4e5c2',
  hierBg: '#1a2332', hierBorder: '#2d3a4f', accentColor: '#b8860b',
  nodeStyle: 'flat', islamicDecor: false, showBismillah: false, showHierPhoto: false,
  indMaleBg: '#1e293b', indFemaleBg: '#f43f5e', indMaleRing: '#818cf8', indFemaleRing: '#fb7185',
  lineColor: '#3b6fd4', lineWidth: 5, lineStyle: 'solid',
  bgImage: '', hierScale: 1, indScale: 1,
  hierFontColor: '#ffffff', indFontColor: '#ffffff',
  hierFontSizePct: 100, indFontSizePct: 250,
  hGap: 120, vGap: 200, showTypeLabel: true, showProfession: true,
  nodeShape: 'rect', bgMapOverlay: false,
};

const PRESETS: Record<string, TreeCustomization> = {
  heritage: DEFAULT_CUSTOMIZATION,
  midnight: {
    ...DEFAULT_CUSTOMIZATION, bgColor: '#0f172a', bgStyle: 'solid', bgGradientEnd: '#1e293b',
    hierBg: '#1e293b', hierBorder: '#334155', accentColor: '#818cf8', nodeStyle: 'gradient',
    indMaleBg: '#1e1b4b', indFemaleBg: '#831843', indMaleRing: '#818cf8', indFemaleRing: '#f472b6',
    lineColor: '#6366f1', lineWidth: 3
  },
  forest: {
    ...DEFAULT_CUSTOMIZATION, bgColor: '#f0fdf4', bgStyle: 'parchment', bgGradientEnd: '#dcfce7',
    hierBg: '#14532d', hierBorder: '#166534', accentColor: '#22c55e', nodeStyle: 'gradient',
    islamicDecor: true,
    indMaleBg: '#166534', indFemaleBg: '#9f1239', indMaleRing: '#4ade80', indFemaleRing: '#f472b6',
    lineColor: '#16a34a', lineWidth: 4
  },
  desert: {
    ...DEFAULT_CUSTOMIZATION, bgColor: '#fef9c3', bgStyle: 'parchment', bgGradientEnd: '#fde68a',
    hierBg: '#78350f', hierBorder: '#92400e', accentColor: '#f59e0b', nodeStyle: 'gradient',
    islamicDecor: true, showBismillah: true,
    indMaleBg: '#451a03', indFemaleBg: '#881337', indMaleRing: '#fbbf24', indFemaleRing: '#f9a8d4',
    lineColor: '#d97706', lineWidth: 4
  },
  heritageMap: {
    ...DEFAULT_CUSTOMIZATION,
    bgColor: '#f2e4c4', bgStyle: 'parchment', bgGradientEnd: '#ddc99a',
    hierBg: '#7a1010', hierBorder: '#c8a02a', accentColor: '#c8a02a', nodeStyle: 'gradient',
    islamicDecor: true, showBismillah: true, bgMapOverlay: true,
    indMaleBg: '#2c1a08', indFemaleBg: '#5c1a2a', indMaleRing: '#c8a02a', indFemaleRing: '#c8a02a',
    lineColor: '#5c3a1e', lineWidth: 2, lineStyle: 'solid',
    hierFontColor: '#f5e6c8', indFontColor: '#f5e6c8',
    nodeShape: 'diamond', hGap: 160, vGap: 240,
  },
};

function lightenHex(hex: string, amt: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, (n >> 16) + amt);
  const g = Math.min(255, ((n >> 8) & 0xff) + amt);
  const b = Math.min(255, (n & 0xff) + amt);
  return '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');
}

function makeLineBg(color: string, style: 'solid' | 'dashed' | 'dotted', dir: 'h' | 'v'): string {
  if (style === 'solid') return color;
  const [dash, gap] = style === 'dashed' ? [10, 8] : [4, 6];
  const d = dir === 'v' ? 'to bottom' : 'to right';
  return `repeating-linear-gradient(${d}, ${color} 0px, ${color} ${dash}px, transparent ${dash}px, transparent ${dash + gap}px)`;
}

const IslamicOrnament = ({ color, opacity = 0.4 }: { color: string; opacity?: number }) => (
  <svg width="120" height="14" viewBox="0 0 120 14" style={{ display: 'block', margin: '2px auto', opacity }}>
    <line x1="0" y1="7" x2="46" y2="7" stroke={color} strokeWidth="0.9" />
    <polygon points="60,1 67,7 60,13 53,7" fill={color} />
    <circle cx="60" cy="7" r="2.8" fill="none" stroke={color} strokeWidth="0.9" opacity={0.6} />
    <polygon points="18,5 20,7 18,9 16,7" fill={color} opacity={0.55} />
    <polygon points="102,5 104,7 102,9 100,7" fill={color} opacity={0.55} />
    <line x1="74" y1="7" x2="120" y2="7" stroke={color} strokeWidth="0.9" />
  </svg>
);

// River/map overlay — winding river for heritage map style
const VT_MapRiverOverlay = `url("data:image/svg+xml,%3Csvg width='600' height='1000' viewBox='0 0 600 1000' xmlns='http://www.w3.org/2000/svg'%3E%3Cpath d='M300,0 C240,120 380,230 290,400 C200,570 390,660 300,850 C240,960 300,1000 300,1000' stroke='%237ab8c8' stroke-width='110' fill='none' stroke-linecap='round' opacity='0.28'/%3E%3Cpath d='M300,0 C240,120 380,230 290,400 C200,570 390,660 300,850 C240,960 300,1000 300,1000' stroke='%23b2d8e8' stroke-width='65' fill='none' stroke-linecap='round' opacity='0.20'/%3E%3Cpath d='M300,0 C240,120 380,230 290,400 C200,570 390,660 300,850 C240,960 300,1000 300,1000' stroke='%23d8eef6' stroke-width='28' fill='none' stroke-linecap='round' opacity='0.14'/%3E%3C/svg%3E")`;

const VT_IslamicPattern = `url("data:image/svg+xml,%3Csvg width='160' height='160' viewBox='0 0 160 160' xmlns='http://www.w3.org/2000/svg'%3E%3Crect width='160' height='160' fill='%23fdf6e3'/%3E%3Cpolygon points='80,25 89,59 119,41 101,71 135,80 101,89 119,119 89,101 80,135 71,101 41,119 59,89 25,80 59,71 41,41 71,59' fill='%23b8860b' fill-opacity='0.07' stroke='%23b8860b' stroke-width='1.6' opacity='0.45'/%3E%3Cpolygon points='89,59 101,71 101,89 89,101 71,101 59,89 59,71 71,59' fill='%23b8860b' fill-opacity='0.05' stroke='%23b8860b' stroke-width='1' opacity='0.35'/%3E%3Cline x1='80' y1='0' x2='80' y2='25' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='80' y1='135' x2='80' y2='160' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='0' y1='80' x2='25' y2='80' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='135' y1='80' x2='160' y2='80' stroke='%23a0720a' stroke-width='0.8' opacity='0.35'/%3E%3Cline x1='0' y1='0' x2='41' y2='41' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='160' y1='0' x2='119' y2='41' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='160' y1='160' x2='119' y2='119' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Cline x1='0' y1='160' x2='41' y2='119' stroke='%23b8860b' stroke-width='0.7' opacity='0.22'/%3E%3Ccircle cx='80' cy='80' r='6' fill='%23b8860b' fill-opacity='0.3'/%3E%3Ccircle cx='80' cy='80' r='12' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.22'/%3E%3Ccircle cx='0' cy='0' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='160' cy='0' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='160' cy='160' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Ccircle cx='0' cy='160' r='24' fill='none' stroke='%23b8860b' stroke-width='1' opacity='0.18'/%3E%3Cpolygon points='0,0 8,20 20,8' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='160,0 152,20 140,8' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='160,160 152,140 140,152' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3Cpolygon points='0,160 8,140 20,152' fill='none' stroke='%23b8860b' stroke-width='0.6' opacity='0.14'/%3E%3C/svg%3E")`;

const VTreeCard = React.memo(({
  node, onToggleChildren, onToggleFocus, onSelect, onAdd, isExpanded, isFocused, C,
}: {
  node: VHierarchyNode;
  onToggleChildren: () => void;
  onToggleFocus: () => void;
  onSelect: (node: VHierarchyNode) => void;
  onAdd: (node: VHierarchyNode) => void;
  isExpanded: boolean;
  isFocused: boolean;
  C: TreeCustomization;
}) => {
  const isIndividual = node.type === 'individual';
  const indData = isIndividual ? node.data : null;
  const hasChildren = node.children.length > 0;
  const lbg = (dir: 'h' | 'v') => makeLineBg(C.lineColor, C.lineStyle, dir);

  if (!isIndividual) {
    const label = node.type === 'tribe' ? 'قبيلة' : node.type === 'clan' ? 'عشيرة' : node.type === 'branch' ? 'فخذ' : 'أسرة';
    const hierPhoto = C.showHierPhoto ? (node.data?.photo || node.data?.imageUrl || node.data?.photoURL) as string | undefined : undefined;
    const nodeBg = C.nodeStyle === 'gradient'
      ? `linear-gradient(145deg, ${C.hierBg} 0%, ${lightenHex(C.hierBg, 22)} 100%)`
      : C.nodeStyle === 'glass' ? `${C.hierBg}dd` : C.hierBg;
    const glassProps = C.nodeStyle === 'glass' ? { backdropFilter: 'blur(10px)', WebkitBackdropFilter: 'blur(10px)' } : {};

    const hierW = Math.round(340 * C.hierScale);
    const hierFontSz = Math.round(32 * C.hierFontSizePct / 100);

    // ── Diamond node ───────────────────────────────────────────────────────
    if (C.nodeShape === 'diamond') {
      const dW = hierW;
      const dH = Math.round(dW * 0.56);
      const nameFontSz = Math.max(10, Math.round(19 * C.hierFontSizePct / 100));
      const fillBg = C.nodeStyle === 'gradient'
        ? `linear-gradient(135deg, ${C.hierBg} 0%, ${lightenHex(C.hierBg, 30)} 100%)`
        : C.hierBg;
      return (
        <div className="relative flex flex-col items-center">
          {/* Ancestor toggle — top edge of node */}
          <button onClick={(e) => { e.stopPropagation(); onToggleFocus(); }}
            style={{
              position: 'absolute', top: -20, left: '50%', transform: 'translateX(-50%)',
              zIndex: 20, width: 40, height: 40, flexShrink: 0, borderRadius: '50%', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isFocused ? '#7c3aed' : '#374151', color: '#fff',
              border: `3px solid ${isFocused ? '#c4b5fd' : '#6b7280'}`,
              boxShadow: isFocused ? '0 0 18px #7c3aed55, 0 3px 10px rgba(0,0,0,0.55)' : '0 2px 8px rgba(0,0,0,0.35)',
              transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
            }}
            title={isFocused ? 'إظهار الأسلاف' : 'إخفاء الأسلاف'}>
            {isFocused ? <Plus size={22} /> : <Minus size={22} />}
          </button>
          <div className="relative cursor-pointer select-none node-box" style={{ width: dW, height: dH }}
            onClick={() => onSelect(node)}>
            {/* Border diamond */}
            <div style={{
              position: 'absolute', inset: 0,
              clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
              background: isFocused ? C.accentColor : C.hierBorder,
              filter: `drop-shadow(0 5px 14px rgba(0,0,0,0.45))${isFocused ? ` drop-shadow(0 0 10px ${C.accentColor})` : ''}`,
            }} />
            {/* Fill diamond */}
            <div style={{
              position: 'absolute', top: '5%', bottom: '5%', left: '2.5%', right: '2.5%',
              clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
              background: fillBg,
            }} />
            {/* Accent diamond outline glow */}
            <div style={{
              position: 'absolute', top: '3%', bottom: '3%', left: '1.5%', right: '1.5%',
              clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)',
              border: 'none', outline: 'none',
              background: `linear-gradient(135deg, ${C.accentColor}22, transparent 70%)`,
              pointerEvents: 'none',
            }} />
            {/* Text centered */}
            <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: `0 ${Math.round(dW * 0.24)}px` }}>
              {C.islamicDecor && <span style={{ color: C.accentColor, fontSize: 10, marginBottom: 2, opacity: 0.8 }}>◆</span>}
              <h3 style={{ fontFamily: 'Amiri, serif', fontSize: `${nameFontSz}px`, fontWeight: 900, color: C.hierFontColor, textAlign: 'center', margin: 0, lineHeight: 1.15, direction: 'rtl' }}>
                {node.name.length > 10 ? node.name.slice(0, 9) + '…' : node.name}
              </h3>
              {C.showTypeLabel && <span style={{ fontSize: 8, color: C.accentColor, marginTop: 2, opacity: 0.75, fontWeight: 700 }}>{label}</span>}
            </div>
            {/* Action buttons (outside diamond, top-right corner) */}
            <div style={{ position: 'absolute', top: -2, right: -2, display: 'flex', gap: 4, zIndex: 10 }}>
              <button onClick={(e) => { e.stopPropagation(); onAdd(node); }}
                style={{
                  width: 22, height: 22, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: '#10b981', color: '#fff', border: '1px solid #047857'
                }} title="إضافة">
                <Plus size={9} />
              </button>
            </div>
          </div>
          {hasChildren && (
            <button onClick={(e) => { e.stopPropagation(); onToggleChildren(); }}
              style={{
                width: 44, height: 44, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: isExpanded
                  ? 'linear-gradient(135deg,#78350f 0%,#b45309 100%)'
                  : 'linear-gradient(135deg,#14532d 0%,#16a34a 100%)',
                color: '#fff',
                border: isExpanded ? '2.5px solid #fbbf24' : '2.5px solid #4ade80',
                boxShadow: isExpanded
                  ? '0 0 0 3px rgba(180,83,9,0.18), 0 4px 16px rgba(180,83,9,0.5)'
                  : '0 0 0 3px rgba(22,163,74,0.18), 0 4px 16px rgba(22,163,74,0.5)',
                transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
              }}>
              {isExpanded ? <Minus size={20} /> : <Plus size={20} />}
            </button>
          )}
          {isExpanded && hasChildren && (
            <div style={{ width: C.lineWidth, height: 52, background: lbg('v'), borderRadius: C.lineStyle === 'solid' ? 3 : 0 }} />
          )}
        </div>
      );
    }

    return (
      <div className="relative flex flex-col items-center">
        {/* Ancestor toggle — top edge of node */}
        <button onClick={(e) => { e.stopPropagation(); onToggleFocus(); }}
          style={{
            position: 'absolute', top: -20, left: '50%', transform: 'translateX(-50%)',
            zIndex: 20, width: 40, height: 40, flexShrink: 0, borderRadius: '50%', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: isFocused ? '#7c3aed' : '#374151', color: '#fff',
            border: `3px solid ${isFocused ? '#c4b5fd' : '#6b7280'}`,
            boxShadow: isFocused ? '0 0 18px #7c3aed55, 0 3px 10px rgba(0,0,0,0.55)' : '0 2px 8px rgba(0,0,0,0.35)',
            transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
          }}
          title={isFocused ? 'إظهار الأسلاف' : 'إخفاء الأسلاف'}>
          {isFocused ? <Plus size={22} /> : <Minus size={22} />}
        </button>
        <motion.div layout whileHover={{ y: -3, transition: { duration: 0.15 } }}
          className="relative overflow-hidden cursor-pointer select-none node-box"
          style={{
            width: hierW, borderRadius: Math.round(24 * C.hierScale),
            background: nodeBg, ...glassProps,
            border: isFocused ? `2px solid ${C.accentColor}` : `2px solid ${C.hierBorder}`,
            boxShadow: isFocused
              ? `0 0 0 4px ${C.accentColor}44, 0 0 24px ${C.accentColor}22, 0 24px 48px rgba(0,0,0,0.55)`
              : '0 8px 32px rgba(0,0,0,0.42), 0 2px 8px rgba(0,0,0,0.18)',
          }}
          onClick={() => onSelect(node)}
        >
          {/* Photo background overlay */}
          {hierPhoto && (
            <div style={{ position: 'absolute', inset: 0, overflow: 'hidden', borderRadius: 22, pointerEvents: 'none', zIndex: 0 }}>
              <img src={hierPhoto} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', opacity: 0.1 }} referrerPolicy="no-referrer" />
              <div style={{ position: 'absolute', inset: 0, background: `${C.hierBg}bb` }} />
            </div>
          )}

          {/* Ambient inner glow */}
          {C.nodeStyle !== 'flat' && (
            <div style={{
              position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 0,
              background: `radial-gradient(ellipse at 50% 0%, ${C.accentColor}18 0%, transparent 65%)`
            }} />
          )}

          {/* Top accent bar */}
          <div style={{ height: 5, background: `linear-gradient(90deg, transparent 0%, ${C.accentColor} 40%, ${C.accentColor} 60%, transparent 100%)`, opacity: 0.75, position: 'relative', zIndex: 1 }} />

          {/* Action buttons */}
          <div style={{ position: 'absolute', top: 10, left: 10, display: 'flex', gap: 5, zIndex: 10 }}>
            <button onClick={(e) => { e.stopPropagation(); onAdd(node); }}
              style={{
                width: 26, height: 26, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#10b981', color: '#fff', border: '1px solid #047857', boxShadow: '0 2px 6px rgba(0,0,0,0.3)'
              }} title="إضافة">
              <Plus size={11} />
            </button>
          </div>

          {/* Islamic ornament */}
          {C.islamicDecor && <div style={{ position: 'relative', zIndex: 1 }}><IslamicOrnament color={C.accentColor} opacity={0.38} /></div>}

          {/* Name */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '8px 40px 4px', position: 'relative', zIndex: 1 }}>
            <h3 style={{
              fontFamily: 'Amiri, serif', fontSize: `${Math.max(12, hierFontSz)}px`, fontWeight: 900,
              color: C.hierFontColor, textAlign: 'center', margin: 0, lineHeight: 1.3,
              textShadow: `0 0 20px ${C.accentColor}44`
            }}>
              {node.name}
            </h3>
          </div>

          {/* Type badge */}
          <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0 12px', position: 'relative', zIndex: 1 }}>
            <span style={{
              fontSize: 10, fontWeight: 900, letterSpacing: '0.1em',
              padding: '2px 10px', borderRadius: 20,
              background: `${C.accentColor}1a`, color: C.accentColor,
              border: `1px solid ${C.accentColor}44`
            }}>
              {label}
            </span>
          </div>
        </motion.div>

        {/* Expand toggle */}
        {hasChildren && (
          <button onClick={(e) => { e.stopPropagation(); onToggleChildren(); }}
            style={{
              width: 44, height: 44, marginTop: 0, borderRadius: '50%', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isExpanded
                ? 'linear-gradient(135deg,#78350f 0%,#b45309 100%)'
                : 'linear-gradient(135deg,#14532d 0%,#16a34a 100%)',
              color: '#fff',
              border: isExpanded ? '2.5px solid #fbbf24' : '2.5px solid #4ade80',
              boxShadow: isExpanded
                ? '0 0 0 3px rgba(180,83,9,0.18), 0 4px 16px rgba(180,83,9,0.5)'
                : '0 0 0 3px rgba(22,163,74,0.18), 0 4px 16px rgba(22,163,74,0.5)',
              transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
            }}>
            {isExpanded ? <Minus size={20} /> : <Plus size={20} />}
          </button>
        )}
        {isExpanded && hasChildren && (
          <div style={{ width: C.lineWidth, height: 64, background: lbg('v'), borderRadius: C.lineStyle === 'solid' ? 3 : 0 }} />
        )}
      </div>
    );
  }

  // Individual node
  const isFemale = indData?.gender === 'female';
  const isSheikhTribe = indData?.designation === 'tribe_head';
  const isSheikhClan  = indData?.designation === 'clan_head';
  const isSheikh = isSheikhTribe || isSheikhClan;
  const SHEIKH_RING = '#f59e0b';
  const SHEIKH_BG   = '#78350f';
  const SHEIKH_BG2  = '#b45309';

  const ringColor = isSheikh ? SHEIKH_RING : isFemale ? C.indFemaleRing : C.indMaleRing;
  const baseBg = isFemale ? C.indFemaleBg : C.indMaleBg;
  const cardBg = isSheikh
    ? C.nodeStyle === 'gradient'
      ? `linear-gradient(145deg, ${SHEIKH_BG} 0%, ${SHEIKH_BG2} 100%)`
      : SHEIKH_BG
    : C.nodeStyle === 'gradient'
      ? `linear-gradient(145deg, ${baseBg} 0%, ${lightenHex(baseBg, 18)} 100%)`
      : baseBg;
  const cardBdr = isSheikh ? '#fbbf24' : isFemale ? `${C.indFemaleRing}66` : C.hierBorder;

  const indAvatarSz = Math.round(144 * C.indScale);
  const indCardW = Math.round(310 * C.indScale);
  const indCardMinH = Math.round(120 * C.indScale);
  const indFontSz = Math.round(28 * C.indFontSizePct / 100);

  // ── Oval individual node (heritage map style) ──────────────────────────
  if (C.nodeShape === 'oval' || C.nodeShape === 'diamond') {
    const ovalW = indCardW;
    const ovalH = Math.round(indCardMinH * 0.72);
    const ovalFontSz = Math.max(10, Math.round(18 * C.indFontSizePct / 100));
    const ovalBg = isSheikh ? SHEIKH_BG : isFemale ? C.indFemaleBg : C.indMaleBg;
    const ovalBorder = isSheikh ? SHEIKH_RING : isFemale ? C.indFemaleRing : C.indMaleRing;
    return (
      <div className="relative flex flex-col items-center">
        {/* Ancestor toggle — top edge of node */}
        <button onClick={(e) => { e.stopPropagation(); onToggleFocus(); }}
          style={{
            position: 'absolute', top: -20, left: '50%', transform: 'translateX(-50%)',
            zIndex: 20, width: 40, height: 40, flexShrink: 0, borderRadius: '50%', cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            background: isFocused ? '#7c3aed' : '#374151', color: '#fff',
            border: `3px solid ${isFocused ? '#c4b5fd' : '#6b7280'}`,
            boxShadow: isFocused ? '0 0 18px #7c3aed55, 0 3px 10px rgba(0,0,0,0.55)' : '0 2px 8px rgba(0,0,0,0.35)',
            transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
          }}
          title={isFocused ? 'إظهار الأسلاف' : 'إخفاء الأسلاف'}>
          {isFocused ? <Plus size={22} /> : <Minus size={22} />}
        </button>
        <div className="relative cursor-pointer select-none node-box" style={{ width: ovalW, height: ovalH }}
          onClick={() => onSelect(node)}>
          {/* Oval pill background */}
          <div style={{
            position: 'absolute', inset: 0, borderRadius: ovalH / 2,
            background: C.nodeStyle === 'gradient'
              ? `linear-gradient(135deg, ${ovalBg} 0%, ${lightenHex(ovalBg, 22)} 100%)`
              : ovalBg,
            border: `3px solid ${ovalBorder}`,
            boxShadow: `0 4px 16px rgba(0,0,0,0.35), 0 0 0 1px ${ovalBorder}22`,
          }} />
          {/* Accent bar */}
          <div style={{
            position: 'absolute', top: 0, left: '10%', right: '10%', height: 3, borderRadius: '999px 999px 0 0',
            background: `linear-gradient(90deg, transparent, ${C.accentColor}, transparent)`, opacity: 0.7
          }} />
          {/* Content */}
          <div style={{ position: 'absolute', inset: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: `0 ${Math.round(ovalW * 0.10)}px` }}>
            <h3 style={{ fontFamily: 'Amiri, serif', fontSize: `${ovalFontSz}px`, fontWeight: 900, color: C.indFontColor, textAlign: 'center', margin: 0, lineHeight: 1.15, direction: 'rtl' }}>
              {node.name.split(' ')[0]}
            </h3>
            {C.showProfession && indData?.profession && (
              <p style={{ fontSize: Math.max(7, Math.round(9 * C.indFontSizePct / 100)), opacity: 0.65, marginTop: 2, color: C.indFontColor, fontWeight: 600 }}>
                {indData.profession}
              </p>
            )}
          </div>
          {/* Sheikh badge */}
          {isSheikh && (
            <div style={{
              position: 'absolute', top: -11, left: '50%', transform: 'translateX(-50%)',
              background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff',
              fontSize: 9, fontWeight: 900, padding: '2px 8px', borderRadius: 999,
              whiteSpace: 'nowrap', zIndex: 15, border: '1px solid #fbbf24',
              boxShadow: '0 2px 8px rgba(245,158,11,0.55)',
            }}>
              ⭐ {isSheikhTribe ? 'شيخ قبيلة' : 'شيخ عشيرة'}
            </div>
          )}
          {/* Action buttons */}
          <div style={{ position: 'absolute', top: -2, right: -2, display: 'flex', gap: 3, zIndex: 10 }}>
            <button onClick={(e) => { e.stopPropagation(); onAdd(node); }}
              style={{
                width: 20, height: 20, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#059669', color: '#fff', border: 'none'
              }} title="إضافة ابن">
              <Plus size={8} />
            </button>
          </div>
        </div>
        {hasChildren && (
          <button onClick={(e) => { e.stopPropagation(); onToggleChildren(); }}
            style={{
              position: 'absolute', bottom: -22, width: 44, height: 44, borderRadius: '50%', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isExpanded ? '#1e293b' : '#16a34a', color: '#fff',
              border: `3px solid ${isExpanded ? '#475569' : '#4ade80'}`,
              boxShadow: isExpanded ? '0 2px 10px rgba(0,0,0,0.45)' : '0 4px 18px #16a34a66',
              transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
            }}>
            {isExpanded ? <Minus size={20} /> : <Plus size={20} />}
          </button>
        )}
        {isExpanded && hasChildren && (
          <div style={{ width: C.lineWidth, height: 70, background: lbg('v'), borderRadius: C.lineStyle === 'solid' ? 3 : 0, marginTop: 22 }} />
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col items-center">
      {/* Ancestor toggle — top edge of node */}
      <button onClick={(e) => { e.stopPropagation(); onToggleFocus(); }}
        style={{
          position: 'absolute', top: -20, left: '50%', transform: 'translateX(-50%)',
          zIndex: 20, width: 40, height: 40, flexShrink: 0, borderRadius: '50%', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          background: isFocused ? '#7c3aed' : '#374151', color: '#fff',
          border: `3px solid ${isFocused ? '#c4b5fd' : '#6b7280'}`,
          boxShadow: isFocused ? '0 0 18px #7c3aed55, 0 3px 10px rgba(0,0,0,0.55)' : '0 2px 8px rgba(0,0,0,0.35)',
          transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
        }}
        title={isFocused ? 'إظهار الأسلاف' : 'إخفاء الأسلاف'}>
        {isFocused ? <Plus size={22} /> : <Minus size={22} />}
      </button>
      <motion.div layout className="relative flex flex-col items-center cursor-pointer" onClick={() => onSelect(node)}>

        {/* Sheikh badge above avatar */}
        {isSheikh && (
          <div style={{
            background: 'linear-gradient(135deg,#f59e0b,#d97706)', color: '#fff',
            fontSize: 10, fontWeight: 900, padding: '3px 10px', borderRadius: 999,
            whiteSpace: 'nowrap', marginBottom: 6, border: '1.5px solid #fbbf24',
            boxShadow: '0 2px 10px rgba(245,158,11,0.6)',
          }}>
            ⭐ {isSheikhTribe ? 'شيخ قبيلة' : 'شيخ عشيرة'}
          </div>
        )}
        {/* Avatar circle */}
        <div style={{
          position: 'relative', width: indAvatarSz, height: indAvatarSz, borderRadius: '50%', overflow: 'hidden',
          border: `5px solid ${ringColor}`, marginBottom: 8, backgroundColor: '#fff',
          boxShadow: isSheikh
            ? `0 8px 28px rgba(0,0,0,0.28), 0 0 0 4px #f59e0b66, 0 0 24px #f59e0b44`
            : `0 8px 28px rgba(0,0,0,0.28), 0 0 0 2px ${ringColor}22`
        }}>
          {indData?.photos?.[0]
            ? <img src={indData.photos[0]} alt={node.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} referrerPolicy="no-referrer" />
            : <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 0.35, color: '#333' }}>
              <User size={52} />
            </div>}
          {/* Ring shimmer */}
          <div style={{
            position: 'absolute', inset: 0, borderRadius: '50%', pointerEvents: 'none',
            background: `radial-gradient(circle at 35% 30%, rgba(255,255,255,0.18) 0%, transparent 55%)`
          }} />
          {/* Action buttons */}
          <div style={{ position: 'absolute', top: 4, right: 4, display: 'flex', flexDirection: 'column', gap: 3 }}>
            <button onClick={(e) => { e.stopPropagation(); onAdd(node); }}
              style={{
                width: 24, height: 24, borderRadius: '50%', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
                background: '#059669', color: '#fff', border: '1px solid #047857', boxShadow: '0 2px 6px rgba(0,0,0,0.4)'
              }} title="إضافة ابن">
              <Plus size={10} />
            </button>
          </div>
        </div>

        {/* Name card */}
        <div className="node-box" style={{
          width: indCardW, minHeight: indCardMinH, borderRadius: Math.round(20 * C.indScale), overflow: 'hidden',
          background: cardBg, border: `2px solid ${cardBdr}`,
          boxShadow: `0 8px 24px rgba(0,0,0,0.3), 0 0 0 1px ${ringColor}22`, color: '#fff', position: 'relative'
        }}>
          {/* Accent bar */}
          <div style={{ height: 4, background: `linear-gradient(90deg, transparent, ${C.accentColor}, transparent)`, opacity: 0.6 }} />
          {C.islamicDecor && <IslamicOrnament color={C.accentColor} opacity={0.22} />}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: C.islamicDecor ? '4px 16px 12px' : '8px 16px 12px' }}>
            <h3 style={{
              fontFamily: 'Amiri, serif', fontSize: `${Math.max(10, indFontSz)}px`, fontWeight: 900,
              color: C.indFontColor, textAlign: 'center', margin: 0, lineHeight: 1.2
            }}>
              {node.name.split(' ')[0]}
            </h3>
            {C.showProfession && indData?.profession && (
              <p style={{ fontSize: Math.max(8, Math.round(10 * C.indFontSizePct / 100)), opacity: 0.62, marginTop: 4, fontWeight: 600, letterSpacing: '0.04em', color: C.indFontColor }}>
                {indData.profession}
              </p>
            )}
          </div>
          {/* Inner shimmer */}
          <div style={{
            position: 'absolute', inset: 0, pointerEvents: 'none',
            background: 'radial-gradient(ellipse at 50% 0%, rgba(255,255,255,0.08) 0%, transparent 60%)'
          }} />
        </div>

        {/* Expand toggle */}
        {hasChildren && (
          <button onClick={(e) => { e.stopPropagation(); onToggleChildren(); }}
            style={{
              position: 'absolute', bottom: -22, width: 44, height: 44, borderRadius: '50%', cursor: 'pointer',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: isExpanded ? '#1e293b' : '#16a34a', color: '#fff',
              border: `3px solid ${isExpanded ? '#475569' : '#4ade80'}`,
              boxShadow: isExpanded ? '0 2px 10px rgba(0,0,0,0.45)' : '0 4px 18px #16a34a66',
              transition: 'background 0.2s, border-color 0.2s, box-shadow 0.2s',
            }}>
            {isExpanded ? <Minus size={20} /> : <Plus size={20} />}
          </button>
        )}
      </motion.div>
      {isExpanded && hasChildren && (
        <div style={{
          width: C.lineWidth, height: 80, background: lbg('v'),
          borderRadius: C.lineStyle === 'solid' ? 3 : 0, marginTop: 18
        }} />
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
  C: TreeCustomization;
  key?: React.Key;
}

const VRecursiveNode = ({ node, expandedMap, focusedNodeId, onToggleChildren, onToggleFocus, onSelect, onAdd, C }: VRecursiveNodeProps) => {
  const isExpanded = expandedMap[node.id];
  const lbg = (dir: 'h' | 'v') => makeLineBg(C.lineColor, C.lineStyle, dir);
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
        C={C}
      />
      <AnimatePresence initial={false}>
        {isExpanded && node.children.length > 0 && (
          <motion.div
            key={`children-${node.id}`}
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.22, ease: 'easeOut' }}
            className="flex justify-center gap-20 pt-16 relative"
          >
            {node.children.length > 1 && (
              <div className="absolute top-0 left-1/2 -translate-x-1/2"
                style={{
                  width: `calc(100% - ${node.children[0]?.type === 'individual' ? 310 : 340}px)`,
                  height: C.lineWidth, background: lbg('h')
                }} />
            )}
            {node.children.map((child) => (
              <div key={child.id} className="relative">
                {/* vertical line from horizontal bar to child */}
                <div className="absolute -top-16 left-1/2 -translate-x-1/2"
                  style={{ width: C.lineWidth, height: 64, background: lbg('v') }} />
                <VRecursiveNode key={child.id} node={child} expandedMap={expandedMap}
                  focusedNodeId={focusedNodeId} onToggleChildren={onToggleChildren}
                  onToggleFocus={onToggleFocus} onSelect={onSelect} onAdd={onAdd} C={C} />
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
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
  const [addFatherCtx, setAddFatherCtx] = useState<{
    node: VHierarchyNode;
    step: 'type' | 'mode' | 'existing';
    selectedType: VNodeType | null;
    search: string;
    cascadeTribeId: string;
    cascadeClanId: string;
    cascadeBranchId: string;
    cascadeFamilyId: string;
  } | null>(null);
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const saved = localStorage.getItem('vt_tree_expanded');
    return saved ? JSON.parse(saved) : {};
  });

  useEffect(() => {
    localStorage.setItem('vt_tree_expanded', JSON.stringify(expanded));
  }, [expanded]);
  const [isExporting, setIsExporting] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [exportOrientation, setExportOrientation] = useState<'portrait' | 'landscape'>('landscape');
  const [exportFormat, setExportFormat] = useState<'jpg' | 'pdf'>('pdf');
  const [showCustomize, setShowCustomize] = useState(false);
  const [customization, setCustomization] = useState<TreeCustomization>(() => {
    try {
      const s = localStorage.getItem('vt_tree_customization');
      if (!s) return DEFAULT_CUSTOMIZATION;
      const saved = JSON.parse(s) as Record<string, unknown>;
      // Migrate old bgPattern boolean → bgStyle
      if ('bgPattern' in saved && !('bgStyle' in saved)) {
        saved.bgStyle = saved.bgPattern ? 'parchment' : 'solid';
        delete saved.bgPattern;
      }
      return { ...DEFAULT_CUSTOMIZATION, ...saved } as TreeCustomization;
    } catch { return DEFAULT_CUSTOMIZATION; }
  });
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(() => {
    return localStorage.getItem('vt_tree_focused_node');
  });
  const [isAuthReady, setIsAuthReady] = useState(false);
  const [zoomScale, setZoomScale] = useState(() => {
    const saved = localStorage.getItem('vt_tree_zoom');
    return saved ? parseFloat(saved) : 0.1;
  });

  useEffect(() => {
    if (selectedNodeId) localStorage.setItem('vt_tree_focused_node', selectedNodeId);
    else localStorage.removeItem('vt_tree_focused_node');
  }, [selectedNodeId]);

  useEffect(() => {
    localStorage.setItem('vt_tree_zoom', zoomScale.toString());
  }, [zoomScale]);

  useEffect(() => {
    localStorage.setItem('vt_tree_customization', JSON.stringify(customization));
  }, [customization]);
  const [isDragging, setIsDragging] = useState(false);
  const [startX, setStartX] = useState(0);
  const [startY, setStartY] = useState(0);
  const [scrollLeft, setScrollLeft] = useState(0);
  const [scrollTop, setScrollTop] = useState(0);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const vtTreeContentRef = useRef<HTMLDivElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);
  const savedTreeScroll = useRef<{ left: number; top: number } | null>(null);
  const hasInitialCentered = useRef(false);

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

  // Reset zoom to 0.1 and scroll to root node (centered horizontally, top vertically)
  const centerOnRoot = useCallback(() => {
    setZoomScale(0.1);
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const content = vtTreeContentRef.current;
      if (!container || !content) return;

      const firstNode = content.querySelector('.node-box');
      if (firstNode) {
        const nodeRect = firstNode.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const scrollLeft = container.scrollLeft + (nodeRect.left + nodeRect.width / 2) - (containerRect.left + containerRect.width / 2);
        container.scrollTo({ top: 0, left: scrollLeft, behavior: 'smooth' });
      } else {
        const centerScrollLeft = Math.max(0, (content.scrollWidth - container.clientWidth) / 2);
        container.scrollTo({ top: 0, left: centerScrollLeft, behavior: 'smooth' });
      }
    });
  }, []);

  // Scroll viewport to root node without touching zoom or tree state
  const scrollToRoot = useCallback(() => {
    requestAnimationFrame(() => {
      const container = scrollContainerRef.current;
      const content = vtTreeContentRef.current;
      if (!container || !content) return;
      const firstNode = content.querySelector('.node-box');
      if (firstNode) {
        const nodeRect = firstNode.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();
        const left = container.scrollLeft + (nodeRect.left + nodeRect.width / 2) - (containerRect.left + containerRect.width / 2);
        container.scrollTo({ top: 0, left, behavior: 'smooth' });
      } else {
        const left = Math.max(0, (content.scrollWidth - container.clientWidth) / 2);
        container.scrollTo({ top: 0, left, behavior: 'smooth' });
      }
    });
  }, []);

  const navigate = useNavigate();

  // Wipe persisted tree state on unmount so that clicking the sidebar tree link
  // always lands at root, regardless of which page the user is coming from.
  useEffect(() => {
    return () => {
      localStorage.removeItem('vt_tree_focused_node');
      localStorage.removeItem('vt_tree_zoom');
    };
  }, []);

  // When the sidebar tree link is clicked while the tree is already mounted,
  // reset state and scroll back to root immediately.
  useEffect(() => {
    const handleReset = () => {
      setSelectedNodeId(null);
      setSearchParams(new URLSearchParams());
      centerOnRoot();
    };
    window.addEventListener('vt-reset-tree', handleReset);
    return () => window.removeEventListener('vt-reset-tree', handleReset);
  }, [centerOnRoot, setSearchParams]);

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
      nodeMap.set(n.id, n);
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

  const pageTitle = useMemo(() => {
    if (vtRootsToRender.length === 0) return '';
    const root = vtRootsToRender[0];
    const prefix = root.type === 'tribe' ? 'شجرة قبيلة' :
                   root.type === 'clan' ? 'شجرة عشيرة' :
                   root.type === 'branch' ? 'شجرة فخذ' :
                   'شجرة عائلة';
    const firstName = root.name.split(' ')[0];
    const displayName = (root.type === 'individual' || root.type === 'family')
      ? `ال${firstName}`
      : firstName;
    return `${prefix} ${displayName}`;
  }, [vtRootsToRender]);

  const exportTitle = pageTitle;

  const vtToggleChildren = useCallback((id: string) => {
    setExpanded(p => ({ ...p, [id]: !p[id] }));
    scrollToRoot();
  }, [scrollToRoot]);

  const vtToggleFocus = useCallback((id: string) => {
    setSelectedNodeId(p => p === id ? null : id);
    scrollToRoot();
  }, [scrollToRoot]);
  const handleSelectVNode = useCallback((node: VHierarchyNode) => setActiveTooltipNode(node), []);

  const saveScrollState = useCallback(() => {
    const container = scrollContainerRef.current;
    if (container) {
      sessionStorage.setItem('tree_return_scroll', JSON.stringify({ left: container.scrollLeft, top: container.scrollTop }));
    }
  }, []);

  const handleAddFromTree = useCallback((node: VHierarchyNode) => {
    saveScrollState();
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
  }, [allClans, allBranches, navigate, saveScrollState]);

  const handleAddFatherFromTree = useCallback((node: VHierarchyNode) => {
    saveScrollState();
    const d = node.data;
    const params = new URLSearchParams();
    params.set('childId', node.id);
    if (d.tribeId) params.set('tribeId', d.tribeId);
    if (d.clanId) params.set('clanId', d.clanId);
    if (d.branchId) params.set('branchId', d.branchId);
    if (d.familyId) params.set('familyId', d.familyId);
    navigate(`/add?${params.toString()}`);
  }, [navigate, saveScrollState]);

  // Navigate to create a brand-new father entity of the chosen type
  const handleNewFatherNavigate = useCallback((child: VHierarchyNode, fatherType: VNodeType) => {
    saveScrollState();
    const params = new URLSearchParams();
    params.set('childId', child.id);
    params.set('childType', child.type);
    if (fatherType === 'individual') {
      const d = child.data;
      if (d?.tribeId)  params.set('tribeId',  d.tribeId);
      if (d?.clanId)   params.set('clanId',   d.clanId);
      if (d?.branchId) params.set('branchId', d.branchId);
      if (d?.familyId) params.set('familyId', d.familyId);
      navigate(`/add?${params.toString()}`);
    } else {
      navigate(`/hierarchy/${fatherType}/new?${params.toString()}`);
    }
    setAddFatherCtx(null);
  }, [navigate, saveScrollState]);

  // Assign an existing entity as the parent of `child` in Firestore
  const handleAssignFather = useCallback(async (
    child: VHierarchyNode, fatherType: VNodeType, fatherId: string
  ) => {
    const collMap: Record<VNodeType, string> = {
      individual: 'individuals', tribe: 'tribes', clan: 'clans', branch: 'branches', family: 'families',
    };
    const fieldMap: Partial<Record<string, string>> = {
      'individual→individual': 'fatherId',
      'individual→family':     'familyId',
      'individual→branch':     'branchId',
      'individual→clan':       'clanId',
      'individual→tribe':      'tribeId',
      'clan→tribe':            'tribeId',
      'branch→clan':           'clanId',
      'family→branch':         'branchId',
    };
    const field = fieldMap[`${child.type}→${fatherType}`];
    if (!field) return;
    try {
      await updateDoc(doc(db, collMap[child.type], child.id), { [field]: fatherId });
    } catch { /* errors handled by existing Firestore rules */ }
    setAddFatherCtx(null);
  }, []);

  const downloadVTree = useCallback(async (format: 'jpg' | 'pdf', orientation: 'portrait' | 'landscape') => {
    if (vtRootsToRender.length === 0) {
      alert('لا توجد بيانات للتصدير');
      return;
    }

    setIsExporting(true);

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

      const C = customization;

      // ── Layout constants ──────────────────────────────────────────────────
      const SCALE = 2;
      const HIER_W = Math.round(340 * C.hierScale);
      const HIER_H = C.nodeShape === 'diamond'
        ? Math.round(HIER_W * 0.56)
        : Math.round(165 * C.hierScale);
      const IND_R = Math.round(72 * C.indScale);
      const IND_W = Math.round(310 * C.indScale);
      const IND_CARD_H = Math.round(135 * C.indScale);
      const IND_H = IND_R * 2 + 32 + IND_CARD_H;
      const H_GAP = C.hGap;
      const V_GAP = C.vGap;
      const PAD = 90;          // per-page padding (inside border)
      const TITLE_H = 160 + (C.showBismillah ? 80 : 0);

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

      // ── Pre-load photos ───────────────────────────────────────────────────
      const photoMap = new Map<string, HTMLImageElement>();
      const collectPhotos = (ln: LN) => {
        const url = ln.node.type === 'individual' ? (ln.node.data?.photos?.[0] as string | undefined) : undefined;
        if (url) photoMap.set(url, null as any);
        for (const ch of ln.children) collectPhotos(ch);
      };
      for (const ln of layouts) collectPhotos(ln);

      await Promise.allSettled(Array.from(photoMap.keys()).map(url =>
        new Promise<void>((res) => {
          const img = new Image(); img.crossOrigin = 'anonymous';
          img.onload = () => { photoMap.set(url, img); res(); };
          img.onerror = () => res();
          img.src = url;
        })
      ));

      // Pre-load bgImage if set
      let bgImg: HTMLImageElement | null = null;
      if (C.bgImage) {
        bgImg = await new Promise<HTMLImageElement | null>(res => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = () => res(null);
          img.src = C.bgImage;
        });
      }

      // Pre-load Islamic pattern tile
      let patternImg: HTMLImageElement | null = null;
      if (!C.bgImage && C.bgStyle !== 'solid') {
        const svgDataUrl = VT_IslamicPattern.slice(5, -2);
        patternImg = await new Promise<HTMLImageElement | null>(res => {
          const img = new Image();
          img.onload = () => res(img);
          img.onerror = () => res(null);
          img.src = svgDataUrl;
        });
      }

      // ── Background — identical to live view ───────────────────────────────
      const drawBg = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
        if (bgImg) {
          // Uploaded background image — cover fit
          const aspect = bgImg.naturalWidth / bgImg.naturalHeight;
          const canvasAspect = W / H;
          let dw = W, dh = H, dx = 0, dy = 0;
          if (aspect > canvasAspect) { dw = H * aspect; dx = -(dw - W) / 2; }
          else { dh = W / aspect; dy = -(dh - H) / 2; }
          ctx.drawImage(bgImg, dx, dy, dw, dh);
        } else {
          if (C.bgStyle === 'gradient') {
            const g = ctx.createLinearGradient(0, 0, W, H);
            g.addColorStop(0, C.bgColor); g.addColorStop(1, C.bgGradientEnd);
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = C.bgColor;
          }
          ctx.fillRect(0, 0, W, H);
          // Islamic pattern overlay (same as live view, 40% opacity)
          if (patternImg) {
            ctx.save(); ctx.globalAlpha = 0.40;
            const pat = ctx.createPattern(patternImg, 'repeat');
            if (pat) { ctx.fillStyle = pat; ctx.fillRect(0, 0, W, H); }
            ctx.restore();
          }
          // River overlay (drawn after pattern, before border)
          if (C.bgMapOverlay) drawRiver(ctx, W, H);
        }
      };

      // ── River / map overlay (heritage map style) ──────────────────────────
      const drawRiver = (ctx: CanvasRenderingContext2D, W: number, H: number) => {
        const cx = W / 2;
        ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        const drawPass = (lw: number, alpha: number, color: string) => {
          ctx.beginPath();
          ctx.moveTo(cx, 0);
          ctx.bezierCurveTo(cx - 70, H * 0.16, cx + 95, H * 0.30, cx - 15, H * 0.46);
          ctx.bezierCurveTo(cx - 110, H * 0.60, cx + 95, H * 0.74, cx, H * 0.90);
          ctx.bezierCurveTo(cx - 30, H * 0.97, cx, H, cx, H);
          ctx.globalAlpha = alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.stroke();
        };
        drawPass(100, 0.27, '#7ab8c8');
        drawPass(60, 0.18, '#b2d8e8');
        drawPass(24, 0.13, '#d8eef7');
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
        ctx.strokeStyle = '#b8860b'; ctx.lineWidth = 5; ctx.strokeRect(8, 8, W - 16, H - 16);
        ctx.strokeStyle = 'rgba(184,134,11,0.55)'; ctx.lineWidth = 1.5; ctx.strokeRect(17, 17, W - 34, H - 34);
        ctx.strokeStyle = 'rgba(184,134,11,0.28)'; ctx.lineWidth = 1; ctx.strokeRect(24, 24, W - 48, H - 48);
        ctx.strokeStyle = 'rgba(184,134,11,0.15)'; ctx.lineWidth = 1; ctx.strokeRect(32, 32, W - 64, H - 64);

        // Corner ornaments
        ctx.fillStyle = '#b8860b';
        [[17, 17], [W - 17, 17], [W - 17, H - 17], [17, H - 17]].forEach(([x, y]) => dd(x, y, 14));
        ctx.fillStyle = '#fdf6e3';
        [[17, 17], [W - 17, 17], [W - 17, H - 17], [17, H - 17]].forEach(([x, y]) => dd(x, y, 7));
        ctx.fillStyle = '#b8860b';
        [[17, 17], [W - 17, 17], [W - 17, H - 17], [17, H - 17]].forEach(([x, y]) => dd(x, y, 4));

        // Edge diamond chain — top & bottom
        ctx.fillStyle = 'rgba(184,134,11,0.40)';
        for (let ex = 52; ex < W - 42; ex += 42) { dd(ex, 17, 4); dd(ex, H - 17, 4); }
        for (let ey = 52; ey < H - 42; ey += 42) { dd(17, ey, 4); dd(W - 17, ey, 4); }

        // Decorative corner scrolls (quarter-arc lines)
        const scrollLen = 40;
        ctx.strokeStyle = 'rgba(184,134,11,0.45)'; ctx.lineWidth = 1.5;
        [[36, 36], [W - 36, 36], [W - 36, H - 36], [36, H - 36]].forEach(([x, y], i) => {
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
        ctx.arc(x + w - r, y + r, r, -Math.PI / 2, 0);
        ctx.lineTo(x + w, y + h - r);
        ctx.arc(x + w - r, y + h - r, r, 0, Math.PI / 2);
        ctx.lineTo(x + r, y + h);
        ctx.arc(x + r, y + h - r, r, Math.PI / 2, Math.PI);
        ctx.lineTo(x, y + r);
        ctx.arc(x + r, y + r, r, Math.PI, 3 * Math.PI / 2);
        ctx.closePath();
      };

      // ── Tree section renderer ─────────────────────────────────────────────
      const renderTree = (
        ctx: CanvasRenderingContext2D,
        OX: number, OY: number,
        clipTop: number, clipBot: number,
      ) => {
        // Lines pass-through (canvas clips naturally at edges)
        const drawLines = (ln: LN) => {
          if (!ln.children.length) return;
          const px = ln.cx + OX;
          const pBot = ln.cy + OY + nodeH(ln.node);
          const midY = pBot + V_GAP / 2;
          ctx.strokeStyle = C.lineColor;
          ctx.lineWidth = C.lineWidth;
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          ctx.setLineDash(C.lineStyle === 'dashed' ? [20, 12] : C.lineStyle === 'dotted' ? [5, 8] : []);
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
          ctx.setLineDash([]);
        };

        const drawNode = (ln: LN) => {
          const n = ln.node;
          const cx = ln.cx + OX;
          const cy = ln.cy + OY;
          // Skip nodes entirely outside this page's clip
          if (cy + nodeH(n) < clipTop || cy > clipBot) { for (const ch of ln.children) drawNode(ch); return; }
          ctx.save();

          if (n.type !== 'individual') {
            const bx = cx - HIER_W / 2;
            ctx.shadowColor = 'rgba(0,0,0,0.38)'; ctx.shadowBlur = 20; ctx.shadowOffsetY = 9;

            // ── Diamond node ──
            if (C.nodeShape === 'diamond') {
              const dW = HIER_W, dH = HIER_H;
              const dm = (bx2: number, cy2: number, w: number, h: number) => {
                ctx.beginPath();
                ctx.moveTo(bx2 + w / 2, cy2);
                ctx.lineTo(bx2 + w, cy2 + h / 2);
                ctx.lineTo(bx2 + w / 2, cy2 + h);
                ctx.lineTo(bx2, cy2 + h / 2);
                ctx.closePath();
              };
              // Border diamond
              dm(bx, cy, dW, dH); ctx.fillStyle = C.hierBorder; ctx.fill();
              ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
              // Fill diamond (inset ~3%)
              const ix = dW * 0.03, iy = dH * 0.05;
              if (C.nodeStyle === 'gradient') {
                const grad = ctx.createLinearGradient(bx + dW * 0.25, cy + iy, bx + dW * 0.75, cy + dH - iy);
                grad.addColorStop(0, C.hierBg); grad.addColorStop(1, lightenHex(C.hierBg, 28));
                dm(bx + ix, cy + iy, dW - ix * 2, dH - iy * 2); ctx.fillStyle = grad; ctx.fill();
              } else {
                dm(bx + ix, cy + iy, dW - ix * 2, dH - iy * 2);
                ctx.fillStyle = C.hierBg; ctx.fill();
              }
              // Accent shimmer inside diamond
              ctx.globalAlpha = 0.18;
              dm(bx + ix, cy + iy, dW - ix * 2, dH - iy * 2);
              const ag = ctx.createLinearGradient(bx, cy, bx + dW, cy + dH);
              ag.addColorStop(0, C.accentColor); ag.addColorStop(1, 'transparent');
              ctx.fillStyle = ag; ctx.fill(); ctx.globalAlpha = 1;
              // Islamic ornament (small diamond ◆ above name)
              if (C.islamicDecor) {
                ctx.fillStyle = C.accentColor; ctx.globalAlpha = 0.75; ctx.font = '600 18px sans-serif';
                ctx.textAlign = 'center'; ctx.fillText('◆', cx, cy + dH * 0.38);
                ctx.globalAlpha = 1;
              }
              // Name text
              const nm0 = n.name.length > 8 ? n.name.slice(0, 7) + '…' : n.name;
              const hierFontPx = Math.max(12, Math.round(40 * C.hierFontSizePct / 100));
              ctx.font = `bold ${hierFontPx}px ${nameFont}`; ctx.fillStyle = C.hierFontColor;
              ctx.textAlign = 'center'; ctx.direction = 'rtl';
              ctx.fillText(nm0, cx, cy + dH * 0.60 + hierFontPx * 0.35);
              // Type label inside diamond
              if (C.showTypeLabel) {
                ctx.font = `bold ${Math.max(9, Math.round(14 * C.hierFontSizePct / 100))}px ${nameFont}`;
                ctx.fillStyle = C.accentColor; ctx.globalAlpha = 0.8;
                ctx.fillText(n.type === 'tribe' ? 'قبيلة' : n.type === 'clan' ? 'عشيرة' : n.type === 'branch' ? 'فخذ' : 'أسرة', cx, cy + dH * 0.80);
                ctx.globalAlpha = 1;
              }
              ctx.restore();
              for (const ch of ln.children) drawNode(ch);
              return;
            }

            // ── Rect node (default) ──
            // Node fill — respect nodeStyle
            if (C.nodeStyle === 'gradient') {
              const grad = ctx.createLinearGradient(bx, cy, bx + HIER_W, cy + HIER_H);
              grad.addColorStop(0, C.hierBg); grad.addColorStop(1, lightenHex(C.hierBg, 22));
              rr(ctx, bx, cy, HIER_W, HIER_H, 24); ctx.fillStyle = grad; ctx.fill();
            } else {
              rr(ctx, bx, cy, HIER_W, HIER_H, 24);
              ctx.fillStyle = C.nodeStyle === 'glass' ? `${C.hierBg}dd` : C.hierBg;
              ctx.fill();
            }
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            ctx.strokeStyle = C.hierBorder; ctx.lineWidth = 2; ctx.stroke();
            // Accent bar
            const accentGrad = ctx.createLinearGradient(bx, cy, bx + HIER_W, cy);
            accentGrad.addColorStop(0, 'transparent'); accentGrad.addColorStop(0.35, C.accentColor);
            accentGrad.addColorStop(0.65, C.accentColor); accentGrad.addColorStop(1, 'transparent');
            rr(ctx, bx, cy, HIER_W, 5, 4); ctx.fillStyle = accentGrad; ctx.globalAlpha = 0.75; ctx.fill(); ctx.globalAlpha = 1;
            // Islamic ornament
            if (C.islamicDecor) {
              const oy = cy + 20;
              ctx.save(); ctx.strokeStyle = C.accentColor; ctx.fillStyle = C.accentColor; ctx.lineWidth = 1.2;
              const hw = 55;
              ctx.globalAlpha = 0.45; ctx.beginPath(); ctx.moveTo(cx - hw, oy); ctx.lineTo(cx - 11, oy); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(cx + 11, oy); ctx.lineTo(cx + hw, oy); ctx.stroke();
              ctx.globalAlpha = 0.7; ctx.beginPath(); ctx.moveTo(cx, oy - 7); ctx.lineTo(cx + 8, oy); ctx.lineTo(cx, oy + 7); ctx.lineTo(cx - 8, oy); ctx.closePath(); ctx.fill();
              ctx.globalAlpha = 0.4; ctx.beginPath(); ctx.arc(cx, oy, 3.5, 0, Math.PI * 2); ctx.stroke();
              ctx.globalAlpha = 0.38;
              const sd = hw * 0.45;
              [cx - sd, cx + sd].forEach(sx => { ctx.beginPath(); ctx.moveTo(sx, oy - 3); ctx.lineTo(sx + 3, oy); ctx.lineTo(sx, oy + 3); ctx.lineTo(sx - 3, oy); ctx.closePath(); ctx.fill(); });
              ctx.restore();
            }
            const nm0 = n.name.split(' ')[0];
            const hierFontPx = Math.round(52 * C.hierFontSizePct / 100);
            const textY = C.islamicDecor ? cy + HIER_H / 2 + 28 : cy + HIER_H / 2 + 22;
            ctx.font = `bold ${Math.max(12, hierFontPx)}px ${nameFont}`; ctx.fillStyle = C.hierFontColor;
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            ctx.fillText(nm0.length > 12 ? nm0.slice(0, 11) + '…' : nm0, cx, textY);
            // Type label
            if (C.showTypeLabel) {
              ctx.font = `bold ${Math.max(10, Math.round(18 * C.hierFontSizePct / 100))}px ${nameFont}`; ctx.fillStyle = C.accentColor; ctx.globalAlpha = 0.8;
              ctx.fillText(n.type === 'tribe' ? 'قبيلة' : n.type === 'clan' ? 'عشيرة' : n.type === 'branch' ? 'فخذ' : 'أسرة', cx, cy + HIER_H - 12);
            }
            ctx.globalAlpha = 1;

          } else {
            const isFemale = n.data?.gender === 'female';
            const isShkTribe = n.data?.designation === 'tribe_head';
            const isShkClan  = n.data?.designation === 'clan_head';
            const isSheikh   = isShkTribe || isShkClan;
            const ringColor  = isSheikh ? '#f59e0b' : isFemale ? C.indFemaleRing : C.indMaleRing;
            const cardColor  = isSheikh ? '#78350f' : isFemale ? C.indFemaleBg : C.indMaleBg;
            const circleCY = cy + IND_R;
            const cardY = cy + IND_R * 2 + 32;
            const cardX = cx - IND_W / 2;

            // ── Oval node (heritage map style) ──
            if (C.nodeShape === 'diamond' || C.nodeShape === 'oval') {
              const ovalW = IND_W, ovalH = Math.round(IND_CARD_H * 0.72);
              const ovalCX = cx, ovalCY = cy + ovalH / 2;
              ctx.shadowColor = 'rgba(0,0,0,0.35)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 6;
              if (C.nodeStyle === 'gradient') {
                const og = ctx.createLinearGradient(cx - ovalW / 2, cy, cx + ovalW / 2, cy + ovalH);
                og.addColorStop(0, cardColor); og.addColorStop(1, lightenHex(cardColor, 20));
                ctx.beginPath(); ctx.ellipse(ovalCX, ovalCY, ovalW / 2, ovalH / 2, 0, 0, Math.PI * 2);
                ctx.fillStyle = og; ctx.fill();
              } else {
                ctx.beginPath(); ctx.ellipse(ovalCX, ovalCY, ovalW / 2, ovalH / 2, 0, 0, Math.PI * 2);
                ctx.fillStyle = cardColor; ctx.fill();
              }
              ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
              ctx.strokeStyle = ringColor; ctx.lineWidth = 3; ctx.stroke();
              // Accent line at top of oval
              ctx.beginPath(); ctx.ellipse(ovalCX, ovalCY, ovalW / 2 - 1, ovalH / 2 - 1, 0, -Math.PI * 0.9, -Math.PI * 0.1);
              ctx.strokeStyle = C.accentColor; ctx.lineWidth = 2.5; ctx.globalAlpha = 0.65; ctx.stroke(); ctx.globalAlpha = 1;
              // Name text
              const fn0 = n.name.split(' ')[0];
              const indFontPx2 = Math.max(10, Math.round(32 * C.indFontSizePct / 100));
              ctx.font = `bold ${indFontPx2}px ${nameFont}`; ctx.fillStyle = C.indFontColor;
              ctx.textAlign = 'center'; ctx.direction = 'rtl';
              ctx.fillText(fn0.length > 10 ? fn0.slice(0, 9) + '…' : fn0, ovalCX, ovalCY + indFontPx2 * 0.35);
              // Sheikh oval badge
              if (isSheikh) {
                const obadgeW = 130; const obadgeH = 24; const obadgeY = cy - 14;
                ctx.save();
                const obg = ctx.createLinearGradient(ovalCX - obadgeW / 2, obadgeY, ovalCX + obadgeW / 2, obadgeY + obadgeH);
                obg.addColorStop(0, '#f59e0b'); obg.addColorStop(1, '#d97706');
                rr(ctx, ovalCX - obadgeW / 2, obadgeY, obadgeW, obadgeH, 12);
                ctx.fillStyle = obg; ctx.fill();
                rr(ctx, ovalCX - obadgeW / 2, obadgeY, obadgeW, obadgeH, 12);
                ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.stroke();
                ctx.font = `bold 14px ${nameFont}`; ctx.fillStyle = '#fff';
                ctx.textAlign = 'center'; ctx.direction = 'rtl';
                ctx.fillText(`★ ${isShkTribe ? 'شيخ قبيلة' : 'شيخ عشيرة'}`, ovalCX, obadgeY + obadgeH / 2 + 5);
                ctx.restore();
              }
              ctx.restore();
              for (const ch of ln.children) drawNode(ch);
              return;
            }

            // Avatar circle with photo
            ctx.shadowColor = 'rgba(0,0,0,0.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 7;
            ctx.beginPath(); ctx.arc(cx, circleCY, IND_R + 4, 0, Math.PI * 2);
            ctx.fillStyle = '#fff'; ctx.fill();
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            // Colored ring
            ctx.beginPath(); ctx.arc(cx, circleCY, IND_R + 4, 0, Math.PI * 2);
            ctx.strokeStyle = ringColor; ctx.lineWidth = 5; ctx.stroke();
            // Inner ring accent
            ctx.beginPath(); ctx.arc(cx, circleCY, IND_R + 1, 0, Math.PI * 2);
            ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 2; ctx.stroke();
            // Sheikh outer glow ring
            if (isSheikh) {
              ctx.beginPath(); ctx.arc(cx, circleCY, IND_R + 14, 0, Math.PI * 2);
              ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 3; ctx.globalAlpha = 0.65; ctx.stroke(); ctx.globalAlpha = 1;
            }

            // Clip and draw photo or silhouette
            ctx.save();
            ctx.beginPath(); ctx.arc(cx, circleCY, IND_R - 2, 0, Math.PI * 2); ctx.clip();
            const photoUrl = n.data?.photos?.[0] as string | undefined;
            const img = photoUrl ? photoMap.get(photoUrl) : undefined;
            if (img) {
              const d = (IND_R - 2) * 2;
              // Cover-fit: scale so the shorter dimension fills the circle
              const aspect = img.naturalWidth / img.naturalHeight;
              let sw = d, sh = d;
              if (aspect > 1) { sw = d * aspect; } else { sh = d / aspect; }
              ctx.drawImage(img, cx - sw / 2, circleCY - sh / 2, sw, sh);
            } else {
              ctx.fillStyle = '#e5e7eb'; ctx.fillRect(cx - IND_R, circleCY - IND_R, IND_R * 2, IND_R * 2);
              ctx.fillStyle = ringColor; ctx.globalAlpha = 0.45;
              ctx.beginPath(); ctx.arc(cx, circleCY - 22, 24, 0, Math.PI * 2); ctx.fill();
              ctx.beginPath(); ctx.ellipse(cx, circleCY + 30, 34, 26, 0, 0, Math.PI * 2); ctx.fill();
              ctx.globalAlpha = 1;
            }
            ctx.restore();

            // Card
            ctx.shadowColor = 'rgba(0,0,0,0.32)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 7;
            if (C.nodeStyle === 'gradient') {
              const cg = ctx.createLinearGradient(cardX, cardY, cardX + IND_W, cardY + IND_CARD_H);
              cg.addColorStop(0, cardColor); cg.addColorStop(1, lightenHex(cardColor, 18));
              rr(ctx, cardX, cardY, IND_W, IND_CARD_H, 20); ctx.fillStyle = cg; ctx.fill();
            } else {
              rr(ctx, cardX, cardY, IND_W, IND_CARD_H, 20); ctx.fillStyle = cardColor; ctx.fill();
            }
            ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
            // Accent bar
            const cAccentGrad = ctx.createLinearGradient(cardX, cardY, cardX + IND_W, cardY);
            cAccentGrad.addColorStop(0, 'transparent'); cAccentGrad.addColorStop(0.4, C.accentColor); cAccentGrad.addColorStop(0.6, C.accentColor); cAccentGrad.addColorStop(1, 'transparent');
            rr(ctx, cardX, cardY, IND_W, 4, 3); ctx.fillStyle = cAccentGrad; ctx.globalAlpha = 0.55; ctx.fill(); ctx.globalAlpha = 1;
            // Islamic ornament on card
            if (C.islamicDecor) {
              const ioy = cardY + 18; const ihw = 40;
              ctx.save(); ctx.strokeStyle = C.accentColor; ctx.fillStyle = C.accentColor; ctx.lineWidth = 1;
              ctx.globalAlpha = 0.35; ctx.beginPath(); ctx.moveTo(cx - ihw, ioy); ctx.lineTo(cx - 8, ioy); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(cx + 8, ioy); ctx.lineTo(cx + ihw, ioy); ctx.stroke();
              ctx.globalAlpha = 0.55; ctx.beginPath(); ctx.moveTo(cx, ioy - 5); ctx.lineTo(cx + 6, ioy); ctx.lineTo(cx, ioy + 5); ctx.lineTo(cx - 6, ioy); ctx.closePath(); ctx.fill();
              ctx.restore();
            }

            const fn0 = n.name.split(' ')[0];
            const indFontPx = Math.round(42 * C.indFontSizePct / 100);
            ctx.font = `bold ${Math.max(10, indFontPx)}px ${nameFont}`; ctx.fillStyle = C.indFontColor;
            ctx.textAlign = 'center'; ctx.direction = 'rtl';
            ctx.fillText(fn0.length > 12 ? fn0.slice(0, 11) + '…' : fn0, cx, cardY + IND_CARD_H / 2 + 16);
            if (C.showProfession && n.data?.profession) {
              ctx.font = `500 ${Math.max(8, Math.round(14 * C.indFontSizePct / 100))}px sans-serif`; ctx.fillStyle = C.indFontColor; ctx.globalAlpha = 0.70;
              ctx.fillText((n.data.profession as string).slice(0, 22), cx, cardY + IND_CARD_H / 2 + 44);
              ctx.globalAlpha = 1;
            }
            // Sheikh badge pill above card
            if (isSheikh) {
              const badgeText = `★ ${isShkTribe ? 'شيخ قبيلة' : 'شيخ عشيرة'}`;
              const badgeW = 160; const badgeH = 30; const badgeY = cardY - 18;
              ctx.save();
              const bg = ctx.createLinearGradient(cx - badgeW / 2, badgeY, cx + badgeW / 2, badgeY + badgeH);
              bg.addColorStop(0, '#f59e0b'); bg.addColorStop(1, '#d97706');
              rr(ctx, cx - badgeW / 2, badgeY, badgeW, badgeH, 15);
              ctx.shadowColor = 'rgba(245,158,11,0.6)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 3;
              ctx.fillStyle = bg; ctx.fill();
              ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
              rr(ctx, cx - badgeW / 2, badgeY, badgeW, badgeH, 15);
              ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 1.5; ctx.stroke();
              ctx.font = `bold 18px ${nameFont}`; ctx.fillStyle = '#fff';
              ctx.textAlign = 'center'; ctx.direction = 'rtl';
              ctx.fillText(badgeText, cx, badgeY + badgeH / 2 + 7);
              ctx.restore();
            }
          }
          ctx.restore();
          for (const ch of ln.children) drawNode(ch);
        };

        for (const ln of layouts) drawLines(ln);
        for (const ln of layouts) drawNode(ln);
      };

      // ── Export ────────────────────────────────────────────────────────────
      const dateStr = new Date().toISOString().split('T')[0];
      const slug = (exportTitle || 'family-tree').replace(/\s+/g, '-');
      const filename = `${slug}-${dateStr}`;
      const drawTitle = (ctx: CanvasRenderingContext2D, W: number, baseY: number) => {
        ctx.save(); let y = baseY;
        if (C.showBismillah) {
          ctx.font = `bold 38px ${nameFont}`; ctx.fillStyle = C.accentColor;
          ctx.textAlign = 'center'; ctx.direction = 'rtl';
          ctx.fillText('بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ', W / 2, y + 52);
          const oy = y + 68; const hw = 80;
          ctx.strokeStyle = C.accentColor; ctx.lineWidth = 1; ctx.globalAlpha = 0.5;
          ctx.beginPath(); ctx.moveTo(W / 2 - hw, oy); ctx.lineTo(W / 2 - 12, oy); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(W / 2 + 12, oy); ctx.lineTo(W / 2 + hw, oy); ctx.stroke();
          ctx.fillStyle = C.accentColor; ctx.globalAlpha = 0.65;
          ctx.beginPath(); ctx.moveTo(W / 2, oy - 7); ctx.lineTo(W / 2 + 8, oy); ctx.lineTo(W / 2, oy + 7); ctx.lineTo(W / 2 - 8, oy); ctx.closePath(); ctx.fill();
          ctx.globalAlpha = 1;
          y += 80;
        }
        const titleText = exportTitle || 'شجرة العائلة';
        ctx.font = `bold 64px ${nameFont}`; ctx.fillStyle = '#432818';
        ctx.textAlign = 'center'; ctx.direction = 'rtl';
        ctx.fillText(titleText, W / 2, y + 72);
        ctx.fillStyle = C.accentColor; ctx.globalAlpha = 0.55;
        ctx.fillRect(W / 2 - 240, y + 92, 480, 5);
        ctx.globalAlpha = 1;
        ctx.restore();
      };

      // ── Single-page auto-fit export ───────────────────────────────────────
      // Try A4 → A3 → A2; pick the smallest page where the tree fits at fitScale ≥ 0.25
      const MM = 10; // logical px per mm (≈ 254 DPI at exportScale 2)
      const { pageMmW, pageMmH, pageW, pageH, fitScale } = (() => {
        const formats = [
          { shortW: 210, shortH: 297 },   // A4
          { shortW: 297, shortH: 420 },   // A3
          { shortW: 420, shortH: 594 },   // A2
        ];
        for (let fi = 0; fi < formats.length; fi++) {
          const fmt = formats[fi];
          const mmW = orientation === 'landscape' ? fmt.shortH : fmt.shortW;
          const mmH = orientation === 'landscape' ? fmt.shortW : fmt.shortH;
          const pW = mmW * MM; const pH = mmH * MM;
          const sc = Math.min(
            (pW - PAD * 2) / Math.max(totalW, 1),
            (pH - PAD * 2 - TITLE_H) / Math.max(totalH, 1),
          );
          if (sc >= 0.25 || fi === formats.length - 1) {
            return { pageMmW: mmW, pageMmH: mmH, pageW: pW, pageH: pH, fitScale: sc };
          }
        }
        return { pageMmW: 420, pageMmH: 594, pageW: 4200, pageH: 5940, fitScale: 0.1 };
      })();

      // Physical pixel density — keep canvas under ~60 MP
      const exportScale = (pageW * pageH * 4) <= 60_000_000 ? 2 : 1;

      // Build the single output canvas
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = Math.round(pageW * exportScale);
      exportCanvas.height = Math.round(pageH * exportScale);
      const exportCtx = exportCanvas.getContext('2d')!;
      exportCtx.scale(exportScale, exportScale);

      drawBg(exportCtx, pageW, pageH);
      drawBorder(exportCtx, pageW, pageH, 1, 1);
      drawTitle(exportCtx, pageW, PAD);

      // Scale and center the full tree within the content area
      const contentW = pageW - PAD * 2;
      const contentH = pageH - PAD * 2 - TITLE_H;
      const treeOX = (PAD + (contentW - totalW * fitScale) / 2) / fitScale;
      const treeOY = (PAD + TITLE_H + (contentH - totalH * fitScale) / 2) / fitScale;
      exportCtx.save();
      exportCtx.scale(fitScale, fitScale);
      renderTree(exportCtx, treeOX, treeOY, -Infinity, Infinity);
      exportCtx.restore();

      if (format === 'jpg') {
        let quality = 0.92;
        let dataUrl = exportCanvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length * 0.75 > 8 * 1024 * 1024 && quality > 0.30) {
          quality = Math.max(0.30, quality - 0.08);
          dataUrl = exportCanvas.toDataURL('image/jpeg', quality);
        }
        const a = document.createElement('a');
        a.href = dataUrl; a.download = `${filename}.jpg`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
      } else {
        const pdf = new jsPDF({ orientation, unit: 'mm', format: [pageMmW, pageMmH] });
        const dataUrl = exportCanvas.toDataURL('image/jpeg', 0.93);
        pdf.addImage(dataUrl, 'JPEG', 0, 0, pageMmW, pageMmH);
        pdf.save(`${filename}-${orientation === 'landscape' ? 'أفقي' : 'عمودي'}.pdf`);
      }

    } catch (err) {
      console.error('Export failed:', err);
      alert('حدث خطأ أثناء التصدير: ' + (err instanceof Error ? err.message : String(err)));
    } finally {
      setIsExporting(false);
    }
  }, [vtRootsToRender, pageTitle, expanded, customization]);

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

  // Compute maternal uncles for the active info card
  const maternalUncles = useMemo(() => {
    if (!activeTooltipNode || activeTooltipNode.type !== 'individual') return [];
    const motherId = activeTooltipNode.data?.motherId as string | undefined;
    if (!motherId) return [];
    const mother = allApprovedIndividuals.find(i => i.id === motherId);
    if (!mother?.fatherId) return [];
    return allApprovedIndividuals.filter(
      i => i.fatherId === mother.fatherId && i.gender === 'male' && i.id !== mother.id
    );
  }, [activeTooltipNode, allApprovedIndividuals]);

  // Header gradient + accent colour for the info modal, keyed by entity type / gender
  const tooltipHeaderStyle = useMemo(() => {
    if (!activeTooltipNode) return { gradient: '#1a2332', accent: '#d97706' };
    const t = activeTooltipNode.type;
    const isFemale = activeTooltipNode.data?.gender === 'female';
    if (t === 'individual')
      return isFemale
        ? { gradient: 'linear-gradient(145deg,#4c1d95 0%,#7c3aed 100%)', accent: '#c4b5fd' }
        : { gradient: 'linear-gradient(145deg,#1e3a5f 0%,#1d4ed8 100%)', accent: '#93c5fd' };
    if (t === 'tribe')  return { gradient: 'linear-gradient(145deg,#431407 0%,#9a3412 100%)', accent: '#fdba74' };
    if (t === 'clan')   return { gradient: 'linear-gradient(145deg,#14532d 0%,#15803d 100%)', accent: '#86efac' };
    if (t === 'branch') return { gradient: 'linear-gradient(145deg,#134e4a 0%,#0d9488 100%)', accent: '#5eead4' };
    if (t === 'family') return { gradient: 'linear-gradient(145deg,#451a03 0%,#b45309 100%)', accent: '#fcd34d' };
    return { gradient: '#1a2332', accent: '#d97706' };
  }, [activeTooltipNode]);

  // Entities available to pick from in the "Add Father → existing" step
  const addFatherEntities = useMemo(() => {
    if (!addFatherCtx?.selectedType) return [];
    const q = addFatherCtx.search.trim().toLowerCase();
    const match = (name: string) => !q || name.toLowerCase().includes(q);
    switch (addFatherCtx.selectedType) {
      case 'individual': return allApprovedIndividuals
        .filter(i => match(i.fullName || ''))
        .map(i => ({ id: i.id!, name: i.fullName }));
      case 'tribe':  return allTribes.filter(t => match(t.name)).map(t => ({ id: t.id, name: t.name }));
      case 'clan':   return allClans.filter(c => match(c.name)).map(c => ({ id: c.id, name: c.name }));
      case 'branch': return allBranches.filter(b => match(b.name)).map(b => ({ id: b.id, name: b.name }));
      case 'family': return allFamilies.filter(f => match(f.name)).map(f => ({ id: f.id, name: f.name }));
      default: return [];
    }
  }, [addFatherCtx, allApprovedIndividuals, allTribes, allClans, allBranches, allFamilies]);

  // On mount: read saved scroll position from sessionStorage (set when navigating to /add)
  useEffect(() => {
    const saved = sessionStorage.getItem('tree_return_scroll');
    if (saved) {
      sessionStorage.removeItem('tree_return_scroll');
      savedTreeScroll.current = JSON.parse(saved);
    }
  }, []);

  // Once tree data is rendered, restore a saved scroll position or center on root for
  // the first time (covers the "arriving from another page" case where centerOnRoot
  // couldn't run before data was available).
  useEffect(() => {
    if (vtRootsToRender.length === 0) return;
    if (savedTreeScroll.current) {
      const { left, top } = savedTreeScroll.current;
      savedTreeScroll.current = null;
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          const container = scrollContainerRef.current;
          if (container) container.scrollTo({ top, left, behavior: 'instant' });
        });
      });
    } else if (!hasInitialCentered.current) {
      hasInitialCentered.current = true;
      centerOnRoot();
    }
  }, [vtRootsToRender, centerOnRoot]);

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
                  const firstNode = content.querySelector('.node-box');
                  if (firstNode) {
                    const nodeRect = firstNode.getBoundingClientRect();
                    const containerRect = container.getBoundingClientRect();
                    const scrollLeft = container.scrollLeft + (nodeRect.left + nodeRect.width / 2) - (containerRect.left + containerRect.width / 2);
                    container.scrollTo({ top: 0, left: scrollLeft, behavior: 'smooth' });
                  } else {
                    const centerScrollLeft = (content.scrollWidth - container.clientWidth) / 2;
                    container.scrollTo({ top: 0, left: centerScrollLeft, behavior: 'smooth' });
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

      {pageTitle && (
        <div className="text-center py-4">
          <h2 className="text-6xl font-black font-amiri text-[#432818] tracking-tight drop-shadow-sm">{pageTitle}</h2>
        </div>
      )}

      <div className="flex-1 flex flex-col gap-6">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-3xl font-black text-[#171717] font-amiri tracking-tight">شجرة العائلة الكريمة</h2>
            <p className="text-sm text-[#737373] font-medium">تصفح الهيكل التفاعلي والأنساب</p>
          </div>
          <div className="flex items-center gap-3">
            {/* Zoom controls beside customize */}
            <div className="flex items-center gap-1 bg-[#f5f5f5] rounded-2xl px-2 py-1 shadow-md">
              <button
                onClick={() => setZoomScale(s => Math.min(3, +(s * 1.12).toFixed(3)))}
                title="تكبير"
                className="w-9 h-9 flex items-center justify-center rounded-xl text-[#171717] font-black text-lg hover:bg-white active:scale-95 transition-all"
              ><Plus size={16} /></button>
              <button
                onClick={() => setZoomScale(1)}
                title="إعادة الحجم الأصلي — اضغط للرجوع إلى 100%"
                className="min-w-[3rem] h-7 px-1 flex items-center justify-center rounded-lg text-[10px] font-black hover:bg-white active:scale-95 transition-all tabular-nums"
                style={{ color: Math.abs(zoomScale - 1) < 0.01 ? '#b8860b' : '#171717' }}
              >
                {Math.round(zoomScale * 100)}%
              </button>
              <button
                onClick={() => setZoomScale(s => Math.max(0.08, +(s / 1.12).toFixed(3)))}
                title="تصغير"
                className="w-9 h-9 flex items-center justify-center rounded-xl text-[#171717] font-black text-lg hover:bg-white active:scale-95 transition-all"
              ><Minus size={16} /></button>
              <button
                onClick={() => setZoomScale(1)}
                title="إعادة الحجم الأصلي"
                className="w-9 h-9 flex items-center justify-center rounded-xl text-[#b8860b] hover:bg-white active:scale-95 transition-all"
              ><Maximize2 size={16} /></button>
              <button
                onClick={centerOnRoot}
                title="العودة إلى بداية الشجرة"
                className="w-9 h-9 flex items-center justify-center rounded-xl text-white bg-[#432818] hover:bg-[#5a3a2a] active:scale-95 transition-all"
              ><Home size={16} /></button>

            </div>
            <button
              onClick={() => setShowCustomize(v => !v)}
              className="flex items-center gap-2 px-5 py-2.5 rounded-2xl font-black shadow-lg transition-all"
              style={{ background: showCustomize ? '#1a2332' : '#f5f5f5', color: showCustomize ? '#fff' : '#525252' }}
            >
              <SlidersHorizontal size={16} />
              تخصيص
            </button>
            <div className="relative">
              <button
                onClick={() => setShowExportModal(true)}
                className="flex items-center gap-2 px-6 py-2.5 bg-[#b8860b] text-white rounded-2xl font-black shadow-xl hover:bg-[#9a720a] transition-all active:scale-[0.97]"
              >
                <Download size={18} />
                تحميل الشجرة
              </button>
            </div>
          </div>
        </div>

        {/* The Tree Visualization */}
        <div className="relative flex-1 rounded-[3rem] border-4 border-[rgba(184,134,11,0.3)] overflow-hidden"
          style={{
            minHeight: '800px', boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            background: customization.bgImage ? undefined
              : customization.bgStyle === 'gradient'
                ? `linear-gradient(135deg, ${customization.bgColor} 0%, ${customization.bgGradientEnd} 100%)`
                : customization.bgColor,
          }}>
          {/* Uploaded background image */}
          {customization.bgImage && (
            <div className="absolute inset-0 z-0 pointer-events-none" style={{
              backgroundImage: `url(${customization.bgImage})`,
              backgroundSize: 'cover', backgroundPosition: 'center',
            }} />
          )}
          {/* Islamic pattern overlay — only when no custom bgImage and not solid */}
          {!customization.bgImage && customization.bgStyle !== 'solid' && (
            <div className="absolute inset-0 z-0 opacity-40 pointer-events-none" style={{ backgroundImage: VT_IslamicPattern, backgroundSize: '200px 200px' }} />
          )}
          {/* River / map overlay */}
          {!customization.bgImage && customization.bgMapOverlay && (
            <div className="absolute inset-0 z-0 pointer-events-none" style={{
              backgroundImage: VT_MapRiverOverlay,
              backgroundSize: '60% 100%', backgroundRepeat: 'no-repeat', backgroundPosition: 'center top',
            }} />
          )}

          <div
            ref={scrollContainerRef}
            onMouseDown={handleMouseDown}
            onMouseLeave={handleMouseLeaveOrUp}
            onMouseUp={handleMouseLeaveOrUp}
            onMouseMove={handleMouseMove}
            className={`absolute inset-0 overflow-auto custom-scrollbar p-20 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
            style={{ overflowAnchor: 'none' }}
          >
            <div
              ref={vtTreeContentRef}
              id="tree-content"
              className="min-w-max flex justify-center py-20 px-20 origin-top transition-transform duration-500"
              style={{ transform: `scale(${zoomScale})` }}
            >
              <div className="flex flex-col items-center gap-32 relative z-10">
                {customization.showBismillah && (
                  <div style={{ textAlign: 'center', marginBottom: -80 }}>
                    <p style={{ fontFamily: 'Amiri, serif', fontSize: 34, color: customization.accentColor, margin: 0, lineHeight: 1.6, direction: 'rtl', textShadow: `0 0 20px ${customization.accentColor}44` }}>
                      بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ
                    </p>
                    <IslamicOrnament color={customization.accentColor} opacity={0.55} />
                  </div>
                )}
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
                      C={customization}
                    />
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Customization Panel */}
          <AnimatePresence>
            {showCustomize && (
              <motion.div
                initial={{ opacity: 0, x: 28 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 28 }}
                transition={{ type: 'spring', damping: 24, stiffness: 300 }}
                className="absolute top-4 right-4 z-[80] rounded-2xl overflow-hidden"
                style={{ width: 280, boxShadow: '0 24px 60px rgba(0,0,0,0.5)' }}
                dir="rtl" onClick={e => e.stopPropagation()}
              >
                {/* Header */}
                <div style={{ background: '#111827', padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <SlidersHorizontal size={14} style={{ color: customization.accentColor }} />
                    <span style={{ color: '#fff', fontSize: 13, fontWeight: 900 }}>تخصيص الشجرة</span>
                  </div>
                  <button onClick={() => setShowCustomize(false)} style={{ color: 'rgba(255,255,255,0.45)', background: 'none', border: 'none', cursor: 'pointer', display: 'flex', padding: 0 }}>
                    <X size={15} />
                  </button>
                </div>

                <div style={{ background: '#fff', overflowY: 'auto', maxHeight: 560 }}>
                  <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 16 }}>

                    {/* ── Preset themes ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>ثيمات جاهزة</p>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                        {([['heritage', 'التراث', '#b8860b'], ['midnight', 'الليل', '#818cf8'], ['heritageMap', 'خارطة', '#c8a02a'], ['forest', 'الأخضر', '#22c55e'], ['desert', 'الصحراء', '#f59e0b']] as const).map(([key, label, color]) => (
                          <button key={key} onClick={() => setCustomization(PRESETS[key])}
                            style={{
                              padding: '7px 6px', borderRadius: 10, fontSize: 10, fontWeight: 800, cursor: 'pointer', transition: 'all 0.15s', border: `2px solid ${color}44`,
                              background: PRESETS[key].hierBg, color: '#fff',
                              boxShadow: `inset 0 0 0 1px ${color}33`
                            }}>
                            <span style={{
                              display: 'block', width: 8, height: 8, borderRadius: key === 'heritageMap' ? '0' : '50%', background: color, margin: '0 auto 3px',
                              transform: key === 'heritageMap' ? 'rotate(45deg)' : 'none'
                            }} />
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Background ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>الخلفية</p>
                      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                        {(['parchment', 'solid', 'gradient'] as const).map(s => (
                          <button key={s} onClick={() => setCustomization(p => ({ ...p, bgStyle: s }))}
                            style={{
                              flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 8, cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                              background: customization.bgStyle === s ? '#111827' : '#f5f5f5',
                              color: customization.bgStyle === s ? '#fff' : '#525252'
                            }}>
                            {s === 'parchment' ? 'تراثي' : s === 'solid' ? 'صلب' : 'تدرج'}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {([
                          { label: customization.bgStyle === 'gradient' ? 'لون البداية' : 'لون الخلفية', key: 'bgColor' as const },
                          ...(customization.bgStyle === 'gradient' ? [{ label: 'لون النهاية', key: 'bgGradientEnd' as const }] : []),
                        ]).map(({ label, key }) => (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>{label}</span>
                            <input type="color" value={customization[key]}
                              onChange={e => setCustomization(p => ({ ...p, [key]: e.target.value }))}
                              style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Decorations ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>زخارف وتجميل</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        {([
                          { label: 'زخارف إسلامية على البطاقات', key: 'islamicDecor' as const },
                          { label: 'بسم الله في الرأس', key: 'showBismillah' as const },
                          { label: 'صورة الكيان في البطاقة', key: 'showHierPhoto' as const },
                        ]).map(({ label, key }) => (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>{label}</span>
                            <button onClick={() => setCustomization(p => ({ ...p, [key]: !p[key] }))}
                              style={{
                                width: 38, height: 20, borderRadius: 10, position: 'relative', cursor: 'pointer', border: 'none', transition: 'background 0.2s',
                                background: customization[key] ? customization.accentColor : '#d4d4d4'
                              }}>
                              <span style={{
                                position: 'absolute', top: 2, width: 16, height: 16, borderRadius: '50%', background: '#fff',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s',
                                left: customization[key] ? 20 : 2
                              }} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Node Style ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>مظهر البطاقات</p>
                      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                        {(['flat', 'gradient', 'glass'] as const).map(s => (
                          <button key={s} onClick={() => setCustomization(p => ({ ...p, nodeStyle: s }))}
                            style={{
                              flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 8, cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                              background: customization.nodeStyle === s ? '#111827' : '#f5f5f5',
                              color: customization.nodeStyle === s ? '#fff' : '#525252'
                            }}>
                            {s === 'flat' ? 'بسيط' : s === 'gradient' ? 'تدرج' : 'زجاجي'}
                          </button>
                        ))}
                      </div>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {([
                          { label: 'خلفية العقدة', key: 'hierBg' as const },
                          { label: 'حدود العقدة', key: 'hierBorder' as const },
                          { label: 'لون التمييز', key: 'accentColor' as const },
                        ]).map(({ label, key }) => (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>{label}</span>
                            <input type="color" value={customization[key]}
                              onChange={e => setCustomization(p => ({ ...p, [key]: e.target.value }))}
                              style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Node Shape ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>شكل العقد</p>
                      <div style={{ display: 'flex', gap: 4, marginBottom: 10 }}>
                        {([['rect', 'مستطيل'], ['diamond', 'معيّن ◆'], ['oval', 'بيضاوي']] as const).map(([s, label]) => (
                          <button key={s} onClick={() => setCustomization(p => ({ ...p, nodeShape: s }))}
                            style={{
                              flex: 1, padding: '5px 0', fontSize: 10, fontWeight: 700, borderRadius: 8, cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                              background: customization.nodeShape === s ? '#111827' : '#f5f5f5',
                              color: customization.nodeShape === s ? '#fff' : '#525252'
                            }}>
                            {label}
                          </button>
                        ))}
                      </div>
                      {/* Map river overlay toggle */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                        <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>خلفية خارطة النهر</span>
                        <button onClick={() => setCustomization(p => ({ ...p, bgMapOverlay: !p.bgMapOverlay }))}
                          style={{
                            width: 38, height: 20, borderRadius: 10, position: 'relative', cursor: 'pointer', border: 'none', transition: 'background 0.2s',
                            background: customization.bgMapOverlay ? customization.accentColor : '#d4d4d4'
                          }}>
                          <span style={{
                            position: 'absolute', top: 2, width: 16, height: 16, borderRadius: '50%', background: '#fff',
                            boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s',
                            left: customization.bgMapOverlay ? 20 : 2
                          }} />
                        </button>
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Lines ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>خطوط الاتصال</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>اللون</span>
                          <input type="color" value={customization.lineColor}
                            onChange={e => setCustomization(p => ({ ...p, lineColor: e.target.value }))}
                            style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>السُّمك — {customization.lineWidth}px</span>
                          <input type="range" min={1} max={10} value={customization.lineWidth}
                            onChange={e => setCustomization(p => ({ ...p, lineWidth: +e.target.value }))}
                            style={{ width: 100 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>النمط</span>
                          <div style={{ display: 'flex', borderRadius: 8, overflow: 'hidden', border: '1px solid #e5e5e5' }}>
                            {(['solid', 'dashed', 'dotted'] as const).map(s => (
                              <button key={s} onClick={() => setCustomization(p => ({ ...p, lineStyle: s }))}
                                style={{
                                  padding: '4px 8px', fontSize: 10, fontWeight: 700, cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                                  background: customization.lineStyle === s ? '#111827' : '#fff',
                                  color: customization.lineStyle === s ? '#fff' : '#525252'
                                }}>
                                {s === 'solid' ? 'خط' : s === 'dashed' ? 'متقطع' : 'نقاط'}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Individual nodes ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>ألوان الأفراد</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        {([
                          { label: 'ذكر — خلفية', key: 'indMaleBg' as const },
                          { label: 'ذكر — حلقة', key: 'indMaleRing' as const },
                          { label: 'أنثى — خلفية', key: 'indFemaleBg' as const },
                          { label: 'أنثى — حلقة', key: 'indFemaleRing' as const },
                        ]).map(({ label, key }) => (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>{label}</span>
                            <input type="color" value={customization[key]}
                              onChange={e => setCustomization(p => ({ ...p, [key]: e.target.value }))}
                              style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Background Image ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>صورة الخلفية</p>
                      <input ref={bgInputRef} type="file" accept="image/*" style={{ display: 'none' }}
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const reader = new FileReader();
                          reader.onload = ev => setCustomization(p => ({ ...p, bgImage: ev.target?.result as string }));
                          reader.readAsDataURL(file);
                          e.target.value = '';
                        }} />
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button onClick={() => bgInputRef.current?.click()}
                          style={{ flex: 1, padding: '7px 0', borderRadius: 9, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: '1.5px dashed #d4d4d4', background: '#fafafa', color: '#525252', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                          <Upload size={11} /> رفع صورة
                        </button>
                        {customization.bgImage && (
                          <button onClick={() => setCustomization(p => ({ ...p, bgImage: '' }))}
                            style={{ padding: '7px 10px', borderRadius: 9, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: '1px solid #fee2e2', background: '#fef2f2', color: '#dc2626' }}>
                            <X size={11} />
                          </button>
                        )}
                      </div>
                      {customization.bgImage && (
                        <div style={{ marginTop: 6, borderRadius: 8, overflow: 'hidden', height: 48 }}>
                          <img src={customization.bgImage} alt="bg" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                        </div>
                      )}
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Box Sizing ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>حجم البطاقات</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>كيانات — {Math.round(customization.hierScale * 100)}%</span>
                          <input type="range" min={50} max={200} value={Math.round(customization.hierScale * 100)}
                            onChange={e => setCustomization(p => ({ ...p, hierScale: +e.target.value / 100 }))}
                            style={{ width: 100 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>أفراد — {Math.round(customization.indScale * 100)}%</span>
                          <input type="range" min={50} max={200} value={Math.round(customization.indScale * 100)}
                            onChange={e => setCustomization(p => ({ ...p, indScale: +e.target.value / 100 }))}
                            style={{ width: 100 }} />
                        </div>
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Typography ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>الخط والألوان</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>حجم خط الكيانات — {customization.hierFontSizePct}%</span>
                          <input type="range" min={50} max={200} value={customization.hierFontSizePct}
                            onChange={e => setCustomization(p => ({ ...p, hierFontSizePct: +e.target.value }))}
                            style={{ width: 90 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>لون خط الكيانات</span>
                          <input type="color" value={customization.hierFontColor}
                            onChange={e => setCustomization(p => ({ ...p, hierFontColor: e.target.value }))}
                            style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>حجم خط الأفراد — {customization.indFontSizePct}%</span>
                          <input type="range" min={50} max={600} value={customization.indFontSizePct}
                            onChange={e => setCustomization(p => ({ ...p, indFontSizePct: +e.target.value }))}
                            style={{ width: 90 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>لون خط الأفراد</span>
                          <input type="color" value={customization.indFontColor}
                            onChange={e => setCustomization(p => ({ ...p, indFontColor: e.target.value }))}
                            style={{ width: 30, height: 30, borderRadius: 7, border: '1px solid #e5e5e5', cursor: 'pointer', padding: 2 }} />
                        </div>
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Layout & Export Spacing ── */}
                    <div>
                      <p style={{ fontSize: 9, fontWeight: 900, color: '#a3a3a3', textTransform: 'uppercase', letterSpacing: '0.1em', marginBottom: 8 }}>تخطيط التصدير</p>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>مسافة أفقية — {customization.hGap}px</span>
                          <input type="range" min={40} max={300} value={customization.hGap}
                            onChange={e => setCustomization(p => ({ ...p, hGap: +e.target.value }))}
                            style={{ width: 90 }} />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>مسافة عمودية — {customization.vGap}px</span>
                          <input type="range" min={80} max={400} value={customization.vGap}
                            onChange={e => setCustomization(p => ({ ...p, vGap: +e.target.value }))}
                            style={{ width: 90 }} />
                        </div>
                        {([
                          { label: 'إظهار نوع الكيان', key: 'showTypeLabel' as const },
                          { label: 'إظهار المهنة', key: 'showProfession' as const },
                        ]).map(({ label, key }) => (
                          <div key={key} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                            <span style={{ fontSize: 11, fontWeight: 700, color: '#525252' }}>{label}</span>
                            <button onClick={() => setCustomization(p => ({ ...p, [key]: !p[key] }))}
                              style={{
                                width: 38, height: 20, borderRadius: 10, position: 'relative', cursor: 'pointer', border: 'none', transition: 'background 0.2s',
                                background: customization[key] ? customization.accentColor : '#d4d4d4'
                              }}>
                              <span style={{
                                position: 'absolute', top: 2, width: 16, height: 16, borderRadius: '50%', background: '#fff',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.2)', transition: 'left 0.2s',
                                left: customization[key] ? 20 : 2
                              }} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>

                    <hr style={{ border: 'none', borderTop: '1px solid #f0f0f0' }} />

                    {/* ── Reset ── */}
                    <button onClick={() => setCustomization(DEFAULT_CUSTOMIZATION)}
                      style={{
                        width: '100%', padding: '8px 0', borderRadius: 10, fontSize: 11, fontWeight: 900, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, transition: 'opacity 0.15s',
                        background: '#fef2f2', color: '#dc2626', border: '1px solid #fee2e2'
                      }}>
                      <RotateCcw size={11} /> إعادة الضبط الافتراضي
                    </button>

                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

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
        {activeTooltipNode && (() => {
          const n = activeTooltipNode;
          const d = n.data;
          const isInd = n.type === 'individual';
          const { gradient, accent } = tooltipHeaderStyle;
          const typeLabel = n.type === 'tribe' ? 'قبيلة' : n.type === 'clan' ? 'عشيرة' : n.type === 'branch' ? 'فخذ' : n.type === 'family' ? 'أسرة' : d?.gender === 'female' ? 'عضوة' : 'عضو';
          const bioText = isInd ? (d?.bio || d?.notes) : (d?.description || d?.about);
          const indFields = isInd ? [
            { label: 'تاريخ الوفاة',      value: d?.dateOfDeath },
            { label: 'المستوى التعليمي',  value: d?.educationLevel },
            { label: 'مكان الإقامة',      value: d?.residence },
            { label: 'الجنسية',           value: d?.nationality },
          ].filter(f => f.value) : [];
          const hierFields = !isInd ? [
            { label: 'الموقع / المنطقة', value: d?.location || d?.region },
            { label: 'عدد الأعضاء',   value: d?.memberCount != null ? String(d.memberCount) : undefined },
          ].filter(f => f.value) : [];
          const birthValue  = isInd ? d?.dateOfBirth : (d?.foundedYear || d?.establishedYear);
          const birthLabel  = isInd ? 'مواليده' : 'تأسس عام';
          const profValue   = isInd ? d?.profession : (d?.sheikhName || d?.leaderName);
          const profLabel   = isInd ? 'مهنته' : 'الشيخ / الزعيم';
          const allFields = isInd ? indFields : hierFields;
          return (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
              onClick={() => setActiveTooltipNode(null)}>
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 24 }} animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.93, y: 24 }} transition={{ duration: 0.2, ease: 'easeOut' }}
                className="bg-white w-full max-w-md rounded-3xl overflow-hidden"
                style={{ boxShadow: '0 32px 64px -12px rgba(0,0,0,0.35), 0 0 0 1px rgba(0,0,0,0.06)' }}
                dir="rtl" onClick={e => e.stopPropagation()}
              >
                {/* ── Header ─────────────────────────────── */}
                <div className="relative" style={{ background: gradient }}>
                  {/* Subtle photo overlay */}
                  {d?.photos?.[0] && (
                    <div className="absolute inset-0 overflow-hidden pointer-events-none">
                      <img src={d.photos[0]} alt="" className="w-full h-full object-cover opacity-10" referrerPolicy="no-referrer" />
                    </div>
                  )}
                  {/* Top accent line */}
                  <div className="absolute top-0 inset-x-0 h-0.5" style={{ background: accent }} />
                  {/* Close button */}
                  <button onClick={() => setActiveTooltipNode(null)}
                    className="absolute top-4 left-4 w-8 h-8 flex items-center justify-center rounded-full text-white transition-all"
                    style={{ background: 'rgba(255,255,255,0.15)' }}
                    onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.25)')}
                    onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.15)')}>
                    <X size={15} />
                  </button>
                  {/* Avatar + identity */}
                  <div className="flex flex-col items-center pt-8 pb-6 px-6">
                    <div className="w-20 h-20 rounded-full overflow-hidden mb-3 flex items-center justify-center flex-shrink-0"
                      style={{ border: `3px solid ${accent}44`, background: 'rgba(255,255,255,0.1)' }}>
                      {d?.photos?.[0]
                        ? <img src={d.photos[0]} alt={n.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                        : <User size={34} style={{ color: accent, opacity: 0.7 }} />}
                    </div>
                    <h2 className="text-2xl font-black text-white font-amiri text-center leading-tight">{n.name}</h2>
                    <div className="flex items-center gap-2 mt-2 flex-wrap justify-center">
                      <span className="px-3 py-0.5 rounded-full text-xs font-black"
                        style={{ background: `${accent}22`, color: accent, border: `1px solid ${accent}44` }}>
                        {typeLabel}
                      </span>
                      {isInd && d?.profession && (
                        <span className="text-xs font-semibold" style={{ color: 'rgba(255,255,255,0.65)' }}>{d.profession}</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Body ───────────────────────────────── */}
                <div className="max-h-[58vh] overflow-y-auto">
                  <div className="p-6 space-y-5">

                    {/* Key details grid — only if there are fields */}
                    {allFields.length > 0 && (
                      <div>
                        <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2.5">المعلومات الأساسية</p>
                        <div className="grid grid-cols-2 gap-2">
                          {allFields.map(f => (
                            <div key={f.label} className="bg-neutral-50 rounded-xl p-3 border border-neutral-100">
                              <p className="text-[9px] font-black text-neutral-400 uppercase tracking-wide mb-0.5">{f.label}</p>
                              <p className="text-sm font-bold text-neutral-800 leading-snug">{f.value}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Birth + Profession dedicated strip */}
                    {(birthValue || profValue) && (
                      <div className="grid grid-cols-2 gap-2">
                        {birthValue && (
                          <div className="rounded-2xl p-3.5" style={{ background: `${accent}12`, border: `1px solid ${accent}28` }}>
                            <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: accent }}>{birthLabel}</p>
                            <p className="text-sm font-bold text-neutral-800 leading-snug">{birthValue}</p>
                          </div>
                        )}
                        {profValue && (
                          <div className="rounded-2xl p-3.5" style={{ background: `${accent}12`, border: `1px solid ${accent}28` }}>
                            <p className="text-[9px] font-black uppercase tracking-widest mb-1" style={{ color: accent }}>{profLabel}</p>
                            <p className="text-sm font-bold text-neutral-800 leading-snug">{profValue}</p>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Life overview / entity description */}
                    {bioText && (
                      <div className="rounded-2xl p-4" style={{ background: `${accent}14`, border: `1px solid ${accent}30` }}>
                        <p className="text-[10px] font-black uppercase tracking-widest mb-2" style={{ color: accent }}>
                          {isInd ? 'لمحة عن حياته' : 'نبذة'}
                        </p>
                        <p className="text-sm text-neutral-700 leading-relaxed">{bioText}</p>
                      </div>
                    )}

                    {/* Maternal uncles (individuals only) */}
                    {isInd && maternalUncles.length > 0 && (
                      <div>
                        <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2.5">الأخوال</p>
                        <div className="flex flex-wrap gap-2">
                          {maternalUncles.map(uncle => (
                            <button key={uncle.id}
                              onClick={() => { setActiveTooltipNode(null); navigate(`/member-profile/${uncle.id}`); }}
                              className="px-3 py-1.5 bg-indigo-50 text-indigo-800 text-sm font-bold rounded-xl border border-indigo-100 hover:bg-indigo-100 transition-all">
                              {uncle.fullName}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Divider */}
                    <div className="border-t border-neutral-100" />

                    {/* Actions */}
                    <div className="flex flex-col gap-2.5">
                      <button onClick={() => {
                          saveScrollState();
                          setActiveTooltipNode(null);
                          navigate(isInd ? `/member-profile/${n.id}` : `/hierarchy/${n.type}/${n.id}`);
                        }}
                        className="w-full py-3 rounded-2xl font-black text-sm text-white flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.98]"
                        style={{ background: gradient }}>
                        <User size={16} /> الملف الكامل
                      </button>
                      {vtRootsToRender.some(r => r.id === n.id) && (
                        <button onClick={() => {
                          setActiveTooltipNode(null);
                          setAddFatherCtx({ node: n, step: 'type', selectedType: null, search: '', cascadeTribeId: '', cascadeClanId: '', cascadeBranchId: '', cascadeFamilyId: '' });
                        }}
                          className="w-full py-3 bg-blue-600 text-white rounded-2xl font-black text-sm hover:bg-blue-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2">
                          <UserPlus size={16} /> إضافة أب
                        </button>
                      )}
                      <button onClick={() => { setActiveTooltipNode(null); handleAddFromTree(n); }}
                        className="w-full py-3 bg-emerald-600 text-white rounded-2xl font-black text-sm hover:bg-emerald-700 transition-all active:scale-[0.98] flex items-center justify-center gap-2">
                        <Plus size={16} /> إضافة ابن
                      </button>
                    </div>

                  </div>
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ── Add Father multi-step modal ──────────────────────────────── */}
      <AnimatePresence>
        {addFatherCtx && (() => {
          const ctx = addFatherCtx;
          const typeOptions: { type: VNodeType; label: string; color: string }[] = [
            { type: 'individual', label: 'فرد',    color: '#1d4ed8' },
            { type: 'family',     label: 'أسرة',   color: '#b45309' },
            { type: 'branch',     label: 'فخذ',    color: '#0d9488' },
            { type: 'clan',       label: 'عشيرة',  color: '#15803d' },
            { type: 'tribe',      label: 'قبيلة',  color: '#9a3412' },
          ];
          const stepTitle =
            ctx.step === 'type'     ? 'اختر نوع الأب' :
            ctx.step === 'mode'     ? 'هل الأب موجود في النظام؟' :
            'اختر من السجلات الموجودة';
          const selectedTypeLabel = typeOptions.find(t => t.type === ctx.selectedType)?.label ?? '';
          const canGoBack = ctx.step !== 'type';
          const goBack = () => setAddFatherCtx(p => p
            ? { ...p, step: p.step === 'existing' ? 'mode' : 'type', search: '', cascadeTribeId: '', cascadeClanId: '', cascadeBranchId: '', cascadeFamilyId: '' }
            : null);
          return (
            <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/55 backdrop-blur-sm"
              onClick={() => setAddFatherCtx(null)}>
              <motion.div
                initial={{ opacity: 0, scale: 0.93, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.93, y: 20 }}
                transition={{ duration: 0.18, ease: 'easeOut' }}
                className="bg-white w-full max-w-sm rounded-3xl overflow-hidden"
                style={{ boxShadow: '0 32px 64px -12px rgba(0,0,0,0.4)' }}
                dir="rtl"
                onClick={e => e.stopPropagation()}
              >
                {/* Header */}
                <div className="flex items-center justify-between px-6 pt-6 pb-4 border-b border-neutral-100">
                  <div className="flex items-center gap-3">
                    {canGoBack && (
                      <button onClick={goBack}
                        className="w-8 h-8 flex items-center justify-center rounded-full bg-neutral-100 hover:bg-neutral-200 transition-all text-neutral-600 text-lg font-black">
                        ›
                      </button>
                    )}
                    <div>
                      <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest">
                        {ctx.step === 'type' ? ctx.node.name : `${ctx.node.name} ← ${selectedTypeLabel}`}
                      </p>
                      <h3 className="text-base font-black text-neutral-900">{stepTitle}</h3>
                    </div>
                  </div>
                  <button onClick={() => setAddFatherCtx(null)}
                    className="w-8 h-8 flex items-center justify-center rounded-full bg-neutral-100 hover:bg-neutral-200 transition-all">
                    <X size={15} className="text-neutral-600" />
                  </button>
                </div>

                {/* Body */}
                <div className="p-5">
                  {/* Step 1 — type selector */}
                  {ctx.step === 'type' && (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {typeOptions.map(t => (
                        <button key={t.type}
                          onClick={() => setAddFatherCtx(p => p ? { ...p, selectedType: t.type, step: 'mode' } : null)}
                          className="flex flex-col items-center justify-center gap-2 py-5 rounded-2xl border-2 border-neutral-100 hover:border-current font-black text-sm transition-all"
                          style={{ color: t.color }}>
                          <Users size={22} style={{ color: t.color }} />
                          {t.label}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Step 2 — existing vs new */}
                  {ctx.step === 'mode' && (
                    <div className="flex gap-3">
                      <button
                        onClick={() => setAddFatherCtx(p => p ? { ...p, step: 'existing', search: '' } : null)}
                        className="flex-1 flex flex-col items-center gap-2 p-5 rounded-2xl border-2 border-blue-100 hover:border-blue-400 hover:bg-blue-50 transition-all text-center">
                        <Search size={24} className="text-blue-500" />
                        <p className="font-black text-neutral-900 text-sm">موجود مسبقاً</p>
                        <p className="text-[11px] text-neutral-500 leading-snug">اختر من السجلات الحالية</p>
                      </button>
                      <button
                        onClick={() => handleNewFatherNavigate(ctx.node, ctx.selectedType!)}
                        className="flex-1 flex flex-col items-center gap-2 p-5 rounded-2xl border-2 border-emerald-100 hover:border-emerald-400 hover:bg-emerald-50 transition-all text-center">
                        <Plus size={24} className="text-emerald-500" />
                        <p className="font-black text-neutral-900 text-sm">إضافة جديد</p>
                        <p className="text-[11px] text-neutral-500 leading-snug">أدخل بيانات الأب الجديد</p>
                      </button>
                    </div>
                  )}

                  {/* Step 3 — cascading hierarchy for all types */}
                  {ctx.step === 'existing' && (() => {
                    const t = ctx.selectedType!;
                    // Reusable styled dropdown
                    const CascadeSelect = ({ placeholder, items, value, onChange }: {
                      placeholder: string; items: {id:string;name:string}[];
                      value: string; onChange: (v:string)=>void;
                    }) => (
                      <div className="relative">
                        <select value={value} onChange={e => onChange(e.target.value)} dir="rtl"
                          className="w-full appearance-none pr-4 pl-8 py-2.5 rounded-2xl border border-neutral-200 text-sm font-bold bg-white outline-none focus:border-blue-400 transition-all text-neutral-800">
                          <option value="">{placeholder}</option>
                          {items.map(i => <option key={i.id} value={i.id}>{i.name}</option>)}
                        </select>
                        <ChevronDown size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400 pointer-events-none" />
                      </div>
                    );
                    // Reusable selectable item button
                    const ItemBtn: React.FC<{id:string;name:string;onPick:()=>void}> = ({ id, name, onPick }) => (
                      <button key={id} onClick={onPick}
                        className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl bg-neutral-50 hover:bg-blue-50 border border-neutral-100 hover:border-blue-200 transition-all text-right">
                        <div className="w-8 h-8 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
                          <User size={14} className="text-blue-500" />
                        </div>
                        <span className="font-bold text-neutral-900 text-sm">{name}</span>
                      </button>
                    );
                    const clansForTribe      = allClans.filter(c => c.tribeId   === ctx.cascadeTribeId);
                    const branchesForClan    = allBranches.filter(b => b.clanId  === ctx.cascadeClanId);
                    const familiesForBranch  = allFamilies.filter(f => f.branchId === ctx.cascadeBranchId);
                    const indsForFamily      = allApprovedIndividuals.filter(i => i.familyId === ctx.cascadeFamilyId && i.id !== ctx.node.id);
                    // Which cascade levels apply per type
                    const needsTribe  = t !== 'tribe';
                    const needsClan   = t === 'clan' || t === 'branch' || t === 'family' || t === 'individual';
                    const needsBranch = t === 'branch' || t === 'family' || t === 'individual';
                    const needsFamily = t === 'family' || t === 'individual';
                    // Final item list depends on type
                    const finalReady =
                      t === 'tribe'      ? true :
                      t === 'clan'       ? !!ctx.cascadeTribeId :
                      t === 'branch'     ? !!ctx.cascadeClanId :
                      t === 'family'     ? !!ctx.cascadeBranchId :
                      /* individual */     !!ctx.cascadeFamilyId;
                    const finalItems: {id:string;name:string}[] =
                      t === 'tribe'      ? allTribes.map(x => ({id:x.id, name:x.name})) :
                      t === 'clan'       ? clansForTribe.map(x => ({id:x.id, name:x.name})) :
                      t === 'branch'     ? branchesForClan.map(x => ({id:x.id, name:x.name})) :
                      t === 'family'     ? familiesForBranch.map(x => ({id:x.id, name:x.name})) :
                      indsForFamily.map(x => ({id:x.id!, name:x.fullName}));
                    return (
                      <div className="space-y-2.5">
                        {/* Tribe dropdown (all except tribe itself) */}
                        {needsTribe && (
                          <CascadeSelect placeholder="— اختر القبيلة —"
                            items={allTribes.map(x => ({id:x.id, name:x.name}))}
                            value={ctx.cascadeTribeId}
                            onChange={v => setAddFatherCtx(p => p ? {...p, cascadeTribeId:v, cascadeClanId:'', cascadeBranchId:'', cascadeFamilyId:''} : null)} />
                        )}
                        {/* Clan dropdown (branch / family / individual, after tribe chosen) */}
                        {needsClan && !needsBranch && ctx.cascadeTribeId && clansForTribe.length === 0 && (
                          <p className="text-center text-neutral-400 text-xs py-2">لا توجد عشائر لهذه القبيلة</p>
                        )}
                        {needsBranch && ctx.cascadeTribeId && (
                          <CascadeSelect placeholder="— اختر العشيرة —"
                            items={clansForTribe.map(x => ({id:x.id, name:x.name}))}
                            value={ctx.cascadeClanId}
                            onChange={v => setAddFatherCtx(p => p ? {...p, cascadeClanId:v, cascadeBranchId:'', cascadeFamilyId:''} : null)} />
                        )}
                        {/* Branch dropdown (family / individual, after clan chosen) */}
                        {needsFamily && ctx.cascadeClanId && (
                          <CascadeSelect placeholder="— اختر الفخذ —"
                            items={branchesForClan.map(x => ({id:x.id, name:x.name}))}
                            value={ctx.cascadeBranchId}
                            onChange={v => setAddFatherCtx(p => p ? {...p, cascadeBranchId:v, cascadeFamilyId:''} : null)} />
                        )}
                        {/* Family dropdown (individual only, after branch chosen) */}
                        {t === 'individual' && ctx.cascadeBranchId && (
                          <CascadeSelect placeholder="— اختر الأسرة —"
                            items={familiesForBranch.map(x => ({id:x.id, name:x.name}))}
                            value={ctx.cascadeFamilyId}
                            onChange={v => setAddFatherCtx(p => p ? {...p, cascadeFamilyId:v} : null)} />
                        )}
                        {/* Final selectable list */}
                        {finalReady && (
                          <div className="max-h-48 overflow-y-auto space-y-1.5 custom-scrollbar">
                            {finalItems.length === 0
                              ? <p className="text-center text-neutral-400 text-sm py-6 font-medium">لا توجد نتائج</p>
                              : finalItems.map(e => (
                                <ItemBtn key={e.id} id={e.id} name={e.name}
                                  onPick={() => handleAssignFather(ctx.node, t, e.id)} />
                              ))
                            }
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </div>
              </motion.div>
            </div>
          );
        })()}
      </AnimatePresence>

      {/* ── Export options modal ──────────────────────────────────────────── */}
      <AnimatePresence>
        {showExportModal && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
            onClick={() => setShowExportModal(false)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.93, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.93, y: 20 }}
              transition={{ duration: 0.18, ease: 'easeOut' }}
              className="bg-white w-full max-w-sm rounded-3xl overflow-hidden"
              style={{ boxShadow: '0 32px 64px -12px rgba(0,0,0,0.4)' }}
              dir="rtl" onClick={e => e.stopPropagation()}
            >
              {/* Header */}
              <div className="flex items-center justify-between px-6 pt-5 pb-4" style={{ background: '#1a2332' }}>
                <div className="flex items-center gap-2">
                  <Download size={15} style={{ color: '#b8860b' }} />
                  <span className="text-white font-black text-sm">تصدير الشجرة</span>
                </div>
                <button onClick={() => setShowExportModal(false)}
                  className="w-7 h-7 flex items-center justify-center rounded-full transition-all"
                  style={{ background: 'rgba(255,255,255,0.12)' }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.22)')}
                  onMouseLeave={e => (e.currentTarget.style.background = 'rgba(255,255,255,0.12)')}>
                  <X size={14} className="text-white" />
                </button>
              </div>

              <div className="p-6 space-y-5">
                {/* Tree title preview */}
                <div className="rounded-2xl p-3.5 border" style={{ background: '#fdf6e3', borderColor: 'rgba(184,134,11,0.25)' }}>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-1">عنوان الشجرة — يظهر في كل صفحة</p>
                  <p className="text-sm font-black text-[#432818] font-amiri">{exportTitle || 'شجرة العائلة'}</p>
                </div>

                {/* Format */}
                <div>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2.5">صيغة التصدير</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    {([['jpg', 'صورة JPEG', '#3b82f6'] as const, ['pdf', 'PDF', '#ef4444'] as const]).map(([fmt, label, color]) => (
                      <button key={fmt} onClick={() => setExportFormat(fmt)}
                        className="p-3.5 rounded-2xl border-2 font-black text-sm flex flex-col items-center gap-2 transition-all"
                        style={{
                          borderColor: exportFormat === fmt ? color : '#e5e5e5',
                          background: exportFormat === fmt ? `${color}12` : '#fafafa',
                          color: exportFormat === fmt ? color : '#737373',
                        }}>
                        {fmt === 'jpg' ? <FileImage size={20} /> : <FileText size={20} />}
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Orientation */}
                <div>
                  <p className="text-[10px] font-black text-neutral-400 uppercase tracking-widest mb-2.5">اتجاه الصفحة</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <button onClick={() => setExportOrientation('portrait')}
                      className="p-3.5 rounded-2xl border-2 font-black text-sm flex flex-col items-center gap-2 transition-all"
                      style={{
                        borderColor: exportOrientation === 'portrait' ? '#b8860b' : '#e5e5e5',
                        background: exportOrientation === 'portrait' ? '#fdf6e3' : '#fafafa',
                        color: exportOrientation === 'portrait' ? '#432818' : '#737373',
                      }}>
                      {/* Portrait page icon */}
                      <svg width="20" height="26" viewBox="0 0 20 26" fill="none">
                        <rect x="1" y="1" width="18" height="24" rx="2" stroke="currentColor" strokeWidth="2"/>
                        <line x1="5" y1="8" x2="15" y2="8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="5" y1="12" x2="15" y2="12" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="5" y1="16" x2="11" y2="16" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                      عمودي
                    </button>
                    <button onClick={() => setExportOrientation('landscape')}
                      className="p-3.5 rounded-2xl border-2 font-black text-sm flex flex-col items-center gap-2 transition-all"
                      style={{
                        borderColor: exportOrientation === 'landscape' ? '#b8860b' : '#e5e5e5',
                        background: exportOrientation === 'landscape' ? '#fdf6e3' : '#fafafa',
                        color: exportOrientation === 'landscape' ? '#432818' : '#737373',
                      }}>
                      {/* Landscape page icon */}
                      <svg width="26" height="20" viewBox="0 0 26 20" fill="none">
                        <rect x="1" y="1" width="24" height="18" rx="2" stroke="currentColor" strokeWidth="2"/>
                        <line x1="5" y1="6" x2="21" y2="6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="5" y1="10" x2="21" y2="10" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                        <line x1="5" y1="14" x2="14" y2="14" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                      </svg>
                      أفقي
                    </button>
                  </div>
                </div>

                {/* Export button */}
                <button
                  onClick={() => { setShowExportModal(false); downloadVTree(exportFormat, exportOrientation); }}
                  className="w-full py-3.5 rounded-2xl font-black text-sm text-white flex items-center justify-center gap-2 transition-all hover:opacity-90 active:scale-[0.98]"
                  style={{ background: 'linear-gradient(135deg,#92400e,#b8860b)' }}>
                  <Download size={16} />
                  تحميل الشجرة
                </button>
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
