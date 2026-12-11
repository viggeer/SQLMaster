import { ChevronDown, KeyRound, Link2, Table2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { api, apiErrorMessage } from '../api/client';
import { BackButton, Layout, PageTitle, PublicHeader } from '../components/Layout';
import { ResultTable, SqlWorkspace } from '../components/SqlWorkspace';
import { useAuth } from '../context/AuthContext';
import { demoRows, schema, tasks, topics } from '../mockData';
import styles from './Pages.module.css';

const topicProgress = (topic) => Math.round(topic.completed / topic.total * 100);

export function StatusPage({ forbidden = false }) {
  const navigate = useNavigate();
  const title = forbidden ? 'Доступ ограничен' : 'Страница не найдена';
  const text = forbidden ? 'У вас нет прав для просмотра этой страницы.' : 'Проверьте адрес или вернитесь к обучению.';

  return <main className={styles.statusPage}><section><p className="eyebrow">{forbidden ? 'Ошибка 403' : 'Ошибка 404'}</p><h1>{title}</h1><p className="lead">{text}</p><button className="button primary" onClick={() => navigate('/topics')}>Перейти к курсу</button></section></main>;
}
export function HomePage() {
  const navigate = useNavigate();

  return <>
    <PublicHeader />
    <main>
      <section className={styles.homeHero}>
        <div className={styles.heroInner}>
          <div className={styles.heroCopy}>
            <p className={styles.promo}>Практический курс для начинающих</p>
            <h1>Научитесь писать <em>SQL-запросы</em> на практике</h1>
            <p>Разбирайте основы на живых примерах, решайте задачи с проверкой результата и экспериментируйте в песочнице.</p>
            <div className={styles.heroButtons}><button className="button primary" onClick={() => navigate('/register')}>Начать обучение <span>→</span></button><button className="button ghost" onClick={() => navigate('/materials/1')}>Посмотреть демо</button></div>
          </div>
          <div className={styles.queryPreview}>
            <div className={styles.previewTop}><div><i /><i /><i /></div><span>shop · query.sql</span><b>⌘ ↵</b></div>
            <pre><code><span>SELECT</span> name, price{`\n`}<span>FROM</span> products{`\n`}<span>WHERE</span> is_active = <b>1</b>{`\n`}<span>ORDER BY</span> price;</code></pre>
            <div className={styles.previewResult}><div><b>Результат</b><span>3 строки</span><i>✓</i></div><ResultTable rows={demoRows} /></div>
          </div>
        </div>
      </section>
      <section className={styles.homeSection} id="about">
        <div className={styles.sectionIntro}><p className="eyebrow">Как устроено обучение</p><h2>Меньше теории — больше запросов</h2><p>Каждый следующий шаг сразу закрепляется практикой в браузере.</p></div>
        <div className={styles.featureGrid}>
          <article><span>01</span><h3>Читайте</h3><p>Короткие материалы объясняют одну идею за раз — с понятными примерами.</p></article>
          <article><span>02</span><h3>Пробуйте</h3><p>Меняйте запросы и сразу смотрите, как меняется результат.</p></article>
          <article><span>03</span><h3>Решайте</h3><p>Задачи проверяют получившиеся данные, а не шаблонный текст.</p></article>
          <article><span>04</span><h3>Возвращайтесь</h3><p>Прогресс сохраняется в личном кабинете и помогает продолжить с нужного места.</p></article>
        </div>
      </section>
      <section className={styles.programSection} id="course">
        <div><p className="eyebrow">Программа курса</p><h2>От первого SELECT к уверенной работе с данными</h2><p>Материалы и практика идут последовательно: сначала выбираете данные, затем фильтруете, сортируете и считаете итоговые значения.</p><button className="button secondary" onClick={() => navigate('/topics')}>Открыть программу →</button></div>
        <ol className={styles.programList}>{topics.map((topic) => <li key={topic.id}><span>{String(topic.id).padStart(2, '0')}</span><div><b>{topic.title}</b><small>{topic.description}</small></div><i>→</i></li>)}</ol>
      </section>
      <section className={styles.homeCta} id="practice"><div><p className="eyebrow">Начните сегодня</p><h2>Первый запрос — уже в браузере</h2><p>Ничего не нужно устанавливать. Откройте урок или сразу попробуйте песочницу.</p></div><button className="button" onClick={() => navigate('/register')}>Перейти к курсу →</button></section>
      <footer className={styles.homeFooter}><img src="/images/favicon.svg" alt="SQLMaster" /><span>Практическая платформа для изучения SQL</span><span>© SQLMaster</span></footer>
    </main>
  </>;
}

export function AuthPage({ register = false }) {
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { login, register: signUp } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const destination = location.state?.from?.pathname ?? '/topics';

  const submit = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const credentials = {
      email: form.get('email'),
      password: form.get('password')
    };

    if (register) {
      credentials.username = form.get('username');
    }

    setError('');
    setIsSubmitting(true);
    try {
      await (register ? signUp(credentials) : login(credentials));
      navigate(destination, { replace: true });
    } catch (requestError) {
      setError(apiErrorMessage(requestError, 'Не удалось войти. Повторите попытку.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  return <div className={styles.authPage}>
    <Link className={styles.authLogo} to="/"><img src="/images/favicon.svg" alt="SQLMaster" /></Link>
    <section className={styles.authCard}>
      <p className="eyebrow">{register ? 'Первый шаг' : 'С возвращением'}</p>
      <h1>{register ? 'Создайте аккаунт' : 'Войдите в SQLMaster'}</h1>
      <p className="muted">{register ? 'Сохраняйте решения и отслеживайте свой прогресс.' : 'Продолжите обучение с того места, где остановились.'}</p>
      <form onSubmit={submit}>
        {register && <label>Имя пользователя<input name="username" required minLength="3" maxLength="30" pattern="[A-Za-z0-9_]+" placeholder="anna_sql" /></label>}
        <label>Электронная почта<input name="email" required type="email" maxLength="100" placeholder="you@example.ru" /></label>
        <label>Пароль<input name="password" required type="password" minLength="8" maxLength="72" placeholder="Не менее 8 символов" /></label>
        {error && <p className={styles.formError} role="alert">{error}</p>}
        <button className="button primary" type="submit" disabled={isSubmitting}>{isSubmitting ? 'Отправляем…' : register ? 'Создать аккаунт →' : 'Войти →'}</button>
      </form>
      <p className={styles.switch}>{register ? 'Уже есть аккаунт?' : 'Ещё нет аккаунта?'} <Link to={register ? '/login' : '/register'} state={location.state}>{register ? 'Войти' : 'Зарегистрироваться'}</Link></p>
    </section>
  </div>;
}

function ContentState({ error }) {
  return <p className={styles.contentState} role={error ? 'alert' : 'status'}>{error || 'Загружаем материалы…'}</p>;
}

function useApiData(path) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!path) {
      setData(null);
      setError('');
      return undefined;
    }

    let active = true;
    setData(null);
    setError('');
    api.get(path)
      .then(({ data: response }) => active && setData(response))
      .catch((requestError) => active && setError(apiErrorMessage(requestError, 'Не удалось загрузить данные.')));
    return () => { active = false; };
  }, [path]);

  return { data, error };
}

