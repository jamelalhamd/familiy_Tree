import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, db, auth, doc, addDoc, serverTimestamp, query, where, getDoc, updateDoc, handleFirestoreError, OperationType } from '../firebase';
import { Tribe, Clan, Branch, Family, UserProfile } from '../types';
import { Plus, TreePine, ChevronRight, Info, CheckCircle2, AlertCircle, Users, Trash2 } from 'lucide-react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';

export default function HierarchyManagement() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [sheikhName, setSheikhName] = useState('');
  const [headId, setHeadId] = useState('');
  const [tribeId, setTribeId] = useState(searchParams.get('tribeId') || '');
  const [clanId, setClanId] = useState(searchParams.get('clanId') || '');
  const [branchId, setBranchId] = useState(searchParams.get('branchId') || '');
  const [tribeName, setTribeName] = useState('');
  const [clanName, setClanName] = useState('');
  const [branchName, setBranchName] = useState('');
  const [isAdmin, setIsAdmin] = useState(false);
  const [lineage, setLineage] = useState<string[]>([]);
  const [commonName, setCommonName] = useState('');
  const [ancestorId, setAncestorId] = useState('');
  const [tribeIndividuals, setTribeIndividuals] = useState<any[]>([]);
  const editId = searchParams.get('editId');

  const type = window.location.pathname.split('/')[2]; // tribe, clan, branch, family

  useEffect(() => {
    const checkAdmin = async () => {
      if (auth.currentUser) {
        const userDoc = await getDoc(doc(db, 'users', auth.currentUser.uid));
        if (userDoc.exists()) {
          const role = userDoc.data().role;
          setIsAdmin(role === 'global_admin' || role === 'admin' || role.endsWith('_admin'));
        }
      }
    };
    checkAdmin();
  }, []);

  useEffect(() => {
    if (tribeId) {
      getDoc(doc(db, 'tribes', tribeId)).then(s => s.exists() && setTribeName(s.data().name));
    } else {
      setTribeName('');
    }
    if (clanId) {
      getDoc(doc(db, 'clans', clanId)).then(s => s.exists() && setClanName(s.data().name));
    } else {
      setClanName('');
    }
    if (branchId) {
      getDoc(doc(db, 'branches', branchId)).then(s => s.exists() && setBranchName(s.data().name));
    } else {
      setBranchName('');
    }
  }, [tribeId, clanId, branchId]);

  useEffect(() => {
    if (editId) {
      const collectionName = type === 'tribe' ? 'tribes' : type === 'clan' ? 'clans' : type === 'branch' ? 'branches' : 'families';
      getDoc(doc(db, collectionName, editId)).then(s => {
        if (s.exists()) {
          const data = s.data();
          setName(data.name || '');
          setDescription(data.description || data.overview || '');
          if (data.headId) setHeadId(data.headId);
          if (data.sheikhName) setSheikhName(data.sheikhName);
          else if (data.leaderName) setSheikhName(data.leaderName);
          else if (data.sheikhs && data.sheikhs.length > 0) setSheikhName(data.sheikhs[0]);
          
          if (data.tribeId) setTribeId(data.tribeId);
          if (data.clanId) setClanId(data.clanId);
          if (data.branchId) setBranchId(data.branchId);
          if (data.lineage) setLineage(data.lineage);
          if (data.commonName) setCommonName(data.commonName);
          if (data.ancestorId) setAncestorId(data.ancestorId);
        }
      });
    }
  }, [editId, type]);

  useEffect(() => {
    if (tribeId) {
      const q = query(
        collection(db, 'individuals'), 
        where('tribeId', '==', tribeId),
        where('status', '==', 'approved')
      );
      const unsubscribe = onSnapshot(q, (snapshot) => {
        setTribeIndividuals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      });
      return unsubscribe;
    }
  }, [tribeId]);

  useEffect(() => {
    if (auth.currentUser) {
      const userRef = doc(db, 'users', auth.currentUser.uid);
      const unsubscribe = onSnapshot(userRef, (doc) => {
        if (doc.exists()) {
          const userProfile = doc.data() as UserProfile;
          setProfile(userProfile);
          
          // Permission check
          if (userProfile.role !== 'global_admin') {
            const canManage = () => {
              if (!userProfile.managedEntityType || !userProfile.managedEntityId) return false;
              
              // If editing, check if they manage this entity or its parent
              if (editId) {
                if (userProfile.managedEntityType === type && userProfile.managedEntityId === editId) return true;
                // Parent checks would require fetching the entity first, which we do in another useEffect
                return true; // Let the other useEffect handle more granular checks if needed
              }
              
              // If adding, check if they manage the parent
              if (type === 'clan' && userProfile.managedEntityType === 'tribe' && userProfile.managedEntityId === tribeId) return true;
              if (type === 'branch' && userProfile.managedEntityType === 'clan' && userProfile.managedEntityId === clanId) return true;
              if (type === 'family' && userProfile.managedEntityType === 'branch' && userProfile.managedEntityId === branchId) return true;
              
              return false;
            };

            // Basic check for now, more granular check can be added after data is fetched
            if (userProfile.role === 'user') {
              navigate('/hierarchy');
            }
          }
        }
      });
      return unsubscribe;
    }
  }, [editId, type, tribeId, clanId, branchId, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!auth.currentUser) return;
    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      const filteredLineage = lineage.filter(l => l.trim() !== '');
      const commonData = {
        name,
        description,
        sheikhName,
        status: 'pending',
        submittedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
        lineage: filteredLineage,
      };

      let collectionName = '';
      let data: any = { ...commonData };

      if (type === 'tribe') {
        collectionName = 'tribes';
        data.overview = description; // For compatibility with Tribe type
        data.sheikhs = sheikhName ? [sheikhName] : [];
        data.headId = headId;
      } else if (type === 'clan') {
        collectionName = 'clans';
        data.tribeId = tribeId;
        data.commonName = commonName;
        data.ancestorId = ancestorId;
        data.sheikhName = sheikhName;
        data.headId = headId;
      } else if (type === 'branch') {
        collectionName = 'branches';
        data.tribeId = tribeId;
        data.clanId = clanId;
        data.leaderName = sheikhName; // For compatibility with Branch type
        data.headId = headId;
      } else if (type === 'family') {
        collectionName = 'families';
        data.tribeId = tribeId;
        data.clanId = clanId;
        data.branchId = branchId;
        data.sheikhName = sheikhName;
        data.headId = headId;
      }

      if (editId) {
        if (isAdmin) {
          await updateDoc(doc(db, collectionName, editId), {
            ...data,
            status: 'approved',
            updatedAt: serverTimestamp(),
            updatedBy: auth.currentUser.uid,
          });
        } else {
          await updateDoc(doc(db, collectionName, editId), {
            status: 'edit_pending',
            pendingChanges: data,
            updatedAt: serverTimestamp(),
            updatedBy: auth.currentUser.uid,
          });
        }
      } else {
        await addDoc(collection(db, collectionName), data);
      }
      
      setSubmitStatus('success');
      setTimeout(() => navigate('/hierarchy'), 3000);
    } catch (error: any) {
      handleFirestoreError(error, editId ? OperationType.UPDATE : OperationType.CREATE, type);
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getTitle = () => {
    const prefix = editId ? 'تعديل' : 'إضافة';
    switch (type) {
      case 'tribe': return `${prefix} قبيلة`;
      case 'clan': return `${prefix} عشيرة`;
      case 'branch': return `${prefix} فخذ`;
      case 'family': return `${prefix} عائلة`;
      default: return 'إدارة الهيكل التنظيمي';
    }
  };

  const getParentLabel = () => {
    switch (type) {
      case 'clan': return `القبيلة (${tribeName})`;
      case 'branch': return `العشيرة (${clanName})`;
      case 'family': return `الفخذ (${branchName})`;
      default: return '';
    }
  };

  const updateLineage = (index: number, value: string) => {
    const newList = [...lineage];
    newList[index] = value;
    setLineage(newList);
  };

  const addLineageField = () => {
    setLineage([...lineage, '']);
  };

  const removeLineageField = (index: number) => {
    setLineage(lineage.filter((_, i) => i !== index));
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6" dir="rtl">
      {/* Breadcrumbs */}
      <div className="flex items-center gap-2 text-sm bg-white p-4 rounded-2xl border border-neutral-200 shadow-sm overflow-x-auto whitespace-nowrap">
        <button 
          onClick={() => navigate('/hierarchy')}
          className="flex items-center gap-1 text-neutral-400 hover:text-neutral-900 transition-colors"
        >
          <TreePine size={16} />
          <span>القبائل</span>
        </button>
        
        {tribeName && (
          <>
            <ChevronRight size={14} className="text-neutral-300 rotate-180" />
            <span className="text-neutral-400 flex items-center gap-1">
              <Users size={16} />
              <span>{tribeName}</span>
            </span>
          </>
        )}

        {clanName && (
          <>
            <ChevronRight size={14} className="text-neutral-300 rotate-180" />
            <span className="text-neutral-400 flex items-center gap-1">
              <Users size={16} />
              <span>{clanName}</span>
            </span>
          </>
        )}

        {branchName && (
          <>
            <ChevronRight size={14} className="text-neutral-300 rotate-180" />
            <span className="text-neutral-400 flex items-center gap-1">
              <Users size={16} />
              <span>{branchName}</span>
            </span>
          </>
        )}

        <ChevronRight size={14} className="text-neutral-300 rotate-180" />
        <span className="text-neutral-900 font-bold flex items-center gap-1">
          <Plus size={16} />
          <span>{getTitle()}</span>
        </span>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-neutral-900 rounded-2xl flex items-center justify-center text-white">
            <Plus size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-neutral-900">{getTitle()}</h2>
            <p className="text-neutral-500">سيتم إرسال الطلب للمراجعة من قبل المسؤول.</p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-2">
            <label className="text-sm font-bold text-neutral-700">الاسم *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
              placeholder="الاسم الرسمي"
            />
          </div>

          <div className="space-y-2">
            <label className="text-sm font-bold text-neutral-700">وصف / نبذة (اختياري)</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all h-32 resize-none"
              placeholder="اكتب نبذة مختصرة..."
            />
          </div>

          <div className="space-y-4 p-6 bg-neutral-50 rounded-2xl border border-neutral-100">
            <div className="flex items-center justify-between">
              <label className="text-sm font-bold text-neutral-700 font-amiri tracking-wider">
                {type === 'tribe' ? 'رأس الشجرة / الشيخ' : type === 'clan' ? 'شيخ العشيرة' : type === 'branch' ? 'مسؤول الفخذ' : 'كبير العائلة'}
              </label>
              <div className="text-[10px] text-neutral-400 font-bold uppercase tracking-tight flex items-center gap-1">
                <Info size={10} />
                <span>سيتم اعتباره "الأب" الافتراضي عند الإضافة من الشجرة</span>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <p className="text-[10px] font-bold text-neutral-400 mb-1">الاسم المختصر للعرض</p>
                <input
                  type="text"
                  value={sheikhName}
                  onChange={(e) => setSheikhName(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all font-bold"
                  placeholder="مثال: الشيخ فلان الفلاني"
                />
              </div>

              <div className="space-y-2">
                <p className="text-[10px] font-bold text-neutral-400 mb-1 font-amiri tracking-wider">ربط مع فرد مسجل (اختياري)</p>
                <select
                  value={headId}
                  onChange={(e) => setHeadId(e.target.value)}
                  className="w-full px-4 py-3 bg-white border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all text-xs font-bold"
                >
                  <option value="">لا يوجد رابط (يُعرض كاسم نصي فقط)</option>
                  {tribeIndividuals.map(i => (
                    <option key={i.id} value={i.id}>{i.fullName} ({i.gender === 'male' ? 'ذكر' : 'أنثى'})</option>
                  ))}
                </select>
                <p className="text-[10px] text-neutral-400 leading-relaxed italic">
                  * تظهر هنا جميع أفراد القبيلة المعتمدين. الربط يسمح بحساب النسب التلقائي.
                </p>
              </div>
            </div>
          </div>

          {type === 'clan' && (
            <>
              <div className="space-y-2">
                <label className="text-sm font-bold text-neutral-700">اسم العشيرة المتعارف عليها (اختياري)</label>
                <input
                  type="text"
                  value={commonName}
                  onChange={(e) => setCommonName(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                  placeholder="مثال: عشيرة آل فلان"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-bold text-neutral-700">الجد المباشر من القبيلة (اختياري)</label>
                <select
                  value={ancestorId}
                  onChange={(e) => setAncestorId(e.target.value)}
                  className="w-full px-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                >
                  <option value="">ينتسب مباشرة (لا يوجد جد مسجل)</option>
                  {tribeIndividuals
                    .filter(i => {
                      // Only show individuals who are directly in the tribe (not in another clan/branch/family)
                      return (!i.clanId || i.clanId === 'none') && 
                             (!i.branchId || i.branchId === 'none') && 
                             (!i.familyId || i.familyId === 'none');
                    })
                    .map(i => (
                      <option key={i.id} value={i.id}>{i.fullName}</option>
                    ))
                  }
                </select>
                <p className="text-[10px] text-neutral-500">تظهر هنا فقط أبناء القبيلة المباشرين غير المصنفين ضمن عشائر أخرى.</p>
              </div>
            </>
          )}

          <div className="pt-6">
            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full flex items-center justify-center gap-2 bg-neutral-900 text-white px-8 py-4 rounded-2xl font-bold transition-all shadow-lg shadow-neutral-200 hover:bg-neutral-800 disabled:opacity-50"
            >
              {isSubmitting ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
              ) : (
                <>
                  <CheckCircle2 size={20} />
                  <span>{editId ? (isAdmin ? 'حفظ التعديلات' : 'إرسال التعديلات للمراجعة') : (isAdmin ? 'إضافة مباشرة' : 'إرسال للمراجعة')}</span>
                </>
              )}
            </button>
          </div>

          <AnimatePresence>
            {submitStatus === 'success' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3 p-4 bg-green-50 border border-green-200 text-green-700 rounded-2xl"
              >
                <CheckCircle2 size={20} />
                <p>{editId ? 'تم حفظ التعديلات بنجاح!' : 'تم إرسال الطلب بنجاح! سيتم تحويلك لصفحة الإدارة...'}</p>
              </motion.div>
            )}
            {submitStatus === 'error' && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="flex items-center gap-3 p-4 bg-red-50 border border-red-200 text-red-700 rounded-2xl"
              >
                <AlertCircle size={20} />
                <p>حدث خطأ أثناء إرسال الطلب. يرجى المحاولة مرة أخرى.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>
    </div>
  );
}
