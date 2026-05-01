import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import { doc, getDoc, collection, query, where, onSnapshot, addDoc, serverTimestamp, auth, db, orderBy, handleFirestoreError, OperationType } from '../firebase';
import { Individual, Comment, EducationLevel } from '../types';
import { User, Calendar, MapPin, Briefcase, GraduationCap, MessageSquare, Send, ArrowRight, Clock, ShieldCheck, Users, TreePine, Edit, Image as ImageIcon, Trash2, AlertTriangle, Phone, ChevronLeft, Stethoscope, Ruler, BookOpen, School, Book } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { updateDoc, deleteDoc } from 'firebase/firestore';

export default function IndividualDetails() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [individual, setIndividual] = useState<Individual | null>(null);
  const [hierarchyData, setHierarchyData] = useState<any>({ tribe: null, clan: null, branch: null, family: null });
  const [hierarchyNames, setHierarchyNames] = useState({ tribe: '', clan: '', branch: '', family: '' });
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  const calculateAge = (birth: string, death?: string) => {
    if (!birth) return null;
    const bDate = new Date(birth);
    const dDate = death ? new Date(death) : new Date();
    let age = dDate.getFullYear() - bDate.getFullYear();
    const m = dDate.getMonth() - bDate.getMonth();
    if (m < 0 || (m === 0 && dDate.getDate() < bDate.getDate())) {
      age--;
    }
    return age;
  };

  const getEducationIcon = (level?: EducationLevel) => {
    switch (level) {
      case 'طبيب': return <Stethoscope size={20} />;
      case 'مهندس': return <Ruler size={20} />;
      case 'جامعي': return <GraduationCap size={20} />;
      case 'معهد': return <BookOpen size={20} />;
      case 'ثانوي': return <School size={20} />;
      case 'إعدادي': return <Book size={20} />;
      case 'ابتدائي': return <Book size={20} />;
      default: return <GraduationCap size={20} />;
    }
  };

  const handleBack = () => {
    const zoomX = searchParams.get('zoom_x');
    const zoomY = searchParams.get('zoom_y');
    const zoomK = searchParams.get('zoom_k');
    const focusId = searchParams.get('focus_id');
    
    if (zoomX && zoomY && zoomK) {
      navigate(`/?zoom_x=${zoomX}&zoom_y=${zoomY}&zoom_k=${zoomK}&focus_id=${focusId || ''}`);
    } else {
      navigate(-1);
    }
  };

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

  const handleDelete = async () => {
    if (!id || !individual) return;
    try {
      if (isAdmin) {
        await deleteDoc(doc(db, 'individuals', id));
      } else {
        await updateDoc(doc(db, 'individuals', id), {
          status: 'delete_pending',
          updatedAt: serverTimestamp()
        });
      }

      const parentId = individual.fatherId || individual.motherId;
      if (parentId) {
        navigate(`/interactive?individualId=${parentId}`);
      } else if (individual.familyId) {
        navigate(`/interactive?familyId=${individual.familyId}`);
      } else {
        navigate('/interactive');
      }
    } catch (error) {
      console.error('Error deleting individual:', error);
      alert('حدث خطأ أثناء محاولة الحذف.');
    }
  };

  useEffect(() => {
    if (!id || !auth.currentUser) return;

    const fetchIndividual = async () => {
      try {
        const docRef = doc(db, 'individuals', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as Individual;
          setIndividual({ id: docSnap.id, ...data } as Individual);
          
          // Fetch hierarchy names
          const names = { tribe: '', clan: '', branch: '', family: '' };
          const hData: any = { tribe: null, clan: null, branch: null, family: null };
          if (data.tribeId) {
            try {
              const s = await getDoc(doc(db, 'tribes', data.tribeId));
              if (s.exists()) {
                names.tribe = s.data().name;
                hData.tribe = s.data();
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.GET, `tribes/${data.tribeId}`);
            }
          }
          if (data.clanId) {
            try {
              const s = await getDoc(doc(db, 'clans', data.clanId));
              if (s.exists()) {
                names.clan = s.data().name;
                hData.clan = s.data();
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.GET, `clans/${data.clanId}`);
            }
          }
          if (data.branchId) {
            try {
              const s = await getDoc(doc(db, 'branches', data.branchId));
              if (s.exists()) {
                names.branch = s.data().name;
                hData.branch = s.data();
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.GET, `branches/${data.branchId}`);
            }
          }
          if (data.familyId) {
            try {
              const s = await getDoc(doc(db, 'families', data.familyId));
              if (s.exists()) {
                names.family = s.data().name;
                hData.family = s.data();
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.GET, `families/${data.familyId}`);
            }
          }
          setHierarchyNames(names);
          setHierarchyData(hData);
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `individuals/${id}`);
      } finally {
        setLoading(false);
      }
    };

    const q = query(
      collection(db, 'comments'), 
      where('individualId', '==', id), 
      where('status', '==', 'approved'),
      orderBy('createdAt', 'desc')
    );
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setComments(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Comment)));
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'comments');
    });

    fetchIndividual();
    return unsubscribe;
  }, [id, auth.currentUser]);

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newComment.trim() || !auth.currentUser || !id) return;

    setIsSubmitting(true);
    try {
      const comment: Omit<Comment, 'id'> = {
        individualId: id,
        authorUid: auth.currentUser.uid,
        authorName: auth.currentUser.displayName || 'مستخدم مجهول',
        text: newComment,
        status: 'pending',
        createdAt: serverTimestamp(),
      };
      await addDoc(collection(db, 'comments'), comment);
      setNewComment('');
      // Using a more subtle way to notify or just clearing the input is better than alert()
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'comments');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getDesignationLabel = (d?: string) => {
    switch (d) {
      case 'tribe_head': return 'شيخ قبيلة';
      case 'clan_head': return 'شيخ عشيرة';
      case 'branch_head': return 'مسؤول فخذ';
      case 'family_head': return 'كبير عائلة';
      default: return '';
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-neutral-900"></div>
      </div>
    );
  }

  if (!individual) {
    return (
      <div className="text-center py-20 bg-white rounded-3xl border border-neutral-200">
        <p className="text-neutral-500">لم يتم العثور على الفرد المطلوب.</p>
        <button onClick={() => navigate('/')} className="mt-4 text-neutral-900 font-bold hover:underline">العودة للشجرة</button>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <div className="flex items-center justify-between">
        <button 
          onClick={() => window.history.back()}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 rounded-xl text-neutral-600 hover:bg-neutral-50 transition-all shadow-sm group"
        >
          <ArrowRight size={20} className="group-hover:translate-x-1 transition-transform" />
          <span className="font-bold">العودة للشجرة</span>
        </button>
        
        <div className="flex gap-2">
          {isAdmin && (
            <button 
              onClick={() => navigate(`/edit/${id}`)}
              className="flex items-center gap-2 px-4 py-2 bg-neutral-100 text-neutral-700 font-bold rounded-xl hover:bg-neutral-200 transition-all"
            >
              <Edit size={18} />
              <span>تعديل</span>
            </button>
          )}
          <button 
            onClick={() => setShowDeleteConfirm(true)}
            className="flex items-center gap-2 px-4 py-2 bg-red-50 text-red-600 font-bold rounded-xl hover:bg-red-100 transition-all"
          >
            <Trash2 size={18} />
            <span>{isAdmin ? 'حذف' : 'طلب حذف'}</span>
          </button>
        </div>
      </div>

      {/* Profile Header */}
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm relative overflow-hidden">
        <div className={`absolute top-0 right-0 w-48 h-48 opacity-5 ${individual.gender === 'male' ? 'bg-blue-500' : 'bg-pink-500'} rounded-bl-full`}></div>
        
        <div className="flex flex-col md:flex-row gap-10 items-start relative z-10">
          <div className={`w-40 h-40 rounded-3xl overflow-hidden border-4 border-white shadow-xl shrink-0 ${individual.gender === 'male' ? 'bg-blue-50 text-blue-600' : 'bg-pink-50 text-pink-600'}`}>
            {individual.photo || (individual.photos && individual.photos[0]) ? (
              <img 
                src={individual.photo || individual.photos?.[0]} 
                alt={individual.fullName}
                className="w-full h-full object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <User size={64} />
              </div>
            )}
          </div>
          
          <div className="flex-1 space-y-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 flex-wrap">
                  <h1 className="text-4xl font-black text-neutral-900 tracking-tight">
                    {individual.fullName}
                  </h1>
                  {individual.designation && individual.designation !== 'none' && (
                    <span className="px-3 py-1 bg-indigo-100 text-indigo-700 text-sm font-bold rounded-full">
                      {getDesignationLabel(individual.designation)}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-2 text-sm text-neutral-500 mt-3 font-medium flex-wrap">
                  <TreePine size={16} className="text-neutral-400" />
                  <Link to={`/hierarchy/tribe/${individual.tribeId}`} className="hover:text-neutral-900 hover:underline">{hierarchyNames.tribe}</Link>
                  {hierarchyNames.clan && (
                    <>
                      <ChevronLeft size={12} className="text-neutral-300" />
                      <Link to={`/hierarchy/clan/${individual.clanId}`} className="hover:text-neutral-900 hover:underline">{hierarchyNames.clan}</Link>
                    </>
                  )}
                  {hierarchyNames.branch && (
                    <>
                      <ChevronLeft size={12} className="text-neutral-300" />
                      <Link to={`/hierarchy/branch/${individual.branchId}`} className="hover:text-neutral-900 hover:underline">{hierarchyNames.branch}</Link>
                    </>
                  )}
                  {hierarchyNames.family && (
                    <>
                      <ChevronLeft size={12} className="text-neutral-300" />
                      <Link to={`/hierarchy/family/${individual.familyId}`} className="hover:text-neutral-900 hover:underline">{hierarchyNames.family}</Link>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <DetailItem 
                icon={<Calendar size={20} />} 
                label="تاريخ الميلاد" 
                value={individual.dateOfBirth || 'غير محدد'} 
              />
              <DetailItem 
                icon={<Clock size={20} />} 
                label="الحالة" 
                value={individual.dateOfDeath ? `متوفى (توفي عن عمر ${calculateAge(individual.dateOfBirth, individual.dateOfDeath)} عاماً)` : `حي (العمر ${calculateAge(individual.dateOfBirth)} عاماً)`} 
              />
              <DetailItem 
                icon={<Briefcase size={20} />} 
                label="المهنة" 
                value={individual.profession || 'غير محدد'} 
              />
              <DetailItem 
                icon={getEducationIcon(individual.educationLevel)} 
                label="المستوى التعليمي" 
                value={individual.educationLevel || 'غير محدد'} 
              />
            </div>
          </div>
        </div>
      </div>

      {/* Biography Section */}
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
        <div className="flex items-center gap-2 text-xl font-bold text-neutral-900">
          <BookOpen size={24} className="text-neutral-400" />
          <h3>لمحة عن حياته</h3>
        </div>
        <div className="prose prose-neutral max-w-none text-neutral-600 leading-relaxed">
          {individual.bio || individual.notes || 'لا توجد سيرة ذاتية متوفرة حالياً.'}
        </div>
      </div>

      {/* Contact Info (If applicable) */}
      {(individual.whatsapp || individual.phone) && (
        <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
          <div className="flex items-center gap-2 text-xl font-bold text-neutral-900">
            <Phone size={24} className="text-neutral-400" />
            <h3>معلومات التواصل</h3>
          </div>
          <div className="flex flex-wrap gap-4">
            {individual.whatsapp && (
              <a 
                href={`https://wa.me/${individual.whatsapp.replace(/\D/g, '')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 px-6 py-3 bg-green-50 text-green-600 font-bold rounded-2xl hover:bg-green-100 transition-all"
              >
                <Phone size={20} />
                <span>واتساب</span>
              </a>
            )}
            {individual.phone && (
              <a 
                href={`tel:${individual.phone}`}
                className="flex items-center gap-3 px-6 py-3 bg-blue-50 text-blue-600 font-bold rounded-2xl hover:bg-blue-100 transition-all"
              >
                <Phone size={20} />
                <span>اتصال هاتفي</span>
              </a>
            )}
          </div>
        </div>
      )}

      {/* Photos Gallery */}
      {individual.photos && individual.photos.length > 0 && (
        <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-6">
          <div className="flex items-center gap-2 text-xl font-bold text-neutral-900">
            <ImageIcon size={24} />
            <h3>معرض الصور</h3>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
            {individual.photos.map((photo, index) => (
              <motion.div
                key={index}
                whileHover={{ scale: 1.02 }}
                className="aspect-square rounded-2xl overflow-hidden border border-neutral-200 bg-neutral-50 cursor-pointer"
                onClick={() => window.open(photo, '_blank')}
              >
                <img
                  src={photo}
                  alt={`${individual.fullName} - ${index + 1}`}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* Relationships */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <RelationCard 
          label="الأب" 
          id={individual.fatherId} 
          hierarchyName={
            hierarchyNames.family || hierarchyNames.branch || hierarchyNames.clan || hierarchyNames.tribe
          }
          type={
            individual.familyId ? 'family' :
            individual.branchId ? 'branch' :
            individual.clanId ? 'clan' :
            individual.tribeId ? 'tribe' : undefined
          }
          hierarchyId={
            individual.familyId || individual.branchId || individual.clanId || individual.tribeId
          }
        />
        <RelationCard label="الأم" id={individual.motherId} />
        <RelationCard label="الزوج / الزوجة" id={individual.spouseId} />
      </div>

      {/* Hierarchical Breadcrumbs */}
      <div className="bg-neutral-900 p-8 rounded-3xl text-white space-y-6 overflow-hidden relative">
        <div className="absolute top-0 left-0 w-full h-full opacity-10 pointer-events-none">
          <div className="absolute top-10 left-10 w-32 h-32 border-2 border-white rounded-full"></div>
          <div className="absolute bottom-10 right-10 w-48 h-48 border-2 border-white rounded-full"></div>
        </div>
        
        <h3 className="text-xl font-bold flex items-center gap-2 relative z-10">
          <Users size={24} className="text-neutral-400" />
          <span>النسب التصاعدي</span>
        </h3>
        
        <div className="flex flex-wrap items-center gap-3 relative z-10">
          <BreadcrumbItem label="القبيلة" name={hierarchyNames.tribe} lineage={hierarchyData.tribe?.lineage} link={`/hierarchy/tribe/${individual.tribeId}`} />
          <ChevronLeft size={16} className="text-neutral-600" />
          <BreadcrumbItem label="العشيرة" name={hierarchyNames.clan} lineage={hierarchyData.clan?.lineage} link={`/hierarchy/clan/${individual.clanId}`} />
          <ChevronLeft size={16} className="text-neutral-600" />
          <BreadcrumbItem label="الفخذ" name={hierarchyNames.branch} lineage={hierarchyData.branch?.lineage} link={`/hierarchy/branch/${individual.branchId}`} />
          <ChevronLeft size={16} className="text-neutral-600" />
          <BreadcrumbItem label="العائلة" name={hierarchyNames.family} lineage={hierarchyData.family?.lineage} link={`/hierarchy/family/${individual.familyId}`} />
          <ChevronLeft size={16} className="text-neutral-600" />
          <div className="px-4 py-2 bg-white/10 rounded-xl border border-white/20">
            <span className="text-white font-bold">{individual.fullName}</span>
          </div>
        </div>
      </div>

      {/* Comments Section */}
      <div className="bg-white p-8 rounded-3xl border border-neutral-200 shadow-sm space-y-8">
        <div className="flex items-center gap-2 text-xl font-bold text-neutral-900">
          <MessageSquare size={24} />
          <h3>التعليقات والملاحظات</h3>
        </div>

        {/* Comment Form */}
        <form onSubmit={handleAddComment} className="relative">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="أضف تعليقاً أو معلومة عن هذا الفرد..."
            className="w-full px-6 py-4 bg-neutral-50 border border-neutral-200 rounded-2xl focus:ring-2 focus:ring-neutral-900 outline-none transition-all resize-none"
            rows={3}
          />
          <button
            type="submit"
            disabled={isSubmitting || !newComment.trim()}
            className="absolute left-4 bottom-4 p-2 bg-neutral-900 text-white rounded-xl hover:bg-neutral-800 disabled:opacity-50 transition-all shadow-lg shadow-neutral-200"
          >
            {isSubmitting ? <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div> : <Send size={20} />}
          </button>
        </form>

        <div className="space-y-6">
          {comments.length === 0 ? (
            <div className="text-center py-10 text-neutral-400">
              <p>لا توجد تعليقات معتمدة بعد.</p>
            </div>
          ) : (
            comments.map((comment) => (
              <motion.div 
                key={comment.id}
                initial={{ opacity: 0, x: 10 }}
                animate={{ opacity: 1, x: 0 }}
                className="flex gap-4"
              >
                <div className="w-10 h-10 bg-neutral-100 rounded-full flex items-center justify-center shrink-0 text-neutral-500">
                  <User size={20} />
                </div>
                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-neutral-900">{comment.authorName}</span>
                    <span className="text-xs text-neutral-400">{comment.createdAt?.toDate().toLocaleDateString('ar-EG')}</span>
                  </div>
                  <p className="text-neutral-600 bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
                    {comment.text}
                  </p>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </div>

      {/* Delete confirmation modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full shadow-2xl border border-red-100">
            <div className="flex items-center gap-4 mb-6">
              <div className="w-12 h-12 bg-red-100 rounded-2xl flex items-center justify-center shrink-0">
                <AlertTriangle size={24} className="text-red-600" />
              </div>
              <div>
                <h3 className="text-xl font-black text-neutral-900">
                  {isAdmin ? 'تأكيد الحذف' : 'تأكيد طلب الحذف'}
                </h3>
                <p className="text-sm text-neutral-500">
                  {isAdmin ? 'هذا الإجراء لا يمكن التراجع عنه' : 'سيتم إرسال طلبك للمسؤول'}
                </p>
              </div>
            </div>
            <p className="text-neutral-700 mb-8 text-base leading-relaxed">
              {isAdmin
                ? `هل أنت متأكد من حذف "${individual.fullName}"؟ سيتم إخفاء هذا السجل نهائياً.`
                : `هل تريد إرسال طلب حذف "${individual.fullName}"؟ سيقوم المسؤول بمراجعة طلبك.`
              }
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDeleteConfirm(false)}
                className="flex-1 px-6 py-3 bg-neutral-100 text-neutral-900 rounded-xl font-bold hover:bg-neutral-200 transition-all"
              >
                إلغاء
              </button>
              <button
                onClick={() => { setShowDeleteConfirm(false); handleDelete(); }}
                className="flex-1 px-6 py-3 bg-red-600 text-white rounded-xl font-bold hover:bg-red-700 shadow-lg shadow-red-200 transition-all"
              >
                {isAdmin ? 'حذف' : 'إرسال الطلب'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DetailItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-4 bg-neutral-50 p-4 rounded-2xl border border-neutral-100">
      <div className="w-10 h-10 rounded-xl bg-white flex items-center justify-center text-neutral-400 shadow-sm">
        {icon}
      </div>
      <div>
        <p className="text-xs text-neutral-400 font-bold">{label}</p>
        <p className="text-sm font-bold text-neutral-900">{value}</p>
      </div>
    </div>
  );
}

function BreadcrumbItem({ label, name, link, lineage }: { label: string; name: string; link: string; lineage?: string[] }) {
  return (
    <Link 
      to={link}
      className="group px-4 py-2 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 hover:border-white/30 transition-all flex flex-col"
    >
      <p className="text-[10px] text-neutral-500 font-bold uppercase tracking-wider">{label}</p>
      <p className="text-sm font-bold text-white group-hover:text-neutral-200">{name || 'غير محدد'}</p>
      {lineage && lineage.length > 0 && (
        <p className="text-[9px] text-neutral-500 mt-0.5">{lineage.join(' ← ')}</p>
      )}
    </Link>
  );
}

function RelationCard({ label, id, hierarchyName, type, hierarchyId }: { label: string; id?: string; hierarchyName?: string; type?: string; hierarchyId?: string }) {
  const [name, setName] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!id) return;
    const fetchName = async () => {
      const docSnap = await getDoc(doc(db, 'individuals', id));
      if (docSnap.exists()) {
        setName(docSnap.data().fullName);
      }
    };
    fetchName();
  }, [id]);

  return (
    <div className="bg-white p-6 rounded-3xl border border-neutral-200 shadow-sm space-y-2">
      <p className="text-xs text-neutral-400">{label}</p>
      {id ? (
        <button 
          onClick={() => navigate(`/individual/${id}`)}
          className="flex items-center justify-between w-full group"
        >
          <span className="font-bold text-neutral-900 group-hover:text-neutral-600 transition-colors">{name || 'جاري التحميل...'}</span>
          <ArrowRight size={16} className="text-neutral-300 group-hover:translate-x-1 transition-transform" />
        </button>
      ) : hierarchyName && type && hierarchyId ? (
        <Link 
          to={`/hierarchy/${type}/${hierarchyId}`}
          className="flex items-center justify-between w-full group"
        >
          <div className="flex items-center gap-2">
            <span className="font-bold text-neutral-900 group-hover:text-neutral-600 transition-colors">{hierarchyName}</span>
            <span className="text-[10px] bg-neutral-100 px-2 py-0.5 rounded-full text-neutral-500">من الهيكل</span>
          </div>
          <ArrowRight size={16} className="text-neutral-300 group-hover:translate-x-1 transition-transform" />
        </Link>
      ) : hierarchyName ? (
        <div className="flex items-center gap-2">
          <span className="font-bold text-neutral-900">{hierarchyName}</span>
          <span className="text-[10px] bg-neutral-100 px-2 py-0.5 rounded-full text-neutral-500">من الهيكل</span>
        </div>
      ) : (
        <p className="text-neutral-300 italic">غير محدد</p>
      )}
    </div>
  );
}