export function TopicsPage() {
  const { data, error } = useApiData('/topics');
  if (!data || error) {
    return <Layout><PageTitle eyebrow="Курс SQL с нуля" title="Курс «SQL с нуля»" text="Последовательные темы, практика после каждого шага и ясный прогресс." /><div className={styles.coursePage}><ContentState error={error} /></div></Layout>;
  }

  const courseTopics = data.topics;
  return <Layout><PageTitle eyebrow="Курс SQL с нуля" title="Курс «SQL с нуля»" text="Последовательные темы, практика после каждого шага и ясный прогресс." /><div className={styles.coursePage}><div className={styles.courseGrid}>{courseTopics.map((topic) => <Link className={styles.courseCard} to={`/topics/${topic.id}`} key={topic.id}><div className={styles.cardMeta}><span>ТЕМА {String(topic.orderIndex).padStart(2, '0')}</span><b>{topic.materialCount} материалов</b></div><h2>{topic.title}</h2><p>{topic.description}</p><div className={styles.courseCardFooter}><span>{topic.taskCount} заданий</span></div></Link>)}</div></div></Layout>;
}

const difficultyNames = { beginner: 'Начальный', intermediate: 'Средний', advanced: 'Продвинутый' };

export function TopicPage() {
  const { id } = useParams();
  const { data, error } = useApiData(`/topics/${id}`);
  if (!data || error) {
    return <Layout><div className={styles.detailNavigation}><BackButton fallback="/topics" /><span /></div><div className={styles.topicPage}><ContentState error={error} /></div></Layout>;
  }

  const { topic } = data;
  return <Layout><PageTitle eyebrow={`Тема ${topic.orderIndex}`} title={topic.title} text={topic.description} /><div className={styles.detailNavigation}><BackButton fallback="/topics" /><span /></div><div className={styles.topicPage}><section className={styles.contentList}><h2>Материалы</h2>{topic.materials.map((material) => <Link className={styles.lesson} to={`/materials/${material.id}`} key={material.id}><span>{String(material.orderIndex).padStart(2, '0')}</span><div><b>{material.title}</b><p>{material.isDemo ? 'Доступно для самостоятельного запуска примеров.' : 'Продолжите изучение темы.'}</p></div><small>Открыть →</small></Link>)}{topic.materials.length === 0 && <p className={styles.empty}>Материалов пока нет.</p>}</section><section className={styles.contentList}><h2>Практика</h2>{topic.tasks.map((task) => <Link className={styles.taskLine} to={`/tasks/${task.id}`} key={task.id}><span className={`tag ${task.difficulty === 'intermediate' ? 'warning' : ''}`}>{difficultyNames[task.difficulty]}</span><b>{task.title}</b><i>→</i></Link>)}{topic.tasks.length === 0 && <p className={styles.empty}>В этой теме пока нет заданий.</p>}</section></div></Layout>;
}

