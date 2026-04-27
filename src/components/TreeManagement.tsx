import React, { useState, useMemo, useEffect } from 'react';
import { collection, onSnapshot, db, auth, doc, addDoc, serverTimestamp, deleteDoc, updateDoc, getDocs, query, where, handleFirestoreError, OperationType } from '../firebase';
import { FamilyTreeModel, UserProfile, Individual } from '../types';
import { Search, TreePine, Plus, Trash2, Edit2, Check, X, ArrowUpDown, Users, ChevronRight } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

export default function TreeManagement() {
  const [trees, setTrees] = useState<FamilyTreeModel[]>([]);
  const [allApprovedIndividuals, setAllApprovedIndividuals] = useState<Individual[]>([]);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [treeSearchTerm, setTreeSearchTerm] = useState('');
  const [showAllTrees, setShowAllTrees] = useState(false);
  const [treeSortBy, setTreeSortBy] = useState<'name' | 'createdAt'>('name');
  const [treeSortOrder, setTreeSortOrder] = useState<'asc' | 'desc'>('asc');
  const [isAddingTree, setIsAddingTree] = useState(false);
  const [newTreeName, setNewTreeName] = useState('');
  const [newTreeDesc, setNewTreeDesc] = useState('');
  const [newTreeParentId, setNewTreeParentId] = useState('');
  const [editingTreeId, setEditingTreeId] = useState<string | null>(null);
  const [editTreeName, setEditTreeName] = useState('');
  const [editTreeParentId, setEditTreeParentId] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    if (auth.currentUser) {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const unsubscribe = onSnapshot(userRef, (doc) => {
        if (doc.exists()) {
          setProfile(doc.data() as UserProfile);
        }
      });
      return unsubscribe;
    }
  }, []);

  useEffect(() => {
    if (!auth.currentUser) return;

    const unsubscribeTrees = onSnapshot(collection(db, 'trees'), (snapshot) => {
      const treeData = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FamilyTreeModel));
      setTrees(treeData);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'trees');
    });
    return () => unsubscribeTrees();
  }, [auth.currentUser]);

  useEffect(() => {
    if (!auth.currentUser) return;

    const q = query(
      collection(db, 'individuals'), 
      where('status', '==', 'approved')
    );
    
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs
        .map(doc => ({ id: doc.id, ...doc.data() } as Individual))
        .filter(ind => !ind.isDeleted);
      setAllApprovedIndividuals(data);
    });
    return unsubscribe;
  }, [auth.currentUser]);

  const treeCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    allApprovedIndividuals.forEach(ind => {
      counts[ind.treeId] = (counts[ind.treeId] || 0) + 1;
    });
    return counts;
  }, [allApprovedIndividuals]);

  const handleAddTree = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTreeName.trim() || !auth.currentUser) return;

    try {
      await addDoc(collection(db, 'trees'), {
        name: newTreeName,
        description: newTreeDesc,
        parentId: newTreeParentId || null,
        createdBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      });
      setNewTreeName('');
      setNewTreeDesc('');
      setNewTreeParentId('');
      setIsAddingTree(false);
    } catch (error) {
      console.error('Error adding tree:', error);
    }
  };

  const handleDeleteTree = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذه الشجرة؟ سيتم حذف جميع الأفراد المرتبطين بها أيضاً!')) return;

    try {
      const q = query(collection(db, 'individuals'), where('treeId', '==', id));
      const snapshot = await getDocs(q);
      const deletePromises = snapshot.docs.map(doc => deleteDoc(doc.ref));
      await Promise.all(deletePromises);
      await deleteDoc(doc(db, 'trees', id));
    } catch (error) {
      console.error('Error deleting tree:', error);
    }
  };

  const handleUpdateTree = async (id: string) => {
    try {
      await updateDoc(doc(db, 'trees', id), { 
        name: editTreeName,
        parentId: editTreeParentId || null
      });
      setEditingTreeId(null);
    } catch (error) {
      console.error('Error updating tree:', error);
    }
  };

  const filteredAndSortedTrees = useMemo(() => {
    return trees
      .filter(tree => {
        const matchesSearch = tree.name.toLowerCase().includes(treeSearchTerm.toLowerCase()) ||
          tree.description?.toLowerCase().includes(treeSearchTerm.toLowerCase());
        
        const isMine = tree.createdBy === auth.currentUser?.uid;
        const isSelected = profile?.selectedTreeIds?.includes(tree.id!);
        
        if (showAllTrees) return matchesSearch;
        return matchesSearch && (isMine || isSelected);
      })
      .sort((a, b) => {
        let valA: any = '';
        let valB: any = '';

        if (treeSortBy === 'name') {
          valA = a.name;
          valB = b.name;
        } else {
          valA = a.createdAt?.seconds || 0;
          valB = b.createdAt?.seconds || 0;
        }

        if (valA < valB) return treeSortOrder === 'asc' ? -1 : 1;
        if (valA > valB) return treeSortOrder === 'asc' ? 1 : -1;
        return 0;
      });
  }, [trees, treeSearchTerm, showAllTrees, treeSortBy, treeSortOrder, profile, auth.currentUser]);

  const selectTreeAndNavigate = async (treeId: string) => {
    if (auth.currentUser && profile) {
      try {
        await updateDoc(doc(db, 'users', auth.currentUser.uid), {
          selectedTreeIds: [treeId]
        });
      } catch (error) {
        console.error('Error updating selected tree:', error);
      }
    }
    navigate(`/?ids=${treeId}`);
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-3xl font-bold text-neutral-900">إدارة أشجار العائلة</h2>
          <p className="text-neutral-500 mt-1">قم بإنشاء وتعديل وإدارة فروع شجرة العائلة الخاصة بك.</p>
        </div>
        <button
          onClick={() => setIsAddingTree(!isAddingTree)}
          className="flex items-center gap-2 px-6 py-3 bg-neutral-900 text-white rounded-2xl font-bold hover:bg-neutral-800 transition-all shadow-lg shadow-neutral-200"
        >
          {isAddingTree ? <X size={20} /> : <Plus size={20} />}
          <span>{isAddingTree ? 'إلغاء' : 'إضافة شجرة جديدة'}</span>
        </button>
      </div>

      <AnimatePresence>
        {isAddingTree && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <form onSubmit={handleAddTree} className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-700 mr-1">اسم الشجرة</label>
                  <input
                    type="text"
                    required
                    value={newTreeName}
                    onChange={(e) => setNewTreeName(e.target.value)}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                    placeholder="مثلاً: عائلة آل فلان"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-bold text-neutral-700 mr-1">الشجرة الأب (اختياري)</label>
                  <select
                    value={newTreeParentId}
                    onChange={(e) => setNewTreeParentId(e.target.value)}
                    className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                  >
                    <option value="">لا يوجد (شجرة رئيسية)</option>
                    {trees.map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-neutral-700 mr-1">وصف قصير</label>
                <textarea
                  value={newTreeDesc}
                  onChange={(e) => setNewTreeDesc(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all h-24 resize-none"
                  placeholder="اكتب نبذة قصيرة عن هذه الشجرة..."
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-8 py-3 bg-neutral-900 text-white rounded-xl font-bold hover:bg-neutral-800 transition-all"
                >
                  حفظ الشجرة
                </button>
              </div>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="bg-white rounded-3xl border border-neutral-200 shadow-sm overflow-hidden">
        <div className="p-6 border-b border-neutral-100 bg-neutral-50/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
            <input
              type="text"
              placeholder="البحث في الأشجار..."
              className="w-full pr-10 pl-4 py-2 bg-white border border-neutral-200 rounded-xl outline-none text-sm focus:ring-2 focus:ring-neutral-900 transition-all"
              value={treeSearchTerm}
              onChange={(e) => setTreeSearchTerm(e.target.value)}
            />
          </div>
          
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowAllTrees(!showAllTrees)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                  showAllTrees ? 'bg-neutral-900 text-white' : 'bg-white border border-neutral-200 text-neutral-600 hover:bg-neutral-50'
                }`}
              >
                {showAllTrees ? 'عرض الكل' : 'أشجاري فقط'}
              </button>
            </div>
            
            <div className="h-8 w-px bg-neutral-200"></div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  if (treeSortBy === 'name') setTreeSortOrder(treeSortOrder === 'asc' ? 'desc' : 'asc');
                  else setTreeSortBy('name');
                }}
                className={`p-2 rounded-lg transition-all ${treeSortBy === 'name' ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-400 hover:text-neutral-600'}`}
                title="ترتيب حسب الاسم"
              >
                <ArrowUpDown size={18} />
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 p-6">
          {filteredAndSortedTrees.map(tree => (
            <div
              key={tree.id}
              className="group bg-white border border-neutral-200 rounded-2xl p-5 hover:border-neutral-900 hover:shadow-xl hover:shadow-neutral-100 transition-all relative flex flex-col h-full"
            >
              <div className="flex items-start justify-between mb-4">
                <div className="w-12 h-12 bg-neutral-50 rounded-xl flex items-center justify-center text-neutral-400 group-hover:bg-neutral-900 group-hover:text-white transition-colors">
                  <TreePine size={24} />
                </div>
                <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setEditingTreeId(tree.id!);
                      setEditTreeName(tree.name);
                      setEditTreeParentId(tree.parentId || '');
                    }}
                    className="p-2 text-neutral-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                  >
                    <Edit2 size={16} />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteTree(tree.id!);
                    }}
                    className="p-2 text-neutral-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>

              {editingTreeId === tree.id ? (
                <div className="space-y-3 mb-4">
                  <input
                    type="text"
                    value={editTreeName}
                    onChange={(e) => setEditTreeName(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg outline-none focus:ring-2 focus:ring-neutral-900 text-sm"
                    autoFocus
                  />
                  <select
                    value={editTreeParentId}
                    onChange={(e) => setEditTreeParentId(e.target.value)}
                    className="w-full px-3 py-2 bg-neutral-50 border border-neutral-200 rounded-lg outline-none focus:ring-2 focus:ring-neutral-900 text-sm"
                  >
                    <option value="">لا يوجد (شجرة رئيسية)</option>
                    {trees.filter(t => t.id !== tree.id).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <button
                      onClick={() => handleUpdateTree(tree.id!)}
                      className="flex-1 bg-neutral-900 text-white py-2 rounded-lg text-xs font-bold"
                    >
                      حفظ
                    </button>
                    <button
                      onClick={() => setEditingTreeId(null)}
                      className="flex-1 bg-neutral-100 text-neutral-600 py-2 rounded-lg text-xs font-bold"
                    >
                      إلغاء
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <h3 className="text-lg font-bold text-neutral-900 mb-1">{tree.name}</h3>
                  <p className="text-sm text-neutral-500 line-clamp-2 mb-4 flex-1">
                    {tree.description || 'لا يوجد وصف لهذه الشجرة.'}
                  </p>
                </>
              )}

              <div className="flex items-center justify-between pt-4 border-t border-neutral-50">
                <div className="flex items-center gap-2 text-xs font-bold text-neutral-400">
                  <Users size={14} />
                  <span>{treeCounts[tree.id!] || 0} فرد</span>
                </div>
                <button
                  onClick={() => selectTreeAndNavigate(tree.id!)}
                  className="flex items-center gap-1 text-xs font-bold text-neutral-900 hover:gap-2 transition-all"
                >
                  <span>عرض الشجرة</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>

        {filteredAndSortedTrees.length === 0 && (
          <div className="p-20 text-center">
            <div className="w-20 h-20 bg-neutral-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <TreePine size={40} className="text-neutral-200" />
            </div>
            <h3 className="text-lg font-bold text-neutral-900 mb-1">لا توجد أشجار</h3>
            <p className="text-neutral-500">لم يتم العثور على أي أشجار تطابق بحثك.</p>
          </div>
        )}
      </div>
    </div>
  );
}
