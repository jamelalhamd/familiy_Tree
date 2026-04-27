import React, { useState } from 'react';
import { auth, signInWithPopup, googleProvider, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile, db, doc, setDoc, serverTimestamp } from '../firebase';
import { LogIn, UserPlus, Mail, Lock, User, AlertCircle, ArrowRight, Github } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { UserProfile } from '../types';

type AuthMode = 'login' | 'signup' | 'forgot-password';

export default function Auth() {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setError(null);
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError('فشل الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت الخاص بك أو التأكد من عدم وجود إضافات في المتصفح تمنع الاتصال (مثل AdBlock).');
      } else if (err.code === 'auth/popup-blocked') {
        setError('تم حظر النافذة المنبثقة. يرجى السماح بالنوافذ المنبثقة لهذا الموقع للمتابعة.');
      } else if (err.code === 'auth/popup-closed-by-user') {
        // User closed the popup, no need to show a scary error
        console.log('User closed the auth popup');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setLoading(true);

    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, email, password);
      } else if (mode === 'signup') {
        const userCredential = await createUserWithEmailAndPassword(auth, email, password);
        const user = userCredential.user;
        
        await updateProfile(user, { displayName });
        
        const newProfile: UserProfile = {
          uid: user.uid,
          email: user.email || '',
          displayName: displayName || '',
          role: user.email === 'alsalamkulturzentrum@gmail.com' ? 'global_admin' : 'user',
          createdAt: serverTimestamp(),
        };
        await setDoc(doc(db, 'users', user.uid), newProfile);
      } else if (mode === 'forgot-password') {
        await sendPasswordResetEmail(auth, email);
        setMessage('تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك الإلكتروني.');
      }
    } catch (err: any) {
      if (err.code === 'auth/network-request-failed') {
        setError('فشل الاتصال بالخادم. يرجى التحقق من اتصال الإنترنت الخاص بك أو التأكد من عدم وجود إضافات في المتصفح تمنع الاتصال (مثل AdBlock).');
      } else if (err.code === 'auth/operation-not-allowed') {
        setError('تسجيل الدخول بالبريد الإلكتروني غير مفعل حالياً. يرجى من مدير النظام تفعيله من لوحة تحكم Firebase (Authentication > Sign-in method > Email/Password).');
      } else {
        setError(err.message);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-neutral-50 p-4" dir="rtl">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white p-8 rounded-3xl shadow-sm border border-neutral-200"
      >
        <div className="w-16 h-16 bg-neutral-900 rounded-2xl flex items-center justify-center text-white font-bold text-3xl mx-auto mb-6">ش</div>
        
        <h1 className="text-3xl font-bold text-center mb-2 text-neutral-900">
          {mode === 'login' ? 'تسجيل الدخول' : mode === 'signup' ? 'إنشاء حساب' : 'استعادة كلمة المرور'}
        </h1>
        <p className="text-neutral-500 text-center mb-8">
          {mode === 'login' ? 'مرحباً بك مجدداً في نظام شجرة العائلة' : mode === 'signup' ? 'انضم إلينا لتوثيق تاريخ عائلتك' : 'أدخل بريدك الإلكتروني لاستعادة الوصول'}
        </p>

        {error && (
          <div className="bg-red-50 text-red-600 p-4 rounded-xl mb-6 flex items-center gap-3 text-sm">
            <AlertCircle size={18} />
            <p>{error}</p>
          </div>
        )}

        {message && (
          <div className="bg-green-50 text-green-600 p-4 rounded-xl mb-6 flex items-center gap-3 text-sm">
            <CheckCircle size={18} />
            <p>{message}</p>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'signup' && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-neutral-700 mr-1">الاسم الكامل</label>
              <div className="relative">
                <User className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                  placeholder="أدخل اسمك الكامل"
                />
              </div>
            </div>
          )}

          <div className="space-y-1">
            <label className="text-sm font-medium text-neutral-700 mr-1">البريد الإلكتروني</label>
            <div className="relative">
              <Mail className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full pr-10 pl-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                placeholder="example@mail.com"
              />
            </div>
          </div>

          {mode !== 'forgot-password' && (
            <div className="space-y-1">
              <label className="text-sm font-medium text-neutral-700 mr-1">كلمة المرور</label>
              <div className="relative">
                <Lock className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400" size={18} />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pr-10 pl-4 py-3 bg-neutral-50 border border-neutral-200 rounded-xl outline-none focus:ring-2 focus:ring-neutral-900 transition-all"
                  placeholder="••••••••"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-neutral-900 text-white py-3 rounded-xl font-bold hover:bg-neutral-800 transition-all shadow-lg shadow-neutral-200 disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {loading ? (
              <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            ) : (
              <>
                {mode === 'login' ? <LogIn size={20} /> : mode === 'signup' ? <UserPlus size={20} /> : <Mail size={20} />}
                <span>{mode === 'login' ? 'دخول' : mode === 'signup' ? 'إنشاء حساب' : 'إرسال رابط الاستعادة'}</span>
              </>
            )}
          </button>
        </form>

        {mode === 'login' && (
          <div className="mt-6 space-y-4">
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-neutral-200"></div>
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-2 bg-white text-neutral-500">أو عبر</span>
              </div>
            </div>

            <button
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-3 py-3 border border-neutral-200 rounded-xl hover:bg-neutral-50 transition-all font-medium"
            >
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-5 h-5" />
              <span>تسجيل الدخول باستخدام جوجل</span>
            </button>
          </div>
        )}

        <div className="mt-8 text-center space-y-2">
          {mode === 'login' ? (
            <>
              <p className="text-neutral-600 text-sm">
                ليس لديك حساب؟{' '}
                <button onClick={() => setMode('signup')} className="text-neutral-900 font-bold hover:underline">
                  إنشاء حساب جديد
                </button>
              </p>
              <button onClick={() => setMode('forgot-password')} className="text-neutral-500 text-xs hover:underline">
                نسيت كلمة المرور؟
              </button>
            </>
          ) : (
            <button onClick={() => setMode('login')} className="flex items-center gap-2 mx-auto text-neutral-900 font-bold hover:underline text-sm">
              <ArrowRight size={16} />
              <span>العودة لتسجيل الدخول</span>
            </button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

function CheckCircle({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  );
}
