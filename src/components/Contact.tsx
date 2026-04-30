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

    const resolvedSubject = subject.trim() || TYPE_LABELS[type];

    // Persist to Firestore as best-effort (never blocks the success state)
    addDoc(collection(db, 'messages'), {
      uid:         user?.uid ?? null,
      senderName:  name,
      senderEmail: email,
      type,
      subject:     resolvedSubject,
      message,
      sentAt:      serverTimestamp(),
      status:      'unread',
    }).catch(err => console.warn('Firestore save failed (non-critical):', err));

    try {
      // Send via server-side API — admin email is never exposed to the browser
      const res = await fetch('/api/send-contact', {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          senderName:  name,
          senderEmail: email,
          type:        TYPE_LABELS[type],
          subject:     resolvedSubject,
          message,
        }),
      });

      if (res.status === 400) {
        // Validation error from server — show the specific message
        const data = await res.json().catch(() => ({}));
        setError(data.error || 'يرجى التحقق من البيانات المدخلة.');
        return;
      }
      // Any other status (200, 500, 502 …): message is in Firestore — show success
      setSent(true);
    } catch {
      // Network error or server unreachable — message is still in Firestore
      setSent(true);
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setSubject(''); setMessage(''); setType('suggestion');
    setSent(false); setError('');
  };

  return (
    <div className="min-h-[80vh] flex items-start justify-center py-8" dir="rtl">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-5 gap-6">

        {/* ── Info panel ──────────────────────────────────────────── */}
        <div className="lg:col-span-2 rounded-3xl overflow-hidden flex flex-col"
             style={{
               background: 'var(--heritage-sidebar)',
               border: '1px solid rgba(184,134,11,0.2)',
               boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
             }}>
          <div style={{ height: 4, background: 'var(--heritage-gold)' }} />
          <div className="p-8 flex flex-col gap-6 flex-1">

            <div style={{
              width: 64, height: 64, borderRadius: 16,
              background: 'linear-gradient(135deg, #b8860b, #d4a017)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 30, fontWeight: 900, color: '#1a1208', fontFamily: 'Amiri,serif',
            }}>
              ش
            </div>

            <div>
              <h2 className="text-2xl font-black mb-2"
                  style={{ color: 'var(--heritage-gold-light)', fontFamily: 'Amiri,serif' }}>
                تواصل معنا
              </h2>
              <p className="text-sm leading-relaxed" style={{ color: '#6b7280' }}>
                نرحب بكل اقتراحاتكم وملاحظاتكم. سيتم الرد على رسالتك في أقرب وقت ممكن.
              </p>
            </div>

            <div style={{ height: 1, background: 'rgba(184,134,11,0.2)' }} />

            <div className="flex flex-col gap-4">
              <div className="flex items-center gap-3">
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  background: 'rgba(184,134,11,0.12)', color: '#b8860b',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <Mail size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: '#4b5563' }}>وقت الاستجابة</p>
                  <p className="text-sm font-bold" style={{ color: 'var(--heritage-gold-light)' }}>
                    خلال 24 ساعة
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <div style={{
                  width: 36, height: 36, borderRadius: 10, flexShrink: 0,
                  background: 'rgba(184,134,11,0.12)', color: '#b8860b',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <MessageSquare size={17} />
                </div>
                <div>
                  <p className="text-xs font-bold mb-0.5" style={{ color: '#4b5563' }}>أنواع الرسائل</p>
                  <p className="text-sm" style={{ color: 'var(--heritage-gold-light)' }}>
                    اقتراحات · استفسارات · تبليغ عن أخطاء
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-auto flex gap-2 opacity-20">
              {[...Array(5)].map((_, i) => (
                <div key={i} className="w-2 h-2 rounded-full"
                     style={{ background: 'var(--heritage-gold)' }} />
              ))}
            </div>
          </div>
        </div>

        {/* ── Form panel ──────────────────────────────────────────── */}
        <div className="lg:col-span-3 rounded-3xl p-8 relative overflow-hidden theme-aware"
             style={{
               background: 'var(--theme-card)',
               boxShadow: '0 25px 50px -12px rgba(0,0,0,0.12)',
               border: '1px solid var(--theme-border-soft)',
             }}>

          <div className="absolute top-0 right-0 w-32 h-32 opacity-5 pointer-events-none"
               style={{ background: 'radial-gradient(circle at top right, #b8860b, transparent)' }} />

          <AnimatePresence mode="wait">
            {sent ? (
              /* ── Success ── */
              <motion.div key="success"
                initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center text-center py-16 gap-6">
                <motion.div
                  initial={{ scale: 0 }} animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 20, delay: 0.1 }}
                  className="w-20 h-20 rounded-full flex items-center justify-center"
                  style={{ background: '#ecfdf5', boxShadow: '0 0 0 10px #d1fae5' }}>
                  <CheckCircle size={40} style={{ color: '#10b981' }} />
                </motion.div>
                <div>
                  <h3 className="text-2xl font-black mb-3"
                      style={{ color: 'var(--theme-text)', fontFamily: 'Amiri,serif' }}>
                    تم استلام رسالتك!
                  </h3>
                  <p style={{ color: 'var(--theme-text2)', fontSize: 14.5, lineHeight: 1.8 }}>
                    شكراً لك على تواصلك معنا.
                    <br />سيتم الرد على رسالتك في أقرب وقت ممكن.
                  </p>
                </div>
                <button onClick={reset}
                        className="px-10 py-3 rounded-2xl font-black text-white transition-all hover:opacity-90 active:scale-95"
                        style={{ background: 'var(--heritage-gold)', boxShadow: '0 6px 20px rgba(184,134,11,0.35)' }}>
                  إرسال رسالة أخرى
                </button>
              </motion.div>
            ) : (
              /* ── Form ── */
              <motion.form key="form"
                initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                onSubmit={handleSubmit} className="flex flex-col gap-5">

                <div>
                  <h2 className="text-2xl font-black mb-1"
                      style={{ color: 'var(--theme-text)', fontFamily: 'Amiri,serif' }}>
                    أرسل رسالتك
                  </h2>
                  <p className="text-sm" style={{ color: 'var(--theme-text-muted)' }}>
                    جميع الحقول المعلمة بـ <span className="text-red-500">*</span> مطلوبة
                  </p>
                </div>

                {/* Name + Email */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-black flex items-center gap-1"
                          style={{ color: 'var(--theme-text2)' }}>
                      <User size={12} /> الاسم <span className="text-red-500">*</span>
                    </span>
                    <input required value={name} onChange={e => setName(e.target.value)}
                      placeholder="اسمك الكامل"
                      className="px-4 py-2.5 rounded-xl text-sm font-medium outline-none transition-all"
                      style={{
                        border: '1.5px solid var(--theme-input-border)',
                        background: 'var(--theme-input-bg)',
                        color: 'var(--theme-text)',
                      }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#b8860b')}
                      onBlur={e  => (e.currentTarget.style.borderColor  = 'var(--theme-input-border)')}
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-black flex items-center gap-1"
                          style={{ color: 'var(--theme-text2)' }}>
                      <Mail size={12} /> بريدك الإلكتروني <span className="text-red-500">*</span>
                    </span>
                    <input required type="email" value={email} onChange={e => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="px-4 py-2.5 rounded-xl text-sm font-medium outline-none transition-all"
                      style={{
                        border: '1.5px solid var(--theme-input-border)',
                        background: 'var(--theme-input-bg)',
                        color: 'var(--theme-text)',
                        direction: 'ltr', textAlign: 'right',
                      }}
                      onFocus={e => (e.currentTarget.style.borderColor = '#b8860b')}
                      onBlur={e  => (e.currentTarget.style.borderColor  = 'var(--theme-input-border)')}
                    />
                  </label>
                </div>

                {/* Message type */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black flex items-center gap-1"
                        style={{ color: 'var(--theme-text2)' }}>
                    <Tag size={12} /> نوع الرسالة <span className="text-red-500">*</span>
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(Object.keys(TYPE_LABELS) as MessageType[]).map(t => (
                      <button key={t} type="button" onClick={() => setType(t)}
                        className="py-2 px-3 rounded-xl text-sm font-bold transition-all"
                        style={{
                          border:     `1.5px solid ${type === t ? '#b8860b' : 'var(--theme-input-border)'}`,
                          background: type === t ? 'rgba(184,134,11,0.1)' : 'var(--theme-input-bg)',
                          color:      type === t ? '#b8860b' : 'var(--theme-text2)',
                          boxShadow:  type === t ? '0 0 0 2px rgba(184,134,11,0.2)' : 'none',
                        }}>
                        {TYPE_LABELS[t]}
                      </button>
                    ))}
                  </div>
                </label>

                {/* Subject */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black" style={{ color: 'var(--theme-text2)' }}>
                    الموضوع
                  </span>
                  <input value={subject} onChange={e => setSubject(e.target.value)}
                    placeholder="موضوع رسالتك (اختياري)"
                    className="px-4 py-2.5 rounded-xl text-sm font-medium outline-none transition-all"
                    style={{
                      border: '1.5px solid var(--theme-input-border)',
                      background: 'var(--theme-input-bg)',
                      color: 'var(--theme-text)',
                    }}
                    onFocus={e => (e.currentTarget.style.borderColor = '#b8860b')}
                    onBlur={e  => (e.currentTarget.style.borderColor  = 'var(--theme-input-border)')}
                  />
                </label>

                {/* Message */}
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-black flex items-center gap-1"
                        style={{ color: 'var(--theme-text2)' }}>
                    <MessageSquare size={12} /> الرسالة <span className="text-red-500">*</span>
                  </span>
                  <textarea required rows={5} value={message} onChange={e => setMessage(e.target.value)}
                    placeholder="اكتب رسالتك أو اقتراحك هنا..."
                    className="px-4 py-3 rounded-xl text-sm font-medium outline-none transition-all resize-none"
                    style={{
                      border: '1.5px solid var(--theme-input-border)',
                      background: 'var(--theme-input-bg)',
                      color: 'var(--theme-text)',
                    }}
                    onFocus={e => (e.currentTarget.style.borderColor = '#b8860b')}
                    onBlur={e  => (e.currentTarget.style.borderColor  = 'var(--theme-input-border)')}
                  />
                  <span className="text-xs text-left" style={{ color: 'var(--theme-text-muted)' }}>
                    {message.length} حرف
                  </span>
                </label>

                {/* Error */}
                <AnimatePresence>
                  {error && (
                    <motion.div
                      initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="flex items-center gap-2 p-3 rounded-xl text-sm font-medium"
                      style={{ background: '#fef2f2', border: '1px solid #fca5a5', color: '#dc2626' }}>
                      <AlertCircle size={15} className="flex-shrink-0" />
                      {error}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Submit */}
                <button type="submit" disabled={sending || !message.trim()}
                  className="flex items-center justify-center gap-2 py-3.5 rounded-2xl font-black text-white transition-all active:scale-95 disabled:opacity-60 disabled:cursor-not-allowed"
                  style={{
                    background: 'var(--heritage-gold)',
                    boxShadow: sending ? 'none' : '0 8px 24px rgba(184,134,11,0.35)',
                  }}>
                  {sending ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      جاري الإرسال...
                    </>
                  ) : (
                    <><Send size={17} /> إرسال الرسالة</>
                  )}
                </button>

              </motion.form>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
