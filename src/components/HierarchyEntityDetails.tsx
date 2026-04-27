import React, { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { doc, getDoc, getDocs, collection, query, where, onSnapshot, db, auth } from '../firebase';
import { Tribe, Clan, Branch, Family, Individual, UserProfile } from '../types';
import { 
  TreePine, 
  Users, 
  Shield, 
  ArrowRight, 
  Info, 
  ChevronLeft, 
  Plus, 
  Eye, 
  Edit2, 
  Trash2,
  LayoutGrid,
  MapPin,
  Calendar,
  Briefcase,
  GraduationCap,
  ChevronRight
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function HierarchyEntityDetails() {
  const { type, id } = useParams<{ type: string; id: string }>();
  const navigate = useNavigate();
  const [entity, setEntity] = useState<any>(null);
  const [parentEntity, setParentEntity] = useState<any>(null);
  const [brothers, setBrothers] = useState<any[]>([]);
  const [children, setChildren] = useState<any[]>([]);
  const [individuals, setIndividuals] = useState<Individual[]>([]);
  const [loading, setLoading] = useState(true);
  const [profile, setProfile] = useState<UserProfile | null>(null);

  const typeLabel = type === 'tribe' ? 'قبيلة' : type === 'clan' ? 'عشيرة' : type === 'branch' ? 'فخذ' : 'عائلة';
  const childType = type === 'tribe' ? 'clan' : type === 'clan' ? 'branch' : type === 'branch' ? 'family' : null;
  const childCollection = childType === 'clan' ? 'clans' : childType === 'branch' ? 'branches' : childType === 'family' ? 'families' : null;
  const parentType = type === 'clan' ? 'tribe' : type === 'branch' ? 'clan' : type === 'family' ? 'branch' : null;
  const parentCollection = parentType === 'tribe' ? 'tribes' : parentType === 'clan' ? 'clans' : parentType === 'branch' ? 'branches' : null;

  useEffect(() => {
    if (auth.currentUser) {
      const unsub = onSnapshot(doc(db, 'users', auth.currentUser.uid), (s) => {
        if (s.exists()) setProfile(s.data() as UserProfile);
      });
      return unsub;
    }
  }, []);

  useEffect(() => {
    if (!id || !type) return;

    const collectionName = type === 'tribe' ? 'tribes' : type === 'clan' ? 'clans' : type === 'branch' ? 'branches' : 'families';
    
    const unsubEntity = onSnapshot(doc(db, collectionName, id), async (s) => {
      if (s.exists()) {
        const data = { id: s.id, ...s.data() };
        setEntity(data);

        // Fetch Parent
        if (parentType && parentCollection) {
          const parentId = (data as any)[`${parentType}Id`];
          if (parentId) {
            const ps = await getDoc(doc(db, parentCollection, parentId));
            if (ps.exists()) setParentEntity({ id: ps.id, ...ps.data() });
          }
        }

        // Fetch Brothers (same level, same parent)
        if (parentType && parentCollection) {
          const parentId = (data as any)[`${parentType}Id`];
          if (parentId) {
            const q = query(collection(db, collectionName), where(`${parentType}Id`, '==', parentId), where('status', '==', 'approved'));
            const bs = await getDocs(q);
            setBrothers(bs.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.id !== id));
          }
        } else if (type === 'tribe') {
          // Tribes have no parent, so "brothers" are other tribes
          const q = query(collection(db, 'tribes'), where('status', '==', 'approved'));
          const bs = await getDocs(q);
          setBrothers(bs.docs.map(d => ({ id: d.id, ...d.data() })).filter(d => d.id !== id));
        }
      }
      setLoading(false);
    });

    // Fetch Children Entities
    let unsubChildren: any = () => {};
    if (childCollection) {
      const q = query(collection(db, childCollection), where(`${type}Id`, '==', id), where('status', '==', 'approved'));
      unsubChildren = onSnapshot(q, (s) => {
        setChildren(s.docs.map(d => ({ id: d.id, ...d.data() })));
      });
    }

    // Fetch Individuals directly under this entity
    const indQ = query(collection(db, 'individuals'), where(`${type}Id`, '==', id), where('status', '==', 'approved'));
    const unsubInd = onSnapshot(indQ, (s) => {
      setIndividuals(s.docs.map(d => ({ id: d.id, ...d.data() } as Individual)));
    });

    return () => {
      unsubEntity();
      unsubChildren();
      unsubInd();
    };
  }, [id, type]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-neutral-900"></div>
      </div>
    );
  }

  if (!entity) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border border-neutral-200">
        <p className="text-neutral-500">لم يتم العثور على ال{typeLabel} المطلوب.</p>
        <button onClick={() => navigate('/hierarchy')} className="mt-4 text-neutral-900 font-bold hover:underline">العودة للهيكل</button>
      </div>
    );
  }

  const isAdmin = profile?.role === 'global_admin' || profile?.role === 'admin';

  return (
    <div className="max-w-5xl mx-auto space-y-8 pb-20">
      {/* Header & Navigation */}
      <div className="flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-xl text-neutral-600 hover:bg-neutral-50 transition-all shadow-sm group"
        >
          <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
          <span className="font-bold">العودة</span>
        </button>
        
        <div className="flex gap-2">
          <button 
            onClick={() => navigate(`/interactive?${type}Id=${id}`)}
            className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white font-bold rounded-xl hover:bg-neutral-800 transition-all shadow-lg shadow-neutral-200"
          >
            <Eye size={18} />
            <span>عرض في الشجرة</span>
          </button>
          {isAdmin && (
            <button 
              onClick={() => navigate(`/hierarchy/${type}/new?editId=${id}`)}
              className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 text-blue-600 font-bold rounded-xl hover:bg-blue-50 transition-all"
            >
              <Edit2 size={18} />
              <span>تعديل</span>
            </button>
          )}
        </div>
      </div>

      {/* Entity Main Info */}
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 opacity-5 bg-neutral-900 rounded-bl-full"></div>
        
        <div className="relative z-10 space-y-6">
          <div className="flex items-center gap-4">
            <div className="w-16 h-16 bg-neutral-900 text-white rounded-2xl flex items-center justify-center shadow-xl">
              {type === 'tribe' ? <TreePine size={32} /> : <Users size={32} />}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1 bg-neutral-100 text-neutral-600 text-xs font-bold rounded-full">
                  {typeLabel}
                </span>
                {entity.status === 'pending' && (
                  <span className="px-3 py-1 bg-amber-100 text-amber-700 text-xs font-bold rounded-full flex items-center gap-1">
                    <Shield size={12} />
                    قيد المراجعة
                  </span>
                )}
              </div>
              <h1 className="text-4xl font-black text-neutral-900 mt-1">{entity.name}</h1>
            </div>
          </div>

          <p className="text-lg text-neutral-600 leading-relaxed max-w-3xl">
            {entity.description || entity.overview || 'لا يوجد وصف متاح لهذا الكيان حالياً.'}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-4">
            <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
              <p className="text-xs text-neutral-400 font-bold mb-1">المسؤول / الشيخ</p>
              <p className="text-lg font-bold text-neutral-900">
                {entity.sheikhName || entity.leaderName || entity.sheikhs?.[0] || 'غير محدد'}
              </p>
            </div>
            <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
              <p className="text-xs text-neutral-400 font-bold mb-1">عدد التوابع</p>
              <p className="text-lg font-bold text-neutral-900">
                {children.length} {childType === 'clan' ? 'عشيرة' : childType === 'branch' ? 'فخذ' : childType === 'family' ? 'عائلة' : 'عنصر'}
              </p>
            </div>
            <div className="bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
              <p className="text-xs text-neutral-400 font-bold mb-1">عدد الأفراد المباشرين</p>
              <p className="text-lg font-bold text-neutral-900">{individuals.length} فرد</p>
            </div>
          </div>
        </div>
      </div>

      {/* Relationships Section (The "Family" of the Entity) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
        {/* Parent Entity (The "Father") */}
        <div className="space-y-4">
          <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
            <ArrowRight size={20} className="text-neutral-400 rotate-180" />
            <span>الأصل (الأب)</span>
          </h3>
          {parentEntity ? (
            <Link 
              to={`/hierarchy/${parentType}/${parentEntity.id}`}
              className="block p-6 bg-white border border-neutral-200 rounded-3xl hover:border-neutral-900 hover:shadow-lg transition-all group"
            >
              <p className="text-xs text-neutral-400 mb-1">ال{parentType === 'tribe' ? 'قبيلة' : parentType === 'clan' ? 'عشيرة' : 'فخذ'}</p>
              <div className="flex items-center justify-between">
                <span className="text-xl font-bold text-neutral-900 group-hover:text-neutral-600">{parentEntity.name}</span>
                <ChevronLeft size={20} className="text-neutral-300 group-hover:text-neutral-900 transition-colors" />
              </div>
            </Link>
          ) : (
            <div className="p-6 bg-neutral-50 border border-dashed border-neutral-200 rounded-3xl text-center text-neutral-400 italic">
              {type === 'tribe' ? 'هذا الكيان هو رأس الهرم' : 'غير محدد'}
            </div>
          )}
        </div>

        {/* Brothers (Same level) */}
        <div className="md:col-span-2 space-y-4">
          <h3 className="text-xl font-bold text-neutral-900 flex items-center gap-2">
            <Users size={20} className="text-neutral-400" />
            <span>الأخوة (في نفس المستوى)</span>
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {brothers.length > 0 ? (
              brothers.map(bro => (
                <Link 
                  key={bro.id}
                  to={`/hierarchy/${type}/${bro.id}`}
                  className="p-4 bg-white border border-neutral-200 rounded-2xl hover:border-neutral-900 transition-all flex items-center justify-between group"
                >
                  <span className="font-bold text-neutral-900">{bro.name}</span>
                  <ChevronLeft size={16} className="text-neutral-300 group-hover:text-neutral-900" />
                </Link>
              ))
            ) : (
              <div className="col-span-full p-6 bg-neutral-50 border border-dashed border-neutral-200 rounded-3xl text-center text-neutral-400 italic">
                لا يوجد أخوة مسجلون.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Children Section (The "Sons") */}
      {childType && (
        <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
          <div className="flex items-center justify-between">
            <h3 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
              <LayoutGrid size={24} className="text-neutral-400" />
              <span>التوابع (الأبناء) - {childType === 'clan' ? 'العشائر' : childType === 'branch' ? 'الأفخاذ' : 'العائلات'}</span>
            </h3>
            {isAdmin && (
              <button 
                onClick={() => navigate(`/hierarchy/${childType}/new?${type}Id=${id}`)}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl font-bold hover:bg-green-700 transition-all"
              >
                <Plus size={18} />
                <span>إضافة {childType === 'clan' ? 'عشيرة' : childType === 'branch' ? 'فخذ' : 'عائلة'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {children.length > 0 ? (
              children.map(child => (
                <Link 
                  key={child.id}
                  to={`/hierarchy/${childType}/${child.id}`}
                  className="p-6 bg-neutral-50 border border-neutral-100 rounded-2xl hover:bg-white hover:border-neutral-900 hover:shadow-md transition-all group"
                >
                  <h4 className="text-lg font-bold text-neutral-900 mb-2">{child.name}</h4>
                  <div className="flex items-center justify-between text-xs text-neutral-400">
                    <span>عرض التفاصيل</span>
                    <ChevronLeft size={14} className="group-hover:-translate-x-1 transition-transform" />
                  </div>
                </Link>
              ))
            ) : (
              <div className="col-span-full py-12 text-center text-neutral-400 italic bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
                لا توجد {childType === 'clan' ? 'عشائر' : childType === 'branch' ? 'أفخاذ' : 'عائلات'} تابعة حالياً.
              </div>
            )}
          </div>
        </div>
      )}

      {/* Individuals Section */}
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
        <div className="flex items-center justify-between">
          <h3 className="text-2xl font-bold text-neutral-900 flex items-center gap-2">
            <Users size={24} className="text-neutral-400" />
            <span>الأفراد المباشرون</span>
          </h3>
          <button 
            onClick={() => navigate(`/add?${type}Id=${id}`)}
            className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-900 rounded-xl font-bold hover:bg-neutral-200 transition-all"
          >
            <Plus size={18} />
            <span>إضافة فرد</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-6">
          {individuals.length > 0 ? (
            individuals.map(ind => (
              <Link 
                key={ind.id}
                to={`/individual/${ind.id}`}
                className="flex items-center gap-4 p-4 bg-neutral-50 border border-neutral-100 rounded-2xl hover:bg-white hover:border-neutral-900 hover:shadow-md transition-all group"
              >
                <div className="w-12 h-12 rounded-xl bg-white border border-neutral-200 overflow-hidden shrink-0">
                  {ind.photo ? (
                    <img src={ind.photo} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-neutral-300">
                      <Users size={24} />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <h4 className="font-bold text-neutral-900 truncate">{ind.fullName}</h4>
                  <p className="text-xs text-neutral-400 truncate">{ind.profession || 'فرد من العائلة'}</p>
                </div>
                <ChevronLeft size={16} className="mr-auto text-neutral-300 group-hover:text-neutral-900 transition-colors" />
              </Link>
            ))
          ) : (
            <div className="col-span-full py-12 text-center text-neutral-400 italic bg-neutral-50 rounded-2xl border border-dashed border-neutral-200">
              لا يوجد أفراد مسجلون مباشرة تحت هذا ال{typeLabel}.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