function DemoCode({ node, className, children }) {
  const sql = String(children).replace(/\n$/, '');
  if (node?.lang === 'sql' && node.meta?.split(/\s+/).includes('demo')) {
    return <MaterialDemo initialSql={sql} />;
  }
  return <code className={className}>{children}</code>;
}

function MaterialDemo({ initialSql }) {
  const { id } = useParams();
  const runDemo = async (sql) => {
    const { data } = await api.post(`/materials/${id}/run`, { sql });
    return data.result;
  };
  return <SqlWorkspace initialSql={initialSql} onRun={runDemo} />;
}

export function MaterialPage() {
  const { id } = useParams();
  const { data, error } = useApiData(`/materials/${id}`);
  if (!data || error) {
    return <Layout><div className={styles.detailNavigation}><BackButton fallback="/topics" /><span /></div><div className={styles.materialLayout}><ContentState error={error} /></div></Layout>;
  }

  const { material } = data;
  return <Layout><div className={styles.detailNavigation}><BackButton fallback="/topics" /><nav className={styles.breadcrumbs} aria-label="Хлебные крошки"><Link to="/topics">Курс</Link><span>/</span><b>{material.title}</b></nav></div><div className={styles.materialLayout}><article className={styles.article}><p className="eyebrow">Материал темы</p><h1>{material.title}</h1><ReactMarkdown components={{ code: DemoCode }}>{material.content}</ReactMarkdown></article><aside className={styles.materialNav}><b>В этой теме</b>{material.previous && <Link to={`/materials/${material.previous.id}`}>← {material.previous.title}</Link>}{material.next && <Link to={`/materials/${material.next.id}`}>{material.next.title} →</Link>}{!material.previous && !material.next && <span className="muted">Других материалов в теме пока нет.</span>}</aside></div></Layout>;
}

