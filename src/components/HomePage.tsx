import React, { useState, useEffect, useCallback } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc, query, orderBy, serverTimestamp } from '../firebase';
import { db, auth, onAuthStateChanged } from '../firebase';
import { UserProfile } from '../types';
import { Plus, Edit2, Trash2, X, Save, Pin, Bell, BookOpen, Newspaper, Settings, Star, AlertCircle, CheckCircle, Loader, RotateCcw } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

// ── Types ────────────────────────────────────────────────────────────────────

interface SiteNews {
  id: string;
  title: string;
  content: string;
  excerpt?: string;
  imageUrl?: string;
  category?: string;
  isPinned?: boolean;
  createdAt: any;
}

interface SiteHadith {
  id: string;
  text: string;
  source: string;
  narrator?: string;
  grade?: string;
  notes?: string;
  createdAt: any;
}

interface TickerItem {
  id: string;
  text: string;
  priority?: number;
  active: boolean;
  createdAt: any;
}

type AdminTab = 'news' | 'hadiths' | 'ticker';

const CATEGORIES = ['عام', 'إعلان', 'مناسبة', 'نشاط', 'تهنئة', 'عزاء'] as const;
const GRADES = ['صحيح', 'حسن', 'ضعيف', 'موضوع', 'حسن لغيره'] as const;

// ── Ticker ───────────────────────────────────────────────────────────────────

