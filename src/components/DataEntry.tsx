import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { collection, addDoc, serverTimestamp, auth, db, getDocs, query, where, onSnapshot, doc, updateDoc, getDoc } from '../firebase';
import { Individual, Tribe, Clan, Branch, Family } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { CheckCircle2, AlertCircle, UserPlus, Users, MapPin, Briefcase, GraduationCap, Calendar, Info, TreePine, Plus, Trash2, ChevronDown, ChevronUp, Image as ImageIcon, Phone, GripVertical, Star, ArrowRight } from 'lucide-react';
import { useSearchParams, useNavigate } from 'react-router-dom';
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
} from '@dnd-kit/sortable';
import { SortablePhotoItem } from './SortablePhotoItem';

const individualSchema = z.object({
  firstName: z.string().min(2, 'الاسم الأول مطلوب'),
  gender: z.enum(['male', 'female']),
  dateOfBirth: z.string().optional(),
  placeOfBirth: z.string().optional(),
  residence: z.string().optional(),
  bio: z.string().optional(),
  educationLevel: z.enum(['طبيب', 'مهندس', 'جامعي', 'معهد', 'ثانوي', 'إعدادي', 'ابتدائي', 'أمي']).optional().or(z.literal('')),
  tribeId: z.string().min(1, 'يرجى اختيار القبيلة'),
  clanId: z.string().optional(),
  branchId: z.string().optional(),
  familyId: z.string().optional(),
  fatherId: z.string().optional(),
  fatherName: z.string().optional(),
  spouseId: z.string().optional(),
  grandfather1: z.string().optional(),
  grandfather2: z.string().optional(),
  profession: z.string().optional(),
  whatsapp: z.string().optional(),
  notes: z.string().optional(),
  photo: z.string().optional(),
  designation: z.enum(['tribe_head', 'clan_head', 'none']).optional(),
});

type IndividualFormData = z.infer<typeof individualSchema>;