export function TasksPage() {
  const [query, setQuery] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [status, setStatus] = useState('');
  const [topicId, setTopicId] = useState('');
  const taskPath = useMemo(() => {
    const params = new URLSearchParams();
    if (difficulty) params.set('difficulty', difficulty);
    if (status) params.set('status', status);
    if (topicId) params.set('topicId', topicId);
    return `/tasks${params.size ? `?${params}` : ''}`;
  }, [difficulty, status, topicId]);
  const { data, error } = useApiData(taskPath);
  const { data: topicData } = useApiData('/topics');
  const topicNames = useMemo(() => new Map((topicData?.topics ?? []).map((topic) => [topic.id, topic.title])), [topicData]);
  const shown = useMemo(() => (data?.tasks ?? []).filter((task) => task.title.toLowerCase().includes(query.toLowerCase())), [data, query]);

  return <Layout><PageTitle eyebrow="Практика" title="Задания" text="Решайте задачи в своём темпе. Мы проверим результат запроса и сохраним каждую попытку." /><div className={styles.tasksPage}><div className={styles.taskFilters}><label className={styles.search}>⌕<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Найти задание" /></label><div className={styles.segmented}>{[['', 'Все'], ['beginner', 'Начальный'], ['intermediate', 'Средний'], ['advanced', 'Продвинутый']].map(([value, label]) => <button key={value} onClick={() => setDifficulty(value)} className={difficulty === value ? styles.selected : ''}>{label}</button>)}</div><div className={styles.segmented}>{[['', 'Все'], ['unsolved', 'Не решено'], ['solved', 'Решено']].map(([value, label]) => <button key={value} onClick={() => setStatus(value)} className={status === value ? styles.selected : ''}>{label}</button>)}</div><select value={topicId} onChange={(event) => setTopicId(event.target.value)}><option value="">Все темы</option>{(topicData?.topics ?? []).map((topic) => <option value={topic.id} key={topic.id}>{topic.title}</option>)}</select></div>{(!data || error) ? <ContentState error={error} /> : <section className={styles.taskTable}><div className={styles.tableHead}><span /><span>ID</span><span>Задание</span><span>Тема</span><span>Уровень</span><span>Статус</span></div>{shown.map((task) => <Link to={`/tasks/${task.id}`} className={styles.taskRow} key={task.id}><i className={task.solved ? styles.rowDone : ''}>{task.solved ? '✓' : '○'}</i><span className={styles.taskId}>{String(task.id).padStart(2, '0')}</span><b>{task.title}<small>{task.solved ? 'Решено' : 'Не решено'}</small></b><span>{topicNames.get(task.topicId) ?? 'Тема курса'}</span><em className={`tag ${task.difficulty === 'intermediate' ? 'warning' : ''}`}>{difficultyNames[task.difficulty]}</em><span>{task.solved ? 'Решено' : 'Не решено'}</span></Link>)}{shown.length === 0 && <p className={styles.empty}>По выбранным фильтрам заданий не найдено.</p>}</section>}</div></Layout>;
}

export function TaskPage() {
  const { id } = useParams();
  const location = useLocation();
  const fallback = location.state?.fallback ?? '/tasks';
  const { data, error } = useApiData(`/tasks/${id}`);
  const [openedHints, setOpenedHints] = useState(0);

  useEffect(() => setOpenedHints(0), [id]);

  if (!data || error) {
    return <Layout><div className={styles.detailNavigation}><BackButton fallback={fallback} /><span /></div><div className={styles.taskDetail}><ContentState error={error} /></div></Layout>;
  }

  const { task } = data;
  const runTask = async (sql) => (await api.post(`/tasks/${id}/run`, { sql })).data.result;
  const submitTask = async (sql) => (await api.post(`/tasks/${id}/submit`, { sql })).data;
  const rowCount = task.expectedResult.rowCount;
  const orderNote = task.isOrderSignificant ? 'Порядок строк важен.' : 'Порядок строк не важен.';

  return <Layout><div className={styles.detailNavigation}><BackButton fallback={fallback} /><nav className={styles.breadcrumbs} aria-label="Хлебные крошки"><Link to="/tasks">Задания</Link><span>/</span><Link to={`/topics/${task.topicId}`}>Тема курса</Link><span>/</span><b>{task.title}</b></nav></div><div className={styles.taskDetail}><section><span className={`tag ${task.difficulty === 'intermediate' ? 'warning' : ''}`}>{difficultyNames[task.difficulty]}</span><h1>{task.title}</h1><p className="lead">{task.description}</p><div className={styles.expected}><b>Ожидаемый результат</b><p>{orderNote}</p><span>{rowCount} {rowCount === 1 ? 'строка' : 'строк'}</span><ResultTable rows={task.expectedResult.rows} columns={task.expectedResult.columns} truncated={task.expectedResult.truncated} /></div><SqlWorkspace initialSql={'SELECT\nFROM '} datasetCode={task.schema.code} onRun={runTask} onCheck={submitTask} checkable />{task.hints.length > 0 && <section className={styles.hints}><h2>Подсказки</h2>{task.hints.slice(0, openedHints).map((hint) => <article key={hint.step}><b>Подсказка {hint.step}</b><p>{hint.content}</p></article>)}{openedHints < task.hints.length && <article><b>Подсказка {task.hints[openedHints].step}</b><button className="button secondary" onClick={() => setOpenedHints((count) => count + 1)}>Открыть подсказку</button></article>}</section>}</section><SchemaPanel schemaData={task.schema} /></div></Layout>;
}

