import { ArrowLeft, BookOpen, Flame, ListChecks, TerminalSquare, UserRound } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import styles from './Layout.module.css';

const links = [
  ['/topics', 'Курс', BookOpen],
  ['/tasks', 'Задания', ListChecks],
  ['/sandbox', 'Песочница', TerminalSquare],
  ['/cabinet/progress', 'Кабинет', UserRound]
];

function LogoButton() {
  const navigate = useNavigate();
  return <button className={styles.brand} onClick={() => navigate('/')} aria-label="SQLMaster — на главную"><img src="/images/favicon.svg" alt="SQLMaster" /></button>;
}

export function Layout({ children, workspace = false }) {
  const navigate = useNavigate();
  return <div className={`${styles.shell} ${workspace ? styles.workspaceShell : ''}`}>
    <aside className={styles.sidebar}>
      <div className={styles.brandWrap}><LogoButton /></div>
      <nav aria-label="Основная навигация" className={styles.sideNav}>{links.map(([to, label, Icon]) => <NavLink key={to} to={to}><Icon size={16} strokeWidth={2} />{label}</NavLink>)}</nav>
      <div className={styles.sideFooter}><div className={styles.studyHint}><b><Flame size={16} strokeWidth={2} /> Продолжите обучение</b><span>Решите одну задачу сегодня.</span><button onClick={() => navigate('/tasks')}>К заданиям →</button></div><button className={styles.user} onClick={() => navigate('/cabinet/progress')}><b>АК</b><span><strong>Анна К.</strong><small>Студент</small></span></button></div>
    </aside>
    <header className={styles.mobileHeader}><LogoButton /><button className={styles.mobileProfile} onClick={() => navigate('/cabinet/progress')}>АК</button></header>
    <main className={styles.main}>{children}</main>
    <nav aria-label="Мобильная навигация" className={styles.mobileNav}>{links.map(([to, label, Icon]) => <NavLink key={to} to={to}><Icon size={20} strokeWidth={2} /><span>{label}</span></NavLink>)}</nav>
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