function NewsTicker({ items }: { items: TickerItem[] }) {
  const active = items.filter(i => i.active).sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0));
  if (!active.length) return null;
  const doubled = [...active, ...active]; // duplicate for seamless loop

  return (
    <div dir="rtl" style={{
      background: 'linear-gradient(90deg, #1a2332 0%, #0f172a 50%, #1a2332 100%)',
      borderBottom: '1px solid rgba(184,134,11,0.3)',
      overflow: 'hidden', height: 44, display: 'flex', alignItems: 'center', position: 'relative',
    }}>
      <style>{`
        @keyframes ticker-scroll {
          0%   { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        .ticker-track { animation: ticker-scroll ${Math.max(18, active.length * 8)}s linear infinite; }
        .ticker-track:hover { animation-play-state: paused; }
      `}</style>

      {/* Label */}
      <div style={{
        flexShrink: 0, height: '100%', display: 'flex', alignItems: 'center',
        padding: '0 18px', background: '#b8860b', color: '#fff',
        fontFamily: 'Amiri, serif', fontWeight: 900, fontSize: 14, gap: 6,
        zIndex: 2, position: 'relative',
        clipPath: 'polygon(0 0, calc(100% - 12px) 0, 100% 50%, calc(100% - 12px) 100%, 0 100%)',
      }}>
        <Bell size={13} />
        أخبار عاجلة
      </div>

      {/* Scrolling content */}
      <div style={{ flex: 1, overflow: 'hidden', height: '100%', display: 'flex', alignItems: 'center' }}>
        <div className="ticker-track" style={{ display: 'inline-flex', gap: 0, whiteSpace: 'nowrap' }}>
          {doubled.map((item, i) => (
            <span key={i} style={{ display: 'inline-flex', alignItems: 'center', gap: 12, padding: '0 32px', color: '#e2c97e', fontSize: 13.5, fontFamily: 'Amiri, serif' }}>
              <span style={{ color: '#b8860b', fontSize: 8 }}>◆</span>
              {item.text}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Islamic ornament ──────────────────────────────────────────────────────────

function IslamicDivider({ color = '#b8860b' }: { color?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '0 auto', width: '80%', maxWidth: 400, justifyContent: 'center' }}>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(to left, transparent, ${color}66)` }} />
      <svg width="32" height="18" viewBox="0 0 32 18">
        <polygon points="16,2 22,9 16,16 10,9" fill={color} opacity={0.7} />
        <circle cx="16" cy="9" r="3" fill="none" stroke={color} strokeWidth="1" opacity={0.5} />
        <polygon points="4,7 7,9 4,11 1,9" fill={color} opacity={0.45} />
        <polygon points="28,7 31,9 28,11 25,9" fill={color} opacity={0.45} />
      </svg>
      <div style={{ flex: 1, height: 1, background: `linear-gradient(to right, transparent, ${color}66)` }} />
    </div>
  );
}

// ── News Card ────────────────────────────────────────────────────────────────

function NewsCard({ item, isAdmin, onEdit, onDelete }: {
  item: SiteNews; isAdmin: boolean;
  onEdit: (item: SiteNews) => void; onDelete: (id: string) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const date = item.createdAt?.toDate?.() ? item.createdAt.toDate().toLocaleDateString('ar-SA', { year: 'numeric', month: 'long', day: 'numeric' }) : '';

  return (
    <motion.div layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
      className="relative rounded-3xl overflow-hidden"
      style={{ background: 'var(--theme-card)', border: '1px solid var(--theme-border-soft)', boxShadow: '0 4px 24px rgba(0,0,0,0.07)', display: 'flex', flexDirection: 'column' }}>

      {/* Image */}
      {item.imageUrl && (
        <div style={{ height: 180, overflow: 'hidden' }}>
          <img src={item.imageUrl} alt={item.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        </div>
      )}

      {/* Pin + Category */}
      <div style={{ display: 'flex', gap: 8, padding: '12px 16px 0', alignItems: 'center', flexWrap: 'wrap' }}>
        {item.isPinned && (
          <span style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10, fontWeight: 800, color: '#b8860b', background: '#fef9e7', border: '1px solid #f5d97e', borderRadius: 6, padding: '2px 8px' }}>
            <Pin size={9} /> مثبّت
          </span>
        )}
        {item.category && (
          <span style={{ fontSize: 10, fontWeight: 700, color: '#64748b', background: '#f1f5f9', borderRadius: 6, padding: '2px 8px' }}>{item.category}</span>
        )}
        <span style={{ fontSize: 10, color: '#94a3b8', marginRight: 'auto' }}>{date}</span>
      </div>

      {/* Content */}
      <div style={{ padding: '10px 16px 14px', flex: 1 }}>
        <h3 style={{ fontFamily: 'Amiri, serif', fontSize: 19, fontWeight: 900, color: 'var(--theme-text)', margin: '0 0 6px', lineHeight: 1.4, direction: 'rtl' }}>
          {item.title}
        </h3>
        <p style={{ fontSize: 13.5, color: 'var(--theme-text2)', lineHeight: 1.7, margin: 0, direction: 'rtl', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {item.excerpt || item.content}
        </p>
      </div>

      {/* Admin actions */}
      {isAdmin && (
        <div style={{ display: 'flex', gap: 6, padding: '8px 16px 12px', borderTop: '1px solid var(--theme-border-soft)' }}>
          <button onClick={() => onEdit(item)}
            style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '6px 0', borderRadius: 10, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#475569' }}>
            <Edit2 size={11} /> تعديل
          </button>
          {confirmDelete ? (
            <>
              <button onClick={() => onDelete(item.id)} style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '6px 0', borderRadius: 10, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: '1px solid #fca5a5', background: '#fef2f2', color: '#dc2626' }}>
                <Trash2 size={11} /> تأكيد الحذف
              </button>
              <button onClick={() => setConfirmDelete(false)} style={{ width: 32, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, fontSize: 11, cursor: 'pointer', border: '1px solid #e2e8f0', background: '#f8fafc', color: '#94a3b8' }}>
                <X size={11} />
              </button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)}
              style={{ width: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, cursor: 'pointer', border: '1px solid #fca5a5', background: '#fff5f5', color: '#ef4444' }}>
              <Trash2 size={12} />
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ── Hadith Card ───────────────────────────────────────────────────────────────

function HadithCard({ item, isAdmin, onEdit, onDelete }: {
  item: SiteHadith; isAdmin: boolean;
  onEdit: (item: SiteHadith) => void; onDelete: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  return (
    <motion.div layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.97 }}
      className="relative"
      style={{
        background: 'linear-gradient(135deg, #1a1208 0%, #2a1e0a 60%, #1e1608 100%)',
        border: '1px solid rgba(184,134,11,0.4)', borderRadius: 24,
        padding: '28px 28px 20px', position: 'relative', overflow: 'hidden',
        boxShadow: '0 8px 32px rgba(0,0,0,0.25)',
      }}>

      {/* Corner ornaments */}
      <div style={{ position: 'absolute', top: 10, right: 10, color: '#b8860b', opacity: 0.35, fontSize: 22, lineHeight: 1 }}>❋</div>
      <div style={{ position: 'absolute', top: 10, left: 10, color: '#b8860b', opacity: 0.35, fontSize: 22, lineHeight: 1, transform: 'scaleX(-1)' }}>❋</div>
      <div style={{ position: 'absolute', bottom: 10, right: 10, color: '#b8860b', opacity: 0.25, fontSize: 16 }}>◈</div>
      <div style={{ position: 'absolute', bottom: 10, left: 10, color: '#b8860b', opacity: 0.25, fontSize: 16 }}>◈</div>

      {/* Inner frame line */}
      <div style={{ position: 'absolute', inset: 8, border: '1px solid rgba(184,134,11,0.2)', borderRadius: 18, pointerEvents: 'none' }} />

      {/* Grade badge */}
      {item.grade && (
        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 14 }}>
          <span style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, fontWeight: 800, color: '#b8860b', background: 'rgba(184,134,11,0.12)', border: '1px solid rgba(184,134,11,0.3)', borderRadius: 20, padding: '3px 12px' }}>
            <Star size={10} /> {item.grade}
          </span>
        </div>
      )}

      {/* Opening mark */}
      <div style={{ textAlign: 'center', fontSize: 28, color: '#b8860b', opacity: 0.7, lineHeight: 1, marginBottom: 8, fontFamily: 'Amiri, serif' }}>"</div>

      {/* Hadith text */}
      <p style={{
        fontFamily: 'Amiri, serif', fontSize: 20, lineHeight: 1.9, color: '#f5e6c8',
        textAlign: 'center', direction: 'rtl', margin: '0 0 8px',
        display: expanded ? 'block' : '-webkit-box',
        WebkitLineClamp: expanded ? undefined : 4, WebkitBoxOrient: 'vertical', overflow: expanded ? 'visible' : 'hidden',
      }}>
        {item.text}
      </p>

      {item.text.length > 300 && (
        <button onClick={() => setExpanded(e => !e)}
          style={{ display: 'block', margin: '4px auto 0', background: 'none', border: 'none', cursor: 'pointer', fontSize: 11, color: '#b8860b', fontWeight: 700 }}>
          {expanded ? '▲ عرض أقل' : '▼ عرض المزيد'}
        </button>
      )}

      <div style={{ textAlign: 'center', fontSize: 22, color: '#b8860b', opacity: 0.7, lineHeight: 1, marginTop: 8, fontFamily: 'Amiri, serif' }}>"</div>

      <IslamicDivider color="#b8860b" />

      {/* Source & narrator */}
      <div style={{ textAlign: 'center', marginTop: 12 }}>
        {item.narrator && (
          <p style={{ fontFamily: 'Amiri, serif', fontSize: 14, color: '#c8a85a', margin: '0 0 4px', direction: 'rtl' }}>
            {item.narrator}
          </p>
        )}
        <p style={{ fontFamily: 'Amiri, serif', fontSize: 13, color: '#b8860b', fontWeight: 700, margin: 0, direction: 'rtl' }}>
          📚 {item.source}
        </p>
        {item.notes && (
          <p style={{ fontSize: 11.5, color: '#78716c', marginTop: 6, direction: 'rtl', lineHeight: 1.6, fontStyle: 'italic' }}>
            {item.notes}
          </p>
        )}
      </div>

      {/* Admin actions */}
      {isAdmin && (
        <div style={{ display: 'flex', gap: 6, marginTop: 16, justifyContent: 'center' }}>
          <button onClick={() => onEdit(item)}
            style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 14px', borderRadius: 10, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(184,134,11,0.4)', background: 'rgba(184,134,11,0.1)', color: '#b8860b' }}>
            <Edit2 size={10} /> تعديل
          </button>
          {confirmDelete ? (
            <>
              <button onClick={() => onDelete(item.id)}
                style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 14px', borderRadius: 10, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(239,68,68,0.5)', background: 'rgba(239,68,68,0.15)', color: '#f87171' }}>
                <Trash2 size={10} /> تأكيد
              </button>
              <button onClick={() => setConfirmDelete(false)}
                style={{ padding: '5px 10px', borderRadius: 10, fontSize: 11, cursor: 'pointer', border: '1px solid rgba(255,255,255,0.1)', background: 'transparent', color: '#78716c' }}>
                <X size={11} />
              </button>
            </>
          ) : (
            <button onClick={() => setConfirmDelete(true)}
              style={{ display: 'flex', alignItems: 'center', gap: 5, padding: '5px 12px', borderRadius: 10, fontSize: 11, fontWeight: 700, cursor: 'pointer', border: '1px solid rgba(239,68,68,0.3)', background: 'rgba(239,68,68,0.08)', color: '#f87171' }}>
              <Trash2 size={10} />
            </button>
          )}
        </div>
      )}
    </motion.div>
  );
}

// ── Admin Drawer ──────────────────────────────────────────────────────────────

interface AdminDrawerProps {
  open: boolean;
  onClose: () => void;
  tab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  news: SiteNews[];
  hadiths: SiteHadith[];
  tickers: TickerItem[];
  onSaveNews: (data: Omit<SiteNews, 'id' | 'createdAt'>, id?: string) => Promise<void>;
  onDeleteNews: (id: string) => Promise<void>;
  onSaveHadith: (data: Omit<SiteHadith, 'id' | 'createdAt'>, id?: string) => Promise<void>;
  onDeleteHadith: (id: string) => Promise<void>;
  onSaveTicker: (data: Omit<TickerItem, 'id' | 'createdAt'>, id?: string) => Promise<void>;
  onDeleteTicker: (id: string) => Promise<void>;
}

const EMPTY_NEWS: Omit<SiteNews, 'id' | 'createdAt'> = { title: '', content: '', excerpt: '', imageUrl: '', category: 'عام', isPinned: false };
const EMPTY_HADITH: Omit<SiteHadith, 'id' | 'createdAt'> = { text: '', source: '', narrator: '', grade: 'صحيح', notes: '' };
const EMPTY_TICKER: Omit<TickerItem, 'id' | 'createdAt'> = { text: '', priority: 0, active: true };

function AdminDrawer(props: AdminDrawerProps) {
  const { open, onClose, tab, onTabChange, news, hadiths, tickers, onSaveNews, onDeleteNews, onSaveHadith, onDeleteHadith, onSaveTicker, onDeleteTicker } = props;

  const [newsForm, setNewsForm] = useState(EMPTY_NEWS);
  const [editingNewsId, setEditingNewsId] = useState<string | null>(null);
  const [hadithForm, setHadithForm] = useState(EMPTY_HADITH);
  const [editingHadithId, setEditingHadithId] = useState<string | null>(null);
  const [tickerForm, setTickerForm] = useState(EMPTY_TICKER);
  const [editingTickerId, setEditingTickerId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setMsg({ type, text });
    setTimeout(() => setMsg(null), 3000);
  };

  const handleSaveNews = async () => {
    if (!newsForm.title.trim() || !newsForm.content.trim()) return flash('err', 'العنوان والمحتوى مطلوبان');
    setSaving(true);
    try { await onSaveNews(newsForm, editingNewsId ?? undefined); setNewsForm(EMPTY_NEWS); setEditingNewsId(null); flash('ok', 'تم الحفظ'); }
    catch { flash('err', 'فشل الحفظ'); } finally { setSaving(false); }
  };

  const handleSaveHadith = async () => {
    if (!hadithForm.text.trim() || !hadithForm.source.trim()) return flash('err', 'النص والمصدر مطلوبان');
    setSaving(true);
    try { await onSaveHadith(hadithForm, editingHadithId ?? undefined); setHadithForm(EMPTY_HADITH); setEditingHadithId(null); flash('ok', 'تم الحفظ'); }
    catch { flash('err', 'فشل الحفظ'); } finally { setSaving(false); }
  };

  const handleSaveTicker = async () => {
    if (!tickerForm.text.trim()) return flash('err', 'النص مطلوب');
    setSaving(true);
    try { await onSaveTicker(tickerForm, editingTickerId ?? undefined); setTickerForm(EMPTY_TICKER); setEditingTickerId(null); flash('ok', 'تم الحفظ'); }
    catch { flash('err', 'فشل الحفظ'); } finally { setSaving(false); }
  };

  const startEditNews = (item: SiteNews) => { setNewsForm({ title: item.title, content: item.content, excerpt: item.excerpt ?? '', imageUrl: item.imageUrl ?? '', category: item.category ?? 'عام', isPinned: item.isPinned ?? false }); setEditingNewsId(item.id); };
  const startEditHadith = (item: SiteHadith) => { setHadithForm({ text: item.text, source: item.source, narrator: item.narrator ?? '', grade: item.grade ?? 'صحيح', notes: item.notes ?? '' }); setEditingHadithId(item.id); };
  const startEditTicker = (item: TickerItem) => { setTickerForm({ text: item.text, priority: item.priority ?? 0, active: item.active }); setEditingTickerId(item.id); };

  const inp = (label: string, val: string, onChange: (v: string) => void, opts?: { placeholder?: string; required?: boolean; type?: string }) => (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>{label}{opts?.required && <span style={{ color: '#f87171' }}>*</span>}</label>
      <input type={opts?.type ?? 'text'} value={val} onChange={e => onChange(e.target.value)} placeholder={opts?.placeholder}
        style={{ width: '100%', padding: '8px 12px', borderRadius: 9, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 13, outline: 'none', boxSizing: 'border-box', direction: 'rtl' }} />
    </div>
  );

  const ta = (label: string, val: string, onChange: (v: string) => void, rows = 4, opts?: { required?: boolean }) => (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>{label}{opts?.required && <span style={{ color: '#f87171' }}>*</span>}</label>
      <textarea value={val} onChange={e => onChange(e.target.value)} rows={rows}
        style={{ width: '100%', padding: '8px 12px', borderRadius: 9, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 13, outline: 'none', boxSizing: 'border-box', resize: 'vertical', direction: 'rtl', lineHeight: 1.7 }} />
    </div>
  );

  const sel = (label: string, val: string, onChange: (v: string) => void, options: readonly string[]) => (
    <div style={{ marginBottom: 10 }}>
      <label style={{ display: 'block', fontSize: 11, fontWeight: 700, color: '#94a3b8', marginBottom: 4 }}>{label}</label>
      <select value={val} onChange={e => onChange(e.target.value)}
        style={{ width: '100%', padding: '8px 12px', borderRadius: 9, border: '1px solid #334155', background: '#0f172a', color: '#e2e8f0', fontSize: 13, outline: 'none', boxSizing: 'border-box' }}>
        {options.map(o => <option key={o} value={o}>{o}</option>)}
      </select>
    </div>
  );

  const tog = (label: string, val: boolean, onChange: (v: boolean) => void) => (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
      <span style={{ fontSize: 12, fontWeight: 700, color: '#94a3b8' }}>{label}</span>
      <button onClick={() => onChange(!val)}
        style={{ width: 40, height: 22, borderRadius: 11, position: 'relative', cursor: 'pointer', border: 'none', transition: 'background 0.2s', background: val ? '#b8860b' : '#334155' }}>
        <span style={{ position: 'absolute', top: 3, width: 16, height: 16, borderRadius: '50%', background: '#fff', boxShadow: '0 1px 4px rgba(0,0,0,0.3)', transition: 'left 0.2s', left: val ? 21 : 3 }} />
      </button>
    </div>
  );

  const TABS: { key: AdminTab; label: string; icon: React.ReactNode }[] = [
    { key: 'news', label: 'الأخبار', icon: <Newspaper size={14} /> },
    { key: 'hadiths', label: 'الأحاديث', icon: <BookOpen size={14} /> },
    { key: 'ticker', label: 'الشريط', icon: <Bell size={14} /> },
  ];

  return (
    <AnimatePresence>
      {open && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90]" style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(2px)' }}
            onClick={onClose} />
          <motion.div initial={{ x: -400, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -400, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 300 }}
            className="fixed top-0 left-0 bottom-0 z-[100] flex flex-col"
            style={{ width: 380, background: '#0f172a', borderRight: '1px solid rgba(184,134,11,0.3)', boxShadow: '4px 0 32px rgba(0,0,0,0.5)' }}
            dir="rtl">

            {/* Header */}
            <div style={{ padding: '16px 18px', borderBottom: '1px solid rgba(184,134,11,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexShrink: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 32, height: 32, borderRadius: 10, background: 'rgba(184,134,11,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b8860b' }}>
                  <Settings size={15} />
                </div>
                <div>
                  <p style={{ color: '#f1f5f9', fontWeight: 900, fontSize: 14, margin: 0 }}>إدارة المحتوى</p>
                  <p style={{ color: '#64748b', fontSize: 10, margin: 0 }}>الصفحة الرئيسية</p>
                </div>
              </div>
              <button onClick={onClose} style={{ color: '#475569', background: 'none', border: 'none', cursor: 'pointer', padding: 4, display: 'flex', borderRadius: 8 }}>
                <X size={18} />
              </button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', padding: '10px 14px 0', gap: 6, flexShrink: 0 }}>
              {TABS.map(t => (
                <button key={t.key} onClick={() => onTabChange(t.key)}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, padding: '7px 0', borderRadius: 10, fontSize: 11, fontWeight: 800, cursor: 'pointer', border: 'none', transition: 'all 0.15s',
                    background: tab === t.key ? '#b8860b' : '#1e293b', color: tab === t.key ? '#fff' : '#64748b' }}>
                  {t.icon}{t.label}
                </button>
              ))}
            </div>

            {/* Flash message */}
            <AnimatePresence>
              {msg && (
                <motion.div initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
                  style={{ margin: '10px 14px 0', padding: '8px 12px', borderRadius: 10, display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, fontWeight: 700,
                    background: msg.type === 'ok' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.15)',
                    color: msg.type === 'ok' ? '#34d399' : '#f87171',
                    border: `1px solid ${msg.type === 'ok' ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}` }}>
                  {msg.type === 'ok' ? <CheckCircle size={13} /> : <AlertCircle size={13} />}{msg.text}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Body */}
            <div style={{ flex: 1, overflowY: 'auto', padding: '14px 14px 20px' }}>

              {/* ── NEWS TAB ── */}
              {tab === 'news' && (
                <div>
                  <p style={{ color: '#b8860b', fontSize: 11, fontWeight: 900, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    {editingNewsId ? '✏️ تعديل الخبر' : '➕ إضافة خبر جديد'}
                  </p>
                  <div style={{ background: '#1e293b', borderRadius: 14, padding: 14, marginBottom: 18, border: '1px solid #334155' }}>
                    {inp('العنوان', newsForm.title, v => setNewsForm(p => ({ ...p, title: v })), { required: true })}
                    {ta('المحتوى', newsForm.content, v => setNewsForm(p => ({ ...p, content: v })), 4, { required: true })}
                    {ta('المقتطف (اختياري)', newsForm.excerpt ?? '', v => setNewsForm(p => ({ ...p, excerpt: v })), 2)}
                    {inp('رابط الصورة (اختياري)', newsForm.imageUrl ?? '', v => setNewsForm(p => ({ ...p, imageUrl: v })), { placeholder: 'https://...' })}
                    {sel('التصنيف', newsForm.category ?? 'عام', v => setNewsForm(p => ({ ...p, category: v })), CATEGORIES)}
                    {tog('تثبيت الخبر', newsForm.isPinned ?? false, v => setNewsForm(p => ({ ...p, isPinned: v })))}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={handleSaveNews} disabled={saving}
                        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '9px 0', borderRadius: 10, fontSize: 12, fontWeight: 900, cursor: saving ? 'default' : 'pointer', border: 'none', background: '#b8860b', color: '#fff', opacity: saving ? 0.7 : 1 }}>
                        {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />} حفظ
                      </button>
                      {editingNewsId && (
                        <button onClick={() => { setEditingNewsId(null); setNewsForm(EMPTY_NEWS); }}
                          style={{ padding: '9px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid #334155', background: '#1e293b', color: '#94a3b8' }}>
                          <RotateCcw size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* News list */}
                  <p style={{ color: '#64748b', fontSize: 10, fontWeight: 800, marginBottom: 8, textTransform: 'uppercase' }}>الأخبار المنشورة ({news.length})</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {news.map(item => (
                      <div key={item.id} style={{ background: '#1e293b', borderRadius: 12, padding: '10px 12px', border: '1px solid #334155', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700, margin: '0 0 2px', direction: 'rtl', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.title}</p>
                          <p style={{ color: '#475569', fontSize: 10, margin: 0 }}>{item.category} {item.isPinned ? '· 📌' : ''}</p>
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button onClick={() => startEditNews(item)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #334155', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b8860b' }}>
                            <Edit2 size={11} />
                          </button>
                          <button onClick={() => onDeleteNews(item.id)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {!news.length && <p style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>لا توجد أخبار بعد</p>}
                  </div>
                </div>
              )}

              {/* ── HADITHS TAB ── */}
              {tab === 'hadiths' && (
                <div>
                  <p style={{ color: '#b8860b', fontSize: 11, fontWeight: 900, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    {editingHadithId ? '✏️ تعديل الحديث' : '➕ إضافة حديث'}
                  </p>
                  <div style={{ background: '#1e293b', borderRadius: 14, padding: 14, marginBottom: 18, border: '1px solid #334155' }}>
                    {ta('نص الحديث', hadithForm.text, v => setHadithForm(p => ({ ...p, text: v })), 5, { required: true })}
                    {inp('المصدر (البخاري / مسلم...)', hadithForm.source, v => setHadithForm(p => ({ ...p, source: v })), { required: true })}
                    {inp('الراوي (اختياري)', hadithForm.narrator ?? '', v => setHadithForm(p => ({ ...p, narrator: v })), { placeholder: 'عن أبي هريرة رضي الله عنه' })}
                    {sel('درجة الحديث', hadithForm.grade ?? 'صحيح', v => setHadithForm(p => ({ ...p, grade: v })), GRADES)}
                    {ta('ملاحظات / شرح (اختياري)', hadithForm.notes ?? '', v => setHadithForm(p => ({ ...p, notes: v })), 2)}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={handleSaveHadith} disabled={saving}
                        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '9px 0', borderRadius: 10, fontSize: 12, fontWeight: 900, cursor: saving ? 'default' : 'pointer', border: 'none', background: '#b8860b', color: '#fff', opacity: saving ? 0.7 : 1 }}>
                        {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />} حفظ
                      </button>
                      {editingHadithId && (
                        <button onClick={() => { setEditingHadithId(null); setHadithForm(EMPTY_HADITH); }}
                          style={{ padding: '9px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid #334155', background: '#1e293b', color: '#94a3b8' }}>
                          <RotateCcw size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Hadith list */}
                  <p style={{ color: '#64748b', fontSize: 10, fontWeight: 800, marginBottom: 8, textTransform: 'uppercase' }}>الأحاديث ({hadiths.length})</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {hadiths.map(item => (
                      <div key={item.id} style={{ background: '#1e293b', borderRadius: 12, padding: '10px 12px', border: '1px solid #334155', display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ color: '#e2e8f0', fontSize: 12, fontWeight: 700, margin: '0 0 2px', direction: 'rtl', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{item.text}</p>
                          <p style={{ color: '#475569', fontSize: 10, margin: 0 }}>{item.source} · {item.grade}</p>
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button onClick={() => startEditHadith(item)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #334155', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b8860b' }}>
                            <Edit2 size={11} />
                          </button>
                          <button onClick={() => onDeleteHadith(item.id)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {!hadiths.length && <p style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>لا توجد أحاديث بعد</p>}
                  </div>
                </div>
              )}

              {/* ── TICKER TAB ── */}
              {tab === 'ticker' && (
                <div>
                  <p style={{ color: '#b8860b', fontSize: 11, fontWeight: 900, marginBottom: 12, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                    {editingTickerId ? '✏️ تعديل الإعلان' : '➕ إضافة إعلان'}
                  </p>
                  <div style={{ background: '#1e293b', borderRadius: 14, padding: 14, marginBottom: 18, border: '1px solid #334155' }}>
                    {ta('نص الإعلان', tickerForm.text, v => setTickerForm(p => ({ ...p, text: v })), 3, { required: true })}
                    {inp('الأولوية (رقم، اختياري)', String(tickerForm.priority ?? 0), v => setTickerForm(p => ({ ...p, priority: +v || 0 })), { type: 'number', placeholder: '0' })}
                    {tog('نشط (يظهر في الشريط)', tickerForm.active, v => setTickerForm(p => ({ ...p, active: v })))}
                    <div style={{ display: 'flex', gap: 8 }}>
                      <button onClick={handleSaveTicker} disabled={saving}
                        style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, padding: '9px 0', borderRadius: 10, fontSize: 12, fontWeight: 900, cursor: saving ? 'default' : 'pointer', border: 'none', background: '#b8860b', color: '#fff', opacity: saving ? 0.7 : 1 }}>
                        {saving ? <Loader size={13} className="animate-spin" /> : <Save size={13} />} حفظ
                      </button>
                      {editingTickerId && (
                        <button onClick={() => { setEditingTickerId(null); setTickerForm(EMPTY_TICKER); }}
                          style={{ padding: '9px 14px', borderRadius: 10, fontSize: 12, fontWeight: 700, cursor: 'pointer', border: '1px solid #334155', background: '#1e293b', color: '#94a3b8' }}>
                          <RotateCcw size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Ticker list */}
                  <p style={{ color: '#64748b', fontSize: 10, fontWeight: 800, marginBottom: 8, textTransform: 'uppercase' }}>الإعلانات ({tickers.length})</p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {tickers.map(item => (
                      <div key={item.id} style={{ background: '#1e293b', borderRadius: 12, padding: '10px 12px', border: `1px solid ${item.active ? 'rgba(184,134,11,0.3)' : '#334155'}`, display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <p style={{ color: item.active ? '#e2e8f0' : '#64748b', fontSize: 12, fontWeight: 700, margin: '0 0 2px', direction: 'rtl', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{item.text}</p>
                          <p style={{ color: '#475569', fontSize: 10, margin: 0 }}>{item.active ? '🟢 نشط' : '⚫ مخفي'} · أولوية {item.priority ?? 0}</p>
                        </div>
                        <div style={{ display: 'flex', gap: 5 }}>
                          <button onClick={() => startEditTicker(item)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid #334155', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#b8860b' }}>
                            <Edit2 size={11} />
                          </button>
                          <button onClick={() => onDeleteTicker(item.id)}
                            style={{ width: 28, height: 28, borderRadius: 8, border: '1px solid rgba(239,68,68,0.3)', background: 'transparent', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#f87171' }}>
                            <Trash2 size={11} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {!tickers.length && <p style={{ color: '#475569', fontSize: 12, textAlign: 'center', padding: '20px 0' }}>لا توجد إعلانات بعد</p>}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// ── Main HomePage ─────────────────────────────────────────────────────────────

export default function HomePage() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [news, setNews] = useState<SiteNews[]>([]);
  const [hadiths, setHadiths] = useState<SiteHadith[]>([]);
  const [tickers, setTickers] = useState<TickerItem[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<AdminTab>('news');
  const [newsEditTarget, setNewsEditTarget] = useState<SiteNews | null>(null);
  const [hadithEditTarget, setHadithEditTarget] = useState<SiteHadith | null>(null);
  const [tickerEditTarget, setTickerEditTarget] = useState<TickerItem | null>(null);

  const isAdmin = profile?.role === 'global_admin' || profile?.role === 'admin';

  // Auth + profile
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async user => {
      if (!user) return;
      const { getDoc, doc } = await import('../firebase');
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) setProfile(snap.data() as UserProfile);
    });
    return unsub;
  }, []);

  // Firestore listeners
  useEffect(() => {
    const q1 = query(collection(db, 'site_news'), orderBy('createdAt', 'desc'));
    const q2 = query(collection(db, 'site_hadiths'), orderBy('createdAt', 'desc'));
    const q3 = query(collection(db, 'site_ticker'), orderBy('priority', 'desc'));
    const u1 = onSnapshot(q1, s => setNews(s.docs.map(d => ({ id: d.id, ...d.data() } as SiteNews))));
    const u2 = onSnapshot(q2, s => setHadiths(s.docs.map(d => ({ id: d.id, ...d.data() } as SiteHadith))));
    const u3 = onSnapshot(q3, s => setTickers(s.docs.map(d => ({ id: d.id, ...d.data() } as TickerItem))));
    return () => { u1(); u2(); u3(); };
  }, []);

  // CRUD helpers
  const saveNews = useCallback(async (data: Omit<SiteNews, 'id' | 'createdAt'>, id?: string) => {
    if (id) await updateDoc(doc(db, 'site_news', id), { ...data, updatedAt: serverTimestamp() });
    else await addDoc(collection(db, 'site_news'), { ...data, createdAt: serverTimestamp() });
  }, []);

  const deleteNews = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'site_news', id));
  }, []);

  const saveHadith = useCallback(async (data: Omit<SiteHadith, 'id' | 'createdAt'>, id?: string) => {
    if (id) await updateDoc(doc(db, 'site_hadiths', id), { ...data, updatedAt: serverTimestamp() });
    else await addDoc(collection(db, 'site_hadiths'), { ...data, createdAt: serverTimestamp() });
  }, []);

  const deleteHadith = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'site_hadiths', id));
  }, []);

  const saveTicker = useCallback(async (data: Omit<TickerItem, 'id' | 'createdAt'>, id?: string) => {
    if (id) await updateDoc(doc(db, 'site_ticker', id), { ...data, updatedAt: serverTimestamp() });
    else await addDoc(collection(db, 'site_ticker'), { ...data, createdAt: serverTimestamp() });
  }, []);

  const deleteTicker = useCallback(async (id: string) => {
    await deleteDoc(doc(db, 'site_ticker', id));
  }, []);

  const handleEditNews = (item: SiteNews) => { setActiveTab('news'); setDrawerOpen(true); };
  const handleEditHadith = (item: SiteHadith) => { setActiveTab('hadiths'); setDrawerOpen(true); };

  const pinnedNews = news.filter(n => n.isPinned);
  const regularNews = news.filter(n => !n.isPinned);

  return (
    <div dir="rtl" style={{ minHeight: '100vh' }}>
      {/* News Ticker */}
      <NewsTicker items={tickers} />

      {/* ── Hero Banner ─────────────────────────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1a2332 60%, #0f172a 100%)',
        borderBottom: '1px solid rgba(184,134,11,0.25)',
        padding: '40px 32px 36px', position: 'relative', overflow: 'hidden',
      }}>
        {/* Background pattern */}
        <div style={{ position: 'absolute', inset: 0, backgroundImage: 'radial-gradient(circle, rgba(184,134,11,0.06) 1px, transparent 1px)', backgroundSize: '28px 28px', pointerEvents: 'none' }} />
        <div style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 3, background: 'linear-gradient(90deg, transparent, #b8860b, transparent)' }} />

        <div style={{ position: 'relative', textAlign: 'center', maxWidth: 700, margin: '0 auto' }}>
          {/* Bismillah */}
          <p style={{ fontFamily: 'Amiri, serif', fontSize: 22, color: '#b8860b', margin: '0 0 10px', letterSpacing: '0.03em' }}>
            بِسْمِ اللّٰهِ الرَّحْمٰنِ الرَّحِيمِ
          </p>
          <IslamicDivider color="#b8860b" />
          <h1 style={{ fontFamily: 'Amiri, serif', fontSize: 38, fontWeight: 900, color: '#f1e6c8', margin: '14px 0 8px', lineHeight: 1.3 }}>
            بوابة شجرة العائلة والنسب
          </h1>
          <p style={{ color: '#94a3b8', fontSize: 15, margin: '0 0 20px', lineHeight: 1.7 }}>
            منصة رقمية متكاملة لحفظ الأنساب والتواصل العائلي وتوثيق تاريخ القبائل
          </p>
          <IslamicDivider color="#b8860b" />

          {/* Stats quick row */}
          <div style={{ display: 'flex', gap: 24, justifyContent: 'center', marginTop: 22, flexWrap: 'wrap' }}>
            {[
              { label: 'الأخبار', value: news.length, icon: '📰' },
              { label: 'الأحاديث', value: hadiths.length, icon: '📚' },
              { label: 'الإعلانات', value: tickers.filter(t => t.active).length, icon: '📢' },
            ].map(s => (
              <div key={s.label} style={{ textAlign: 'center' }}>
                <div style={{ fontSize: 22 }}>{s.icon}</div>
                <div style={{ fontFamily: 'Amiri, serif', fontSize: 24, fontWeight: 900, color: '#b8860b', lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div style={{ padding: '32px 16px 64px', maxWidth: 1100, margin: '0 auto' }}>

        {/* ── Pinned News ─────────────────────────────────────────────────── */}
        {pinnedNews.length > 0 && (
          <section style={{ marginBottom: 40 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <Pin size={16} style={{ color: '#b8860b' }} />
              <h2 style={{ fontFamily: 'Amiri, serif', fontSize: 24, fontWeight: 900, color: 'var(--theme-text)', margin: 0 }}>الأخبار المثبّتة</h2>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(184,134,11,0.3))' }} />
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
              <AnimatePresence>
                {pinnedNews.map((item: SiteNews) => (
                  <React.Fragment key={item.id}>
                    <NewsCard item={item} isAdmin={isAdmin} onEdit={handleEditNews} onDelete={deleteNews} />
                  </React.Fragment>
                ))}
              </AnimatePresence>
            </div>
          </section>
        )}

        {/* ── Latest News ─────────────────────────────────────────────────── */}
        <section style={{ marginBottom: 48 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <Newspaper size={18} style={{ color: '#b8860b' }} />
            <h2 style={{ fontFamily: 'Amiri, serif', fontSize: 26, fontWeight: 900, color: 'var(--theme-text)', margin: 0 }}>آخر الأخبار</h2>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(184,134,11,0.3))' }} />
          </div>

          {news.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
              <Newspaper size={48} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <p style={{ fontFamily: 'Amiri, serif', fontSize: 18 }}>لا توجد أخبار منشورة بعد</p>
              {isAdmin && <p style={{ fontSize: 13 }}>استخدم لوحة الإدارة لإضافة أخبار</p>}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 20 }}>
              <AnimatePresence>
                {regularNews.map((item: SiteNews) => (
                  <React.Fragment key={item.id}>
                    <NewsCard item={item} isAdmin={isAdmin} onEdit={handleEditNews} onDelete={deleteNews} />
                  </React.Fragment>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* ── Hadith Section ───────────────────────────────────────────────── */}
        <section style={{ marginBottom: 48 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
            <BookOpen size={18} style={{ color: '#b8860b' }} />
            <h2 style={{ fontFamily: 'Amiri, serif', fontSize: 26, fontWeight: 900, color: 'var(--theme-text)', margin: 0 }}>أحاديث في النسب والصلة</h2>
            <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(184,134,11,0.3))' }} />
          </div>

          {hadiths.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '48px 0', color: '#94a3b8' }}>
              <BookOpen size={48} style={{ margin: '0 auto 12px', opacity: 0.3 }} />
              <p style={{ fontFamily: 'Amiri, serif', fontSize: 18 }}>لا توجد أحاديث بعد</p>
              {isAdmin && <p style={{ fontSize: 13 }}>استخدم لوحة الإدارة لإضافة أحاديث في النسب</p>}
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 24 }}>
              <AnimatePresence>
                {hadiths.map((item: SiteHadith) => (
                  <React.Fragment key={item.id}>
                    <HadithCard item={item} isAdmin={isAdmin} onEdit={handleEditHadith} onDelete={deleteHadith} />
                  </React.Fragment>
                ))}
              </AnimatePresence>
            </div>
          )}
        </section>

        {/* ── Active Announcements Board ───────────────────────────────────── */}
        {tickers.some(t => t.active) && (
          <section>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}>
              <Bell size={18} style={{ color: '#b8860b' }} />
              <h2 style={{ fontFamily: 'Amiri, serif', fontSize: 26, fontWeight: 900, color: 'var(--theme-text)', margin: 0 }}>الإعلانات والتنبيهات</h2>
              <div style={{ flex: 1, height: 1, background: 'linear-gradient(to left, transparent, rgba(184,134,11,0.3))' }} />
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {tickers.filter(t => t.active).map((item, i) => (
                <motion.div key={item.id} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.05 }}
                  style={{ display: 'flex', alignItems: 'flex-start', gap: 14, padding: '14px 18px', background: 'var(--theme-card)', borderRadius: 16, border: '1px solid var(--theme-border-soft)', boxShadow: '0 2px 12px rgba(0,0,0,0.05)' }}>
                  <div style={{ width: 36, height: 36, borderRadius: 10, background: 'linear-gradient(135deg, #b8860b, #d4a520)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Bell size={16} style={{ color: '#fff' }} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <p style={{ fontFamily: 'Amiri, serif', fontSize: 16, color: 'var(--theme-text)', margin: 0, direction: 'rtl', lineHeight: 1.6 }}>{item.text}</p>
                  </div>
                  {isAdmin && (
                    <button onClick={() => { setActiveTab('ticker'); setDrawerOpen(true); }}
                      style={{ flexShrink: 0, padding: '4px 8px', borderRadius: 8, border: '1px solid #e2e8f0', background: '#f8fafc', color: '#94a3b8', cursor: 'pointer', fontSize: 10 }}>
                      <Edit2 size={10} />
                    </button>
                  )}
                </motion.div>
              ))}
            </div>
          </section>
        )}
      </div>

      {/* ── Admin FAB ──────────────────────────────────────────────────────── */}
      {isAdmin && (
        <motion.button
          whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.96 }}
          onClick={() => setDrawerOpen(true)}
          style={{
            position: 'fixed', bottom: 28, left: 28, zIndex: 80,
            width: 56, height: 56, borderRadius: '50%', border: 'none', cursor: 'pointer',
            background: 'linear-gradient(135deg, #b8860b, #d4a520)',
            boxShadow: '0 6px 24px rgba(184,134,11,0.45)',
            display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff',
          }}
          title="إدارة المحتوى">
          <Settings size={22} />
        </motion.button>
      )}

      {/* ── Admin Drawer ───────────────────────────────────────────────────── */}
      <AdminDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        tab={activeTab}
        onTabChange={setActiveTab}
        news={news}
        hadiths={hadiths}
        tickers={tickers}
        onSaveNews={saveNews}
        onDeleteNews={deleteNews}
        onSaveHadith={saveHadith}
        onDeleteHadith={deleteHadith}
        onSaveTicker={saveTicker}
        onDeleteTicker={deleteTicker}
      />
    </div>
  );
}
