import { useMemo, useState } from 'react';
import styles from './SqlWorkspace.module.css';

export function ResultTable({ rows, columns = ['id', 'name', 'price'] }) {
  return <div className={styles.tableWrap}><table><thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{row.map((value, cellIndex) => <td key={cellIndex}>{value}</td>)}</tr>)}</tbody></table></div>;
}

function escapeHtml(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function highlightSql(sql) {
  return escapeHtml(sql)
    .replace(/(--.*$)/gm, '<span class="comment">$1</span>')
    .replace(/('(?:[^']|'')*')/g, '<span class="string">$1</span>')
    .replace(/\b(SELECT|FROM|WHERE|ORDER BY|GROUP BY|HAVING|LIMIT|JOIN|LEFT|RIGHT|INNER|ON|AS|AND|OR|NOT|IS|NULL|ASC|DESC|INSERT|UPDATE|DELETE|VALUES|SET|CREATE|TABLE)\b/gi, '<span class="keyword">$1</span>')
    .replace(/\b(\d+(?:\.\d+)?)\b/g, '<span class="number">$1</span>');
}

export function SqlWorkspace({ initialSql, rows, columns, checkable = false }) {
  const [sql, setSql] = useState(initialSql); const [result, setResult] = useState(null); const [message, setMessage] = useState('');
  const highlightedSql = useMemo(() => highlightSql(sql), [sql]);
  const run = () => { setResult(rows); setMessage('Запрос выполнен за 18 мс · 3 строки'); };
  const check = () => { setResult(rows); setMessage('✓ Верно! Решение сохранено в истории попыток.'); };
  return <div className={styles.workspace}><div className={styles.editorHead}><span><i /> SQL</span><span className={styles.dataset}>Набор данных: shop</span></div><div className={styles.codeEditor}><pre aria-hidden="true" dangerouslySetInnerHTML={{ __html: `${highlightedSql}\n` }} /><textarea aria-label="SQL-запрос" spellCheck="false" value={sql} onChange={(event) => setSql(event.target.value)} /></div><div className={styles.actions}><button className="button secondary" onClick={run}>▷ Выполнить</button>{checkable && <button className="button primary" onClick={check}>✓ Проверить</button>}</div>{message && <div className={message.startsWith('✓') ? `${styles.notice} ${styles.correct}` : styles.notice}>{message}</div>}{result && <ResultTable rows={result} columns={columns} />}</div>;
}
