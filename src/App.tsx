import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, doc, getDoc, setDoc, serverTimestamp, User, testConnection } from './firebase';
import { UserProfile } from './types';
import {
  LayoutDashboard, Users, UserPlus, ShieldCheck, LogOut,
  Menu, X, TreePine, MessageSquare, Home, Sun, Moon,
  ChevronLeft, ChevronRight,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import InteractiveTree from './components/InteractiveTree';
import AdminReview from './components/AdminReview';
import DataEntry from './components/DataEntry';
import IndividualDetails from './components/IndividualDetails';
import UserManagement from './components/UserManagement';
import EditIndividual from './components/EditIndividual';
import HierarchyManagement from './components/HierarchyManagement';
import HierarchyView from './components/HierarchyView';
import HierarchyEntityDetails from './components/HierarchyEntityDetails';
import Dashboard from './components/Dashboard';
import Auth from './components/Auth';
import Contact from './components/Contact';
import HomePage from './components/HomePage';

// ── Nav item ─────────────────────────────────────────────────────────────────

function NavItem({
  to, icon, label, collapsed, onClick,
}: {
  to: string; icon: React.ReactNode; label: string;
  collapsed: boolean; onClick: () => void;
}) {
  const location = useLocation();
  const isActive = to === '/'
    ? location.pathname === '/'
    : location.pathname.startsWith(to);

  return (
    <Link
      to={to}
      onClick={onClick}
      title={collapsed ? label : undefined}
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: collapsed ? 0 : 10,
        padding: collapsed ? '10px 0' : '10px 14px',
        justifyContent: collapsed ? 'center' : 'flex-start',
        borderRadius: 10,
        margin: '1px 10px',
        background: isActive ? 'rgba(184,134,11,0.14)' : 'transparent',
        color: isActive ? 'var(--heritage-gold)' : 'var(--sidebar-nav-text)',
        borderRight: isActive ? '3px solid var(--heritage-gold)' : '3px solid transparent',
        transition: 'background 0.15s, color 0.15s, border-color 0.15s',
        textDecoration: 'none',
        fontFamily: 'Amiri, serif',
        fontSize: 14.5,
        fontWeight: isActive ? 700 : 400,
        whiteSpace: 'nowrap',
      }}
      onMouseEnter={e => {
        if (!isActive) {
          (e.currentTarget as HTMLElement).style.background = 'var(--sidebar-nav-hover)';
          (e.currentTarget as HTMLElement).style.color = 'var(--theme-text2)';
        }
      }}
      onMouseLeave={e => {
        if (!isActive) {
          (e.currentTarget as HTMLElement).style.background = 'transparent';
          (e.currentTarget as HTMLElement).style.color = 'var(--sidebar-nav-text)';
        }
      }}
    >
      <span style={{
        color: isActive ? 'var(--heritage-gold)' : 'var(--sidebar-nav-icon)',
        flexShrink: 0,
        transition: 'color 0.15s',
        display: 'flex',
      }}>
        {icon}
      </span>
      {!collapsed && <span>{label}</span>}
    </Link>
  );
}

// ── Sidebar divider ───────────────────────────────────────────────────────────

function SidebarDivider() {
  return (
    <div style={{
      height: 1,
      background: 'var(--sidebar-divider)',
      margin: '10px 18px',
    }} />
  );
}

// ── App ───────────────────────────────────────────────────────────────────────

