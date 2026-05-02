import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { doc, getDoc, updateDoc, db, collection, onSnapshot, query, where, auth, handleFirestoreError, OperationType } from '../firebase';
import { Individual, Tribe, Clan, Branch, Family } from '../types';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { User, Calendar, MapPin, Briefcase, GraduationCap, Users, Save, X, Lock, ChevronDown, ChevronUp, Info, Phone, Star } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { SortablePhotoItem } from './SortablePhotoItem';

const individualSchema = z.object({
  fullName: z.string().min(3, 'الاسم الكامل يجب أن يكون 3 أحرف على الأقل'),
  gender: z.enum(['male', 'female']),
  dateOfBirth: z.string().optional().or(z.literal('')),
  placeOfBirth: z.string().optional().or(z.literal('')),
  location: z.string().optional().or(z.literal('')),
  dateOfDeath: z.string().optional(),
  tribeId: z.string().optional().or(z.literal('')),
  clanId: z.string().optional().or(z.literal('')),
  branchId: z.string().optional().or(z.literal('')),
  familyId: z.string().optional().or(z.literal('')),
  profession: z.string().optional().or(z.literal('')),
  educationLevel: z.string().optional(),
  whatsapp: z.string().optional(),
  fatherId: z.string().optional(),
  motherId: z.string().optional(),
  spouseId: z.string().optional(),
  notes: z.string().optional(),
  photos: z.array(z.string()).optional(),
  designation: z.enum(['tribe_head', 'clan_head', 'branch_head', 'family_head', 'none']),
});

type IndividualFormData = z.infer<typeof individualSchema>;

