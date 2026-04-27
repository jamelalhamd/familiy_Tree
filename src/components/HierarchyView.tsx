import React, { useState, useEffect, useMemo } from 'react';
import { collection, onSnapshot, db, auth, doc, updateDoc, query, where, getDocs, deleteDoc, serverTimestamp, handleFirestoreError, OperationType } from '../firebase';
import { Tribe, Clan, Branch, Family, UserProfile, Individual } from '../types';
import { 
  Search, 
  TreePine, 
  Plus, 
  ChevronRight, 
  Users, 
  Shield, 
  Clock, 
  CheckCircle2, 
  XCircle, 
  Filter,
  ArrowUpDown,
  Edit2,
  Trash2,
  LayoutGrid,
  List,
  ChevronLeft,
  AlertTriangle,
  Network,
  ArrowRight,
  Info,
  Calendar,
  Eye
} from 'lucide-react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

type ViewMode = 'grid' | 'list' | 'tree' | 'drilldown';
type TabType = 'all' | 'pending' | 'permissions';

export default function HierarchyView() {
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('drilldown');
  const [activeTab, setActiveTab] = useState<TabType>('all');
  const [searchTerm, setSearchTerm] = useState('');

  const canAddTribe = profile?.role === 'global_admin';

  // Expanded states for drilldown
  const [expandedItems, setExpandedItems] = useState<Record<string, boolean>>({});
  const [deleteConfirm, setDeleteConfirm] = useState<{ type: string, id: string, name: string } | null>(null);

  const toggleExpand = (id: string) => {
    setExpandedItems(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Data states
  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [clans, setClans] = useState<Clan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);

  // Selection states for drill-down
  const [selectedTribe, setSelectedTribe] = useState<Tribe | null>(null);
  const [selectedClan, setSelectedClan] = useState<Clan | null>(null);
  const [selectedBranch, setSelectedBranch] = useState<Branch | null>(null);

  useEffect(() => {
    if (auth.currentUser) {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const unsubscribe = onSnapshot(userRef, (doc) => {
        if (doc.exists()) setProfile(doc.data() as UserProfile);
      }, (error) => {
        handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser?.uid}`);
      });
      return unsubscribe;
    }
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;

    const unsubTribes = onSnapshot(collection(db, 'tribes'), (s) => setTribes(s.docs.map(d => ({ id: d.id, ...d.data() } as Tribe))), (error) => {
      handleFirestoreError(error, OperationType.GET, 'tribes');
    });
    const unsubClans = onSnapshot(collection(db, 'clans'), (s) => setClans(s.docs.map(d => ({ id: d.id, ...d.data() } as Clan))), (error) => {
      handleFirestoreError(error, OperationType.GET, 'clans');
    });
    const unsubBranches = onSnapshot(collection(db, 'branches'), (s) => setBranches(s.docs.map(d => ({ id: d.id, ...d.data() } as Branch))), (error) => {
      handleFirestoreError(error, OperationType.GET, 'branches');
    });
    const unsubFamilies = onSnapshot(collection(db, 'families'), (s) => setFamilies(s.docs.map(d => ({ id: d.id, ...d.data() } as Family))), (error) => {
      handleFirestoreError(error, OperationType.GET, 'families');
    });
    const individualsQuery = (profile?.role === 'global_admin' || profile?.role === 'admin')
      ? query(collection(db, 'individuals'))
      : query(collection(db, 'individuals'), where('status', '==', 'approved'));

    const unsubInd = onSnapshot(individualsQuery, (s) => {
      const allInds = s.docs.map(d => ({ id: d.id, ...d.data() } as Individual));
      // Filter out individuals without full hierarchy (clan, branch, family)
      const validInds = allInds.filter(ind => 
        ind.clanId && ind.clanId !== 'none' && 
        ind.branchId && ind.branchId !== 'none' && 
        ind.familyId && ind.familyId !== 'none'
      );
      setIndividuals(validInds);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'individuals');
    });
    
    let unsubUsers: (() => void) | undefined;
    if (profile?.role === 'global_admin') {
      unsubUsers = onSnapshot(collection(db, 'users'), (s) => setUsers(s.docs.map(d => ({ uid: d.id, ...d.data() } as UserProfile))), (error) => {
        handleFirestoreError(error, OperationType.GET, 'users');
      });
    }

    return () => {
      unsubTribes(); unsubClans(); unsubBranches(); unsubFamilies(); unsubInd();
      if (unsubUsers) unsubUsers();
    };
  }, [profile, auth.currentUser]);

  const getPermissions = (type: string, id: string, parentIds: { tribeId?: string, clanId?: string, branchId?: string } = {}) => {
    if (profile?.role === 'global_admin' || profile?.role === 'admin') return { edit: true, delete: true, addChild: true };
    
    const managedEntities = profile?.managedEntities || [];
    
    // Check if user manages this entity directly or any of its parents
    const hasDirectPermission = managedEntities.some(e => e.type === type && e.id === id);
    const hasParentPermission = managedEntities.some(e => 
      (e.type === 'tribe' && parentIds.tribeId === e.id) ||
      (e.type === 'clan' && parentIds.clanId === e.id) ||
      (e.type === 'branch' && parentIds.branchId === e.id)
    );

    if (hasParentPermission) {
      return { edit: true, delete: true, addChild: true };
    }

    if (hasDirectPermission) {
      // Direct manager can edit and add children, but deletion needs approval (sets delete_pending)
      return { edit: true, delete: true, addChild: true };
    }

    // Legacy check for backward compatibility
    if (profile?.managedEntityType && profile?.managedEntityId) {
      const managedType = profile.managedEntityType;
      const managedId = profile.managedEntityId;

      const managesParent = 
        (managedType === 'tribe' && parentIds.tribeId === managedId) ||
        (managedType === 'clan' && parentIds.clanId === managedId) ||
        (managedType === 'branch' && parentIds.branchId === managedId);

      const managesDirectly = managedType === type && managedId === id;

      if (managesParent) return { edit: true, delete: true, addChild: true };
      if (managesDirectly) return { edit: true, delete: true, addChild: true };
    }

    return { edit: false, delete: false, addChild: false };
  };

  const handleApprove = async (collectionName: string, id: string) => {
    try {
      await updateDoc(doc(db, collectionName, id), { status: 'approved' });
    } catch (error) {
      console.error('Error approving:', error);
    }
  };

  const handleReject = async (collectionName: string, id: string) => {
    if (!window.confirm('هل أنت متأكد من رفض وحذف هذا الطلب؟')) return;
    try {
      await deleteDoc(doc(db, collectionName, id));
    } catch (error) {
      console.error('Error rejecting:', error);
    }
  };

  const triggerDelete = (type: string, id: string, name: string) => {
    let hasChildren = false;
    let message = '';

    if (type === 'tribe') {
      hasChildren = clans.some(c => c.tribeId === id) || individuals.some(i => i.tribeId === id);
      message = 'يرجى حذف العشائر التابعة أولاً.';
    } else if (type === 'clan') {
      hasChildren = branches.some(b => b.clanId === id) || individuals.some(i => i.clanId === id);
      message = 'يرجى حذف الأفخاذ التابعة أولاً.';
    } else if (type === 'branch') {
      hasChildren = families.some(f => f.branchId === id) || individuals.some(i => i.branchId === id);
      message = 'يرجى حذف العائلات التابعة أولاً.';
    } else if (type === 'family') {
      hasChildren = individuals.some(i => i.familyId === id);
      message = 'يرجى حذف الأفراد التابعين أولاً.';
    }

    if (hasChildren) {
      alert(message);
      return;
    }

    setDeleteConfirm({ type, id, name });
  };

  const confirmDelete = async () => {
    if (!deleteConfirm) return;
    const { type, id } = deleteConfirm;
    
    try {
      const collectionName = type === 'tribe' ? 'tribes' : type === 'clan' ? 'clans' : type === 'branch' ? 'branches' : 'families';
      
      // Instead of direct deletion, set status to delete_pending for admin review
      await updateDoc(doc(db, collectionName, id), { 
        status: 'delete_pending',
        updatedAt: serverTimestamp()
      });
      
      alert('تم إرسال طلب الحذف للمسؤول بنجاح.');
      
      // Reset selection if deleted
      if (selectedTribe?.id === id) setSelectedTribe(null);
      if (selectedClan?.id === id) setSelectedClan(null);
      if (selectedBranch?.id === id) setSelectedBranch(null);
      setDeleteConfirm(null);
    } catch (error) {
      console.error('Error requesting deletion:', error);
      alert('حدث خطأ أثناء إرسال طلب الحذف.');
    }
  };

  const filteredTribes = useMemo(() => {
    let result = tribes;
    if (activeTab === 'pending') result = result.filter(t => t.status === 'pending');
    else result = result.filter(t => t.status === 'approved');

    if (searchTerm) {
      result = result.filter(t => t.name.includes(searchTerm));
    }
    return result;
  }, [tribes, activeTab, searchTerm]);

  const currentClans = useMemo(() => {
    if (!selectedTribe) return [];
    return clans.filter(c => c.tribeId === selectedTribe.id && c.status === 'approved');
  }, [clans, selectedTribe]);

  const currentBranches = useMemo(() => {
    if (!selectedClan) return [];
    return branches.filter(b => b.clanId === selectedClan.id && b.status === 'approved');
  }, [branches, selectedClan]);

  const currentFamilies = useMemo(() => {
    if (!selectedBranch) return [];
    return families.filter(f => f.branchId === selectedBranch.id && f.status === 'approved');
  }, [families, selectedBranch]);

  const pendingCount = useMemo(() => {
    return tribes.filter(t => t.status === 'pending').length + 
           clans.filter(c => c.status === 'pending').length + 
           branches.filter(b => b.status === 'pending').length + 
           families.filter(f => f.status === 'pending').length;
  }, [tribes, clans, branches, families]);

  const globalSearchResults = useMemo(() => {
    if (!searchTerm || activeTab !== 'all') return [];
    
    const results: any[] = [];
    tribes.filter(t => t.status === 'approved' && t.name.includes(searchTerm)).forEach(t => results.push({ ...t, type: 'tribe' }));
    clans.filter(c => c.status === 'approved' && c.name.includes(searchTerm)).forEach(c => results.push({ ...c, type: 'clan' }));
    branches.filter(b => b.status === 'approved' && b.name.includes(searchTerm)).forEach(b => results.push({ ...b, type: 'branch' }));
    families.filter(f => f.status === 'approved' && f.name.includes(searchTerm)).forEach(f => results.push({ ...f, type: 'family' }));
    
    return results;
  }, [searchTerm, tribes, clans, branches, families, activeTab]);

  const handleSearchResultClick = (item: any) => {
    setSearchTerm('');
    navigate(`/hierarchy/${item.type}/${item.id}`);
  };

  return (
    <div className="space-y-8" dir="rtl">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">إدارة الهيكل التنظيمي</h2>
          <p className="text-neutral-500 mt-1">نظام إدارة القبائل والعشائر المتسلسل.</p>
        </div>
        <div className="flex items-center gap-3">
          {profile?.role === 'global_admin' && (
            <button
              onClick={() => navigate('/hierarchy/tribe/new')}
              className="flex items-center gap-2 px-6 py-3 bg-neutral-900 text-white rounded-2xl font-bold hover:bg-neutral-800 transition-all shadow-lg shadow-neutral-200"
            >
              <Plus size={20} />
              <span>إضافة قبيلة</span>
            </button>
          )}
        </div>
      </div>

      {/* Navigation Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm overflow-x-auto whitespace-nowrap">
        <button 
          onClick={() => { setSelectedTribe(null); setSelectedClan(null); setSelectedBranch(null); }}
          className={`flex items-center gap-1 hover:text-neutral-900 transition-colors ${!selectedTribe ? 'text-neutral-900 font-bold' : 'text-neutral-400'}`}
        >
          <TreePine size={16} />
          <span>القبائل</span>
        </button>
        {selectedTribe && (
          <>
            <ChevronLeft size={14} className="text-neutral-300" />
            <button 
              onClick={() => { setSelectedClan(null); setSelectedBranch(null); }}
              className={`flex items-center gap-1 hover:text-neutral-900 transition-colors ${selectedTribe && !selectedClan ? 'text-neutral-900 font-bold' : 'text-neutral-400'}`}
            >
              <Users size={16} />
              <span>{selectedTribe.name}</span>
            </button>
          </>
        )}
        {selectedClan && (
          <>
            <ChevronLeft size={14} className="text-neutral-300" />
            <button 
              onClick={() => setSelectedBranch(null)}
              className={`flex items-center gap-1 hover:text-neutral-900 transition-colors ${selectedClan && !selectedBranch ? 'text-neutral-900 font-bold' : 'text-neutral-400'}`}
            >
              <Users size={16} />
              <span>{selectedClan.name}</span>
            </button>
          </>
        )}
        {selectedBranch && (
          <>
            <ChevronLeft size={14} className="text-neutral-300" />
            <span className="text-neutral-900 font-bold flex items-center gap-1">
              <Users size={16} />
              <span>{selectedBranch.name}</span>
            </span>
          </>
        )}
      </div>

      {/* Tabs Section */}
      <div className="flex items-center gap-4 border-b border-neutral-200">
        <button
          onClick={() => setActiveTab('all')}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 ${activeTab === 'all' ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-400 hover:text-neutral-600'}`}
        >
          إدارة الهيكل
        </button>
        <button
          onClick={() => setActiveTab('pending')}
          className={`px-6 py-3 font-bold text-sm transition-all border-b-2 flex items-center gap-2 ${activeTab === 'pending' ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-400 hover:text-neutral-600'}`}
        >
          طلبات الانتظار
          {pendingCount > 0 && (
            <span className="w-5 h-5 bg-red-500 text-white text-[10px] rounded-full flex items-center justify-center">
              {pendingCount}
            </span>
          )}
        </button>
        {profile?.role === 'global_admin' && (
          <button
            onClick={() => setActiveTab('permissions')}
            className={`px-6 py-3 font-bold text-sm transition-all border-b-2 ${activeTab === 'permissions' ? 'border-neutral-900 text-neutral-900' : 'border-transparent text-neutral-400 hover:text-neutral-600'}`}
          >
            الصلاحيات
          </button>
        )}
      </div>

      {activeTab === 'all' && (
        <div className="space-y-6">
          {/* Toolbar */}
          <div className="flex flex-col lg:flex-row gap-4 items-center justify-between">
            <div className="relative flex-1 w-full max-w-md">
              <Search className="absolute right-4 top-1/2 -translate-y-1/2 text-neutral-400" size={20} />
              <input
                type="text"
                placeholder="بحث..."
                className="w-full pr-12 pl-4 py-3 bg-white border border-neutral-200 rounded-2xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2 bg-white p-1 rounded-2xl border border-neutral-200 shadow-sm">
              <button
                onClick={() => setViewMode('drilldown')}
                className={`p-2 rounded-xl transition-all ${viewMode === 'drilldown' ? 'bg-neutral-900 text-white' : 'text-neutral-400 hover:bg-neutral-50'}`}
                title="عرض هرمي (Accordion)"
              >
                <LayoutGrid size={20} />
              </button>
              <button
                onClick={() => setViewMode('grid')}
                className={`p-2 rounded-xl transition-all ${viewMode === 'grid' ? 'bg-neutral-900 text-white' : 'text-neutral-400 hover:bg-neutral-50'}`}
                title="عرض الشبكة"
              >
                <LayoutGrid size={20} />
              </button>
              <button
                onClick={() => setViewMode('list')}
                className={`p-2 rounded-xl transition-all ${viewMode === 'list' ? 'bg-neutral-900 text-white' : 'text-neutral-400 hover:bg-neutral-50'}`}
                title="عرض القائمة"
              >
                <List size={20} />
              </button>
              <button
                onClick={() => setViewMode('tree')}
                className={`p-2 rounded-xl transition-all ${viewMode === 'tree' ? 'bg-neutral-900 text-white' : 'text-neutral-400 hover:bg-neutral-50'}`}
                title="عرض الشجرة"
              >
                <Network size={20} />
              </button>
            </div>
          </div>

          {/* Main Content View */}
          <AnimatePresence mode="wait">
            {viewMode === 'drilldown' ? (
              <motion.div
                key="drill-down-accordion"
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -20 }}
                className="space-y-4"
              >
                {filteredTribes.map(tribe => (
                  <DrillDownItem 
                    key={tribe.id}
                    entity={tribe}
                    type="tribe"
                    level={1}
                    expandedItems={expandedItems}
                    onToggle={toggleExpand}
                    clans={clans}
                    branches={branches}
                    families={families}
                    individuals={individuals}
                    onDelete={triggerDelete}
                    getPermissions={getPermissions}
                    isAdmin={profile?.role === 'global_admin'}
                    navigate={navigate}
                    profile={profile}
                  />
                ))}
              </motion.div>
            ) : viewMode === 'tree' ? (
              <motion.div
                key="tree-view"
                initial={{ opacity: 0, scale: 0.95 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className="bg-neutral-50 p-8 rounded-3xl border border-neutral-200 shadow-sm overflow-x-auto relative"
              >
                {/* Subtle Grid Background for Hierarchy Tree */}
                <div className="absolute inset-0 opacity-[0.03] pointer-events-none" 
                  style={{ 
                    backgroundImage: 'linear-gradient(#000 1px, transparent 1px), linear-gradient(90deg, #000 1px, transparent 1px)',
                    backgroundSize: '40px 40px'
                  }} 
                />
                <div className="relative z-10">
                  <TreeView 
                    tribes={tribes.filter(t => t.status === 'approved')}
                    clans={clans.filter(c => c.status === 'approved')}
                    branches={branches.filter(b => b.status === 'approved')}
                    families={families.filter(f => f.status === 'approved')}
                    onSelect={(type, id) => {
                      if (type === 'tribe') {
                        const t = tribes.find(x => x.id === id);
                        if (t) { setSelectedTribe(t); setSelectedClan(null); setSelectedBranch(null); setViewMode('grid'); }
                      } else if (type === 'clan') {
                        const c = clans.find(x => x.id === id);
                        if (c) { 
                          const t = tribes.find(x => x.id === c.tribeId);
                          setSelectedTribe(t || null); setSelectedClan(c); setSelectedBranch(null); setViewMode('grid'); 
                        }
                      }
                    }}
                    onAddChild={(type, parentId, extraParams = {}) => {
                      const path = type === 'clan' ? 'clan' : type === 'branch' ? 'branch' : 'family';
                      const parentParam = type === 'clan' ? 'tribeId' : type === 'branch' ? 'clanId' : 'branchId';
                      const params = new URLSearchParams();
                      params.set(parentParam, parentId);
                      Object.entries(extraParams).forEach(([key, value]) => {
                        if (value) params.set(key, value as string);
                      });
                      navigate(`/hierarchy/${path}/new?${params.toString()}`);
                    }}
                    onDelete={triggerDelete}
                    getPermissions={getPermissions}
                    navigate={navigate}
                  />
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="drill-down-view"
                initial={{ opacity: 0, x: 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -20 }}
                className="space-y-8"
              >
                {/* Level 1: Tribes or Global Search Results */}
                {!selectedTribe && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                        {searchTerm ? <Search size={24} /> : <TreePine size={24} />}
                        {searchTerm ? `نتائج البحث عن "${searchTerm}"` : 'القبائل المتاحة'}
                      </h3>
                    </div>
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" : "space-y-4"}>
                      {searchTerm ? (
                        globalSearchResults.map(item => (
                          <EntityCard 
                            key={`${item.type}-${item.id}`} 
                            entity={item} 
                            type={item.type} 
                            viewMode={viewMode}
                            onSelect={() => handleSearchResultClick(item)}
                            onEdit={() => {
                              const path = item.type === 'tribe' ? 'tribe' : item.type === 'clan' ? 'clan' : item.type === 'branch' ? 'branch' : 'family';
                              navigate(`/hierarchy/${path}/new?editId=${item.id}`);
                            }}
                            onDelete={() => triggerDelete(item.type, item.id!, item.name)}
                            canManage={getPermissions(item.type, item.id!, { tribeId: item.tribeId, clanId: item.clanId, branchId: item.branchId }).edit}
                            onAssign={() => navigate(`/users?assignType=${item.type}&assignId=${item.id}`)}
                            isAdmin={profile?.role === 'global_admin' || profile?.role === 'admin'}
                            isSearchResult={true}
                            profile={profile}
                            individuals={individuals}
                            navigate={navigate}
                          />
                        ))
                      ) : (
                        filteredTribes.map(tribe => (
                          <EntityCard 
                            key={tribe.id} 
                            entity={tribe} 
                            type="tribe" 
                            viewMode={viewMode}
                            onSelect={() => setSelectedTribe(tribe)}
                            onEdit={() => navigate(`/hierarchy/tribe/new?editId=${tribe.id}`)}
                            onDelete={() => triggerDelete('tribe', tribe.id!, tribe.name)}
                            onAddChild={() => navigate(`/hierarchy/clan/new?tribeId=${tribe.id}`)}
                            childTypeLabel="عشيرة"
                            canManage={getPermissions('tribe', tribe.id!).edit}
                            onAssign={() => navigate(`/users?assignType=tribe&assignId=${tribe.id}`)}
                            isAdmin={profile?.role === 'global_admin' || profile?.role === 'admin'}
                            profile={profile}
                            individuals={individuals}
                            navigate={navigate}
                          />
                        ))
                      )}
                    </div>
                    {searchTerm && globalSearchResults.length === 0 && (
                      <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-neutral-200">
                        <p className="text-neutral-400">لم يتم العثور على نتائج تطابق بحثك.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Level 2: Clans of selected Tribe */}
                {selectedTribe && !selectedClan && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                        <Users size={24} />
                        عشائر {selectedTribe.name}
                      </h3>
                      {getPermissions('clan', '', { tribeId: selectedTribe.id }).addChild && (
                        <button
                          onClick={() => navigate(`/hierarchy/clan/new?tribeId=${selectedTribe.id}`)}
                          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white rounded-xl text-sm font-bold hover:bg-neutral-800 transition-all"
                        >
                          <Plus size={18} />
                          إضافة عشيرة
                        </button>
                      )}
                    </div>
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" : "space-y-4"}>
                      {currentClans.map(clan => (
                        <EntityCard 
                          key={clan.id} 
                          entity={clan} 
                          type="clan" 
                          viewMode={viewMode}
                          onSelect={() => setSelectedClan(clan)}
                          onEdit={() => navigate(`/hierarchy/clan/new?editId=${clan.id}&tribeId=${selectedTribe.id}`)}
                          onDelete={() => triggerDelete('clan', clan.id!, clan.name)}
                          onAddChild={() => navigate(`/hierarchy/branch/new?clanId=${clan.id}&tribeId=${selectedTribe.id}`)}
                          childTypeLabel="فخذ"
                          canManage={getPermissions('clan', clan.id!, { tribeId: selectedTribe.id }).edit}
                          onAssign={() => navigate(`/users?assignType=clan&assignId=${clan.id}`)}
                          isAdmin={profile?.role === 'global_admin' || profile?.role === 'admin'}
                          profile={profile}
                          individuals={individuals}
                          navigate={navigate}
                        />
                      ))}
                    </div>
                    {currentClans.length === 0 && (
                      <div className="text-center py-12 bg-white rounded-3xl border border-dashed border-neutral-200">
                        <p className="text-neutral-400">لا توجد عشائر مضافة لهذه القبيلة بعد.</p>
                      </div>
                    )}
                  </div>
                )}

                {/* Level 3: Branches of selected Clan */}
                {selectedClan && !selectedBranch && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                        <Users size={24} />
                        أفخاذ {selectedClan.name}
                      </h3>
                      {getPermissions('branch', '', { tribeId: selectedTribe?.id, clanId: selectedClan.id }).addChild && (
                        <button
                          onClick={() => navigate(`/hierarchy/branch/new?clanId=${selectedClan.id}&tribeId=${selectedTribe?.id}`)}
                          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white rounded-xl text-sm font-bold hover:bg-neutral-800 transition-all"
                        >
                          <Plus size={18} />
                          إضافة فخذ
                        </button>
                      )}
                    </div>
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" : "space-y-4"}>
                      {currentBranches.map(branch => (
                        <EntityCard 
                          key={branch.id} 
                          entity={branch} 
                          type="branch" 
                          viewMode={viewMode}
                          onSelect={() => setSelectedBranch(branch)}
                          onEdit={() => navigate(`/hierarchy/branch/new?editId=${branch.id}&clanId=${selectedClan.id}`)}
                          onDelete={() => triggerDelete('branch', branch.id!, branch.name)}
                          onAddChild={() => navigate(`/hierarchy/family/new?branchId=${branch.id}&clanId=${selectedClan.id}&tribeId=${selectedTribe?.id}`)}
                          childTypeLabel="عائلة"
                          canManage={getPermissions('branch', branch.id!, { tribeId: selectedTribe?.id, clanId: selectedClan.id }).edit}
                          onAssign={() => navigate(`/users?assignType=branch&assignId=${branch.id}`)}
                          isAdmin={profile?.role === 'global_admin' || profile?.role === 'admin'}
                          profile={profile}
                          individuals={individuals}
                          navigate={navigate}
                        />
                      ))}
                    </div>
                  </div>
                )}

                {/* Level 4: Families of selected Branch */}
                {selectedBranch && (
                  <div className="space-y-6">
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
                        <Users size={24} />
                        عائلات {selectedBranch.name}
                      </h3>
                      {getPermissions('family', '', { tribeId: selectedTribe?.id, clanId: selectedClan?.id, branchId: selectedBranch.id }).addChild && (
                        <button
                          onClick={() => navigate(`/hierarchy/family/new?branchId=${selectedBranch.id}&clanId=${selectedClan?.id}&tribeId=${selectedTribe?.id}`)}
                          className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white rounded-xl text-sm font-bold hover:bg-neutral-800 transition-all"
                        >
                          <Plus size={18} />
                          إضافة عائلة
                        </button>
                      )}
                    </div>
                    <div className={viewMode === 'grid' ? "grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" : "space-y-4"}>
                      {currentFamilies.map(family => (
                        <EntityCard 
                          key={family.id} 
                          entity={family} 
                          type="family" 
                          viewMode={viewMode}
                          onSelect={() => {}}
                          onEdit={() => navigate(`/hierarchy/family/new?editId=${family.id}&branchId=${selectedBranch.id}`)}
                          onDelete={() => triggerDelete('family', family.id!, family.name)}
                          canManage={getPermissions('family', family.id!, { tribeId: selectedTribe?.id, clanId: selectedClan?.id, branchId: selectedBranch.id }).edit}
                          onAssign={() => navigate(`/users?assignType=family&assignId=${family.id}`)}
                          isAdmin={profile?.role === 'global_admin' || profile?.role === 'admin'}
                          profile={profile}
                          individuals={individuals}
                          navigate={navigate}
                        />
                      ))}
                    </div>
                  </div>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {activeTab === 'pending' && (
        <div className="space-y-8">
          <PendingSection 
            title="قبائل بانتظار الموافقة" 
            items={tribes.filter(t => t.status === 'pending')} 
            collectionName="tribes"
            onApprove={handleApprove}
            onReject={handleReject}
          />
          <PendingSection 
            title="عشائر بانتظار الموافقة" 
            items={clans.filter(c => c.status === 'pending')} 
            collectionName="clans"
            onApprove={handleApprove}
            onReject={handleReject}
          />
          <PendingSection 
            title="أفخاذ بانتظار الموافقة" 
            items={branches.filter(b => b.status === 'pending')} 
            collectionName="branches"
            onApprove={handleApprove}
            onReject={handleReject}
          />
          <PendingSection 
            title="عائلات بانتظار الموافقة" 
            items={families.filter(f => f.status === 'pending')} 
            collectionName="families"
            onApprove={handleApprove}
            onReject={handleReject}
          />
          {pendingCount === 0 && (
            <div className="text-center py-20 bg-white rounded-3xl border border-neutral-200">
              <Clock className="mx-auto text-neutral-200 mb-4" size={48} />
              <p className="text-neutral-500 font-bold">لا توجد طلبات معلقة حالياً.</p>
            </div>
          )}
        </div>
      )}

      {activeTab === 'permissions' && (
        <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
          <table className="w-full text-right">
            <thead>
              <tr className="bg-neutral-50 border-b border-neutral-200">
                <th className="px-6 py-4 text-sm font-bold text-neutral-500">المستخدم</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-500">المستوى المدار</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-500">الكيان المدار</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-500">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {users.filter(u => u.role !== 'global_admin').map(user => (
                <tr key={user.uid} className="hover:bg-neutral-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-neutral-100 rounded-full flex items-center justify-center text-neutral-400 font-bold">
                        {user.displayName?.[0] || user.email[0].toUpperCase()}
                      </div>
                      <div>
                        <p className="font-bold text-neutral-900">{user.displayName || 'بدون اسم'}</p>
                        <p className="text-xs text-neutral-500">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {user.managedEntities && user.managedEntities.length > 0 ? (
                        user.managedEntities.map((entity, idx) => (
                          <span key={idx} className="px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded text-[10px] font-bold">
                            {entity.type === 'tribe' ? 'قبيلة' : 
                             entity.type === 'clan' ? 'عشيرة' : 
                             entity.type === 'branch' ? 'فخذ' : 'عائلة'}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm font-medium text-neutral-600">
                          {user.managedEntityType === 'tribe' ? 'قبيلة' : 
                           user.managedEntityType === 'clan' ? 'عشيرة' : 
                           user.managedEntityType === 'branch' ? 'فخذ' : 
                           user.managedEntityType === 'family' ? 'عائلة' : 'مستخدم عادي'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {user.managedEntities && user.managedEntities.length > 0 ? (
                        user.managedEntities.map((entity, idx) => (
                          <span key={idx} className="text-sm font-medium text-neutral-900">
                            {entity.name}{idx < user.managedEntities.length - 1 ? '، ' : ''}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm font-medium text-neutral-900">
                          {user.managedEntityId ? (
                            tribes.find(t => t.id === user.managedEntityId)?.name ||
                            clans.find(c => c.id === user.managedEntityId)?.name ||
                            branches.find(b => b.id === user.managedEntityId)?.name ||
                            families.find(f => f.id === user.managedEntityId)?.name || 'غير موجود'
                          ) : '-'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <button 
                      onClick={() => navigate(`/users?uid=${user.uid}`)}
                      className="p-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-all"
                    >
                      <Shield size={18} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deleteConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border border-red-100"
            >
              <div className="w-16 h-16 bg-red-50 text-red-500 rounded-2xl flex items-center justify-center mb-6 mx-auto">
                <AlertTriangle size={32} />
              </div>
              <h3 className="text-2xl font-bold text-neutral-900 text-center mb-2">تأكيد الحذف</h3>
              <p className="text-neutral-500 text-center mb-8">
                هل أنت متأكد من حذف <span className="font-bold text-red-600">"{deleteConfirm.name}"</span>؟ 
                هذا الإجراء لا يمكن التراجع عنه وسيتم حذف كافة البيانات المرتبطة.
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setDeleteConfirm(null)}
                  className="flex-1 px-6 py-3 bg-neutral-100 text-neutral-900 rounded-xl font-bold hover:bg-neutral-200 transition-all"
                >
                  إلغاء
                </button>
                <button
                  onClick={confirmDelete}
                  className="flex-1 px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-200"
                >
                  تأكيد الحذف
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}

function DrillDownItem({ 
  entity, 
  type, 
  level, 
  expandedItems, 
  onToggle, 
  clans, 
  branches, 
  families, 
  individuals, 
  onDelete, 
  getPermissions, 
  isAdmin, 
  navigate,
  profile,
  parentIds = {}
}: any) {
  const expanded = expandedItems[entity.id!];
  
  const hasChildren = useMemo(() => {
    if (type === 'tribe') return clans.some((c: any) => c.tribeId === entity.id) || individuals.some((i: any) => i.tribeId === entity.id);
    if (type === 'clan') return branches.some((b: any) => b.clanId === entity.id) || individuals.some((i: any) => i.clanId === entity.id);
    if (type === 'branch') return families.some((f: any) => f.branchId === entity.id) || individuals.some((i: any) => i.branchId === entity.id);
    if (type === 'family') return individuals.some((i: any) => i.familyId === entity.id);
    return false;
  }, [entity.id, type, clans, branches, families, individuals]);

  const levelStyles = {
    1: 'bg-white text-neutral-900 border-neutral-200',
    2: 'bg-neutral-50 text-neutral-900 border-neutral-200',
    3: 'bg-neutral-100 text-neutral-900 border-neutral-300',
    4: 'bg-neutral-200 text-neutral-900 border-neutral-400'
  }[level as 1|2|3|4];

  const childType = type === 'tribe' ? 'clan' : type === 'clan' ? 'branch' : type === 'branch' ? 'family' : null;
  
  const children = useMemo(() => {
    if (type === 'tribe') return clans.filter((c: any) => c.tribeId === entity.id && c.status === 'approved');
    if (type === 'clan') return branches.filter((b: any) => b.clanId === entity.id && b.status === 'approved');
    if (type === 'branch') return families.filter((f: any) => f.branchId === entity.id && f.status === 'approved');
    return [];
  }, [entity.id, type, clans, branches, families]);

  const currentParentIds = {
    ...parentIds,
    [`${type}Id`]: entity.id
  };

  const permissions = getPermissions(type, entity.id!, parentIds);

  const handleAddChild = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!childType) return;
    const path = childType === 'clan' ? 'clan' : childType === 'branch' ? 'branch' : 'family';
    const parentParam = childType === 'clan' ? 'tribeId' : childType === 'branch' ? 'clanId' : 'branchId';
    
    const params = new URLSearchParams();
    params.set(parentParam, entity.id);
    Object.entries(parentIds).forEach(([key, value]) => {
      if (value) params.set(key, value as string);
    });
    
    navigate(`/hierarchy/${path}/new?${params.toString()}`);
  };

  return (
    <div className="space-y-2">
      <div 
        className={`flex flex-wrap items-center justify-between p-4 rounded-2xl border shadow-sm transition-all ${levelStyles} ${level > 1 ? 'mr-8' : ''} gap-4`}
      >
        <div 
          className="flex items-center gap-3 cursor-pointer min-w-[200px]"
          onClick={() => onToggle(entity.id!)}
        >
          {childType && (
            <motion.div
              animate={{ rotate: expanded ? 90 : 0 }}
              className="text-current opacity-60"
            >
              <ChevronLeft size={20} />
            </motion.div>
          )}
          <div className="flex items-center gap-2">
            {type === 'tribe' ? <TreePine size={20} /> : <Users size={20} />}
            <div className="flex flex-col">
              <span className="font-bold text-lg">{entity.name}</span>
              {(entity.headId || entity.sheikhName || entity.leaderName || (entity.sheikhs && entity.sheikhs.length > 0)) && (
                <span className="text-[10px] text-amber-600 font-bold flex items-center gap-1">
                  <Shield size={10} />
                  {entity.headId 
                    ? (individuals.find(i => i.id === entity.headId)?.fullName || '...')
                    : (entity.sheikhName || entity.leaderName || entity.sheikhs?.[0])
                  }
                </span>
              )}
              {type === 'clan' && entity.commonName && (
                <div className="flex flex-wrap gap-2 mt-1">
                  <span className="text-[9px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold border border-indigo-100">
                    المتعارف عليها: {entity.commonName}
                  </span>
                </div>
              )}
            </div>
          </div>
          {hasChildren && (
            <span className="text-xs px-3 py-1 bg-neutral-900 text-white rounded-full font-bold">
              {children.length} {type === 'tribe' ? 'عشيرة' : type === 'clan' ? 'فخذ' : type === 'branch' ? 'عائلة' : ''}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {childType && (profile?.role === 'global_admin' || profile?.role === 'admin' || permissions.addChild) && (
            <button
              onClick={handleAddChild}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-xl transition-all shadow-md active:scale-95"
              title={`إضافة ${childType === 'clan' ? 'عشيرة' : childType === 'branch' ? 'فخذ' : 'عائلة'}`}
            >
              <Plus size={20} />
              <span className="text-sm font-bold">إضافة {childType === 'clan' ? 'عشيرة' : childType === 'branch' ? 'فخذ' : 'عائلة'}</span>
            </button>
          )}
          
          <div className="flex items-center gap-1 bg-white/50 p-1 rounded-xl border border-neutral-100">
            <button 
              onClick={(e) => { e.stopPropagation(); navigate(`/hierarchy/${type}/${entity.id}`); }}
              className="flex items-center gap-1 px-3 py-2 text-neutral-600 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-all"
              title="عرض التفاصيل"
            >
              <Info size={18} />
              <span className="text-xs font-bold">التفاصيل</span>
            </button>
            {(profile?.role === 'global_admin' || profile?.role === 'admin' || isAdmin) && (
              <button 
                onClick={(e) => { e.stopPropagation(); navigate(`/users?assignType=${type}&assignId=${entity.id}`); }}
                className="flex items-center gap-1 px-3 py-2 text-amber-600 hover:bg-amber-50 rounded-lg transition-all"
                title="تعيين مسؤول"
              >
                <Shield size={18} />
                <span className="text-xs font-bold">صلاحيات</span>
              </button>
            )}
            <button 
              onClick={(e) => { e.stopPropagation(); navigate(`/interactive?${type}Id=${entity.id}`); }}
              className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-all"
              title="عرض في الشجرة التفاعلية"
            >
              <Eye size={18} />
              <span className="text-xs font-bold">تفاعلي</span>
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); navigate(`/interactive?${type}Id=${entity.id}`); }}
              className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-lg transition-all"
              title="عرض في الشجرة العمودية"
            >
              <ArrowUpDown size={18} />
              <span className="text-xs font-bold">عمودي</span>
            </button>
            {(profile?.role === 'global_admin' || profile?.role === 'admin' || permissions.edit) && (
              <button 
                onClick={(e) => { 
                  e.stopPropagation(); 
                  const path = type === 'tribe' ? 'tribe' : type === 'clan' ? 'clan' : type === 'branch' ? 'branch' : 'family';
                  navigate(`/hierarchy/${path}/new?editId=${entity.id}`);
                }}
                className="flex items-center gap-1 px-3 py-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                title="تعديل"
              >
                <Edit2 size={18} />
                <span className="text-xs font-bold">تحرير</span>
              </button>
            )}
            {(profile?.role === 'global_admin' || profile?.role === 'admin' || permissions.delete) && (
              <button 
                onClick={(e) => { e.stopPropagation(); onDelete(type, entity.id!, entity.name); }}
                disabled={hasChildren}
                className={`flex items-center gap-1 px-3 py-2 rounded-lg transition-all ${hasChildren ? 'opacity-20 cursor-not-allowed bg-neutral-50 text-neutral-400' : 'text-red-600 hover:bg-red-50 border border-transparent hover:border-red-100'}`}
                title={hasChildren ? "لا يمكن الحذف لوجود أبناء" : "حذف"}
              >
                <Trash2 size={18} />
                <span className="text-xs font-bold">حذف</span>
              </button>
            )}
          </div>
        </div>
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden space-y-2"
          >
            {childType && permissions.addChild && (
              <button
                onClick={handleAddChild}
                className="flex items-center gap-2 p-3 mr-8 mb-2 bg-green-50 text-green-700 rounded-xl border border-green-100 hover:bg-green-100 transition-all w-fit text-sm font-bold"
              >
                <Plus size={18} />
                <span>إضافة {childType === 'clan' ? 'عشيرة' : childType === 'branch' ? 'فخذ' : 'عائلة'} جديدة لـ {entity.name}</span>
              </button>
            )}
            
            {children.length === 0 && !childType && (
              <div className="mr-12 py-4 text-neutral-400 text-sm italic">
                لا توجد عناصر تابعة.
              </div>
            )}

            {children.map((child: any) => (
              <DrillDownItem 
                key={child.id}
                entity={child}
                type={childType}
                level={level + 1}
                expandedItems={expandedItems}
                onToggle={onToggle}
                clans={clans}
                branches={branches}
                families={families}
                individuals={individuals}
                onDelete={onDelete}
                getPermissions={getPermissions}
                isAdmin={isAdmin}
                navigate={navigate}
                profile={profile}
                parentIds={currentParentIds}
              />
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
function EntityCard({ entity, type, viewMode, onSelect, onEdit, onDelete, onAddChild, childTypeLabel, canManage, onAssign, isAdmin, isSearchResult, profile, individuals, navigate }: any) {
  const typeLabel = type === 'tribe' ? 'قبيلة' : type === 'clan' ? 'عشيرة' : type === 'branch' ? 'فخذ' : 'عائلة';
  
  return (
    <motion.div
      whileHover={{ y: -4 }}
      className={`bg-white border border-neutral-200 rounded-3xl p-6 hover:border-neutral-900 hover:shadow-xl hover:shadow-neutral-100 transition-all relative group ${viewMode === 'list' ? 'flex items-center justify-between py-4' : ''}`}
    >
      <div 
        className={`cursor-pointer ${viewMode === 'list' ? 'flex items-center gap-4 flex-1' : 'space-y-4'}`}
        onClick={() => navigate(`/hierarchy/${type}/${entity.id}`)}
      >
        <div className={`w-12 h-12 bg-neutral-50 rounded-2xl flex items-center justify-center text-neutral-400 group-hover:bg-neutral-900 group-hover:text-white transition-all ${viewMode === 'list' ? 'w-10 h-10' : ''}`}>
          {type === 'tribe' ? <TreePine size={24} /> : <Users size={24} />}
        </div>
        <div>
          {isSearchResult && (
            <span className="text-[10px] bg-neutral-100 px-2 py-0.5 rounded-full text-neutral-500 mb-1 inline-block">
              {typeLabel}
            </span>
          )}
          <h4 className="text-lg font-bold text-neutral-900">{entity.name}</h4>
          {(entity.headId || entity.sheikhName || entity.leaderName || (entity.sheikhs && entity.sheikhs.length > 0)) && (
            <span className="text-[10px] text-amber-600 font-bold flex items-center gap-1 mt-1">
              <Shield size={10} />
              {entity.headId 
                ? (individuals.find(i => i.id === entity.headId)?.fullName || '...')
                : (entity.sheikhName || entity.leaderName || entity.sheikhs?.[0])
              }
            </span>
          )}
          {type === 'clan' && entity.commonName && (
            <div className="flex flex-wrap gap-2 mt-1">
              <span className="text-[9px] bg-indigo-50 text-indigo-600 px-2 py-0.5 rounded-full font-bold border border-indigo-100">
                {entity.commonName}
              </span>
            </div>
          )}
          <p className="text-xs text-neutral-500 mt-1 line-clamp-1">{entity.description || 'لا يوجد وصف متاح.'}</p>
        </div>
      </div>

      <div className={`flex items-center justify-end gap-2 mt-6 pt-4 border-t border-neutral-50 ${viewMode === 'list' ? 'mt-0 pt-0 border-t-0' : ''}`}>
        <button 
          onClick={(e) => { e.stopPropagation(); window.location.href = `/interactive?${type}Id=${entity.id}`; }}
          className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-all"
          title="عرض في الشجرة التفاعلية"
        >
          <Eye size={18} />
          <span className="text-xs font-bold">تفاعلي</span>
        </button>
        <button 
          onClick={(e) => { e.stopPropagation(); window.location.href = `/interactive?${type}Id=${entity.id}`; }}
          className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-all"
          title="عرض في الشجرة العمودية"
        >
          <ArrowUpDown size={18} />
          <span className="text-xs font-bold">عمودي</span>
        </button>
        {(profile?.role === 'global_admin' || profile?.role === 'admin' || isAdmin) && (
          <button 
            onClick={(e) => { e.stopPropagation(); onAssign(); }}
            className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-all"
            title="تعيين مسؤول"
          >
            <Shield size={18} />
            <span className="text-xs font-bold">صلاحيات</span>
          </button>
        )}
        {(profile?.role === 'global_admin' || profile?.role === 'admin' || canManage) && (
          <>
            {onAddChild && (
              <button 
                onClick={(e) => { e.stopPropagation(); onAddChild(); }}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white hover:bg-green-700 rounded-xl transition-all shadow-md active:scale-95"
                title={`إضافة ${childTypeLabel}`}
              >
                <Plus size={18} />
                <span className="text-sm font-bold">أضف كتابع</span>
              </button>
            )}
            <button 
              onClick={(e) => { e.stopPropagation(); onEdit(); }}
              className="flex items-center gap-1 px-3 py-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all"
              title="تعديل"
            >
              <Edit2 size={18} />
              <span className="text-xs font-bold">تحرير</span>
            </button>
            <button 
              onClick={(e) => { e.stopPropagation(); onDelete(); }}
              className="flex items-center gap-2 px-3 py-2 text-red-600 hover:bg-red-50 rounded-xl transition-all border border-transparent hover:border-red-100"
              title="حذف"
            >
              <Trash2 size={18} />
              <span className="text-xs font-bold">حذف</span>
            </button>
          </>
        )}
        <button 
          onClick={onSelect}
          className="p-2 text-neutral-400 hover:text-neutral-900 hover:bg-neutral-100 rounded-xl transition-all"
          title="عرض التفاصيل"
        >
          <ArrowRight size={18} className="rotate-180" />
        </button>
      </div>
    </motion.div>
  );
}

function TreeView({ tribes, clans, branches, families, onSelect, onAddChild, onDelete, getPermissions, navigate }: any) {
  return (
    <div className="min-w-[800px] py-10">
      <div className="flex flex-col gap-12">
        {tribes.map((tribe: any) => (
          <div key={tribe.id} className="relative">
            {/* Tribe Node */}
            <div className="flex justify-center mb-8">
              <div className="flex flex-col items-center gap-2">
                <div 
                  onClick={() => onSelect('tribe', tribe.id)}
                  className="bg-neutral-900 text-white px-6 py-3 rounded-2xl font-bold shadow-lg cursor-pointer hover:scale-105 transition-transform flex items-center gap-2"
                >
                  <TreePine size={18} />
                  {tribe.name}
                </div>
                <div className="flex items-center gap-1">
                  <button 
                    onClick={() => navigate(`/interactive?tribeId=${tribe.id}`)}
                    className="p-1.5 bg-white text-neutral-600 hover:text-neutral-900 rounded-lg shadow-sm border border-neutral-100 transition-all"
                    title="الشجرة التفاعلية"
                  >
                    <Eye size={14} />
                  </button>
                  <button 
                    onClick={() => navigate(`/interactive?tribeId=${tribe.id}`)}
                    className="p-1.5 bg-white text-neutral-600 hover:text-neutral-900 rounded-lg shadow-sm border border-neutral-100 transition-all"
                    title="الشجرة العمودية"
                  >
                    <ArrowUpDown size={14} />
                  </button>
                  {getPermissions('tribe', tribe.id).addChild && (
                    <button 
                      onClick={() => onAddChild('clan', tribe.id)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white hover:bg-green-700 rounded-xl transition-all shadow-sm text-xs font-bold"
                      title="إضافة عشيرة"
                    >
                      <Plus size={14} />
                      <span>إضافة عشيرة</span>
                    </button>
                  )}
                  {getPermissions('tribe', tribe.id).delete && (
                    <button 
                      onClick={() => onDelete('tribe', tribe.id, tribe.name)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-all border border-red-100 text-xs font-bold"
                      title="حذف"
                    >
                      <Trash2 size={14} />
                      <span>حذف</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Clans Row */}
            <div className="flex justify-center gap-8">
              {clans.filter((c: any) => c.tribeId === tribe.id).map((clan: any) => (
                <div key={clan.id} className="flex flex-col items-center">
                  <div className="w-px h-8 bg-neutral-200 mb-2"></div>
                  <div className="flex flex-col items-center gap-2">
                    <div 
                      onClick={() => onSelect('clan', clan.id)}
                      className="bg-white border-2 border-neutral-900 text-neutral-900 px-4 py-2 rounded-xl text-sm font-bold shadow-sm cursor-pointer hover:bg-neutral-50 transition-colors"
                    >
                      {clan.name}
                    </div>
                    <div className="flex items-center gap-1">
                      <button 
                        onClick={() => navigate(`/interactive?clanId=${clan.id}`)}
                        className="p-1 bg-white text-neutral-600 hover:text-neutral-900 rounded-md shadow-sm border border-neutral-100 transition-all"
                        title="الشجرة التفاعلية"
                      >
                        <Eye size={12} />
                      </button>
                      <button 
                        onClick={() => navigate(`/interactive?clanId=${clan.id}`)}
                        className="p-1 bg-white text-neutral-600 hover:text-neutral-900 rounded-md shadow-sm border border-neutral-100 transition-all"
                        title="الشجرة العمودية"
                      >
                        <ArrowUpDown size={12} />
                      </button>
                      {getPermissions('clan', clan.id, { tribeId: tribe.id }).addChild && (
                        <button 
                          onClick={() => onAddChild('branch', clan.id, { tribeId: tribe.id })}
                          className="flex items-center gap-1 px-2 py-1 bg-green-600 text-white hover:bg-green-700 rounded-lg transition-all shadow-sm text-[10px] font-bold"
                          title="إضافة فخذ"
                        >
                          <Plus size={12} />
                          <span>إضافة فخذ</span>
                        </button>
                      )}
                      {getPermissions('clan', clan.id, { tribeId: tribe.id }).delete && (
                        <button 
                          onClick={() => onDelete('clan', clan.id, clan.name)}
                          className="flex items-center gap-1 px-2 py-1 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg transition-all border border-red-100 text-[10px] font-bold"
                          title="حذف"
                        >
                          <Trash2 size={12} />
                          <span>حذف</span>
                        </button>
                      )}
                    </div>
                  </div>
                  
                  {/* Branches Row */}
                  <div className="flex gap-4 mt-4">
                    {branches.filter((b: any) => b.clanId === clan.id).map((branch: any) => (
                      <div key={branch.id} className="flex flex-col items-center">
                        <div className="w-px h-4 bg-neutral-200 mb-1"></div>
                        <div className="flex flex-col items-center gap-1">
                          <div className="bg-neutral-100 text-neutral-600 px-3 py-1 rounded-lg text-[10px] font-bold">
                            {branch.name}
                          </div>
                          <div className="flex items-center gap-1">
                            <button 
                              onClick={() => navigate(`/interactive?branchId=${branch.id}`)}
                              className="p-1 bg-white text-neutral-600 hover:text-neutral-900 rounded-md shadow-sm border border-neutral-100 transition-all"
                              title="الشجرة التفاعلية"
                            >
                              <Eye size={10} />
                            </button>
                            <button 
                              onClick={() => navigate(`/interactive?branchId=${branch.id}`)}
                              className="p-1 bg-white text-neutral-600 hover:text-neutral-900 rounded-md shadow-sm border border-neutral-100 transition-all"
                              title="الشجرة العمودية"
                            >
                              <ArrowUpDown size={10} />
                            </button>
                            {getPermissions('branch', branch.id, { tribeId: tribe.id, clanId: clan.id }).addChild && (
                              <button 
                                onClick={() => onAddChild('family', branch.id, { tribeId: tribe.id, clanId: clan.id })}
                                className="flex items-center gap-1 px-1.5 py-0.5 bg-green-600 text-white hover:bg-green-700 rounded-md transition-all shadow-sm text-[8px] font-bold"
                                title="إضافة عائلة"
                              >
                                <Plus size={10} />
                                <span>إضافة عائلة</span>
                              </button>
                            )}
                            {getPermissions('branch', branch.id, { tribeId: tribe.id, clanId: clan.id }).delete && (
                              <button 
                                onClick={() => onDelete('branch', branch.id, branch.name)}
                                className="flex items-center gap-1 px-1.5 py-0.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-md transition-all border border-red-100 text-[8px] font-bold"
                                title="حذف"
                              >
                                <Trash2 size={10} />
                                <span>حذف</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Families Row */}
                        <div className="flex gap-2 mt-2">
                          {families.filter((f: any) => f.branchId === branch.id).map((family: any) => (
                            <div key={family.id} className="flex flex-col items-center">
                              <div className="w-px h-2 bg-neutral-200 mb-0.5"></div>
                              <div className="flex flex-col items-center gap-0.5">
                                <div className="bg-neutral-50 text-neutral-500 px-2 py-0.5 rounded-md text-[8px] font-bold border border-neutral-100">
                                  {family.name}
                                </div>
                                <div className="flex items-center gap-0.5">
                                  <button 
                                    onClick={() => navigate(`/interactive?familyId=${family.id}`)}
                                    className="p-0.5 bg-white text-neutral-600 hover:text-neutral-900 rounded-sm transition-all shadow-sm border border-neutral-100"
                                    title="الشجرة التفاعلية"
                                  >
                                    <Eye size={8} />
                                  </button>
                                  <button 
                                    onClick={() => navigate(`/interactive?familyId=${family.id}`)}
                                    className="p-0.5 bg-white text-neutral-600 hover:text-neutral-900 rounded-sm transition-all shadow-sm border border-neutral-100"
                                    title="الشجرة العمودية"
                                  >
                                    <ArrowUpDown size={8} />
                                  </button>
                                  {getPermissions('family', family.id, { tribeId: tribe.id, clanId: clan.id, branchId: branch.id }).delete && (
                                    <button 
                                      onClick={() => onDelete('family', family.id, family.name)}
                                      className="p-0.5 bg-red-50 text-red-600 hover:bg-red-100 rounded-sm transition-all border border-red-100"
                                      title="حذف"
                                    >
                                      <Trash2 size={8} />
                                    </button>
                                  )}
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PendingSection({ title, items, collectionName, onApprove, onReject }: any) {
  if (items.length === 0) return null;

  const getTypeLabel = (col: string) => {
    switch (col) {
      case 'tribes': return 'قبيلة';
      case 'clans': return 'عشيرة';
      case 'branches': return 'فخذ';
      case 'families': return 'عائلة';
      default: return '';
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex items-center gap-2 pb-2 border-b border-neutral-100">
        <Clock className="text-amber-500" size={20} />
        <h3 className="font-bold text-neutral-900">{title}</h3>
        <span className="mr-auto bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full text-[10px] font-bold">
          {items.length} طلب
        </span>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {items.map((item: any) => (
          <div key={item.id} className="bg-white p-5 rounded-3xl border border-neutral-200 shadow-sm hover:shadow-md transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded text-[10px] font-bold">
                  {getTypeLabel(collectionName)}
                </span>
                <p className="font-bold text-neutral-900">{item.name}</p>
              </div>
              <p className="text-xs text-neutral-500 line-clamp-1">{item.description || item.overview || 'لا يوجد وصف'}</p>
              {item.createdAt && (
                <div className="flex items-center gap-1 text-[10px] text-neutral-400">
                  <Calendar size={12} />
                  <span>تاريخ التقديم: {new Date(item.createdAt.seconds * 1000).toLocaleDateString('ar-EG')}</span>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 border-t sm:border-t-0 pt-3 sm:pt-0">
              <button
                onClick={() => onApprove(collectionName, item.id)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-4 py-2 bg-green-50 text-green-600 hover:bg-green-100 rounded-xl transition-all font-bold text-xs"
              >
                <CheckCircle2 size={16} />
                <span>موافقة</span>
              </button>
              <button
                onClick={() => onReject(collectionName, item.id)}
                className="flex-1 sm:flex-none flex items-center justify-center gap-1 px-4 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-xl transition-all font-bold text-xs"
              >
                <XCircle size={16} />
                <span>رفض</span>
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
