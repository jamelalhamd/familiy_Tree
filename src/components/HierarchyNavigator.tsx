import React, { useState, useMemo } from 'react';
import { Tribe, Clan, Branch, Family } from '../types';
import { 
  TreePine, 
  Users, 
  ChevronLeft, 
  ChevronDown,
  Search,
  Filter
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

interface HierarchyNavigatorProps {
  tribes: Tribe[];
  clans: Clan[];
  branches: Branch[];
  families: Family[];
  onSelect: (type: 'tribe' | 'clan' | 'branch' | 'family', id: string) => void;
  selectedIds: {
    tribeId?: string;
    clanId?: string;
    branchId?: string;
    familyId?: string;
  };
}

export default function HierarchyNavigator({ 
  tribes, 
  clans, 
  branches, 
  families, 
  onSelect,
  selectedIds
}: HierarchyNavigatorProps) {
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [searchTerm, setSearchTerm] = useState('');

  const toggleExpand = (id: string) => {
    setExpandedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const filteredTribes = useMemo(() => {
    if (!searchTerm) return tribes.filter(t => t.status === 'approved');
    const s = searchTerm.toLowerCase();
    return tribes.filter(t => 
      t.status === 'approved' && 
      (t.name.toLowerCase().includes(s) || 
       clans.some(c => c.tribeId === t.id && c.name.toLowerCase().includes(s)) ||
       branches.some(b => {
         const clan = clans.find(c => c.id === b.clanId);
         return clan?.tribeId === t.id && b.name.toLowerCase().includes(s);
       }) ||
       families.some(f => {
         const branch = branches.find(b => b.id === f.branchId);
         const clan = clans.find(c => c.id === branch?.clanId);
         return clan?.tribeId === t.id && f.name.toLowerCase().includes(s);
       }))
    );
  }, [tribes, clans, branches, families, searchTerm]);

  return (
    <div className="flex flex-col h-full bg-white border-l border-neutral-200 overflow-hidden" dir="rtl">
      <div className="p-4 border-b border-neutral-100 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-black text-neutral-900 flex items-center gap-2">
            <Filter size={16} className="text-indigo-600" />
            تصفح الهيكل
          </h3>
          <button 
            onClick={() => onSelect('tribe', 'all')}
            className="text-[10px] font-bold text-indigo-600 hover:bg-indigo-50 px-2 py-1 rounded-md transition-colors"
          >
            إعادة تعيين
          </button>
        </div>
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={14} />
          <input 
            type="text"
            placeholder="بحث في القبائل والأفخاذ..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pr-9 pl-3 py-2 bg-neutral-50 border border-neutral-100 rounded-xl text-xs outline-none focus:ring-2 focus:ring-indigo-500/20 transition-all font-medium"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
        <div className="space-y-1">
          {filteredTribes.map(tribe => (
            <NavigatorItem 
              key={tribe.id}
              item={tribe}
              type="tribe"
              level={0}
              expandedItems={expandedItems}
              onToggle={toggleExpand}
              onSelect={onSelect}
              selectedIds={selectedIds}
              clans={clans}
              branches={branches}
              families={families}
              searchTerm={searchTerm}
            />
          ))}
          {filteredTribes.length === 0 && (
            <div className="text-center py-8">
              <p className="text-[10px] font-bold text-neutral-400">لا توجد نتائج</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function NavigatorItem({ 
  item, 
  type, 
  level, 
  expandedItems, 
  onToggle, 
  onSelect,
  selectedIds,
  clans,
  branches,
  families,
  searchTerm
}: any) {
  const isSelected = selectedIds[`${type}Id`] === item.id;
  const isAncestorOfSelected = useMemo(() => {
    if (type === 'tribe') return selectedIds.clanId && clans.find((c: any) => c.id === selectedIds.clanId)?.tribeId === item.id;
    if (type === 'clan') return selectedIds.branchId && branches.find((b: any) => b.id === selectedIds.branchId)?.clanId === item.id;
    if (type === 'branch') return selectedIds.familyId && families.find((f: any) => f.id === selectedIds.familyId)?.branchId === item.id;
    return false;
  }, [item.id, type, selectedIds, clans, branches, families]);

  const expanded = expandedItems[item.id] || isAncestorOfSelected || (searchTerm && level < 3);

  const children = useMemo(() => {
    if (type === 'tribe') return clans.filter((c: any) => c.tribeId === item.id && c.status === 'approved');
    if (type === 'clan') return branches.filter((b: any) => b.clanId === item.id && b.status === 'approved');
    if (type === 'branch') return families.filter((f: any) => f.branchId === item.id && f.status === 'approved');
    return [];
  }, [item.id, type, clans, branches, families]);

  const hasChildren = children.length > 0;
  const childType = type === 'tribe' ? 'clan' : type === 'clan' ? 'branch' : type === 'branch' ? 'family' : null;

  return (
    <div className="space-y-0.5">
      <div 
        className={`
          flex items-center gap-2 p-2 rounded-xl transition-all cursor-pointer group
          ${isSelected ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-100' : 'hover:bg-neutral-50 text-neutral-600'}
        `}
        style={{ marginRight: `${level * 12}px` }}
        onClick={() => {
          onSelect(type, item.id);
          if (hasChildren && !expanded) onToggle(item.id);
        }}
      >
        {hasChildren ? (
          <button 
            onClick={(e) => {
              e.stopPropagation();
              onToggle(item.id);
            }}
            className={`p-0.5 rounded-md transition-colors ${isSelected ? 'hover:bg-white/20' : 'hover:bg-neutral-200'}`}
          >
            <ChevronLeft size={14} className={`transition-transform duration-300 ${expanded ? '-rotate-90' : ''}`} />
          </button>
        ) : (
          <div className="w-4" />
        )}
        
        <div className={`p-1.5 rounded-lg ${isSelected ? 'bg-white/20' : 'bg-neutral-100 group-hover:bg-white'}`}>
          {type === 'tribe' ? <TreePine size={12} /> : <Users size={12} />}
        </div>

        <span className="text-[11px] font-bold flex-1 truncate">{item.name}</span>

        {isSelected && (
          <div className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />
        )}
      </div>

      <AnimatePresence>
        {expanded && hasChildren && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            {children.map((child: any) => (
              <NavigatorItem 
                key={child.id}
                item={child}
                type={childType}
                level={level + 1}
                expandedItems={expandedItems}
                onToggle={onToggle}
                onSelect={onSelect}
                selectedIds={selectedIds}
                clans={clans}
                branches={branches}
                families={families}
                searchTerm={searchTerm}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