export default function EditIndividual() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [rawData, setRawData] = useState<Individual | null>(null);
  // Guards so cascade setValue only fires once on initial load
  const prefilledRef = useRef({ clans: false, branches: false, families: false });

  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [clans, setClans] = useState<Clan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  
  const [potentialRelatives, setPotentialRelatives] = useState<Individual[]>([]);
  const [showAdditionalInfo, setShowAdditionalInfo] = useState(false);
  const [photoUrls, setPhotoUrls] = useState<string[]>(['']);
  const [isAdmin, setIsAdmin] = useState(false);

  const sensors = useSensors(
    useSensor(PointerSensor),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const { register, handleSubmit, watch, setValue, formState: { errors } } = useForm<IndividualFormData>({
    resolver: zodResolver(individualSchema),
    defaultValues: {
      designation: 'none',
    }
  });

  const tribeId = watch('tribeId');
  const clanId = watch('clanId');
  const branchId = watch('branchId');
  const familyId = watch('familyId');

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

    // Fetch Tribes
    const unsubscribeTribes = onSnapshot(
      query(collection(db, 'tribes'), where('status', '==', 'approved')),
      (snapshot) => {
        if (auth.currentUser) {
          setTribes(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tribe)));
        }
      }
    );

    const fetchIndividual = async () => {
      if (!id) return;
      try {
        const docRef = doc(db, 'individuals', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as Individual;
          setRawData(data);

          // Set all schema fields immediately — except cascade IDs that depend on
          // their parent options list being loaded first (handled by effects below)
          const cascadeDeferred = new Set(['clanId', 'branchId', 'familyId']);
          Object.entries(data).forEach(([key, value]) => {
            if (key in individualSchema.shape && !cascadeDeferred.has(key)) {
              setValue(key as any, value);
            }
          });
          // tribeId triggers the clan onSnapshot listener
          if (data.tribeId) setValue('tribeId', data.tribeId);

          if (data.photos && data.photos.length > 0) {
            setPhotoUrls(data.photos);
          }
          if (data.dateOfDeath || data.notes) {
            setShowAdditionalInfo(true);
          }
        } else {
          navigate('/');
        }
      } catch (error) {
        console.error("Error fetching individual:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchIndividual();
    return () => unsubscribeTribes();
  }, [id, setValue, navigate]);

  // Fetch Clans when Tribe changes
  useEffect(() => {
    if (!tribeId || !auth.currentUser) {
      setClans([]);
      return;
    }
    const q = query(collection(db, 'clans'), where('tribeId', '==', tribeId), where('status', '==', 'approved'));
    return onSnapshot(q, (snapshot) => setClans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Clan))));
  }, [tribeId, auth.currentUser]);

  // Fetch Branches when Clan changes
  useEffect(() => {
    if (!clanId || !auth.currentUser) {
      setBranches([]);
      return;
    }
    const q = query(collection(db, 'branches'), where('clanId', '==', clanId), where('status', '==', 'approved'));
    return onSnapshot(q, (snapshot) => setBranches(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Branch))));
  }, [clanId, auth.currentUser]);

  // Fetch Families when Branch changes
  useEffect(() => {
    if (!branchId || !auth.currentUser) {
      setFamilies([]);
      return;
    }
    const q = query(collection(db, 'families'), where('branchId', '==', branchId), where('status', '==', 'approved'));
    return onSnapshot(q, (snapshot) => setFamilies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Family))));
  }, [branchId, auth.currentUser]);

  // Pre-fill clanId once its options have loaded (fires only once)
  useEffect(() => {
    if (!prefilledRef.current.clans && rawData?.clanId && clans.some(c => c.id === rawData.clanId)) {
      setValue('clanId', rawData.clanId);
      prefilledRef.current.clans = true;
    }
  }, [rawData, clans, setValue]);

  // Pre-fill branchId once its options have loaded (fires only once)
  useEffect(() => {
    if (!prefilledRef.current.branches && rawData?.branchId && branches.some(b => b.id === rawData.branchId)) {
      setValue('branchId', rawData.branchId);
      prefilledRef.current.branches = true;
    }
  }, [rawData, branches, setValue]);

  // Pre-fill familyId once its options have loaded (fires only once)
  useEffect(() => {
    if (!prefilledRef.current.families && rawData?.familyId && families.some(f => f.id === rawData.familyId)) {
      setValue('familyId', rawData.familyId);
      prefilledRef.current.families = true;
    }
  }, [rawData, families, setValue]);

  // Fetch Potential Relatives
  useEffect(() => {
    if (!tribeId || !auth.currentUser) {
      setPotentialRelatives([]);
      return;
    }

    const q = query(
      collection(db, 'individuals'),
      where('tribeId', '==', tribeId),
      where('status', '==', 'approved')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPotentialRelatives(
        snapshot.docs
          .map(doc => ({ id: doc.id, ...doc.data() } as Individual))
          .filter(ind => ind.id !== id)
      );
    });

    return unsubscribe;
  }, [tribeId, id, auth.currentUser]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, index: number) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024) {
      alert('حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 500 كيلوبايت.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      handlePhotoChange(index, base64String);
    };
    reader.readAsDataURL(file);
  };

  const addPhotoField = () => setPhotoUrls([...photoUrls, '']);
  const removePhotoField = (index: number) => {
    const newUrls = photoUrls.filter((_, i) => i !== index);
    const finalUrls = newUrls.length ? newUrls : [''];
    setPhotoUrls(finalUrls);
    setValue('photos', finalUrls.filter(url => url.trim() !== ''));
  };
  const handlePhotoChange = (index: number, value: string) => {
    const newUrls = [...photoUrls];
    newUrls[index] = value;
    setPhotoUrls(newUrls);
    setValue('photos', newUrls.filter(url => url.trim() !== ''));
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;

    if (over && active.id !== over.id) {
      const oldIndex = photoUrls.indexOf(active.id as string);
      const newIndex = photoUrls.indexOf(over.id as string);

      const newUrls = arrayMove(photoUrls, oldIndex, newIndex) as string[];
      setPhotoUrls(newUrls);
      setValue('photos', newUrls.filter((url: string) => url.trim() !== ''));
    }
  };

  const setPrimaryPhoto = (index: number) => {
    const newUrls = [...photoUrls];
    const [primary] = newUrls.splice(index, 1);
    newUrls.unshift(primary);
    setPhotoUrls(newUrls);
    setValue('photos', newUrls.filter((url: string) => url.trim() !== ''));
  };

  const onSubmit = async (data: IndividualFormData) => {
    if (!id) return;
    setSaving(true);
    try {
      const docRef = doc(db, 'individuals', id);
      
      await updateDoc(docRef, {
        status: 'edit_pending',
        pendingChanges: data,
        updatedAt: new Date().toISOString(),
      });
      alert("تم إرسال التعديلات للمراجعة بنجاح.");
      navigate(`/individual/${id}`);
    } catch (error) {
      console.error("Error updating individual:", error);
      alert("حدث خطأ أثناء تحديث البيانات.");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-neutral-900"></div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8" dir="rtl">
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm">
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-neutral-900 rounded-2xl flex items-center justify-center text-white">
              <User size={24} />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-neutral-900">تعديل بيانات الفرد</h2>
              <p className="text-neutral-500">تحديث المعلومات الشخصية والعائلية ضمن الهيكل العشائري.</p>
            </div>
          </div>
          <button 
            onClick={() => navigate(-1)}
            className="p-2 hover:bg-neutral-100 rounded-xl transition-colors text-neutral-500"
          >
            <X size={24} />
          </button>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-8">

          {/* Hidden inputs — register locked fields so their values reach onSubmit */}
          <input type="hidden" {...register('tribeId')} />
          <input type="hidden" {...register('clanId')} />
          <input type="hidden" {...register('branchId')} />
          <input type="hidden" {...register('familyId')} />
          <input type="hidden" {...register('fatherId')} />
          <input type="hidden" {...register('gender')} />

          {/* ── Read-only identity panel ─────────────────────────────────────── */}
          <section className="rounded-2xl border border-neutral-200 bg-neutral-50 p-5 space-y-4">
            <div className="flex items-center gap-2 text-neutral-500 text-sm font-bold">
              <Lock size={14} />
              <span>البيانات المحمية — للعرض فقط</span>
            </div>

            {/* Hierarchy chips */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {([
                { label: 'القبيلة',  value: tribes.find(t => t.id === rawData?.tribeId)?.name },
                { label: 'العشيرة',  value: clans.find(c => c.id === rawData?.clanId)?.name },
                { label: 'الفخذ',    value: branches.find(b => b.id === rawData?.branchId)?.name },
                { label: 'العائلة',  value: families.find(f => f.id === rawData?.familyId)?.name },
              ] as { label: string; value: string | undefined }[]).map(({ label, value }) => (
                <div key={label} className="bg-white border border-neutral-200 rounded-xl px-3 py-2.5">
                  <p className="text-[10px] font-bold text-neutral-400 uppercase tracking-widest">{label}</p>
                  <p className="font-bold text-neutral-900 mt-0.5 text-sm truncate">{value || '—'}</p>
                </div>
              ))}
            </div>

            {/* Gender + Father row */}
            <div className="flex flex-wrap gap-3 pt-1">
              <div className="flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-2">
                <span className="text-[11px] text-neutral-500 font-semibold">الجنس:</span>
                <span className={`text-xs font-black px-2 py-0.5 rounded-full ${rawData?.gender === 'female' ? 'bg-rose-100 text-rose-700' : 'bg-blue-100 text-blue-700'}`}>
                  {rawData?.gender === 'female' ? 'أنثى' : 'ذكر'}
                </span>
              </div>
              <div className="flex items-center gap-2 bg-white border border-neutral-200 rounded-xl px-3 py-2">
                <span className="text-[11px] text-neutral-500 font-semibold">الأب:</span>
                <span className="text-sm font-bold text-neutral-900">
                  {potentialRelatives.find(r => r.id === rawData?.fatherId)?.fullName
                    || rawData?.fatherName
                    || 'غير محدد'}
                </span>
              </div>
            </div>
          </section>

          {/* ── Personal Info — EDITABLE ─────────────────────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <User size={18} />
              <h3>المعلومات الشخصية</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-medium text-neutral-700">الاسم الكامل *</label>
                <input
                  {...register('fullName')}
                  className={`w-full px-4 py-2 bg-neutral-50 border ${errors.fullName ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all`}
                  placeholder="الاسم الثلاثي أو الرباعي"
                />
                {errors.fullName && <p className="text-xs text-red-500">{errors.fullName.message}</p>}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">تاريخ الميلاد</label>
                <div className="relative">
                  <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                  <input
                    type="date"
                    {...register('dateOfBirth')}
                    className="w-full pr-10 pl-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">مكان الميلاد</label>
                <div className="relative">
                  <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                  <input
                    {...register('placeOfBirth')}
                    className="w-full pr-10 pl-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                    placeholder="المدينة / القرية / المنطقة"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* ── Professional & Current Info — EDITABLE ───────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <Briefcase size={18} />
              <h3>المعلومات المهنية والاجتماعية</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">المدينة / القرية الحالية</label>
                <div className="relative">
                  <MapPin className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                  <input
                    {...register('location')}
                    className="w-full pr-10 pl-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                    placeholder="مكان الإقامة الحالي"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">المهنة / الوظيفة</label>
                <input
                  {...register('profession')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  placeholder="المهنة الحالية أو الأخيرة"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">المستوى التعليمي</label>
                <div className="relative">
                  <GraduationCap className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                  <select
                    {...register('educationLevel')}
                    className="w-full pr-10 pl-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  >
                    <option value="">اختر المستوى...</option>
                    <option value="أمي">أمي</option>
                    <option value="ابتدائي">ابتدائي</option>
                    <option value="إعدادي">إعدادي</option>
                    <option value="ثانوي">ثانوي</option>
                    <option value="معهد">خريج معهد</option>
                    <option value="جامعي">جامعي</option>
                    <option value="مهندس">مهندس</option>
                    <option value="طبيب">طبيب</option>
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">رقم الواتساب</label>
                <div className="relative">
                  <Phone className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                  <input
                    {...register('whatsapp')}
                    className="w-full pr-10 pl-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                    placeholder="مثال: 966500000000"
                    dir="ltr"
                  />
                </div>
              </div>

              <div className="space-y-2 md:col-span-2">
                <label className="text-sm font-medium text-neutral-700">التعيين / المنصب القبلي (اختياري)</label>
                <select
                  {...register('designation')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none transition-all"
                >
                  <option value="none">بدون تعيين</option>
                  <option value="tribe_head">⭐ شيخ قبيلة</option>
                  <option value="clan_head">⭐ شيخ عشيرة</option>
                  <option value="branch_head">مسؤول فخذ</option>
                  <option value="family_head">كبير عائلة</option>
                </select>
              </div>
            </div>
          </section>

          {/* ── Family Relations — mother + spouse only ───────────────────────── */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <Users size={18} />
              <h3>الروابط العائلية</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">الأم</label>
                <select
                  {...register('motherId')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                >
                  <option value="">غير محدد</option>
                  {potentialRelatives.filter(r => r.gender === 'female').map(r => (
                    <option key={r.id} value={r.id}>{r.fullName}</option>
                  ))}
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">الزوج / الزوجة</label>
                <select
                  {...register('spouseId')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                >
                  <option value="">غير محدد</option>
                  {potentialRelatives.map(r => (
                    <option key={r.id} value={r.id}>{r.fullName}</option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* ── Additional Info (collapsible) ────────────────────────────────── */}
          <section className="space-y-6">
            <button
              type="button"
              onClick={() => setShowAdditionalInfo(!showAdditionalInfo)}
              className="flex items-center justify-between w-full p-4 bg-neutral-50 rounded-2xl border border-neutral-200 hover:bg-neutral-100 transition-all"
            >
              <div className="flex items-center gap-2 font-bold text-neutral-900">
                <Info size={18} />
                <span>معلومات إضافية (تاريخ الوفاة، ملاحظات)</span>
              </div>
              {showAdditionalInfo ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
            </button>

            <AnimatePresence>
              {showAdditionalInfo && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden space-y-6 pt-2"
                >
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700">تاريخ الوفاة</label>
                    <input
                      type="date"
                      {...register('dateOfDeath')}
                      className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700">ملاحظات إضافية</label>
                    <textarea
                      {...register('notes')}
                      rows={4}
                      className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                      placeholder="أي معلومات إضافية أو تعليقات..."
                    />
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </section>

          <div className="flex justify-end gap-4">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="px-8 py-3 bg-neutral-100 text-neutral-700 font-bold rounded-2xl hover:bg-neutral-200 transition-all"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-2 px-8 py-3 bg-neutral-900 text-white font-bold rounded-2xl hover:bg-neutral-800 transition-all disabled:opacity-50"
            >
              <Save size={20} />
              {saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
