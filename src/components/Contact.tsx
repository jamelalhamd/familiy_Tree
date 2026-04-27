import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Send, CheckCircle, MessageSquare, Mail, User, Tag, AlertCircle } from 'lucide-react';
import { db, auth, collection, addDoc, serverTimestamp } from '../firebase';

type MessageType = 'suggestion' | 'question' | 'bug' | 'other';

const TYPE_LABELS: Record<MessageType, string> = {
  suggestion: 'اقتراح',
  question:   'استفسار',
  bug:        'تبليغ عن خطأ',
  other:      'أخرى',
};

const ADMIN_EMAIL = 'j_hamad83@hotmail.com';

export default function Contact() {
  const user = auth.currentUser;

  const [name,    setName]    = useState(user?.displayName || '');
  const [email,   setEmail]   = useState(user?.email       || '');
  const [type,    setType]    = useState<MessageType>('suggestion');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent,    setSent]    = useState(false);
  const [error,   setError]   = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) return;
    setSending(true);
    setError('');

    try {
      // 1 — Open the user's mail client (always runs, regardless of Firestore)
      const fullSubject = `[شجرة العائلة – ${TYPE_LABELS[type]}] ${subject || ''}`.trim();
      const body = `من: ${name}\nالبريد: ${email}\nالنوع: ${TYPE_LABELS[type]}\n\n${message}`;
      window.open(
        `mailto:${ADMIN_EMAIL}?subject=${encodeURIComponent(fullSubject)}&body=${encodeURIComponent(body)}`,
        '_blank'
      );

      // 2 — Persist to Firestore (best-effort, does not block success state)
      addDoc(collection(db, 'messages'), {
        uid:         user?.uid ?? null,
        senderName:  name,
        senderEmail: email,
        type,
        subject:     subject || TYPE_LABELS[type],
        message,
        sentAt:      serverTimestamp(),
        status:      'unread',
        toEmail:     ADMIN_EMAIL,
      }).catch(err => console.warn('Firestore save failed (non-critical):', err));

      setSent(true);
    } catch (err) {
      console.error(err);
      setError('حدث خطأ أثناء الإرسال. يرجى المحاولة مجدداً.');
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setSubject(''); setMessage(''); setType('suggestion'); setSent(false); setError('');
  };

  return (
    <div className="min-h-[80vh] flex items-start justify-center py-8" dir="rtl">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* ── Info panel ──────────────────────────────────────────── */}
        <div className="lg:col-span-2 rounded-3xl overflow-hidden flex flex-col"
             style={{ background: 'var(--heritage-sidebar)', border: '1px solid var(--heritage-gold-deep)', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)' }}>

          {/* Top gold bar */}
          <div style={{ height: 4, background: 'var(--heritage-gold)' }} />

          <div className="p-8 flex flex-col gap-6 flex-1">
            {/* Logo mark */}
            <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl font-black"
                 style={{ background: 'var(--heritage-gold)', color: 'var(--heritage-dark)', fontFamily: 'Amiri,serif' }}>
              ش
            </div>

            <div>
              <h2 className="text-2xl font-black mb-2" style={{ color: 'var(--heritage-gold-light)', fontFamily: 'Amiri,serif' }}>
                تواصل معنا
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: 'var(--heritage-muted)' }}>
                نرحب بكل اقتراحاتكم وملاحظاتكم. سيتم الرد على رسالتك في أقرب وقت ممكن.
              </p>
            </div>

            {/* Divider */}
            <div style={{ height: 1, background: 'linear-gradient(to left, transparent, var(--heritage-gold-deep), transparent)' }} />

            {/* Contact details */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                     style={{ background: 'rgba(184,134,11,0.15)', color: 'var(--heritage-gold)' }}>
                  <Mail size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: 'var(--heritage-muted)' }}>البريد الإلكتروني</p>
                  <a href={`mailto:${ADMIN_EMAIL}`}
                     className="text-sm font-bold transition-opacity hover:opacity-80"
                     style={{ color: 'var(--heritage-gold-light)' }}>
                    {ADMIN_EMAIL}
                  </a>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0"
                     style={{ background: 'rgba(184,134,11,0.15)', color: 'var(--heritage-gold)' }}>
                  <MessageSquare size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: 'var(--heritage-muted)' }}>أنواع الرسائل المقبولة</p>
                  <p className="text-sm" style={{ color: 'var(--heritage-gold-light)' }}>
                    اقتراحات · استفسارات · تبليغ عن أخطاء
                  </p>
                </div>
              </div>
            </div>

            {/* Bottom decorative dots */}
            <div className="mt-auto flex gap-2 opacity-30">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="w-2 h-2 rounded-full" style={{ background: 'var(--heritage-gold)' }} />
              ))}
            </div>
          </div>
        </div>

        {/* ── Form panel ──────────────────────────────────────────── */}
        <div className="lg:col-span-3 rounded-3xl p-8 relative overflow-hidden"
             style={{ background: '#ffffff', boxShadow: '0 25px 50px -12px rgba(0,0,0,0.12)', border: '1px solid #f0f0f0' }}>

          {/* Corner accent */}
          <div className="absolute top-0 right-0 w-32 h-32 opacity-5 pointer-events-none"
               style={{ background: 'radial-gradient(circle at top right, #b8860b, transparent)' }} />

          <AnimatePresence mode="wait">
            {sent ? (
              /* ── Success state ── */
              <motion.div
                key="success"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center text-center h-full py-16 gap-6"
              >
                <div className="w-20 h-20 rounded-full flex items-center justify-center"
                     style={{ background: '#ecfdf5', boxShadow: '0 0 0 8px #d1fae5' }}>
                  <CheckCircle size={40} className="text-emerald-500" />
                </div>
                <div>
                  <h3 className="text-2xl font-black text-[#171717] mb-2" style={{ fontFamily: 'Amiri,serif' }}>
                    تم الإرسال بنجاح!
                  </h3>
                  <p className="text-[#737373] text-sm leading-relaxed">
                    شكراً لك. تم حفظ رسالتك وستصل إلى البريد الإلكتروني للمسؤول.
                    <br />إذا لم يفتح برنامج البريد تلقائياً يمكنك إرسالها يدوياً على
                    <br />
                    <a href={`mailto:${ADMIN_EMAIL}`} className="font-bold text-[#b8860b] hover:underline">
                      {ADMIN_EMAIL}
                    </a>
                  </p>
                </div>
                <button onClick={reset}
                        className="px-8 py-3 rounded-2xl font-black text-white transition-all hover:opacity-90 active:scale-95"
                        style={{ background: 'var(--heritage-gold)' }}>
                  إرسال رسالة أخرى
                </button>
              </motion.div>
            ) : (
              /* ── Form ── */
              <motion.form
                key="form"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onSubmit={handleSubmit}
                className="flex flex-col gap-5"
              >
                <div>
                  <h2 className="text-2xl font-black text-[#171717] mb-1" style={{ fontFamily: 'Amiri,serif' }}>
                    أرسل رسالتك
                  </h2>
                  <p className="text-sm text-[#737373]">جميع الحقول المعلمة بـ <span className="text-red-500">*</span> مطلوبة</p>
                </div>

                {/* Name + Email row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-black text-[#525252] flex items-center gap-1">
                      <User size={12} /> الاسم <span className="text-red-500">*</span>
                    </span>
                    <input
                      required
                      value={name}
                      onChange={e => setName(e.target.value)}
                      placeholder="اسمك الكامل"
                      className="px-4 py-2.5 rounded-xl border text-sm font-medium outline-none transition-all focus:ring-2"
                      style={{ borderColor: '#e5e5e5', background: '#fafafa' }}
                      onFocus={e => e.currentTarget.style.borderColor = '#b8860b'}
                      onBlur={e  => e.currentTarget.style.borderColor = '#e5e5e5'}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-black text-[#525252] flex items-center gap-1">
                      <Mail size={12} /> بريدك الإلكتروني <span className="text-red-500">*</span>
                    </span>
                    <input
                      required type="email"
                      value={email}
                      onChange={e => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="px-4 py-2.5 rounded-xl border text-sm font-medium outline-none transition-all"
                      style={{ borderColor: '#e5e5e5', background: '#fafafa', direction: 'ltr', textAlign: 'right' }}
                      onFocus={e => e.currentTarget.style.borderColor = '#b8860b'}
                      onBlur={e  => e.currentTarget.style.borderColor = '#e5e5e5'}
                    />
                  </label>
                </div>

                {/* Message type */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black text-[#525252] flex items-center gap-1">
                    <Tag size={12} /> نوع الرسالة <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(TYPE_LABELS) as MessageType[]).map(t => (
                      <button
                        key={t} type="button"
                        onClick={() => setType(t)}
                        className="py-2 px-3 rounded-xl text-sm font-bold border transition-all"
                        style={{
                          borderColor:     type === t ? '#b8860b' : '#e5e5e5',
                          background:      type === t ? '#fdf6e3' : '#fafafa',
                          color:           type === t ? '#432818' : '#737373',
                          boxShadow:       type === t ? '0 0 0 2px rgba(184,134,11,0.3)' : 'none',
                        }}
                      >
                        {TYPE_LABELS[t]}
                      </button>
                    ))}
                  </div>
                </label>

                {/* Subject */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black text-[#525252]">الموضوع</span>
                  <input
                    value={subject}
                    onChange={e => setSubject(e.target.value)}
                    placeholder="موضوع رسالتك (اختياري)"
                    className="px-4 py-2.5 rounded-xl border text-sm font-medium outline-none transition-all"
                    style={{ borderColor: '#e5e5e5', background: '#fafafa' }}
                    onFocus={e => e.currentTarget.style.borderColor = '#b8860b'}
                    onBlur={e  => e.currentTarget.style.borderColor = '#e5e5e5'}
                  />
                </label>

                {/* Message */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black text-[#525252] flex items-center gap-1">
                    <MessageSquare size={12} /> الرسالة <span className="text-red-500">*</span>
                  </span>
                  <textarea
                    required
                    rows={5}
                    value={message}
                    onChange={e => setMessage(e.target.value)}
                    placeholder="اكتب رسالتك أو اقتراحك هنا..."
                    className="px-4 py-3 rounded-xl border text-sm font-medium outline-none transition-all resize-none"
                    style={{ borderColor: '#e5e5e5', background: '#fafafa' }}
                    onFocus={e => e.currentTarget.style.borderColor = '#b8860b'}
                    onBlur={e  => e.currentTarget.style.borderColor = '#e5e5e5'}
                  />
                  <span className="text-xs text-[#a3a3a3] text-left">{message.length} حرف</span>
                </label>

                {/* Error */}
                {error && (
                  <div className="flex items-center gap-2 p-3 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm font-medium">
                    <AlertCircle size={16} className="flex-shrink-0" /> {error}
                  </div>
                )}

                {/* Submit */}
                <button
                  type="submit"
                  disabled={sending || !message.trim()}
                  className="flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-white transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{ background: sending ? '#9a720a' : 'var(--heritage-gold)', boxShadow: '0 8px 24px rgba(184,134,11,0.35)' }}
                >
                  {sending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      جاري الإرسال...
                    </>
                  ) : (
                    <>
                      <Send size={17} />
                      إرسال الرسالة
                    </>
                  )}
                </button>

                <p className="text-center text-xs text-[#a3a3a3]">
                  ستُحفظ رسالتك وسيتم إرسالها إلى
                  <span className="font-bold text-[#b8860b] mx-1">{ADMIN_EMAIL}</span>
                </p>
              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