function SchemaPanel({ compact = false, schemaData }) {
  const tables = schemaData?.tables ?? schema.map((table) => ({
    name: table.name,
    columns: table.fields.map((field) => {
      const [name, type, marker] = field.split(' ');
      return { name, type, key: marker === 'PK' ? 'PRI' : marker === 'FK' ? 'MUL' : '' };
    }),
    foreignKeys: []
  }));

  return <aside className={`${styles.schema} ${compact ? styles.compactSchema : ''}`}><div className={styles.schemaTitle}><b>{compact ? (schemaData?.code ?? 'shop') : 'Схема данных'}</b>{compact && <span>База данных</span>}</div>{tables.map((table, tableIndex) => <details key={table.name} open={tableIndex === 0}><summary><ChevronDown size={14} strokeWidth={2} /><Table2 size={14} strokeWidth={2} />{table.name}</summary><div className={styles.fields}>{table.columns.map((field) => {
    const foreignKey = table.foreignKeys.find((key) => key.column === field.name);
    return <p key={field.name}>{field.key === 'PRI' ? <KeyRound className={styles.primaryKey} size={13} strokeWidth={2} aria-label="Первичный ключ" /> : foreignKey ? <Link2 className={styles.foreignKey} size={13} strokeWidth={2} aria-label="Внешний ключ" /> : <i aria-hidden="true" />}<span>{field.name}</span><em>{field.type}</em></p>;
  })}</div></details>)}</aside>;
}

export function SandboxPage() {
  const { data, error } = useApiData('/sandbox/datasets');
  const [datasetId, setDatasetId] = useState('');
  const [resetMessage, setResetMessage] = useState('');

  useEffect(() => {
    if (!datasetId && data?.datasets[0]) {
      setDatasetId(String(data.datasets[0].id));
    }
  }, [data, datasetId]);

  const dataset = (data?.datasets ?? []).find((item) => item.id === Number(datasetId));
  const { data: schemaResponse, error: schemaError } = useApiData(datasetId ? `/datasets/${datasetId}/schema` : null);
  const runSandbox = async (sql) => (await api.post(`/sandbox/${datasetId}/run`, { sql })).data.result;
  const resetSandbox = async () => {
    setResetMessage('');
    try {
      await api.post(`/sandbox/${datasetId}/reset`);
      setResetMessage('✓ Копия данных восстановлена. Можно начинать новый эксперимент.');
    } catch (requestError) {
      setResetMessage(apiErrorMessage(requestError, 'Не удалось сбросить данные.'));
    }
  };

  if (!data || error) {
    return <Layout workspace><div className={styles.sandboxPage}><ContentState error={error} /></div></Layout>;
  }

  return <Layout workspace><div className={styles.sandboxPage}><SchemaPanel compact schemaData={schemaResponse?.dataset} /><section className={styles.sandboxWork}><div className={styles.sandboxToolbar}><div><b>query.sql</b><span>{dataset?.code ?? 'Набор данных'}</span></div><select aria-label="Набор данных" value={datasetId} onChange={(event) => { setDatasetId(event.target.value); setResetMessage(''); }}>{data.datasets.map((item) => <option value={item.id} key={item.id}>{item.title}</option>)}</select><button className="button ghost" onClick={resetSandbox} disabled={!datasetId}>↺ Сбросить данные</button></div>{(schemaError || resetMessage) && <div className={styles.resetNote} role="status">{schemaError || resetMessage}</div>}{datasetId && <SqlWorkspace key={datasetId} initialSql={'SELECT *\nFROM products\nLIMIT 10;'} datasetCode={dataset?.code} onRun={runSandbox} />}</section></div></Layout>;
}