export default function App() {
  const [user, setUser]       = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Sidebar state
  const [sidebarOpen,      setSidebarOpen]      = useState(true);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  // Theme
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    try { return (localStorage.getItem('app-theme') as 'light' | 'dark') || 'light'; }
    catch { return 'light'; }
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('app-theme', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        try {
          const snap = await getDoc(doc(db, 'users', u.uid));
          if (snap.exists()) {
            setProfile(snap.data() as UserProfile);
          } else {
            const newProfile: UserProfile = {
              uid: u.uid,
              email: u.email || '',
              displayName: u.displayName || '',
              role: u.email === 'alsalamkulturzentrum@gmail.com' ? 'global_admin' : 'user',
              createdAt: serverTimestamp(),
            };
            await setDoc(doc(db, 'users', u.uid), newProfile);
            setProfile(newProfile);
          }
        } catch (err) {
          console.error('Error fetching profile:', err);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin  = async () => {
    try { await signInWithPopup(auth, googleProvider); }
    catch (e: any) { if (e.code !== 'auth/popup-closed-by-user') console.error(e); }
  };

  const handleLogout = async () => {
    try { await signOut(auth); } catch (e) { console.error(e); }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen"
        style={{ background: 'var(--theme-bg)' }}>
        <div style={{
          width: 44, height: 44, borderRadius: '50%',
          border: '3px solid var(--theme-border)',
          borderTopColor: 'var(--heritage-gold)',
          animation: 'spin 0.8s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!user) return <Auth />;

  const isAdmin = profile?.role === 'global_admin' || profile?.role === 'admin';

  const navItems = [
    { to: '/',          icon: <Home size={18} />,          label: 'الصفحة الرئيسية' },
    { to: '/dashboard', icon: <LayoutDashboard size={18}/>, label: 'الإحصائيات'       },
    { to: '/interactive',icon: <TreePine size={18}/>,       label: 'الشجرة التفاعلية' },
    { to: '/hierarchy', icon: <TreePine size={18}/>,        label: 'إدارة القبائل'    },
    { to: '/add',       icon: <UserPlus size={18}/>,        label: 'إضافة فرد'        },
    { to: '/contact',   icon: <MessageSquare size={18}/>,   label: 'تواصل معنا'       },
  ];

  const adminItems = [
    { to: '/admin', icon: <ShieldCheck size={18}/>, label: 'مراجعة البيانات'   },
    { to: '/users', icon: <Users size={18}/>,       label: 'إدارة المستخدمين' },
  ];

  const SIDEBAR_FULL = 260;
  const SIDEBAR_ICON = 72;

  return (
    <Router>
      <div className="min-h-screen flex flex-col md:flex-row font-sans theme-aware"
        dir="rtl"
        style={{ background: 'var(--theme-bg)' }}>

        {/* ── Mobile overlay ── */}
        <AnimatePresence>
          {sidebarOpen && (
            <motion.div
              className="fixed inset-0 z-30 md:hidden"
              style={{ background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(2px)' }}
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
              onClick={() => setSidebarOpen(false)}
            />
          )}
        </AnimatePresence>

        {/* ── Sidebar ── */}
        <aside
          className="fixed md:relative z-40 h-screen flex flex-col no-print"
          style={{
            width: sidebarOpen ? (sidebarCollapsed ? SIDEBAR_ICON : SIDEBAR_FULL) : 0,
            minWidth: sidebarOpen ? (sidebarCollapsed ? SIDEBAR_ICON : SIDEBAR_FULL) : 0,
            background: 'var(--sidebar-bg)',
            borderLeft: '1px solid var(--sidebar-border)',
            transition: 'width 0.25s ease, min-width 0.25s ease, background-color 0.25s ease, border-color 0.2s ease',
            overflow: 'hidden',
            flexShrink: 0,
          }}
        >
          {/* Inner container – fixed width prevents content reflow during transition */}
          <div
            style={{
              width: sidebarCollapsed ? SIDEBAR_ICON : SIDEBAR_FULL,
              minWidth: sidebarCollapsed ? SIDEBAR_ICON : SIDEBAR_FULL,
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              transition: 'width 0.25s ease',
              overflow: 'hidden',
            }}
          >
            {/* Gold top accent */}
            <div style={{
              height: 2,
              background: 'linear-gradient(90deg, transparent, #b8860b 40%, #d4a017 60%, transparent)',
              flexShrink: 0,
            }} />

            {/* ── Brand ── */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: sidebarCollapsed ? 'center' : 'space-between',
              padding: sidebarCollapsed ? '16px 0' : '16px 16px 14px',
              flexShrink: 0,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{
                  width: 38, height: 38, borderRadius: 10, flexShrink: 0,
                  background: 'linear-gradient(135deg, #b8860b, #d4a017)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontFamily: 'Amiri, serif', fontWeight: 900, fontSize: 18, color: '#1a1208',
                  boxShadow: '0 2px 12px rgba(184,134,11,0.35)',
                }}>
                  ش
                </div>
                {!sidebarCollapsed && (
                  <div>
                    <p style={{
                      fontFamily: 'Amiri, serif', fontWeight: 900, fontSize: 16,
                      color: 'var(--heritage-gold)', margin: 0, lineHeight: 1.2,
                    }}>
                      شجرة العائلة
                    </p>
                    <p style={{ fontSize: 10, color: 'var(--sidebar-nav-text)', margin: 0 }}>
                      النسب والأصول
                    </p>
                  </div>
                )}
              </div>

              {/* Collapse toggle (desktop only) */}
              {!sidebarCollapsed && (
                <button
                  onClick={() => setSidebarCollapsed(true)}
                  className="hidden md:flex"
                  style={{
                    background: 'var(--sidebar-btn-bg)',
                    border: '1px solid var(--sidebar-btn-border)',
                    borderRadius: 8, padding: '5px 6px', cursor: 'pointer',
                    color: 'var(--sidebar-nav-icon)', transition: 'background 0.15s, color 0.15s',
                  }}
                  title="تصغير القائمة"
                  onMouseEnter={e => {
                    (e.currentTarget as HTMLElement).style.background = 'rgba(184,134,11,0.10)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--theme-text2)';
                  }}
                  onMouseLeave={e => {
                    (e.currentTarget as HTMLElement).style.background = 'var(--sidebar-btn-bg)';
                    (e.currentTarget as HTMLElement).style.color = 'var(--sidebar-nav-icon)';
                  }}
                >
                  <ChevronLeft size={15} />
                </button>
              )}
              {sidebarCollapsed && (
                <button
                  onClick={() => setSidebarCollapsed(false)}
                  className="hidden md:flex"
                  style={{
                    background: 'transparent', border: 'none', cursor: 'pointer',
                    color: 'var(--sidebar-nav-icon)', padding: '4px', borderRadius: 6,
                    transition: 'color 0.15s',
                  }}
                  title="توسيع القائمة"
                  onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = 'var(--theme-text2)')}
                  onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = 'var(--sidebar-nav-icon)')}
                >
                  <ChevronRight size={15} />
                </button>
              )}
            </div>

            <SidebarDivider />

            {/* ── Navigation ── */}
            <nav style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden', paddingBottom: 8 }}>
              {navItems.map(item => (
                <React.Fragment key={item.to}>
                  <NavItem
                    to={item.to}
                    icon={item.icon}
                    label={item.label}
                    collapsed={sidebarCollapsed}
                    onClick={() => {
                      if (window.innerWidth < 768) setSidebarOpen(false);
                      if (item.to === '/interactive') {
                        localStorage.removeItem('vt_tree_focused_node');
                        localStorage.removeItem('vt_tree_zoom');
                        window.dispatchEvent(new CustomEvent('vt-reset-tree'));
                      }
                    }}
                  />
                </React.Fragment>
              ))}

              {isAdmin && (
                <>
                  <SidebarDivider />
                  {!sidebarCollapsed && (
                    <p style={{
                      fontSize: 10, fontWeight: 700, color: 'var(--sidebar-nav-text)',
                      padding: '4px 22px', textTransform: 'uppercase', letterSpacing: '0.08em',
                    }}>
                      الإدارة
                    </p>
                  )}
                  {adminItems.map(item => (
                    <React.Fragment key={item.to}>
                      <NavItem
                        to={item.to}
                        icon={item.icon}
                        label={item.label}
                        collapsed={sidebarCollapsed}
                        onClick={() => { if (window.innerWidth < 768) setSidebarOpen(false); }}
                      />
                    </React.Fragment>
                  ))}
                </>
              )}
            </nav>

            <SidebarDivider />

            {/* ── Footer ── */}
            <div style={{ padding: sidebarCollapsed ? '10px 0 16px' : '6px 12px 16px', flexShrink: 0 }}>

              {/* Theme toggle */}
              <button
                onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
                title={theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}
                style={{
                  display: 'flex', alignItems: 'center',
                  gap: sidebarCollapsed ? 0 : 10,
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  width: '100%', padding: sidebarCollapsed ? '10px 0' : '9px 10px',
                  borderRadius: 10, margin: sidebarCollapsed ? '2px 10px' : '2px 0',
                  background: 'var(--sidebar-btn-bg)',
                  border: '1px solid var(--sidebar-btn-border)',
                  cursor: 'pointer', color: 'var(--sidebar-nav-text)',
                  fontFamily: 'Amiri, serif', fontSize: 14, transition: 'all 0.15s',
                }}
                onMouseEnter={e => {
                  (e.currentTarget as HTMLElement).style.background = 'rgba(184,134,11,0.08)';
                  (e.currentTarget as HTMLElement).style.color = '#b8860b';
                  (e.currentTarget as HTMLElement).style.borderColor = 'rgba(184,134,11,0.2)';
                }}
                onMouseLeave={e => {
                  (e.currentTarget as HTMLElement).style.background = 'var(--sidebar-btn-bg)';
                  (e.currentTarget as HTMLElement).style.color = 'var(--sidebar-nav-text)';
                  (e.currentTarget as HTMLElement).style.borderColor = 'var(--sidebar-btn-border)';
                }}
              >
                {theme === 'light'
                  ? <Moon size={16} style={{ flexShrink: 0 }} />
                  : <Sun  size={16} style={{ flexShrink: 0 }} />}
                {!sidebarCollapsed && (
                  <span>{theme === 'light' ? 'الوضع الداكن' : 'الوضع الفاتح'}</span>
                )}
              </button>

              {/* User row */}
              {!sidebarCollapsed && (
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 10px 4px',
                }}>
                  <div style={{
                    width: 34, height: 34, borderRadius: '50%',
                    background: 'var(--sidebar-avatar-bg)', border: '1px solid rgba(184,134,11,0.25)',
                    overflow: 'hidden', flexShrink: 0, display: 'flex',
                    alignItems: 'center', justifyContent: 'center',
                  }}>
                    {user.photoURL
                      ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer"
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      : <Users size={16} style={{ color: '#b8860b' }} />}
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{
                      fontSize: 13, fontWeight: 700, color: 'var(--theme-text)',
                      margin: 0, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                    }}>
                      {user.displayName}
                    </p>
                    <p style={{ fontSize: 10, color: 'var(--sidebar-nav-text)', margin: 0 }}>
                      {isAdmin ? 'مسؤول النظام' : 'مستخدم'}
                    </p>
                  </div>
                </div>
              )}

              {/* Logout */}
              <button
                onClick={handleLogout}
                title={sidebarCollapsed ? 'تسجيل الخروج' : undefined}
                style={{
                  display: 'flex', alignItems: 'center',
                  gap: sidebarCollapsed ? 0 : 8,
                  justifyContent: sidebarCollapsed ? 'center' : 'flex-start',
                  width: '100%', padding: sidebarCollapsed ? '10px 0' : '9px 10px',
                  borderRadius: 10, marginTop: 4,
                  background: 'transparent', border: 'none', cursor: 'pointer',
                  color: 'var(--sidebar-nav-text)', fontFamily: 'Amiri, serif', fontSize: 14,
                  transition: 'color 0.15s',
                }}
                onMouseEnter={e => ((e.currentTarget as HTMLElement).style.color = '#e05252')}
                onMouseLeave={e => ((e.currentTarget as HTMLElement).style.color = 'var(--sidebar-nav-text)')}
              >
                <LogOut size={16} style={{ flexShrink: 0 }} />
                {!sidebarCollapsed && <span>تسجيل الخروج</span>}
              </button>
            </div>
          </div>
        </aside>

        {/* ── Mobile header ── */}
        <header
          className="md:hidden sticky top-0 z-50 no-print flex items-center justify-between px-4 py-3"
          style={{
            background: 'var(--sidebar-bg)',
            borderBottom: '1px solid var(--sidebar-border)',
            borderTop: '2px solid #b8860b',
            transition: 'background-color 0.25s ease, border-color 0.2s ease',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <div style={{
              width: 32, height: 32, borderRadius: 8,
              background: 'linear-gradient(135deg, #b8860b, #d4a017)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontFamily: 'Amiri, serif', fontWeight: 900, fontSize: 16, color: '#1a1208',
            }}>
              ش
            </div>
            <span style={{ fontFamily: 'Amiri, serif', fontWeight: 900, fontSize: 16, color: 'var(--heritage-gold)' }}>
              شجرة العائلة
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <button
              onClick={() => setTheme(t => t === 'light' ? 'dark' : 'light')}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--sidebar-nav-text)', padding: 4 }}
            >
              {theme === 'light' ? <Moon size={18} /> : <Sun size={18} />}
            </button>
            <button
              onClick={() => setSidebarOpen(o => !o)}
              style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b8860b', padding: 4 }}
            >
              {sidebarOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </header>

        {/* ── Main content ── */}
        <main className="flex-1 overflow-auto theme-aware" style={{ background: 'var(--theme-bg)', minWidth: 0 }}>
          {/* Desktop sidebar toggle when sidebar is hidden */}
          {!sidebarOpen && (
            <button
              onClick={() => setSidebarOpen(true)}
              className="hidden md:flex fixed top-4 right-4 z-50 items-center gap-2 px-3 py-2 rounded-xl no-print"
              style={{
                background: 'var(--sidebar-bg)', border: '1px solid var(--sidebar-border)',
                color: '#b8860b', cursor: 'pointer', fontSize: 13,
                fontFamily: 'Amiri, serif', boxShadow: '0 4px 16px rgba(0,0,0,0.15)',
                transition: 'background-color 0.25s ease, border-color 0.2s ease',
              }}
            >
              <Menu size={18} />
            </button>
          )}

          <div style={{ maxWidth: 1200, margin: '0 auto', padding: '24px 16px' }}>
            <Routes>
              <Route path="/"           element={<HomePage />} />
              <Route path="/dashboard"  element={<Dashboard />} />
              <Route path="/hierarchy"  element={<HierarchyView />} />
              <Route path="/interactive" element={<InteractiveTree />} />
              <Route path="/vertical"   element={<Navigate to="/interactive" replace />} />
              <Route path="/add"        element={<DataEntry />} />
              <Route path="/contact"    element={<Contact />} />
              <Route path="/hierarchy/tribe/new"  element={<HierarchyManagement />} />
              <Route path="/hierarchy/clan/new"   element={<HierarchyManagement />} />
              <Route path="/hierarchy/branch/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/family/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/:type/:id"  element={<HierarchyEntityDetails />} />
              <Route path="/individual/:id"       element={<IndividualDetails />} />
              <Route path="/member-profile/:id"   element={<IndividualDetails />} />
              <Route path="/edit/:id"             element={user ? <EditIndividual /> : <Navigate to="/" />} />
              {isAdmin ? (
                <>
                  <Route path="/admin" element={<AdminReview />} />
                  <Route path="/users" element={<UserManagement />} />
                </>
              ) : (
                <>
                  <Route path="/admin" element={<Navigate to="/" />} />
                  <Route path="/users" element={<Navigate to="/" />} />
                </>
              )}
            </Routes>
          </div>
        </main>
      </div>
    </Router>
  );
}
