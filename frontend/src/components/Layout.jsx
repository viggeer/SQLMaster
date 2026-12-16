import { ArrowLeft, BookOpen, Flame, ListChecks, ShieldCheck, TerminalSquare, UserRound } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import styles from './Layout.module.css';

const links = [
  ['/topics', 'Курс', BookOpen],
  ['/tasks', 'Задания', ListChecks],
  ['/sandbox', 'Песочница', TerminalSquare],
  ['/cabinet/progress', 'Кабинет', UserRound]
];

function userInitials(username) {
  return username?.slice(0, 2).toUpperCase() ?? '';
}

function LogoButton() {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  return <button className={styles.brand} onClick={() => navigate(isAuthenticated ? '/topics' : '/')} aria-label="SQLMaster — на главную"><img src="/images/icon.svg" alt="SQLMaster" /></button>;
}

export function Layout({ children, workspace = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const initials = userInitials(user?.username);
  const role = user?.role === 'admin' ? 'Администратор' : 'Студент';
  const navigationLinks = user?.role === 'admin'
    ? [...links, ['/admin/users', 'Администрирование', ShieldCheck]]
    : links;
  return <div className={`${styles.shell} ${workspace ? styles.workspaceShell : ''}`}>
    <aside className={styles.sidebar}>
      <div className={styles.brandWrap}><LogoButton /></div>
      <nav aria-label="Основная навигация" className={styles.sideNav}>{navigationLinks.map(([to, label, Icon]) => <NavLink key={to} to={to}><Icon size={16} strokeWidth={2} />{label}</NavLink>)}</nav>
      <div className={styles.sideFooter}><div className={styles.studyHint}><b><Flame size={16} strokeWidth={2} /> Продолжите обучение</b><span>Решите одну задачу сегодня.</span><button onClick={() => navigate('/tasks')}>К заданиям →</button></div>{user && <button className={styles.user} onClick={() => navigate('/cabinet/progress')}><b>{initials}</b><span><strong>{user.username}</strong><small>{role}</small></span></button>}</div>
    </aside>
    <header className={styles.mobileHeader}><LogoButton />{user && <button className={styles.mobileProfile} onClick={() => navigate('/cabinet/progress')} aria-label="Открыть личный кабинет">{initials}</button>}</header>
    <main className={styles.main}>{children}</main>
    <nav aria-label="Мобильная навигация" className={styles.mobileNav}>{navigationLinks.map(([to, label, Icon]) => <NavLink key={to} to={to}><Icon size={20} strokeWidth={2} /><span>{label}</span></NavLink>)}</nav>
  </div>;
}

export function PublicHeader() {
  return <header className={styles.publicHeader}><div className={styles.publicInner}><LogoButton /><div className={styles.headerActions}><Link className="button text" to="/login">Войти</Link><Link className="button primary" to="/register">Регистрация</Link></div></div></header>;
}

export function BackButton({ fallback }) {
  const navigate = useNavigate();
  const goBack = () => {
    if (window.history.state?.idx > 0) {
      navigate(-1);
      return;
    }

    navigate(fallback);
  };

  return <button className={styles.backButton} onClick={goBack}><ArrowLeft size={16} strokeWidth={2} />Назад</button>;
}

export function PageTitle({ eyebrow, title, text, action, meta, backTo }) { return <section className={styles.pageHeading}>{backTo && <BackButton fallback={backTo} />}<div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1>{text && <p className="lead">{text}</p>}</div>{(action || meta) && <div className={styles.headingSide}>{meta}{action}</div>}</section>; }
