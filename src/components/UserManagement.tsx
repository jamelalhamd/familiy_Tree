import React, { useState, useEffect } from 'react';
import { db, auth, collection, getDocs, updateDoc, doc, onSnapshot, query, orderBy, handleFirestoreError, OperationType } from '../firebase';
import { FamilyTreeModel, UserProfile, UserRole, Tribe, Clan, Branch, Family } from '../types';
import { Users, Shield, User as UserIcon, Trash2, Search, Ban, CheckCircle, TreePine, X, Plus, LayoutGrid } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { useSearchParams } from 'react-router-dom';

export default function UserManagement() {
  const [searchParams, setSearchParams] = useSearchParams();
  const assignType = searchParams.get('assignType');
  const assignId = searchParams.get('assignId');
  const uidParam = searchParams.get('uid');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [trees, setTrees] = useState<FamilyTreeModel[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [clans, setClans] = useState<Clan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);

  useEffect(() => {
    if (uidParam && users.length > 0) {
      const user = users.find(u => u.uid === uidParam);
      if (user) setSelectedUser(user);
    }
  }, [uidParam, users]);

  useEffect(() => {
    if (!auth.currentUser) return;

    const unsubscribeUsers = onSnapshot(query(collection(db, 'users'), orderBy('createdAt', 'desc')), (snapshot) => {
      setUsers(snapshot.docs.map(doc => ({ uid: doc.id, ...doc.data() } as unknown as UserProfile)));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'users');
    });

    const unsubscribeTrees = onSnapshot(collection(db, 'trees'), (snapshot) => {
      setTrees(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as FamilyTreeModel)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'trees');
    });

    const unsubTribes = onSnapshot(collection(db, 'tribes'), (s) => setTribes(s.docs.map(d => ({ id: d.id, ...d.data() } as Tribe))), (error) => handleFirestoreError(error, OperationType.GET, 'tribes'));
    const unsubClans = onSnapshot(collection(db, 'clans'), (s) => setClans(s.docs.map(d => ({ id: d.id, ...d.data() } as Clan))), (error) => handleFirestoreError(error, OperationType.GET, 'clans'));
    const unsubBranches = onSnapshot(collection(db, 'branches'), (s) => setBranches(s.docs.map(d => ({ id: d.id, ...d.data() } as Branch))), (error) => handleFirestoreError(error, OperationType.GET, 'branches'));
    const unsubFamilies = onSnapshot(collection(db, 'families'), (s) => setFamilies(s.docs.map(d => ({ id: d.id, ...d.data() } as Family))), (error) => handleFirestoreError(error, OperationType.GET, 'families'));

    return () => {
      unsubscribeUsers();
      unsubscribeTrees();
      unsubTribes();
      unsubClans();
      unsubBranches();
      unsubFamilies();
    };
  }, [auth.currentUser]);

  const assignEntity = async (userId: string, type: string, id: string, name: string) => {
    const user = users.find(u => u.uid === userId);
    if (!user) return;

    const managedEntities = user.managedEntities || [];
    if (managedEntities.some(e => e.id === id && e.type === type)) return;

    const newEntity = { id, type: type as any, name };

    try {
      await updateDoc(doc(db, 'users', userId), {
        managedEntities: [...managedEntities, newEntity],
        // Also update legacy fields for backward compatibility
        managedEntityType: type,
        managedEntityId: id,
        role: user.role === 'global_admin' ? 'global_admin' : 'admin'
      });
      
      if (assignType) {
        setSearchParams({}); // Clear params after assignment
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${userId}`);
    }
  };

  const removeEntity = async (userId: string, entityId: string) => {
    const user = users.find(u => u.uid === userId);
    if (!user) return;

    const managedEntities = user.managedEntities || [];

    try {
      await updateDoc(doc(db, 'users', userId), {
        managedEntities: managedEntities.filter(e => e.id !== entityId)
      });
    } catch (error) {
      console.error("Error removing entity:", error);
    }
  };

  const toggleRole = async (user: UserProfile) => {
    if (!user.uid) return;
    let newRole: UserRole = 'user';
    if (user.role === 'user') newRole = 'admin';
    else if (user.role === 'admin') newRole = 'global_admin';
    else newRole = 'user';

    try {
      await updateDoc(doc(db, 'users', user.uid), { role: newRole });
    } catch (error) {
      console.error("Error updating user role:", error);
    }
  };

  const toggleBlock = async (user: UserProfile) => {
    if (!user.uid) return;
    const newStatus = !user.isBlocked;
    if (!window.confirm(`هل أنت متأكد من ${newStatus ? 'حظر' : 'إلغاء حظر'} المستخدم ${user.displayName}؟`)) return;

    try {
      await updateDoc(doc(db, 'users', user.uid), { isBlocked: newStatus });
    } catch (error) {
      console.error("Error updating user block status:", error);
    }
  };

  const assignTree = async (userId: string, treeId: string) => {
    const user = users.find(u => u.uid === userId);
    if (!user) return;
    const managedTreeIds = user.managedTreeIds || [];
    if (managedTreeIds.includes(treeId)) return;

    try {
      await updateDoc(doc(db, 'users', userId), {
        managedTreeIds: [...managedTreeIds, treeId]
      });
    } catch (error) {
      console.error("Error assigning tree:", error);
    }
  };

  const removeTree = async (userId: string, treeId: string) => {
    const user = users.find(u => u.uid === userId);
    if (!user) return;
    const managedTreeIds = user.managedTreeIds || [];

    try {
      await updateDoc(doc(db, 'users', userId), {
        managedTreeIds: managedTreeIds.filter(id => id !== treeId)
      });
    } catch (error) {
      console.error("Error removing tree:", error);
    }
  };

  const filteredUsers = users.filter(user => 
    user.displayName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-neutral-900"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6" dir="rtl">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-neutral-900">إدارة المستخدمين والصلاحيات</h2>
          <p className="text-neutral-500">إدارة أدوار المستخدمين والتحكم في الوصول إلى النظام.</p>
        </div>
        
        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
          <input
            type="text"
            placeholder="بحث عن مستخدم..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full md:w-64 pr-10 pl-4 py-2 bg-white border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
          />
        </div>
      </div>

      {assignType && (
        <div className="bg-amber-50 border border-amber-200 p-4 rounded-2xl flex items-center justify-between">
          <div className="flex items-center gap-3 text-amber-800">
            <Shield size={24} />
            <div>
              <p className="font-bold">وضع التعيين المباشر</p>
              <p className="text-sm">اختر مستخدم من القائمة أدناه لتعيينه كمسؤول عن الكيان المحدد.</p>
            </div>
          </div>
          <button 
            onClick={() => setSearchParams({})}
            className="px-4 py-2 bg-white border border-amber-200 text-amber-800 rounded-xl text-sm font-bold hover:bg-amber-100 transition-all"
          >
            إلغاء التعيين
          </button>
        </div>
      )}

      <div className="bg-white border border-neutral-200 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-right">
            <thead className="bg-neutral-50 border-b border-neutral-200">
              <tr>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">المستخدم</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">البريد الإلكتروني</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">الحالة</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">الدور</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">الأشجار المدارة</th>
                <th className="px-6 py-4 text-sm font-bold text-neutral-900">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100">
              {filteredUsers.map((user) => (
                <motion.tr 
                  key={user.uid}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  onClick={() => {
                    if (assignType && assignId) {
                      const name = assignType === 'tribe' ? tribes.find(t => t.id === assignId)?.name :
                                   assignType === 'clan' ? clans.find(c => c.id === assignId)?.name :
                                   assignType === 'branch' ? branches.find(b => b.id === assignId)?.name :
                                   families.find(f => f.id === assignId)?.name;
                      assignEntity(user.uid!, assignType, assignId, name || '');
                    }
                  }}
                  className={`hover:bg-neutral-50 transition-colors ${user.isBlocked ? 'opacity-60' : ''} ${assignType ? 'cursor-pointer border-2 border-transparent hover:border-amber-200' : ''}`}
                >
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 bg-neutral-100 rounded-full flex items-center justify-center text-neutral-500">
                        <UserIcon size={20} />
                      </div>
                      <span className="font-medium text-neutral-900">{user.displayName || 'مستخدم غير معروف'}</span>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-neutral-600 text-sm">
                    {user.email}
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      user.isBlocked ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'
                    }`}>
                      {user.isBlocked ? <Ban size={10} /> : <CheckCircle size={10} />}
                      {user.isBlocked ? 'محظور' : 'نشط'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                      user.role === 'global_admin' 
                        ? 'bg-purple-600 text-white' 
                        : user.role === 'admin'
                        ? 'bg-neutral-900 text-white'
                        : 'bg-neutral-100 text-neutral-600'
                    }`}>
                      {user.role === 'global_admin' ? <Shield size={12} /> : user.role === 'admin' ? <Shield size={12} /> : <UserIcon size={12} />}
                      {user.role === 'global_admin' ? 'مسؤول عام' : user.role === 'admin' ? 'مسؤول' : 'مستخدم'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-1">
                      {user.managedEntities?.map(entity => (
                        <span key={`${entity.type}-${entity.id}`} className="inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-900 text-white rounded text-[10px] font-bold">
                          {entity.type === 'tribe' ? 'قبيلة' : 
                           entity.type === 'clan' ? 'عشيرة' : 
                           entity.type === 'branch' ? 'فخذ' : 'عائلة'}: {entity.name}
                          <button onClick={(e) => { e.stopPropagation(); removeEntity(user.uid!, entity.id); }} className="hover:text-red-400"><X size={10} /></button>
                        </span>
                      ))}
                      {!user.managedEntities && user.managedEntityType && user.managedEntityId && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-900 text-white rounded text-[10px] font-bold">
                          {user.managedEntityType === 'tribe' ? 'قبيلة' : 
                           user.managedEntityType === 'clan' ? 'عشيرة' : 
                           user.managedEntityType === 'branch' ? 'فخذ' : 'عائلة'}: {
                            tribes.find(t => t.id === user.managedEntityId)?.name ||
                            clans.find(c => c.id === user.managedEntityId)?.name ||
                            branches.find(b => b.id === user.managedEntityId)?.name ||
                            families.find(f => f.id === user.managedEntityId)?.name || 'غير موجود'
                          }
                          <button onClick={(e) => { e.stopPropagation(); removeEntity(user.uid!, user.managedEntityId!); }} className="hover:text-red-400"><X size={10} /></button>
                        </span>
                      )}
                      {user.managedTreeIds?.map(treeId => {
                        const tree = trees.find(t => t.id === treeId);
                        return (
                          <span key={treeId} className="inline-flex items-center gap-1 px-2 py-0.5 bg-neutral-100 text-neutral-600 rounded text-[10px] font-bold">
                            {tree?.name || 'شجرة محذوفة'}
                            <button onClick={(e) => { e.stopPropagation(); removeTree(user.uid!, treeId); }} className="hover:text-red-500"><X size={10} /></button>
                          </span>
                        );
                      })}
                      {user.role === 'admin' && (
                        <button 
                          onClick={(e) => { e.stopPropagation(); setSelectedUser(user); }}
                          className="p-1 bg-neutral-100 text-neutral-400 hover:text-neutral-900 rounded"
                        >
                          <Plus size={12} />
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-4">
                      {assignType && assignId ? (
                        <button
                          onClick={(e) => { 
                            e.stopPropagation(); 
                            const name = assignType === 'tribe' ? tribes.find(t => t.id === assignId)?.name :
                                         assignType === 'clan' ? clans.find(c => c.id === assignId)?.name :
                                         assignType === 'branch' ? branches.find(b => b.id === assignId)?.name :
                                         families.find(f => f.id === assignId)?.name;
                            assignEntity(user.uid!, assignType, assignId, name || ''); 
                          }}
                          className="px-4 py-1.5 bg-neutral-900 text-white text-xs font-bold rounded-lg hover:bg-neutral-800 transition-all"
                        >
                          تعيين كمسؤول
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleRole(user); }}
                            className="text-xs font-bold text-neutral-900 hover:underline"
                          >
                            تغيير الدور
                          </button>
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleBlock(user); }}
                            className={`text-xs font-bold hover:underline ${user.isBlocked ? 'text-green-600' : 'text-red-600'}`}
                          >
                            {user.isBlocked ? 'إلغاء الحظر' : 'حظر'}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </motion.tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Tree Assignment Modal */}
      <AnimatePresence>
        {selectedUser && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="bg-white w-full max-w-md rounded-3xl p-8 shadow-2xl space-y-6"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-bold text-neutral-900">تعيين أشجار للمسؤول</h3>
                <button onClick={() => setSelectedUser(null)} className="p-2 hover:bg-neutral-100 rounded-xl"><X size={20} /></button>
              </div>
              
              <p className="text-sm text-neutral-500">اختر الأشجار التي سيكون {selectedUser.displayName} مسؤولاً عنها.</p>

              <div className="space-y-2 max-h-48 overflow-y-auto pr-2 border-b border-neutral-100 pb-4">
                <p className="text-xs font-bold text-neutral-400 uppercase">الأشجار</p>
                {trees.map(tree => {
                  const isAssigned = selectedUser.managedTreeIds?.includes(tree.id!);
                  return (
                    <button
                      key={tree.id}
                      onClick={() => isAssigned ? removeTree(selectedUser.uid!, tree.id!) : assignTree(selectedUser.uid!, tree.id!)}
                      className={`w-full flex items-center justify-between p-3 rounded-xl border transition-all ${
                        isAssigned 
                          ? 'bg-neutral-900 border-neutral-900 text-white' 
                          : 'bg-neutral-50 border-neutral-100 text-neutral-600 hover:border-neutral-300'
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <TreePine size={18} />
                        <span className="font-bold">{tree.name}</span>
                      </div>
                      {isAssigned && <CheckCircle size={18} />}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-2">
                <p className="text-xs font-bold text-neutral-400 uppercase">الصلاحيات الحالية</p>
                {selectedUser.managedEntities?.map(entity => (
                  <div key={`${entity.type}-${entity.id}`} className="flex items-center justify-between p-3 bg-neutral-50 border border-neutral-100 rounded-xl">
                    <div className="flex items-center gap-2">
                      <Shield size={16} className="text-neutral-400" />
                      <span className="text-sm font-bold text-neutral-900">
                        {entity.type === 'tribe' ? 'قبيلة' : entity.type === 'clan' ? 'عشيرة' : entity.type === 'branch' ? 'فخذ' : 'عائلة'}: {entity.name}
                      </span>
                    </div>
                    <button 
                      onClick={() => removeEntity(selectedUser.uid!, entity.id)}
                      className="p-1 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                    >
                      <X size={16} />
                    </button>
                  </div>
                ))}
                {(!selectedUser.managedEntities || selectedUser.managedEntities.length === 0) && (
                  <p className="text-xs text-neutral-400 text-center py-2">لا توجد صلاحيات محددة</p>
                )}

                <p className="text-xs font-bold text-neutral-400 uppercase mt-4">إضافة صلاحية جديدة</p>
                {tribes.map(tribe => (
                  <button
                    key={tribe.id}
                    onClick={() => assignEntity(selectedUser.uid!, 'tribe', tribe.id!, tribe.name)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-neutral-100 bg-white text-neutral-600 hover:border-neutral-300 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <LayoutGrid size={18} />
                      <span className="font-bold">قبيلة: {tribe.name}</span>
                    </div>
                    <Plus size={18} />
                  </button>
                ))}
                {clans.map(clan => (
                  <button
                    key={clan.id}
                    onClick={() => assignEntity(selectedUser.uid!, 'clan', clan.id!, clan.name)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-neutral-100 bg-white text-neutral-600 hover:border-neutral-300 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <LayoutGrid size={18} />
                      <span className="font-bold">عشيرة: {clan.name}</span>
                    </div>
                    <Plus size={18} />
                  </button>
                ))}
                {branches.map(branch => (
                  <button
                    key={branch.id}
                    onClick={() => assignEntity(selectedUser.uid!, 'branch', branch.id!, branch.name)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-neutral-100 bg-white text-neutral-600 hover:border-neutral-300 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <LayoutGrid size={18} />
                      <span className="font-bold">فخذ: {branch.name}</span>
                    </div>
                    <Plus size={18} />
                  </button>
                ))}
                {families.map(family => (
                  <button
                    key={family.id}
                    onClick={() => assignEntity(selectedUser.uid!, 'family', family.id!, family.name)}
                    className="w-full flex items-center justify-between p-3 rounded-xl border border-neutral-100 bg-white text-neutral-600 hover:border-neutral-300 transition-all"
                  >
                    <div className="flex items-center gap-2">
                      <LayoutGrid size={18} />
                      <span className="font-bold">عائلة: {family.name}</span>
                    </div>
                    <Plus size={18} />
                  </button>
                ))}
              </div>

              <button
                onClick={() => setSelectedUser(null)}
                className="w-full py-3 bg-neutral-900 text-white font-bold rounded-2xl hover:bg-neutral-800 transition-all"
              >
                إغلاق
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {filteredUsers.length === 0 && (
        <div className="bg-white border border-neutral-200 rounded-3xl p-12 text-center shadow-sm">
          <Users className="mx-auto text-neutral-200 mb-4" size={48} />
          <p className="text-neutral-500">لم يتم العثور على مستخدمين.</p>
        </div>
      )}
    </div>
  );
}
