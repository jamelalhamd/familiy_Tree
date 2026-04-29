import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Link, useLocation, Navigate } from 'react-router-dom';
import { auth, db, googleProvider, signInWithPopup, signOut, onAuthStateChanged, doc, getDoc, setDoc, serverTimestamp, User, testConnection } from './firebase';
import { UserProfile } from './types';
import { LayoutDashboard, Users, UserPlus, ShieldCheck, LogOut, Menu, X, TreePine, ChevronRight, MessageSquare, Home } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import InteractiveTree from './components/InteractiveTree';
import TreeManagement from './components/TreeManagement';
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

function NavLink({ to, icon, label, onClick }: { to: string; icon: React.ReactNode; label: string; onClick: () => void }) {
  const location = useLocation();
  const isActive = location.pathname === to;
  
  return (
    <Link
      to={to}
      onClick={onClick}
      className="flex items-center gap-3 px-4 py-3 rounded-xl transition-all group"
      style={{
        background: isActive ? 'var(--heritage-gold-deep)' : 'transparent',
        color: isActive ? 'var(--heritage-gold-light)' : 'var(--heritage-muted)',
        borderRight: isActive ? '3px solid var(--heritage-gold)' : '3px solid transparent',
        fontFamily: 'Amiri, serif',
      }}
      onMouseEnter={e => { if (!isActive) { (e.currentTarget as HTMLElement).style.background = 'rgba(184,134,11,0.12)'; (e.currentTarget as HTMLElement).style.color = 'var(--heritage-gold-light)'; } }}
      onMouseLeave={e => { if (!isActive) { (e.currentTarget as HTMLElement).style.background = 'transparent'; (e.currentTarget as HTMLElement).style.color = 'var(--heritage-muted)'; } }}
    >
      <span className={`${isActive ? 'scale-110' : 'group-hover:scale-110'} transition-transform`}>{icon}</span>
      <span className="font-medium">{label}</span>
    </Link>
  );
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isSidebarVisible, setIsSidebarVisible] = useState(false);

  useEffect(() => {
    testConnection();
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        try {
          const userDoc = await getDoc(doc(db, 'users', user.uid));
          if (userDoc.exists()) {
            setProfile(userDoc.data() as UserProfile);
          } else {
            const newProfile: UserProfile = {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || '',
              role: user.email === 'alsalamkulturzentrum@gmail.com' ? 'global_admin' : 'user',
              createdAt: serverTimestamp(),
            };
            await setDoc(doc(db, 'users', user.uid), newProfile);
            setProfile(newProfile);
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const handleLogin = async () => {
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error.code === 'auth/popup-closed-by-user') {
        console.log('User closed the auth popup');
      } else {
        console.error('Login error:', error);
      }
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error('Logout error:', error);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-neutral-50">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-neutral-900"></div>
      </div>
    );
  }

  if (!user) {
    return <Auth />;
  }

  const isAdmin = profile?.role === 'global_admin' || profile?.role === 'admin';

  return (
    <Router>
      <div className="min-h-screen flex flex-col md:flex-row font-sans" dir="rtl" style={{background:'var(--heritage-bg)'}}>
        {/* Sidebar */}
        <aside className={`fixed md:relative z-40 h-full transition-all duration-300 no-print ${isSidebarVisible ? 'w-64' : 'w-0 overflow-hidden'} ${isMenuOpen ? 'translate-x-0' : 'translate-x-full md:translate-x-0'}`}
          style={{background:'var(--heritage-sidebar)', borderLeft:'1px solid var(--heritage-gold-deep)'}}>
          <div className="p-6 flex flex-col h-full w-64" style={{position:'relative',overflow:'hidden'}}>
            {/* Sidebar geometric pattern */}
            <div style={{position:'absolute',inset:0,backgroundImage:'radial-gradient(circle, rgba(184,134,11,0.08) 1px, transparent 1px)',backgroundSize:'24px 24px',pointerEvents:'none'}}/>
            {/* Gold top accent */}
            <div style={{position:'absolute',top:0,left:0,right:0,height:'3px',background:'var(--heritage-gold)'}}/>

            <div className="flex items-center justify-between mb-8" style={{position:'relative'}}>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center font-bold text-lg"
                  style={{background:'var(--heritage-gold)',color:'var(--heritage-dark)'}}>ش</div>
                <div>
                  <h1 className="text-lg font-bold" style={{color:'var(--heritage-gold-light)',fontFamily:'Amiri,serif'}}>شجرة العائلة</h1>
                  <p className="text-xs" style={{color:'var(--heritage-muted)'}}>النسب والأصول</p>
                </div>
              </div>
              <button onClick={() => setIsSidebarVisible(false)}
                className="hidden md:flex p-1.5 rounded-lg transition-colors"
                style={{color:'var(--heritage-muted)'}}
                title="إخفاء القائمة">
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Gold divider */}
            <div style={{height:'1px',background:'linear-gradient(to left, transparent, var(--heritage-gold-deep), transparent)',marginBottom:'1.2rem'}}/>

            <nav className="flex-1 space-y-1" style={{position:'relative'}}>
              <NavLink to="/" icon={<Home size={20} />} label="الصفحة الرئيسية" onClick={() => setIsMenuOpen(false)} />
              <NavLink to="/dashboard" icon={<LayoutDashboard size={20} />} label="الإحصائيات" onClick={() => setIsMenuOpen(false)} />
              <NavLink to="/interactive" icon={<TreePine size={20} />} label="الشجرة التفاعلية" onClick={() => setIsMenuOpen(false)} />
              <NavLink to="/hierarchy" icon={<TreePine size={20} />} label="إدارة القبائل" onClick={() => setIsMenuOpen(false)} />
              <NavLink to="/add" icon={<UserPlus size={20} />} label="إضافة فرد" onClick={() => setIsMenuOpen(false)} />
              <NavLink to="/contact" icon={<MessageSquare size={20} />} label="تواصل معنا" onClick={() => setIsMenuOpen(false)} />
              {isAdmin && (
                <>
                  <NavLink to="/admin" icon={<ShieldCheck size={20} />} label="مراجعة البيانات" onClick={() => setIsMenuOpen(false)} />
                  <NavLink to="/users" icon={<Users size={20} />} label="إدارة المستخدمين" onClick={() => setIsMenuOpen(false)} />
                </>
              )}
            </nav>

            <div style={{height:'1px',background:'linear-gradient(to left, transparent, var(--heritage-gold-deep), transparent)',margin:'1.2rem 0'}}/>

            <div style={{position:'relative'}}>
              <div className="flex items-center gap-3 mb-4 px-2">
                <div className="w-8 h-8 rounded-full flex items-center justify-center overflow-hidden border"
                  style={{borderColor:'var(--heritage-gold-deep)',background:'var(--heritage-sidebar2)'}}>
                  {user.photoURL ? <img src={user.photoURL} alt="" referrerPolicy="no-referrer" /> : <Users size={16} style={{color:'var(--heritage-gold)'}}/>}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate" style={{color:'var(--heritage-gold-light)'}}>{user.displayName}</p>
                  <p className="text-xs truncate" style={{color:'var(--heritage-muted)'}}>{isAdmin ? 'مسؤول النظام' : 'مستخدم'}</p>
                </div>
              </div>
              <button onClick={handleLogout}
                className="flex items-center gap-2 w-full px-2 py-2 rounded-lg transition-colors text-sm"
                style={{color:'var(--heritage-muted)'}}
                onMouseEnter={e=>(e.currentTarget.style.color='#e07070')}
                onMouseLeave={e=>(e.currentTarget.style.color='var(--heritage-muted)')}>
                <LogOut size={18} />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        </aside>

        {/* Mobile Header */}
        <header className="md:hidden border-b p-4 flex items-center justify-between sticky top-0 z-50 no-print"
          style={{background:'var(--heritage-sidebar)',borderColor:'var(--heritage-gold-deep)'}}>
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg flex items-center justify-center font-bold text-sm"
              style={{background:'var(--heritage-gold)',color:'var(--heritage-dark)'}}>ش</div>
            <h1 className="font-bold" style={{color:'var(--heritage-gold-light)',fontFamily:'Amiri,serif'}}>شجرة العائلة</h1>
          </div>
          <button onClick={() => setIsMenuOpen(!isMenuOpen)} style={{color:'var(--heritage-gold)'}}>
            {isMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-auto p-4 md:p-8 relative" style={{background:'var(--heritage-bg)'}}>
          {!isSidebarVisible && (
            <button onClick={() => setIsSidebarVisible(true)}
              className="hidden md:flex absolute top-8 right-4 z-50 p-2 rounded-xl transition-all"
              style={{background:'var(--heritage-bg2)',border:'1px solid var(--heritage-border-soft)',color:'var(--heritage-gold-deep)'}}
              title="إظهار القائمة">
              <Menu size={20} />
            </button>
          )}
          <div className="max-w-6xl mx-auto">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/hierarchy" element={<HierarchyView />} />
              <Route path="/interactive" element={<InteractiveTree />} />
              <Route path="/vertical" element={<Navigate to="/interactive" replace />} />
              <Route path="/add" element={<DataEntry />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="/hierarchy/tribe/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/clan/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/branch/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/family/new" element={<HierarchyManagement />} />
              <Route path="/hierarchy/:type/:id" element={<HierarchyEntityDetails />} />
              <Route path="/individual/:id" element={<IndividualDetails />} />
              <Route path="/member-profile/:id" element={<IndividualDetails />} />
              <Route path="/edit/:id" element={user ? <EditIndividual /> : <Navigate to="/" />} />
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
