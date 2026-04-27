import React, { useState, useEffect } from 'react';
import { collection, query, where, onSnapshot, doc, updateDoc, deleteDoc, db, auth, orderBy, serverTimestamp, handleFirestoreError, OperationType } from '../firebase';
import { Individual, Comment, Tribe, Clan, Branch, Family, UserProfile } from '../types';
import { Check, X, Clock, MessageSquare, User, Calendar, MapPin, Briefcase, GraduationCap, Trash2, TreePine, Edit3, Phone, Database, Loader2, Landmark, Users as UsersIcon, GitBranch, Home, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function AdminReview() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [pendingIndividuals, setPendingIndividuals] = useState<Individual[]>([]);
  const [pendingComments, setPendingComments] = useState<Comment[]>([]);
  const [pendingTribes, setPendingTribes] = useState<Tribe[]>([]);
  const [pendingClans, setPendingClans] = useState<Clan[]>([]);
  const [pendingBranches, setPendingBranches] = useState<Branch[]>([]);
  const [pendingFamilies, setPendingFamilies] = useState<Family[]>([]);
  
  const [pendingEdits, setPendingEdits] = useState<Individual[]>([]);
  
  const [activeTab, setActiveTab] = useState<'individuals' | 'edits' | 'comments' | 'hierarchy'>('individuals');
  const [hierarchyTab, setHierarchyTab] = useState<'tribes' | 'clans' | 'branches' | 'families'>('tribes');

  useEffect(() => {
    if (!auth.currentUser) return;
    const unsubscribe = onSnapshot(doc(db, 'users', auth.currentUser.uid), (doc) => {
      if (doc.exists()) setProfile(doc.data() as UserProfile);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, `users/${auth.currentUser?.uid}`);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!auth.currentUser || !profile) return;

    const isGlobalAdmin = profile.role === 'global_admin';
    const managedEntities = profile.managedEntities || [];
    const managedId = profile.managedEntityId;
    const managedType = profile.managedEntityType;

    if (!isGlobalAdmin && managedEntities.length === 0 && !managedId) {
      setPendingIndividuals([]);
      setPendingEdits([]);
      setPendingComments([]);
      setPendingTribes([]);
      setPendingClans([]);
      setPendingBranches([]);
      setPendingFamilies([]);
      return;
    }

    // Individuals
    const unsubscribeInd = onSnapshot(
      query(collection(db, 'individuals'), where('status', 'in', ['pending', 'delete_pending'])), 
      (snapshot) => {
        let docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as unknown as Individual));
        if (!isGlobalAdmin) {
          docs = docs.filter(ind => {
            const matchesManaged = managedEntities.some(me => {
              if (me.type === 'tribe') return ind.tribeId === me.id;
              if (me.type === 'clan') return ind.clanId === me.id;
              if (me.type === 'branch') return ind.branchId === me.id;
              if (me.type === 'family') return ind.familyId === me.id;
              return false;
            });
            const matchesLegacy = managedType && managedId && ind[managedType === 'tribe' ? 'tribeId' : managedType === 'clan' ? 'clanId' : managedType === 'branch' ? 'branchId' : 'familyId' as keyof Individual] === managedId;
            return matchesManaged || matchesLegacy;
          });
        }
        setPendingIndividuals(docs);
      }, (error) => handleFirestoreError(error, OperationType.GET, 'individuals')
    );

    // Edits
    const unsubscribeEdits = onSnapshot(
      query(collection(db, 'individuals'), where('status', '==', 'edit_pending')), 
      (snapshot) => {
        let docs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as unknown as Individual));
        if (!isGlobalAdmin) {
          docs = docs.filter(ind => {
            const matchesManaged = managedEntities.some(me => {
              if (me.type === 'tribe') return ind.tribeId === me.id;
              if (me.type === 'clan') return ind.clanId === me.id;
              if (me.type === 'branch') return ind.branchId === me.id;
              if (me.type === 'family') return ind.familyId === me.id;
              return false;
            });
            const matchesLegacy = managedType && managedId && ind[managedType === 'tribe' ? 'tribeId' : managedType === 'clan' ? 'clanId' : managedType === 'branch' ? 'branchId' : 'familyId' as keyof Individual] === managedId;
            return matchesManaged || matchesLegacy;
          });
        }
        setPendingEdits(docs);
      }, (error) => handleFirestoreError(error, OperationType.GET, 'individuals')
    );

    // Comments
    const unsubscribeCom = onSnapshot(
      query(collection(db, 'comments'), where('status', 'in', ['pending', 'delete_pending'])), 
      (snapshot) => setPendingComments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Comment))), 
      (error) => handleFirestoreError(error, OperationType.GET, 'comments')
    );

    // Hierarchy
    const unsubTribes = onSnapshot(query(collection(db, 'tribes'), where('status', 'in', ['pending', 'delete_pending', 'edit_pending'])), (s) => {
      let docs = s.docs.map(d => ({ id: d.id, ...d.data() } as Tribe));
      if (!isGlobalAdmin) {
        docs = docs.filter(t => managedEntities.some(me => me.type === 'tribe' && me.id === t.id) || (managedType === 'tribe' && managedId === t.id));
      }
      setPendingTribes(docs);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'tribes'));

    const unsubClans = onSnapshot(query(collection(db, 'clans'), where('status', 'in', ['pending', 'delete_pending', 'edit_pending'])), (s) => {
      let docs = s.docs.map(d => ({ id: d.id, ...d.data() } as Clan));
      if (!isGlobalAdmin) {
        docs = docs.filter(c => 
          managedEntities.some(me => me.type === 'tribe' && me.id === c.tribeId || me.type === 'clan' && me.id === c.id) ||
          (managedType === 'tribe' && managedId === c.tribeId) || (managedType === 'clan' && managedId === c.id)
        );
      }
      setPendingClans(docs);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'clans'));

    const unsubBranches = onSnapshot(query(collection(db, 'branches'), where('status', 'in', ['pending', 'delete_pending', 'edit_pending'])), (s) => {
      let docs = s.docs.map(d => ({ id: d.id, ...d.data() } as Branch));
      if (!isGlobalAdmin) {
        docs = docs.filter(b => 
          managedEntities.some(me => me.type === 'tribe' && me.id === b.tribeId || me.type === 'clan' && me.id === b.clanId || me.type === 'branch' && me.id === b.id) ||
          (managedType === 'tribe' && managedId === b.tribeId) || (managedType === 'clan' && managedId === b.clanId) || (managedType === 'branch' && managedId === b.id)
        );
      }
      setPendingBranches(docs);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'branches'));

    const unsubFamilies = onSnapshot(query(collection(db, 'families'), where('status', 'in', ['pending', 'delete_pending', 'edit_pending'])), (s) => {
      let docs = s.docs.map(d => ({ id: d.id, ...d.data() } as Family));
      if (!isGlobalAdmin) {
        docs = docs.filter(f => 
          managedEntities.some(me => me.type === 'tribe' && me.id === f.tribeId || me.type === 'clan' && me.id === f.clanId || me.type === 'branch' && me.id === f.branchId || me.type === 'family' && me.id === f.id) ||
          (managedType === 'tribe' && managedId === f.tribeId) || (managedType === 'clan' && managedId === f.clanId) || (managedType === 'branch' && managedId === f.branchId) || (managedType === 'family' && managedId === f.id)
        );
      }
      setPendingFamilies(docs);
    }, (error) => handleFirestoreError(error, OperationType.GET, 'families'));

    return () => {
      unsubscribeInd();
      unsubscribeEdits();
      unsubscribeCom();
      unsubTribes();
      unsubClans();
      unsubBranches();
      unsubFamilies();
    };
  }, [auth.currentUser, profile]);

  const handleApprove = async (collectionName: string, id: string, status?: string, changes?: any) => {
    try {
      if (status === 'delete_pending') {
        await deleteDoc(doc(db, collectionName, id));
      } else if (status === 'edit_pending' && changes) {
        await updateDoc(doc(db, collectionName, id), {
          ...changes,
          status: 'approved',
          pendingChanges: null,
          updatedAt: serverTimestamp()
        });
      } else {
        await updateDoc(doc(db, collectionName, id), { status: 'approved', updatedAt: serverTimestamp() });
      }
    } catch (error) {
      console.error(`Error approving ${collectionName}:`, error);
    }
  };

  const handleReject = async (collectionName: string, id: string, status?: string) => {
    try {
      if (status === 'edit_pending') {
        await updateDoc(doc(db, collectionName, id), {
          status: 'approved',
          pendingChanges: null,
          updatedAt: serverTimestamp()
        });
      } else {
        await updateDoc(doc(db, collectionName, id), { status: 'rejected', updatedAt: serverTimestamp() });
      }
    } catch (error) {
      console.error(`Error rejecting ${collectionName}:`, error);
    }
  };

  const handleApproveEdit = async (id: string, changes: any) => {
    try {
      await updateDoc(doc(db, 'individuals', id), {
        ...changes,
        status: 'approved',
        pendingChanges: null,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Error approving edit:", error);
    }
  };

  const handleRejectEdit = async (id: string) => {
    try {
      await updateDoc(doc(db, 'individuals', id), {
        status: 'approved',
        pendingChanges: null,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error("Error rejecting edit:", error);
    }
  };

  return (
    <div className="space-y-8" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">مراجعة البيانات</h2>
          <p className="text-neutral-500">مراجعة واعتماد الطلبات الجديدة للأفراد والتعليقات والهيكل التنظيمي.</p>
        </div>
        
        <div className="flex bg-white p-1 rounded-xl border border-neutral-200 shadow-sm overflow-x-auto">
          <button
            onClick={() => setActiveTab('individuals')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'individuals' ? 'bg-neutral-900 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900'}`}
          >
            طلبات الإضافة ({pendingIndividuals.length})
          </button>
          <button
            onClick={() => setActiveTab('edits')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'edits' ? 'bg-neutral-900 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900'}`}
          >
            طلبات التعديل ({pendingEdits.length})
          </button>
          <button
            onClick={() => setActiveTab('hierarchy')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'hierarchy' ? 'bg-neutral-900 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900'}`}
          >
            الهيكل التنظيمي ({pendingTribes.length + pendingClans.length + pendingBranches.length + pendingFamilies.length})
          </button>
          <button
            onClick={() => setActiveTab('comments')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all whitespace-nowrap ${activeTab === 'comments' ? 'bg-neutral-900 text-white shadow-md' : 'text-neutral-500 hover:text-neutral-900'}`}
          >
            التعليقات ({pendingComments.length})
          </button>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'individuals' && (
          <motion.div
            key="individuals"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 gap-6"
          >
            {pendingIndividuals.length === 0 ? (
              <EmptyState icon={<Clock size={48} />} message="لا توجد طلبات أفراد معلقة حالياً." />
            ) : (
              pendingIndividuals.map((ind) => (
                <IndividualReviewCard 
                  key={ind.id} 
                  ind={ind} 
                  onApprove={() => handleApprove('individuals', ind.id!)} 
                  onReject={() => handleReject('individuals', ind.id!)} 
                />
              ))
            )}
          </motion.div>
        )}

        {activeTab === 'hierarchy' && (
          <motion.div
            key="hierarchy"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="space-y-6"
          >
            <div className="flex gap-2 border-b border-neutral-200 pb-2 overflow-x-auto">
              <button
                onClick={() => setHierarchyTab('tribes')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${hierarchyTab === 'tribes' ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500 hover:bg-neutral-50'}`}
              >
                القبائل ({pendingTribes.length})
              </button>
              <button
                onClick={() => setHierarchyTab('clans')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${hierarchyTab === 'clans' ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500 hover:bg-neutral-50'}`}
              >
                العشائر ({pendingClans.length})
              </button>
              <button
                onClick={() => setHierarchyTab('branches')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${hierarchyTab === 'branches' ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500 hover:bg-neutral-50'}`}
              >
                الأفخاذ ({pendingBranches.length})
              </button>
              <button
                onClick={() => setHierarchyTab('families')}
                className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${hierarchyTab === 'families' ? 'bg-neutral-100 text-neutral-900' : 'text-neutral-500 hover:bg-neutral-50'}`}
              >
                العائلات ({pendingFamilies.length})
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4">
              {hierarchyTab === 'tribes' && pendingTribes.map(t => (
                <HierarchyReviewCard key={t.id} item={t} type="tribe" onApprove={(status: string) => handleApprove('tribes', t.id!, status, t.pendingChanges)} onReject={() => handleReject('tribes', t.id!, t.status)} />
              ))}
              {hierarchyTab === 'clans' && pendingClans.map(c => (
                <HierarchyReviewCard key={c.id} item={c} type="clan" onApprove={(status: string) => handleApprove('clans', c.id!, status, c.pendingChanges)} onReject={() => handleReject('clans', c.id!, c.status)} />
              ))}
              {hierarchyTab === 'branches' && pendingBranches.map(b => (
                <HierarchyReviewCard key={b.id} item={b} type="branch" onApprove={(status: string) => handleApprove('branches', b.id!, status, b.pendingChanges)} onReject={() => handleReject('branches', b.id!, b.status)} />
              ))}
              {hierarchyTab === 'families' && pendingFamilies.map(f => (
                <HierarchyReviewCard key={f.id} item={f} type="family" onApprove={(status: string) => handleApprove('families', f.id!, status, f.pendingChanges)} onReject={() => handleReject('families', f.id!, f.status)} />
              ))}
              {((hierarchyTab === 'tribes' && pendingTribes.length === 0) ||
                (hierarchyTab === 'clans' && pendingClans.length === 0) ||
                (hierarchyTab === 'branches' && pendingBranches.length === 0) ||
                (hierarchyTab === 'families' && pendingFamilies.length === 0)) && (
                <EmptyState icon={<Clock size={48} />} message="لا توجد طلبات معلقة في هذا القسم." />
              )}
            </div>
          </motion.div>
        )}

        {activeTab === 'edits' && (
          <motion.div
            key="edits"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 gap-6"
          >
            {pendingEdits.length === 0 ? (
              <EmptyState icon={<Edit3 size={48} />} message="لا توجد طلبات تعديل معلقة حالياً." />
            ) : (
              pendingEdits.map((ind) => (
                <EditReviewCard 
                  key={ind.id} 
                  ind={ind} 
                  onApprove={() => handleApproveEdit(ind.id!, ind.pendingChanges)} 
                  onReject={() => handleRejectEdit(ind.id!)} 
                />
              ))
            )}
          </motion.div>
        )}

        {activeTab === 'comments' && (
          <motion.div
            key="comments"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="grid grid-cols-1 gap-6"
          >
            {pendingComments.length === 0 ? (
              <EmptyState icon={<MessageSquare size={48} />} message="لا توجد تعليقات معلقة حالياً." />
            ) : (
              pendingComments.map((com) => (
                <CommentReviewCard 
                  key={com.id} 
                  com={com} 
                  onApprove={() => handleApprove('comments', com.id!)} 
                  onReject={() => handleReject('comments', com.id!)} 
                />
              ))
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function HierarchyReviewCard({ item, type, onApprove, onReject }: any) {
  const isDeletion = item.status === 'delete_pending';
  const isEdit = item.status === 'edit_pending';
  const changes = item.pendingChanges || {};
  
  const getIcon = () => {
    switch (type) {
      case 'tribe': return <Landmark size={20} />;
      case 'clan': return <UsersIcon size={20} />;
      case 'branch': return <GitBranch size={20} />;
      case 'family': return <Home size={20} />;
      default: return <TreePine size={20} />;
    }
  };

  return (
    <div className={`bg-white p-6 rounded-3xl border ${isDeletion ? 'border-red-200 bg-red-50/30' : (isEdit ? 'border-amber-200 bg-amber-50/30' : 'border-neutral-200')} shadow-sm flex flex-col gap-4`}>
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-4">
          <div className={`w-12 h-12 ${isDeletion ? 'bg-red-100 text-red-600' : (isEdit ? 'bg-amber-100 text-amber-600' : 'bg-neutral-50 text-neutral-900')} rounded-2xl flex items-center justify-center`}>
            {isDeletion ? <Trash2 size={20} /> : (isEdit ? <Edit3 size={20} /> : getIcon())}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="font-bold text-neutral-900">{item.name}</h3>
              {isDeletion && (
                <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">طلب حذف</span>
              )}
              {isEdit && (
                <span className="px-2 py-0.5 bg-amber-100 text-amber-600 text-[10px] font-bold rounded-full">طلب تعديل</span>
              )}
            </div>
            <p className="text-xs text-neutral-500">{item.description || 'بدون وصف'}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button onClick={() => onApprove(item.status)} className="p-2 bg-green-500 text-white rounded-xl hover:bg-green-600 transition-colors shadow-sm">
            <Check size={20} />
          </button>
          <button onClick={onReject} className="p-2 bg-red-50 text-red-600 rounded-xl hover:bg-red-100 transition-colors">
            <X size={20} />
          </button>
        </div>
      </div>

      {item.lineage && item.lineage.length > 0 && (
        <div className="p-3 bg-neutral-50 rounded-2xl border border-neutral-100">
          <p className="text-[10px] font-bold text-neutral-400 mb-2">تسلسل النسب:</p>
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {item.lineage.map((ancestor: string, i: number) => (
              <React.Fragment key={i}>
                <span className="px-2 py-1 bg-white rounded-lg border border-neutral-200 text-neutral-700">{ancestor}</span>
                {i < item.lineage.length - 1 && <ChevronRight size={12} className="text-neutral-300 rotate-180" />}
              </React.Fragment>
            ))}
          </div>
        </div>
      )}

      {isEdit && Object.keys(changes).length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
          {Object.entries(changes).map(([key, value]) => {
            const oldValue = (item as any)[key];
            if (JSON.stringify(oldValue) === JSON.stringify(value)) return null;
            
            return (
              <div key={key} className="p-3 bg-white/50 rounded-xl border border-amber-100 text-xs">
                <p className="text-neutral-400 mb-1">{FIELD_LABELS[key] || key}</p>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="line-through text-neutral-400">{String(oldValue || 'فارغ')}</span>
                  <span className="font-bold text-amber-600">→ {String(value || 'فارغ')}</span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function IndividualReviewCard({ ind, onApprove, onReject }: any) {
  const isDeletion = ind.status === 'delete_pending';

  return (
    <div className={`bg-white p-6 rounded-3xl border ${isDeletion ? 'border-red-200 bg-red-50/30' : 'border-neutral-200'} shadow-sm flex flex-col md:flex-row gap-6`}>
      <div className="flex-1 space-y-4">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isDeletion ? 'bg-red-100 text-red-600' : (ind.gender === 'male' ? 'bg-blue-50 text-blue-600' : 'bg-pink-50 text-pink-600')}`}>
            {isDeletion ? <Trash2 size={20} /> : <User size={20} />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-lg font-bold text-neutral-900">{ind.fullName}</h3>
              {isDeletion && (
                <span className="px-2 py-0.5 bg-red-100 text-red-600 text-[10px] font-bold rounded-full">طلب حذف</span>
              )}
            </div>
            <p className="text-sm text-neutral-500">{isDeletion ? 'طلب حذف الفرد من الشجرة' : 'طلب إضافة فرد جديد'}</p>
          </div>
        </div>

        {!isDeletion && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
            <div className="flex items-center gap-2 text-neutral-600">
              <Calendar size={16} className="text-neutral-400" />
              <span>ولد في: {ind.dateOfBirth}</span>
            </div>
            <div className="flex items-center gap-2 text-neutral-600">
              <MapPin size={16} className="text-neutral-400" />
              <span>مكان الميلاد: {ind.placeOfBirth || 'غير محدد'}</span>
            </div>
            <div className="flex items-center gap-2 text-neutral-600">
              <MapPin size={16} className="text-neutral-400" />
              <span>الإقامة: {ind.residence || 'غير محدد'}</span>
            </div>
            <div className="flex items-center gap-2 text-neutral-600">
              <GraduationCap size={16} className="text-neutral-400" />
              <span>التعليم: {ind.educationLevel || 'غير محدد'}</span>
            </div>
          </div>
        )}

        {ind.bio && !isDeletion && (
          <div className="p-3 bg-neutral-50 rounded-xl text-sm text-neutral-600 italic">
            "{ind.bio}"
          </div>
        )}
      </div>

      <div className="flex md:flex-col gap-2 justify-center">
        <button
          onClick={() => onApprove(ind.status)}
          className={`flex-1 md:flex-none flex items-center justify-center gap-2 ${isDeletion ? 'bg-red-600' : 'bg-green-500'} text-white px-4 py-2 rounded-xl hover:opacity-90 transition-colors shadow-sm`}
        >
          <Check size={18} />
          <span>{isDeletion ? 'تأكيد الحذف' : 'اعتماد'}</span>
        </button>
        <button
          onClick={onReject}
          className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-neutral-100 text-neutral-600 px-4 py-2 rounded-xl hover:bg-neutral-200 transition-colors"
        >
          <X size={18} />
          <span>{isDeletion ? 'إلغاء الطلب' : 'رفض'}</span>
        </button>
      </div>
    </div>
  );
}

function EmptyState({ icon, message }: { icon: React.ReactNode; message: string }) {
  return (
    <div className="bg-white p-12 rounded-3xl border border-neutral-200 text-center">
      <div className="mx-auto text-neutral-300 mb-4">{icon}</div>
      <p className="text-neutral-500">{message}</p>
    </div>
  );
}

function CommentReviewCard({ com, onApprove, onReject }: any) {
  return (
    <div className="bg-white p-6 rounded-3xl border border-neutral-200 shadow-sm flex flex-col md:flex-row gap-6">
      <div className="flex-1 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-neutral-100 rounded-full flex items-center justify-center text-neutral-500">
              <User size={16} />
            </div>
            <span className="font-bold text-neutral-900">{com.authorName}</span>
          </div>
          <span className="text-xs text-neutral-400">
            {com.createdAt?.toDate().toLocaleDateString('ar-EG')}
          </span>
        </div>
        <p className="text-neutral-700 bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
          {com.text}
        </p>
      </div>

      <div className="flex md:flex-col gap-2 justify-center">
        <button
          onClick={onApprove}
          className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-green-500 text-white px-4 py-2 rounded-xl hover:bg-green-600 transition-colors shadow-sm"
        >
          <Check size={18} />
          <span>اعتماد</span>
        </button>
        <button
          onClick={onReject}
          className="flex-1 md:flex-none flex items-center justify-center gap-2 bg-red-50 text-red-600 px-4 py-2 rounded-xl hover:bg-red-100 transition-colors"
        >
          <Trash2 size={18} />
          <span>رفض</span>
        </button>
      </div>
    </div>
  );
}

const FIELD_LABELS: Record<string, string> = {
  fullName: 'الاسم الكامل',
  gender: 'الجنس',
  dateOfBirth: 'تاريخ الميلاد',
  placeOfBirth: 'مكان الميلاد',
  location: 'مكان الإقامة',
  tribeId: 'القبيلة',
  clanId: 'العشيرة',
  branchId: 'الفخذ',
  familyId: 'العائلة',
  profession: 'المهنة',
  educationLevel: 'المستوى التعليمي',
  whatsapp: 'رقم الواتساب',
  notes: 'ملاحظات',
  dateOfDeath: 'تاريخ الوفاة',
  fatherId: 'الأب',
  motherId: 'الأم',
  spouseId: 'الزوج/الزوجة',
  photos: 'الصور',
  bio: 'السيرة الذاتية',
  residence: 'مكان الإقامة',
  lineage: 'تسلسل النسب'
};

function EditReviewCard({ ind, onApprove, onReject }: any) {
  const changes = ind.pendingChanges || {};
  
  return (
    <div className="bg-white p-6 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${ind.gender === 'male' ? 'bg-blue-50 text-blue-600' : 'bg-pink-50 text-pink-600'}`}>
            <User size={20} />
          </div>
          <div>
            <h3 className="text-lg font-bold text-neutral-900">{ind.fullName}</h3>
            <p className="text-sm text-neutral-500">تعديل مقترح</p>
          </div>
        </div>
        <div className="flex gap-2">
          <button
            onClick={onApprove}
            className="flex items-center justify-center gap-2 bg-green-500 text-white px-4 py-2 rounded-xl hover:bg-green-600 transition-colors shadow-sm"
          >
            <Check size={18} />
            <span>اعتماد التعديلات</span>
          </button>
          <button
            onClick={onReject}
            className="flex items-center justify-center gap-2 bg-red-50 text-red-600 px-4 py-2 rounded-xl hover:bg-red-100 transition-colors"
          >
            <X size={18} />
            <span>رفض</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {Object.entries(changes).map(([key, value]) => {
          const oldValue = (ind as any)[key];
          if (JSON.stringify(oldValue) === JSON.stringify(value)) return null;
          
          return (
            <div key={key} className="p-4 bg-neutral-50 rounded-2xl border border-neutral-100">
              <p className="text-xs text-neutral-400 mb-1">{FIELD_LABELS[key] || key}</p>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs line-through text-neutral-400">
                  {String(oldValue || 'فارغ')}
                </span>
                <span className="text-sm font-bold text-green-600">
                  → {String(value || 'فارغ')}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