export default function DataEntry() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle');
  
  const [tribes, setTribes] = useState<Tribe[]>([]);
  const [clans, setClans] = useState<Clan[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [families, setFamilies] = useState<Family[]>([]);
  const [approvedIndividuals, setApprovedIndividuals] = useState<Individual[]>([]);
  const [isFounder, setIsFounder] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  // Father Selection Logic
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

  const { register, handleSubmit, reset, watch, setValue, formState: { errors } } = useForm<IndividualFormData>({
    resolver: zodResolver(individualSchema),
    defaultValues: {
      gender: 'male',
      tribeId: searchParams.get('tribeId') || '',
      clanId: searchParams.get('clanId') || '',
      branchId: searchParams.get('branchId') || '',
      familyId: searchParams.get('familyId') || '',
      fatherId: searchParams.get('fatherId') || '',
      fatherName: searchParams.get('fatherName') || '',
    }
  });

  const watchTribeId = watch('tribeId');
  const watchClanId = watch('clanId');
  const watchBranchId = watch('branchId');
  const watchFamilyId = watch('familyId');
  const watchFatherId = watch('fatherId');
  const watchFirstName = watch('firstName');
  const watchGf1 = watch('grandfather1');
  const watchGf2 = watch('grandfather2');

  // Handle "Other" selection redirects
  useEffect(() => {
    if (watchTribeId === 'other') navigate('/hierarchy/tribe/new');
  }, [watchTribeId, navigate]);

  useEffect(() => {
    if (watchClanId === 'other') navigate(`/hierarchy/clan/new?tribeId=${watchTribeId}`);
  }, [watchClanId, watchTribeId, navigate]);

  useEffect(() => {
    if (watchBranchId === 'other') navigate(`/hierarchy/branch/new?clanId=${watchClanId}&tribeId=${watchTribeId}`);
  }, [watchBranchId, watchClanId, watchTribeId, navigate]);

  useEffect(() => {
    if (watchFamilyId === 'other') navigate(`/hierarchy/family/new?branchId=${watchBranchId}&clanId=${watchClanId}&tribeId=${watchTribeId}`);
  }, [watchFamilyId, watchBranchId, watchClanId, watchTribeId, navigate]);

  // Fetch Tribes
  useEffect(() => {
    if (!auth.currentUser) return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'tribes'), where('status', '==', 'approved')),
      (snapshot) => {
        setTribes(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Tribe)));
      }
    );
    return unsubscribe;
  }, [auth.currentUser]);

  // Fetch Clans based on Tribe
  useEffect(() => {
    if (!watchTribeId || watchTribeId === 'other' || watchTribeId === 'none' || !auth.currentUser) {
      setClans([]);
      setValue('clanId', watchTribeId === 'none' ? 'none' : '');
      return;
    }
    const unsubscribe = onSnapshot(
      query(collection(db, 'clans'), where('tribeId', '==', watchTribeId), where('status', '==', 'approved')),
      (snapshot) => {
        setClans(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Clan)));
      }
    );
    return unsubscribe;
  }, [watchTribeId, auth.currentUser, setValue]);

  // Fetch Branches based on Clan
  useEffect(() => {
    if (!watchClanId || watchClanId === 'other' || watchClanId === 'none' || !auth.currentUser) {
      setBranches([]);
      setValue('branchId', watchClanId === 'none' ? 'none' : '');
      return;
    }
    const unsubscribe = onSnapshot(
      query(collection(db, 'branches'), where('clanId', '==', watchClanId), where('status', '==', 'approved')),
      (snapshot) => {
        setBranches(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Branch)));
      }
    );
    return unsubscribe;
  }, [watchClanId, auth.currentUser, setValue]);

  // Fetch Families based on Branch
  useEffect(() => {
    if (!watchBranchId || watchBranchId === 'other' || watchBranchId === 'none' || !auth.currentUser) {
      // If branch is none, we still need to show families? 
      // User said: "قبيله بدون وللعشيره بدون وللفخذ ايضا بدون ام العائله لا تضيف بحيث يجب ان يكون لكل شخص عائله"
      // This implies families can exist without a branch if branch is "none".
      // But our data model usually links family -> branch.
      // If branch is "none", where do families come from?
      // Maybe we need to allow families to be linked to Clan or Tribe directly?
      // Or just show all families if branch is none? That's messy.
      // Let's assume for now that if branch is "none", we might need a way to fetch families that are "branchless" or just show all if it's a small app.
      // Actually, the user might mean that you can skip levels.
      // If branch is none, maybe we fetch families linked to the clan?
      // Let's adjust the query.
      if (watchBranchId === 'none' && watchClanId && watchClanId !== 'none' && watchClanId !== 'other') {
        const unsubscribe = onSnapshot(
          query(collection(db, 'families'), where('clanId', '==', watchClanId), where('status', '==', 'approved')),
          (snapshot) => {
            setFamilies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Family)));
          }
        );
        return unsubscribe;
      }
      
      setFamilies([]);
      return;
    }
    const unsubscribe = onSnapshot(
      query(collection(db, 'families'), where('branchId', '==', watchBranchId), where('status', '==', 'approved')),
      (snapshot) => {
        setFamilies(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Family)));
      }
    );
    return unsubscribe;
  }, [watchBranchId, watchClanId, auth.currentUser]);

  // Fetch Approved Individuals for Father/Mother/Spouse selection
  useEffect(() => {
    if (!auth.currentUser) return;
    const unsubscribe = onSnapshot(
      query(collection(db, 'individuals'), where('status', '==', 'approved')),
      (snapshot) => {
        setApprovedIndividuals(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Individual)));
      }
    );
    return unsubscribe;
  }, [auth.currentUser]);

  // Smart Data Entry: Auto-fill from Father
  useEffect(() => {
    if (watchFatherId && watchFatherId !== 'none' && approvedIndividuals.length > 0) {
      setIsFounder(false);
      const father = approvedIndividuals.find(i => i.id === watchFatherId);
      if (father) {
        // Set hierarchy from father
        setValue('tribeId', father.tribeId);
        setValue('clanId', father.clanId);
        setValue('branchId', father.branchId);
        setValue('familyId', father.familyId);
        
        // Resolve Grandfather 1 (Father's Father)
        let gf1Name = '';
        if (father.fatherId) {
          const gf1Obj = approvedIndividuals.find(i => i.id === father.fatherId);
          if (gf1Obj) {
            gf1Name = gf1Obj.firstName || gf1Obj.fullName.split(' ')[0];
          }
        } else if (father.grandfather1) {
          gf1Name = father.grandfather1;
        }
        setValue('grandfather1', gf1Name);
        
        // Resolve Grandfather 2 (Father's Grandfather)
        let gf2Name = '';
        if (father.fatherId) {
          const gf1Obj = approvedIndividuals.find(i => i.id === father.fatherId);
          if (gf1Obj) {
            if (gf1Obj.fatherId) {
              const gf2Obj = approvedIndividuals.find(i => i.id === gf1Obj.fatherId);
              if (gf2Obj) {
                gf2Name = gf2Obj.firstName || gf2Obj.fullName.split(' ')[0];
              }
            } else if (gf1Obj.grandfather1) {
              gf2Name = gf1Obj.grandfather1;
            }
          }
        } else if (father.grandfather2) {
          gf2Name = father.grandfather2;
        }
        setValue('grandfather2', gf2Name);
      }
    } else if (!watchFatherId || watchFatherId === 'none') {
      setIsFounder(true);
      // Only clear if we are not in the process of loading from URL
      if (!searchParams.get('fatherId')) {
        setValue('grandfather1', '');
        setValue('grandfather2', '');
      }
    }
  }, [watchFatherId, approvedIndividuals, setValue, searchParams]);

  // Handle "Other" selection
  useEffect(() => {
    if (watchTribeId === 'other') navigate('/hierarchy/tribe/new');
    if (watchClanId === 'other') navigate(`/hierarchy/clan/new?tribeId=${watchTribeId}`);
    if (watchBranchId === 'other') navigate(`/hierarchy/branch/new?clanId=${watchClanId}`);
    if (watch('familyId') === 'other') navigate(`/hierarchy/family/new?branchId=${watchBranchId}`);
  }, [watchTribeId, watchClanId, watchBranchId, watch('familyId'), navigate]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 500 * 1024) {
      alert('حجم الصورة كبير جداً. يرجى اختيار صورة أقل من 500 كيلوبايت.');
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setValue('photo', reader.result as string);
    };
    reader.readAsDataURL(file);
  };

  // Initialize Father Selection from URL
  useEffect(() => {
    const fId = searchParams.get('fatherId');
    if (fId && approvedIndividuals.length > 0) {
      const father = approvedIndividuals.find(i => i.id === fId);
      if (father) {
        setValue('fatherId', fId);
      }
    }
  }, [searchParams, approvedIndividuals, setValue]);

  const onSubmit = async (data: IndividualFormData) => {
    if (!auth.currentUser) return;
    
    setIsSubmitting(true);
    setSubmitStatus('idle');

    try {
      // Construct full name for display
      const finalFatherId = data.fatherId === 'none' ? '' : data.fatherId;
      const father = approvedIndividuals.find(i => i.id === finalFatherId);
      const fatherNameStr = father ? father.fullName : (data.fatherName || '');
      const fullName = `${data.firstName} ${fatherNameStr}`.trim();

      const newIndividual: Omit<Individual, 'id'> = {
        ...data,
        fatherId: finalFatherId,
        tribeId: data.tribeId || '',
        clanId: data.clanId || '',
        branchId: data.branchId || '',
        familyId: data.familyId || '',
        fullName,
        designation: data.designation || undefined,
        status: isAdmin ? 'approved' : 'pending',
        submittedBy: auth.currentUser.uid,
        createdAt: serverTimestamp(),
      };

      const docRef = await addDoc(collection(db, 'individuals'), newIndividual);

      // If adding as a father for an existing individual, link them
      const childId = searchParams.get('childId');
      if (childId) {
        await updateDoc(doc(db, 'individuals', childId), { fatherId: docRef.id });
      }

      setSubmitStatus('success');
      reset();
      setTimeout(() => {
        setSubmitStatus('idle');
        navigate('/interactive');
      }, 2000);
    } catch (error: any) {
      console.error('Error adding individual:', error);
      const errInfo = {
        error: error.message || String(error),
        operationType: 'create',
        path: 'individuals',
        authInfo: {
          userId: auth.currentUser?.uid,
          email: auth.currentUser?.email,
        }
      };
      console.error('Firestore Error Details:', JSON.stringify(errInfo));
      setSubmitStatus('error');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6" dir="rtl">
      <div className="flex items-center justify-between">
        <button 
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-xl text-neutral-600 hover:text-neutral-900 transition-all shadow-sm"
        >
          <ArrowRight size={18} />
          <span className="font-bold text-sm">العودة</span>
        </button>
      </div>

      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm">
        <div className="flex items-center gap-4 mb-8">
          <div className="w-12 h-12 bg-neutral-900 rounded-2xl flex items-center justify-center text-white">
            <UserPlus size={24} />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-neutral-900">إضافة فرد جديد</h2>
            <p className="text-neutral-500">أدخل بيانات الفرد لإضافته إلى شجرة العائلة.</p>
          </div>
        </div>

        {/* Context Info */}
        {searchParams.get('fatherId') && (
          <div className="mb-8 p-4 bg-indigo-50 border border-indigo-100 rounded-2xl flex items-center gap-3 text-indigo-700">
            <Info size={20} />
            <div>
              <p className="font-bold text-sm">أنت تقوم بإضافة ابن لـ: {approvedIndividuals.find(i => i.id === searchParams.get('fatherId'))?.fullName}</p>
            </div>
          </div>
        )}
        {searchParams.get('childId') && (
          <div className="mb-8 p-4 bg-blue-50 border border-blue-100 rounded-2xl flex items-center gap-3 text-blue-700">
            <Info size={20} />
            <div>
              <p className="font-bold text-sm">أنت تقوم بإضافة أب لـ: {approvedIndividuals.find(i => i.id === searchParams.get('childId'))?.fullName}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-10">
          {/* Hierarchy Selection */}
          {searchParams.get('familyId') && !searchParams.get('fatherId') && (
            <div className="mb-8 p-4 bg-neutral-50 border border-neutral-200 rounded-2xl">
              <p className="text-[10px] font-bold text-neutral-400 uppercase mb-1 tracking-wider">العائلة المختارة</p>
              <p className="text-lg font-black text-neutral-900">
                {families.find(f => f.id === searchParams.get('familyId'))?.name || '...'}
              </p>
              <input type="hidden" {...register('tribeId')} />
              <input type="hidden" {...register('clanId')} />
              <input type="hidden" {...register('branchId')} />
              <input type="hidden" {...register('familyId')} />
            </div>
          )}

          {!searchParams.get('fatherId') && !searchParams.get('familyId') && (
            <section className="space-y-6">
              <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
                <TreePine size={18} />
                <h3>التصنيف القبلي والجغرافي</h3>
                {!isFounder && <span className="text-xs font-normal text-neutral-400 mr-auto">(مستخرج تلقائياً من بيانات الأب)</span>}
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                {/* Tribe Selector */}
                {searchParams.get('tribeId') ? (
                  <div className="p-4 bg-white border border-neutral-200 rounded-2xl flex flex-col justify-center">
                    <p className="text-[10px] font-black text-neutral-400 uppercase mb-1">القبيلة المحددة</p>
                    <p className="font-bold text-neutral-700">{tribes.find(t => t.id === watchTribeId)?.name || '...'}</p>
                    <input type="hidden" {...register('tribeId')} />
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700 flex items-center justify-between">
                      <span>القبيلة *</span>
                      {isFounder && (
                        <button 
                          type="button"
                          onClick={() => navigate('/hierarchy/tribe/new')}
                          className="text-[10px] text-green-600 hover:underline flex items-center gap-0.5"
                        >
                          <Plus size={10} />
                          إضافة قبيلة
                        </button>
                      )}
                    </label>
                    <select
                      {...register('tribeId')}
                      disabled={!isFounder}
                      className={`w-full px-4 py-2 bg-neutral-50 border ${errors.tribeId ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all disabled:bg-neutral-100 disabled:text-neutral-500`}
                    >
                      <option value="">اختر القبيلة...</option>
                      <option value="none">بدون قبيلة</option>
                      {tribes.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                    </select>
                    {errors.tribeId && <p className="text-xs text-red-500">{errors.tribeId.message}</p>}
                  </div>
                )}

                {/* Clan Selector */}
                {searchParams.get('clanId') ? (
                  <div className="p-4 bg-white border border-neutral-200 rounded-2xl flex flex-col justify-center">
                    <p className="text-[10px] font-black text-neutral-400 uppercase mb-1">العشيرة المحددة</p>
                    <p className="font-bold text-neutral-700">{clans.find(c => c.id === watchClanId)?.name || '...'}</p>
                    <input type="hidden" {...register('clanId')} />
                  </div>
                ) : !searchParams.get('tribeId') && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700 flex items-center justify-between">
                      <span>العشيرة</span>
                      {isFounder && watchTribeId && watchTribeId !== 'other' && watchTribeId !== 'none' && (
                        <button 
                          type="button"
                          onClick={() => navigate(`/hierarchy/clan/new?tribeId=${watchTribeId}`)}
                          className="text-[10px] text-green-600 hover:underline flex items-center gap-0.5"
                        >
                          <Plus size={10} />
                          إضافة عشيرة
                        </button>
                      )}
                    </label>
                    <select
                      {...register('clanId')}
                      disabled={!isFounder || !watchTribeId || watchTribeId === 'other'}
                      className={`w-full px-4 py-2 bg-neutral-50 border ${errors.clanId ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all disabled:bg-neutral-100 disabled:text-neutral-500`}
                    >
                      <option value="">اختر العشيرة...</option>
                      <option value="none">بدون عشيرة</option>
                      {clans.filter(c => c.tribeId === watchTribeId).map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                    </select>
                    {errors.clanId && <p className="text-xs text-red-500">{errors.clanId.message}</p>}
                  </div>
                )}

                {/* Branch Selector */}
                {searchParams.get('branchId') ? (
                  <div className="p-4 bg-white border border-neutral-200 rounded-2xl flex flex-col justify-center">
                    <p className="text-[10px] font-black text-neutral-400 uppercase mb-1">الفخذ المحدد</p>
                    <p className="font-bold text-neutral-700">{branches.find(b => b.id === watchBranchId)?.name || '...'}</p>
                    <input type="hidden" {...register('branchId')} />
                  </div>
                ) : !searchParams.get('clanId') && !searchParams.get('tribeId') && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700 flex items-center justify-between">
                      <span>الفخذ</span>
                      {isFounder && watchClanId && watchClanId !== 'other' && watchClanId !== 'none' && (
                        <button 
                          type="button"
                          onClick={() => navigate(`/hierarchy/branch/new?clanId=${watchClanId}`)}
                          className="text-[10px] text-green-600 hover:underline flex items-center gap-0.5"
                        >
                          <Plus size={10} />
                          إضافة فخذ
                        </button>
                      )}
                    </label>
                    <select
                      {...register('branchId')}
                      disabled={!isFounder || !watchClanId || watchClanId === 'other'}
                      className={`w-full px-4 py-2 bg-neutral-50 border ${errors.branchId ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all disabled:bg-neutral-100 disabled:text-neutral-500`}
                    >
                      <option value="">اختر الفخذ...</option>
                      <option value="none">بدون فخذ</option>
                      {branches.filter(b => b.clanId === watchClanId).map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                    {errors.branchId && <p className="text-xs text-red-500">{errors.branchId.message}</p>}
                  </div>
                )}

                {/* Family Selector */}
                {searchParams.get('familyId') ? (
                  <div className="p-4 bg-white border border-neutral-200 rounded-2xl flex flex-col justify-center">
                    <p className="text-[10px] font-black text-neutral-400 uppercase mb-1">العائلة المحددة</p>
                    <p className="font-bold text-neutral-700">{families.find(f => f.id === watchFamilyId)?.name || '...'}</p>
                    <input type="hidden" {...register('familyId')} />
                  </div>
                ) : !searchParams.get('branchId') && !searchParams.get('clanId') && !searchParams.get('tribeId') && (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-neutral-700 flex items-center justify-between">
                      <span>العائلة</span>
                      {isFounder && (watchBranchId || watchClanId === 'none') && watchBranchId !== 'other' && (
                        <button 
                          type="button"
                          onClick={() => navigate(`/hierarchy/family/new?branchId=${watchBranchId}&clanId=${watchClanId}`)}
                          className="text-[10px] text-green-600 hover:underline flex items-center gap-0.5"
                        >
                          <Plus size={10} />
                          إضافة عائلة
                        </button>
                      )}
                    </label>
                    <select
                      {...register('familyId')}
                      disabled={!isFounder || (!watchBranchId && watchClanId !== 'none') || watchBranchId === 'other'}
                      className={`w-full px-4 py-2 bg-neutral-50 border ${errors.familyId ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all disabled:bg-neutral-100 disabled:text-neutral-500`}
                    >
                      <option value="">اختر العائلة...</option>
                      {families.filter(f => f.branchId === watchBranchId).map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                    </select>
                  </div>
                )}
              </div>
              {isFounder && (
                <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-100 rounded-xl text-amber-700 text-xs">
                  <Info size={14} />
                  <p>بما أنك تسجل كـ "مؤسس"، سيتطلب هذا الإدخال موافقة خاصة من المسؤول العام.</p>
                </div>
              )}
            </section>
          )}

          {/* Lineage Row (Horizontal Representation) */}
          <section className="space-y-6 bg-neutral-50 p-6 rounded-2xl border border-neutral-100">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-200 pb-3 mb-4">
              <Users size={18} />
              <h3>سلسلة النسب التلقائية</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
              <div className="space-y-2">
                <label className="text-xs font-bold text-neutral-500 uppercase tracking-wider">الاسم الأول *</label>
                <input
                  {...register('firstName')}
                  className={`w-full px-4 py-3 bg-white border ${errors.firstName ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all font-bold text-lg`}
                  placeholder="مثال: أحمد"
                />
                {errors.firstName && <p className="text-xs text-red-500">{errors.firstName.message}</p>}
              </div>

              <div className="space-y-4">
                {searchParams.get('fatherId') || searchParams.get('fatherName') ? (
                  <div className="p-4 bg-indigo-50 border border-indigo-100 rounded-2xl">
                    <p className="text-[10px] font-bold text-neutral-400 uppercase mb-1 tracking-wider">الأب المختار</p>
                    <p className="text-lg font-black text-indigo-700">
                      {searchParams.get('fatherId') 
                        ? approvedIndividuals.find(i => i.id === searchParams.get('fatherId'))?.fullName 
                        : searchParams.get('fatherName')}
                    </p>
                    <input type="hidden" {...register('fatherId')} />
                    <input type="hidden" {...register('fatherName')} />
                  </div>
                ) : (
                  <div className="space-y-4 bg-white p-4 rounded-2xl border border-neutral-200">
                    <p className="text-[10px] font-bold text-neutral-400 mb-2">اختر الأب من الشجرة</p>
                    <div className="grid grid-cols-1 gap-3">
                      <select
                        {...register('fatherId')}
                        disabled={!watchTribeId}
                        className="w-full px-3 py-2 bg-indigo-50 border border-indigo-100 rounded-lg text-xs font-bold disabled:opacity-50"
                      >
                        <option value="">اختر الأب...</option>
                        <option value="none">ينتسب مباشرة (لا يوجد أب مسجل)</option>
                        {approvedIndividuals
                          .filter(i => {
                            if (i.gender !== 'male') return false;
                            
                            // Specific Family selected -> show family members
                            if (watchFamilyId) {
                              return i.familyId === watchFamilyId;
                            }
                            
                            // Specific Branch selected -> show direct branch members (not in a family)
                            if (watchBranchId && watchBranchId !== 'none') {
                              return i.branchId === watchBranchId && (!i.familyId || i.familyId === 'none');
                            }
                            
                            // Specific Clan selected -> show direct clan members (not in a branch/family)
                            if (watchClanId && watchClanId !== 'none') {
                              return i.clanId === watchClanId && (!i.branchId || i.branchId === 'none') && (!i.familyId || i.familyId === 'none');
                            }
                            
                            // Specific Tribe selected -> show direct tribe members (not in a clan/branch/family)
                            if (watchTribeId && watchTribeId !== 'none') {
                              return i.tribeId === watchTribeId && (!i.clanId || i.clanId === 'none') && (!i.branchId || i.branchId === 'none') && (!i.familyId || i.familyId === 'none');
                            }
                            
                            return false;
                          })
                          .map(i => (
                            <option key={i.id} value={i.id}>{i.fullName}</option>
                          ))
                        }
                      </select>
                      
                      {watchFatherId === 'none' && (
                        <div className="space-y-2 animate-in fade-in slide-in-from-top-1">
                          <p className="text-[10px] font-bold text-neutral-400">اسم الأب المباشر (نصي)</p>
                          <input 
                            {...register('fatherName')}
                            className="w-full px-3 py-2 bg-white border border-neutral-200 rounded-lg text-xs font-bold outline-none focus:ring-1 focus:ring-neutral-900"
                            placeholder="مثال: المؤسس الأول"
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Visual Lineage Preview */}
            <div className="mt-6 flex items-center justify-center gap-2 text-neutral-400 text-sm font-medium bg-white/50 py-3 rounded-xl border border-dashed border-neutral-200">
              <span className="text-neutral-900 font-bold">{watchFirstName || '...'}</span>
              <span>بن</span>
              <span className="text-neutral-700">
                {watchFatherId && watchFatherId !== 'none' 
                  ? approvedIndividuals.find(i => i.id === watchFatherId)?.fullName 
                  : (watch('fatherName') || '...')}
              </span>
              {watchGf1 && (
                <>
                  <span>بن</span>
                  <span className="text-neutral-600">{watchGf1}</span>
                </>
              )}
              {watchGf2 && (
                <>
                  <span>بن</span>
                  <span className="text-neutral-500">{watchGf2}</span>
                </>
              )}
            </div>
          </section>

          {/* Personal Info */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <Users size={18} />
              <h3>المعلومات الشخصية</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">الجنس *</label>
                <select
                  {...register('gender')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                >
                  <option value="male">ذكر</option>
                  <option value="female">أنثى</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">تاريخ الميلاد</label>
                <input
                  type="date"
                  {...register('dateOfBirth')}
                  className={`w-full px-4 py-2 bg-neutral-50 border ${errors.dateOfBirth ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all`}
                />
                {errors.dateOfBirth && <p className="text-xs text-red-500">{errors.dateOfBirth.message}</p>}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">مكان الإقامة</label>
                <input
                  {...register('residence')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  placeholder="المدينة / الحي"
                />
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700 flex items-center gap-2">
                  <Phone size={16} className="text-green-600" />
                  <span>رقم الواتساب (اختياري)</span>
                </label>
                <input
                  {...register('whatsapp')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  placeholder="مثال: 966500000000"
                />
              </div>

              <div className="space-y-2 md:col-span-3">
                <label className="text-sm font-medium text-neutral-700">لمحة عن حياته ومعلومات أخرى</label>
                <textarea
                  {...register('bio')}
                  rows={4}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  placeholder="اكتب هنا أي معلومات إضافية عن الشخص، إنجازاته، أو سيرته الذاتية..."
                />
              </div>
            </div>
          </section>

          {/* Education & Profession */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <GraduationCap size={18} />
              <h3>المستوى التعليمي والمهني</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">المستوى التعليمي</label>
                <select
                  {...register('educationLevel')}
                  className={`w-full px-4 py-2 bg-neutral-50 border ${errors.educationLevel ? 'border-red-500' : 'border-neutral-200'} rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all`}
                >
                  <option value="">اختر المستوى...</option>
                  <option value="طبيب">طبيب</option>
                  <option value="مهندس">مهندس</option>
                  <option value="جامعي">جامعي</option>
                  <option value="معهد">معهد</option>
                  <option value="ثانوي">ثانوي</option>
                  <option value="إعدادي">إعدادي</option>
                  <option value="ابتدائي">ابتدائي</option>
                  <option value="أمي">أمي</option>
                </select>
                {errors.educationLevel && <p className="text-xs text-red-500">{errors.educationLevel.message}</p>}
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-neutral-700">المهنة / التخصص</label>
                <input
                  {...register('profession')}
                  className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all"
                  placeholder="مثال: مدرس لغة عربية، ضابط، تاجر..."
                />
              </div>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium text-neutral-700">اللقب / المنصب القبلي</label>
              <select
                {...register('designation')}
                className="w-full px-4 py-2 bg-neutral-50 border border-neutral-200 rounded-xl focus:ring-2 focus:ring-amber-500 outline-none transition-all"
              >
                <option value="">لا يوجد لقب</option>
                <option value="tribe_head">⭐ شيخ قبيلة</option>
                <option value="clan_head">⭐ شيخ عشيرة</option>
              </select>
            </div>
          </section>

          {/* Photo */}
          <section className="space-y-6">
            <div className="flex items-center gap-2 text-neutral-900 font-bold border-b border-neutral-100 pb-2">
              <ImageIcon size={18} />
              <h3>الصورة الشخصية</h3>
            </div>
            <div className="flex items-center gap-4">
              <div className="w-24 h-24 bg-neutral-100 rounded-2xl border-2 border-dashed border-neutral-300 flex items-center justify-center overflow-hidden">
                {watch('photo') ? (
                  <img src={watch('photo')} alt="Preview" className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="text-neutral-300" size={32} />
                )}
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                className="text-sm text-neutral-500 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-neutral-900 file:text-white hover:file:bg-neutral-800"
              />
            </div>
          </section>

          <div className="pt-6">
            <button
              type="submit"
              disabled={isSubmitting}
              className={`w-full flex items-center justify-center gap-2 bg-neutral-900 text-white px-8 py-4 rounded-2xl font-bold transition-all shadow-lg shadow-neutral-200 hover:bg-neutral-800 disabled:opacity-50`}
            >
              {isSubmitting ? (
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
              ) : (
                <>
                  <UserPlus size={20} />
                  <span>{isAdmin ? 'إضافة الفرد مباشرة' : 'إرسال البيانات للمراجعة'}</span>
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
                <p>تم إرسال البيانات بنجاح! سيتم مراجعتها من قبل المسؤول قريباً.</p>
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
                <p>حدث خطأ أثناء إرسال البيانات. يرجى المحاولة مرة أخرى.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </form>
      </div>
    </div>
  );
}