export function CabinetPage() {
  const { user, refreshUser } = useAuth();
  const { data: progressData, error: progressError } = useApiData('/progress');
  const { data: historyData, error: historyError } = useApiData('/submissions');
  const [profileOpen, setProfileOpen] = useState(false);
  const [selectedSubmissionId, setSelectedSubmissionId] = useState(null);
  const [message, setMessage] = useState('');
  const { data: submissionData, error: submissionError } = useApiData(selectedSubmissionId ? `/submissions/${selectedSubmissionId}` : null);

  const saveProfile = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setMessage('');
    try {
      await api.patch('/users/me', { username: form.get('username'), email: form.get('email') });
      await refreshUser();
      setProfileOpen(false);
      setMessage('✓ Профиль обновлён.');
    } catch (requestError) {
      setMessage(apiErrorMessage(requestError, 'Не удалось обновить профиль.'));
    }
  };

  if (!progressData || !historyData || progressError || historyError) {
    return <Layout><PageTitle eyebrow="Личный кабинет" title="Кабинет" text="Ваш прогресс обучения и последние попытки." /><div className={styles.cabinetPage}><ContentState error={progressError || historyError} /></div></Layout>;
  }

  const { overall, topics: topicProgress } = progressData.progress;
  return <Layout><PageTitle eyebrow="Личный кабинет" title="Кабинет" text="Ваш прогресс обучения и последние попытки." /><div className={styles.cabinetPage}>
    <section className={styles.profileSummary}><b>{user?.username?.slice(0, 2).toUpperCase()}</b><div><h2>{user?.username}</h2><p>{user?.email}</p></div><button className="button ghost" onClick={() => setProfileOpen((open) => !open)} aria-expanded={profileOpen}>{profileOpen ? 'Закрыть настройки' : 'Настроить профиль'}</button></section>
    {profileOpen && <form className={styles.profileForm} onSubmit={saveProfile}><div><h2>Настройки профиля</h2><p>Измените имя пользователя или электронную почту.</p></div><label>Имя пользователя<input name="username" defaultValue={user?.username} required minLength="3" maxLength="30" pattern="[A-Za-z0-9_]+" /></label><label>Электронная почта<input name="email" defaultValue={user?.email} type="email" required maxLength="100" /></label><div><button className="button primary" type="submit">Сохранить изменения</button><button className="button text" type="button" onClick={() => setProfileOpen(false)}>Отмена</button></div></form>}
    {message && <p className={message.startsWith('✓') ? styles.profileSaved : styles.formError} role="status">{message}</p>}
    <section className={styles.statGrid}><article><span>Решено задач</span><b>{overall.solved}</b><small>из {overall.total}</small></article><article><span>Прогресс курса</span><b>{overall.percent}%</b><small>решённых заданий</small></article><article><span>Всего попыток</span><b>{overall.attempts}</b><small>за всё время</small></article></section>
    <section className={styles.topicProgress}><div><h2>Прогресс по темам</h2><Link to="/topics">Все темы →</Link></div>{topicProgress.map((topic) => <div key={topic.id}><span>{topic.title}</span><b>{topic.percent}%</b><div className="progress"><span style={{ width: `${topic.percent}%` }} /></div><small>{topic.solved} из {topic.total} заданий</small></div>)}</section>
    <section className={styles.historyCard}><div><h2>Последние попытки</h2><Link to="/tasks">Все задания →</Link></div>{historyData.submissions.length === 0 ? <p className={styles.empty}>Попыток пока нет.</p> : <>{historyData.submissions.map((submission) => <button className={styles.historyRow} type="button" onClick={() => setSelectedSubmissionId(submission.id)} key={submission.id}><b>{submission.task?.title ?? 'Удалённое задание'}</b><span className={`tag ${submission.status === 'correct' ? 'success' : submission.status === 'incorrect' ? 'warning' : ''}`}>{submission.status === 'correct' ? '✓ Верно' : submission.status === 'incorrect' ? 'Неверно' : 'Ошибка'}</span><span>{new Date(submission.submittedAt).toLocaleString('ru-RU')}</span><small>{submission.feedback}</small></button>)}{selectedSubmissionId && <article className={styles.submissionCode}><div><b>Код попытки</b><button className="button text" type="button" onClick={() => setSelectedSubmissionId(null)}>Закрыть</button></div>{submissionError ? <p className={styles.formError}>{submissionError}</p> : !submissionData ? <p className="muted">Загружаем код…</p> : <pre><code>{submissionData.submission.code}</code></pre>}</article>}</>}</section>
  </div></Layout>;
}
